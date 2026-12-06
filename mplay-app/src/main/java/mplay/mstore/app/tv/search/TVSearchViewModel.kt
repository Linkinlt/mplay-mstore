package mplay.mstore.app.tv.search

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import androidx.paging.PagingData
import mplay.mstore.common.paging.buildFlowPaging
import mplay.mstore.lib.library.db.MplayLibDatabase
import mplay.mstore.lib.library.db.entity.Game
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.flatMapLatest

class TVSearchViewModel(private val mplaylibDb: MplayLibDatabase) : ViewModel() {
    class Factory(val mplaylibDb: MplayLibDatabase) : ViewModelProvider.Factory {
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return TVSearchViewModel(mplaylibDb) as T
        }
    }

    val queryString = MutableStateFlow("")

    @OptIn(ExperimentalCoroutinesApi::class)
    val searchResults: Flow<PagingData<Game>> =
        queryString
            .flatMapLatest {
                buildFlowPaging(20, viewModelScope) { mplaylibDb.gameSearchDao().search(it) }
            }
}
