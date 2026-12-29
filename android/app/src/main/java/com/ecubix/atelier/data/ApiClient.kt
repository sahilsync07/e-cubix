package com.ecubix.atelier.data

import com.ecubix.atelier.model.ApiErrorResponse
import com.ecubix.atelier.model.CatalogResponse
import com.ecubix.atelier.model.DailyCodeResponse
import com.ecubix.atelier.model.HealthResponse
import com.ecubix.atelier.model.ImageKitStatusResponse
import com.ecubix.atelier.model.LoginRequest
import com.ecubix.atelier.model.LoginResponse
import com.ecubix.atelier.model.MirrorStatusResponse
import com.ecubix.atelier.model.OrderItemPayload
import com.ecubix.atelier.model.OrderRequest
import com.ecubix.atelier.model.PublicUser
import com.ecubix.atelier.model.PublishResponse
import com.ecubix.atelier.model.SessionResponse
import com.ecubix.atelier.model.StockPreviewRequest
import com.ecubix.atelier.model.StockPublishRequest
import com.ecubix.atelier.model.UploadPreviewResult
import com.ecubix.atelier.model.UploadsListResponse
import com.ecubix.atelier.model.UpsertUserRequest
import com.ecubix.atelier.model.UsersResponse
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit

class ApiException(
    val statusCode: Int,
    override val message: String,
) : Exception(message)

sealed class SessionCheckResult {
    data class Valid(val user: PublicUser) : SessionCheckResult()
    data object Unauthorized : SessionCheckResult()
    data class NetworkError(val message: String) : SessionCheckResult()
}

class CubixApiClient {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(45, TimeUnit.SECONDS)
        .writeTimeout(45, TimeUnit.SECONDS)
        .build()

    private val jsonMedia = "application/json; charset=utf-8".toMediaType()

