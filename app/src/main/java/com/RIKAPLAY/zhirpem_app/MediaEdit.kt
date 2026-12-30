package com.RIKAPLAY.zhirpem_app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.DashPathEffect
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PointF
import android.graphics.Typeface
import android.media.ExifInterface
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Handler
import android.os.Looper
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.util.Locale
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

// Та же модель, что в вебе (mediaEdit.ts): правки лежат отдельно от файла, в координатах исходной картинки
data class EditStroke(val color: Int, val width: Float, val points: List<PointF>)
data class EditText(val id: Long, val text: String, val color: Int, val boxed: Boolean, val x: Float, val y: Float, val size: Float, val rot: Float)
data class EditView(val zoom: Float = 1f, val cx: Float = .5f, val cy: Float = .5f, val rot: Int = 0, val aspect: Float = 0f)
data class MediaEdit(
    val view: EditView = EditView(),
    val strokes: List<EditStroke> = emptyList(),
    val texts: List<EditText> = emptyList(),
    val trim: ClosedFloatingPointRange<Float>? = null // секунды
) {
    val hasOverlay get() = strokes.isNotEmpty() || texts.isNotEmpty()
    val isPristine get() = !hasOverlay && trim == null && view.zoom == 1f && view.rot == 0 && view.aspect == 0f
}

/** Лимит обработки видео «на лету» в бесплатном Cloudinary */
const val VIDEO_EDIT_MAX_BYTES = 40L * 1024 * 1024

fun frameAspect(iw: Int, ih: Int, v: EditView): Float =
    if (v.aspect > 0f) v.aspect else if (v.rot % 2 == 1) ih.toFloat() / iw else iw.toFloat() / ih

private fun cropWidth(iw: Int, ih: Int, v: EditView): Float {
    val rw = (if (v.rot % 2 == 1) ih else iw).toFloat()
    val rh = (if (v.rot % 2 == 1) iw else ih).toFloat()
    return min(rw, rh * frameAspect(iw, ih, v)) / v.zoom
}

/** Не даёт увести картинку за край рамки */
fun clampView(iw: Int, ih: Int, v: EditView): EditView {
    val z = v.copy(zoom = v.zoom.coerceIn(1f, 6f))
    val rw = (if (z.rot % 2 == 1) ih else iw).toFloat()
    val rh = (if (z.rot % 2 == 1) iw else ih).toFloat()
    val w = cropWidth(iw, ih, z)
    val h = w / frameAspect(iw, ih, z)
    fun lim(c: Float, part: Float) = max(part / 2, min(1 - part / 2, c))
    return z.copy(cx = lim(z.cx, w / rw), cy = lim(z.cy, h / rh))
}

/** «Пиксели картинки → пиксели холста». Одна матрица для превью и экспорта */
fun viewMatrix(iw: Int, ih: Int, v: EditView, outW: Float, outH: Float): Matrix {
    val rw = (if (v.rot % 2 == 1) ih else iw).toFloat()
    val rh = (if (v.rot % 2 == 1) iw else ih).toFloat()
    val s = outW / cropWidth(iw, ih, v)
    return Matrix().apply {
        postTranslate(-iw / 2f, -ih / 2f)
        postRotate(v.rot * 90f)
        postTranslate(rw / 2f - v.cx * rw, rh / 2f - v.cy * rh)
        postScale(s, s)
        postTranslate(outW / 2f, outH / 2f)
    }
}

private fun textPaint(size: Float) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    textSize = size
    typeface = Typeface.DEFAULT_BOLD
    textAlign = Paint.Align.CENTER
}

private fun textSize(t: EditText, paint: Paint): Pair<Float, Float> {
    val lines = t.text.split("\n")
    return (lines.maxOf { paint.measureText(it) } + t.size * .6f) to (lines.size * t.size * 1.2f + t.size * .25f)
}

/** Какой текст под пальцем (верхний имеет приоритет) */
fun hitText(texts: List<EditText>, x: Float, y: Float): EditText? = texts.lastOrNull { t ->
    val (w, h) = textSize(t, textPaint(t.size))
    val a = Math.toRadians(-t.rot.toDouble())
    val dx = x - t.x
    val dy = y - t.y
    abs(dx * cos(a) - dy * sin(a)) <= w / 2 && abs(dx * sin(a) + dy * cos(a)) <= h / 2
}

