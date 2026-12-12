package mplay.mstore.app.shared.netplay

import android.content.Context
import android.view.KeyEvent
import com.swordfish.libretrodroid.FrameController
import com.swordfish.libretrodroid.FrameHooks
import com.swordfish.libretrodroid.GLRetroView
import com.swordfish.libretrodroid.LibretroDroid
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONObject
import timber.log.Timber
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.EOFException
import java.net.InetSocketAddress
import java.net.Socket
import java.nio.ByteBuffer
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.zip.CRC32
import kotlin.concurrent.thread

/**
 * Mplay online play (2 players) with lockstep:
 * - Every frame each device sends its buttons for frame (now + delay) through the relay server.
 * - A frame runs only when both players' buttons for it are known, so both emulators run the
 *   same frames with the same inputs and stay identical. Nothing but buttons is sent while playing.
 * - At the start the host (player 1) sends its save state, so both start from the same point.
 * - Every few seconds both sides compare a checksum of the game state to detect a desync.
 *
 * The session lives in the game process (singleton), it is driven from the GL thread through
 * [FrameController] and talks to the network on its own threads.
 */
object NetplaySession : FrameController {
    const val DEFAULT_PORT = 7777
    /** Frames between pressing a button and the game using it; grows with the ping. */
    private const val START_DELAY = 4
    private const val MIN_DELAY = 3
    private const val MAX_DELAY = 12

    @Volatile private var inputDelay = START_DELAY
    private val recentPings = ArrayDeque<Long>()
    private var lowerDelayVotes = 0
    private const val HASH_INTERVAL = 300

    /** Big game states (PS1, ~4.5 MB) are checked less often: every 20 s instead of 5 s. */
    private const val HASH_INTERVAL_BIG = 1200
    private const val BIG_STATE_BYTES = 1_000_000

    /** Frames between two desync checks; both devices pick the same value (same game state size). */
    @Volatile private var hashInterval = HASH_INTERVAL

    /** Bumped whenever the game restarts from a sent state: late checksums of before are dropped. */
    @Volatile private var hashGeneration = 0

    private const val MSG_INPUT: Byte = 1
    private const val MSG_STATE: Byte = 2
    private const val MSG_READY: Byte = 3
    private const val MSG_HASH: Byte = 4
    private const val MSG_PING: Byte = 5
    private const val MSG_PONG: Byte = 6

    enum class Phase { IDLE, CONNECTING, WAITING_PLAYER, SYNCING, PLAYING, ENDED }

    data class Status(
        val phase: Phase = Phase.IDLE,
        val player: Int = 0,
        val room: String = "",
        val pingMs: Long = -1,
        val message: String = "",
        val desync: Boolean = false,
        val peerName: String = "",
        /** Name of a player asking to join (host only): the game is paused until answered. */
        val knockName: String? = null,
    ) {
        val isActive get() = phase != Phase.IDLE && phase != Phase.ENDED
    }

    private val statusFlow = MutableStateFlow(Status())
    val status: StateFlow<Status> = statusFlow

    /** Buttons carried online, one bit each. */
    private val KEYS =
        intArrayOf(
            KeyEvent.KEYCODE_BUTTON_A, KeyEvent.KEYCODE_BUTTON_B, KeyEvent.KEYCODE_BUTTON_X, KeyEvent.KEYCODE_BUTTON_Y,
            KeyEvent.KEYCODE_BUTTON_L1, KeyEvent.KEYCODE_BUTTON_R1, KeyEvent.KEYCODE_BUTTON_L2, KeyEvent.KEYCODE_BUTTON_R2,
            KeyEvent.KEYCODE_BUTTON_SELECT, KeyEvent.KEYCODE_BUTTON_START, KeyEvent.KEYCODE_BUTTON_THUMBL,
            KeyEvent.KEYCODE_BUTTON_THUMBR,
            KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_DPAD_RIGHT,
        )
    private const val UP_BIT = 1 shl 12
    private const val DOWN_BIT = 1 shl 13
    private const val LEFT_BIT = 1 shl 14
    private const val RIGHT_BIT = 1 shl 15
    private const val DPAD_BITS = UP_BIT or DOWN_BIT or LEFT_BIT or RIGHT_BIT