    private suspend inline fun <reified T> execute(
        baseUrl: String,
        path: String,
        method: String = "GET",
        token: String? = null,
        bodyJson: String? = null,
    ): T = withContext(Dispatchers.IO) {
        val fullUrl = "${baseUrl.trimEnd('/')}$path"
        val builder = Request.Builder()
            .url(fullUrl)
            .header("Accept", "application/json")

        if (!token.isNullOrBlank()) {
            builder.header("Authorization", "Bearer $token")
        }

        when (method) {
            "GET" -> builder.get()
            "POST" -> builder.post((bodyJson ?: "{}").toRequestBody(jsonMedia))
            "PATCH" -> builder.patch((bodyJson ?: "{}").toRequestBody(jsonMedia))
            "DELETE" -> builder.delete((bodyJson ?: "{}").toRequestBody(jsonMedia))
            else -> throw IllegalArgumentException("Unsupported method $method")
        }

        client.newCall(builder.build()).execute().use { response ->
            val raw = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                val parsedErr = runCatching { json.decodeFromString<ApiErrorResponse>(raw).error }.getOrNull()
                throw ApiException(
                    statusCode = response.code,
                    message = parsedErr ?: "Request failed (${response.code})",
                )
            }
            json.decodeFromString<T>(raw)
        }
    }

    suspend fun health(baseUrl: String): HealthResponse =
        execute(baseUrl = baseUrl, path = "/api/health")

    suspend fun login(
        baseUrl: String,
        phone: String,
        pin: String,
        dailyCode: String,
    ): LoginResponse {
        val body = json.encodeToString(LoginRequest(phone = phone, pin = pin, dailyCode = dailyCode))
        return execute(baseUrl = baseUrl, path = "/api/auth/login", method = "POST", bodyJson = body)
    }

    suspend fun getSession(baseUrl: String, token: String): SessionCheckResult {
        return try {
            val user = execute<SessionResponse>(
                baseUrl = baseUrl,
                path = "/api/auth/session",
                token = token,
            ).user
            if (user != null) SessionCheckResult.Valid(user)
            else SessionCheckResult.Unauthorized
        } catch (err: ApiException) {
            if (err.statusCode == 401 || err.statusCode == 403) {
                SessionCheckResult.Unauthorized
            } else {
                SessionCheckResult.NetworkError(err.message)
            }
        } catch (err: Exception) {
            SessionCheckResult.NetworkError(err.message ?: "Network error")
        }
    }

    suspend fun logout(baseUrl: String, token: String?) {
        runCatching {
            execute<JsonElement>(
                baseUrl = baseUrl,
                path = "/api/auth/session",
                method = "POST",
                token = token,
            )
        }
    }

    suspend fun getCatalog(
        baseUrl: String,
        token: String,
        plantId: String? = null,
        includeZero: Boolean = false,
    ): CatalogResponse {
        val parsed = "${baseUrl.trimEnd('/')}/api/catalog".toHttpUrlOrNull()
            ?: throw ApiException(400, "Invalid server URL")
        val urlBuilder = parsed.newBuilder()
        if (!plantId.isNullOrBlank() && plantId != "all") {
            urlBuilder.addQueryParameter("plantId", plantId)
        }
        if (includeZero) {
            urlBuilder.addQueryParameter("includeZero", "true")
        }
        val queryPath = "/api/catalog" + (urlBuilder.build().encodedQuery?.let { "?$it" } ?: "")
        return execute(baseUrl = baseUrl, path = queryPath, token = token)
    }

    suspend fun saveOrder(
        baseUrl: String,
        token: String,
        items: List<OrderItemPayload>,
        whatsappText: String,
    ) {
        val body = json.encodeToString(OrderRequest(items = items, whatsappText = whatsappText))
        execute<JsonElement>(
            baseUrl = baseUrl,
            path = "/api/orders",
            method = "POST",
            token = token,
            bodyJson = body,
        )
    }

    suspend fun previewStock(
        baseUrl: String,
        token: String,
        plantId: String,
        rawJson: JsonElement,
    ): UploadPreviewResult {
        val body = json.encodeToString(StockPreviewRequest(plantId = plantId, rawJson = rawJson))
        return execute(
            baseUrl = baseUrl,
            path = "/api/stock/preview",
            method = "POST",
            token = token,
            bodyJson = body,
        )
    }

    suspend fun publishStock(
        baseUrl: String,
        token: String,
        plantId: String,
        fileName: String,
        rawJson: JsonElement,
    ): PublishResponse {
        val body = json.encodeToString(
            StockPublishRequest(plantId = plantId, fileName = fileName, rawJson = rawJson),
        )
        return execute(
            baseUrl = baseUrl,
            path = "/api/stock/publish",
            method = "POST",
            token = token,
            bodyJson = body,
        )
    }

    suspend fun listUploads(baseUrl: String, token: String): UploadsListResponse =
        execute(baseUrl = baseUrl, path = "/api/stock/uploads", token = token)

    suspend fun rollbackUpload(baseUrl: String, token: String, uploadId: String): JsonElement {
        val body = buildJsonObject {
            put("action", "rollback")
            put("uploadId", uploadId)
        }.toString()
        return execute(
            baseUrl = baseUrl,
            path = "/api/stock/uploads",
            method = "POST",
            token = token,
            bodyJson = body,
        )
    }

    suspend fun getDailyCode(baseUrl: String, token: String): DailyCodeResponse =
        execute(baseUrl = baseUrl, path = "/api/admin/daily-code", token = token)

    suspend fun setDailyCodeGlobal(baseUrl: String, token: String, required: Boolean): JsonElement {
        val body = buildJsonObject {
            put("dailyCodeRequiredGlobally", required)
        }.toString()
        return execute(
            baseUrl = baseUrl,
            path = "/api/admin/daily-code",
            method = "PATCH",
            token = token,
            bodyJson = body,
        )
    }

    suspend fun listUsers(baseUrl: String, token: String): UsersResponse =
        execute(baseUrl = baseUrl, path = "/api/admin/users", token = token)

    suspend fun upsertUser(
        baseUrl: String,
        token: String,
        request: UpsertUserRequest,
    ): JsonElement {
        val body = json.encodeToString(request)
        return execute(
            baseUrl = baseUrl,
            path = "/api/admin/users",
            method = "POST",
            token = token,
            bodyJson = body,
        )
    }

    suspend fun getImageKitStatus(baseUrl: String, token: String): ImageKitStatusResponse =
        execute(baseUrl = baseUrl, path = "/api/admin/imagekit", token = token)

    suspend fun syncImageKit(baseUrl: String, token: String): JsonElement {
        val body = buildJsonObject { put("action", "sync") }.toString()
        return execute(
            baseUrl = baseUrl,
            path = "/api/admin/imagekit",
            method = "POST",
            token = token,
            bodyJson = body,
        )
    }

    suspend fun upsertImageAlias(
        baseUrl: String,
        token: String,
        code: String,
        color: String,
        imageUrl: String,
        note: String,
    ): JsonElement {
        val body = buildJsonObject {
            put("action", "upsert_alias")
            put("normCode", code)
            put("normColor", color)
            put("imageUrl", imageUrl)
            put("note", note)
        }.toString()
        return execute(
            baseUrl = baseUrl,
            path = "/api/admin/imagekit",
            method = "POST",
            token = token,
            bodyJson = body,
        )
    }

    suspend fun getMirrorStatus(baseUrl: String, token: String): MirrorStatusResponse =
        execute(baseUrl = baseUrl, path = "/api/admin/mirror", token = token)

    suspend fun mirrorAction(baseUrl: String, token: String, action: String): JsonElement {
        val body = buildJsonObject { put("action", action) }.toString()
        return execute(
            baseUrl = baseUrl,
            path = "/api/admin/mirror",
            method = "POST",
            token = token,
            bodyJson = body,
        )
    }
}
