package com.ecubix.atelier.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.ecubix.atelier.data.ApiException
import com.ecubix.atelier.data.AppPreferences
import com.ecubix.atelier.data.CubixApiClient
import com.ecubix.atelier.data.SessionCheckResult
import com.ecubix.atelier.model.AggregatedCatalogItem
import com.ecubix.atelier.model.DailyCodeResponse
import com.ecubix.atelier.model.ImageKitStatusResponse
import com.ecubix.atelier.model.MirrorStatusResponse
import com.ecubix.atelier.model.OrderItemPayload
import com.ecubix.atelier.model.Plant
import com.ecubix.atelier.model.PublicUser
import com.ecubix.atelier.model.StockUploadSummary
import com.ecubix.atelier.model.UploadPreviewResult
import com.ecubix.atelier.model.UpsertUserRequest
import com.ecubix.atelier.util.CubixConstants
import com.ecubix.atelier.util.SortOption
import com.ecubix.atelier.util.TallyJsonDecoder
import com.ecubix.atelier.util.WhatsAppOrderFormatter
import com.ecubix.atelier.util.normalizeServerUrl
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement

enum class AppRoute {
    BOOT,
    LOGIN,
    CATALOG,
    UPLOAD,
    ADMIN,
}

enum class CatalogTab {
    HOME,
    SAVED,
    BAG,
}

data class CubixUiState(
    val route: AppRoute = AppRoute.BOOT,
    val serverUrl: String = CubixConstants.DEFAULT_SERVER_URL,
    val authToken: String? = null,
    val currentUser: PublicUser? = null,
    val connectionTestResult: String? = null,
    val loginLoading: Boolean = false,
    val loginError: String? = null,

    // Catalog
    val catalogTab: CatalogTab = CatalogTab.HOME,
    val plants: List<Plant> = emptyList(),
    val catalogItems: List<AggregatedCatalogItem> = emptyList(),
    val catalogSource: String = "primary_db",
    val activeCategory: String = "All",
    val selectedPlantId: String = "all",
    val sortOption: SortOption = SortOption.NEWEST,
    val includeZero: Boolean = false,
    val searchQuery: String = "",
    val catalogRefreshing: Boolean = false,
    val savedKeys: Set<String> = emptySet(),
    val bagItems: List<AggregatedCatalogItem> = emptyList(),
    val selectedDetailItem: AggregatedCatalogItem? = null,

    // Upload Portal
    val uploadablePlants: List<Plant> = emptyList(),
    val uploadSelectedPlantId: String = "",
    val pendingFileName: String = "",
    val pendingRawJson: JsonElement? = null,
    val uploadPreview: UploadPreviewResult? = null,
    val uploadHistory: List<StockUploadSummary> = emptyList(),
    val uploadBusy: Boolean = false,
    val uploadError: String? = null,

    // Super Admin
    val dailyCode: DailyCodeResponse? = null,
    val adminUsers: List<PublicUser> = emptyList(),
    val adminPlants: List<Plant> = emptyList(),
    val imageKitStatus: ImageKitStatusResponse? = null,
    val mirrorStatus: MirrorStatusResponse? = null,
    val adminBusy: Boolean = false,

    val toastMessage: String? = null,
)

class CubixViewModel(application: Application) : AndroidViewModel(application) {
    private val prefs = AppPreferences(application)
    private val api = CubixApiClient()

    private val _state = MutableStateFlow(CubixUiState())
    val state: StateFlow<CubixUiState> = _state.asStateFlow()

