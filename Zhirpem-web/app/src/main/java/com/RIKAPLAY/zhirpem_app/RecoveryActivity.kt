package com.RIKAPLAY.zhirpem_app

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Аварийный экран. Открывается вместо MainActivity после 3 неудачных запусков подряд.
 *
 * Намеренно максимально простой: свой минимальный Material-стиль, без AppNavigation,
 * без тем, шейдеров, настроек приложения, Firebase-слушателей и OneSignal. Всё, что могло
 * вызвать падение при старте, здесь не используется.
 */
class RecoveryActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        CrashLoopGuard.onRecoveryShown()
        val crashInfo = CrashLoopGuard.lastCrash
        setContent {
            MaterialTheme(colorScheme = if (isSystemInDarkTheme()) darkColorScheme() else lightColorScheme()) {
                Surface(modifier = Modifier.fillMaxSize()) {
                    RecoveryScreen(crashInfo)
                }
            }
        }
    }
}

@Composable
private fun RecoveryScreen(crashInfo: String) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf<String?>(null) }
    var confirmWipe by remember { mutableStateOf(false) }

    fun run(action: suspend () -> String) {
        if (busy) return
        busy = true
        status = null
        scope.launch {
            status = try {
                withContext(Dispatchers.IO) { action() }
            } catch (t: Throwable) {
                "Не получилось: ${t.javaClass.simpleName}"
            }
            busy = false
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .systemBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Логотип на чёрной подложке: картинка нарисована под тёмный фон, в светлой теме иначе потеряется
        Image(
            painter = painterResource(id = R.drawable.recovery_logo),
            contentDescription = "Жирпем",
            contentScale = ContentScale.FillWidth,
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(20.dp))
                .background(Color.Black)
        )

        Text("Жирпем не смог запуститься", fontSize = 22.sp, fontWeight = FontWeight.Bold)
        Text(
            "Приложение несколько раз подряд закрылось при запуске. Ваш аккаунт и данные на сервере " +
                "в безопасности. Попробуйте варианты ниже по порядку.",
            style = MaterialTheme.typography.bodyMedium
        )

        Button(
            onClick = { RecoveryActions.restartApp(context) },
            enabled = !busy,
            modifier = Modifier.fillMaxWidth()
        ) { Text("Запустить в безопасном режиме") }

        OutlinedButton(
            onClick = { run { RecoveryActions.clearCache(context) } },
            enabled = !busy,
            modifier = Modifier.fillMaxWidth()
        ) { Text("Очистить кэш") }
        Text(
            "Удаляет картинки и временные файлы и локальную копию данных. Вход сохраняется. " +
                "Неотправленные черновики и сообщения, которые ещё не ушли на сервер, пропадут.",
            style = MaterialTheme.typography.bodySmall
        )

        OutlinedButton(
            onClick = { run { RecoveryActions.resetSettings(context) } },
            enabled = !busy,
            modifier = Modifier.fillMaxWidth()
        ) { Text("Сбросить настройки интерфейса") }
        Text(
            "Тема, шрифт, стекло, анимации и заставка вернутся к значениям по умолчанию. Вход сохраняется.",
            style = MaterialTheme.typography.bodySmall
        )

        OutlinedButton(
            onClick = { run { RecoveryActions.logout(context) } },
            enabled = !busy,
            modifier = Modifier.fillMaxWidth()
        ) { Text("Выйти из аккаунта") }
        Text(
            "Сбрасывает сохранённый вход на этом устройстве. Потребуется логин и пароль.",
            style = MaterialTheme.typography.bodySmall
        )

        TextButton(onClick = { confirmWipe = true }, enabled = !busy) {
            Text("Полный сброс (как переустановка)", color = MaterialTheme.colorScheme.error)
        }

        if (busy) CircularProgressIndicator()
        status?.let {
            Text(it, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
            Text("Теперь нажмите «Запустить в безопасном режиме».", style = MaterialTheme.typography.bodySmall)
        }

        if (crashInfo.isNotBlank()) {
            Spacer(Modifier.height(8.dp))
            Text("Код ошибки (для разработчика):", style = MaterialTheme.typography.labelSmall)
            Text(crashInfo, style = MaterialTheme.typography.labelSmall)
        }
    }

    if (confirmWipe) {
        AlertDialog(
            onDismissRequest = { confirmWipe = false },
            title = { Text("Полный сброс") },
            text = {
                Text(
                    "Будут удалены все данные приложения на этом устройстве: вход, настройки, кэш, " +
                        "локальные черновики. Аккаунт на сервере останется, войти можно будет заново."
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    confirmWipe = false
                    run { RecoveryActions.wipeAll(context) }
                }) { Text("Сбросить", color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = { TextButton(onClick = { confirmWipe = false }) { Text("Отмена") } }
        )
    }
}

/** Действия восстановления. Каждое работает «по максимуму»: сбой одного шага не отменяет остальные. */
object RecoveryActions {

    suspend fun clearCache(context: Context): String {
        val before = dirSize(context.cacheDir) + (context.externalCacheDir?.let { dirSize(it) } ?: 0L)
        CrashLoopGuard.softCleanup(context)
        val firestoreCleared = clearFirestoreCache()
        CrashLoopGuard.afterRecoveryAction()
        val mb = before / (1024 * 1024)
        return "Кэш очищен (около $mb МБ)." +
            if (firestoreCleared) "" else " Локальную копию данных сбросить не удалось, это не критично."
    }

    fun resetSettings(context: Context): String {
        listOf("app_settings", "app_theme_settings").forEach {
            context.getSharedPreferences(it, Context.MODE_PRIVATE).edit().clear().commit()
        }
        context.getSharedPreferences("user_session", Context.MODE_PRIVATE).edit()
            .remove("app_theme").remove("use_biometric").commit()
        CrashLoopGuard.afterRecoveryAction()
        return "Настройки сброшены."
    }

    suspend fun logout(context: Context): String {
        val session = context.getSharedPreferences("user_session", Context.MODE_PRIVATE)
        val username = SafePrefs.getString(session, "username", "")
        // Снять токен push с аккаунта (как при обычном выходе). Ждём не дольше 3 с: без сети
        // токен останется, но выйти это не мешает.
        runCatching {
            if (username.isNotBlank() && username != "anonymous") {
                com.google.firebase.messaging.FirebaseMessaging.getInstance().token
                    .awaitWithTimeout(3_000)?.let { token ->
                        FirebaseFirestore.getInstance().collection("users").document(username)
                            .update("fcmTokens", com.google.firebase.firestore.FieldValue.arrayRemove(token))
                            .awaitSuccess(3_000)
                    }
            }
        }
        session.edit().clear().commit()
        CrashLoopGuard.afterRecoveryAction()
        return "Вы вышли из аккаунта на этом устройстве."
    }

    fun wipeAll(context: Context): String {
        CrashLoopGuard.afterRecoveryAction()
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        return if (am.clearApplicationUserData()) "Данные удалены." else "Система не разрешила сброс. Удалите данные в настройках Android."
    }

    /** Перезапуск приложения в новом процессе: так сбрасывается всё состояние в памяти. */
    fun restartApp(context: Context) {
        CrashLoopGuard.afterRecoveryAction()
        val intent = Intent(context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
        context.startActivity(intent)
        Handler(Looper.getMainLooper()).postDelayed({ Runtime.getRuntime().exit(0) }, 300)
    }

    /** Локальный кэш Firestore. Нужно остановить клиент, иначе clearPersistence() откажет. */
    private suspend fun clearFirestoreCache(): Boolean = try {
        val db = FirebaseFirestore.getInstance()
        db.terminate().awaitSuccess(5_000) && db.clearPersistence().awaitSuccess(5_000)
    } catch (_: Throwable) {
        false
    }

    private fun dirSize(f: java.io.File): Long =
        if (f.isDirectory) f.listFiles()?.sumOf { dirSize(it) } ?: 0L else f.length()
}