    // --- local input (any thread) -------------------------------------------------------
    @Volatile private var keyMask = 0

    @Volatile private var dpadMotionMask = 0

    @Volatile private var stickMask = 0

    // --- network ------------------------------------------------------------------------
    @Volatile private var socket: Socket? = null
    private val outgoing = LinkedBlockingQueue<ByteArray>()

    @Volatile private var sessionId = 0

    // --- frame state (GL thread, except the maps) -----------------------------------------
    private var frame = 0
    private var lastSentFrame = -1
    private val localInputs = HashMap<Int, Int>()
    private val remoteInputs = ConcurrentHashMap<Int, Int>()
    private val appliedMask = IntArray(2)
    private val localHashes = ConcurrentHashMap<Int, Long>()
    private val remoteHashes = ConcurrentHashMap<Int, Long>()

    @Volatile private var pendingSendState = false

    @Volatile private var pendingRemoteState: ByteArray? = null

    @Volatile private var peerReady = false

    private var resyncCount = 0

    /** Last time anything arrived from the other player (pings come every second). */
    @Volatile private var lastPeerMessageNs = 0L

    /** When this device started waiting for the other player's buttons (0 = not waiting). */
    private var waitingSinceNs = 0L
    private var lastWaitSecondsShown = -1

    private const val SHOW_WAIT_AFTER_NS = 1_500_000_000L
    private const val PEER_SILENT_NS = 6_000_000_000L
    private const val PEER_STALLED_NS = 30_000_000_000L

    private val player get() = statusFlow.value.player

    // ======================================================================================
    // Starting / stopping

    /** Connects to the relay and creates a room (player 1). */
    fun host(
        server: String,
        gameId: String,
        gameName: String = gameId,
        system: String = "",
        password: String = "",
        playerName: String = android.os.Build.MODEL ?: "",
        quiet: Boolean = false,
    ) = start(
        server,
        quiet,
        JSONObject().put("op", "create").put("game", gameId).put("game_name", gameName)
            .put("system", system).put("password", password).put("name", playerName),
    )

    /** Connects to the relay and joins a room (player 2). */
    fun join(
        server: String,
        room: String,
        gameId: String,
        password: String = "",
        playerName: String = android.os.Build.MODEL ?: "",
    ) = start(
        server,
        false,
        JSONObject().put("op", "join").put("room", room).put("game", gameId).put("password", password)
            .put("name", playerName),
    )

    /** Opens a short connection to read the list of rooms. Blocking: call off the main thread. */
    fun listRooms(server: String): List<RoomInfo> {
        val (host, port) = parseServer(server)
        Socket().use { s ->
            s.connect(InetSocketAddress(host, port), 6000)
            s.soTimeout = 6000
            val output = DataOutputStream(s.getOutputStream())
            // "web": also list the rooms of Mplay's web games (Cờ tướng, Tá lả…).
            val payload = JSONObject().put("op", "list").put("web", true).toString().toByteArray()
            output.writeInt(payload.size)
            output.write(payload)
            output.flush()
            val reply = JSONObject(String(readMessage(DataInputStream(s.getInputStream()))))
            val rooms = reply.optJSONArray("rooms") ?: return emptyList()
            return (0 until rooms.length()).map {
                val o = rooms.getJSONObject(it)
                RoomInfo(
                    room = o.optString("room"),
                    game = o.optString("game"),
                    gameName = o.optString("game_name"),
                    system = o.optString("system"),
                    host = o.optString("host"),
                    locked = o.optBoolean("locked"),
                    playing = o.optString("status") == "playing",
                    path = o.optString("path"),
                    count = o.optInt("count", 1),
                    max = o.optInt("max", 2),
                )
            }
        }
    }

    data class RoomInfo(
        val room: String,
        val game: String,
        val gameName: String,
        val system: String,
        val host: String,
        val locked: Boolean,
        val playing: Boolean,
        /** Web game room: page on the Mplay server ("" = emulator room). */
        val path: String = "",
        val count: Int = 1,
        val max: Int = 2,
    ) {
        val isWeb: Boolean get() = path.isNotEmpty()

        /** Opens the web game and asks the room's host to let this player in. */
        fun openWeb(context: android.content.Context) {
            mplay.mstore.app.shared.minigame.MiniGameActivity.launch(context, path + "?join=" + room)
        }
    }