    init {
        viewModelScope.launch {
            val savedUrl = prefs.getServerUrl()
            val savedToken = prefs.getAuthToken()
            val cachedUser = prefs.getCachedUser()
            _state.update { it.copy(serverUrl = savedUrl, authToken = savedToken) }

            launch {
                prefs.savedKeysFlow.collect { keys ->
                    _state.update { it.copy(savedKeys = keys) }
                }
            }
            launch {
                prefs.bagItemsFlow.collect { bag ->
                    _state.update { it.copy(bagItems = bag) }
                }
            }

            if (savedToken.isNullOrBlank()) {
                _state.update { it.copy(route = AppRoute.LOGIN) }
            } else {
                // Immediately restore cached session so user stays logged in across restarts
                if (cachedUser != null) {
                    onAuthenticated(cachedUser, savedToken)
                }

                // Revalidate with backend in background; only log out on explicit 401/403
                when (val check = api.getSession(savedUrl, savedToken)) {
                    is SessionCheckResult.Valid -> {
                        prefs.saveSession(savedToken, check.user)
                        if (cachedUser == null || cachedUser != check.user) {
                            onAuthenticated(check.user, savedToken)
                        }
                    }

                    SessionCheckResult.Unauthorized -> {
                        prefs.clearSession()
                        _state.update {
                            it.copy(
                                authToken = null,
                                currentUser = null,
                                route = AppRoute.LOGIN,
                            )
                        }
                    }

                    is SessionCheckResult.NetworkError -> {
                        if (cachedUser == null) {
                            _state.update { it.copy(route = AppRoute.LOGIN) }
                        }
                    }
                }
            }
        }
    }

    fun clearToast() {
        _state.update { it.copy(toastMessage = null) }
    }

    private fun toast(msg: String) {
        _state.update { it.copy(toastMessage = msg) }
    }

    fun updateServerUrl(newUrl: String) {
        val clean = normalizeServerUrl(newUrl)
        viewModelScope.launch {
            prefs.setServerUrl(clean)
            _state.update { it.copy(serverUrl = clean, connectionTestResult = null) }
        }
    }

