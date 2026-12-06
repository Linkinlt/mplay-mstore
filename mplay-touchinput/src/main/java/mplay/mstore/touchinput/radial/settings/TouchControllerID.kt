package mplay.mstore.touchinput.radial.settings

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import mplay.mstore.touchinput.radial.layouts.Arcade4Left
import mplay.mstore.touchinput.radial.layouts.Arcade4Right
import mplay.mstore.touchinput.radial.layouts.Arcade6Left
import mplay.mstore.touchinput.radial.layouts.Arcade6Right
import mplay.mstore.touchinput.radial.layouts.Atari2600Left
import mplay.mstore.touchinput.radial.layouts.Atari2600Right
import mplay.mstore.touchinput.radial.layouts.Atari7800Left
import mplay.mstore.touchinput.radial.layouts.Atari7800Right
import mplay.mstore.touchinput.radial.layouts.DOSLeft
import mplay.mstore.touchinput.radial.layouts.DOSRight
import mplay.mstore.touchinput.radial.layouts.DesmumeLeft
import mplay.mstore.touchinput.radial.layouts.DesmumeRight
import mplay.mstore.touchinput.radial.layouts.GBALeft
import mplay.mstore.touchinput.radial.layouts.GBARight
import mplay.mstore.touchinput.radial.layouts.GBLeft
import mplay.mstore.touchinput.radial.layouts.GBRight
import mplay.mstore.touchinput.radial.layouts.GGLeft
import mplay.mstore.touchinput.radial.layouts.GGRight
import mplay.mstore.touchinput.radial.layouts.Genesis3Left
import mplay.mstore.touchinput.radial.layouts.Genesis3Right
import mplay.mstore.touchinput.radial.layouts.Genesis6Left
import mplay.mstore.touchinput.radial.layouts.Genesis6Right
import mplay.mstore.touchinput.radial.layouts.LynxLeft
import mplay.mstore.touchinput.radial.layouts.LynxRight
import mplay.mstore.touchinput.radial.layouts.MelonDSLeft
import mplay.mstore.touchinput.radial.layouts.MelonDSRight
import mplay.mstore.touchinput.radial.layouts.N64Left
import mplay.mstore.touchinput.radial.layouts.N64Right
import mplay.mstore.touchinput.radial.layouts.NESLeft
import mplay.mstore.touchinput.radial.layouts.NESRight
import mplay.mstore.touchinput.radial.layouts.NGPLeft
import mplay.mstore.touchinput.radial.layouts.NGPRight
import mplay.mstore.touchinput.radial.layouts.Nintendo3DSLeft
import mplay.mstore.touchinput.radial.layouts.Nintendo3DSRight
import mplay.mstore.touchinput.radial.layouts.PCELeft
import mplay.mstore.touchinput.radial.layouts.PCERight
import mplay.mstore.touchinput.radial.layouts.PSPLeft
import mplay.mstore.touchinput.radial.layouts.PSPRight
import mplay.mstore.touchinput.radial.layouts.PSXDualShockLeft
import mplay.mstore.touchinput.radial.layouts.PSXDualShockRight
import mplay.mstore.touchinput.radial.layouts.PSXLeft
import mplay.mstore.touchinput.radial.layouts.PSXRight
import mplay.mstore.touchinput.radial.layouts.SMSLeft
import mplay.mstore.touchinput.radial.layouts.SMSRight
import mplay.mstore.touchinput.radial.layouts.SNESLeft
import mplay.mstore.touchinput.radial.layouts.SNESRight
import mplay.mstore.touchinput.radial.layouts.WSLandscapeLeft
import mplay.mstore.touchinput.radial.layouts.WSLandscapeRight
import mplay.mstore.touchinput.radial.layouts.WSPortraitLeft
import mplay.mstore.touchinput.radial.layouts.WSPortraitRight
import gg.padkit.PadKitScope

enum class TouchControllerID {
    GB,
    NES,
    DESMUME,
    MELONDS,
    PSX,
    PSX_DUALSHOCK,
    N64,
    PSP,
    SNES,
    GBA,
    GENESIS_3,
    GENESIS_6,
    ATARI2600,
    SMS,
    GG,
    ARCADE_4,
    ARCADE_6,
    LYNX,
    ATARI7800,
    PCE,
    NGP,
    DOS,
    WS_LANDSCAPE,
    WS_PORTRAIT,
    NINTENDO_3DS,
    ;

    class Config(
        val leftComposable: @Composable PadKitScope.(
            modifier: Modifier,
            settings: TouchControllerSettingsManager.Settings,
        ) -> Unit,
        val rightComposable: @Composable PadKitScope.(
            modifier: Modifier,
            settings: TouchControllerSettingsManager.Settings,
        ) -> Unit,
    )

