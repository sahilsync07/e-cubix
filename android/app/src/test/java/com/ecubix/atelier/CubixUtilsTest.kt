package com.ecubix.atelier.util

import com.ecubix.atelier.model.AggregatedCatalogItem
import com.ecubix.atelier.model.PlantBreakdownEntry
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.charset.StandardCharsets

class CubixUtilsTest {
    @Test
    fun `decodes UTF-16 LE BOM TallyPrime JSON cleanly`() {
        val rawJson = """{"dspaccbody":{"dspaccline":[{"dspaccname":{"dspdispname":"CB 10276 IVORY 06/10 MRP559/-"}}]}}"""
        val utf16Bytes = rawJson.toByteArray(StandardCharsets.UTF_16LE)
        val withBom = byteArrayOf(0xFF.toByte(), 0xFE.toByte()) + utf16Bytes

        val decoded = TallyJsonDecoder.decodeBytesToJsonElement(withBom)
        assertTrue(decoded.jsonObject.containsKey("dspaccbody"))
    }

    @Test
    fun `filters and sorts catalog by category, code, color, plant, and qty`() {
        val items = listOf(
            AggregatedCatalogItem(
                key = "10276::ivory::Men",
                code = "10276",
                color = "ivory",
                category = "Men",
                totalQty = 50,
                mrpMin = 559.0,
                mrpMax = 559.0,
                sizes = listOf("06/10"),
                plants = listOf(PlantBreakdownEntry(plantId = "eurostar", plantName = "Eurostar", qty = 50)),
            ),
            AggregatedCatalogItem(
                key = "20086::green::Women XL",
                code = "20086",
                color = "green",
                category = "Women XL",
                totalQty = 35,
                mrpMin = 359.0,
                mrpMax = 359.0,
                sizes = listOf("10/12"),
                plants = listOf(PlantBreakdownEntry(plantId = "libra", plantName = "Libra", qty = 35)),
            ),
        )

        assertEquals(1, CatalogFilter.filter(items, "Men", "").size)
        assertEquals(1, CatalogFilter.filter(items, "All", "libra").size)
        assertEquals(1, CatalogFilter.filter(items, "All", "ivory").size)
        assertEquals(0, CatalogFilter.filter(items, "Boys", "").size)

        val sortedByPriceAsc = CatalogFilter.filter(items, "All", "", SortOption.PRICE_ASC)
        assertEquals("20086", sortedByPriceAsc.first().code)

        val sortedByQtyDesc = CatalogFilter.filter(items, "All", "", SortOption.QTY_DESC)
        assertEquals("10276", sortedByQtyDesc.first().code)
    }

    @Test
    fun `formats WhatsApp order list properly`() {
        val formatted = WhatsAppOrderFormatter.format(
            listOf(
                AggregatedCatalogItem(
                    key = "10276::ivory::Men",
                    code = "10276",
                    color = "ivory",
                    category = "Men",
                    totalQty = 50,
                ),
            ),
        )
        assertTrue(formatted.contains("Cubix Order List (1 styles):"))
        assertTrue(formatted.contains("1. 10276 - IVORY (Men) · Avl: 50"))
    }
}
