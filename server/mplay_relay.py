#!/usr/bin/env python3
"""
Mplay online relay server.

Two players connect over TCP. One creates a room and gets a 4-digit code, the other
joins with that code. After that the server just forwards messages between them
(button presses, save state at the start, checks). It never runs the game itself,
so it needs almost no CPU and very little bandwidth (~20 KB/s per room).

Message format, both directions: 4-byte big-endian length + payload.
First message from a client is JSON:
  {"op": "create", "game": "<rom checksum>", "name": "..."}  -> {"ok": true, "room": "1234", "player": 1}
  {"op": "join", "room": "1234", "game": "<rom checksum>"}   -> {"ok": true, "player": 2, "game": "..."}
When both are in, each side gets {"op": "start"}; then everything is relayed as-is.

Run:  python3 mplay_relay.py --port 7777
"""
import argparse
import asyncio
import json
import logging
import os
import random
import struct
import time

MAX_MESSAGE = 16 * 1024 * 1024  # save states of bigger systems fit; NES is a few KB
ROOM_TIMEOUT = 6 * 60 * 60  # an open room lives this long (the host pings it while playing alone)

log = logging.getLogger("mplay")


async def read_message(reader):
    header = await reader.readexactly(4)
    (length,) = struct.unpack(">I", header)
    if length > MAX_MESSAGE:
        raise ValueError("message too big")
    return await reader.readexactly(length)


def write_message(writer, payload: bytes):
    writer.write(struct.pack(">I", len(payload)) + payload)


def write_json(writer, obj):
    write_message(writer, json.dumps(obj).encode())


class Room:
    def __init__(self, code, game, hello):
        self.code = code
        self.game = game
        self.game_name = str(hello.get("game_name", ""))[:80]
        self.system = str(hello.get("system", ""))[:20]
        self.host_name = str(hello.get("name", ""))[:40]
        self.password = str(hello.get("password", ""))[:40]
        self.created = time.time()
        self.players = {}  # 1 / 2 -> writer
        self.ready = asyncio.Event()
        self.knock = None  # future: the host's yes / no for the player asking to join
        self.guest_left = asyncio.Event()  # player 2 left: the host plays on alone, room stays open


rooms: dict[str, Room] = {}


def new_code():
    for _ in range(1000):
        code = f"{random.randint(0, 9999):04d}"
        if code not in rooms:
            return code
    raise RuntimeError("no free room code")


KNOCK_TIMEOUT = 40  # how long a player asking to join waits for the host's answer
PEER_TIMEOUT = 15  # players ping every second; this much silence means the device is gone


async def relay(reader, other_writer):
    while True:
        payload = await asyncio.wait_for(read_message(reader), PEER_TIMEOUT)
        write_message(other_writer, payload)
        await other_writer.drain()


# ---------- device statistics ("máy nào đã cài") ----------
STATS_DIR = os.environ.get("MPLAY_STATS_DIR", "/var/lib/mplay")
STATS_FILE = os.path.join(STATS_DIR, "devices.json")
STATS_TABLE = os.path.join(STATS_DIR, "thiet-bi.txt")
STATS_WEB = os.environ.get("MPLAY_STATS_WEB", "")  # secret web folder for the phone page
_devices = None


def _load_devices():
    global _devices
    if _devices is None:
        try:
            with open(STATS_FILE, encoding="utf-8") as f:
                _devices = json.load(f)
        except Exception:
            _devices = {}
    return _devices


def record_device(info):
    """Keeps one line per install: model, Android, app version, name, first/last seen, opens."""
    install_id = str(info.get("id", ""))[:64]
    if not install_id:
        return
    devices = _load_devices()
    now = time.strftime("%Y-%m-%d %H:%M")
    d = devices.get(install_id) or {"first": now, "opens": 0}
    d.update(
        model=str(info.get("model", ""))[:60],
        android=str(info.get("android", ""))[:20],
        app=str(info.get("app", ""))[:30],
        name=str(info.get("name", ""))[:40],
        tv=bool(info.get("tv", False)),
        last=now,
    )
    d["opens"] = int(d.get("opens", 0)) + 1
    devices[install_id] = d
    try:
        os.makedirs(STATS_DIR, exist_ok=True)
        tmp = STATS_FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(devices, f, ensure_ascii=False, indent=1)
        os.replace(tmp, STATS_FILE)
        rows = sorted(devices.values(), key=lambda x: x.get("last", ""), reverse=True)
        with open(STATS_TABLE, "w", encoding="utf-8") as f:
            f.write(f"TONG SO MAY DA CAI MPLAY: {len(rows)}\n")
            f.write(f"{'Lan cuoi mo':16}  {'Cai luc':16}  {'So lan':>6}  {'Loai':4}  {'Dong may':28}  {'Android':8}  {'Ban app':16}  Ten\n")
            for r in rows:
                f.write(
                    f"{r.get('last',''):16}  {r.get('first',''):16}  {r.get('opens',0):>6}  "
                    f"{'TV' if r.get('tv') else 'DT':4}  {r.get('model',''):28.28}  {r.get('android',''):8.8}  "
                    f"{r.get('app',''):16.16}  {r.get('name','')}\n"
                )
    except Exception as e:
        log.warning("cannot save device stats: %s", e)
    write_stats_page()


