package com.RIKAPLAY.zhirpem_app

import com.google.android.gms.tasks.Task
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume

/**
 * Task из Firebase без таймаута может висеть бесконечно (оффлайн, «полумёртвая» сеть).
 * Эти обёртки гарантируют, что корутина продолжится не позже чем через [timeoutMs].
 */

/** Результат задачи или null: при ошибке, отмене и таймауте. */
suspend fun <T> Task<T>.awaitWithTimeout(timeoutMs: Long): T? =
    withTimeoutOrNull(timeoutMs) {
        suspendCancellableCoroutine<T?> { cont ->
            addOnCompleteListener { t ->
                if (cont.isActive) cont.resume(if (t.isSuccessful) t.result else null)
            }
        }
    }

/** true, если задача успешно завершилась вовремя (подходит для Task<Void>). */
suspend fun Task<*>.awaitSuccess(timeoutMs: Long): Boolean =
    withTimeoutOrNull(timeoutMs) {
        suspendCancellableCoroutine<Boolean> { cont ->
            addOnCompleteListener { t -> if (cont.isActive) cont.resume(t.isSuccessful) }
        }
    } ?: false