    fun testConnection(candidateUrl: String) {
        val clean = normalizeServerUrl(candidateUrl)
        viewModelScope.launch {
            _state.update { it.copy(connectionTestResult = "Checking $clean...") }
            runCatching { api.health(clean) }
                .onSuccess { h ->
                    prefs.setServerUrl(clean)
                    _state.update {
                        it.copy(
                            serverUrl = clean,
                            connectionTestResult = "Connected (${h.mode.uppercase()} · ${h.plantsCount} plants)",
                        )
                    }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(connectionTestResult = "Failed: ${err.message ?: "Unreachable"}")
                    }
                }
        }
    }

    fun login(phone: String, pin: String, dailyCode: String) {
        val url = _state.value.serverUrl
        viewModelScope.launch {
            _state.update { it.copy(loginLoading = true, loginError = null) }
            runCatching {
                api.login(url, phone.trim(), pin.trim(), dailyCode.trim())
            }.onSuccess { res ->
                val user = res.user
                val token = res.token
                if (user != null && !token.isNullOrBlank()) {
                    prefs.saveSession(token, user)
                    onAuthenticated(user, token)
                } else {
                    _state.update {
                        it.copy(
                            loginLoading = false,
                            loginError = res.error ?: "Invalid response from server",
                        )
                    }
                }
            }.onFailure { err ->
                _state.update {
                    it.copy(
                        loginLoading = false,
                        loginError = err.message ?: "Unable to sign in",
                    )
                }
            }
        }
    }

    private fun onAuthenticated(user: PublicUser, token: String) {
        _state.update {
            it.copy(
                currentUser = user,
                authToken = token,
                loginLoading = false,
                loginError = null,
                route = AppRoute.CATALOG,
            )
        }
        refreshCatalog()
    }

    fun logout() {
        val url = _state.value.serverUrl
        val token = _state.value.authToken
        viewModelScope.launch {
            api.logout(url, token)
            prefs.clearSession()
            _state.update {
                CubixUiState(
                    route = AppRoute.LOGIN,
                    serverUrl = url,
                    savedKeys = it.savedKeys,
                    bagItems = it.bagItems,
                )
            }
        }
    }

    fun navigateTo(route: AppRoute) {
        val user = _state.value.currentUser ?: return
        val canUpload = user.role == "super_admin" ||
            (user.role == "admin" && user.plants.any { it.canUpload })
        val guardedRoute = when (route) {
            AppRoute.ADMIN -> if (user.role == "super_admin") AppRoute.ADMIN else AppRoute.CATALOG
            AppRoute.UPLOAD -> if (canUpload) AppRoute.UPLOAD else AppRoute.CATALOG
            else -> route
        }
        _state.update { it.copy(route = guardedRoute) }
        when (guardedRoute) {
            AppRoute.CATALOG -> refreshCatalog()
            AppRoute.UPLOAD -> loadUploads()
            AppRoute.ADMIN -> loadAdminConsole()
            else -> Unit
        }
    }

    fun setCatalogTab(tab: CatalogTab) {
        _state.update { it.copy(catalogTab = tab) }
    }

    fun setCategory(cat: String) {
        _state.update { it.copy(activeCategory = cat) }
    }

    fun setSearchQuery(q: String) {
        _state.update { it.copy(searchQuery = q) }
    }

    fun setSortOption(option: SortOption) {
        _state.update { it.copy(sortOption = option) }
    }

    fun selectPlant(plantId: String) {
        _state.update { it.copy(selectedPlantId = plantId) }
        refreshCatalog(plantId = plantId, includeZero = _state.value.includeZero)
    }

    fun setIncludeZero(enabled: Boolean) {
        _state.update { it.copy(includeZero = enabled) }
        refreshCatalog(plantId = _state.value.selectedPlantId, includeZero = enabled)
    }

    fun resetCatalogFilters() {
        _state.update {
            it.copy(
                selectedPlantId = "all",
                sortOption = SortOption.NEWEST,
                includeZero = false,
            )
        }
        refreshCatalog(plantId = "all", includeZero = false)
    }

    fun openDetail(item: AggregatedCatalogItem?) {
        _state.update { it.copy(selectedDetailItem = item) }
    }

    fun refreshCatalog(
        plantId: String = _state.value.selectedPlantId,
        includeZero: Boolean = _state.value.includeZero,
    ) {
        val url = _state.value.serverUrl
        val token = _state.value.authToken ?: return
        viewModelScope.launch {
            _state.update { it.copy(catalogRefreshing = true) }
            runCatching {
                api.getCatalog(url, token, plantId = plantId, includeZero = includeZero)
            }.onSuccess { res ->
                _state.update {
                    it.copy(
                        catalogRefreshing = false,
                        plants = res.plants,
                        catalogItems = res.items,
                        catalogSource = res.source,
                    )
                }
            }.onFailure { err ->
                _state.update { it.copy(catalogRefreshing = false) }
                if (err is ApiException && err.statusCode == 401) {
                    logout()
                    toast("Session expired. Please sign in again.")
                } else {
                    toast(err.message ?: "Failed to load live catalog")
                }
            }
        }
    }

    fun toggleSaved(item: AggregatedCatalogItem) {
        val next = _state.value.savedKeys.toMutableSet()
        val added = if (next.contains(item.key)) {
            next.remove(item.key)
            false
        } else {
            next.add(item.key)
            true
        }
        viewModelScope.launch {
            prefs.setSavedKeys(next)
            toast(if (added) "Saved style" else "Removed from saved")
        }
    }

    fun toggleBag(item: AggregatedCatalogItem) {
        val current = _state.value.bagItems.toMutableList()
        val existingIdx = current.indexOfFirst { it.key == item.key }
        val added = if (existingIdx >= 0) {
            current.removeAt(existingIdx)
            false
        } else {
            current.add(item)
            true
        }
        viewModelScope.launch {
            prefs.setBagItems(current)
            toast(if (added) "Added to bag" else "Removed from bag")
        }
    }

    fun clearBag() {
        viewModelScope.launch {
            prefs.setBagItems(emptyList())
            toast("Bag cleared")
        }
    }

    fun submitOrderAuditAndFormatWhatsApp(): String {
        val list = _state.value.bagItems
        val whatsappText = WhatsAppOrderFormatter.format(list)
        val url = _state.value.serverUrl
        val token = _state.value.authToken
        if (!token.isNullOrBlank() && list.isNotEmpty()) {
            viewModelScope.launch {
                runCatching {
                    api.saveOrder(
                        baseUrl = url,
                        token = token,
                        items = list.map {
                            OrderItemPayload(
                                code = it.code,
                                color = it.color,
                                category = it.category,
                                totalQty = it.totalQty,
                            )
                        },
                        whatsappText = whatsappText,
                    )
                }
            }
        }
        return whatsappText
    }

    // --- Upload Portal ---

    fun selectUploadPlant(plantId: String) {
        _state.update {
            it.copy(
                uploadSelectedPlantId = plantId,
                uploadPreview = null,
                uploadError = null,
            )
        }
    }

    fun loadUploads() {
        val url = _state.value.serverUrl
        val token = _state.value.authToken ?: return
        val user = _state.value.currentUser ?: return
        viewModelScope.launch {
            _state.update { it.copy(uploadBusy = true, uploadError = null) }
            runCatching { api.listUploads(url, token) }
                .onSuccess { res ->
                    val allowedIds = if (user.role == "super_admin") {
                        res.plants.map { it.id }.toSet()
                    } else {
                        user.plants.filter { it.canUpload }.map { it.plantId }.toSet()
                    }
                    val uploadable = res.plants.filter { allowedIds.contains(it.id) }
                    _state.update {
                        it.copy(
                            uploadBusy = false,
                            uploadablePlants = uploadable,
                            uploadSelectedPlantId = it.uploadSelectedPlantId.ifBlank { uploadable.firstOrNull()?.id.orEmpty() },
                            uploadHistory = res.uploads,
                        )
                    }
                }
                .onFailure { err ->
                    _state.update { it.copy(uploadBusy = false, uploadError = err.message) }
                }
        }
    }

    fun handlePickedJsonBytes(fileName: String, bytes: ByteArray) {
        val plantId = _state.value.uploadSelectedPlantId
        val url = _state.value.serverUrl
        val token = _state.value.authToken ?: return
        if (plantId.isBlank()) {
            _state.update { it.copy(uploadError = "Select a plant unit first.") }
            return
        }
        viewModelScope.launch {
            _state.update {
                it.copy(
                    uploadBusy = true,
                    uploadError = null,
                    pendingFileName = fileName,
                    uploadPreview = null,
                )
            }
            runCatching {
                val jsonElem = TallyJsonDecoder.decodeBytesToJsonElement(bytes)
                val preview = api.previewStock(url, token, plantId, jsonElem)
                jsonElem to preview
            }.onSuccess { (jsonElem, preview) ->
                _state.update {
                    it.copy(
                        uploadBusy = false,
                        pendingRawJson = jsonElem,
                        uploadPreview = preview,
                    )
                }
            }.onFailure { err ->
                _state.update {
                    it.copy(
                        uploadBusy = false,
                        uploadError = err.message ?: "Failed to parse JSON",
                    )
                }
            }
        }
    }

    fun publishSelectedStock() {
        val s = _state.value
        val raw = s.pendingRawJson ?: return
        val token = s.authToken ?: return
        if (s.uploadSelectedPlantId.isBlank()) return
        viewModelScope.launch {
            _state.update { it.copy(uploadBusy = true, uploadError = null) }
            runCatching {
                api.publishStock(
                    baseUrl = s.serverUrl,
                    token = token,
                    plantId = s.uploadSelectedPlantId,
                    fileName = s.pendingFileName.ifBlank { "StkGrpSum.json" },
                    rawJson = raw,
                )
            }.onSuccess { res ->
                val sha = res.mirror?.commitSha?.take(7)
                val mirrorNote = if (res.mirror?.ok == true && sha != null) " (GitHub $sha)" else ""
                _state.update {
                    it.copy(
                        uploadBusy = false,
                        pendingRawJson = null,
                        pendingFileName = "",
                        uploadPreview = null,
                    )
                }
                toast("Published live stock!$mirrorNote")
                loadUploads()
                refreshCatalog()
            }.onFailure { err ->
                _state.update { it.copy(uploadBusy = false, uploadError = err.message ?: "Publish failed") }
            }
        }
    }

    fun rollbackUpload(uploadId: String) {
        val s = _state.value
        val token = s.authToken ?: return
        viewModelScope.launch {
            _state.update { it.copy(uploadBusy = true, uploadError = null) }
            runCatching { api.rollbackUpload(s.serverUrl, token, uploadId) }
                .onSuccess {
                    toast("Rolled back plant stock to selected snapshot")
                    loadUploads()
                    refreshCatalog()
                }
                .onFailure { err ->
                    _state.update { it.copy(uploadBusy = false, uploadError = err.message) }
                }
        }
    }

    // --- Super Admin Console ---

    fun loadAdminConsole() {
        val url = _state.value.serverUrl
        val token = _state.value.authToken ?: return
        viewModelScope.launch {
            _state.update { it.copy(adminBusy = true) }
            val dc = runCatching { api.getDailyCode(url, token) }.getOrNull()
            val usersRes = runCatching { api.listUsers(url, token) }.getOrNull()
            val ik = runCatching { api.getImageKitStatus(url, token) }.getOrNull()
            val mirror = runCatching { api.getMirrorStatus(url, token) }.getOrNull()
            _state.update {
                it.copy(
                    adminBusy = false,
                    dailyCode = dc ?: it.dailyCode,
                    adminUsers = usersRes?.users ?: it.adminUsers,
                    adminPlants = usersRes?.plants ?: it.adminPlants,
                    imageKitStatus = ik ?: it.imageKitStatus,
                    mirrorStatus = mirror ?: it.mirrorStatus,
                )
            }
        }
    }

    fun toggleGlobalDailyCode(required: Boolean) {
        val url = _state.value.serverUrl
        val token = _state.value.authToken ?: return
        viewModelScope.launch {
            runCatching { api.setDailyCodeGlobal(url, token, required) }
                .onSuccess {
                    toast(if (required) "Code required at login" else "Code paused")
                    loadAdminConsole()
                }
                .onFailure { toast(it.message ?: "Failed to update setting") }
        }
    }

    fun saveUser(request: UpsertUserRequest) {
        val url = _state.value.serverUrl
        val token = _state.value.authToken ?: return
        viewModelScope.launch {
            _state.update { it.copy(adminBusy = true) }
            runCatching { api.upsertUser(url, token, request) }
                .onSuccess {
                    toast(if (request.id == null) "User added to whitelist" else "User updated")
                    loadAdminConsole()
                }
                .onFailure { err ->
                    _state.update { it.copy(adminBusy = false) }
                    toast(err.message ?: "Failed to save user")
                }
        }
    }

    fun revokeUserSessions(user: PublicUser) {
        saveUser(
            UpsertUserRequest(
                id = user.id,
                name = user.name,
                phone = user.phone,
                role = user.role,
                subRole = user.subRole,
                isActive = user.isActive,
                requireDailyCode = user.requireDailyCode,
                plants = user.plants,
                revokeSessions = true,
            ),
        )
    }

    fun syncImageKit() {
        val url = _state.value.serverUrl
        val token = _state.value.authToken ?: return
        viewModelScope.launch {
            _state.update { it.copy(adminBusy = true) }
            runCatching { api.syncImageKit(url, token) }
                .onSuccess {
                    toast("Synced ImageKit /cubix catalog")
                    loadAdminConsole()
                }
                .onFailure { err ->
                    _state.update { it.copy(adminBusy = false) }
                    toast(err.message ?: "ImageKit sync failed")
                }
        }
    }

    fun saveImageAlias(code: String, color: String, imageUrl: String, note: String) {
        val url = _state.value.serverUrl
        val token = _state.value.authToken ?: return
        viewModelScope.launch {
            _state.update { it.copy(adminBusy = true) }
            runCatching { api.upsertImageAlias(url, token, code, color, imageUrl, note) }
                .onSuccess {
                    toast("Alias linked & applied to live stock")
                    loadAdminConsole()
                    refreshCatalog()
                }
                .onFailure { err ->
                    _state.update { it.copy(adminBusy = false) }
                    toast(err.message ?: "Alias failed")
                }
        }
    }

    fun triggerMirrorAction(action: String) {
        val url = _state.value.serverUrl
        val token = _state.value.authToken ?: return
        viewModelScope.launch {
            _state.update { it.copy(adminBusy = true) }
            runCatching { api.mirrorAction(url, token, action) }
                .onSuccess {
                    toast(if (action == "push") "Mirrored to GitHub" else "Restored DB from GitHub")
                    loadAdminConsole()
                    refreshCatalog()
                }
                .onFailure { err ->
                    _state.update { it.copy(adminBusy = false) }
                    toast(err.message ?: "Mirror $action failed")
                }
        }
    }
}
