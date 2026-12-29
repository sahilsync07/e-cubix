package com.ecubix.atelier.ui.components

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material.icons.outlined.Upload
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.ecubix.atelier.R
import com.ecubix.atelier.model.AggregatedCatalogItem
import com.ecubix.atelier.model.PublicUser
import com.ecubix.atelier.ui.AppRoute
import com.ecubix.atelier.ui.theme.AtelierColors
import com.ecubix.atelier.util.CubixConstants
import com.ecubix.atelier.util.ImageKitUrls

@Composable
fun AtelierHeader(
    user: PublicUser,
    subtitle: String,
    activeRoute: AppRoute,
    bagCount: Int = 0,
    showBagButton: Boolean = false,
    onHomeClick: () -> Unit,
    onUploadClick: () -> Unit,
    onAdminClick: () -> Unit,
    onBagClick: () -> Unit = {},
    onLogoutClick: () -> Unit,
) {
    val canUpload = user.role == "super_admin" ||
        (user.role == "admin" && user.plants.any { it.canUpload })
    val roleLabel = when {
        user.role == "super_admin" -> "Super Admin"
        user.role == "distributor" -> "Distributor"
        user.subRole == "executive" -> "Executive"
        else -> "Plant Head"
    }
    val initials = remember(user.name) {
        val parts = user.name.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
        when {
            parts.isEmpty() -> "U"
            parts.size == 1 -> parts[0].take(1).uppercase()
            else -> "${parts.first().first()}${parts.last().first()}".uppercase()
        }
    }
    val uploadPlantCount = if (user.role == "super_admin") 7 else user.plants.count { it.canUpload }
    var profileMenuExpanded by remember { mutableStateOf(false) }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .weight(1f)
                .clickable(onClick = onHomeClick),
            contentAlignment = Alignment.CenterStart,
        ) {
            Image(
                painter = painterResource(id = R.drawable.cubix_logo),
                contentDescription = "Cubix",
                modifier = Modifier.height(34.dp),
                contentScale = ContentScale.Fit,
            )
        }

        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (canUpload) {
                CircularIconAction(
                    icon = Icons.Outlined.Upload,
                    contentDescription = "Upload JSON",
                    active = activeRoute == AppRoute.UPLOAD,
                    onClick = onUploadClick,
                )
            }
            if (user.role == "super_admin") {
                CircularIconAction(
                    icon = Icons.Outlined.Shield,
                    contentDescription = "Super Admin",
                    active = activeRoute == AppRoute.ADMIN,
                    onClick = onAdminClick,
                )
            }
            if (showBagButton) {
                Box {
                    CircularIconAction(
                        icon = Icons.Outlined.ShoppingBag,
                        contentDescription = "Bag",
                        active = false,
                        onClick = onBagClick,
                    )
                    if (bagCount > 0) {
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .offset(x = 2.dp, y = (-2).dp)
                                .size(17.dp)
                                .clip(CircleShape)
                                .background(AtelierColors.Ink),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = bagCount.toString(),
                                color = Color.White,
                                fontSize = 9.5.sp,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                }
            }
            Box {
                Surface(
                    onClick = { profileMenuExpanded = true },
                    shape = CircleShape,
                    color = AtelierColors.Ink,
                    modifier = Modifier.size(40.dp),
                    shadowElevation = 2.dp,
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            text = initials,
                            color = Color.White,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }

                DropdownMenu(
                    expanded = profileMenuExpanded,
                    onDismissRequest = { profileMenuExpanded = false },
                    containerColor = Color.White,
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(3.dp),
                    ) {
                        Text(user.name, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = AtelierColors.Ink)
                        Text(user.phone, fontSize = 12.sp, color = AtelierColors.InkSecondary)
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.padding(top = 4.dp),
                        ) {
                            StatusPill(text = roleLabel, tone = BadgeTone.MUTED)
                            if (uploadPlantCount > 0) {
                                StatusPill(
                                    text = if (user.role == "super_admin") "All 7 plants" else "$uploadPlantCount upload",
                                    tone = BadgeTone.OK,
                                )
                            }
                        }
                    }
                    HorizontalDivider(color = AtelierColors.Border)
                    DropdownMenuItem(
                        text = { Text("Catalog") },
                        onClick = {
                            profileMenuExpanded = false
                            onHomeClick()
                        },
                    )
                    if (canUpload) {
                        DropdownMenuItem(
                            text = { Text("Upload Stock") },
                            onClick = {
                                profileMenuExpanded = false
                                onUploadClick()
                            },
                        )
                    }
                    if (user.role == "super_admin") {
                        DropdownMenuItem(
                            text = { Text("Admin Console") },
                            onClick = {
                                profileMenuExpanded = false
                                onAdminClick()
                            },
                        )
                    }
                    HorizontalDivider(color = AtelierColors.Border)
                    DropdownMenuItem(
                        text = { Text("Sign Out", color = Color(0xFF991B1B), fontWeight = FontWeight.Medium) },
                        leadingIcon = {
                            Icon(
                                imageVector = Icons.AutoMirrored.Outlined.Logout,
                                contentDescription = null,
                                tint = Color(0xFF991B1B),
                                modifier = Modifier.size(18.dp),
                            )
                        },
                        onClick = {
                            profileMenuExpanded = false
                            onLogoutClick()
                        },
                    )
                }
            }
        }
    }
}

