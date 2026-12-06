package com.RIKAPLAY.zhirpem_app

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray

/**
 * Безопасное чтение SharedPreferences.
 *
 * Обычный prefs.getX() бросает ClassCastException, если под ключом лежит значение другого типа
 * (старая версия писала String, новая читает Float), а Enum.valueOf() падает на имени, которого
 * в новой сборке уже нет. Если это случается при старте, приложение падает при КАЖДОМ запуске.
 * Здесь любое чтение возвращает значение по умолчанию, а испорченный ключ удаляется.
 */
object SafePrefs {

    private inline fun <T> read(prefs: SharedPreferences, key: String, def: T, block: () -> T): T =
        try {
            block()
        } catch (e: ClassCastException) {
            runCatching { prefs.edit().remove(key).apply() }
            def
        } catch (e: RuntimeException) {
            def
        }

    fun getString(prefs: SharedPreferences, key: String, def: String): String =
        read(prefs, key, def) { prefs.getString(key, def) ?: def }

    fun getStringOrNull(prefs: SharedPreferences, key: String): String? =
        read<String?>(prefs, key, null) { prefs.getString(key, null) }

    fun getBoolean(prefs: SharedPreferences, key: String, def: Boolean): Boolean =
        read(prefs, key, def) { prefs.getBoolean(key, def) }

    fun getInt(prefs: SharedPreferences, key: String, def: Int): Int =
        read(prefs, key, def) { prefs.getInt(key, def) }

    fun getLong(prefs: SharedPreferences, key: String, def: Long): Long =
        read(prefs, key, def) { prefs.getLong(key, def) }

    fun getFloat(prefs: SharedPreferences, key: String, def: Float): Float =
        read(prefs, key, def) { prefs.getFloat(key, def) }

    /** Enum по имени. Неизвестное имя (переименовали или удалили значение) даёт [def], ключ удаляется. */
    inline fun <reified E : Enum<E>> getEnum(prefs: SharedPreferences, key: String, def: E): E {
        val raw = getStringOrNull(prefs, key) ?: return def
        val value = enumValues<E>().firstOrNull { it.name == raw }
        if (value == null) runCatching { prefs.edit().remove(key).apply() }
        return value ?: def
    }

    /** JSON-массив из prefs. Битая строка даёт null, ключ удаляется. */
    fun getJsonArray(prefs: SharedPreferences, key: String): JSONArray? =
        try {
            prefs.getString(key, null)?.let { JSONArray(it) }
        } catch (e: Exception) {
            runCatching { prefs.edit().remove(key).apply() }
            null
        }
}

/**
 * Приводит сохранённую сессию в согласованное состояние ДО запуска интерфейса.
 * Вызывается из Application.onCreate. Аккаунт не трогает, кроме заведомо битых случаев.
 */
object SessionGuard {
    private val validThemes = AppThemeMode.entries.map { it.name }.toSet()

    fun sanitize(context: Context) {
        try {
            val p = context.getSharedPreferences("user_session", Context.MODE_PRIVATE)
            val edit = p.edit()
            var changed = false

            val loggedIn = SafePrefs.getBoolean(p, "is_logged_in", false)
            val username = SafePrefs.getString(p, "username", "")

            // «Вошёл», но имени нет: интерфейс открывал бы главную от имени "anonymous".
            // Безопаснее показать экран входа (сервер-аккаунт при этом не затрагивается).
            if (loggedIn && (username.isBlank() || username == "anonymous")) {
                edit.putBoolean("is_logged_in", false)
                changed = true
            }

            // Блокировка биометрией имеет смысл только при активном входе
            if (!loggedIn && SafePrefs.getBoolean(p, "use_biometric", false)) {
                edit.putBoolean("use_biometric", false)
                changed = true
            }

            // Неизвестная тема (из другой версии приложения)
            val theme = SafePrefs.getStringOrNull(p, "app_theme")
            if (theme != null && theme !in validThemes) {
                edit.remove("app_theme")
                changed = true
            }

            if (changed) edit.commit()
        } catch (_: Throwable) {
            // защита не должна сама ронять приложение
        }
    }
}