/** Рисует штрихи и текст. Матрица холста уже должна быть установлена */
fun drawOverlay(canvas: Canvas, edit: MediaEdit, selected: Long? = null) {
    val line = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    edit.strokes.forEach { s ->
        line.color = s.color
        line.strokeWidth = s.width
        val path = Path().apply {
            moveTo(s.points[0].x, s.points[0].y)
            s.points.forEach { lineTo(it.x, it.y) }
            if (s.points.size == 1) lineTo(s.points[0].x + .01f, s.points[0].y)
        }
        canvas.drawPath(path, line)
    }
    edit.texts.forEach { t ->
        val paint = textPaint(t.size)
        val (w, h) = textSize(t, paint)
        canvas.save()
        canvas.translate(t.x, t.y)
        canvas.rotate(t.rot)
        if (t.boxed) {
            paint.color = t.color
            canvas.drawRect(-w / 2, -h / 2, w / 2, h / 2, paint)
            val c = android.graphics.Color.red(t.color) * .299f + android.graphics.Color.green(t.color) * .587f + android.graphics.Color.blue(t.color) * .114f
            paint.color = if (c > 150) android.graphics.Color.BLACK else android.graphics.Color.WHITE
        } else {
            paint.color = t.color
            paint.setShadowLayer(t.size * .08f, 0f, 0f, 0x99000000.toInt())
        }
        val lines = t.text.split("\n")
        lines.forEachIndexed { i, s ->
            val center = (i - (lines.size - 1) / 2f) * t.size * 1.2f
            canvas.drawText(s, 0f, center - (paint.ascent() + paint.descent()) / 2, paint)
        }
        if (t.id == selected) {
            line.color = android.graphics.Color.WHITE
            line.strokeWidth = t.size * .05f
            line.pathEffect = DashPathEffect(floatArrayOf(t.size * .25f, t.size * .18f), 0f)
            canvas.drawRect(-w / 2, -h / 2, w / 2, h / 2, line)
            line.pathEffect = null
        }
        canvas.restore()
    }
}

/** Фото не больше 2560px с учётом поворота из EXIF. Вызывать в фоне */
fun loadEditBitmap(context: Context, uri: Uri): Bitmap? = runCatching {
    fun open() = context.contentResolver.openInputStream(uri)!!
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    open().use { BitmapFactory.decodeStream(it, null, bounds) }
    var sample = 1
    while (max(bounds.outWidth, bounds.outHeight) / sample > 2560) sample *= 2
    val raw = open().use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) }!!
    val orientation = runCatching {
        open().use { ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL) }
    }.getOrDefault(ExifInterface.ORIENTATION_NORMAL)
    val degrees = when (orientation) {
        ExifInterface.ORIENTATION_ROTATE_90 -> 90f
        ExifInterface.ORIENTATION_ROTATE_180 -> 180f
        ExifInterface.ORIENTATION_ROTATE_270 -> 270f
        else -> 0f
    }
    if (degrees == 0f) raw
    else Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, Matrix().apply { postRotate(degrees) }, true)
}.getOrNull()

fun exportPhoto(context: Context, src: Bitmap, edit: MediaEdit): Uri {
    val aspect = frameAspect(src.width, src.height, edit.view)
    val w = min(cropWidth(src.width, src.height, edit.view), if (aspect >= 1f) 2048f else 2048f * aspect)
    val out = Bitmap.createBitmap(w.roundToInt(), (w / aspect).roundToInt(), Bitmap.Config.ARGB_8888)
    Canvas(out).apply {
        drawColor(android.graphics.Color.BLACK)
        concat(viewMatrix(src.width, src.height, edit.view, out.width.toFloat(), out.height.toFloat()))
        drawBitmap(src, 0f, 0f, Paint(Paint.FILTER_BITMAP_FLAG))
        drawOverlay(this, edit)
    }
    val file = File(context.cacheDir, "edit_${System.currentTimeMillis()}.jpg")
    file.outputStream().use { out.compress(Bitmap.CompressFormat.JPEG, 92, it) }
    out.recycle()
    return Uri.fromFile(file)
}