    /** Room opened by itself (every game is a room): no message if the server can't be reached. */
    @Volatile private var quietRoom = false

    private fun start(
        server: String,
        quiet: Boolean,
        hello: JSONObject,
    ) {
        stop()
        quietRoom = quiet
        val id = ++sessionId
        resetFrameState()
        statusFlow.value = Status(Phase.CONNECTING, message = if (quiet) "" else "Đang kết nối máy chủ…")
        thread(name = "mplay-netplay-reader") { runConnection(id, server, hello) }
    }

    /** Host's answer to [Status.knockName]: yes = both start the game from the beginning. */
    fun answerKnock(accept: Boolean) {
        val status = statusFlow.value
        if (status.knockName == null) return
        send(JSONObject().put("op", "knock_reply").put("accept", accept).toString().toByteArray())
        statusFlow.value =
            status.copy(
                knockName = null,
                message = if (accept) "Đang cho người chơi 2 vào…" else status.message,
            )
        if (!accept && status.phase == Phase.WAITING_PLAYER) FrameHooks.controller = null // play on alone
    }

    @Volatile private var resetBeforeSending = false

    // --- Wi-Fi: keep the radio awake while playing online ----------------------------------
    private var wifiLock: android.net.wifi.WifiManager.WifiLock? = null

    /**
     * Phones and TV boxes put Wi-Fi to sleep between packets to save power, which makes the
     * ping jump (20 ms -> 150 ms). A low-latency Wi-Fi lock keeps it awake during online play.
     */
    fun keepWifiAwake(context: Context) {
        runCatching {
            if (wifiLock?.isHeld == true) return
            val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as android.net.wifi.WifiManager
            val mode =
                if (android.os.Build.VERSION.SDK_INT >= 29) {
                    android.net.wifi.WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                } else {
                    @Suppress("DEPRECATION")
                    android.net.wifi.WifiManager.WIFI_MODE_FULL_HIGH_PERF
                }
            wifiLock = wifi.createWifiLock(mode, "mplay:online").apply {
                setReferenceCounted(false)
                acquire()
            }
        }
    }

    private fun releaseWifi() {
        runCatching { wifiLock?.takeIf { it.isHeld }?.release() }
        wifiLock = null
    }

    fun stop() {
        releaseWifi()
        sessionId++
        FrameHooks.controller = null
        runCatching { socket?.close() }
        socket = null
        outgoing.clear()
        if (statusFlow.value.isActive) statusFlow.value = Status(Phase.ENDED, message = "Đã thoát chơi online")
    }

    private fun end(
        id: Int,
        message: String,
    ) {
        if (id != sessionId) return
        releaseWifi()
        sessionId++ // stop the writer / pinger threads of this session
        // The controller stays set: the next frame on the GL thread releases the other
        // player's buttons and hands the game back to this device.
        runCatching { socket?.close() }
        socket = null
        outgoing.clear()
        if (quietRoom && statusFlow.value.phase == Phase.CONNECTING) {
            // Offline / server down: just play alone, nothing to tell.
            statusFlow.value = Status()
            return
        }
        statusFlow.value = statusFlow.value.copy(phase = Phase.ENDED, message = message)
        val shown = statusFlow.value
        thread(name = "mplay-netplay-hide") {
            Thread.sleep(8000)
            if (statusFlow.value === shown) statusFlow.value = Status()
        }
    }

    private fun resetFrameState() {
        frame = 0
        lastSentFrame = -1
        localInputs.clear()
        remoteInputs.clear()
        localHashes.clear()
        remoteHashes.clear()
        appliedMask.fill(0)
        pendingSendState = false
        pendingRemoteState = null
        peerReady = false
        resyncCount = 0
        waitingSinceNs = 0L
        lastWaitSecondsShown = -1
        lastPeerMessageNs = System.nanoTime()
    }

