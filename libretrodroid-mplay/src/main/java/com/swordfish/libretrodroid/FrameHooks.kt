package com.swordfish.libretrodroid

/**
 * Mplay: lets the app take control of every emulated frame (online play).
 * While [FrameHooks.controller] is set:
 *  - key / motion events sent to [GLRetroView] go to the controller instead of the core;
 *  - before each frame, on the GL thread, the controller applies the inputs for that frame
 *    (with [LibretroDroid.onKeyEvent]) and decides whether the frame runs or only redraws.
 */
interface FrameController {
    /** GL thread, before each frame. Return true to run exactly one frame, false to only redraw. */
    fun beforeFrame(): Boolean

    fun onLocalKey(
        action: Int,
        keyCode: Int,
    )

    fun onLocalMotion(
        source: Int,
        xAxis: Float,
        yAxis: Float,
    )
}

object FrameHooks {
    @Volatile
    var controller: FrameController? = null
}
