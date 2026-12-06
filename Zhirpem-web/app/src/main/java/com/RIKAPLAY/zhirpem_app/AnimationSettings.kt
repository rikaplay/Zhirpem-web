package com.RIKAPLAY.zhirpem_app

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import androidx.compose.runtime.compositionLocalOf

enum class AppThemeMode { LIGHT, DARK, AMOLED, SYSTEM, MATERIAL_YOU_LIGHT, MATERIAL_YOU_DARK }

// Глобальный указатель: включены ли полные анимации. По умолчанию — true (анимации работают)
val LocalAnimationsEnabled = compositionLocalOf { true }

// Глобальный коэффициент размера шрифта для доступности
val LocalFontSize = compositionLocalOf { 1.0f }

val LocalGlassEnabled = compositionLocalOf { true }
val LocalGlassAlpha = compositionLocalOf { 0.4f }
val LocalBackgroundBlurEnabled = compositionLocalOf { true }
val LocalFallingLeavesEnabled = compositionLocalOf { true }

class SettingsManager(context: Context) {
    private val prefs = context.getSharedPreferences("app_settings", Context.MODE_PRIVATE)

    // Все чтения идут через SafePrefs: значение не того типа даёт дефолт, а не крах при старте.
    // В безопасном режиме (после 2 аварийных запусков подряд) тяжёлые эффекты принудительно
    // выключены ТОЛЬКО на этот запуск: сохранённые настройки пользователя не перезаписываются.

    // Проверяем, включен ли режим облегчения анимаций. По умолчанию FALSE (анимации НЕ облегчены, то есть работают на полную)
    var isLowPerformanceMode: Boolean
        get() = CrashLoopGuard.safeMode || SafePrefs.getBoolean(prefs, "low_perf_mode", false)
        set(value) = prefs.edit().putBoolean("low_perf_mode", value).apply()

    var isFallingLeavesEnabled: Boolean
        get() = !CrashLoopGuard.safeMode && SafePrefs.getBoolean(prefs, "falling_leaves_enabled", true)
        set(value) = prefs.edit().putBoolean("falling_leaves_enabled", value).apply()

    var fontSizeMultiplier: Float
        get() = SafePrefs.getFloat(prefs, "font_size_multiplier", 1.0f).coerceIn(0.5f, 2.5f)
        set(value) = prefs.edit().putFloat("font_size_multiplier", value).apply()

    var isGlassEnabled: Boolean
        get() = !CrashLoopGuard.safeMode && SafePrefs.getBoolean(prefs, "glass_enabled", true)
        set(value) = prefs.edit().putBoolean("glass_enabled", value).apply()

    var glassAlpha: Float
        get() = SafePrefs.getFloat(prefs, "glass_alpha", 0.4f).coerceIn(0f, 1f)
        set(value) = prefs.edit().putFloat("glass_alpha", value).apply()

    var isSplashScreenEnabled: Boolean
        get() = !CrashLoopGuard.safeMode && SafePrefs.getBoolean(prefs, "splash_screen_enabled", true)
        set(value) = prefs.edit().putBoolean("splash_screen_enabled", value).apply()

    var isSplashSoundEnabled: Boolean
        get() = !CrashLoopGuard.safeMode && SafePrefs.getBoolean(prefs, "splash_sound_enabled", true)
        set(value) = prefs.edit().putBoolean("splash_sound_enabled", value).apply()
}

fun changeAppIcon(context: Context, newAliasName: String) {
    val packageManager = context.packageManager
    val packageName = context.packageName

    try {
        packageManager.setComponentEnabledSetting(
            ComponentName(packageName, "$packageName.MainActivity"),
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
            PackageManager.DONT_KILL_APP
        )
    } catch (_: Exception) {}
    
    val targetAlias = if (newAliasName == "MainActivity") "MainActivityAliasDefault" else newAliasName
    val components = listOf("MainActivityAliasDefault", "MainActivityAlias1", "MainActivityAlias2", "MainActivityAlias3")
    
    components.forEach { component ->
        val state = if (component == targetAlias)
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED 
        else 
            PackageManager.COMPONENT_ENABLED_STATE_DISABLED
            
        packageManager.setComponentEnabledSetting(
            ComponentName(packageName, "$packageName.$component"),
            state,
            PackageManager.DONT_KILL_APP
        )
    }
}
