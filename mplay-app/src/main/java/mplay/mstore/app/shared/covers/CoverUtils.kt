package mplay.mstore.app.shared.covers

import android.content.Context
import android.graphics.drawable.Drawable
import android.widget.ImageView
import coil.ImageLoader
import coil.disk.DiskCache
import coil.imageLoader
import coil.load
import coil.memory.MemoryCache
import coil.request.CachePolicy
import mplay.mstore.common.drawable.TextDrawable
import mplay.mstore.common.graphics.ColorUtils
import mplay.mstore.lib.library.GameSystem
import mplay.mstore.lib.library.db.entity.Game
import kotlinx.coroutines.Dispatchers
import okhttp3.OkHttpClient

object CoverUtils {
    fun loadCover(
        game: Game,
        imageView: ImageView?,
    ) {
        if (imageView == null) return
        loadFirstWorking(imageView, allCoverUrls(imageView.context, game), getFallbackDrawable(game))
    }

    /**
     * Every picture address to try, best first: Mplay's own picture on the server (see
     * [CustomCovers]), then for [wide] cards the libretro screenshot, then the box art.
     */
    fun allCoverUrls(
        context: Context,
        game: Game,
        wide: Boolean = false,
    ): List<String> {
        val own = CustomCovers.urlFor(context, game)
        val box = coverUrls(game)
        val snap = if (wide) box.firstOrNull()?.replace("/Named_Boxarts/", "/Named_Snaps/") else null
        return (listOfNotNull(own, snap) + box).distinct()
    }

    /**
     * Box art addresses to try for [game]. Games the library recognised have their own address;
     * for the others (renamed files, other dumps) the picture is guessed from the title:
     * "Contra (Konami) (USA)" -> "Contra (USA)", "Contra (World)", "Contra (Japan)"…
     */
    fun coverUrls(game: Game): List<String> {
        game.coverFrontUrl?.takeIf { it.isNotBlank() }?.let { return listOf(it) }
        val system = runCatching { GameSystem.findById(game.systemId) }.getOrNull() ?: return emptyList()
        val base = cleanTitle(game.title)
        if (base.length < 2) return emptyList()
        val ownRegion =
            Regex("\\(([^)]*)\\)").findAll(game.title)
                .map { it.groupValues[1].trim() }
                .firstOrNull { tag -> REGIONS.any { tag.contains(it, ignoreCase = true) } }
        val regions = (listOfNotNull(ownRegion) + listOf("USA", "World", "Japan", "Europe")).distinct().take(4)
        val folder = "http://thumbnails.libretro.com/${system.libretroFullName}/Named_Boxarts/"
        return regions.map { folder + "$base ($it)".replace(THUMB_REPLACE, "_") + ".png" }
    }

    /** Title without "(…)", "[…]" and leading list numbers such as "012 - ". */
    fun cleanTitle(title: String): String =
        title
            .replace(Regex("\\([^)]*\\)|\\[[^\\]]*\\]"), " ")
            .replace(Regex("^\\s*\\d+\\s*[-.]\\s*"), "")
            .replace(Regex("\\s+"), " ")
            .trim()

    /** Loads the first address of [urls] that works; shows [fallback] (or calls [onAllFailed]) if none does. */
    fun loadFirstWorking(
        imageView: ImageView,
        urls: List<String>,
        fallback: Drawable?,
        smallSize: Int = 0,
        onAllFailed: (() -> Unit)? = null,
        onSuccess: (() -> Unit)? = null,
    ) {
        if (urls.isEmpty()) {
            if (onAllFailed != null) onAllFailed() else imageView.setImageDrawable(fallback)
            return
        }
        imageView.load(urls.first(), imageView.context.imageLoader) {
            if (smallSize > 0) size(smallSize, smallSize * 9 / 16)
            listener(
                onSuccess = { _, _ -> onSuccess?.invoke() },
                onError = { _, _ ->
                    loadFirstWorking(imageView, urls.drop(1), fallback, smallSize, onAllFailed, onSuccess)
                },
            )
        }
    }

    private val REGIONS = listOf("USA", "World", "Japan", "Europe", "Asia", "Korea", "Brazil")
    private val THUMB_REPLACE = Regex("[&*/:`<>?\\\\|]")

    fun buildImageLoader(applicationContext: Context): ImageLoader {
        return ImageLoader.Builder(applicationContext)
            .diskCache(
                DiskCache.Builder()
                    .directory(applicationContext.cacheDir.resolve("image_cache"))
                    .maxSizePercent(0.20)
                    .build(),
            )
            .memoryCache {
                MemoryCache.Builder(applicationContext)
                    .maxSizePercent(0.20)
                    .build()
            }
            .okHttpClient {
                OkHttpClient.Builder()
                    .connectTimeout(6, java.util.concurrent.TimeUnit.SECONDS)
                    .readTimeout(15, java.util.concurrent.TimeUnit.SECONDS)
                    .addInterceptor(ThumbnailMirrorInterceptor)
                    .addNetworkInterceptor(ThrottleFailedThumbnailsInterceptor)
                    .build()
            }
            .crossfade(true)
            .interceptorDispatcher(Dispatchers.IO)
            .diskCachePolicy(CachePolicy.ENABLED)
            .memoryCachePolicy(CachePolicy.ENABLED)
            .respectCacheHeaders(false)
            .build()
    }

    fun getFallbackDrawable(game: Game) = TextDrawable(computeTitle(game), computeColor(game))

    fun getFallbackRemoteUrl(game: Game): String {
        val color = Integer.toHexString(computeColor(game)).substring(2)
        val title = computeTitle(game)
        return "https://fakeimg.pl/512x512/$color/fff/?font=bebas&text=$title"
    }

    private fun computeTitle(game: Game): String {
        val sanitizedName =
            game.title
                .replace(Regex("\\(.*\\)"), "")

        return sanitizedName.asSequence()
            .filter { it.isDigit() or it.isUpperCase() or (it == '&') }
            .take(3)
            .joinToString("")
            .ifBlank { game.title.first().toString() }
            .capitalize()
    }

    private fun computeColor(game: Game): Int {
        return ColorUtils.randomColor(game.title)
    }
}
