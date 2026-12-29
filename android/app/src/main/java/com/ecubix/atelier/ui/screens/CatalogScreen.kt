package com.ecubix.atelier.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.ShoppingBag
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material.icons.outlined.Upload
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.ecubix.atelier.model.AggregatedCatalogItem
import com.ecubix.atelier.ui.AppRoute
import com.ecubix.atelier.ui.CatalogTab
import com.ecubix.atelier.ui.CubixUiState
import com.ecubix.atelier.ui.CubixViewModel
import com.ecubix.atelier.ui.components.AtelierHeader
import com.ecubix.atelier.ui.components.ProductDetailBottomSheet
import com.ecubix.atelier.ui.components.ProductGridCard
import com.ecubix.atelier.ui.theme.AtelierColors
import com.ecubix.atelier.util.CatalogFilter
import com.ecubix.atelier.util.CubixConstants
import com.ecubix.atelier.util.ImageKitUrls
import com.ecubix.atelier.util.SortOption

@Composable
fun CatalogScreen(
    state: CubixUiState,
    vm: CubixViewModel,
    onShowMessage: (String) -> Unit,
) {
    val user = state.currentUser ?: return
    val isStaff = user.role == "super_admin" || user.role == "admin"
    val context = LocalContext.current
    var showFilterSheet by remember { mutableStateOf(false) }

    val roleLabel = when {
        user.role == "super_admin" -> "Super Admin"
        user.role == "admin" && user.subRole == "plant_head" -> "Plant Head"
        user.role == "admin" -> "Executive"
        else -> "Distributor"
    }

    val byCode = remember(state.catalogItems) {
        state.catalogItems.groupBy { it.code }
    }

    val filteredItems = remember(
        state.catalogItems,
        state.activeCategory,
        state.searchQuery,
        state.sortOption,
    ) {
        CatalogFilter.filter(
            items = state.catalogItems,
            activeCategory = state.activeCategory,
            query = state.searchQuery,
            sortOption = state.sortOption,
        )
    }

    val savedItems = remember(state.catalogItems, state.savedKeys) {
        state.catalogItems.filter { state.savedKeys.contains(it.key) }
    }

    val bagKeySet = remember(state.bagItems) {
        state.bagItems.map { it.key }.toSet()
    }

    val headerSubtitle = if (user.name.equals(roleLabel, ignoreCase = true)) {
        user.name
    } else {
        "${user.name} · $roleLabel"
    }

    Scaffold(
        containerColor = AtelierColors.StudioBg,
        topBar = {
            AtelierHeader(
                user = user,
                subtitle = headerSubtitle,
                activeRoute = AppRoute.CATALOG,
                bagCount = state.bagItems.size,
                showBagButton = true,
                onHomeClick = { vm.setCatalogTab(CatalogTab.HOME) },
                onUploadClick = { vm.navigateTo(AppRoute.UPLOAD) },
                onAdminClick = { vm.navigateTo(AppRoute.ADMIN) },
                onBagClick = { vm.setCatalogTab(CatalogTab.BAG) },
                onLogoutClick = { vm.logout() },
            )
        },
        bottomBar = {
            AtelierFloatingBottomNav(
                activeTab = state.catalogTab,
                bagCount = state.bagItems.size,
                onSelect = { vm.setCatalogTab(it) },
            )
        },
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            when (state.catalogTab) {
                CatalogTab.HOME -> HomeCatalogBody(
                    state = state,
                    filteredItems = filteredItems,
                    bagKeySet = bagKeySet,
                    isStaff = isStaff,
                    vm = vm,
                    onOpenFilters = { showFilterSheet = true },
                )

                CatalogTab.SAVED -> SavedStylesBody(
                    savedItems = savedItems,
                    bagKeySet = bagKeySet,
                    vm = vm,
                )

                CatalogTab.BAG -> OrderBagBody(
                    bagItems = state.bagItems,
                    onRemove = { vm.toggleBag(it) },
                    onClear = { vm.clearBag() },
                    onExplore = { vm.setCatalogTab(CatalogTab.HOME) },
                    onCopyAndShare = {
                        val text = vm.submitOrderAuditAndFormatWhatsApp()
                        val cb = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                        cb.setPrimaryClip(ClipData.newPlainText("Cubix Order List", text))
                        onShowMessage("Copied order list for WhatsApp!")
                        val shareIntent = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_TEXT, text)
                        }
                        context.startActivity(Intent.createChooser(shareIntent, "Share Cubix Order"))
                    },
                )
            }
        }
    }

    if (showFilterSheet) {
        SortAndFilterBottomSheet(
            state = state,
            isStaff = isStaff,
            onDismiss = { showFilterSheet = false },
            onSelectSort = { vm.setSortOption(it) },
            onSelectPlant = { vm.selectPlant(it) },
            onToggleZero = { vm.setIncludeZero(it) },
            onRefresh = { vm.refreshCatalog() },
            onReset = { vm.resetCatalogFilters() },
        )
    }

    val detail = state.selectedDetailItem
    if (detail != null) {
        ProductDetailBottomSheet(
            item = detail,
            colorVariants = byCode[detail.code] ?: listOf(detail),
            inBag = bagKeySet.contains(detail.key),
            isSaved = state.savedKeys.contains(detail.key),
            onDismiss = { vm.openDetail(null) },
            onSelectVariant = { vm.openDetail(it) },
            onToggleSave = { vm.toggleSaved(detail) },
            onToggleBag = { vm.toggleBag(detail) },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun HomeCatalogBody(
    state: CubixUiState,
    filteredItems: List<AggregatedCatalogItem>,
    bagKeySet: Set<String>,
    isStaff: Boolean,
    vm: CubixViewModel,
    onOpenFilters: () -> Unit,
) {
    val hasActiveFilter = state.selectedPlantId != "all" ||
        state.sortOption != SortOption.NEWEST ||
        state.includeZero

    val activePlantName = state.plants.find { it.id == state.selectedPlantId }?.name

    Column(modifier = Modifier.fillMaxSize()) {
        // Search Pill with Extreme-Right Sort & Filter Menu Button
        Surface(
            shape = RoundedCornerShape(999.dp),
            color = AtelierColors.Surface,
            shadowElevation = 4.dp,
            border = BorderStroke(1.dp, AtelierColors.Border),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 14.dp, end = 6.dp, top = 5.dp, bottom = 5.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(
                    imageVector = Icons.Filled.Search,
                    contentDescription = null,
                    tint = AtelierColors.InkMuted,
                    modifier = Modifier.size(18.dp),
                )
                Spacer(modifier = Modifier.width(8.dp))
                Box(modifier = Modifier.weight(1f)) {
                    if (state.searchQuery.isEmpty()) {
                        Text(
                            text = "Search code, color, or size...",
                            color = AtelierColors.InkMuted,
                            fontSize = 13.5.sp,
                        )
                    }
                    BasicTextField(
                        value = state.searchQuery,
                        onValueChange = { vm.setSearchQuery(it) },
                        singleLine = true,
                        textStyle = TextStyle(color = AtelierColors.Ink, fontSize = 13.5.sp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                if (state.searchQuery.isNotEmpty()) {
                    IconButton(
                        onClick = { vm.setSearchQuery("") },
                        modifier = Modifier.size(30.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Close,
                            contentDescription = "Clear search",
                            tint = AtelierColors.InkMuted,
                            modifier = Modifier.size(16.dp),
                        )
                    }
                }

                // Extreme-Right Menu Button for Sort & Filters (including Plants)
                Box {
                    Surface(
                        onClick = onOpenFilters,
                        shape = CircleShape,
                        color = if (hasActiveFilter) AtelierColors.Ink else AtelierColors.SurfaceAlt,
                        contentColor = if (hasActiveFilter) Color.White else AtelierColors.Ink,
                        modifier = Modifier.size(36.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Outlined.Tune,
                                contentDescription = "Sort and Filters",
                                modifier = Modifier.size(18.dp),
                            )
                        }
                    }
                    if (hasActiveFilter) {
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .size(9.dp)
                                .clip(CircleShape)
                                .background(Color(0xFF10B981))
                                .border(1.5.dp, Color.White, CircleShape),
                        )
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(8.dp))

        // Category Chips Only (Plants collapsed into search bar menu)
        LazyRow(
            contentPadding = PaddingValues(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            items(CubixConstants.CATEGORIES) { cat ->
                val active = state.activeCategory == cat
                FilterChip(
                    selected = active,
                    onClick = { vm.setCategory(cat) },
                    label = { Text(cat, fontSize = 12.5.sp) },
                    shape = RoundedCornerShape(999.dp),
                    colors = FilterChipDefaults.filterChipColors(
                        containerColor = AtelierColors.Surface,
                        labelColor = AtelierColors.InkSecondary,
                        selectedContainerColor = AtelierColors.Ink,
                        selectedLabelColor = Color.White,
                    ),
                )
            }
        }

        // Compact Meta Row showing active filters only when applied
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 18.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val statusSummary = buildString {
                append("${filteredItems.size} live styles")
                if (activePlantName != null) append(" · $activePlantName")
                if (state.sortOption != SortOption.NEWEST) append(" · ${state.sortOption.label}")
            }
            Text(
                text = statusSummary,
                fontSize = 12.sp,
                color = AtelierColors.InkSecondary,
            )
            if (state.catalogRefreshing) {
                CircularProgressIndicator(
                    strokeWidth = 1.8.dp,
                    color = AtelierColors.Ink,
                    modifier = Modifier.size(15.dp),
                )
            }
        }

        PullToRefreshBox(
            isRefreshing = state.catalogRefreshing,
            onRefresh = { vm.refreshCatalog() },
            modifier = Modifier.fillMaxSize(),
        ) {
            if (filteredItems.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(20.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Surface(
                        shape = RoundedCornerShape(24.dp),
                        color = AtelierColors.Surface,
                        border = BorderStroke(1.dp, AtelierColors.Border),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(24.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Text("No live stock matched", style = MaterialTheme.typography.headlineMedium)
                            Text(
                                text = if (state.catalogItems.isEmpty()) {
                                    "No plant has published stock JSON yet."
                                } else {
                                    "Try clearing your search or filters."
                                },
                                fontSize = 13.sp,
                                color = AtelierColors.InkSecondary,
                                textAlign = TextAlign.Center,
                            )
                            val canUpload = isStaff && (state.currentUser?.role == "super_admin" ||
                                state.currentUser?.plants?.any { it.canUpload } == true)
                            if (canUpload && state.catalogItems.isEmpty()) {
                                Button(
                                    onClick = { vm.navigateTo(AppRoute.UPLOAD) },
                                    shape = RoundedCornerShape(999.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = AtelierColors.Ink),
                                ) {
                                    Icon(Icons.Outlined.Upload, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text("Go to Upload Portal")
                                }
                            }
                        }
                    }
                }
            } else {
                LazyVerticalGrid(
                    columns = GridCells.Fixed(2),
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 18.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.fillMaxSize(),
                ) {
                    items(filteredItems, key = { it.key }) { item ->
                        ProductGridCard(
                            item = item,
                            isSaved = state.savedKeys.contains(item.key),
                            inBag = bagKeySet.contains(item.key),
                            onCardClick = { vm.openDetail(item) },
                            onToggleSave = { vm.toggleSaved(item) },
                            onToggleBag = { vm.toggleBag(item) },
                        )
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun SortAndFilterBottomSheet(
    state: CubixUiState,
    isStaff: Boolean,
    onDismiss: () -> Unit,
    onSelectSort: (SortOption) -> Unit,
    onSelectPlant: (String) -> Unit,
    onToggleZero: (Boolean) -> Unit,
    onRefresh: () -> Unit,
    onReset: () -> Unit,
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = AtelierColors.Surface,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 18.dp)
                .padding(bottom = 26.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Sort & Filters", style = MaterialTheme.typography.headlineMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    TextButton(onClick = onRefresh) {
                        Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(16.dp), tint = AtelierColors.Ink)
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Refresh", color = AtelierColors.Ink)
                    }
                    TextButton(onClick = onReset) {
                        Text("Reset", color = AtelierColors.InkSecondary)
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Sort By", fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold, color = AtelierColors.InkSecondary)
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    SortOption.entries.forEach { option ->
                        FilterChip(
                            selected = state.sortOption == option,
                            onClick = { onSelectSort(option) },
                            label = { Text(option.label, fontSize = 12.sp) },
                            shape = RoundedCornerShape(999.dp),
                            colors = FilterChipDefaults.filterChipColors(
                                containerColor = AtelierColors.StudioBg,
                                selectedContainerColor = AtelierColors.Ink,
                                selectedLabelColor = Color.White,
                            ),
                        )
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Plant / Brand Unit", fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold, color = AtelierColors.InkSecondary)
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    FilterChip(
                        selected = state.selectedPlantId == "all",
                        onClick = { onSelectPlant("all") },
                        label = { Text("All Plants", fontSize = 12.sp) },
                        shape = RoundedCornerShape(999.dp),
                        colors = FilterChipDefaults.filterChipColors(
                            containerColor = AtelierColors.StudioBg,
                            selectedContainerColor = AtelierColors.Ink,
                            selectedLabelColor = Color.White,
                        ),
                    )
                    state.plants.forEach { plant ->
                        FilterChip(
                            selected = state.selectedPlantId == plant.id,
                            onClick = { onSelectPlant(plant.id) },
                            label = { Text(plant.name, fontSize = 12.sp) },
                            shape = RoundedCornerShape(999.dp),
                            colors = FilterChipDefaults.filterChipColors(
                                containerColor = AtelierColors.StudioBg,
                                selectedContainerColor = AtelierColors.Ink,
                                selectedLabelColor = Color.White,
                            ),
                        )
                    }
                }
            }

            if (isStaff) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Include 0-stock rows", fontSize = 13.5.sp)
                    Switch(
                        checked = state.includeZero,
                        onCheckedChange = onToggleZero,
                    )
                }
            }

            Button(
                onClick = onDismiss,
                shape = RoundedCornerShape(999.dp),
                colors = ButtonDefaults.buttonColors(containerColor = AtelierColors.Ink),
                contentPadding = PaddingValues(vertical = 13.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Apply", fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
private fun SavedStylesBody(
    savedItems: List<AggregatedCatalogItem>,
    bagKeySet: Set<String>,
    vm: CubixViewModel,
) {
    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 18.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text("Saved Styles", style = MaterialTheme.typography.headlineMedium)
            Text("${savedItems.size}", color = AtelierColors.InkSecondary)
        }
        if (savedItems.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(20.dp),
                contentAlignment = Alignment.Center,
            ) {
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = AtelierColors.Surface,
                    border = BorderStroke(1.dp, AtelierColors.Border),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text("No saved styles yet", style = MaterialTheme.typography.headlineMedium)
                        Text(
                            "Tap the heart on any footwear card to bookmark it here.",
                            fontSize = 13.sp,
                            color = AtelierColors.InkSecondary,
                            textAlign = TextAlign.Center,
                        )
                        Button(
                            onClick = { vm.setCatalogTab(CatalogTab.HOME) },
                            shape = RoundedCornerShape(999.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = AtelierColors.Ink),
                        ) {
                            Text("Browse Live Catalog")
                        }
                    }
                }
            }
        } else {
            LazyVerticalGrid(
                columns = GridCells.Fixed(2),
                contentPadding = PaddingValues(16.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                items(savedItems, key = { it.key }) { item ->
                    ProductGridCard(
                        item = item,
                        isSaved = true,
                        inBag = bagKeySet.contains(item.key),
                        onCardClick = { vm.openDetail(item) },
                        onToggleSave = { vm.toggleSaved(item) },
                        onToggleBag = { vm.toggleBag(item) },
                    )
                }
            }
        }
    }
}

@Composable
private fun OrderBagBody(
    bagItems: List<AggregatedCatalogItem>,
    onRemove: (AggregatedCatalogItem) -> Unit,
    onClear: () -> Unit,
    onExplore: () -> Unit,
    onCopyAndShare: () -> Unit,
) {
    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 18.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Order Bag", style = MaterialTheme.typography.headlineMedium)
            Text("${bagItems.size} item${if (bagItems.size == 1) "" else "s"}", color = AtelierColors.InkSecondary)
        }

        if (bagItems.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(20.dp),
                contentAlignment = Alignment.Center,
            ) {
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = AtelierColors.Surface,
                    border = BorderStroke(1.dp, AtelierColors.Border),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text("Your bag is empty", style = MaterialTheme.typography.headlineMedium)
                        Text(
                            "Tap + on any article to add it to your WhatsApp order list.",
                            fontSize = 13.sp,
                            color = AtelierColors.InkSecondary,
                            textAlign = TextAlign.Center,
                        )
                        Button(
                            onClick = onExplore,
                            shape = RoundedCornerShape(999.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = AtelierColors.Ink),
                        ) {
                            Text("Explore Collection")
                        }
                    }
                }
            }
        } else {
            LazyColumn(
                modifier = Modifier.weight(1f),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(bagItems, key = { it.key }) { item ->
                    Surface(
                        shape = RoundedCornerShape(18.dp),
                        color = AtelierColors.Surface,
                        border = BorderStroke(1.dp, AtelierColors.Border),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            if (!item.imageUrl.isNullOrBlank()) {
                                AsyncImage(
                                    model = ImageKitUrls.tiny(item.imageUrl),
                                    contentDescription = item.code,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier
                                        .size(width = 60.dp, height = 74.dp)
                                        .clip(RoundedCornerShape(12.dp)),
                                )
                            } else {
                                Box(
                                    modifier = Modifier
                                        .size(width = 60.dp, height = 74.dp)
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(CubixConstants.colorFor(item.color))
                                        .border(1.dp, AtelierColors.Border, RoundedCornerShape(12.dp)),
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(item.code, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                                Text(
                                    text = "${item.color} · ${item.category} · Stock: ${item.totalQty}",
                                    fontSize = 12.sp,
                                    color = AtelierColors.InkSecondary,
                                )
                            }
                            IconButton(onClick = { onRemove(item) }) {
                                Icon(Icons.Filled.Close, contentDescription = "Remove")
                            }
                        }
                    }
                }
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Button(
                    onClick = onCopyAndShare,
                    shape = RoundedCornerShape(999.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = AtelierColors.Ink),
                    contentPadding = PaddingValues(vertical = 14.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Icon(Icons.Filled.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Copy & Share for WhatsApp", fontWeight = FontWeight.SemiBold)
                }
                OutlinedButton(
                    onClick = onClear,
                    shape = RoundedCornerShape(999.dp),
                    border = BorderStroke(1.dp, AtelierColors.Border),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Clear Bag", color = AtelierColors.Ink)
                }
            }
        }
    }
}

/**
 * Matches the original Atelier floating bottom pill navigation:
 * 3 equal columns, vertical Icon + small label, raised light bevel pill on the active tab.
 */
@Composable
private fun AtelierFloatingBottomNav(
    activeTab: CatalogTab,
    bagCount: Int,
    onSelect: (CatalogTab) -> Unit,
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        contentAlignment = Alignment.Center,
    ) {
        Surface(
            shape = RoundedCornerShape(26.dp),
            color = Color.Transparent,
            shadowElevation = 10.dp,
            border = BorderStroke(1.dp, Color.White.copy(alpha = 0.94f)),
            modifier = Modifier
                .widthIn(max = 360.dp)
                .fillMaxWidth()
                .height(64.dp),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.verticalGradient(
                            listOf(
                                Color(0xFFFDFDFC),
                                Color(0xFFF5F4F0),
                            ),
                        ),
                    )
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                AtelierNavItem(
                    label = "Home",
                    icon = if (activeTab == CatalogTab.HOME) Icons.Filled.Home else Icons.Outlined.Home,
                    selected = activeTab == CatalogTab.HOME,
                    modifier = Modifier.weight(1f),
                    onClick = { onSelect(CatalogTab.HOME) },
                )
                AtelierNavItem(
                    label = "Saved",
                    icon = if (activeTab == CatalogTab.SAVED) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                    selected = activeTab == CatalogTab.SAVED,
                    modifier = Modifier.weight(1f),
                    onClick = { onSelect(CatalogTab.SAVED) },
                )
                AtelierNavItem(
                    label = "Bag",
                    icon = if (activeTab == CatalogTab.BAG) Icons.Filled.ShoppingBag else Icons.Outlined.ShoppingBag,
                    selected = activeTab == CatalogTab.BAG,
                    badge = bagCount,
                    modifier = Modifier.weight(1f),
                    onClick = { onSelect(CatalogTab.BAG) },
                )
            }
        }
    }
}

@Composable
private fun AtelierNavItem(
    label: String,
    icon: ImageVector,
    selected: Boolean,
    badge: Int = 0,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(20.dp),
        color = if (selected) AtelierColors.Surface else Color.Transparent,
        shadowElevation = if (selected) 2.dp else 0.dp,
        border = if (selected) BorderStroke(1.dp, AtelierColors.Border) else null,
        contentColor = if (selected) AtelierColors.Ink else AtelierColors.InkMuted,
        modifier = modifier.height(52.dp),
    ) {
        Box(contentAlignment = Alignment.Center) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Box {
                    Icon(
                        imageVector = icon,
                        contentDescription = label,
                        modifier = Modifier.size(19.dp),
                    )
                    if (badge > 0) {
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .offset(x = 8.dp, y = (-3).dp)
                                .size(15.dp)
                                .clip(CircleShape)
                                .background(AtelierColors.Ink),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = badge.toString(),
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White,
                            )
                        }
                    }
                }
                Text(
                    text = label,
                    fontSize = 10.5.sp,
                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                    color = if (selected) AtelierColors.Ink else AtelierColors.InkMuted,
                )
            }
        }
    }
}
