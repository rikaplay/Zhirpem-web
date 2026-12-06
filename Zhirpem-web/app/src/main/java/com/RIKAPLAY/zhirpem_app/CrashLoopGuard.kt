package com.RIKAPLAY.zhirpem_app

import android.app.Application
import android.content.Context
import android.content.SharedPreferences
import android.os.Process
import kotlin.system.exitProcess

/**
 * Защита от «вечного краша» при запуске.
 *
 * Идея: каждый запуск интерфейса помечается как «ещё не здоровый» (pending). Если за ~6 секунд
 * работы главного экрана ничего не упало, запуск считается здоровым и счётчик сбрасывается.
 * Если процесс умер раньше (исключение, нативный сбой, ANR и принудительное закрытие),
 * при следующем старте счётчик подряд неудачных запусков увеличивается.
 *
 *   1 сбой подряд: обычный запуск
 *   2 сбоя подряд: БЕЗОПАСНЫЙ РЕЖИМ (шейдеры, анимации, заставка и звук выключены только
 *                  на этот запуск, настройки пользователя не меняются) + очистка кэша
 *   3 сбоя подряд: вместо MainActivity открывается [RecoveryActivity]
 *
 * Счётчик сбрасывается при смене versionCode: новая сборка могла исправить причину.
 *
 * Все данные хранятся в отдельном файле "startup_guard" и пишутся через commit(): apply()
 * не успевает записаться, если процесс умирает прямо сейчас.
 */
object CrashLoopGuard {
    private const val PREFS = "startup_guard"
    private const val KEY_FAILURES = "failures"
    private const val KEY_PENDING = "pending"
    private const val KEY_VERSION = "last_version"
    private const val KEY_LAST_CRASH = "last_crash"

    const val SAFE_MODE_AT = 2
    const val RECOVERY_AT = 3

    /** Сколько запусков подряд не дожили до «здорового» состояния (на момент старта процесса). */
    @Volatile var consecutiveFailures: Int = 0
        private set

    /** Безопасный режим действует до перезапуска процесса. Читают SettingsManager и шейдеры. */
    @Volatile var safeMode: Boolean = false
        private set

    /** Краткое описание последнего необработанного исключения (для экрана восстановления). */
    @Volatile var lastCrash: String = ""
        private set

    private var appContext: Context? = null

    private fun prefs(context: Context): SharedPreferences =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** Первым делом в Application.onCreate. Не бросает исключений. */
    fun init(app: Application) {
        appContext = app.applicationContext
        try {
            val p = prefs(app)
            val version = currentVersionCode(app)
            val knownVersion = SafePrefs.getInt(p, KEY_VERSION, -1)
            val wasPending = SafePrefs.getBoolean(p, KEY_PENDING, false)
            var failures = SafePrefs.getInt(p, KEY_FAILURES, 0)

            if (version != knownVersion) {
                failures = 0 // новая сборка: даём чистый шанс
            } else if (wasPending) {
                failures++ // прошлый запуск интерфейса не дожил до «здорового» состояния
            }

            consecutiveFailures = failures
            safeMode = failures >= SAFE_MODE_AT
            lastCrash = SafePrefs.getString(p, KEY_LAST_CRASH, "")

            // pending сбрасываем здесь: сбой уже учтён, а фоновый запуск процесса
            // (push, receiver) не должен считаться неудачным запуском интерфейса.
            p.edit()
                .putInt(KEY_VERSION, version)
                .putInt(KEY_FAILURES, failures)
                .putBoolean(KEY_PENDING, false)
                .commit()
        } catch (_: Throwable) {
            // защита не должна сама ронять приложение
        }
        installCrashRecorder()
    }

    fun shouldShowRecovery(): Boolean = consecutiveFailures >= RECOVERY_AT

    /** Вызывается в MainActivity.onCreate, когда решено показывать обычный интерфейс. */
    fun beginStartup() = update { putBoolean(KEY_PENDING, true) }

    /** Главный экран проработал без сбоев: сбрасываем счётчик. */
    fun markHealthy() {
        consecutiveFailures = 0
        update { putInt(KEY_FAILURES, 0).putBoolean(KEY_PENDING, false) }
    }

    /**
     * Пользователь ушёл из приложения (onStop). Суждения о здоровье нет, но фоновое
     * убийство процесса системой не должно считаться сбоем запуска.
     */
    fun onUserLeft() = update { putBoolean(KEY_PENDING, false) }

    /** Экран восстановления открыт: сам по себе не считается запуском. */
    fun onRecoveryShown() = update { putBoolean(KEY_PENDING, false) }

    /**
     * После любого действия на экране восстановления следующий запуск идёт в безопасном режиме,
     * а при новом сбое экран восстановления вернётся сразу, без ещё двух падений.
     */
    fun afterRecoveryAction() {
        update { putInt(KEY_FAILURES, RECOVERY_AT - 1).putBoolean(KEY_PENDING, false) }
    }

    private inline fun update(block: SharedPreferences.Editor.() -> SharedPreferences.Editor) {
        try {
            val ctx = appContext ?: return
            prefs(ctx).edit().block().commit()
        } catch (_: Throwable) {
        }
    }

    private fun installCrashRecorder() {
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
            try {
                update { putString(KEY_LAST_CRASH, summarize(throwable)) }
            } catch (_: Throwable) {
            }
            if (previous != null) {
                previous.uncaughtException(thread, throwable)
            } else {
                Process.killProcess(Process.myPid())
                exitProcess(10)
            }
        }
    }

    private fun summarize(t: Throwable): String {
        val root = generateSequence(t) { it.cause }.last()
        val frame = root.stackTrace.firstOrNull { it.className.startsWith("com.RIKAPLAY") }
            ?: root.stackTrace.firstOrNull()
        val where = frame?.let { " @ ${it.className.substringAfterLast('.')}.${it.methodName}:${it.lineNumber}" } ?: ""
        return "${root.javaClass.simpleName}: ${root.message.orEmpty().take(160)}$where"
    }

    @Suppress("DEPRECATION")
    private fun currentVersionCode(context: Context): Int = try {
        val info = context.packageManager.getPackageInfo(context.packageName, 0)
        if (android.os.Build.VERSION.SDK_INT >= 28) info.longVersionCode.toInt() else info.versionCode
    } catch (_: Throwable) {
        -1
    }

    /**
     * Мягкая автоматическая очистка при втором сбое подряд: только кэш, который
     * приложение пересоздаст само. Сессия, настройки и данные в Firestore не затрагиваются.
     */
    fun softCleanup(context: Context) {
        try {
            deleteChildren(context.cacheDir)
            context.externalCacheDir?.let { deleteChildren(it) }
            listOf("search_prefs", "avatar_sync").forEach {
                context.getSharedPreferences(it, Context.MODE_PRIVATE).edit().clear().commit()
            }
        } catch (_: Throwable) {
        }
    }

    internal fun deleteChildren(dir: java.io.File) {
        dir.listFiles()?.forEach { f ->
            runCatching { if (f.isDirectory) f.deleteRecursively() else f.delete() }
        }
    }
}
