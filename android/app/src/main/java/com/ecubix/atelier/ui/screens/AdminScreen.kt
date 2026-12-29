package com.ecubix.atelier.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ecubix.atelier.model.Plant
import com.ecubix.atelier.model.PublicUser
import com.ecubix.atelier.model.UpsertUserRequest
import com.ecubix.atelier.model.UserPlantAssignment
import com.ecubix.atelier.ui.AppRoute
import com.ecubix.atelier.ui.CubixUiState
import com.ecubix.atelier.ui.CubixViewModel
import com.ecubix.atelier.ui.components.AtelierHeader
import com.ecubix.atelier.ui.components.BadgeTone
import com.ecubix.atelier.ui.components.StatusPill
import com.ecubix.atelier.ui.theme.AtelierColors

private enum class AdminSection(val label: String) {
    SECURITY("Code"),
    USERS("Whitelist"),
    IMAGEKIT("ImageKit"),
    MIRROR("DB & Mirror"),
}

@Composable
fun AdminScreen(
    state: CubixUiState,
    vm: CubixViewModel,
    onShowMessage: (String) -> Unit,
) {
    val user = state.currentUser ?: return
    val context = LocalContext.current
    var section by remember { mutableStateOf(AdminSection.SECURITY) }
    var editingUser by remember { mutableStateOf<PublicUser?>(null) }
    var showUserSheet by remember { mutableStateOf(false) }

    var aliasCode by remember { mutableStateOf("") }
    var aliasColor by remember { mutableStateOf("") }
    var aliasUrl by remember { mutableStateOf("") }
    var aliasNote by remember { mutableStateOf("") }

    val plantNameMap = remember(state.adminPlants) {
        state.adminPlants.associate { it.id to it.name }
    }

    Scaffold(
        containerColor = AtelierColors.StudioBg,
        topBar = {
            AtelierHeader(
                user = user,
                subtitle = "${user.name} · Super Admin Console",
                activeRoute = AppRoute.ADMIN,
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
                    Text(
                        text = "Super Admin Console",
                        style = MaterialTheme.typography.headlineLarge,
                        modifier = Modifier
                            .weight(1f)
                            .padding(end = 8.dp),
                    )
                    OutlinedButton(
                        onClick = { vm.navigateTo(AppRoute.CATALOG) },
                        shape = RoundedCornerShape(999.dp),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                    ) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Storefront", color = AtelierColors.Ink, maxLines = 1, softWrap = false)
                    }
                }
            }

            item {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(AdminSection.entries) { tab ->
                        FilterChip(
                            selected = section == tab,
                            onClick = { section = tab },
                            label = { Text(tab.label, fontSize = 12.5.sp) },
                            shape = RoundedCornerShape(999.dp),
                            colors = FilterChipDefaults.filterChipColors(
                                containerColor = AtelierColors.Surface,
                                selectedContainerColor = AtelierColors.Ink,
                                selectedLabelColor = Color.White,
                            ),
                        )
                    }
                }
            }

            when (section) {
                AdminSection.SECURITY -> {
                    val daily = state.dailyCode
                    if (daily != null) {
                        item {
                            Surface(
                                shape = RoundedCornerShape(22.dp),
                                color = AtelierColors.Surface,
                                border = BorderStroke(1.dp, AtelierColors.Border),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(
                                    modifier = Modifier.padding(18.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    Text(
                                        text = "ACCESS CODE (${daily.todayIst})",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = AtelierColors.InkSecondary,
                                    )
                                    Text(
                                        text = daily.todayCode,
                                        style = MaterialTheme.typography.headlineLarge,
                                        fontSize = 38.sp,
                                        letterSpacing = 4.sp,
                                        fontFamily = FontFamily.Monospace,
                                    )
                                    Button(
                                        onClick = {
                                            val cb = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                            cb.setPrimaryClip(ClipData.newPlainText("Code", daily.todayCode))
                                            onShowMessage("Copied Code")
                                        },
                                        shape = RoundedCornerShape(999.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = AtelierColors.Ink),
                                    ) {
                                        Icon(Icons.Filled.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text("Copy Code")
                                    }

                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Text("Require Code at Login", fontSize = 13.sp)
                                        Switch(
                                            checked = daily.dailyCodeRequiredGlobally,
                                            onCheckedChange = { vm.toggleGlobalDailyCode(it) },
                                        )
                                    }
                                }
                            }
                        }

                        item {
                            Text("7-Day Schedule", style = MaterialTheme.typography.headlineMedium)
                        }

                        items(daily.upcoming) { row ->
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = AtelierColors.Surface,
                                border = BorderStroke(1.dp, AtelierColors.Border),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    modifier = Modifier.padding(14.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(row.date, fontSize = 13.sp)
                                    Text(
                                        row.code,
                                        fontFamily = FontFamily.Monospace,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 15.sp,
                                    )
                                    StatusPill(
                                        text = if (row.date == daily.todayIst) "Today" else "Scheduled",
                                        tone = if (row.date == daily.todayIst) BadgeTone.OK else BadgeTone.MUTED,
                                    )
                                }
                            }
                        }
                    }
                }

                AdminSection.USERS -> {
                    item {
                        Button(
                            onClick = {
                                editingUser = null
                                showUserSheet = true
                            },
                            shape = RoundedCornerShape(999.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = AtelierColors.Ink),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Icon(Icons.Filled.PersonAdd, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Add Whitelisted User")
                        }
                    }

                    items(state.adminUsers, key = { it.id }) { u ->
                        Surface(
                            shape = RoundedCornerShape(18.dp),
                            color = AtelierColors.Surface,
                            border = BorderStroke(1.dp, AtelierColors.Border),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(u.name, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                                        Text(u.phone, fontSize = 12.sp, color = AtelierColors.InkSecondary)
                                    }
                                    StatusPill(
                                        text = if (u.isActive) "Active" else "Suspended",
                                        tone = if (u.isActive) BadgeTone.OK else BadgeTone.DANGER,
                                    )
                                }

                                val plantsStr = if (u.role == "super_admin") {
                                    "All Plants"
                                } else {
                                    u.plants.joinToString(", ") { plantNameMap[it.plantId] ?: it.plantId }
                                        .ifBlank { "No plant assigned" }
                                }
                                Text(
                                    text = "${u.role} (${u.subRole}) · $plantsStr",
                                    fontSize = 12.sp,
                                    color = AtelierColors.InkSecondary,
                                )

                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedButton(
                                        onClick = {
                                            editingUser = u
                                            showUserSheet = true
                                        },
                                        shape = RoundedCornerShape(999.dp),
                                    ) {
                                        Text("Edit", color = AtelierColors.Ink, fontSize = 12.sp)
                                    }
                                    OutlinedButton(
                                        onClick = { vm.revokeUserSessions(u) },
                                        shape = RoundedCornerShape(999.dp),
                                    ) {
                                        Text("Revoke Sessions", color = AtelierColors.Ink, fontSize = 12.sp)
                                    }
                                }
                            }
                        }
                    }
                }

                AdminSection.IMAGEKIT -> {
                    val ik = state.imageKitStatus
                    if (ik != null) {
                        item {
                            Surface(
                                shape = RoundedCornerShape(20.dp),
                                color = AtelierColors.Surface,
                                border = BorderStroke(1.dp, AtelierColors.Border),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(
                                    modifier = Modifier.padding(16.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    Text("ImageKit Index (`sbesfskil`)", style = MaterialTheme.typography.headlineMedium)
                                    Text(
                                        "${ik.catalogCount} indexed photos · Unmatched active: ${ik.unmatchedActiveItems.size}",
                                        fontSize = 12.5.sp,
                                        color = AtelierColors.InkSecondary,
                                    )
                                    Button(
                                        onClick = { vm.syncImageKit() },
                                        enabled = !state.adminBusy,
                                        shape = RoundedCornerShape(999.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = AtelierColors.Ink),
                                    ) {
                                        Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text("Sync ImageKit /cubix")
                                    }
                                }
                            }
                        }

                        item {
                            Surface(
                                shape = RoundedCornerShape(20.dp),
                                color = AtelierColors.Surface,
                                border = BorderStroke(1.dp, AtelierColors.Border),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(
                                    modifier = Modifier.padding(16.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    Text("Map Manual ImageKit Alias", style = MaterialTheme.typography.headlineMedium)
                                    OutlinedTextField(
                                        value = aliasCode,
                                        onValueChange = { aliasCode = it },
                                        label = { Text("Article Code (e.g. 24140)") },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                    OutlinedTextField(
                                        value = aliasColor,
                                        onValueChange = { aliasColor = it },
                                        label = { Text("Color (e.g. grape)") },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                    OutlinedTextField(
                                        value = aliasUrl,
                                        onValueChange = { aliasUrl = it },
                                        label = { Text("ImageKit URL") },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                    OutlinedTextField(
                                        value = aliasNote,
                                        onValueChange = { aliasNote = it },
                                        label = { Text("Note (optional)") },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                    Button(
                                        onClick = {
                                            vm.saveImageAlias(aliasCode, aliasColor, aliasUrl, aliasNote)
                                            aliasCode = ""
                                            aliasColor = ""
                                            aliasUrl = ""
                                            aliasNote = ""
                                        },
                                        enabled = aliasCode.isNotBlank() && aliasColor.isNotBlank() && aliasUrl.isNotBlank(),
                                        shape = RoundedCornerShape(999.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = AtelierColors.Ink),
                                    ) {
                                        Text("Save Alias & Link Live Stock")
                                    }
                                }
                            }
                        }

                        items(ik.unmatchedActiveItems) { m ->
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = AtelierColors.Surface,
                                border = BorderStroke(1.dp, AtelierColors.Border),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    modifier = Modifier.padding(12.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("${m.code} · ${m.color}", fontWeight = FontWeight.SemiBold)
                                        Text(
                                            "Tally: ${m.rawColor} · ${m.category} · Qty ${m.totalQty}",
                                            fontSize = 11.5.sp,
                                            color = AtelierColors.InkSecondary,
                                        )
                                    }
                                    OutlinedButton(
                                        onClick = {
                                            aliasCode = m.code
                                            aliasColor = m.color
                                            aliasUrl = "https://ik.imagekit.io/sbesfskil/cubix/${m.code}-${m.color.replace(" ", "-")}.jpg"
                                        },
                                        shape = RoundedCornerShape(999.dp),
                                    ) {
                                        Text("Prefill", color = AtelierColors.Ink, fontSize = 12.sp)
                                    }
                                }
                            }
                        }
                    }
                }

                AdminSection.MIRROR -> {
                    val m = state.mirrorStatus
                    if (m != null) {
                        item {
                            Surface(
                                shape = RoundedCornerShape(22.dp),
                                color = AtelierColors.Surface,
                                border = BorderStroke(1.dp, AtelierColors.Border),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(
                                    modifier = Modifier.padding(16.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    Text("Dual-Database & GitHub Mirror", style = MaterialTheme.typography.headlineMedium)
                                    Text("Engine: ${m.mode.uppercase()} · Live Rows: ${m.stockRowsCount}", fontSize = 13.sp)
                                    Text(
                                        "GitHub: ${if (m.githubConfigured) m.githubRepo ?: "Connected" else "Not configured"}",
                                        fontSize = 12.sp,
                                        color = AtelierColors.InkSecondary,
                                    )
                                    m.settings.lastGitHubCommitSha?.let { sha ->
                                        Text("Last Commit: ${sha.take(10)}", fontSize = 12.sp, color = AtelierColors.InkMuted)
                                    }
                                    m.settings.lastGitHubMirrorError?.let { err ->
                                        StatusPill(text = err, tone = BadgeTone.DANGER)
                                    }
                                    Button(
                                        onClick = { vm.triggerMirrorAction("push") },
                                        enabled = !state.adminBusy,
                                        shape = RoundedCornerShape(999.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = AtelierColors.Ink),
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Text("Push Snapshot to GitHub Mirror")
                                    }
                                    OutlinedButton(
                                        onClick = { vm.triggerMirrorAction("restore") },
                                        enabled = !state.adminBusy,
                                        shape = RoundedCornerShape(999.dp),
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Text("Restore DB from GitHub Mirror", color = AtelierColors.Ink)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showUserSheet) {
        UserEditorSheet(
            existing = editingUser,
            plants = state.adminPlants,
            onDismiss = { showUserSheet = false },
            onSave = { req ->
                vm.saveUser(req)
                showUserSheet = false
            },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun UserEditorSheet(
    existing: PublicUser?,
    plants: List<Plant>,
    onDismiss: () -> Unit,
    onSave: (UpsertUserRequest) -> Unit,
) {
    var name by remember(existing) { mutableStateOf(existing?.name ?: "") }
    var phone by remember(existing) { mutableStateOf(existing?.phone ?: "") }
    var role by remember(existing) { mutableStateOf(existing?.role ?: "distributor") }
    var subRole by remember(existing) { mutableStateOf(existing?.subRole ?: "distributor") }
    var pin by remember(existing) { mutableStateOf("") }
    var isActive by remember(existing) { mutableStateOf(existing?.isActive ?: true) }
    var requireDailyCode by remember(existing) { mutableStateOf(existing?.requireDailyCode ?: true) }
    var selectedPlants by remember(existing) {
        mutableStateOf(existing?.plants?.map { it.plantId }?.toSet() ?: emptySet())
    }

    ModalBottomSheet(onDismissRequest = onDismiss, containerColor = AtelierColors.Surface) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 18.dp)
                .padding(bottom = 26.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                text = if (existing == null) "Add Whitelisted User" else "Edit User",
                style = MaterialTheme.typography.headlineMedium,
            )

            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text("Full Name") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = phone,
                onValueChange = { phone = it },
                label = { Text("Mobile Number") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )

            Text("Role", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = AtelierColors.InkSecondary)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("distributor" to "Distributor", "admin" to "Admin", "super_admin" to "Super Admin").forEach { (rKey, rLabel) ->
                    FilterChip(
                        selected = role == rKey,
                        onClick = {
                            role = rKey
                            if (rKey == "distributor") subRole = "distributor"
                            else if (subRole == "distributor") subRole = "plant_head"
                        },
                        label = { Text(rLabel) },
                    )
                }
            }

            if (role == "admin") {
                Text("Admin Type", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = AtelierColors.InkSecondary)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("plant_head" to "Plant Head", "executive" to "Executive").forEach { (k, label) ->
                        FilterChip(
                            selected = subRole == k,
                            onClick = { subRole = k },
                            label = { Text(label) },
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        if (subRole == "plant_head") "Plants Allowed to Upload Stock (select one or more)"
                        else "Assigned Plants (view & orders only)",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = AtelierColors.InkSecondary,
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedButton(
                        onClick = {
                            selectedPlants = if (selectedPlants.size == plants.size) emptySet()
                            else plants.map { it.id }.toSet()
                        },
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                        shape = RoundedCornerShape(999.dp),
                    ) {
                        Text(
                            if (selectedPlants.size == plants.size) "Clear" else "Select All",
                            fontSize = 11.sp,
                            color = AtelierColors.Ink,
                        )
                    }
                }
                Text(
                    if (subRole == "plant_head") "${selectedPlants.size} of ${plants.size} selected — user can upload TallyPrime JSON stock for these plant(s)."
                    else "${selectedPlants.size} of ${plants.size} selected — read-only plant access.",
                    fontSize = 11.sp,
                    color = AtelierColors.InkMuted,
                )
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    plants.forEach { plant ->
                        val checked = selectedPlants.contains(plant.id)
                        FilterChip(
                            selected = checked,
                            onClick = {
                                selectedPlants = if (checked) selectedPlants - plant.id else selectedPlants + plant.id
                            },
                            label = { Text(plant.name) },
                        )
                    }
                }
            }

            OutlinedTextField(
                value = pin,
                onValueChange = { pin = it },
                label = { Text(if (existing == null) "Assigned PIN / Password" else "New PIN (leave blank to keep)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Active Account")
                Switch(checked = isActive, onCheckedChange = { isActive = it })
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Require Code")
                Switch(checked = requireDailyCode, onCheckedChange = { requireDailyCode = it })
            }

            Button(
                onClick = {
                    onSave(
                        UpsertUserRequest(
                            id = existing?.id,
                            name = name,
                            phone = phone,
                            role = role,
                            subRole = if (role == "distributor") "distributor" else subRole,
                            pin = pin.ifBlank { null },
                            isActive = isActive,
                            requireDailyCode = requireDailyCode,
                            plants = if (role == "distributor") emptyList() else selectedPlants.map {
                                UserPlantAssignment(
                                    plantId = it,
                                    canUpload = subRole == "plant_head" || role == "super_admin",
                                )
                            },
                        ),
                    )
                },
                enabled = name.isNotBlank() && phone.isNotBlank() && (existing != null || pin.length >= 4),
                shape = RoundedCornerShape(999.dp),
                colors = ButtonDefaults.buttonColors(containerColor = AtelierColors.Ink),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(if (existing == null) "Add to Whitelist" else "Save Changes")
            }
        }
    }
}
