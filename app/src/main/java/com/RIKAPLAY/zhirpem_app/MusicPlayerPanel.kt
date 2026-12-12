package com.RIKAPLAY.zhirpem_app

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.Crossfade
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.RepeatOne
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material.icons.rounded.SkipPrevious
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage

private fun formatTime(ms: Long): String {
    val s = (ms / 1000).coerceAtLeast(0)
    return "%d:%02d".format(s / 60, s % 60)
}

/**
 * Развёрнутый плеер на всю нижнюю панель в стиле Material You: тональные кнопки,
 * центральная кнопка Play/Pause меняет форму (круг ↔ скруглённый квадрат), слева — стрелка «свернуть».
 * Свернуть можно стрелкой, свайпом вниз или кнопкой «назад».
 */
@Composable
fun ExpandedMusicPanel(
    isGlassEnabled: Boolean,
    glassAlpha: Float,
    modifier: Modifier = Modifier
) {
    val sound = MusicPlayer.current ?: return
    val isDark = isSystemInDarkTheme()
    val scheme = MaterialTheme.colorScheme

    // Фон стекла — как у нижней панели
    val alpha = if (!isDark && isGlassEnabled) (glassAlpha + 0.15f).coerceAtMost(1f) else glassAlpha
    val background = when {
        !isGlassEnabled -> scheme.surface
        isDark -> scheme.surface.copy(alpha = (alpha + 0.2f).coerceAtMost(1f))
        else -> Color.White.copy(alpha = 0.8f)
    }
    val border = when {
        !isGlassEnabled -> Color.Transparent
        isDark -> Color.White.copy(alpha = 0.15f)
        else -> Color.Black.copy(alpha = 0.1f)
    }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(horizontal = 16.dp, vertical = 12.dp)
            .clip(RoundedCornerShape(32.dp))
            .background(background)
            .border(1.dp, border, RoundedCornerShape(32.dp))
            .pointerInput(Unit) {
                var total = 0f
                detectVerticalDragGestures(
                    onDragStart = { total = 0f },
                    onVerticalDrag = { _, dy -> total += dy },
                    onDragEnd = { if (total > 60f) MusicPlayer.expanded = false }
                )
            }
    ) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 14.dp)) {
            TrackInfoRow(sound)
            Spacer(Modifier.height(6.dp))
            SeekRow()
            Spacer(Modifier.height(6.dp))
            ControlsRow()
        }
    }
}