def write_stats_page():
    """Mobile-friendly page at the secret link printed by install.sh."""
    if not STATS_WEB:
        return
    import html

    rows = sorted(_load_devices().values(), key=lambda x: x.get("last", ""), reverse=True)
    today = time.strftime("%Y-%m-%d")
    active = sum(1 for r in rows if r.get("last", "").startswith(today))
    tv = sum(1 for r in rows if r.get("tv"))
    cards = []
    for r in rows:
        e = lambda k: html.escape(str(r.get(k, "")))
        cards.append(
            f"<div class=c><b>{e('model')}</b> <span class=t>{'📺 TV' if r.get('tv') else '📱 Điện thoại'}</span>"
            f"<div>Android {e('android')} · {e('app')}</div>"
            f"<div>Tên: {e('name') or '—'} · mở {r.get('opens', 0)} ngày</div>"
            f"<div class=d>Cài: {e('first')} · Lần cuối: {e('last')}</div></div>"
        )
    page = (
        "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>"
        "<meta http-equiv=refresh content=60><title>Mplay - máy đã cài</title>"
        "<style>body{font-family:sans-serif;background:#17132A;color:#fff;margin:0;padding:14px}"
        ".s{display:flex;gap:8px;margin:10px 0}.s div{flex:1;background:#2E2652;border-radius:12px;padding:10px;text-align:center}"
        ".s b{display:block;font-size:26px;color:#FFD23F}.c{background:#241D42;border-radius:12px;padding:10px;margin:8px 0;line-height:1.5}"
        ".t{float:right;color:#B388FF}.d{color:#aaa;font-size:13px}</style>"
        f"<h2>🎮 Mplay — máy đã cài</h2><div class=s><div><b>{len(rows)}</b>Tổng số máy</div>"
        f"<div><b>{active}</b>Mở hôm nay</div><div><b>{tv}</b>TV / máy chiếu</div></div>"
        f"<div class=d>Cập nhật: {time.strftime('%Y-%m-%d %H:%M')} (tự làm mới mỗi phút)</div>"
        f"<a href=gopy.html style='display:block;margin:10px 0;padding:12px;background:#5b3fd6;color:#fff;border-radius:12px;text-align:center;text-decoration:none'>"
        f"💬 Góp ý người chơi ({sum(1 for x in fb_list() if x.get('st') == 'moi')} mới)</a>"
        + "".join(cards)
    )
    try:
        os.makedirs(STATS_WEB, exist_ok=True)
        tmp = os.path.join(STATS_WEB, "index.html.tmp")
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(page)
        os.replace(tmp, os.path.join(STATS_WEB, "index.html"))
    except Exception as e:
        log.warning("cannot write stats page: %s", e)


async def host_relay(reader, room):
    """Forwards the host's messages to player 2 until player 2 leaves (returns) or the host
    leaves (raises). The host pings every second, so a guest leaving is noticed quickly."""
    while True:
        payload = await asyncio.wait_for(read_message(reader), PEER_TIMEOUT)
        if room.guest_left.is_set():
            return
        guest = room.players.get(2)
        if guest is None:
            return
        try:
            write_message(guest, payload)
            await guest.drain()
        except (ConnectionError, RuntimeError):
            room.players.pop(2, None)
            return


async def wait_for_guest(reader, room):
    """Waits for player 2 while watching the host's connection, so the room disappears from
    the list as soon as the host leaves (the host pings every second while waiting).
    Returns a read that is still running when the guest arrived (or None)."""
    deadline = time.time() + ROOM_TIMEOUT
    ready_task = asyncio.create_task(room.ready.wait())
    pending_read = None
    try:
        while not room.ready.is_set():
            if pending_read is None:
                pending_read = asyncio.create_task(asyncio.wait_for(read_message(reader), PEER_TIMEOUT))
            left = deadline - time.time()
            if left <= 0:
                raise asyncio.TimeoutError
            done, _ = await asyncio.wait({pending_read, ready_task}, timeout=left, return_when=asyncio.FIRST_COMPLETED)
            if pending_read in done:
                payload = pending_read.result()  # raises when the host left
                pending_read = None
                # The host's answer to "someone wants to join"; everything else (pings) is dropped.
                if payload[:1] == b"{" and room.knock is not None and not room.knock.done():
                    try:
                        reply = json.loads(payload)
                    except ValueError:
                        reply = {}
                    if reply.get("op") == "knock_reply":
                        room.knock.set_result(bool(reply.get("accept")))
        return pending_read
    except BaseException:
        if pending_read is not None:
            pending_read.cancel()
        raise
    finally:
        ready_task.cancel()


