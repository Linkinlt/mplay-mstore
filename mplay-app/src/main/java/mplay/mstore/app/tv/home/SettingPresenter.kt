package mplay.mstore.app.tv.home

import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.util.TypedValue
import android.view.Gravity
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.leanback.widget.Presenter

/**
 * Mplay home cards: rounded gradient tiles with a big white icon and the label inside,
 * growing a little with a white outline when focused by the remote.
 */
class SettingPresenter(private val cardSize: Int, private val cardPadding: Int) : Presenter() {
    override fun onBindViewHolder(
        viewHolder: Presenter.ViewHolder?,
        item: Any,
    ) {
        val setting = item as TVSetting
        val holder = viewHolder as ViewHolder
        val context = holder.view.context
        holder.label.text = context.resources.getString(setting.type.text)
        holder.icon.setImageResource(setting.type.icon)
        holder.icon.setColorFilter(Color.WHITE)
        holder.card.background = holder.background(setting.type.colors, focused = holder.card.isFocused)
        holder.colors = setting.type.colors
        holder.card.isEnabled = setting.enabled
        holder.card.alpha = if (setting.enabled) 1f else 0.45f
    }

    override fun onCreateViewHolder(parent: ViewGroup): Presenter.ViewHolder {
        val context = parent.context
        fun dp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, context.resources.displayMetrics)

        val card = FrameLayout(context)
        card.layoutParams = ViewGroup.LayoutParams(cardSize, cardSize)
        card.isFocusable = true
        card.isFocusableInTouchMode = true

        val content = LinearLayout(context)
        content.orientation = LinearLayout.VERTICAL
        content.gravity = Gravity.CENTER
        val pad = dp(10f).toInt()
        content.setPadding(pad, pad, pad, pad)

        val icon = ImageView(context)
        icon.scaleType = ImageView.ScaleType.FIT_CENTER
        val iconSize = (cardSize * 0.42f).toInt()
        content.addView(icon, LinearLayout.LayoutParams(iconSize, iconSize))

        val label = TextView(context)
        label.setTextColor(Color.WHITE)
        label.setTypeface(label.typeface, Typeface.BOLD)
        label.setTextSize(TypedValue.COMPLEX_UNIT_PX, cardSize * 0.085f)
        label.gravity = Gravity.CENTER
        label.maxLines = 2
        label.setShadowLayer(dp(3f), 0f, dp(1f), 0x66000000)
        content.addView(
            label,
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = dp(8f).toInt()
            },
        )
        card.addView(content, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))

        val holder = ViewHolder(card, icon, label, dp(18f), dp(3f))
        card.setOnFocusChangeListener { _, hasFocus ->
            val scale = if (hasFocus) 1.08f else 1f
            card.animate().scaleX(scale).scaleY(scale).setDuration(150).start()
            card.elevation = if (hasFocus) dp(12f) else dp(2f)
            holder.colors?.let { card.background = holder.background(it, hasFocus) }
        }
        card.elevation = dp(2f)
        return holder
    }

    override fun onUnbindViewHolder(viewHolder: Presenter.ViewHolder?) {}

    class ViewHolder(
        val card: FrameLayout,
        val icon: ImageView,
        val label: TextView,
        private val radius: Float,
        private val stroke: Float,
    ) : Presenter.ViewHolder(card) {
        var colors: Pair<Long, Long>? = null

        fun background(
            colors: Pair<Long, Long>,
            focused: Boolean,
        ) = GradientDrawable(
            GradientDrawable.Orientation.TL_BR,
            intArrayOf(colors.first.toInt(), colors.second.toInt()),
        ).apply {
            cornerRadius = radius
            if (focused) setStroke(stroke.toInt(), Color.WHITE)
        }
    }
}