    // ======================================================================================
    // Network

    private fun parseServer(server: String): Pair<String, Int> {
        val trimmed = server.trim().removePrefix("http://").removePrefix("https://").trimEnd('/')
        val host = trimmed.substringBeforeLast(':', trimmed)
        val port = trimmed.substringAfterLast(':', "").toIntOrNull() ?: DEFAULT_PORT
        return host to port
    }

    private fun runConnection(
        id: Int,
        server: String,
        hello: JSONObject,
    ) {
        try {
            val (host, port) = parseServer(server)
            val s = Socket()
            s.tcpNoDelay = true
            s.connect(InetSocketAddress(host, port), 8000)
            if (id != sessionId) {
                s.close()
                return
            }
            socket = s
            val input = DataInputStream(s.getInputStream().buffered())
            val output = DataOutputStream(s.getOutputStream())
            startWriter(id, output)
            startPinger(id)

            send(hello.toString().toByteArray())
            if (hello.optString("op") == "join") {
                statusFlow.value = statusFlow.value.copy(message = "Đang xin vào phòng · chờ chủ phòng đồng ý…")
            }

            val reply = JSONObject(String(readMessage(input)))
            if (!reply.optBoolean("ok")) {
                end(id, reply.optString("error", "Không vào được phòng"))
                return
            }
            val player = reply.optInt("player")
            val room = reply.optString("room")
            statusFlow.value =
                Status(
                    if (player == 1) Phase.WAITING_PLAYER else Phase.SYNCING,
                    player = player,
                    room = room,
                    message = if (player == 1) "Phòng $room · đang chờ người chơi 2" else "Đã vào phòng $room",
                )

            while (id == sessionId) {
                val message = readMessage(input)
                lastPeerMessageNs = System.nanoTime()
                if (message.isNotEmpty() && message[0] == '{'.code.toByte()) {
                    handleControl(id, JSONObject(String(message)))
                } else {
                    handleBinary(message)
                }
            }
        } catch (e: EOFException) {
            end(id, "Người chơi kia đã thoát · bạn chơi tiếp một mình")
        } catch (e: java.net.SocketTimeoutException) {
            end(id, "Mất kết nối với máy kia · bạn chơi tiếp một mình")
        } catch (e: Exception) {
            Timber.w(e, "Netplay connection")
            end(id, if (statusFlow.value.phase == Phase.CONNECTING) "Không kết nối được máy chủ (lỗi kéo dài: cài lại Mplay mới nhất từ Mstore)" else "Mất kết nối")
        }
    }

    private fun readMessage(input: DataInputStream): ByteArray {
        val length = input.readInt()
        if (length < 0 || length > 16 * 1024 * 1024) throw IllegalStateException("bad length")
        val data = ByteArray(length)
        input.readFully(data)
        return data
    }

    private fun send(payload: ByteArray) {
        outgoing.offer(payload)
    }

    private fun startWriter(
        id: Int,
        output: DataOutputStream,
    ) {
        thread(name = "mplay-netplay-writer") {
            try {
                while (id == sessionId) {
                    val payload = outgoing.poll(500, TimeUnit.MILLISECONDS) ?: continue
                    output.writeInt(payload.size)
                    output.write(payload)
                    // Send several queued messages in one go.
                    while (outgoing.isNotEmpty()) {
                        val next = outgoing.poll() ?: break
                        output.writeInt(next.size)
                        output.write(next)
                    }
                    output.flush()
                }
            } catch (e: Exception) {
                Timber.w(e, "Netplay writer")
            }
        }
    }

    private fun startPinger(id: Int) {
        thread(name = "mplay-netplay-ping") {
            while (id == sessionId) {
                Thread.sleep(1000)
                val buffer = ByteBuffer.allocate(9).put(MSG_PING).putLong(System.nanoTime())
                send(buffer.array())
            }
        }
    }

