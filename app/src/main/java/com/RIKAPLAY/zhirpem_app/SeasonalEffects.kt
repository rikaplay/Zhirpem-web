package com.RIKAPLAY.zhirpem_app

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.IntSize
import java.util.Calendar
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

/** Сезон определяется по месяцу (северное полушарие): зима 12–2, весна 3–5, лето 6–8, осень 9–11. */
enum class Season(val effectName: String) {
    WINTER("снег"), SPRING("лепестки сакуры"), SUMMER("дольки фруктов"), AUTUMN("листопад");

    companion object {
        fun of(month: Int): Season = when (month) { // Calendar.MONTH: 0..11
            11, 0, 1 -> WINTER
            2, 3, 4 -> SPRING
            5, 6, 7 -> SUMMER
            else -> AUTUMN
        }

        fun current(): Season = of(Calendar.getInstance().get(Calendar.MONTH))
    }
}

private class Particle {
    var x = 0f          // доля ширины 0..1
    var y = 0f
    var speed = 0f
    var rotation = 0f
    var rotationSpeed = 0f
    var swayPhase = 0f
    var swaySpeed = 0f
    var swayAmp = 0f
    var scale = 1f
    var alpha = 1f
    var type = 0
    var colorIdx = 0
}

private val AutumnColors = arrayOf(
    Color(0xFFD32F2F), Color(0xFFE65100), Color(0xFFFF8F00), Color(0xFFF57F17),
    Color(0xFFA04000), Color(0xFF827717), Color(0xFFC0392B)
)
private val PetalColors = arrayOf(Color(0xFFF8BBD0), Color(0xFFF48FB1), Color(0xFFFCE4EC), Color(0xFFF06292))
private val LeafVein = Color.Black.copy(alpha = 0.25f)

// Дольки: кожура, мякоть, прожилки
private val FruitRind = arrayOf(Color(0xFFFB8C00), Color(0xFFFDD835), Color(0xFF7CB342), Color(0xFF2E7D32))
private val FruitFlesh = arrayOf(Color(0xFFFFB74D), Color(0xFFFFF59D), Color(0xFFC5E1A5), Color(0xFFEF5350))
private val FruitLines = arrayOf(Color(0xFFFFE0B2), Color(0xFFFFFDE7), Color(0xFFF1F8E9), Color(0xFFFFCDD2))

private fun particleCount(season: Season) = when (season) {
    Season.WINTER -> 42
    Season.SPRING -> 22
    Season.SUMMER -> 16
    Season.AUTUMN -> 18
}

private fun Particle.respawn(season: Season, y0: Float) {
    val r = Random
    x = r.nextFloat()
    y = y0
    swayPhase = r.nextFloat() * 6.28f
    colorIdx = r.nextInt(4)
    when (season) {
        Season.AUTUMN -> {
            speed = 90f + r.nextFloat() * 110f; rotationSpeed = -50f + r.nextFloat() * 100f
            swaySpeed = 1.2f + r.nextFloat() * 2f; swayAmp = 25f + r.nextFloat() * 40f
            scale = 0.75f + r.nextFloat() * 0.65f; alpha = 0.45f + r.nextFloat() * 0.45f
            type = r.nextInt(3); colorIdx = r.nextInt(AutumnColors.size)
        }
        Season.WINTER -> {
            speed = 45f + r.nextFloat() * 85f; rotationSpeed = -35f + r.nextFloat() * 70f
            swaySpeed = 0.6f + r.nextFloat() * 1.1f; swayAmp = 10f + r.nextFloat() * 25f
            scale = 0.6f + r.nextFloat() * 0.9f; alpha = 0.5f + r.nextFloat() * 0.45f
            type = if (r.nextInt(5) == 0) 1 else 0 // 1 — снежинка-звёздочка
        }
        Season.SPRING -> {
            speed = 50f + r.nextFloat() * 70f; rotationSpeed = -90f + r.nextFloat() * 180f
            swaySpeed = 0.8f + r.nextFloat() * 1.4f; swayAmp = 30f + r.nextFloat() * 40f
            scale = 0.7f + r.nextFloat() * 0.7f; alpha = 0.6f + r.nextFloat() * 0.35f
            type = 0
        }
        Season.SUMMER -> {
            speed = 70f + r.nextFloat() * 80f; rotationSpeed = -120f + r.nextFloat() * 240f
            swaySpeed = 0.9f + r.nextFloat() * 1.5f; swayAmp = 15f + r.nextFloat() * 25f
            scale = 0.7f + r.nextFloat() * 0.5f; alpha = 0.7f + r.nextFloat() * 0.25f
            type = colorIdx
        }
    }
    rotation = r.nextFloat() * 360f
}