    companion object {
        fun getConfig(id: TouchControllerID): Config {
            return when (id) {
                GB ->
                    Config(
                        { modifier, settings -> GBLeft(modifier, settings) },
                        { modifier, settings -> GBRight(modifier, settings) },
                    )

                NES ->
                    Config(
                        { modifier, settings -> NESLeft(modifier, settings) },
                        { modifier, settings -> NESRight(modifier, settings) },
                    )

                DESMUME ->
                    Config(
                        { modifier, settings -> DesmumeLeft(modifier, settings) },
                        { modifier, settings -> DesmumeRight(modifier, settings) },
                    )

                MELONDS ->
                    Config(
                        { modifier, settings -> MelonDSLeft(modifier, settings) },
                        { modifier, settings -> MelonDSRight(modifier, settings) },
                    )

                PSX ->
                    Config(
                        { modifier, settings -> PSXLeft(modifier, settings) },
                        { modifier, settings -> PSXRight(modifier, settings) },
                    )

                PSX_DUALSHOCK ->
                    Config(
                        { modifier, settings -> PSXDualShockLeft(modifier, settings) },
                        { modifier, settings -> PSXDualShockRight(modifier, settings) },
                    )

                N64 ->
                    Config(
                        { modifier, settings -> N64Left(modifier, settings) },
                        { modifier, settings -> N64Right(modifier, settings) },
                    )

                PSP ->
                    Config(
                        { modifier, settings -> PSPLeft(modifier, settings) },
                        { modifier, settings -> PSPRight(modifier, settings) },
                    )

                SNES ->
                    Config(
                        { modifier, settings -> SNESLeft(modifier, settings) },
                        { modifier, settings -> SNESRight(modifier, settings) },
                    )

                GBA ->
                    Config(
                        { modifier, settings -> GBALeft(modifier, settings) },
                        { modifier, settings -> GBARight(modifier, settings) },
                    )

                GENESIS_3 ->
                    Config(
                        { modifier, settings -> Genesis3Left(modifier, settings) },
                        { modifier, settings -> Genesis3Right(modifier, settings) },
                    )

                GENESIS_6 ->
                    Config(
                        { modifier, settings -> Genesis6Left(modifier, settings) },
                        { modifier, settings -> Genesis6Right(modifier, settings) },
                    )

                ATARI2600 ->
                    Config(
                        { modifier, settings -> Atari2600Left(modifier, settings) },
                        { modifier, settings -> Atari2600Right(modifier, settings) },
                    )

                SMS ->
                    Config(
                        { modifier, settings -> SMSLeft(modifier, settings) },
                        { modifier, settings -> SMSRight(modifier, settings) },
                    )

                GG ->
                    Config(
                        { modifier, settings -> GGLeft(modifier, settings) },
                        { modifier, settings -> GGRight(modifier, settings) },
                    )

                ARCADE_4 ->
                    Config(
                        { modifier, settings -> Arcade4Left(modifier, settings) },
                        { modifier, settings -> Arcade4Right(modifier, settings) },
                    )

                ARCADE_6 ->
                    Config(
                        { modifier, settings -> Arcade6Left(modifier, settings) },
                        { modifier, settings -> Arcade6Right(modifier, settings) },
                    )

                LYNX ->
                    Config(
                        { modifier, settings -> LynxLeft(modifier, settings) },
                        { modifier, settings -> LynxRight(modifier, settings) },
                    )

                ATARI7800 ->
                    Config(
                        { modifier, settings -> Atari7800Left(modifier, settings) },
                        { modifier, settings -> Atari7800Right(modifier, settings) },
                    )

                PCE ->
                    Config(
                        { modifier, settings -> PCELeft(modifier, settings) },
                        { modifier, settings -> PCERight(modifier, settings) },
                    )

                NGP ->
                    Config(
                        { modifier, settings -> NGPLeft(modifier, settings) },
                        { modifier, settings -> NGPRight(modifier, settings) },
                    )

                DOS ->
                    Config(
                        { modifier, settings -> DOSLeft(modifier, settings) },
                        { modifier, settings -> DOSRight(modifier, settings) },
                    )

                WS_LANDSCAPE ->
                    Config(
                        { modifier, settings -> WSLandscapeLeft(modifier, settings) },
                        { modifier, settings -> WSLandscapeRight(modifier, settings) },
                    )

                WS_PORTRAIT ->
                    Config(
                        { modifier, settings -> WSPortraitLeft(modifier, settings) },
                        { modifier, settings -> WSPortraitRight(modifier, settings) },
                    )

                NINTENDO_3DS ->
                    Config(
                        { modifier, settings -> Nintendo3DSLeft(modifier, settings) },
                        { modifier, settings -> Nintendo3DSRight(modifier, settings) },
                    )
            }
        }
    }
}