    private fun handleControl(
        id: Int,
        message: JSONObject,
    ) {
        when (message.optString("op")) {
            "start" -> {
                resetFrameState()
                // Host: the game starts again from the power-on screen for both players.
                if (player == 1) resetBeforeSending = true
                statusFlow.value = statusFlow.value.copy(peerName = message.optString("peer"))
                if (player == 1) {
                    statusFlow.value = statusFlow.value.copy(phase = Phase.SYNCING, message = "Người chơi 2 đã vào, đang đồng bộ…")
                    pendingSendState = true
                } else {
                    statusFlow.value = statusFlow.value.copy(phase = Phase.SYNCING, message = "Đang nhận dữ liệu game…")
                }
                lastPeerMessageNs = System.nanoTime()
                // While playing the other side pings every second: 10s of silence = gone.
                runCatching { socket?.soTimeout = 10_000 }
                FrameHooks.controller = this
            }
            "bye" -> end(id, "Người chơi kia đã thoát · bạn chơi tiếp một mình")
            "peer_left" -> {
                // Player 2 left: the room stays open and the host plays on alone.
                runCatching { socket?.soTimeout = 0 }
                statusFlow.value =
                    statusFlow.value.copy(
                        phase = Phase.WAITING_PLAYER,
                        peerName = "",
                        knockName = null,
                        message = "Phòng ${statusFlow.value.room} · người chơi 2 đã thoát, phòng vẫn mở",
                    )
            }
            "knock_cancel" -> {
                // The player who asked gave up / the server stopped waiting: play on alone.
                statusFlow.value = statusFlow.value.copy(knockName = null)
                if (statusFlow.value.phase == Phase.WAITING_PLAYER) FrameHooks.controller = null
            }
            "knock" -> {
                // Someone wants to join while the host plays alone: pause and ask.
                statusFlow.value = statusFlow.value.copy(knockName = message.optString("name").ifBlank { "Một người chơi" })
                FrameHooks.controller = this
            }
        }
    }

    private fun handleBinary(message: ByteArray) {
        if (message.isEmpty()) return
        val buffer = ByteBuffer.wrap(message, 1, message.size - 1)
        when (message[0]) {
            MSG_INPUT -> {
                val targetFrame = buffer.int
                val mask = buffer.short.toInt() and 0xFFFF
                remoteInputs[targetFrame] = mask
            }
            MSG_STATE -> pendingRemoteState = unzip(message.copyOfRange(1, message.size))
            MSG_READY -> {
                // Inputs sent before the other side loaded the state belong to the old timeline.
                remoteInputs.clear()
                remoteHashes.clear()
                peerReady = true
            }
            MSG_HASH -> remoteHashes[buffer.int] = buffer.long
            MSG_PING -> send(ByteBuffer.allocate(9).put(MSG_PONG).putLong(buffer.long).array())
            MSG_PONG -> {
                val ping = (System.nanoTime() - buffer.long) / 1_000_000
                statusFlow.value = statusFlow.value.copy(pingMs = ping)
                adjustDelay(ping)
            }
        }
    }

    // ======================================================================================
    // Local input (called instead of sending events to the core)

    override fun onLocalKey(
        action: Int,
        keyCode: Int,
    ) {
        val index = KEYS.indexOf(keyCode)
        if (index < 0) return
        keyMask =
            if (action == KeyEvent.ACTION_DOWN) keyMask or (1 shl index) else keyMask and (1 shl index).inv()
    }

    override fun onLocalMotion(
        source: Int,
        xAxis: Float,
        yAxis: Float,
    ) {
        var mask = 0
        if (xAxis < -0.5f) mask = mask or LEFT_BIT
        if (xAxis > 0.5f) mask = mask or RIGHT_BIT
        if (yAxis < -0.5f) mask = mask or UP_BIT
        if (yAxis > 0.5f) mask = mask or DOWN_BIT
        when (source) {
            GLRetroView.MOTION_SOURCE_DPAD -> dpadMotionMask = mask
            GLRetroView.MOTION_SOURCE_ANALOG_LEFT -> stickMask = mask
        }
    }

    private fun currentLocalMask(): Int = keyMask or dpadMotionMask or stickMask

    // ======================================================================================
    // Frame control (GL thread)