/**
 * Сезонные эффекты на фоне: зима — снег, весна — лепестки сакуры, лето — дольки фруктов,
 * осень — листопад. Сезон выбирается автоматически по текущему месяцу.
 */
@Composable
fun SeasonalEffectsBackground(modifier: Modifier = Modifier) {
    val isEnabled = LocalSeasonalEffectsEnabled.current
    // В режиме «облегчённых анимаций» эффекты не рисуем: это постоянная покадровая перерисовка
    val animationsOn = LocalAnimationsEnabled.current
    if (!isEnabled || !animationsOn) return

    val season = remember { Season.current() }
    val lightBg = MaterialTheme.colorScheme.background.luminance() > 0.5f

    val maplePath = remember { createMapleLeafPath() }
    val mapleVeins = remember { createMapleVeinsPath() }
    val oakPath = remember { createOakLeafPath() }
    val oakVeins = remember { createOakVeinsPath() }
    val birchPath = remember { createBirchLeafPath() }
    val birchVeins = remember { createBirchVeinsPath() }
    val petalPath = remember { createPetalPath() }
    val petalVein = remember { createPetalVeinPath() }

    val count = particleCount(season)
    val particles = remember(season) {
        List(count) { Particle().apply { respawn(season, -60f - Random.nextFloat() * 120f) } }
    }

    var canvasSize by remember { mutableStateOf(IntSize.Zero) }
    var frameTrigger by remember { mutableLongStateOf(0L) }

    // Начальная раскладка по высоте экрана
    LaunchedEffect(canvasSize, particles) {
        val h = canvasSize.height.toFloat()
        if (h > 0f) particles.forEachIndexed { i, p -> p.y = (i.toFloat() / count) * h - 50f }
    }

    LaunchedEffect(particles) {
        var lastNanos = 0L
        while (true) {
            withFrameNanos { nanos ->
                if (lastNanos != 0L) {
                    val dt = ((nanos - lastNanos) / 1_000_000_000f).coerceIn(0f, 0.08f)
                    val h = if (canvasSize.height > 0) canvasSize.height.toFloat() else 2000f
                    for (p in particles) {
                        p.y += p.speed * dt
                        p.rotation += p.rotationSpeed * dt
                        p.swayPhase += p.swaySpeed * dt
                        if (p.y > h + 60f) p.respawn(season, -60f - Random.nextFloat() * 60f)
                    }
                }
                lastNanos = nanos
                frameTrigger = nanos
            }
        }
    }

    Canvas(modifier = modifier.fillMaxSize().onSizeChanged { canvasSize = it }) {
        @Suppress("UNUSED_EXPRESSION")
        frameTrigger
        val w = size.width
        if (w <= 0f) return@Canvas
        val dp = density

        for (p in particles) {
            val posX = p.x * w + sin(p.swayPhase) * p.swayAmp
            val tumble = (0.35f + 0.65f * abs(cos(p.swayPhase))).coerceIn(0.2f, 1f)

            when (season) {
                Season.AUTUMN -> {
                    val path = when (p.type) { 0 -> maplePath; 1 -> oakPath; else -> birchPath }
                    val veins = when (p.type) { 0 -> mapleVeins; 1 -> oakVeins; else -> birchVeins }
                    withTransform({
                        translate(posX, p.y)
                        rotate(p.rotation, Offset.Zero)
                        scale(p.scale * tumble, p.scale, Offset.Zero)
                    }) {
                        drawPath(path, AutumnColors[p.colorIdx], alpha = p.alpha)
                        drawPath(veins, LeafVein, alpha = p.alpha * 0.8f, style = androidx.compose.ui.graphics.drawscope.Stroke(1f))
                    }
                }
                Season.WINTER -> drawSnow(p, posX, dp, lightBg)
                Season.SPRING -> {
                    val s = p.scale * dp * 0.9f
                    withTransform({
                        translate(posX, p.y)
                        rotate(p.rotation, Offset.Zero)
                        scale(s * tumble, s, Offset.Zero)
                    }) {
                        drawPath(petalPath, PetalColors[p.colorIdx], alpha = p.alpha)
                        drawPath(
                            petalVein, Color(0xFFE91E63), alpha = p.alpha * 0.35f,
                            style = androidx.compose.ui.graphics.drawscope.Stroke(0.8f, cap = StrokeCap.Round)
                        )
                    }
                }
                Season.SUMMER -> {
                    val s = p.scale * dp
                    withTransform({
                        translate(posX, p.y)
                        rotate(p.rotation, Offset.Zero)
                        scale(s * (0.55f + 0.45f * tumble), s, Offset.Zero)
                    }) { drawFruitSlice(p.type, p.alpha) }
                }
            }
        }
    }
}

