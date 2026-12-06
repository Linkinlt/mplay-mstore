package mplay.mstore.app.tv

import mplay.mstore.app.tv.folderpicker.TVFolderPickerActivity
import mplay.mstore.app.tv.folderpicker.TVFolderPickerLauncher
import mplay.mstore.app.tv.game.TVGameActivity
import mplay.mstore.app.tv.gamemenu.TVGameMenuActivity
import mplay.mstore.app.tv.input.TVGamePadBindingActivity
import mplay.mstore.app.tv.input.TVGamePadShortcutBindingActivity
import mplay.mstore.app.tv.main.MainTVActivity
import mplay.mstore.app.tv.settings.TVSettingsActivity
import mplay.mstore.lib.injection.PerActivity
import dagger.Module
import dagger.android.ContributesAndroidInjector

@Module
abstract class MplayTVApplicationModule {
    @PerActivity
    @ContributesAndroidInjector(modules = [MainTVActivity.Module::class])
    abstract fun tvMainActivity(): MainTVActivity

    @PerActivity
    @ContributesAndroidInjector
    abstract fun tvGameActivity(): TVGameActivity

    @PerActivity
    @ContributesAndroidInjector
    abstract fun tvGameMenuActivity(): TVGameMenuActivity

    @PerActivity
    @ContributesAndroidInjector
    abstract fun tvFolderPickerLauncher(): TVFolderPickerLauncher

    @PerActivity
    @ContributesAndroidInjector
    abstract fun tvFolderPickerActivity(): TVFolderPickerActivity

    @PerActivity
    @ContributesAndroidInjector
    abstract fun tvGamePadBindingActivity(): TVGamePadBindingActivity

    @PerActivity
    @ContributesAndroidInjector
    abstract fun tvGamePadShortcutBindingActivity(): TVGamePadShortcutBindingActivity

    @PerActivity
    @ContributesAndroidInjector(modules = [TVSettingsActivity.Module::class])
    abstract fun tvSettingsActivity(): TVSettingsActivity
}
