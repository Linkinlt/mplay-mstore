package mplay.mstore.app.shared

import android.app.Activity
import android.view.View
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

/**
 * Mplay: Android 15 draws apps under the status / navigation bars. Pad the screen content so
 * the clock and battery icons never cover our own screens (browser, store, lobby…).
 */
fun Activity.padContentForSystemBars() {
    val content = findViewById<View>(android.R.id.content) ?: return
    val child = (content as? android.view.ViewGroup)?.getChildAt(0)
    val background = child?.background
    if (background != null) content.background = background.constantState?.newDrawable() ?: background
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
        val bars =
            insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime(),
            )
        view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
        insets
    }
    ViewCompat.requestApplyInsets(content)
}
