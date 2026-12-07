package mplay.mstore.touchinput.radial.layouts

/** Mplay NES pad options, set by the app from its settings when a game starts. */
object NesPadOptions {
    /** false: right (O) = A, bottom (X) = B, top = Auto A, left = Auto B. true: A and B swapped. */
    @Volatile var swapAB: Boolean = false
}