private fun DrawScope.drawSnow(p: Particle, x: Float, dp: Float, lightBg: Boolean) {
    // На светлой теме белый снег не виден: делаем его голубоватым и плотнее
    val color = if (lightBg) Color(0xFF7FB4E6) else Color.White
    val a = if (lightBg) (p.alpha + 0.15f).coerceAtMost(1f) else p.alpha
    val r = 2.6f * dp * p.scale
    if (p.type == 0) {
        drawCircle(color, radius = r * 1.8f, center = Offset(x, p.y), alpha = a * 0.18f) // мягкое свечение
        drawCircle(color, radius = r, center = Offset(x, p.y), alpha = a)
    } else {
        val arm = r * 2.6f
        withTransform({ translate(x, p.y); rotate(p.rotation, Offset.Zero) }) {
            for (i in 0 until 3) {
                val ang = Math.toRadians(i * 60.0)
                val dx = (cos(ang) * arm).toFloat()
                val dy = (sin(ang) * arm).toFloat()
                drawLine(color, Offset(-dx, -dy), Offset(dx, dy), strokeWidth = 1.2f * dp, cap = StrokeCap.Round, alpha = a)
            }
        }
    }
}

/** Долька в локальных координатах: радиус 10, полукруг смотрит вниз. */
private fun DrawScope.drawFruitSlice(type: Int, alpha: Float) {
    val r = 10f
    drawArc(FruitRind[type], 0f, 180f, true, Offset(-r, -r), Size(2 * r, 2 * r), alpha = alpha)
    val inner = if (type == 3) r * 0.78f else r * 0.84f
    if (type == 3) { // арбуз: белая прослойка между коркой и мякотью
        val ring = r * 0.9f
        drawArc(Color(0xFFE8F5E9), 0f, 180f, true, Offset(-ring, -ring), Size(2 * ring, 2 * ring), alpha = alpha)
    }
    drawArc(FruitFlesh[type], 0f, 180f, true, Offset(-inner, -inner), Size(2 * inner, 2 * inner), alpha = alpha)
    if (type == 3) { // косточки
        val seed = Color(0xFF212121)
        drawCircle(seed, 0.9f, Offset(-3.5f, 3.5f), alpha = alpha)
        drawCircle(seed, 0.9f, Offset(0f, 5.5f), alpha = alpha)
        drawCircle(seed, 0.9f, Offset(3.5f, 3.5f), alpha = alpha)
    } else { // дольки цитрусовых
        for (deg in intArrayOf(36, 72, 108, 144)) {
            val rad = Math.toRadians(deg.toDouble())
            drawLine(
                FruitLines[type], Offset.Zero,
                Offset((cos(rad) * inner).toFloat(), (sin(rad) * inner).toFloat()),
                strokeWidth = 0.9f, alpha = alpha * 0.9f
            )
        }
    }
}

private fun createPetalPath(): Path = Path().apply {
    moveTo(0f, 10f)
    cubicTo(-9f, 4f, -8f, -8f, -2f, -10f)
    lineTo(0f, -7f)
    lineTo(2f, -10f)
    cubicTo(8f, -8f, 9f, 4f, 0f, 10f)
    close()
}

private fun createPetalVeinPath(): Path = Path().apply {
    moveTo(0f, 8f)
    lineTo(0f, -5f)
}

// --- LEAF PATH BUILDERS ---

