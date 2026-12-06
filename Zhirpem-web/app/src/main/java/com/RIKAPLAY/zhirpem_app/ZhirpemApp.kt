package com.RIKAPLAY.zhirpem_app

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import com.cloudinary.android.MediaManager
import com.onesignal.OneSignal
import com.RIKAPLAY.zhirpem_app.BuildConfig

class ZhirpemApp : Application(), coil.ImageLoaderFactory {
    /** Единый загрузчик картинок: кеш в памяти (25% доступной) и на диске (256 МБ), плавное появление. */
    override fun newImageLoader(): coil.ImageLoader = coil.ImageLoader.Builder(this)
        .memoryCache {
            coil.memory.MemoryCache.Builder(this)
                .maxSizePercent(0.25)
                .build()
        }
        .diskCache {
            coil.disk.DiskCache.Builder()
                .directory(cacheDir.resolve("image_cache"))
                .maxSizeBytes(256L * 1024 * 1024)
                .build()
        }
        .respectCacheHeaders(false) // Cloudinary отдаёт неудобные заголовки кеша, а картинки там не меняются
        .crossfade(150)
        .build()

    override fun onCreate() {
        super.onCreate()

        // 0. Защита запуска: счётчик аварийных стартов, запись фатальных ошибок, чистка сессии
        CrashLoopGuard.init(this)
        SessionGuard.sanitize(this)
        if (CrashLoopGuard.safeMode) CrashLoopGuard.softCleanup(this)

        // Каналы нужны всегда: без них push не покажутся, в том числе в режиме восстановления
        guarded("channels") {
            createNotificationChannel()
            CallNotifications.ensureChannels(this)
        }

        // Экран восстановления: остальные SDK и Firestore-слушатели не поднимаем,
        // чтобы они не мешали очистке и не оказались причиной очередного падения.
        if (CrashLoopGuard.shouldShowRecovery()) return

        guarded("component") {
            packageManager.setComponentEnabledSetting(
                android.content.ComponentName(packageName, "$packageName.MainActivity"),
                android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                android.content.pm.PackageManager.DONT_KILL_APP
            )
        }

        // 1. OneSignal
        guarded("OneSignal") { OneSignal.initWithContext(this, BuildConfig.ONESIGNAL_APP_ID) }

        // 2. Динамические правила цензуры
        guarded("CommunityRules") {
            CommunityRulesManager.initDynamicRules(com.google.firebase.firestore.FirebaseFirestore.getInstance())
        }

        // 3. Cloudinary (повторная инициализация бросает исключение: это нормально)
        guarded("Cloudinary") {
            val config = HashMap<String, String>()
            config["cloud_name"] = BuildConfig.CLOUDINARY_CLOUD_NAME
            config["api_key"] = BuildConfig.CLOUDINARY_API_KEY
            config["api_secret"] = BuildConfig.CLOUDINARY_API_SECRET
            MediaManager.init(this, config)
        }

        // 4. Нужно знать, открыто ли приложение: от этого зависит, показывать ли фоновые уведомления
        guarded("AppVisibility") { AppVisibility.register(this) }
    }

    /**
     * Сбой инициализации стороннего SDK не должен убивать процесс. Ловим Throwable,
     * а не Exception: NoClassDefFoundError, UnsatisfiedLinkError и OutOfMemoryError
     * это Error, и `catch (_: Exception)` их пропускает.
     */
    private inline fun guarded(name: String, block: () -> Unit) {
        try {
            block()
        } catch (t: Throwable) {
            android.util.Log.e("ZhirpemApp", "init failed: $name", t)
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val name = "Уведомления Жирпем"
            val descriptionText = "Получайте уведомления о лайках, комментариях и сообщениях"
            val importance = NotificationManager.IMPORTANCE_HIGH
            val channel = NotificationChannel("zhirpem_notifications", name, importance).apply {
                description = descriptionText
            }
            
            val notificationManager: NotificationManager =
                getSystemService(NotificationManager::class.java)
            notificationManager.createNotificationChannel(channel)
        }
    }
}