@Composable
fun CircularIconAction(
    icon: ImageVector,
    contentDescription: String,
    active: Boolean,
    onClick: () -> Unit,
) {
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = if (active) AtelierColors.Ink else AtelierColors.Surface,
        contentColor = if (active) Color.White else AtelierColors.Ink,
        shadowElevation = if (active) 4.dp else 2.dp,
        border = if (active) null else BorderStroke(1.dp, AtelierColors.Border),
        modifier = Modifier.size(39.dp),
    ) {
        Box(contentAlignment = Alignment.Center) {
            Icon(imageVector = icon, contentDescription = contentDescription, modifier = Modifier.size(18.dp))
        }
    }
}

enum class BadgeTone { OK, WARN, DANGER, MUTED }

@Composable
fun StatusPill(text: String, tone: BadgeTone = BadgeTone.MUTED, modifier: Modifier = Modifier) {
    val (bg, fg, border) = when (tone) {
        BadgeTone.OK -> Triple(AtelierColors.SuccessBg, AtelierColors.SuccessInk, AtelierColors.SuccessBorder)
        BadgeTone.WARN -> Triple(AtelierColors.WarnBg, AtelierColors.WarnInk, AtelierColors.WarnBorder)
        BadgeTone.DANGER -> Triple(AtelierColors.DangerBg, AtelierColors.DangerInk, AtelierColors.DangerBorder)
        BadgeTone.MUTED -> Triple(AtelierColors.SurfaceAlt, AtelierColors.InkSecondary, AtelierColors.Border)
    }
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(999.dp),
        color = bg,
        border = BorderStroke(1.dp, border),
    ) {
        Text(
            text = text,
            color = fg,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
        )
    }
}