async def handle(reader, writer):
    peer = writer.get_extra_info("peername")
    room = None
    player = 0
    pending_read = None
    try:
        hello = json.loads(await asyncio.wait_for(read_message(reader), 30))
        op = hello.get("op")
        if op == "stats":
            record_device(hello)
            write_json(writer, {"op": "ok"})
            await writer.drain()
            return
        if op == "create":
            room = Room(new_code(), hello.get("game", ""), hello)
            rooms[room.code] = room
            player = 1
            room.players[1] = writer
            write_json(writer, {"ok": True, "room": room.code, "player": 1})
            await writer.drain()
            log.info("%s created room %s", peer, room.code)
            pending_read = await wait_for_guest(reader, room)
        elif op == "list":
            write_json(writer, {"ok": True, "rooms": [
                {
                    "room": r.code,
                    "game": r.game,
                    "game_name": r.game_name,
                    "system": r.system,
                    "host": r.host_name,
                    "locked": bool(r.password),
                    "status": "playing" if 2 in r.players else "waiting",
                }
                for r in sorted(rooms.values(), key=lambda r: r.created, reverse=True)
                if 1 in r.players
            ] + ([
                # Rooms of the web games (Cờ tướng, Tá lả…) for apps that can open them.
                {
                    "room": c,
                    "game": r["game"],
                    "game_name": WEB_GAME_NAMES.get(r["game"], r["game"]),
                    "system": "web",
                    "host": r["names"].get(1, ""),
                    "locked": False,
                    "status": "playing" if len(r["players"]) >= r["max"] else "waiting",
                    "path": f"/games/{r['game']}/",
                    "count": len(r["players"]),
                    "max": r["max"],
                }
                for c, r in sorted(xq_rooms.items(), key=lambda kv: -kv[1]["created"])
            ] if hello.get("web") else [])})
            await writer.drain()
            return
        elif op == "join":
            candidate = rooms.get(str(hello.get("room", "")))
            if candidate is None or 2 in candidate.players:
                write_json(writer, {"ok": False, "error": "Không tìm thấy phòng hoặc phòng đã đủ người"})
                await writer.drain()
                return
            if candidate.password and str(hello.get("password", "")) != candidate.password:
                write_json(writer, {"ok": False, "error": "Sai mật khẩu phòng"})
                await writer.drain()
                return
            if candidate.game and hello.get("game") and candidate.game != hello.get("game"):
                write_json(writer, {"ok": False, "error": "Hai máy đang mở hai game khác nhau"})
                await writer.drain()
                return
            # Ask the host first (the host may be playing alone): wait for yes / no.
            if candidate.knock is not None and not candidate.knock.done():
                write_json(writer, {"ok": False, "error": "Đang có người khác xin vào phòng này, thử lại sau ít giây"})
                await writer.drain()
                return
            guest_name = str(hello.get("name", ""))[:40]
            candidate.knock = asyncio.get_running_loop().create_future()
            host_writer = candidate.players.get(1)
            if host_writer is None:
                write_json(writer, {"ok": False, "error": "Không tìm thấy phòng hoặc phòng đã đủ người"})
                await writer.drain()
                return
            write_json(host_writer, {"op": "knock", "name": guest_name})
            await host_writer.drain()
            answered = True
            try:
                accepted = await asyncio.wait_for(asyncio.shield(candidate.knock), KNOCK_TIMEOUT)
            except asyncio.TimeoutError:
                accepted = False
                answered = False
            finally:
                if not candidate.knock.done():
                    candidate.knock.cancel()
            if not answered and candidate.players.get(1) is host_writer:
                # Tell the host to close the question and play on.
                try:
                    write_json(host_writer, {"op": "knock_cancel"})
                    await host_writer.drain()
                except Exception:
                    pass
            if not accepted or candidate.code not in rooms or 2 in candidate.players:
                write_json(writer, {"ok": False, "error": "Chủ phòng chưa đồng ý cho vào (hoặc không trả lời)"})
                await writer.drain()
                return
            room = candidate
            player = 2
            room.players[2] = writer
            room.guest_name = guest_name
            write_json(writer, {"ok": True, "room": room.code, "player": 2, "game": room.game})
            await writer.drain()
            log.info("%s joined room %s", peer, room.code)
            room.ready.set()
        else:
            write_json(writer, {"ok": False, "error": "unknown op"})
            return

        if player == 2:
            host = room.players[1]
            write_json(writer, {"op": "start", "peer": room.host_name})
            await writer.drain()
            await relay(reader, host)
        else:
            # The host may welcome one player after another: when player 2 leaves, the room
            # goes back to "waiting" and the host keeps playing alone.
            while True:
                guest = room.players[2]
                write_json(writer, {"op": "start", "peer": getattr(room, "guest_name", "")})
                await writer.drain()
                if pending_read is not None:
                    # A read started while waiting for the guest: forward what it gets.
                    payload = await pending_read
                    try:
                        write_message(guest, payload)
                        await guest.drain()
                    except (ConnectionError, RuntimeError):
                        room.guest_left.set()
                if not room.guest_left.is_set():
                    await host_relay(reader, room)
                room.ready.clear()
                room.guest_left.clear()
                room.knock = None
                write_json(writer, {"op": "peer_left"})
                await writer.drain()
                log.info("guest left room %s, host plays on", room.code)
                pending_read = await wait_for_guest(reader, room)
    except (asyncio.IncompleteReadError, ConnectionError, asyncio.TimeoutError, ValueError, json.JSONDecodeError):
        pass
    except Exception:  # keep the server alive whatever a client sends
        log.exception("client error")
    finally:
        if room is not None and player == 2 and 1 in room.players and room.code in rooms:
            # Only the guest left: keep the room, the host plays on alone.
            room.players.pop(2, None)
            room.guest_left.set()
            room = None
        if room is not None:
            if player == 1 and room.knock is not None and not room.knock.done():
                room.knock.set_result(False)
            room.players.pop(player, None)
            # Tell the other player the match is over, then close the room.
            for w in list(room.players.values()):
                try:
                    write_json(w, {"op": "bye"})
                    w.close()
                except Exception:
                    pass
            room.players.clear()
            rooms.pop(room.code, None)
        writer.close()


