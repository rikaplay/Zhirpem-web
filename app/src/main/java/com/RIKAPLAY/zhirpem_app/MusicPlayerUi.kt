package com.RIKAPLAY.zhirpem_app

import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.sin
import kotlin.random.Random

private val RestShape = floatArrayOf(0.35f, 0.6f, 0.85f, 0.55f, 1f, 0.45f, 0.3f, 0.7f, 0.4f)

/**
 * Аудиограмма как на экране блокировки iPhone. Каждый столбик — сумма двух синусоид со своими
 * частотами, высота плавно догоняет цель (экспоненциальное сглаживание), поэтому при паузе
 * столбики мягко опускаются, а цикл кадров останавливается, когда всё улеглось.
 */
@Composable
fun AudiogramBars(
    isPlaying: Boolean,
    color: Color,
    modifier: Modifier = Modifier,
    barCount: Int = 7
) {
    val animate = LocalAnimationsEnabled.current
    val levels = remember(barCount) { FloatArray(barCount) { 0.25f + 0.3f * RestShape[it % RestShape.size] } }
    val f1 = remember(barCount) { FloatArray(barCount) { 2.2f + Random.nextFloat() * 2.6f } }
    val f2 = remember(barCount) { FloatArray(barCount) { 4.5f + Random.nextFloat() * 3.5f } }
    val p1 = remember(barCount) { FloatArray(barCount) { Random.nextFloat() * 6.28f } }
    val p2 = remember(barCount) { FloatArray(barCount) { Random.nextFloat() * 6.28f } }
    var tick by remember { mutableLongStateOf(0L) }

    LaunchedEffect(isPlaying, animate, barCount) {
        var last = 0L
        var t = 0f
        while (true) {
            var settled = false
            withFrameNanos { now ->
                val dt = if (last == 0L) 0f else ((now - last) / 1_000_000_000f).coerceIn(0f, 0.05f)
                last = now
                t += dt
                val k = 1f - exp(-dt * 10f)
                val live = isPlaying && animate
                var maxDiff = 0f
                for (i in 0 until barCount) {
                    val target = if (live) {
                        val w = 0.6f * sin(t * f1[i] + p1[i]) + 0.4f * sin(t * f2[i] + p2[i]) // -1..1
                        0.2f + 0.8f * (0.5f + 0.5f * w)
                    } else {
                        0.25f + 0.3f * RestShape[i % RestShape.size]
                    }
                    levels[i] += (target - levels[i]) * k
                    maxDiff = max(maxDiff, abs(target - levels[i]))
                }
                tick = now
                settled = !live && maxDiff < 0.004f
            }
            if (settled) break
        }
    }

    Canvas(modifier = modifier) {
        @Suppress("UNUSED_EXPRESSION")
        tick
        val barW = size.width / (barCount * 2 - 1)
        for (i in 0 until barCount) {
            val h = (levels[i] * size.height).coerceAtLeast(barW)
            drawRoundRect(
                color = color,
                topLeft = Offset(i * 2 * barW, (size.height - h) / 2f),
                size = Size(barW, h),
                cornerRadius = CornerRadius(barW / 2f)
            )
        }
    }
}
