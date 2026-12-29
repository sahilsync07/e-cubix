package com.ecubix.atelier

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Snackbar
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.ecubix.atelier.ui.AppRoute
import com.ecubix.atelier.ui.CubixViewModel
import com.ecubix.atelier.ui.screens.AdminScreen
import com.ecubix.atelier.ui.screens.CatalogScreen
import com.ecubix.atelier.ui.screens.LoginScreen
import com.ecubix.atelier.ui.screens.UploadScreen
import com.ecubix.atelier.ui.theme.AtelierColors
import com.ecubix.atelier.ui.theme.ECubixTheme
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            ECubixTheme {
                ECubixApp()
            }
        }
    }
}

@Composable
fun ECubixApp(vm: CubixViewModel = viewModel()) {
    val state by vm.state.collectAsState()
    val snackbarHostState = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()

    LaunchedEffect(state.toastMessage) {
        val msg = state.toastMessage
        if (!msg.isNullOrBlank()) {
            snackbarHostState.showSnackbar(msg)
            vm.clearToast()
        }
    }

    val showMessage: (String) -> Unit = { text ->
        scope.launch { snackbarHostState.showSnackbar(text) }
    }

    Scaffold(
        containerColor = AtelierColors.StudioBg,
        snackbarHost = {
            SnackbarHost(
                hostState = snackbarHostState,
                modifier = Modifier.padding(bottom = 86.dp),
            ) { data ->
                Snackbar(
                    snackbarData = data,
                    containerColor = AtelierColors.Ink,
                    contentColor = Color.White,
                    shape = RoundedCornerShape(999.dp),
                )
            }
        },
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            when (state.route) {
                AppRoute.BOOT -> Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center,
                ) {
                    CircularProgressIndicator(color = AtelierColors.Ink)
                }

                AppRoute.LOGIN -> LoginScreen(
                    state = state,
                    onLogin = { phone, pin, dailyCode -> vm.login(phone, pin, dailyCode) },
                    onUpdateServerUrl = { vm.updateServerUrl(it) },
                    onTestConnection = { vm.testConnection(it) },
                )

                AppRoute.CATALOG -> CatalogScreen(
                    state = state,
                    vm = vm,
                    onShowMessage = showMessage,
                )

                AppRoute.UPLOAD -> UploadScreen(
                    state = state,
                    vm = vm,
                )

                AppRoute.ADMIN -> AdminScreen(
                    state = state,
                    vm = vm,
                    onShowMessage = showMessage,
                )
            }
        }
    }
}