@Composable
fun ProductGridCard(
    item: AggregatedCatalogItem,
    isSaved: Boolean,
    inBag: Boolean,
    onCardClick: () -> Unit,
    onToggleSave: () -> Unit,
    onToggleBag: () -> Unit,
) {
    val swatch = CubixConstants.colorFor(item.color)

    Surface(
        onClick = onCardClick,
        shape = RoundedCornerShape(22.dp),
        color = AtelierColors.Surface,
        shadowElevation = 4.dp,
        border = BorderStroke(1.dp, AtelierColors.Border),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(0.80f)
                    .clip(RoundedCornerShape(bottomStart = 16.dp, bottomEnd = 16.dp))
                    .background(Color(0xFFECEEF2)),
            ) {
                if (!item.imageUrl.isNullOrBlank()) {
                    AsyncImage(
                        model = ImageKitUrls.thumb(item.imageUrl),
                        contentDescription = "${item.code} ${item.color}",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize(),
                    )
                } else {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(
                                Brush.linearGradient(
                                    listOf(Color(0xFFF8F9FB), Color(0xFFECEFF4)),
                                ),
                            )
                            .padding(14.dp),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(44.dp)
                                .clip(CircleShape)
                                .background(swatch)
                                .border(2.5.dp, Color.White, CircleShape),
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            text = item.code,
                            fontFamily = FontFamily.Serif,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Medium,
                            color = AtelierColors.Ink,
                        )
                        Spacer(modifier = Modifier.height(4.dp))
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = Color.White.copy(alpha = 0.85f),
                        ) {
                            Text(
                                text = "${item.color} · Photo Pending",
                                fontSize = 10.sp,
                                color = AtelierColors.InkSecondary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                            )
                        }
                    }
                }

                // Heart save button top-left (matches original .p-heart / .p-heart.saved)
                Surface(
                    onClick = onToggleSave,
                    shape = CircleShape,
                    color = if (isSaved) AtelierColors.Ink else Color(0xFFF6F6F1).copy(alpha = 0.90f),
                    shadowElevation = 2.dp,
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(8.dp)
                        .size(30.dp),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = if (isSaved) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                            contentDescription = "Save",
                            tint = if (isSaved) Color.White else AtelierColors.Ink,
                            modifier = Modifier.size(15.dp),
                        )
                    }
                }

                // Live stock pill top-right (matches original .p-stock-pill)
                val zeroStock = item.totalQty <= 0
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = if (zeroStock) Color(0xFF991B1B).copy(alpha = 0.88f) else AtelierColors.Ink.copy(alpha = 0.82f),
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(8.dp),
                ) {
                    Text(
                        text = "${item.totalQty} ${item.unit.lowercase()}",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Color.White,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                    )
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = item.code,
                        fontFamily = FontFamily.Serif,
                        fontWeight = FontWeight.Medium,
                        fontSize = 16.sp,
                        color = AtelierColors.Ink,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = "${item.color} · ${item.category}",
                        fontSize = 11.sp,
                        color = AtelierColors.InkSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    val meta = buildString {
                        append(if (item.sizes.isNotEmpty()) item.sizes.joinToString(", ") else "Standard")
                        if (item.mrpMin != null) {
                            append(" · ₹${item.mrpMin.toInt()}")
                        }
                    }
                    Text(
                        text = meta,
                        fontSize = 10.sp,
                        color = AtelierColors.InkMuted,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }

                Spacer(modifier = Modifier.width(6.dp))

                // Original .p-add circle (dark obsidian or emerald green when in bag)
                Surface(
                    onClick = onToggleBag,
                    shape = CircleShape,
                    color = if (inBag) Color(0xFF2F5E41) else AtelierColors.Ink,
                    contentColor = Color.White,
                    shadowElevation = 3.dp,
                    modifier = Modifier.size(29.dp),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = if (inBag) Icons.Filled.Check else Icons.Filled.Add,
                            contentDescription = if (inBag) "In Bag" else "Add to Bag",
                            modifier = Modifier.size(16.dp),
                        )
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun ProductDetailBottomSheet(
    item: AggregatedCatalogItem,
    colorVariants: List<AggregatedCatalogItem>,
    inBag: Boolean,
    isSaved: Boolean,
    onDismiss: () -> Unit,
    onSelectVariant: (AggregatedCatalogItem) -> Unit,
    onToggleSave: () -> Unit,
    onToggleBag: () -> Unit,
) {
    val context = LocalContext.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val gallery = item.galleryUrls.ifEmpty { listOfNotNull(item.imageUrl) }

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
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(text = item.code, style = MaterialTheme.typography.headlineLarge)
                    val mrpLabel = when {
                        item.mrpMin == null -> ""
                        item.mrpMax != null && item.mrpMax != item.mrpMin ->
                            " · MRP ₹${item.mrpMin.toInt()}–₹${item.mrpMax.toInt()}"
                        else -> " · MRP ₹${item.mrpMin.toInt()}"
                    }
                    Text(
                        text = "${item.color} · ${item.category}$mrpLabel",
                        color = AtelierColors.InkSecondary,
                        fontSize = 13.sp,
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    CircularIconAction(
                        icon = if (isSaved) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                        contentDescription = "Save",
                        active = isSaved,
                        onClick = onToggleSave,
                    )
                    CircularIconAction(
                        icon = Icons.Filled.Close,
                        contentDescription = "Close",
                        active = false,
                        onClick = onDismiss,
                    )
                }
            }

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(300.dp)
                    .clip(RoundedCornerShape(20.dp))
                    .background(AtelierColors.SurfaceAlt),
                contentAlignment = Alignment.Center,
            ) {
                if (gallery.isNotEmpty()) {
                    val pagerState = rememberPagerState(pageCount = { gallery.size })
                    HorizontalPager(state = pagerState, modifier = Modifier.fillMaxSize()) { page ->
                        AsyncImage(
                            model = ImageKitUrls.hiRes(gallery[page]),
                            contentDescription = "${item.code} image ${page + 1}",
                            contentScale = ContentScale.Fit,
                            modifier = Modifier.fillMaxSize(),
                        )
                    }
                    if (gallery.size > 1) {
                        Row(
                            modifier = Modifier
                                .align(Alignment.BottomCenter)
                                .padding(10.dp)
                                .clip(RoundedCornerShape(999.dp))
                                .background(Color.Black.copy(alpha = 0.45f))
                                .padding(horizontal = 10.dp, vertical = 5.dp),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            repeat(gallery.size) { idx ->
                                Box(
                                    modifier = Modifier
                                        .size(if (pagerState.currentPage == idx) 8.dp else 6.dp)
                                        .clip(CircleShape)
                                        .background(
                                            if (pagerState.currentPage == idx) Color.White
                                            else Color.White.copy(alpha = 0.45f),
                                        ),
                                )
                            }
                        }
                    }
                } else {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(64.dp)
                                .clip(CircleShape)
                                .background(CubixConstants.colorFor(item.color))
                                .border(1.dp, Color.Black.copy(alpha = 0.14f), CircleShape),
                        )
                        Text(item.code, style = MaterialTheme.typography.headlineMedium)
                        Text(
                            "${item.color} · Photo Pending",
                            fontSize = 12.sp,
                            color = AtelierColors.InkSecondary,
                        )
                    }
                }
            }

            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                StatusPill(
                    text = "Total Live Stock: ${item.totalQty} ${item.unit.lowercase()}",
                    tone = if (item.totalQty > 0) BadgeTone.OK else BadgeTone.DANGER,
                )
                if (item.sizes.isNotEmpty()) {
                    StatusPill(text = "Sizes: ${item.sizes.joinToString(", ")}", tone = BadgeTone.MUTED)
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = "Plant-wise stock availability",
                    fontSize = 12.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = AtelierColors.InkSecondary,
                )
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = AtelierColors.StudioBg,
                    border = BorderStroke(1.dp, AtelierColors.Border),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        item.plants.forEachIndexed { idx, p ->
                            if (idx > 0) {
                                HorizontalDivider(
                                    modifier = Modifier.padding(vertical = 8.dp),
                                    color = AtelierColors.Border,
                                )
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = p.plantName,
                                        fontWeight = FontWeight.SemiBold,
                                        fontSize = 13.5.sp,
                                    )
                                    val sizeDesc = p.sizes.joinToString(" · ") { s ->
                                        val mrpPart = s.mrp?.let { " (₹${it.toInt()})" } ?: ""
                                        "${s.sizeRange}$mrpPart: ${s.qty}"
                                    }
                                    Text(
                                        text = sizeDesc,
                                        fontSize = 11.5.sp,
                                        color = AtelierColors.InkMuted,
                                    )
                                }
                                Text(
                                    text = "${p.qty} ${p.unit.lowercase()}",
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.sp,
                                )
                            }
                        }
                    }
                }
            }

            if (colorVariants.isNotEmpty()) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = "Available colors",
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = AtelierColors.InkSecondary,
                    )
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        colorVariants.forEach { variant ->
                            val selected = variant.key == item.key
                            FilterChip(
                                selected = selected,
                                onClick = { onSelectVariant(variant) },
                                label = {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(10.dp)
                                                .clip(CircleShape)
                                                .background(CubixConstants.colorFor(variant.color))
                                                .border(0.8.dp, Color.Black.copy(alpha = 0.2f), CircleShape),
                                        )
                                        Text("${variant.color} (${variant.totalQty})", fontSize = 12.sp)
                                    }
                                },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = AtelierColors.Ink,
                                    selectedLabelColor = Color.White,
                                ),
                            )
                        }
                    }
                }
            }

            Button(
                onClick = onToggleBag,
                shape = RoundedCornerShape(999.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = AtelierColors.Ink,
                    contentColor = Color.White,
                ),
                contentPadding = PaddingValues(vertical = 14.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = if (inBag) "Remove from Bag" else "Add to Bag",
                    fontWeight = FontWeight.SemiBold,
                )
            }

            if (!item.imageUrl.isNullOrBlank()) {
                OutlinedButton(
                    onClick = {
                        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(item.imageUrl))
                        context.startActivity(intent)
                    },
                    shape = RoundedCornerShape(999.dp),
                    border = BorderStroke(1.dp, AtelierColors.Border),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Outlined.OpenInNew,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp),
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Open Full Size Image", color = AtelierColors.Ink)
                }
            }
        }
    }
}