async def cleanup():
    while True:
        await asyncio.sleep(60)
        now = time.time()
        for code, room in list(rooms.items()):
            if not room.ready.is_set() and now - room.created > ROOM_TIMEOUT:
                rooms.pop(code, None)



# ---------------------------------------------------------------------------- mini games
# Turn-based web games (Cờ tướng…) talk WebSocket to /ws/<game>; nginx forwards it here.
import base64
import hashlib

WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
WS_MAX = 512 * 1024  # a device-transfer packet carries every game save of the device
xq_rooms = {}  # code -> {"game", "max", "players": {slot: writer}, "names": {slot: str}, "conns": {slot: conn}}
# Players per room for each web game (card games seat 4; the host's device plays the empty seats).
ROOM_SIZE = {"tienlen": 4, "tala": 4, "sam": 4, "chan": 4, "tank": 4, "phaothu": 8}
WEB_GAME_NAMES = {"cotuong": "Cờ tướng", "covua": "Cờ vua", "caro": "Cờ caro", "tienlen": "Tiến lên", "tala": "Tá lả", "sam": "Sâm lốc", "chan": "Chắn", "tank": "Xe tăng", "rubik": "Rubik", "vuon": "Cây và Ma", "thuvuong": "Thú Vương Ký", "phaothu": "Biệt Đội Bùm"}
# Messages the server handles itself; every other message is passed on between the players.
SERVER_OPS = {"list", "create", "join", "knock_reply", "leave", "kick"}


