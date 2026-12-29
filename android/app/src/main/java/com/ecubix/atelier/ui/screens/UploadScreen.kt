package com.ecubix.atelier.ui.screens

import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CloudUpload
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Restore
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.ecubix.atelier.ui.AppRoute
import com.ecubix.atelier.ui.CubixUiState
import com.ecubix.atelier.ui.CubixViewModel
import com.ecubix.atelier.ui.components.AtelierHeader
import com.ecubix.atelier.ui.components.BadgeTone
import com.ecubix.atelier.ui.components.StatusPill
import com.ecubix.atelier.ui.theme.AtelierColors
import com.ecubix.atelier.util.CubixConstants
import com.ecubix.atelier.util.ImageKitUrls

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun UploadScreen(
    state: CubixUiState,
    vm: CubixViewModel,
) {
    val user = state.currentUser ?: return
    val context = LocalContext.current
    var plantMenuExpanded by remember { mutableStateOf(false) }
    var onlyMissingImg by remember { mutableStateOf(false) }

    val plantNameMap = remember(state.uploadablePlants) {
        state.uploadablePlants.associate { it.id to it.name }
    }

    val filePicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument(),
    ) { uri: Uri? ->
        if (uri != null) {
            val fileName = runCatching {
                context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                    val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (cursor.moveToFirst() && idx >= 0) cursor.getString(idx) else null
                }
            }.getOrNull() ?: "StkGrpSum.json"

            val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
            if (bytes != null) {
                vm.handlePickedJsonBytes(fileName, bytes)
            }
        }
    }

    Scaffold(
        containerColor = AtelierColors.StudioBg,
        topBar = {
            AtelierHeader(
                user = user,
                subtitle = "${user.name} · Plant Stock JSON Portal",
                activeRoute = AppRoute.UPLOAD,
                onHomeClick = { vm.navigateTo(AppRoute.CATALOG) },
                onUploadClick = { vm.navigateTo(AppRoute.UPLOAD) },
                onAdminClick = { vm.navigateTo(AppRoute.ADMIN) },
                onLogoutClick = { vm.logout() },
            )
        },
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Plant Stock Upload", style = MaterialTheme.typography.headlineLarge)
                        Text(
                            "Upload TallyPrime StkGrpSum.json or flat JSON.",
                            fontSize = 12.sp,
                            color = AtelierColors.InkSecondary,
                        )
                    }
                    OutlinedButton(
                        onClick = { vm.navigateTo(AppRoute.CATALOG) },
                        shape = RoundedCornerShape(999.dp),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                    ) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Catalog", color = AtelierColors.Ink, maxLines = 1, softWrap = false)
                    }
                }
            }

            if (state.uploadablePlants.isEmpty()) {
                item {
                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = AtelierColors.Surface,
                        border = BorderStroke(1.dp, AtelierColors.Border),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            text = if (state.uploadBusy) "Loading plant permissions..." else {
                                "Your account does not have upload access assigned to any plant yet. Contact Super Admin."
                            },
                            modifier = Modifier.padding(18.dp),
                            color = AtelierColors.InkSecondary,
                        )
                    }
                }
            } else {
                item {
                    Surface(
                        shape = RoundedCornerShape(22.dp),
                        color = AtelierColors.Surface,
                        border = BorderStroke(1.dp, AtelierColors.Border),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            val selectedPlant = state.uploadablePlants.find { it.id == state.uploadSelectedPlantId }
                            ExposedDropdownMenuBox(
                                expanded = plantMenuExpanded,
                                onExpandedChange = { plantMenuExpanded = !plantMenuExpanded },
                            ) {
                                OutlinedTextField(
                                    value = selectedPlant?.let { "${it.name} (${it.headName})" } ?: "",
                                    onValueChange = {},
                                    readOnly = true,
                                    label = { Text("Plant / Brand Unit") },
                                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = plantMenuExpanded) },
                                    shape = RoundedCornerShape(14.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .menuAnchor(MenuAnchorType.PrimaryNotEditable),
                                )
                                ExposedDropdownMenu(
                                    expanded = plantMenuExpanded,
                                    onDismissRequest = { plantMenuExpanded = false },
                                ) {
                                    state.uploadablePlants.forEach { plant ->
                                        DropdownMenuItem(
                                            text = { Text("${plant.name} (${plant.headName})") },
                                            onClick = {
                                                vm.selectUploadPlant(plant.id)
                                                plantMenuExpanded = false
                                            },
                                        )
                                    }
                                }
                            }

                            OutlinedButton(
                                onClick = { filePicker.launch(arrayOf("application/json", "*/*")) },
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier.fillMaxWidth(),
                                contentPadding = PaddingValues(vertical = 14.dp),
                            ) {
                                Icon(Icons.Filled.Description, contentDescription = null)
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = state.pendingFileName.ifBlank { "Choose StkGrpSum.json or .json" },
                                    color = AtelierColors.Ink,
                                )
                            }

                            if (state.uploadBusy) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(18.dp))
                                    Text("Processing & linking ImageKit catalog...", fontSize = 12.5.sp)
                                }
                            }

                            if (!state.uploadError.isNullOrBlank()) {
                                StatusPill(text = state.uploadError, tone = BadgeTone.DANGER)
                            }
                        }
                    }
                }
            }

            // Dry-Run Preview
            state.uploadPreview?.let { preview ->
                item {
                    Surface(
                        shape = RoundedCornerShape(22.dp),
                        color = AtelierColors.Surface,
                        border = BorderStroke(1.dp, AtelierColors.Border),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Text(
                                text = "Dry-Run Preview (${plantNameMap[preview.plantId] ?: preview.plantId})",
                                style = MaterialTheme.typography.headlineMedium,
                            )
                            Text(
                                text = "Format: ${preview.sourceFormat} · Parsed ${preview.validRows}/${preview.totalRows} rows",
                                fontSize = 12.sp,
                                color = AtelierColors.InkSecondary,
                            )

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                StatMiniCard("In Stock", "${preview.inStockRows}", Modifier.weight(1f))
                                StatMiniCard("Linked", "${preview.matchedImages}", Modifier.weight(1f))
                                StatMiniCard("Missing", "${preview.unmatchedImages}", Modifier.weight(1f))
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Checkbox(
                                        checked = onlyMissingImg,
                                        onCheckedChange = { onlyMissingImg = it },
                                    )
                                    Text("Only missing images", fontSize = 12.sp)
                                }

                                Button(
                                    onClick = { vm.publishSelectedStock() },
                                    enabled = !state.uploadBusy,
                                    shape = RoundedCornerShape(999.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = AtelierColors.Ink),
                                ) {
                                    Icon(Icons.Filled.CloudUpload, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text("Publish Live")
                                }
                            }

                            val previewRows = preview.items
                                .filter { !onlyMissingImg || it.imageUrl == null }
                                .take(50)

                            previewRows.forEach { row ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    if (!row.imageUrl.isNullOrBlank()) {
                                        AsyncImage(
                                            model = ImageKitUrls.tiny(row.imageUrl),
                                            contentDescription = row.code,
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier
                                                .size(width = 36.dp, height = 44.dp)
                                                .clip(RoundedCornerShape(8.dp)),
                                        )
                                    } else {
                                        Box(
                                            modifier = Modifier
                                                .size(width = 36.dp, height = 44.dp)
                                                .clip(RoundedCornerShape(8.dp))
                                                .background(CubixConstants.colorFor(row.color))
                                                .border(1.dp, AtelierColors.Border, RoundedCornerShape(8.dp)),
                                        )
                                    }
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("${row.code} · ${row.color}", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                                        Text(
                                            "${row.sizeRange.ifBlank { "Std" }} · ${row.category} · ${row.qty} ${row.unit.lowercase()}",
                                            fontSize = 11.sp,
                                            color = AtelierColors.InkSecondary,
                                        )
                                    }
                                    StatusPill(
                                        text = if (row.matchType == "none") "Missing" else row.matchType,
                                        tone = if (row.matchType == "none") BadgeTone.WARN else BadgeTone.OK,
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Recent Uploads & Rollback
            item {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(Icons.Filled.History, contentDescription = null, modifier = Modifier.size(18.dp))
                    Text("Recent Plant Uploads", style = MaterialTheme.typography.headlineMedium)
                }
            }

            items(state.uploadHistory, key = { it.id }) { upload ->
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = AtelierColors.Surface,
                    border = BorderStroke(1.dp, AtelierColors.Border),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "${plantNameMap[upload.plantId] ?: upload.plantId} · ${upload.fileName}",
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 13.5.sp,
                            )
                            Text(
                                text = "${upload.inStockRows}/${upload.totalRows} in stock · By ${upload.uploadedByName}",
                                fontSize = 11.5.sp,
                                color = AtelierColors.InkSecondary,
                            )
                            Text(
                                text = upload.createdAt.take(19).replace('T', ' '),
                                fontSize = 11.sp,
                                color = AtelierColors.InkMuted,
                            )
                        }
                        OutlinedButton(
                            onClick = { vm.rollbackUpload(upload.id) },
                            shape = RoundedCornerShape(999.dp),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                        ) {
                            Icon(Icons.Filled.Restore, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Rollback", fontSize = 12.sp, color = AtelierColors.Ink)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun StatMiniCard(label: String, value: String, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(14.dp),
        color = AtelierColors.StudioBg,
        border = BorderStroke(1.dp, AtelierColors.Border),
    ) {
        Column(modifier = Modifier.padding(10.dp)) {
            Text(value, fontWeight = FontWeight.Bold, fontSize = 18.sp)
            Text(label, fontSize = 11.sp, color = AtelierColors.InkSecondary)
        }
    }
}
