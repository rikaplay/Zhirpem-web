package com.RIKAPLAY.zhirpem_app

import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Спектр реально играющего звука. Заполняется [SpectrumAudioProcessor] прямо из PCM-потока плеера,
 * разрешений (RECORD_AUDIO) не требует. Читается из UI каждый кадр.
 */
object AudioSpectrum {
    const val BANDS = 16
    private const val STALE_NANOS = 200_000_000L

    @Volatile private var data = FloatArray(BANDS)
    @Volatile private var updatedAt = 0L

    fun publish(levels: FloatArray) {
        data = levels
        updatedAt = System.nanoTime()
    }

    /** Есть ли свежие данные (плеер реально отдаёт звук). */
    fun isFresh(): Boolean = System.nanoTime() - updatedAt < STALE_NANOS

    /** Уровень 0..1 для столбика [index] из [count] (полосы усредняются, если столбиков меньше полос). */
    fun level(index: Int, count: Int): Float {
        if (!isFresh()) return 0f
        val d = data
        val from = index * BANDS / count
        val to = max(from + 1, (index + 1) * BANDS / count)
        var sum = 0f
        for (b in from until min(to, BANDS)) sum += d[b]
        return sum / (min(to, BANDS) - from)
    }
}

/**
 * Прозрачный для звука AudioProcessor: пропускает PCM без изменений и параллельно считает БПФ
 * по окну в 1024 отсчёта (оконная функция Хэннинга), раскладывая спектр на 16 логарифмических полос.
 */
@androidx.annotation.OptIn(UnstableApi::class)
class SpectrumAudioProcessor : BaseAudioProcessor() {
    private val n = 1024
    private val window = FloatArray(n) { (0.5 - 0.5 * cos(2.0 * PI * it / (n - 1))).toFloat() }
    private val cosT = FloatArray(n / 2) { cos(2.0 * PI * it / n).toFloat() }
    private val sinT = FloatArray(n / 2) { -sin(2.0 * PI * it / n).toFloat() }
    private val mono = FloatArray(n)
    private val re = FloatArray(n)
    private val im = FloatArray(n)
    private var filled = 0
    private var channels = 2
    private var edges = IntArray(AudioSpectrum.BANDS + 1)
    private var reference = 0.02f // автоусиление: медленно затухающий максимум

    override fun onConfigure(inputAudioFormat: AudioProcessor.AudioFormat): AudioProcessor.AudioFormat {
        // Не 16-битный PCM — процессор неактивен, звук идёт как есть
        if (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT) return AudioProcessor.AudioFormat.NOT_SET
        channels = max(1, inputAudioFormat.channelCount)
        computeEdges(inputAudioFormat.sampleRate)
        filled = 0
        return inputAudioFormat
    }

    override fun queueInput(inputBuffer: ByteBuffer) {
        val size = inputBuffer.remaining()
        if (size == 0) return
        val out = replaceOutputBuffer(size)

        val view = inputBuffer.duplicate().order(ByteOrder.nativeOrder())
        val frameBytes = 2 * channels
        while (view.remaining() >= frameBytes) {
            var sum = 0f
            for (c in 0 until channels) sum += view.short.toFloat()
            mono[filled++] = sum / channels / 32768f
            if (filled == n) {
                analyze()
                filled = 0
            }
        }

        out.put(inputBuffer) // звук не меняем
        out.flip()
    }

    private fun computeEdges(sampleRate: Int) {
        val binHz = sampleRate.toFloat() / n
        val maxBin = min(n / 2 - 1, (12_000f / binHz).roundToInt()).coerceAtLeast(AudioSpectrum.BANDS + 1)
        val e = IntArray(AudioSpectrum.BANDS + 1)
        e[0] = 1
        val step = ln(maxBin.toFloat()) / AudioSpectrum.BANDS
        for (b in 1..AudioSpectrum.BANDS) {
            e[b] = max(e[b - 1] + 1, exp(step * b).roundToInt())
        }
        e[AudioSpectrum.BANDS] = min(e[AudioSpectrum.BANDS], n / 2)
        edges = e
    }

    private fun analyze() {
        for (i in 0 until n) {
            re[i] = mono[i] * window[i]
            im[i] = 0f
        }
        fft()

        val bands = AudioSpectrum.BANDS
        val mags = FloatArray(bands)
        var frameMax = 0f
        for (b in 0 until bands) {
            val from = edges[b]
            val to = max(from + 1, edges[b + 1])
            var m = 0f
            for (k in from until min(to, n / 2)) {
                m = max(m, sqrt(re[k] * re[k] + im[k] * im[k]) / (n / 4f))
            }
            mags[b] = m
            frameMax = max(frameMax, m)
        }

        // Автоусиление: быстро растёт на громком, медленно затухает на тихом
        reference = max(max(0.02f, frameMax), reference * 0.9985f)
        for (b in 0 until bands) {
            mags[b] = (mags[b] / reference).coerceIn(0f, 1f).pow(0.75f)
        }
        AudioSpectrum.publish(mags)
    }

    /** Классическое БПФ по основанию 2 (на месте). */
    private fun fft() {
        var j = 0
        for (i in 1 until n) {
            var bit = n shr 1
            while (j and bit != 0) {
                j = j xor bit
                bit = bit shr 1
            }
            j = j xor bit
            if (i < j) {
                val tr = re[i]; re[i] = re[j]; re[j] = tr
                val ti = im[i]; im[i] = im[j]; im[j] = ti
            }
        }
        var len = 2
        while (len <= n) {
            val half = len / 2
            val step = n / len
            var i = 0
            while (i < n) {
                for (k in 0 until half) {
                    val wr = cosT[k * step]
                    val wi = sinT[k * step]
                    val a = i + k
                    val b = a + half
                    val xr = re[b] * wr - im[b] * wi
                    val xi = re[b] * wi + im[b] * wr
                    re[b] = re[a] - xr
                    im[b] = im[a] - xi
                    re[a] += xr
                    im[a] += xi
                }
                i += len
            }
            len = len shl 1
        }
    }
}
