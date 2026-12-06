package mplay.mstore.app.shared.input.buttonsetup

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.view.View
import mplay.mstore.app.shared.settings.SystemButtonMapping
import mplay.mstore.app.shared.settings.SystemButtonMapping.ConsoleButton
import mplay.mstore.app.shared.settings.SystemButtonMapping.PadShape
import kotlin.math.min

/**
 * Mplay: draws the controller of a console (NES, SNES, Mega Drive, PS1) with a label for
 * every button, connected by a line, like the controller setup screens of PC emulators.
 * Each label shows which button of the user's gamepad sends that console button.
 */
class ControllerDiagramView(context: Context) : View(context) {
    var layout: SystemButtonMapping.SystemLayout? = null
        set(value) {
            field = value
            invalidate()
        }

    /** Console button id -> text under its label (e.g. "Tay cầm: B"). */
    var assignments: Map<String, String> = emptyMap()
        set(value) {
            field = value
            invalidate()
        }

    var highlightedId: String? = null
        set(value) {
            field = value
            invalidate()
        }

    private val density = resources.displayMetrics.density
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val text =
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            typeface = Typeface.DEFAULT_BOLD
            textAlign = Paint.Align.CENTER
        }
    private val smallText =
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#FFD23F")
            textAlign = Paint.Align.CENTER
        }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val layout = layout ?: return

        val w = width.toFloat()
        val h = height.toFloat()
        val labelColumn = w * 0.22f
        val padAspect = if (layout.shape == PadShape.NES) 2.3f else 1.65f
        val padW = min(w - labelColumn * 2, (h * 0.62f) * padAspect)
        val padH = padW / padAspect
        val pad = RectF((w - padW) / 2f, (h - padH) / 2f, (w + padW) / 2f, (h + padH) / 2f)

        when (layout.shape) {
            PadShape.NES -> drawNes(canvas, pad)
            PadShape.SNES -> drawSnes(canvas, pad)
            PadShape.GENESIS -> drawGenesis(canvas, pad)
            PadShape.PSX -> drawPsx(canvas, pad)
        }

        drawButtons(canvas, layout, pad)
        drawLabels(canvas, layout, pad, labelColumn)
    }

    private fun pos(
        pad: RectF,
        button: ConsoleButton,
    ): Pair<Float, Float> = (pad.left + pad.width() * button.x) to (pad.top + pad.height() * button.y)

    private fun drawButtons(
        canvas: Canvas,
        layout: SystemButtonMapping.SystemLayout,
        pad: RectF,
    ) {
        val r = pad.height() * 0.075f
        layout.buttons.forEach { button ->
            val (cx, cy) = pos(pad, button)
            val shoulder = button.id in setOf("l", "r", "l1", "l2", "r1", "r2")
            val drawnByShape = button.id in SystemButtonMapping.shapeDrawnIds
            fill.color = buttonColor(layout.shape, button)
            if (drawnByShape) {
                // Part of the drawn d-pad / Start / Select: only the highlight ring below.
            } else if (shoulder) {
                val rect = RectF(cx - r * 2.2f, cy - r * 0.7f, cx + r * 2.2f, cy + r * 0.7f)
                canvas.drawRoundRect(rect, r * 0.6f, r * 0.6f, fill)
            } else {
                canvas.drawCircle(cx, cy, r, fill)
            }
            if (button.id == highlightedId) {
                stroke.color = Color.parseColor("#FFD23F")
                stroke.strokeWidth = 4f * density
                canvas.drawCircle(cx, cy, if (drawnByShape) r * 1.1f else r * 1.7f, stroke)
            }
        }
    }

    private fun drawLabels(
        canvas: Canvas,
        layout: SystemButtonMapping.SystemLayout,
        pad: RectF,
        labelColumn: Float,
    ) {
        val (left, right) = layout.buttons.partition { it.x < 0.5f }
        drawLabelColumn(canvas, left.sortedBy { it.y }, pad, labelColumn / 2f, true)
        drawLabelColumn(canvas, right.sortedBy { it.y }, pad, width - labelColumn / 2f, false)
    }

    private fun drawLabelColumn(
        canvas: Canvas,
        buttons: List<ConsoleButton>,
        pad: RectF,
        centerX: Float,
        isLeft: Boolean,
    ) {
        if (buttons.isEmpty()) return
        val boxW = min(width * 0.2f, 150f * density)
        val gap = 6f * density
        // Shrink the labels when a side has many buttons, so they all fit.
        val boxH = min(46f * density, (height - gap * (buttons.size - 1)) / buttons.size)
        val total = buttons.size * boxH + (buttons.size - 1) * gap
        var top = (height - total) / 2f
        text.textSize = min(15f * density, boxH * 0.34f)
        smallText.textSize = min(11f * density, boxH * 0.25f)

        buttons.forEach { button ->
            val box = RectF(centerX - boxW / 2f, top, centerX + boxW / 2f, top + boxH)
            val highlighted = button.id == highlightedId
            fill.color = if (highlighted) Color.parseColor("#7B4AE0") else Color.parseColor("#2A2440")
            canvas.drawRoundRect(box, 10f * density, 10f * density, fill)
            stroke.color = if (highlighted) Color.parseColor("#FFD23F") else Color.parseColor("#5C5478")
            stroke.strokeWidth = 2f * density
            canvas.drawRoundRect(box, 10f * density, 10f * density, stroke)

            canvas.drawText(button.label, box.centerX(), box.top + boxH * 0.45f, text)
            canvas.drawText(assignments[button.id] ?: "", box.centerX(), box.top + boxH * 0.82f, smallText)

            // Leader line from the label to the button.
            val (bx, by) = pos(pad, button)
            stroke.color = if (highlighted) Color.parseColor("#FFD23F") else Color.parseColor("#8E87A8")
            stroke.strokeWidth = 1.5f * density
            val startX = if (isLeft) box.right else box.left
            canvas.drawLine(startX, box.centerY(), bx, by, stroke)

            top += boxH + gap
        }
    }

    private fun buttonColor(
        shape: PadShape,
        button: ConsoleButton,
    ): Int {
        return when (shape) {
            PadShape.NES -> Color.parseColor("#B3262E")
            PadShape.SNES ->
                when (button.id) {
                    "x" -> Color.parseColor("#4F6BD8")
                    "a" -> Color.parseColor("#D8343A")
                    "b" -> Color.parseColor("#F2C230")
                    "y" -> Color.parseColor("#2FA35A")
                    else -> Color.parseColor("#8D8A99")
                }
            PadShape.GENESIS -> Color.parseColor("#3A3A40")
            PadShape.PSX ->
                when (button.id) {
                    "triangle" -> Color.parseColor("#2FA37A")
                    "circle" -> Color.parseColor("#D8343A")
                    "cross" -> Color.parseColor("#4F6BD8")
                    "square" -> Color.parseColor("#D85A9C")
                    "l3", "r3" -> Color.parseColor("#2B2B30")
                    else -> Color.parseColor("#8D8A99")
                }
        }
    }

    private fun drawDpad(
        canvas: Canvas,
        cx: Float,
        cy: Float,
        size: Float,
        color: Int,
    ) {
        fill.color = color
        val t = size / 3f
        canvas.drawRoundRect(RectF(cx - size / 2, cy - t / 2, cx + size / 2, cy + t / 2), t * 0.25f, t * 0.25f, fill)
        canvas.drawRoundRect(RectF(cx - t / 2, cy - size / 2, cx + t / 2, cy + size / 2), t * 0.25f, t * 0.25f, fill)
    }

    private fun drawPill(
        canvas: Canvas,
        cx: Float,
        cy: Float,
        w: Float,
        h: Float,
        color: Int,
    ) {
        fill.color = color
        canvas.drawRoundRect(RectF(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2), h / 2, h / 2, fill)
    }

    private fun drawNes(
        canvas: Canvas,
        pad: RectF,
    ) {
        val r = pad.height() * 0.12f
        fill.color = Color.parseColor("#9E1F28")
        canvas.drawRoundRect(pad, r, r, fill)
        val face = RectF(pad.left + pad.width() * 0.04f, pad.top + pad.height() * 0.3f, pad.right - pad.width() * 0.04f, pad.bottom - pad.height() * 0.1f)
        fill.color = Color.parseColor("#D4B15A")
        canvas.drawRoundRect(face, r * 0.5f, r * 0.5f, fill)
        drawDpad(canvas, pad.left + pad.width() * 0.17f, pad.top + pad.height() * 0.6f, pad.height() * 0.42f, Color.parseColor("#1E1E22"))
        drawPill(canvas, pad.left + pad.width() * 0.40f, pad.top + pad.height() * 0.66f, pad.width() * 0.07f, pad.height() * 0.09f, Color.parseColor("#3A1418"))
        drawPill(canvas, pad.left + pad.width() * 0.52f, pad.top + pad.height() * 0.66f, pad.width() * 0.07f, pad.height() * 0.09f, Color.parseColor("#3A1418"))
        text.textSize = pad.height() * 0.07f
        canvas.drawText("SELECT   START", pad.left + pad.width() * 0.46f, pad.top + pad.height() * 0.52f, text)
    }

    private fun drawSnes(
        canvas: Canvas,
        pad: RectF,
    ) {
        val body = Color.parseColor("#C9C7D2")
        fill.color = Color.parseColor("#8D8A99")
        canvas.drawRoundRect(RectF(pad.left + pad.width() * 0.08f, pad.top, pad.left + pad.width() * 0.34f, pad.top + pad.height() * 0.3f), 20f, 20f, fill)
        canvas.drawRoundRect(RectF(pad.right - pad.width() * 0.34f, pad.top, pad.right - pad.width() * 0.08f, pad.top + pad.height() * 0.3f), 20f, 20f, fill)
        fill.color = body
        val rr = pad.height() * 0.42f
        canvas.drawCircle(pad.left + rr, pad.centerY() + pad.height() * 0.05f, rr, fill)
        canvas.drawCircle(pad.right - rr, pad.centerY() + pad.height() * 0.05f, rr, fill)
        canvas.drawRect(pad.left + rr, pad.top + pad.height() * 0.18f, pad.right - rr, pad.bottom - pad.height() * 0.08f, fill)
        drawDpad(canvas, pad.left + rr, pad.centerY() + pad.height() * 0.05f, pad.height() * 0.38f, Color.parseColor("#2B2B30"))
        drawPill(canvas, pad.left + pad.width() * 0.42f, pad.centerY() + pad.height() * 0.08f, pad.width() * 0.07f, pad.height() * 0.07f, Color.parseColor("#6E6B7A"))
        drawPill(canvas, pad.left + pad.width() * 0.54f, pad.centerY() + pad.height() * 0.08f, pad.width() * 0.07f, pad.height() * 0.07f, Color.parseColor("#6E6B7A"))
    }

    private fun drawGenesis(
        canvas: Canvas,
        pad: RectF,
    ) {
        val path = Path()
        path.moveTo(pad.left + pad.width() * 0.1f, pad.top + pad.height() * 0.15f)
        path.quadTo(pad.centerX(), pad.top - pad.height() * 0.05f, pad.right - pad.width() * 0.1f, pad.top + pad.height() * 0.15f)
        path.quadTo(pad.right + pad.width() * 0.03f, pad.centerY(), pad.right - pad.width() * 0.12f, pad.bottom)
        path.quadTo(pad.centerX(), pad.bottom - pad.height() * 0.25f, pad.left + pad.width() * 0.12f, pad.bottom)
        path.quadTo(pad.left - pad.width() * 0.03f, pad.centerY(), pad.left + pad.width() * 0.1f, pad.top + pad.height() * 0.15f)
        path.close()
        fill.color = Color.parseColor("#1C1C20")
        canvas.drawPath(path, fill)
        fill.color = Color.parseColor("#2C2C33")
        canvas.drawCircle(pad.left + pad.width() * 0.22f, pad.centerY(), pad.height() * 0.24f, fill)
        drawDpad(canvas, pad.left + pad.width() * 0.22f, pad.centerY(), pad.height() * 0.36f, Color.parseColor("#0E0E10"))
        drawPill(canvas, pad.left + pad.width() * 0.5f, pad.centerY() + pad.height() * 0.12f, pad.width() * 0.08f, pad.height() * 0.07f, Color.parseColor("#55555E"))
    }

    private fun drawPsx(
        canvas: Canvas,
        pad: RectF,
    ) {
        val body = Color.parseColor("#B9B8C4")
        fill.color = body
        val handleR = pad.height() * 0.3f
        canvas.drawCircle(pad.left + pad.width() * 0.2f, pad.bottom - handleR, handleR, fill)
        canvas.drawCircle(pad.right - pad.width() * 0.2f, pad.bottom - handleR, handleR, fill)
        canvas.drawRoundRect(RectF(pad.left, pad.top + pad.height() * 0.12f, pad.right, pad.top + pad.height() * 0.72f), pad.height() * 0.25f, pad.height() * 0.25f, fill)
        fill.color = Color.parseColor("#A3A2AF")
        canvas.drawCircle(pad.left + pad.width() * 0.2f, pad.top + pad.height() * 0.44f, pad.height() * 0.2f, fill)
        canvas.drawCircle(pad.right - pad.width() * 0.2f, pad.top + pad.height() * 0.44f, pad.height() * 0.2f, fill)
        drawDpad(canvas, pad.left + pad.width() * 0.2f, pad.top + pad.height() * 0.44f, pad.height() * 0.3f, Color.parseColor("#4A4A52"))
        drawPill(canvas, pad.left + pad.width() * 0.43f, pad.top + pad.height() * 0.44f, pad.width() * 0.05f, pad.height() * 0.05f, Color.parseColor("#4A4A52"))
        drawPill(canvas, pad.left + pad.width() * 0.56f, pad.top + pad.height() * 0.44f, pad.width() * 0.05f, pad.height() * 0.05f, Color.parseColor("#4A4A52"))
    }
}