data class VideoInfo(val width: Int, val height: Int, val duration: Float)

/** Размер (с учётом поворота) и длительность ролика */
fun readVideoInfo(context: Context, uri: Uri): VideoInfo? {
    val r = MediaMetadataRetriever()
    return try {
        r.setDataSource(context, uri)
        fun num(key: Int) = r.extractMetadata(key)?.toIntOrNull() ?: 0
        val w = num(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)
        val h = num(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
        val turned = num(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION) % 180 != 0
        val duration = num(MediaMetadataRetriever.METADATA_KEY_DURATION) / 1000f
        if (w <= 0 || h <= 0) null else VideoInfo(if (turned) h else w, if (turned) w else h, duration)
    } catch (e: Exception) {
        null
    } finally {
        r.release()
    }
}

/** Прозрачный PNG со слоем рисунка и текста для наложения на видео */
private fun exportOverlay(context: Context, info: VideoInfo, edit: MediaEdit): Uri {
    val k = min(1f, 1280f / max(info.width, info.height))
    val bmp = Bitmap.createBitmap((info.width * k).roundToInt(), (info.height * k).roundToInt(), Bitmap.Config.ARGB_8888)
    Canvas(bmp).apply { scale(bmp.width.toFloat() / info.width, bmp.height.toFloat() / info.height); drawOverlay(this, edit) }
    val file = File(context.cacheDir, "overlay_${System.currentTimeMillis()}.png")
    file.outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
    bmp.recycle()
    return Uri.fromFile(file)
}

private fun editedVideoUrl(videoUrl: String, edit: MediaEdit, overlayUrl: String?): String {
    val parts = mutableListOf<String>()
    edit.trim?.let { parts += String.format(Locale.US, "so_%.2f,eo_%.2f", it.start, it.endInclusive) }
    overlayUrl?.let { url ->
        Regex("/upload/(?:v\\d+/)?(.+)\\.\\w+$").find(url)?.groupValues?.get(1)?.let { id ->
            parts += "l_" + id.replace("/", ":")
            parts += "c_scale,fl_relative,w_1.0"
            parts += "fl_layer_apply"
        }
    }
    parts += "q_auto"
    return videoUrl.replace("/upload/", "/upload/${parts.joinToString("/")}/").replace(Regex("\\.\\w+$"), ".mp4")
}

/** Ждёт, пока Cloudinary соберёт ролик (423 = ещё обрабатывается). onDone(null) при неудаче */
private fun waitForVideo(url: String, onDone: (String?) -> Unit) {
    val main = Handler(Looper.getMainLooper())
    Thread {
        val client = OkHttpClient.Builder().readTimeout(60, java.util.concurrent.TimeUnit.SECONDS).build()
        var result: String? = null
        for (i in 0 until 40) {
            val code = runCatching { client.newCall(Request.Builder().url(url).head().build()).execute().use { it.code } }.getOrDefault(423)
            if (code in 200..299) { result = url; break }
            if (code != 423) break
            Thread.sleep(3000)
        }
        main.post { onDone(result) }
    }.start()
}

/** Обрезка и наложение выполняются в Cloudinary: телефон не перекодирует видео, звук сохраняется */
fun finishVideoEdit(context: Context, source: Uri, videoUrl: String, edit: MediaEdit, onDone: (String) -> Unit, onError: () -> Unit) {
    fun compose(overlayUrl: String?) = waitForVideo(editedVideoUrl(videoUrl, edit, overlayUrl)) { if (it != null) onDone(it) else onError() }
    if (!edit.hasOverlay) return compose(null)
    val overlay = readVideoInfo(context, source)?.let { exportOverlay(context, it, edit) } ?: return onError()
    uploadImageToCloudinary(
        context = context, imageUri = overlay, mediaType = MediaType.IMAGE,
        cloudName = "dcwp4nm3e", uploadPreset = "ProfilePIC",
        onSuccess = { compose(it) }, onError = onError
    )
}
