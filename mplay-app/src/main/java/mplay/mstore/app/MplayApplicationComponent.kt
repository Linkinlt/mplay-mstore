/*
 * MplayLibApplicationComponent.kt
 *
 * Copyright (C) 2017 MplayLib Project
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

package mplay.mstore.app

import mplay.mstore.app.shared.library.CoreUpdateWork
import mplay.mstore.app.shared.library.LibraryIndexWork
import mplay.mstore.app.shared.savesync.SaveSyncWork
import mplay.mstore.app.shared.storage.cache.CacheCleanerWork
import mplay.mstore.app.tv.MplayTVApplicationModule
import mplay.mstore.app.tv.channel.ChannelUpdateWork
import mplay.mstore.lib.injection.AndroidWorkerInjectionModule
import mplay.mstore.lib.injection.PerApp
import dagger.Component
import dagger.android.AndroidInjector
import dagger.android.support.AndroidSupportInjectionModule

@Component(
    modules = [
        AndroidSupportInjectionModule::class,
        AndroidWorkerInjectionModule::class,
        MplayApplicationModule::class,
        LibraryIndexWork.Module::class,
        SaveSyncWork.Module::class,
        ChannelUpdateWork.Module::class,
        CoreUpdateWork.Module::class,
        CacheCleanerWork.Module::class,
        MplayTVApplicationModule::class,
    ],
)
@PerApp
interface MplayApplicationComponent : AndroidInjector<MplayApplication> {
    @Component.Builder
    abstract class Builder : AndroidInjector.Builder<MplayApplication>()
}
