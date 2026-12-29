package com.ecubix.atelier.util

import androidx.compose.ui.graphics.Color
import com.ecubix.atelier.model.AggregatedCatalogItem
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import java.nio.charset.Charset
import java.nio.charset.StandardCharsets

enum class SortOption(val label: String) {
    NEWEST("Newest"),
    QTY_DESC("Stock: High to Low"),
    QTY_ASC("Stock: Low to High"),
    PRICE_ASC("MRP: Low to High"),
    PRICE_DESC("MRP: High to Low"),
    CODE_ASC("Code A-Z"),
}

object CubixConstants {
    val CATEGORIES = listOf("All", "Men", "Women", "Girls", "Boys", "Men XL", "Women XL")

    const val DEFAULT_SERVER_URL = "https://e-cubix.vercel.app"

    val COLOR_HEX_MAP: Map<String, Long> = mapOf(
        "black" to 0xFF1F2937,
        "brown" to 0xFF78350F,
        "tan" to 0xFFC27C44,
        "pink" to 0xFFEC4899,
        "blue" to 0xFF2563EB,
        "navy" to 0xFF1E3A8A,
        "grey" to 0xFF6B7280,
        "green" to 0xFF16A34A,
        "red" to 0xFFDC2626,
        "maroon" to 0xFF7F1D1D,
        "wine" to 0xFF6D1D3A,
        "beige" to 0xFFD6C6A8,
        "cream" to 0xFFF3EAD3,
        "white" to 0xFFFFFFFF,
        "gold" to 0xFFCA8A04,
        "silver" to 0xFF94A3B8,
        "purple" to 0xFF7C3AED,
        "peach" to 0xFFFDBA74,
        "yellow" to 0xFFEAB308,
        "orange" to 0xFFF97316,
        "coffee" to 0xFF4A2C1D,
        "biscuit" to 0xFFD8B891,
        "pista" to 0xFF98C379,
        "olive" to 0xFF6B7038,
        "mehandi" to 0xFF73783C,
        "chiku" to 0xFFAF8764,
        "cherry" to 0xFF961928,
        "aqua" to 0xFF06B6D4,
        "ivory" to 0xFFF7F3E3,
        "lavender" to 0xFFA78BFA,
        "copper" to 0xFFB87333,
        "camel" to 0xFFC19A6B,
        "mustard" to 0xFFD4A017,
        "mouse" to 0xFF8A8682,
        "rose" to 0xFFE11D48,
        "sky blue" to 0xFF38BDF8,
        "grape" to 0xFF6D28D9,
        "fossil" to 0xFF8B857B,
    )

    fun colorFor(name: String): Color {
        val hex = COLOR_HEX_MAP[name.trim().lowercase()] ?: 0xFFD4D4D8
        return Color(hex)
    }
}

object ImageKitUrls {
    fun thumb(url: String): String = "$url?tr=w-420,f-webp,q-80"
    fun tiny(url: String): String = "$url?tr=w-120,f-webp,q-70"
    fun hiRes(url: String): String = "$url?tr=w-900,q-85"
}

object TallyJsonDecoder {
    private val json = Json { ignoreUnknownKeys = true }

    /**
     * Decodes TallyPrime StkGrpSum.json byte payloads cleanly whether UTF-16 LE (Windows Tally default),
     * UTF-16 BE, UTF-8 with BOM, or plain UTF-8.
     */
    fun decodeBytesToString(bytes: ByteArray): String {
        val decoded = when {
            bytes.size >= 2 && bytes[0] == 0xFF.toByte() && bytes[1] == 0xFE.toByte() ->
                String(bytes, 2, bytes.size - 2, StandardCharsets.UTF_16LE)

            bytes.size >= 2 && bytes[0] == 0xFE.toByte() && bytes[1] == 0xFF.toByte() ->
                String(bytes, 2, bytes.size - 2, StandardCharsets.UTF_16BE)

            bytes.size >= 3 && bytes[0] == 0xEF.toByte() && bytes[1] == 0xBB.toByte() && bytes[2] == 0xBF.toByte() ->
                String(bytes, 3, bytes.size - 3, StandardCharsets.UTF_8)

            bytes.size >= 4 && bytes[1] == 0.toByte() && bytes[3] == 0.toByte() ->
                String(bytes, Charset.forName("UTF-16LE"))

            else ->
                String(bytes, StandardCharsets.UTF_8)
        }
        return decoded.removePrefix("\uFEFF").trim()
    }

    fun decodeBytesToJsonElement(bytes: ByteArray): JsonElement {
        val text = decodeBytesToString(bytes)
        return json.parseToJsonElement(text)
    }
}

object CatalogFilter {
    fun filter(
        items: List<AggregatedCatalogItem>,
        activeCategory: String,
        query: String,
        sortOption: SortOption = SortOption.NEWEST,
    ): List<AggregatedCatalogItem> {
        val q = query.trim().lowercase()
        val filtered = items.filter { item ->
            if (activeCategory != "All" && item.category != activeCategory) return@filter false
            if (q.isEmpty()) return@filter true
            val plantMatch = item.plants.any { it.plantName.lowercase().contains(q) }
            val sizeMatch = item.sizes.any { it.lowercase().contains(q) }
            item.code.lowercase().contains(q) ||
                item.color.lowercase().contains(q) ||
                sizeMatch ||
                plantMatch
        }

        return when (sortOption) {
            SortOption.NEWEST -> filtered
            SortOption.QTY_DESC -> filtered.sortedByDescending { it.totalQty }
            SortOption.QTY_ASC -> filtered.sortedBy { it.totalQty }
            SortOption.PRICE_ASC -> filtered.sortedBy { it.mrpMin ?: Double.MAX_VALUE }
            SortOption.PRICE_DESC -> filtered.sortedByDescending { it.mrpMax ?: 0.0 }
            SortOption.CODE_ASC -> filtered.sortedBy { it.code }
        }
    }
}

object WhatsAppOrderFormatter {
    fun format(items: List<AggregatedCatalogItem>): String {
        val lines = items.mapIndexed { idx, item ->
            "${idx + 1}. ${item.code} - ${item.color.uppercase()} (${item.category}) · Avl: ${item.totalQty}"
        }
        return "Cubix Order List (${lines.size} styles):\n${lines.joinToString("\n")}"
    }
}

fun normalizeServerUrl(raw: String): String {
    val trimmed = raw.trim().trimEnd('/')
    if (trimmed.isEmpty()) return CubixConstants.DEFAULT_SERVER_URL
    return if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
        trimmed
    } else {
        "https://$trimmed"
    }
}
