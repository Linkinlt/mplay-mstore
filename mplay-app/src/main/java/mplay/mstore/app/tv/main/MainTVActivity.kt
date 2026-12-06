package mplay.mstore.app.tv.main

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.View
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.isVisible
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModelProvider
import mplay.mstore.R
import mplay.mstore.app.mobile.feature.shortcuts.ShortcutsGenerator
import mplay.mstore.app.shared.GameInteractor
import mplay.mstore.app.shared.game.BaseGameActivity
import mplay.mstore.app.shared.game.GameLauncher
import mplay.mstore.app.shared.main.BusyActivity
import mplay.mstore.app.shared.main.GameLaunchTaskHandler
import mplay.mstore.app.shared.settings.StorageScanHelper
import mplay.mstore.app.tv.favorites.TVFavoritesFragment
import mplay.mstore.app.tv.games.TVGamesFragment
import mplay.mstore.app.tv.home.TVHomeFragment
import mplay.mstore.app.tv.search.TVSearchFragment
import mplay.mstore.app.tv.shared.BaseTVActivity
import mplay.mstore.common.coroutines.launchOnState
import mplay.mstore.common.coroutines.safeCollect
import mplay.mstore.common.coroutines.safeLaunch
import mplay.mstore.lib.injection.PerActivity
import mplay.mstore.lib.injection.PerFragment
import mplay.mstore.lib.library.db.MplayLibDatabase
import dagger.Provides
import dagger.android.ContributesAndroidInjector
import kotlinx.coroutines.DelicateCoroutinesApi
import kotlinx.coroutines.GlobalScope
import timber.log.Timber
import javax.inject.Inject

@OptIn(DelicateCoroutinesApi::class)
class MainTVActivity : BaseTVActivity(), BusyActivity {
    @Inject
    lateinit var gameLaunchTaskHandler: GameLaunchTaskHandler

    var mainViewModel: MainTVViewModel? = null

    override fun activity(): Activity = this

    override fun isBusy(): Boolean = mainViewModel?.inProgress?.value ?: false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_tv_main)

        val factory = MainTVViewModel.Factory(applicationContext)
        mainViewModel = ViewModelProvider(this, factory).get(MainTVViewModel::class.java)

        launchOnState(Lifecycle.State.CREATED) {
            mainViewModel?.inProgress?.safeCollect {
                findViewById<View>(R.id.tv_loading).isVisible = it
            }
        }

        ensureLegacyStoragePermissionsIfNeeded()
        StorageScanHelper.onMainScreenCreated(this, requestLegacyPermission = false)
    }

    override fun onResume() {
        super.onResume()
        StorageScanHelper.onMainScreenResumed(this)
        StorageScanHelper.maybeSuggestDownloads(this)
        mplay.mstore.app.shared.netplay.MplayStats.report(this)
        mplay.mstore.app.shared.update.UpdateChecker.check(this)
    }

    override fun onActivityResult(
        requestCode: Int,
        resultCode: Int,
        data: Intent?,
    ) {
        super.onActivityResult(requestCode, resultCode, data)

        when (requestCode) {
            BaseGameActivity.REQUEST_PLAY_GAME -> {
                GlobalScope.safeLaunch {
                    // TV home-screen channel disabled (it clashed with the projector's home screen).
                    gameLaunchTaskHandler.handleGameFinish(false, this@MainTVActivity, resultCode, data)
                }
            }
        }
    }

    // Ask for every permission the app uses, once at start. Never close the app if the
    // device refuses or has no permission dialog (some projector ROMs): just keep going.
    private fun ensureLegacyStoragePermissionsIfNeeded() {
        val wanted =
            buildList {
                add(Manifest.permission.READ_EXTERNAL_STORAGE)
                if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.P) {
                    add(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    add(Manifest.permission.POST_NOTIFICATIONS)
                }
            }.filter {
                ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
            }

        if (wanted.isEmpty()) return

        try {
            val launcher =
                registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { }
            launcher.launch(wanted.toTypedArray())
        } catch (e: Exception) {
            Timber.e(e, "Permission request failed")
        }
    }

    @dagger.Module
    abstract class Module {
        @PerFragment
        @ContributesAndroidInjector(modules = [TVHomeFragment.Module::class])
        abstract fun tvHomeFragment(): TVHomeFragment

        @PerFragment
        @ContributesAndroidInjector(modules = [TVGamesFragment.Module::class])
        abstract fun tvGamesFragment(): TVGamesFragment

        @PerFragment
        @ContributesAndroidInjector(modules = [TVSearchFragment.Module::class])
        abstract fun tvSearchFragment(): TVSearchFragment

        @PerFragment
        @ContributesAndroidInjector(modules = [TVFavoritesFragment.Module::class])
        abstract fun tvFavoritesFragment(): TVFavoritesFragment

        @dagger.Module
        companion object {
            @Provides
            @PerActivity
            @JvmStatic
            fun gameInteractor(
                activity: MainTVActivity,
                mplaylibDb: MplayLibDatabase,
                shortcutsGenerator: ShortcutsGenerator,
                gameLauncher: GameLauncher,
            ) = GameInteractor(activity, mplaylibDb, true, shortcutsGenerator, gameLauncher)
        }
    }
}
