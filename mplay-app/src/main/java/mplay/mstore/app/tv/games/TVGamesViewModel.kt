package mplay.mstore.app.tv.games

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import androidx.paging.PagingData
import mplay.mstore.common.paging.buildFlowPaging
import mplay.mstore.lib.library.MetaSystemID
import mplay.mstore.lib.library.db.MplayLibDatabase
import mplay.mstore.lib.library.db.entity.Game
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.map

class TVGamesViewModel(mplaylibDb: MplayLibDatabase) : ViewModel() {
    class Factory(val mplaylibDb: MplayLibDatabase) : ViewModelProvider.Factory {
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return TVGamesViewModel(mplaylibDb) as T
        }
    }

    val metaSystemId = MutableStateFlow<MetaSystemID?>(null)

    @OptIn(ExperimentalCoroutinesApi::class)
    val games: Flow<PagingData<Game>> =
        metaSystemId
            .map { metaSystem -> metaSystem?.systemIDs ?: emptyList() }
            .map { systems -> systems.map { it.dbname } }
            .flatMapLatest {
                when (it.size) {
                    0 -> emptyFlow()
                    1 -> buildFlowPaging(20, viewModelScope) { mplaylibDb.gameDao().selectBySystem(it[0]) }
                    else -> buildFlowPaging(20, viewModelScope) { mplaylibDb.gameDao().selectBySystems(it) }
                }
            }
}
