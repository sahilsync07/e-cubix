package com.ecubix.atelier.model

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

@Serializable
data class UserPlantAssignment(
    val plantId: String,
    val canUpload: Boolean = true,
)

@Serializable
data class PublicUser(
    val id: String,
    val name: String,
    val phone: String,
    val role: String,
    val subRole: String = "distributor",
    val isActive: Boolean = true,
    val requireDailyCode: Boolean = true,
    val tokenVersion: Int = 1,
    val plants: List<UserPlantAssignment> = emptyList(),
    val lastLoginAt: String? = null,
    val createdAt: String = "",
    val updatedAt: String = "",
)

@Serializable
data class Plant(
    val id: String,
    val code: String,
    val name: String,
    val headName: String = "",
    val isActive: Boolean = true,
    val sortOrder: Int = 0,
)

@Serializable
data class SizeBreakdown(
    val sizeRange: String = "",
    val mrp: Double? = null,
    val qty: Int = 0,
    val unit: String = "PAIRS",
)

@Serializable
data class PlantBreakdownEntry(
    val plantId: String,
    val plantName: String,
    val headName: String = "",
    val qty: Int = 0,
    val unit: String = "PAIRS",
    val sizes: List<SizeBreakdown> = emptyList(),
    val updatedAt: String = "",
)

@Serializable
data class AggregatedCatalogItem(
    val key: String,
    val code: String,
    val color: String,
    val category: String,
    val totalQty: Int = 0,
    val unit: String = "PAIRS",
    val mrpMin: Double? = null,
    val mrpMax: Double? = null,
    val sizes: List<String> = emptyList(),
    val imageUrl: String? = null,
    val galleryUrls: List<String> = emptyList(),
    val matchType: String = "none",
    val plants: List<PlantBreakdownEntry> = emptyList(),
    val updatedAt: String = "",
)

@Serializable
data class HealthResponse(
    val ok: Boolean = false,
    val mode: String = "local",
    val plantsCount: Int = 0,
    val stockRowsCount: Int = 0,
    val timestamp: String = "",
)

@Serializable
data class LoginRequest(
    val phone: String,
    val pin: String,
    val dailyCode: String = "",
)

@Serializable
data class LoginResponse(
    val user: PublicUser? = null,
    val token: String? = null,
    val mode: String = "local",
    val error: String? = null,
    val requireDailyCode: Boolean? = null,
)

@Serializable
data class SessionResponse(
    val user: PublicUser? = null,
)

@Serializable
data class CatalogResponse(
    val source: String = "primary_db",
    val mode: String = "local",
    val warning: String? = null,
    val plants: List<Plant> = emptyList(),
    val totalCatalogStyles: Int = 0,
    val items: List<AggregatedCatalogItem> = emptyList(),
)

@Serializable
data class OrderItemPayload(
    val code: String,
    val color: String,
    val category: String,
    val totalQty: Int,
)

@Serializable
data class OrderRequest(
    val items: List<OrderItemPayload>,
    val whatsappText: String,
)

@Serializable
data class LinkedStockItem(
    val rawName: String = "",
    val code: String,
    val rawColor: String = "",
    val color: String,
    val sizeRange: String = "",
    val mrp: Double? = null,
    val category: String = "Women",
    val qty: Int = 0,
    val unit: String = "PAIRS",
    val warnings: List<String> = emptyList(),
    val imageUrl: String? = null,
    val galleryUrls: List<String> = emptyList(),
    val matchType: String = "none",
)

@Serializable
data class RejectedRow(
    val index: Int = 0,
    val raw: String = "",
    val reason: String = "",
)

@Serializable
data class UnmatchedSample(
    val code: String = "",
    val rawColor: String = "",
    val normalizedColor: String = "",
    val sizeRange: String = "",
)

@Serializable
data class UploadPreviewResult(
    val plantId: String,
    val sourceFormat: String,
    val totalRows: Int = 0,
    val validRows: Int = 0,
    val inStockRows: Int = 0,
    val zeroStockRows: Int = 0,
    val matchedImages: Int = 0,
    val unmatchedImages: Int = 0,
    val rejectedRows: List<RejectedRow> = emptyList(),
    val unmatchedSamples: List<UnmatchedSample> = emptyList(),
    val items: List<LinkedStockItem> = emptyList(),
)

@Serializable
data class StockUploadSummary(
    val id: String,
    val plantId: String,
    val uploadedByName: String = "",
    val fileName: String = "",
    val sourceFormat: String = "",
    val totalRows: Int = 0,
    val inStockRows: Int = 0,
    val matchedImages: Int = 0,
    val unmatchedImages: Int = 0,
    val githubCommitSha: String? = null,
    val status: String = "published",
    val createdAt: String = "",
)

@Serializable
data class UploadsListResponse(
    val uploads: List<StockUploadSummary> = emptyList(),
    val plants: List<Plant> = emptyList(),
)

@Serializable
data class StockPreviewRequest(
    val plantId: String,
    val rawJson: JsonElement,
)

@Serializable
data class StockPublishRequest(
    val plantId: String,
    val fileName: String,
    val rawJson: JsonElement,
)

@Serializable
data class MirrorResult(
    val configured: Boolean = false,
    val ok: Boolean = false,
    val commitSha: String? = null,
    val error: String? = null,
)

@Serializable
data class PublishResponse(
    val upload: StockUploadSummary? = null,
    val preview: UploadPreviewResult? = null,
    val mirror: MirrorResult? = null,
)

@Serializable
data class UpcomingCode(
    val date: String,
    val code: String,
)

@Serializable
data class DailyCodeResponse(
    val todayIst: String,
    val todayCode: String,
    val upcoming: List<UpcomingCode> = emptyList(),
    val dailyCodeRequiredGlobally: Boolean = true,
)

@Serializable
data class UsersResponse(
    val users: List<PublicUser> = emptyList(),
    val plants: List<Plant> = emptyList(),
)

@Serializable
data class UpsertUserRequest(
    val id: String? = null,
    val name: String,
    val phone: String,
    val role: String,
    val subRole: String,
    val pin: String? = null,
    val isActive: Boolean = true,
    val requireDailyCode: Boolean = true,
    val plants: List<UserPlantAssignment> = emptyList(),
    val revokeSessions: Boolean = false,
)

@Serializable
data class ImageAlias(
    val id: String,
    val normCode: String,
    val normColor: String,
    val imageUrl: String,
    val note: String = "",
    val createdAt: String = "",
)

@Serializable
data class UnmatchedActiveItem(
    val code: String,
    val rawColor: String = "",
    val color: String,
    val category: String = "",
    val totalQty: Int = 0,
)

@Serializable
data class ImageKitStatusResponse(
    val catalogCount: Int = 0,
    val lastImageKitSyncAt: String? = null,
    val aliases: List<ImageAlias> = emptyList(),
    val unmatchedActiveItems: List<UnmatchedActiveItem> = emptyList(),
)

@Serializable
data class MirrorSettingsSummary(
    val lastGitHubMirrorAt: String? = null,
    val lastGitHubMirrorError: String? = null,
    val lastGitHubCommitSha: String? = null,
)

@Serializable
data class MirrorStatusResponse(
    val mode: String = "local",
    val githubConfigured: Boolean = false,
    val githubRepo: String? = null,
    val stockRowsCount: Int = 0,
    val settings: MirrorSettingsSummary = MirrorSettingsSummary(),
)

@Serializable
data class ApiErrorResponse(
    val error: String? = null,
)
