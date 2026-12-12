package com.RIKAPLAY.zhirpem_app

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlin.random.Random

/**
 * Единый музыкальный плеер приложения (звуки из библиотеки Shorts).
 * Состояние наблюдаемое (Compose), поэтому нижняя панель и развёрнутый плеер читают его напрямую.
 * Очередь: список, из которого запустили трек; когда он заканчивается, следующий трек
 * подбирается из рекомендаций (популярные звуки, которые ещё не играли; авторы текущего трека в приоритете).
 */
object MusicPlayer {
    var current by mutableStateOf<ShortSound?>(null); private set
    var isPlaying by mutableStateOf(false); private set
    var isLoading by mutableStateOf(false); private set
    var positionMs by mutableLongStateOf(0L); private set
    var durationMs by mutableLongStateOf(0L); private set
    var repeatOne by mutableStateOf(false); private set
    var canGoPrevious by mutableStateOf(false); private set

    /** Развёрнут ли плеер на всю нижнюю панель. */
    var expanded by mutableStateOf(false)

    private val queue = mutableListOf<ShortSound>()
    private var index = 0
    private var player: ExoPlayer? = null
    private var recommending = false
    private var errorStreak = 0
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var ticker: Job? = null

    private val listener = object : Player.Listener {
        override fun onIsPlayingChanged(playing: Boolean) {
            isPlaying = playing
            if (playing) { errorStreak = 0; startTicker() } else stopTicker()
        }

        override fun onPlaybackStateChanged(state: Int) {
            isLoading = state == Player.STATE_BUFFERING
            val p = player ?: return
            if (state == Player.STATE_READY && p.duration > 0) durationMs = p.duration
            if (state == Player.STATE_ENDED) next()
        }

        override fun onPlayerError(error: PlaybackException) {
            isPlaying = false
            isLoading = false
            // Не уходим в бесконечный цикл, если подряд не открываются несколько треков
            if (++errorStreak <= 3) next()
        }
    }

    /** Идемпотентно: можно вызывать откуда угодно, где есть Context. */
    fun init(context: Context) {
        if (player != null) return
        player = ExoPlayer.Builder(context.applicationContext).build().apply {
            setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(C.USAGE_MEDIA)
                    .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
                    .build(),
                true // аудиофокус: пауза при звонке и других плеерах
            )
            setHandleAudioBecomingNoisy(true) // пауза при отключении наушников
            addListener(listener)
        }
    }

    /** Нажатие на трек в списке: тот же трек — пауза/пуск, другой — запуск с очередью. */
    fun toggle(sound: ShortSound, list: List<ShortSound> = listOf(sound)) {
        if (current?.id == sound.id) togglePlayPause() else play(sound, list)
    }

    fun play(sound: ShortSound, list: List<ShortSound> = listOf(sound)) {
        if (player == null || sound.audioUrl.isBlank()) return
        queue.clear()
        queue.addAll(list.filter { it.audioUrl.isNotBlank() })
        var i = queue.indexOfFirst { it.id == sound.id }
        if (i < 0) { queue.add(0, sound); i = 0 }
        index = i
        load(queue[index])
    }

    fun togglePlayPause() {
        val p = player ?: return
        if (current == null) return
        if (p.playbackState == Player.STATE_ENDED) p.seekTo(0)
        p.playWhenReady = !p.playWhenReady
    }

    fun pause() { player?.playWhenReady = false }

    fun next() {
        if (current == null) return
        if (index < queue.lastIndex) {
            index++
            load(queue[index])
        } else {
            playRecommended()
        }
    }

    /** Больше 3 секунд от начала — перематываем в начало трека, иначе — предыдущий. */
    fun previous() {
        val p = player ?: return
        if (current == null) return
        if (p.currentPosition > 3000 || index == 0) {
            seekTo(0)
        } else {
            index--
            load(queue[index])
        }
    }

    fun seekTo(ms: Long) {
        val p = player ?: return
        val target = ms.coerceIn(0L, if (durationMs > 0) durationMs else Long.MAX_VALUE)
        p.seekTo(target)
        positionMs = target
    }

    fun toggleRepeat() {
        repeatOne = !repeatOne
        player?.repeatMode = if (repeatOne) Player.REPEAT_MODE_ONE else Player.REPEAT_MODE_OFF
    }

    fun stop() {
        player?.run { stop(); clearMediaItems() }
        stopTicker()
        queue.clear()
        index = 0
        current = null
        isPlaying = false
        isLoading = false
        positionMs = 0L
        durationMs = 0L
        expanded = false
        canGoPrevious = false
    }

    private fun load(sound: ShortSound) {
        val p = player ?: return
        current = sound
        positionMs = 0L
        durationMs = sound.durationMs
        canGoPrevious = index > 0
        p.setMediaItem(MediaItem.fromUri(sound.audioUrl))
        p.prepare()
        p.playWhenReady = true
    }

    private fun playRecommended() {
        if (recommending) return
        recommending = true
        val cur = current
        FirebaseFirestore.getInstance().collection("sounds")
            .orderBy("uses", Query.Direction.DESCENDING).limit(40).get()
            .addOnSuccessListener { snap ->
                recommending = false
                if (current == null) return@addOnSuccessListener
                val played = queue.map { it.id }.toSet()
                val pick = snap.documents
                    .mapNotNull { d -> d.toObject(ShortSound::class.java)?.copy(id = d.id) }
                    .filter { it.audioUrl.isNotBlank() && it.id !in played }
                    .maxByOrNull { s ->
                        val similar = if (cur != null && s.authorUsername == cur.authorUsername) 50 else 0
                        (s.uses + similar + 1) * (0.6f + Random.nextFloat() * 0.8f)
                    }
                if (pick != null) {
                    queue.add(pick)
                    index = queue.lastIndex
                    load(pick)
                } else if (queue.isNotEmpty()) {
                    // Рекомендации закончились — крутим очередь заново
                    index = 0
                    load(queue[0])
                }
            }
            .addOnFailureListener {
                recommending = false
                if (queue.isNotEmpty()) { index = 0; load(queue[0]) }
            }
    }

    private fun startTicker() {
        if (ticker?.isActive == true) return
        ticker = scope.launch {
            while (isActive) {
                player?.let {
                    positionMs = it.currentPosition.coerceAtLeast(0L)
                    if (it.duration > 0) durationMs = it.duration
                }
                delay(200)
            }
        }
    }

    private fun stopTicker() {
        ticker?.cancel()
        ticker = null
        player?.let { positionMs = it.currentPosition.coerceAtLeast(0L) }
    }
}