    override fun beforeFrame(): Boolean {
        val status = statusFlow.value
        if (!status.isActive) {
            FrameHooks.controller = null
            releaseAll()
            return true
        }
        // Host alone in an open room (player 2 left / was refused): hand the game back.
        if (status.phase == Phase.WAITING_PLAYER && status.knockName == null && player == 1) {
            releaseAll()
            FrameHooks.controller = null
            return true
        }

        // Player 2: the host sent a fresh state (automatic re-sync) -> load it at this frame.
        if (status.phase == Phase.PLAYING && player == 2 && pendingRemoteState != null) {
            statusFlow.value = status.copy(phase = Phase.SYNCING)
        }

        if (statusFlow.value.phase == Phase.SYNCING) {
            if (player == 1) {
                if (pendingSendState) {
                    pendingSendState = false
                    peerReady = false
                    if (resetBeforeSending) {
                        resetBeforeSending = false
                        LibretroDroid.reset()
                    }
                    val state = LibretroDroid.serializeState()
                    // Compressed: a PS1 state is ~4.5 MB raw, about 1 MB zipped. Zipping takes a
                    // moment, so it runs on another thread (the game waits for player 2 anyway).
                    val id = sessionId
                    thread(name = "mplay-netplay-zip") {
                        val packed = byteArrayOf(MSG_STATE) + zip(state)
                        if (id == sessionId) send(packed)
                    }
                    resetInputs()
                }
                if (!peerReady) return false
                statusFlow.value = statusFlow.value.copy(phase = Phase.PLAYING, message = playingMessage())
            } else {
                val state = pendingRemoteState ?: return false
                pendingRemoteState = null
                LibretroDroid.unserializeState(state)
                resetInputs()
                localHashes.clear()
                send(byteArrayOf(MSG_READY))
                statusFlow.value = statusFlow.value.copy(phase = Phase.PLAYING, message = "")
            }
        }
        if (statusFlow.value.phase != Phase.PLAYING) return false

        // Send this device's buttons for (frame + delay). Every frame number is sent exactly
        // once, so the delay may change while playing (it follows the ping) without desync.
        val target = frame + inputDelay
        if (lastSentFrame < target) {
            val mask = currentLocalMask()
            for (t in (lastSentFrame + 1)..target) {
                localInputs[t] = mask
                send(ByteBuffer.allocate(7).put(MSG_INPUT).putInt(t).putShort(mask.toShort()).array())
            }
            lastSentFrame = target
        }

        val local = localInputs[frame] ?: 0
        val remote = remoteInputs[frame] ?: return waitForPeer() // wait for the other player
        if (waitingSinceNs != 0L) {
            waitingSinceNs = 0L
            lastWaitSecondsShown = -1
            if (statusFlow.value.message.startsWith("Đang chờ")) {
                statusFlow.value = statusFlow.value.copy(message = playingMessage())
            }
        }

        val myPort = player - 1
        applyMask(myPort, local)
        applyMask(1 - myPort, remote)

        if (frame > 0 && frame % hashInterval == 0 && !checkHash()) {
            // Host found a difference: send the game state again before running this frame.
            releaseAll()
            return false
        }

        localInputs.remove(frame - 1)
        remoteInputs.remove(frame - 1)
        frame++
        return true
    }

    /**
     * Called while the other player's buttons are missing. Shows a countdown and gives the
     * game back to this device when the other one is gone (no network) or stopped (app paused).
     * Returns true when the session ended and the frame may run locally.
     */
    private fun waitForPeer(): Boolean {
        val now = System.nanoTime()
        if (waitingSinceNs == 0L) waitingSinceNs = now
        val waited = now - waitingSinceNs
        val silent = now - lastPeerMessageNs
        if (silent > PEER_SILENT_NS || waited > PEER_STALLED_NS) {
            val message =
                if (silent > PEER_SILENT_NS) "Mất kết nối với máy kia · bạn chơi tiếp một mình"
                else "Máy kia dừng quá lâu · bạn chơi tiếp một mình"
            end(sessionId, message)
            releaseAll()
            FrameHooks.controller = null
            return true
        }
        if (waited > SHOW_WAIT_AFTER_NS) {
            val seconds = (waited / 1_000_000_000L).toInt()
            if (seconds != lastWaitSecondsShown) {
                lastWaitSecondsShown = seconds
                statusFlow.value = statusFlow.value.copy(message = "Đang chờ máy kia… ${seconds}s")
            }
        }
        return false
    }

