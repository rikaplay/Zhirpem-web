package com.RIKAPLAY.zhirpem_app

import android.graphics.Bitmap
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.PointF
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.view.TextureView
import android.widget.Toast
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.hypot

private enum class Tool(val label: String) { MOVE("Кадр"), TRIM("Обрезка"), DRAW("Рисунок"), TEXT("Текст") }

private val COLORS = listOf(0xFFFFFFFF, 0xFF000000, 0xFFFF3B30, 0xFFFF9500, 0xFFFFCC00, 0xFF34C759, 0xFF0A84FF, 0xFFAF52DE).map { Color(it) }
private val ASPECTS = listOf("Оригинал" to 0f, "1:1" to 1f, "4:5" to .8f, "16:9" to 16f / 9f)

private fun time(s: Float) = "%d:%04.1f".format((s / 60).toInt(), s % 60)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MediaEditorDialog(uri: Uri, isVideo: Boolean, initial: MediaEdit?, onCancel: () -> Unit, onDone: (MediaEdit?, Uri?) -> Unit) {
    val context = LocalContext.current
    val density = LocalDensity.current.density
    val scope = rememberCoroutineScope()
    var edit by remember { mutableStateOf(initial ?: MediaEdit()) }
    var tool by remember { mutableStateOf(if (isVideo) Tool.TRIM else Tool.MOVE) }
    var bitmap by remember { mutableStateOf<Bitmap?>(null) }
    var video by remember { mutableStateOf<VideoInfo?>(null) }
    var color by remember { mutableStateOf(COLORS[2]) }
    var brush by remember { mutableFloatStateOf(8f) }
    var selected by remember { mutableStateOf<Long?>(null) }
    var draft by remember { mutableStateOf<EditText?>(null) }
    var position by remember { mutableFloatStateOf(0f) }
    var playing by remember { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }
    val thumbs = remember { mutableStateListOf<Bitmap>() }
    var canvasW by remember { mutableFloatStateOf(1f) }
    var canvasH by remember { mutableFloatStateOf(1f) }

    val srcW = bitmap?.width ?: video?.width ?: 0
    val srcH = bitmap?.height ?: video?.height ?: 0
    val duration = video?.duration ?: 0f
    val iw by rememberUpdatedState(srcW)
    val ih by rememberUpdatedState(srcH)

    val player = remember {
        if (!isVideo) null else ExoPlayer.Builder(context).build().apply {
            setMediaItem(MediaItem.fromUri(uri))
            repeatMode = Player.REPEAT_MODE_ONE
            prepare()
        }
    }
    DisposableEffect(Unit) {
        val listener = object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) { playing = isPlaying }
        }
        player?.addListener(listener)
        onDispose { player?.release() }
    }

    fun fail(message: String) {
        Toast.makeText(context, message, Toast.LENGTH_SHORT).show()
    }

    LaunchedEffect(uri) {
        if (isVideo) {
            val info = withContext(Dispatchers.IO) { readVideoInfo(context, uri) }
            if (info == null) { fail("Не удалось открыть видео"); onCancel(); return@LaunchedEffect }
            video = info
            // Кадры для полосы обрезки
            withContext(Dispatchers.IO) {
                val r = MediaMetadataRetriever()
                try {
                    r.setDataSource(context, uri)
                    for (i in 0 until 8) {
                        val frame = r.getFrameAtTime((info.duration * (i + .5f) / 8f * 1_000_000).toLong()) ?: continue
                        val small = Bitmap.createScaledBitmap(frame, (96f * frame.width / frame.height).toInt().coerceAtLeast(1), 96, true)
                        withContext(Dispatchers.Main) { thumbs.add(small) }
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                } finally {
                    r.release()
                }
            }
        } else {
            bitmap = withContext(Dispatchers.IO) { loadEditBitmap(context, uri) }
            if (bitmap == null) { fail("Не удалось открыть фото"); onCancel() }
        }
    }

    // Превью крутится внутри выбранного отрывка
    LaunchedEffect(player) {
        while (player != null) {
            val t = player.currentPosition / 1000f
            val range = edit.trim
            if (player.isPlaying && range != null && (t >= range.endInclusive || t < range.start - .3f)) {
                player.seekTo((range.start * 1000).toLong())
            }
            position = t
            delay(50)
        }
    }

    fun matrix(): Matrix = viewMatrix(iw, ih, edit.view, canvasW, canvasH)
    fun scale(): Float = FloatArray(9).also { matrix().getValues(it) }.let { hypot(it[Matrix.MSCALE_X], it[Matrix.MSKEW_Y]) }
    fun toImage(x: Float, y: Float): PointF {
        val inverse = Matrix()
        matrix().invert(inverse)
        val p = floatArrayOf(x, y)
        inverse.mapPoints(p)
        return PointF(p[0], p[1])
    }
    fun patchText(id: Long, change: (EditText) -> EditText) {
        edit = edit.copy(texts = edit.texts.map { if (it.id == id) change(it) else it })
    }
    fun setView(view: EditView) {
        if (iw > 0) edit = edit.copy(view = clampView(iw, ih, view))
    }
    fun newText() {
        if (iw == 0) return
        val p = toImage(canvasW / 2, canvasH / 2)
        draft = EditText(System.currentTimeMillis(), "", android.graphics.Color.WHITE, false, p.x, p.y, canvasW * .08f / scale(), -edit.view.rot * 90f)
    }
    fun done() {
        val range = edit.trim
        val result = if (range != null && range.start < .05f && range.endInclusive > duration - .05f) edit.copy(trim = null) else edit
        if (result.isPristine) return onDone(null, null)
        if (isVideo) {
            val bytes = runCatching { context.contentResolver.openAssetFileDescriptor(uri, "r")?.use { it.length } }.getOrNull() ?: 0L
            if (bytes > VIDEO_EDIT_MAX_BYTES) return fail("Редактировать можно видео до 40 МБ")
            onDone(result, null)
        } else {
            val source = bitmap ?: return
            saving = true
            scope.launch {
                val out = withContext(Dispatchers.IO) { runCatching { exportPhoto(context, source, result) }.getOrNull() }
                if (out != null) onDone(result, out) else { saving = false; fail("Не удалось сохранить фото") }
            }
        }
    }

    Dialog(onDismissRequest = onCancel, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Box(Modifier.fillMaxSize().background(Color.Black)) {
            CompositionLocalProvider(LocalContentColor provides Color.White) {
                Column(Modifier.fillMaxSize()) {
                    Row(Modifier.fillMaxWidth().padding(8.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                        TextButton(onClick = onCancel) { Text("Отмена", color = Color.White) }
                        TextButton(onClick = { edit = MediaEdit(); selected = null }) { Text("Сбросить", color = Color.White.copy(alpha = .6f)) }
                        TextButton(onClick = { done() }, enabled = srcW > 0 && !saving) {
                            Text(if (saving) "Сохраняем…" else "Готово", fontWeight = FontWeight.Bold)
                        }
                    }

                    BoxWithConstraints(Modifier.weight(1f).fillMaxWidth().padding(12.dp), contentAlignment = Alignment.Center) {
                        if (srcW > 0) {
                            val aspect = frameAspect(srcW, srcH, edit.view)
                            val w = if (maxWidth / aspect <= maxHeight) maxWidth else maxHeight * aspect
                            Box(Modifier.size(w, w / aspect)) {
                                if (player != null) {
                                    AndroidView(factory = { TextureView(it).also(player::setVideoTextureView) }, modifier = Modifier.fillMaxSize())
                                }
                                Canvas(
                                    Modifier.fillMaxSize().pointerInput(Unit) {
                                        awaitEachGesture {
                                            canvasW = size.width.toFloat()
                                            canvasH = size.height.toFloat()
                                            val down = awaitFirstDown()
                                            val start = toImage(down.position.x, down.position.y)
                                            var drawing = tool == Tool.DRAW
                                            var dragged: Long? = null
                                            var pinching = false
                                            if (drawing) {
                                                edit = edit.copy(strokes = edit.strokes + EditStroke(color.toArgb(), brush * density / scale(), listOf(start)))
                                            } else {
                                                dragged = hitText(edit.texts, start.x, start.y)?.id
                                                if (tool == Tool.TEXT) selected = dragged
                                            }
                                            var last = down.position
                                            do {
                                                val event = awaitPointerEvent()
                                                val pressed = event.changes.filter { it.pressed }
                                                if (pressed.size > 1) {
                                                    // Второй палец: это щипок, а не рисунок
                                                    if (drawing) { edit = edit.copy(strokes = edit.strokes.dropLast(1)); drawing = false }
                                                    pinching = true
                                                    val k = event.calculateZoom()
                                                    val id = selected
                                                    if (tool == Tool.TEXT && id != null) patchText(id) { it.copy(size = it.size * k) }
                                                    else if (tool == Tool.MOVE) setView(edit.view.copy(zoom = edit.view.zoom * k))
                                                } else if (!pinching) {
                                                    val change = pressed.firstOrNull { it.id == down.id }
                                                    if (change != null && change.positionChange() != androidx.compose.ui.geometry.Offset.Zero) {
                                                        val a = toImage(last.x, last.y)
                                                        val b = toImage(change.position.x, change.position.y)
                                                        val id = dragged
                                                        if (drawing) {
                                                            val stroke = edit.strokes.last()
                                                            edit = edit.copy(strokes = edit.strokes.dropLast(1) + stroke.copy(points = stroke.points + b))
                                                        } else if (id != null) {
                                                            patchText(id) { it.copy(x = it.x + b.x - a.x, y = it.y + b.y - a.y) }
                                                        } else if (tool == Tool.MOVE) {
                                                            val v = edit.view
                                                            val rw = if (v.rot % 2 == 1) ih else iw
                                                            val rh = if (v.rot % 2 == 1) iw else ih
                                                            val s = scale()
                                                            setView(v.copy(cx = v.cx - (change.position.x - last.x) / s / rw, cy = v.cy - (change.position.y - last.y) / s / rh))
                                                        }
                                                        last = change.position
                                                    }
                                                }
                                                event.changes.forEach { it.consume() }
                                            } while (event.changes.any { it.pressed })
                                        }
                                    }
                                ) {
                                    canvasW = size.width
                                    canvasH = size.height
                                    drawIntoCanvas {
                                        val c = it.nativeCanvas
                                        c.save()
                                        c.clipRect(0f, 0f, size.width, size.height)
                                        c.concat(viewMatrix(srcW, srcH, edit.view, size.width, size.height))
                                        bitmap?.let { b -> c.drawBitmap(b, 0f, 0f, Paint(Paint.FILTER_BITMAP_FLAG)) }
                                        drawOverlay(c, edit, if (tool == Tool.TEXT) selected else null)
                                        c.restore()
                                    }
                                }
                            }
                        } else {
                            CircularProgressIndicator()
                        }
                        if (player != null) {
                            FilledIconButton(
                                onClick = {
                                    if (player.isPlaying) player.pause() else {
                                        edit.trim?.let { r -> if (position < r.start || position >= r.endInclusive - .1f) player.seekTo((r.start * 1000).toLong()) }
                                        player.play()
                                    }
                                },
                                colors = IconButtonDefaults.filledIconButtonColors(containerColor = Color.Black.copy(alpha = .6f), contentColor = Color.White),
                                modifier = Modifier.align(Alignment.BottomStart)
                            ) { Icon(if (playing) Icons.Default.Pause else Icons.Default.PlayArrow, contentDescription = if (playing) "Пауза" else "Играть") }
                        }
                    }

                    // Панель выбранного инструмента
                    Column(Modifier.fillMaxWidth().height(128.dp).padding(horizontal = 16.dp), verticalArrangement = Arrangement.Center) {
                        when (tool) {
                            Tool.TRIM -> if (duration > 1f) {
                                val range = edit.trim ?: 0f..duration
                                Row(Modifier.fillMaxWidth().height(40.dp)) {
                                    thumbs.forEach { Image(it.asImageBitmap(), null, Modifier.weight(1f).fillMaxHeight(), contentScale = ContentScale.Crop) }
                                }
                                RangeSlider(
                                    value = range,
                                    valueRange = 0f..duration,
                                    onValueChange = { next ->
                                        if (next.endInclusive - next.start >= 1f) {
                                            val t = if (next.start != range.start) next.start else next.endInclusive
                                            edit = edit.copy(trim = next)
                                            player?.pause()
                                            player?.seekTo((t * 1000).toLong())
                                        }
                                    }
                                )
                                Text(
                                    "${time(range.start)} – ${time(range.endInclusive)}, длина ${time(range.endInclusive - range.start)}",
                                    fontSize = 12.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth()
                                )
                            } else Text("Это видео нельзя обрезать", textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())

                            Tool.MOVE -> {
                                Slider(value = edit.view.zoom, valueRange = 1f..6f, onValueChange = { setView(edit.view.copy(zoom = it)) })
                                Chips {
                                    Chip("Повернуть", false) { setView(edit.view.copy(rot = (edit.view.rot + 1) % 4, cx = .5f, cy = .5f)) }
                                    ASPECTS.forEach { (label, a) -> Chip(label, edit.view.aspect == a) { setView(edit.view.copy(aspect = a)) } }
                                }
                            }

                            Tool.DRAW -> {
                                Palette(color) { color = it }
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Slider(value = brush, valueRange = 2f..32f, onValueChange = { brush = it }, modifier = Modifier.weight(1f))
                                    TextButton(onClick = { edit = edit.copy(strokes = edit.strokes.dropLast(1)) }, enabled = edit.strokes.isNotEmpty()) { Text("Отменить штрих") }
                                }
                            }

                            Tool.TEXT -> {
                                val current = edit.texts.firstOrNull { it.id == selected }
                                if (current == null) {
                                    Text("Нажмите на текст, чтобы выбрать. Двигайте пальцем, щипком меняйте размер", fontSize = 12.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                                }
                                Chips {
                                    Chip("Добавить текст", true) { newText() }
                                    if (current != null) {
                                        Chip("Изменить", false) { draft = current }
                                        Chip("Удалить", false) { edit = edit.copy(texts = edit.texts - current); selected = null }
                                        Chip("A−", false) { patchText(current.id) { it.copy(size = it.size / 1.15f) } }
                                        Chip("A+", false) { patchText(current.id) { it.copy(size = it.size * 1.15f) } }
                                    }
                                }
                            }
                        }
                    }

                    Row(Modifier.fillMaxWidth().padding(bottom = 12.dp), horizontalArrangement = Arrangement.Center) {
                        val tools = if (isVideo) listOf(Tool.TRIM, Tool.DRAW, Tool.TEXT) else listOf(Tool.MOVE, Tool.DRAW, Tool.TEXT)
                        tools.forEach { item ->
                            Box(Modifier.padding(horizontal = 4.dp)) {
                                Chip(item.label, tool == item) {
                                    tool = item
                                    if (item == Tool.TEXT && edit.texts.isEmpty()) newText()
                                }
                            }
                        }
                    }
                }

                // Ввод текста поверх редактора
                draft?.let { d ->
                    Column(Modifier.fillMaxSize().background(Color.Black.copy(alpha = .88f)).padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Chip("Подложка", d.boxed) { draft = d.copy(boxed = !d.boxed) }
                            TextButton(onClick = {
                                val text = d.text.trim()
                                edit = edit.copy(texts = edit.texts.filter { it.id != d.id } + if (text.isEmpty()) emptyList() else listOf(d.copy(text = text)))
                                selected = if (text.isEmpty()) null else d.id
                                draft = null
                            }) { Text("Готово", fontWeight = FontWeight.Bold) }
                        }
                        TextField(
                            value = d.text,
                            onValueChange = { if (it.length <= 200) draft = d.copy(text = it) },
                            placeholder = { Text("Введите текст") },
                            textStyle = LocalTextStyle.current.copy(
                                fontSize = 28.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center,
                                color = if (d.color == android.graphics.Color.BLACK) Color.Gray else Color(d.color)
                            ),
                            colors = TextFieldDefaults.colors(focusedContainerColor = Color.Transparent, unfocusedContainerColor = Color.Transparent),
                            modifier = Modifier.fillMaxWidth().padding(vertical = 24.dp)
                        )
                        Palette(Color(d.color)) { draft = d.copy(color = it.toArgb()) }
                    }
                }
            }
        }
    }
}

@Composable
private fun Chips(content: @Composable RowScope.() -> Unit) {
    Row(
        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        content = content
    )
}

@Composable
private fun Chip(label: String, active: Boolean, onClick: () -> Unit) {
    Text(
        label,
        fontSize = 14.sp,
        fontWeight = FontWeight.SemiBold,
        color = if (active) MaterialTheme.colorScheme.onPrimary else Color.White,
        modifier = Modifier
            .clip(CircleShape)
            .background(if (active) MaterialTheme.colorScheme.primary else Color.White.copy(alpha = .12f))
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 8.dp)
    )
}

@Composable
private fun Palette(value: Color, onPick: (Color) -> Unit) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
        COLORS.forEach { c ->
            Box(
                Modifier
                    .size(if (value == c) 32.dp else 26.dp)
                    .clip(CircleShape)
                    .background(c)
                    .border(2.dp, Color.White.copy(alpha = if (value == c) 1f else .3f), CircleShape)
                    .clickable { onPick(c) }
            )
        }
    }
}
