package mplay.mstore.app.shared.covers

import okhttp3.HttpUrl
import okhttp3.Interceptor
import okhttp3.Response
import java.io.IOException

/**
 * Game pictures come from thumbnails.libretro.com, which is often slow or unreachable from
 * Vietnam. The same pictures are on GitHub (github.com/libretro-thumbnails), so when the
 * libretro server fails the picture is fetched from there instead. After a few connection
 * failures the libretro server is skipped for the rest of the session.
 */
object ThumbnailMirrorInterceptor : Interceptor {
    private const val LIBRETRO_HOST = "thumbnails.libretro.com"

    @Volatile private var libretroFailures = 0

    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        val url = request.url
        if (url.host != LIBRETRO_HOST) return chain.proceed(request)
        val mirror = githubUrl(url) ?: return chain.proceed(request)

        if (libretroFailures < 3) {
            try {
                val response = chain.proceed(request)
                if (response.isSuccessful) {
                    libretroFailures = 0
                    return response
                }
                response.close()
            } catch (e: IOException) {
                libretroFailures++
            }
        }
        return chain.proceed(request.newBuilder().url(mirror).build())
    }

    /** http://thumbnails.libretro.com/<System>/<Type>/<Game>.png -> raw GitHub copy. */
    private fun githubUrl(url: HttpUrl): HttpUrl? {
        val segments = url.pathSegments
        if (segments.size != 3) return null
        val (system, type, file) = segments
        return HttpUrl.Builder()
            .scheme("https")
            .host("raw.githubusercontent.com")
            .addPathSegment("libretro-thumbnails")
            .addPathSegment(system.replace(' ', '_'))
            .addPathSegment("master")
            .addPathSegment(type)
            .addPathSegment(file)
            .build()
    }
}