    /**
     * Picks the input delay from the round-trip time of the last few pings: half the round
     * trip (one way) plus 2 frames for jitter. Goes up at once, comes down slowly.
     */
    private fun adjustDelay(pingMs: Long) {
        synchronized(recentPings) {
            recentPings.addLast(pingMs)
            while (recentPings.size > 6) recentPings.removeFirst()
            val worst = recentPings.maxOrNull() ?: pingMs
            val wanted = (Math.ceil(worst / 2.0 / 16.67).toInt() + 2).coerceIn(MIN_DELAY, MAX_DELAY)
            when {
                wanted > inputDelay -> {
                    inputDelay = wanted
                    lowerDelayVotes = 0
                }
                wanted < inputDelay -> {
                    if (++lowerDelayVotes >= 5) {
                        inputDelay--
                        lowerDelayVotes = 0
                    }
                }
                else -> lowerDelayVotes = 0
            }
        }
    }

    private fun resetInputs() {
        hashGeneration++
        frame = 0
        lastSentFrame = -1
        localInputs.clear()
        remoteInputs.clear()
        releaseAll()
    }

    private fun applyMask(
        port: Int,
        mask: Int,
    ) {
        val changed = appliedMask[port] xor mask
        if (changed == 0) return
        for (i in KEYS.indices) {
            val bit = 1 shl i
            if (changed and bit != 0) {
                val action = if (mask and bit != 0) KeyEvent.ACTION_DOWN else KeyEvent.ACTION_UP
                LibretroDroid.onKeyEvent(port, action, KEYS[i])
            }
        }
        appliedMask[port] = mask
    }

    private fun releaseAll() {
        for (port in 0..1) applyMask(port, 0)
    }

    private fun playingMessage(): String =
        when {
            resyncCount >= 5 -> "Hai máy lệch liên tục: hãy kiểm tra 2 máy dùng cùng một file game"
            else -> ""
        }

    /** Returns false when the host started an automatic re-sync. */
    private fun zip(data: ByteArray): ByteArray {
        val out = java.io.ByteArrayOutputStream(data.size / 3)
        java.util.zip.GZIPOutputStream(out).use { it.write(data) }
        return out.toByteArray()
    }

    private fun unzip(data: ByteArray): ByteArray =
        java.util.zip.GZIPInputStream(data.inputStream()).use { it.readBytes() }

    private fun checkHash(): Boolean {
        // Only the copy of the state is taken here (GL thread); the checksum, which takes
        // a while for a 4.5 MB PS1 state on a TV box, is computed on another thread.
        val state = LibretroDroid.serializeState()
        val wanted = if (state.size > BIG_STATE_BYTES) HASH_INTERVAL_BIG else HASH_INTERVAL
        if (wanted != hashInterval) {
            hashInterval = wanted
            localHashes.clear()
            remoteHashes.clear()
        }
        val checkpoint = frame
        val id = sessionId
        val generation = hashGeneration
        thread(name = "mplay-netplay-hash") {
            val crc = CRC32()
            crc.update(state)
            if (id != sessionId || generation != hashGeneration) return@thread
            localHashes[checkpoint] = crc.value
            send(ByteBuffer.allocate(13).put(MSG_HASH).putInt(checkpoint).putLong(crc.value).array())
        }
        // Compare with the previous checkpoint (the other side has sent it by now).
        // Only the host compares; it fixes a difference by sending its state again.
        if (player != 1) return true
        val previous = frame - hashInterval
        val mine = localHashes.remove(previous) ?: return true
        val theirs = remoteHashes.remove(previous) ?: return true
        if (mine == theirs) return true
        Timber.w("Netplay desync at frame $previous, re-syncing")
        resyncCount++
        localHashes.clear()
        remoteHashes.clear()
        pendingSendState = true
        peerReady = false
        statusFlow.value = statusFlow.value.copy(phase = Phase.SYNCING, message = "Đang đồng bộ lại…")
        return false
    }
}
