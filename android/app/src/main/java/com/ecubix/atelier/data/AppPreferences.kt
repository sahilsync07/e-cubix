package com.ecubix.atelier.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.ecubix.atelier.model.AggregatedCatalogItem
import com.ecubix.atelier.model.PublicUser
import com.ecubix.atelier.util.CubixConstants
import com.ecubix.atelier.util.normalizeServerUrl
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "cubix_atelier_prefs")

class AppPreferences(private val context: Context) {
    private val json = Json { ignoreUnknownKeys = true }

    private object Keys {
        val SERVER_URL = stringPreferencesKey("server_url")
        val AUTH_TOKEN = stringPreferencesKey("auth_token")
        val CACHED_USER_JSON = stringPreferencesKey("cached_user_json")
        val SAVED_KEYS = stringSetPreferencesKey("saved_keys")
        val BAG_ITEMS_JSON = stringPreferencesKey("bag_items_json")
    }

    val serverUrlFlow: Flow<String> = context.dataStore.data.map { prefs ->
        prefs[Keys.SERVER_URL] ?: CubixConstants.DEFAULT_SERVER_URL
    }

    val authTokenFlow: Flow<String?> = context.dataStore.data.map { prefs ->
        prefs[Keys.AUTH_TOKEN]
    }

    val savedKeysFlow: Flow<Set<String>> = context.dataStore.data.map { prefs ->
        prefs[Keys.SAVED_KEYS] ?: emptySet()
    }

    val bagItemsFlow: Flow<List<AggregatedCatalogItem>> = context.dataStore.data.map { prefs ->
        val raw = prefs[Keys.BAG_ITEMS_JSON] ?: return@map emptyList()
        runCatching { json.decodeFromString<List<AggregatedCatalogItem>>(raw) }.getOrDefault(emptyList())
    }

    suspend fun getServerUrl(): String = serverUrlFlow.first()

    suspend fun getAuthToken(): String? = authTokenFlow.first()

    suspend fun getCachedUser(): PublicUser? {
        val raw = context.dataStore.data.first()[Keys.CACHED_USER_JSON] ?: return null
        return runCatching { json.decodeFromString<PublicUser>(raw) }.getOrNull()
    }

    suspend fun setServerUrl(url: String) {
        val clean = normalizeServerUrl(url)
        context.dataStore.edit { it[Keys.SERVER_URL] = clean }
    }

    suspend fun saveSession(token: String, user: PublicUser) {
        val serializedUser = json.encodeToString(user)
        context.dataStore.edit { prefs ->
            prefs[Keys.AUTH_TOKEN] = token
            prefs[Keys.CACHED_USER_JSON] = serializedUser
        }
    }

    suspend fun clearSession() {
        context.dataStore.edit { prefs ->
            prefs.remove(Keys.AUTH_TOKEN)
            prefs.remove(Keys.CACHED_USER_JSON)
        }
    }

    suspend fun setSavedKeys(keys: Set<String>) {
        context.dataStore.edit { it[Keys.SAVED_KEYS] = keys }
    }

    suspend fun setBagItems(items: List<AggregatedCatalogItem>) {
        val serialized = json.encodeToString(items)
        context.dataStore.edit { it[Keys.BAG_ITEMS_JSON] = serialized }
    }
}