@Composable
private fun TrackInfoRow(sound: ShortSound) {
    val scheme = MaterialTheme.colorScheme
    Row(verticalAlignment = Alignment.CenterVertically) {
        // Смена трека: обложка и название плавно перетекают
        AnimatedContent(
            targetState = sound,
            contentKey = { it.id },
            transitionSpec = { fadeIn(tween(260)) togetherWith fadeOut(tween(160)) },
            modifier = Modifier.weight(1f),
            label = "trackInfo"
        ) { s ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .size(52.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(scheme.primaryContainer),
                    contentAlignment = Alignment.Center
                ) {
                    if (s.coverUrl.isNotBlank()) {
                        AsyncImage(
                            model = s.coverUrl,
                            contentDescription = "Обложка",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize()
                        )
                    } else {
                        Icon(
                            SolarIcons.get("music", bold = true),
                            contentDescription = null,
                            tint = scheme.onPrimaryContainer,
                            modifier = Modifier.size(26.dp)
                        )
                    }
                }
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(
                        text = if (s.isOriginal && s.title.isBlank()) "Оригинальный звук" else s.title.ifBlank { "Без названия" },
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = scheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (s.authorUsername.isNotBlank()) {
                        Text(
                            text = "@${s.authorUsername}",
                            style = MaterialTheme.typography.bodySmall,
                            color = scheme.onSurface.copy(alpha = 0.6f),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }
        Spacer(Modifier.width(12.dp))
        val barColor by animateColorAsState(
            if (MusicPlayer.isPlaying) scheme.primary else scheme.onSurface.copy(alpha = 0.4f),
            tween(300), label = "expandedBars"
        )
        AudiogramBars(
            isPlaying = MusicPlayer.isPlaying,
            color = barColor,
            modifier = Modifier.size(width = 34.dp, height = 30.dp),
            barCount = 7
        )
    }
}

@Composable
private fun SeekRow() {
    val scheme = MaterialTheme.colorScheme
    val duration = MusicPlayer.durationMs
    var dragValue by remember { mutableStateOf<Float?>(null) }
    val target = if (duration > 0) (MusicPlayer.positionMs.toFloat() / duration).coerceIn(0f, 1f) else 0f
    // Позиция обновляется раз в 200 мс — сглаживаем, чтобы ползунок ехал плавно
    val smooth by animateFloatAsState(target, tween(220, easing = LinearEasing), label = "seek")
    val shown = dragValue ?: smooth

    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(
            formatTime(((dragValue ?: target) * duration).toLong()),
            style = MaterialTheme.typography.labelSmall,
            color = scheme.onSurface.copy(alpha = 0.6f),
            modifier = Modifier.width(36.dp)
        )
        Slider(
            value = shown,
            onValueChange = { dragValue = it },
            onValueChangeFinished = {
                dragValue?.let { MusicPlayer.seekTo((it * duration).toLong()) }
                dragValue = null
            },
            enabled = duration > 0,
            colors = SliderDefaults.colors(
                thumbColor = scheme.primary,
                activeTrackColor = scheme.primary,
                inactiveTrackColor = scheme.primary.copy(alpha = 0.2f)
            ),
            modifier = Modifier.weight(1f).height(32.dp)
        )
        Text(
            formatTime(duration),
            style = MaterialTheme.typography.labelSmall,
            color = scheme.onSurface.copy(alpha = 0.6f),
            modifier = Modifier.width(36.dp),
            textAlign = androidx.compose.ui.text.style.TextAlign.End
        )
    }
}

@Composable
private fun ControlsRow() {
    val scheme = MaterialTheme.colorScheme
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        // Самая левая кнопка — свернуть плеер
        PlayerKey(
            onClick = { MusicPlayer.expanded = false },
            container = scheme.surfaceVariant.copy(alpha = 0.7f),
            shape = CircleShape,
            width = 44.dp, height = 44.dp
        ) { Icon(Icons.Rounded.KeyboardArrowDown, "Свернуть плеер", tint = scheme.onSurfaceVariant, modifier = Modifier.size(28.dp)) }

        PlayerKey(
            onClick = { MusicPlayer.previous() },
            container = scheme.secondaryContainer,
            shape = RoundedCornerShape(22.dp),
            width = 56.dp, height = 48.dp
        ) { Icon(Icons.Rounded.SkipPrevious, "Предыдущая", tint = scheme.onSecondaryContainer, modifier = Modifier.size(28.dp)) }

        // Play/Pause: пауза — круг, воспроизведение — скруглённый квадрат (морфинг формы Material You)
        val playing = MusicPlayer.isPlaying
        val corner by animateDpAsState(
            if (playing) 20.dp else 30.dp,
            spring(dampingRatio = 0.65f, stiffness = Spring.StiffnessMedium), label = "playCorner"
        )
        val w by animateDpAsState(
            if (playing) 84.dp else 68.dp,
            spring(dampingRatio = 0.7f, stiffness = Spring.StiffnessMedium), label = "playWidth"
        )
        PlayerKey(
            onClick = { MusicPlayer.togglePlayPause() },
            container = scheme.primaryContainer,
            shape = RoundedCornerShape(corner),
            width = w, height = 60.dp
        ) {
            Crossfade(playing, animationSpec = tween(180), label = "playIcon") { isPlaying ->
                Icon(
                    SolarIcons.get(if (isPlaying) "pause" else "play", bold = true),
                    contentDescription = if (isPlaying) "Пауза" else "Играть",
                    tint = scheme.onPrimaryContainer,
                    modifier = Modifier.size(30.dp)
                )
            }
            if (MusicPlayer.isLoading) {
                CircularProgressIndicator(
                    modifier = Modifier.size(44.dp),
                    strokeWidth = 2.dp,
                    color = scheme.primary
                )
            }
        }

        PlayerKey(
            onClick = { MusicPlayer.next() },
            container = scheme.secondaryContainer,
            shape = RoundedCornerShape(22.dp),
            width = 56.dp, height = 48.dp
        ) { Icon(Icons.Rounded.SkipNext, "Следующая из рекомендаций", tint = scheme.onSecondaryContainer, modifier = Modifier.size(28.dp)) }

        val repeatOn = MusicPlayer.repeatOne
        val repeatBg by animateColorAsState(
            if (repeatOn) scheme.primary else scheme.surfaceVariant.copy(alpha = 0.7f),
            tween(220), label = "repeatBg"
        )
        PlayerKey(
            onClick = { MusicPlayer.toggleRepeat() },
            container = repeatBg,
            shape = CircleShape,
            width = 44.dp, height = 44.dp
        ) {
            Icon(
                if (repeatOn) Icons.Rounded.RepeatOne else Icons.Rounded.Repeat,
                contentDescription = "Повтор",
                tint = if (repeatOn) scheme.onPrimary else scheme.onSurfaceVariant,
                modifier = Modifier.size(24.dp)
            )
        }
    }
}

@Composable
private fun PlayerKey(
    onClick: () -> Unit,
    container: Color,
    shape: Shape,
    width: androidx.compose.ui.unit.Dp,
    height: androidx.compose.ui.unit.Dp,
    content: @Composable BoxScope.() -> Unit
) {
    Box(
        modifier = Modifier
            .size(width, height)
            .clip(shape)
            .background(container)
            .bounceClick { onClick() },
        contentAlignment = Alignment.Center,
        content = content
    )
}