private fun createMapleLeafPath(): Path = Path().apply {
    moveTo(0f, 16f)
    lineTo(0f, 8f)
    cubicTo(-4f, 10f, -8f, 10f, -10f, 6f)
    cubicTo(-8f, 5f, -6f, 5f, -6f, 4f)
    cubicTo(-12f, 4f, -18f, 0f, -18f, -4f)
    cubicTo(-14f, -3f, -10f, -2f, -8f, -4f)
    cubicTo(-12f, -10f, -10f, -16f, -7f, -18f)
    cubicTo(-5f, -14f, -4f, -10f, -2f, -8f)
    cubicTo(-3f, -16f, 0f, -24f, 0f, -24f)
    cubicTo(0f, -24f, 3f, -16f, 2f, -8f)
    cubicTo(4f, -10f, 5f, -14f, 7f, -18f)
    cubicTo(10f, -16f, 12f, -10f, 8f, -4f)
    cubicTo(10f, -2f, 14f, -3f, 18f, -4f)
    cubicTo(18f, 0f, 12f, 4f, 6f, 4f)
    cubicTo(6f, 5f, 8f, 5f, 10f, 6f)
    cubicTo(8f, 10f, 4f, 10f, 0f, 8f)
    close()
}

private fun createMapleVeinsPath(): Path = Path().apply {
    moveTo(0f, 12f)
    lineTo(0f, -20f)
    moveTo(0f, 6f)
    lineTo(-14f, -3f)
    moveTo(0f, 6f)
    lineTo(14f, -3f)
    moveTo(0f, -2f)
    lineTo(-6f, -15f)
    moveTo(0f, -2f)
    lineTo(6f, -15f)
    moveTo(0f, 8f)
    lineTo(-8f, 5f)
    moveTo(0f, 8f)
    lineTo(8f, 5f)
}

private fun createOakLeafPath(): Path = Path().apply {
    moveTo(0f, 20f)
    lineTo(0f, 12f)
    cubicTo(-6f, 12f, -10f, 9f, -8f, 6f)
    cubicTo(-5f, 5f, -4f, 5f, -5f, 3f)
    cubicTo(-12f, 2f, -14f, -3f, -10f, -6f)
    cubicTo(-6f, -5f, -4f, -4f, -5f, -8f)
    cubicTo(-10f, -10f, -11f, -16f, -7f, -18f)
    cubicTo(-4f, -16f, -3f, -14f, -1f, -12f)
    lineTo(0f, -22f)
    lineTo(1f, -12f)
    cubicTo(3f, -14f, 4f, -16f, 7f, -18f)
    cubicTo(11f, -16f, 10f, -10f, 5f, -8f)
    cubicTo(4f, -4f, 6f, -5f, 10f, -6f)
    cubicTo(14f, -3f, 12f, 2f, 5f, 3f)
    cubicTo(4f, 5f, 5f, 5f, 8f, 6f)
    cubicTo(10f, 9f, 6f, 12f, 0f, 12f)
    close()
}

private fun createOakVeinsPath(): Path = Path().apply {
    moveTo(0f, 16f)
    lineTo(0f, -18f)
    moveTo(0f, 8f); lineTo(-6f, 5f)
    moveTo(0f, 8f); lineTo(6f, 5f)
    moveTo(0f, 1f); lineTo(-8f, -4f)
    moveTo(0f, 1f); lineTo(8f, -4f)
    moveTo(0f, -7f); lineTo(-6f, -14f)
    moveTo(0f, -7f); lineTo(6f, -14f)
}

private fun createBirchLeafPath(): Path = Path().apply {
    moveTo(0f, 18f)
    lineTo(0f, 10f)
    cubicTo(-12f, 8f, -15f, -2f, -12f, -10f)
    cubicTo(-9f, -16f, -4f, -20f, 0f, -24f)
    cubicTo(4f, -20f, 9f, -16f, 12f, -10f)
    cubicTo(15f, -2f, 12f, 8f, 0f, 10f)
    close()
}

private fun createBirchVeinsPath(): Path = Path().apply {
    moveTo(0f, 14f)
    lineTo(0f, -20f)
    for (i in -12..8 step 5) {
        val y = i.toFloat()
        moveTo(0f, y)
        lineTo(-8f, y - 5f)
        moveTo(0f, y)
        lineTo(8f, y - 5f)
    }
}