async def ws_read(reader):
    """One WebSocket message: (opcode, bytes)."""
    head = await reader.readexactly(2)
    opcode = head[0] & 0x0F
    masked = head[1] & 0x80
    length = head[1] & 0x7F
    if length == 126:
        length = struct.unpack(">H", await reader.readexactly(2))[0]
    elif length == 127:
        length = struct.unpack(">Q", await reader.readexactly(8))[0]
    if length > WS_MAX:
        raise ValueError("ws frame too big")
    mask = await reader.readexactly(4) if masked else b"\0\0\0\0"
    data = await reader.readexactly(length)
    if masked and length:
        m = (mask * (length // 4 + 1))[:length]
        data = (int.from_bytes(data, "big") ^ int.from_bytes(m, "big")).to_bytes(length, "big")
    return opcode, data


def ws_send(writer, obj):
    payload = json.dumps(obj, ensure_ascii=False).encode()
    n = len(payload)
    if n < 126:
        head = bytes([0x81, n])
    elif n < 65536:
        head = bytes([0x81, 126]) + struct.pack(">H", n)
    else:
        head = bytes([0x81, 127]) + struct.pack(">Q", n)
    try:
        writer.write(head + payload)
    except Exception:
        pass


def room_names(room):
    return {str(k): v for k, v in room["names"].items()}


def xq_knock_answer(code, guest_conn, accept, timed_out):
    """The host said yes / no (or nobody answered in time) to the player asking to join."""
    room = xq_rooms.get(code)
    if not room or not room.get("knock") or room["knock"]["conn"] is not guest_conn:
        return
    knock = room.pop("knock")
    guest_conn["knocking"] = None
    writer, name = knock["writer"], knock["name"]
    free = [s for s in range(2, room["max"] + 1) if s not in room["players"]]
    if not accept or not free:
        ws_send(writer, {"op": "error", "msg": "Chủ phòng chưa đồng ý cho vào." if not accept else "Phòng đã đủ người."})
        if timed_out:
            ws_send(room["players"][1], {"op": "knock_cancel"})
        return
    slot = free[0]
    room["players"][slot] = writer
    room["names"][slot] = name
    room["conns"][slot] = guest_conn
    guest_conn["room"], guest_conn["slot"] = code, slot
    if room["max"] == 2:
        # Two-player board games: both start a new game (host plays first).
        ws_send(room["players"][1], {"op": "start", "color": "r", "peer": name, "room": code})
        ws_send(writer, {"op": "start", "color": "b", "peer": room["names"][1], "room": code})
    else:
        names = room_names(room)
        ws_send(writer, {"op": "welcome", "room": code, "slot": slot, "names": names})
        for s, w in room["players"].items():
            if s != slot:
                ws_send(w, {"op": "joined", "slot": slot, "name": name, "names": names})


def xq_cancel_knock(conn):
    code = conn.get("knocking")
    conn["knocking"] = None
    room = xq_rooms.get(code) if code else None
    if room and room.get("knock") and room["knock"]["conn"] is conn:
        room.pop("knock", None)
        ws_send(room["players"][1], {"op": "knock_cancel"})


def xq_leave(conn):
    xq_cancel_knock(conn)
    code, slot = conn.get("room"), conn.get("slot")
    conn["room"] = None
    room = xq_rooms.get(code)
    if not room:
        return
    if slot != 1:
        # A guest left: the room stays open, the host plays on (alone or with the others).
        name = room["names"].pop(slot, "")
        room["players"].pop(slot, None)
        room["conns"].pop(slot, None)
        for w in room["players"].values():
            ws_send(w, {"op": "peer_left", "slot": slot, "name": name, "names": room_names(room)})
        return
    xq_rooms.pop(code, None)
    knock = room.get("knock")
    if knock:
        knock["conn"]["knocking"] = None
        ws_send(knock["writer"], {"op": "error", "msg": "Chủ phòng đã đóng phòng."})
    for s, w in room["players"].items():
        if s == 1:
            continue
        ws_send(w, {"op": "peer_left", "slot": 1, "host": True})
        other_conn = room["conns"].get(s)
        if other_conn is not None:
            other_conn["room"] = None


async def ws_handle(reader, writer):
    conn = {"room": None, "slot": 0, "knocking": None}
    game = "cotuong"
    try:
        request = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 15)
        lines = request.decode("latin-1").split("\r\n")
        path = lines[0].split(" ")[1] if " " in lines[0] else "/"
        game = path.split("?")[0].rstrip("/").split("/")[-1][:20] or "cotuong"
        headers = {}
        for line in lines[1:]:
            if ":" in line:
                k, v = line.split(":", 1)
                headers[k.strip().lower()] = v.strip()
        key = headers.get("sec-websocket-key")
        if not key:
            writer.write(b"HTTP/1.1 400 Bad Request\r\n\r\n")
            return
        accept = base64.b64encode(hashlib.sha1((key + WS_GUID).encode()).digest()).decode()
        writer.write(
            (
                "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
            ).encode()
        )
        await writer.drain()
        size = ROOM_SIZE.get(game, 2)
        while True:
            opcode, data = await asyncio.wait_for(ws_read(reader), 120)
            if opcode == 8:  # close
                break
            if opcode == 9:  # ping -> pong
                writer.write(bytes([0x8A, len(data)]) + data)
                continue
            if opcode != 1:
                continue
            msg = json.loads(data.decode("utf-8"))
            if not isinstance(msg, dict):
                continue
            op = msg.get("op")
            if isinstance(op, str) and op.startswith("xf_"):
                ws_send(writer, xf_op(msg, conn))
                continue
            if isinstance(op, str) and op.startswith("fb_"):
                ans = fb_op(game, msg, conn)
                if ans:
                    ws_send(writer, ans)
                continue
            if op == "rank_add":
                now = time.time()
                if now - conn.get("rank_t", 0) >= 10:  # one result per 10 s per connection
                    conn["rank_t"] = now
                    rank_add(game, msg)
                continue
            if op == "rank_top":
                ws_send(writer, rank_top(game, str(msg.get("id") or "")[:40]))
                continue
            if op == "list":
                rooms = [
                    {"room": c, "host": r["names"][1], "count": len(r["players"]), "max": r["max"]}
                    for c, r in sorted(xq_rooms.items(), key=lambda kv: -kv[1]["created"])
                    if r["game"] == game and len(r["players"]) < r["max"]
                ]
                ws_send(writer, {"op": "rooms", "rooms": rooms[:30]})
            elif op == "create":
                xq_leave(conn)
                code = None
                for _ in range(50):
                    c = f"{random.randint(0, 9999):04d}"
                    if c not in xq_rooms:
                        code = c
                        break
                if code is None:
                    ws_send(writer, {"op": "error", "msg": "Máy chủ đang bận, thử lại sau."})
                    continue
                name = str(msg.get("name") or "Người chơi")[:20]
                xq_rooms[code] = {
                    "game": game, "created": time.time(), "max": size,
                    "players": {1: writer}, "names": {1: name}, "conns": {1: conn},
                }
                conn["room"], conn["slot"] = code, 1
                ws_send(writer, {"op": "created", "room": code, "slot": 1, "max": size})
                log.info("%s room %s created by %s", game, code, name)
            elif op == "join":
                # Ask the host first, like the emulator rooms.
                code = str(msg.get("room") or "")
                room = xq_rooms.get(code)
                if not room or room["game"] != game or len(room["players"]) >= room["max"]:
                    ws_send(writer, {"op": "error", "msg": "Phòng không còn hoặc đã đủ người."})
                    continue
                if room.get("knock"):
                    ws_send(writer, {"op": "error", "msg": "Đang có người khác xin vào phòng này, thử lại sau."})
                    continue
                xq_leave(conn)
                name = str(msg.get("name") or "Người chơi")[:20]
                room["knock"] = {"writer": writer, "conn": conn, "name": name}
                conn["knocking"] = code
                ws_send(room["players"][1], {"op": "knock", "name": name})
                ws_send(writer, {"op": "waiting", "room": code, "host": room["names"][1]})
                asyncio.get_running_loop().call_later(KNOCK_TIMEOUT, xq_knock_answer, code, conn, False, True)
            elif op == "knock_reply":
                room = xq_rooms.get(conn.get("room"))
                if room and conn.get("slot") == 1 and room.get("knock"):
                    xq_knock_answer(conn["room"], room["knock"]["conn"], bool(msg.get("accept")), False)
            elif op == "leave":
                xq_leave(conn)
            elif isinstance(op, str) and op not in SERVER_OPS and len(op) <= 20:
                # Game messages: to one player ("to": slot) or to everybody else in the room.
                room = xq_rooms.get(conn.get("room"))
                if room:
                    msg["from"] = conn["slot"]
                    to = msg.get("to")
                    for s, w in room["players"].items():
                        if s != conn["slot"] and (to is None or to == s):
                            ws_send(w, msg)
            await writer.drain()
    except (asyncio.IncompleteReadError, ConnectionError, asyncio.TimeoutError, ValueError, json.JSONDecodeError, asyncio.LimitOverrunError):
        pass
    except Exception:
        log.exception("ws error")
    finally:
        xq_leave(conn)
        try:
            writer.close()
        except Exception:
            pass


WEB_ROOT = os.environ.get("MPLAY_LIVE_DIR", "/var/www/mplay/live")

# ---- win-rate leaderboard for the web games (players report their own results after each match)
RANK_DIR = os.environ.get("MPLAY_DATA_DIR", os.path.dirname(os.path.abspath(__file__)))
RANK_MIN = 10  # matches needed before a player shows in the top list
ranks = {}  # game -> {player id: {"n": name, "w": wins, "l": losses, "ow": online wins, "ol": online losses, "t": last time}}
ranks_dirty = set()


def rank_table(game):
    if game not in ranks:
        try:
            with open(os.path.join(RANK_DIR, f"rank_{game}.json"), encoding="utf-8") as f:
                ranks[game] = json.load(f)
        except Exception:
            ranks[game] = {}
    return ranks[game]


def rank_add(game, msg):
    pid = str(msg.get("id") or "")[:40]
    if not pid:
        return
    t = rank_table(game)
    r = t.setdefault(pid, {"n": "", "w": 0, "l": 0, "ow": 0, "ol": 0, "t": 0})
    r["n"] = str(msg.get("name") or "Người chơi")[:20]
    win, online = bool(msg.get("win")), bool(msg.get("online"))
    r["w" if win else "l"] += 1
    if online:
        r["ow" if win else "ol"] += 1
    r["t"] = int(time.time())
    ranks_dirty.add(game)


def rank_top(game, pid=None, n=20):
    t = rank_table(game)
    rows = []
    for k, r in t.items():
        m = r["w"] + r["l"]
        rows.append({"id": k, "n": r["n"], "w": r["w"], "m": m, "ow": r["ow"], "om": r["ow"] + r["ol"], "rate": round(100.0 * r["w"] / m, 1) if m else 0})
    ok = sorted([x for x in rows if x["m"] >= RANK_MIN], key=lambda x: (-x["rate"], -x["w"], x["n"]))
    me = None
    for i, x in enumerate(ok):
        if x["id"] == pid:
            me = dict(x, pos=i + 1)
    if me is None and pid:
        me = next((x for x in rows if x["id"] == pid), None)
    for x in ok[:n]:
        x.pop("id", None)
    if me:
        me = {k: v for k, v in me.items() if k != "id"}
    return {"op": "rank", "top": ok[:n], "me": me, "min": RANK_MIN, "players": len(rows)}


async def save_ranks():
    while True:
        await asyncio.sleep(20)
        for game in list(ranks_dirty):
            ranks_dirty.discard(game)
            try:
                tmp = os.path.join(RANK_DIR, f"rank_{game}.json.tmp")
                with open(tmp, "w", encoding="utf-8") as f:
                    json.dump(ranks[game], f, ensure_ascii=False)
                os.replace(tmp, os.path.join(RANK_DIR, f"rank_{game}.json"))
            except Exception:
                log.exception("rank save")


# ---- player feedback ("Góp ý"): players send notes from any web game, the team answers / edits / deletes
# them on the secret page /tk-<token>/gopy.html (the token is the admin key, same as the stats page).
FB_FILE = os.path.join(STATS_DIR, "gopy.json")
FB_STATES = ("moi", "xem", "sua", "khong")
_feedback = None


def fb_list():
    global _feedback
    if _feedback is None:
        try:
            with open(FB_FILE, encoding="utf-8") as f:
                _feedback = json.load(f)
        except Exception:
            _feedback = []
    return _feedback


def fb_save():
    try:
        os.makedirs(STATS_DIR, exist_ok=True)
        tmp = FB_FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(fb_list(), f, ensure_ascii=False, indent=1)
        os.replace(tmp, FB_FILE)
    except Exception as e:
        log.warning("cannot save feedback: %s", e)


def admin_key():
    try:
        with open(os.path.join(STATS_DIR, "web_token"), encoding="utf-8") as f:
            return f.read().strip()
    except Exception:
        return ""


def fb_public(f, admin=False):
    keys = ("fid", "game", "n", "text", "d", "st", "reply", "rd") + (("pid",) if admin else ())
    return {k: f.get(k, "") for k in keys}


def fb_op(game, msg, conn):
    """Feedback ops; returns the answer to send, or None when the op is not a feedback op."""
    op = msg.get("op")
    if op == "fb_add":
        now = time.time()
        if now - conn.get("fb_t", 0) < 20:
            return {"op": "fb_ok", "err": "Bạn vừa gửi rồi, chờ một chút nhé"}
        text = str(msg.get("text") or "").strip()[:500]
        pid = str(msg.get("id") or "")[:40]
        if len(text) < 3 or not pid:
            return {"op": "fb_ok", "err": "Góp ý ngắn quá"}
        items = fb_list()
        if sum(1 for f in items if f.get("pid") == pid and f.get("st") == "moi") >= 20:
            return {"op": "fb_ok", "err": "Bạn đã gửi nhiều góp ý chưa được đọc, chờ đội làm game trả lời nhé"}
        conn["fb_t"] = now
        items.append({"fid": f"{int(now * 1000):x}{random.randint(0, 255):02x}", "game": game, "pid": pid,
                      "n": str(msg.get("name") or "Người chơi")[:30], "text": text,
                      "d": time.strftime("%d/%m/%Y %H:%M"), "st": "moi", "reply": "", "rd": ""})
        del items[:-3000]
        fb_save()
        return {"op": "fb_ok"}
    if op == "fb_mine":
        pid = str(msg.get("id") or "")[:40]
        mine = [fb_public(f) for f in fb_list() if pid and f.get("pid") == pid]
        return {"op": "fb_mine", "list": mine[::-1][:20]}
    if op in ("fb_all", "fb_edit", "fb_del"):
        key = admin_key()
        if not key or str(msg.get("key") or "") != key:
            return {"op": "fb_err", "err": "Sai mã quản trị"}
        items = fb_list()
        if op == "fb_edit" or op == "fb_del":
            fid = str(msg.get("fid") or "")
            f = next((x for x in items if x.get("fid") == fid), None)
            if f is not None:
                if op == "fb_del":
                    items.remove(f)
                else:
                    if "text" in msg:
                        f["text"] = str(msg.get("text") or "")[:500]
                    if "reply" in msg:
                        r = str(msg.get("reply") or "")[:500]
                        if r != f.get("reply"):
                            f["rd"] = time.strftime("%d/%m/%Y %H:%M") if r else ""
                        f["reply"] = r
                    if msg.get("st") in FB_STATES:
                        f["st"] = msg["st"]
                fb_save()
        return {"op": "fb_all", "list": [fb_public(f, True) for f in items[::-1]]}
    return None


# ------------------------------------------------------------------ device transfer (Chuyển thiết bị)
# One device uploads all its game saves and gets a 6-digit code; another device enters the code
# within 15 minutes and receives them. A code works once. Kept in memory only.
XF_TTL = 15 * 60
xf_store = {}  # code -> (expires, data)


def xf_op(msg, conn):
    op = msg.get("op")
    now = time.time()
    for c in [c for c, v in xf_store.items() if v[0] < now]:
        del xf_store[c]
    if op == "xf_put":
        data = msg.get("data")
        if not isinstance(data, str) or not data or len(data) > 480 * 1024:
            return {"op": "xf_code", "err": "Dữ liệu không hợp lệ hoặc quá lớn"}
        if now - conn.get("xf_t", 0) < 10:
            return {"op": "xf_code", "err": "Chờ vài giây rồi thử lại nhé"}
        conn["xf_t"] = now
        if len(xf_store) > 2000:
            return {"op": "xf_code", "err": "Máy chủ đang bận, thử lại sau"}
        code = f"{random.randint(0, 999999):06d}"
        while code in xf_store:
            code = f"{random.randint(0, 999999):06d}"
        xf_store[code] = (now + XF_TTL, data)
        return {"op": "xf_code", "code": code, "ttl": XF_TTL}
    if op == "xf_get":
        tries = [t for t in conn.get("xf_tries", []) if now - t < 60]
        if len(tries) >= 8:
            return {"op": "xf_data", "err": "Nhập sai nhiều lần, chờ 1 phút rồi thử lại"}
        tries.append(now)
        conn["xf_tries"] = tries
        code = "".join(ch for ch in str(msg.get("code") or "") if ch.isdigit())[:6]
        item = xf_store.pop(code, None)
        if not item:
            return {"op": "xf_data", "err": "Mã sai hoặc đã hết hạn (mã dùng được 15 phút, 1 lần)"}
        return {"op": "xf_data", "data": item[1]}
    return {"op": "xf_err", "err": "?"}


GOPY_PAGE = r"""<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>
<title>Mplay - Góp ý người chơi</title>
<style>body{font-family:sans-serif;background:#17132A;color:#fff;margin:0;padding:12px}
h2{margin:6px 0}.bar{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}
select,button,textarea{font-family:inherit;font-size:15px;border-radius:10px;border:0;padding:8px 10px}
button{background:#5b3fd6;color:#fff}button.del{background:#b33}button.ok{background:#2a8a4a}
.c{background:#241D42;border-radius:12px;padding:10px;margin:10px 0;line-height:1.45}
.c.moi{border-left:5px solid #FFD23F}.m{color:#aaa;font-size:13px}textarea{width:100%;box-sizing:border-box;min-height:60px;background:#fff;color:#000;margin:4px 0}
#st{color:#FFD23F}</style>
<h2>💬 Góp ý người chơi</h2><div id=st>Đang kết nối…</div>
<div class=bar><select id=fg><option value="">Tất cả game</option></select>
<select id=fs><option value="">Mọi trạng thái</option><option value=moi>🆕 Mới gửi</option><option value=xem>👀 Đã xem</option>
<option value=sua>✅ Đã sửa</option><option value=khong>🚫 Chưa làm được</option></select><button onclick=load()>↻ Tải lại</button></div>
<div id=list></div>
<script>
var KEY=(location.pathname.match(/tk-([0-9a-f]+)/)||[])[1]||"",ws,ALL=[],ST={moi:"🆕 Mới gửi",xem:"👀 Đã xem",sua:"✅ Đã sửa",khong:"🚫 Chưa làm được"};
function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function send(o){o.key=KEY;if(ws&&ws.readyState==1)ws.send(JSON.stringify(o));else{conn(function(){ws.send(JSON.stringify(o))})}}
function conn(f){ws=new WebSocket((location.protocol=="https:"?"wss://":"ws://")+location.host+"/ws/admin");
 ws.onopen=function(){document.getElementById("st").textContent="";f&&f()};
 ws.onclose=function(){document.getElementById("st").textContent="Mất kết nối — bấm Tải lại"};
 ws.onmessage=function(e){var d=JSON.parse(e.data);if(d.op=="fb_err"){document.getElementById("st").textContent=d.err}if(d.op=="fb_all"){ALL=d.list;draw()}}}
function load(){send({op:"fb_all"})}
function draw(){var g=document.getElementById("fg"),s=document.getElementById("fs").value,gv=g.value,games={};
 ALL.forEach(function(f){games[f.game]=1});var o='<option value="">Tất cả game</option>';Object.keys(games).sort().forEach(function(k){o+='<option'+(k==gv?' selected':'')+'>'+esc(k)+'</option>'});g.innerHTML=o;
 var rows=ALL.filter(function(f){return(!gv||f.game==gv)&&(!s||f.st==s)}),nm=ALL.filter(function(f){return f.st=="moi"}).length;
 document.getElementById("st").textContent="Tổng "+ALL.length+" góp ý · "+nm+" mới chưa đọc";
 document.getElementById("list").innerHTML=rows.map(function(f){var opt="";for(var k in ST)opt+='<option value='+k+(f.st==k?' selected':'')+'>'+ST[k]+'</option>';
  return '<div class="c '+f.st+'" id="c'+f.fid+'"><b>'+esc(f.n)+'</b> · 🎮 '+esc(f.game)+'<div class=m>'+esc(f.d)+' · máy '+esc(f.pid).slice(0,8)+'</div>'+
  '<textarea id="t'+f.fid+'">'+esc(f.text)+'</textarea>💬 Trả lời người chơi:<textarea id="r'+f.fid+'" placeholder="(không bắt buộc)">'+esc(f.reply)+'</textarea>'+
  '<div class=bar><select id="s'+f.fid+'">'+opt+'</select><button class=ok data-id="'+f.fid+'" onclick="save(this.dataset.id)">💾 Lưu</button><button class=del data-id="'+f.fid+'" onclick="del(this.dataset.id)">🗑 Xoá</button></div></div>'}).join("")||"<p>Chưa có góp ý.</p>"}
function save(id){send({op:"fb_edit",fid:id,text:document.getElementById("t"+id).value,reply:document.getElementById("r"+id).value,st:document.getElementById("s"+id).value})}
function del(id){if(confirm("Xoá góp ý này?"))send({op:"fb_del",fid:id})}
document.getElementById("fg").onchange=draw;document.getElementById("fs").onchange=draw;load();
</script>"""


def write_gopy_page():
    if not STATS_WEB:
        return
    try:
        os.makedirs(STATS_WEB, exist_ok=True)
        with open(os.path.join(STATS_WEB, "gopy.html"), "w", encoding="utf-8") as f:
            f.write(GOPY_PAGE)
    except Exception as e:
        log.warning("cannot write feedback page: %s", e)


async def publish_rooms():
    """Every few seconds write live/rooms.json (open rooms of the web games) for apps such as
    mkodi to show without joining anything. Only rewritten when it changes."""
    last = None
    while True:
        await asyncio.sleep(3)
        try:
            data = [
                {
                    "room": c,
                    "game": r["game"],
                    "name": WEB_GAME_NAMES.get(r["game"], r["game"]),
                    "path": f"/games/{r['game']}/",
                    "host": r["names"].get(1, ""),
                    "count": len(r["players"]),
                    "max": r["max"],
                }
                for c, r in sorted(xq_rooms.items(), key=lambda kv: -kv[1]["created"])
                if len(r["players"]) < r["max"]
            ][:40]
            text = json.dumps({"rooms": data}, ensure_ascii=False)
            if text != last and os.path.isdir(WEB_ROOT):
                tmp = os.path.join(WEB_ROOT, "rooms.json.tmp")
                with open(tmp, "w", encoding="utf-8") as f:
                    f.write(text)
                os.replace(tmp, os.path.join(WEB_ROOT, "rooms.json"))
                last = text
        except Exception:
            log.exception("rooms.json")


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=7777)
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    write_stats_page()
    write_gopy_page()
    server = await asyncio.start_server(handle, "0.0.0.0", args.port)
    for sock in server.sockets:
        sock.setsockopt(__import__("socket").IPPROTO_TCP, __import__("socket").TCP_NODELAY, 1)
    log.info("Mplay relay listening on port %d", args.port)
    asyncio.create_task(cleanup())
    # Mini games (WebSocket, only reachable through nginx /ws/).
    ws_server = await asyncio.start_server(ws_handle, "127.0.0.1", args.port + 1)
    log.info("Mini-game WebSocket on 127.0.0.1:%d", args.port + 1)
    asyncio.create_task(ws_server.serve_forever())
    asyncio.create_task(publish_rooms())
    asyncio.create_task(save_ranks())
    async with server:
        await server.serve_forever()


if __name__ == "__main__":
    asyncio.run(main())
