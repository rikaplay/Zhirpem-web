package com.RIKAPLAY.zhirpem_app

import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CallEnd
import androidx.compose.material.icons.filled.Cameraswitch
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.MicOff
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material.icons.filled.VideocamOff
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.RIKAPLAY.zhirpem_app.webrtc.GroupCall
import com.RIKAPLAY.zhirpem_app.webrtc.activeCallMembers
import com.google.firebase.firestore.FirebaseFirestore
import org.webrtc.EglBase
import org.webrtc.RendererCommon
import org.webrtc.SurfaceViewRenderer
import org.webrtc.VideoTrack

/** Кнопка звонка в шапке группы и плашка «идёт звонок» */
@Composable
fun rememberGroupCallStarter(chatId: String, busy: Boolean): (Boolean) -> Unit {
    val context = LocalContext.current
    var pendingVideo by remember { mutableStateOf(false) }

    fun join() {
        val prefs = context.getSharedPreferences("user_session", android.content.Context.MODE_PRIVATE)
        val me = prefs.getString("username", "") ?: ""
        GroupCall.join(context, chatId, me, pendingVideo) {
            sendMessage(
                db = FirebaseFirestore.getInstance(), chatId = chatId, senderId = me,
                text = "📞 Начат групповой звонок, присоединяйтесь",
                senderName = prefs.getString("name", me) ?: me,
                senderAvatar = prefs.getString("avatarUrl", "") ?: ""
            )
        }
    }

    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        if (hasMicPermission(context)) join()
        else Toast.makeText(context, "Для звонка нужен доступ к микрофону", Toast.LENGTH_LONG).show()
    }

    return { video ->
        pendingVideo = video
        val type = if (video) "VIDEO" else "AUDIO"
        when {
            busy -> Toast.makeText(context, "Сначала завершите текущий звонок", Toast.LENGTH_SHORT).show()
            hasAllCallPermissions(context, type) -> join()
            else -> launcher.launch(callPermissionsFor(type))
        }
    }
}

@Composable
fun GroupCallBanner(chatId: String, onJoin: (Boolean) -> Unit) {
    var count by remember(chatId) { mutableIntStateOf(0) }
    DisposableEffect(chatId) {
        val registration = FirebaseFirestore.getInstance().collection("group_calls").document(chatId)
            .addSnapshotListener { snap, _ -> count = activeCallMembers(snap?.data).size }
        onDispose { registration.remove() }
    }
    if (count > 0 && GroupCall.chatId != chatId) {
        Surface(color = MaterialTheme.colorScheme.primaryContainer) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Идёт звонок: $count", Modifier.weight(1f))
                TextButton(onClick = { onJoin(false) }) { Text("Аудио") }
                TextButton(onClick = { onJoin(true) }) { Text("Видео") }
            }
        }
    }
}

/** Экран группового звонка поверх всего приложения */
@Composable
fun GroupCallOverlay() {
    if (GroupCall.chatId == null) return
    Dialog(
        onDismissRequest = {},
        properties = DialogProperties(usePlatformDefaultWidth = false, dismissOnBackPress = false, dismissOnClickOutside = false)
    ) {
        Column(Modifier.fillMaxSize().background(Color(0xFF111114)).padding(8.dp)) {
            val tiles: List<Pair<String, VideoTrack?>> =
                listOf("Вы" to GroupCall.localVideo.takeIf { GroupCall.cameraOn }) + GroupCall.peers.values.sortedBy { it.name }.map { it.name to it.video }
            val columns = if (tiles.size > 2) 2 else 1
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                tiles.chunked(columns).forEach { row ->
                    Row(Modifier.weight(1f).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        row.forEach { (name, track) ->
                            key(name) {
                                Box(
                                    Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(16.dp)).background(Color(0xFF22232A)),
                                    contentAlignment = Alignment.Center
                                ) {
                                    val egl = GroupCall.egl
                                    if (name != "Вы") MemberAvatar(name, 72.dp)
                                    if (track != null && egl != null) key(track) { VideoTile(track, egl) }
                                    Text(
                                        if (name == "Вы") name else rememberUserBrief(name).name, color = Color.White,
                                        modifier = Modifier.align(Alignment.BottomStart).background(Color.Black.copy(alpha = .5f)).padding(horizontal = 8.dp, vertical = 2.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
            Row(Modifier.fillMaxWidth().padding(vertical = 16.dp), horizontalArrangement = Arrangement.SpaceEvenly) {
                FilledTonalIconButton(onClick = { GroupCall.toggleMute() }) {
                    Icon(if (GroupCall.muted) Icons.Default.MicOff else Icons.Default.Mic, "Микрофон")
                }
                if (GroupCall.localVideo != null) {
                    FilledTonalIconButton(onClick = { GroupCall.toggleCamera() }) {
                        Icon(if (GroupCall.cameraOn) Icons.Default.Videocam else Icons.Default.VideocamOff, "Камера")
                    }
                    FilledTonalIconButton(onClick = { GroupCall.switchCamera() }) { Icon(Icons.Default.Cameraswitch, "Сменить камеру") }
                }
                FilledIconButton(onClick = { GroupCall.leave() }, colors = IconButtonDefaults.filledIconButtonColors(containerColor = Color.Red)) {
                    Icon(Icons.Default.CallEnd, "Выйти из звонка", tint = Color.White)
                }
            }
        }
    }
}

@Composable
private fun VideoTile(track: VideoTrack, egl: EglBase) {
    val context = LocalContext.current
    val renderer = remember {
        SurfaceViewRenderer(context).apply {
            init(egl.eglBaseContext, null)
            setScalingType(RendererCommon.ScalingType.SCALE_ASPECT_FILL)
        }
    }
    DisposableEffect(renderer) {
        track.addSink(renderer)
        onDispose {
            runCatching { track.removeSink(renderer) } // дорожка могла быть уже закрыта
            renderer.release()
        }
    }
    AndroidView(factory = { renderer }, modifier = Modifier.fillMaxSize())
}
