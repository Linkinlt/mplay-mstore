package mplay.mstore.app.mobile.feature.favorites

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import androidx.paging.PagingData
import mplay.mstore.common.paging.buildFlowPaging
import mplay.mstore.lib.library.db.MplayLibDatabase
import mplay.mstore.lib.library.db.entity.Game
import kotlinx.coroutines.flow.Flow

class FavoritesViewModel(mplaylibDb: MplayLibDatabase) : ViewModel() {
    class Factory(val mplaylibDb: MplayLibDatabase) : ViewModelProvider.Factory {
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return FavoritesViewModel(mplaylibDb) as T
        }
    }

    val favorites: Flow<PagingData<Game>> =
        buildFlowPaging(20, viewModelScope) { mplaylibDb.gameDao().selectFavorites() }
}
