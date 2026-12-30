package com.RIKAPLAY.zhirpem_app.webrtc

import android.content.Context
import android.media.AudioManager
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import androidx.compose.runtime.*
import com.google.firebase.firestore.DocumentChange
import com.google.firebase.firestore.FieldPath
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import org.webrtc.*
import org.webrtc.audio.JavaAudioDeviceModule
import java.util.UUID

/** Без медиасервера каждый шлёт поток всем остальным, поэтому участников не больше шести */
const val GROUP_CALL_MAX = 6
private const val STALE_MS = 45_000L
private const val HEARTBEAT_MS = 15_000L

/** Участники звонка из документа group_calls/{chatId}: ник -> id сессии (только живые) */
fun activeCallMembers(data: Map<String, Any>?): Map<String, String> {
    val now = System.currentTimeMillis()
    return (data?.get("members") as? Map<*, *>).orEmpty().mapNotNull { (k, v) ->
        val m = v as? Map<*, *> ?: return@mapNotNull null
        val t = (m["t"] as? Number)?.toLong() ?: 0L
        if (now - t > STALE_MS) null else (k as String) to (m["s"] as? String ?: "")
    }.toMap()
}

/** Групповой звонок (mesh). Протокол совпадает с веб-версией (groupCall.ts) */
object GroupCall {
    class Peer(val name: String, val session: String) {
        lateinit var pc: PeerConnection
        var video by mutableStateOf<VideoTrack?>(null)
        var remoteSet = false
        val pending = mutableListOf<IceCandidate>()
    }

    var chatId by mutableStateOf<String?>(null)
        private set
    var muted by mutableStateOf(false)
        private set
    var cameraOn by mutableStateOf(false)
        private set
    var localVideo by mutableStateOf<VideoTrack?>(null)
        private set
    val peers = mutableStateMapOf<String, Peer>()
    var egl: EglBase? = null
        private set

    private val main = Handler(Looper.getMainLooper())
    private val iceServers = listOf(
        PeerConnection.IceServer.builder("stun:stun.l.google.com:19302").createIceServer(),
        PeerConnection.IceServer.builder(
            listOf("turn:openrelay.metered.ca:80", "turn:openrelay.metered.ca:443", "turn:openrelay.metered.ca:443?transport=tcp")
        ).setUsername("openrelayproject").setPassword("openrelayproject").createIceServer()
    )
    private var app: Context? = null
    private var me = ""
    private var session = ""
    private var factory: PeerConnectionFactory? = null
    private var audio: AudioTrack? = null
    private var audioSource: AudioSource? = null
    private var videoSource: VideoSource? = null
    private var capturer: CameraVideoCapturer? = null
    private var helper: SurfaceTextureHelper? = null
    private val listeners = mutableListOf<ListenerRegistration>()

    private fun room(id: String) = FirebaseFirestore.getInstance().collection("group_calls").document(id)

    private val heartbeat = object : Runnable {
        override fun run() {
            val id = chatId ?: return
            room(id).update(FieldPath.of("members", me, "t"), System.currentTimeMillis())
            main.postDelayed(this, HEARTBEAT_MS)
        }
    }

    /** onStarted вызывается только у того, кто начал звонок (в нём ещё никого не было) */
    fun join(context: Context, id: String, username: String, video: Boolean, onStarted: () -> Unit) {
        if (chatId != null) return
        val ctx = context.applicationContext
        app = ctx
        me = username
        session = UUID.randomUUID().toString()
        val ref = room(id)
        FirebaseFirestore.getInstance().runTransaction { t ->
            val data = t.get(ref).data
            val others = activeCallMembers(data).keys - username
            check(others.size < GROUP_CALL_MAX)
            val members = (data?.get("members") as? Map<*, *>).orEmpty()
                .filterKeys { it in others }.toMutableMap<Any?, Any?>()
            members[username] = mapOf("s" to session, "t" to System.currentTimeMillis())
            t.set(ref, mapOf("members" to members))
            others.isEmpty()
        }.addOnSuccessListener { first ->
            chatId = id
            try {
                startMedia(ctx, video)
                CallService.start(ctx, video)
                listen(id)
                main.postDelayed(heartbeat, HEARTBEAT_MS)
                if (first) onStarted()
            } catch (e: Exception) {
                e.printStackTrace()
                leave()
            }
        }.addOnFailureListener {
            Toast.makeText(ctx, "Не удалось войти. В звонке максимум $GROUP_CALL_MAX человек", Toast.LENGTH_LONG).show()
        }
    }

    private fun startMedia(ctx: Context, video: Boolean) {
        val base = EglBase.create().also { egl = it }
        runCatching {
            PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions.builder(ctx).createInitializationOptions())
        }
        val f = PeerConnectionFactory.builder()
            .setVideoEncoderFactory(DefaultVideoEncoderFactory(base.eglBaseContext, true, true))
            .setVideoDecoderFactory(DefaultVideoDecoderFactory(base.eglBaseContext))
            .setAudioDeviceModule(
                JavaAudioDeviceModule.builder(ctx).setUseHardwareAcousticEchoCanceler(true).setUseHardwareNoiseSuppressor(true).createAudioDeviceModule()
            )
            .createPeerConnectionFactory()
        factory = f
        audioSource = f.createAudioSource(MediaConstraints())
        audio = f.createAudioTrack("GA", audioSource)
        muted = false
        cameraOn = false
        if (video && hasCameraPermission(ctx)) {
            val enumerator = Camera2Enumerator(ctx)
            val device = enumerator.deviceNames.firstOrNull { enumerator.isFrontFacing(it) } ?: enumerator.deviceNames.firstOrNull()
            val cam = device?.let { enumerator.createCapturer(it, null) }
            if (cam != null) {
                val source = f.createVideoSource(false)
                helper = SurfaceTextureHelper.create("GroupCap", base.eglBaseContext)
                cam.initialize(helper, ctx, source.capturerObserver)
                // Несколько потоков сразу: снимаем в небольшом разрешении, чтобы телефон и сеть справлялись
                cam.startCapture(640, 480, 24)
                capturer = cam
                videoSource = source
                localVideo = f.createVideoTrack("GV", source)
                cameraOn = true
            }
        }
        (ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager).apply {
            mode = AudioManager.MODE_IN_COMMUNICATION
            @Suppress("DEPRECATION")
            isSpeakerphoneOn = true
        }
    }

    private fun hasCameraPermission(ctx: Context) =
        ctx.checkSelfPermission(android.Manifest.permission.CAMERA) == android.content.pm.PackageManager.PERMISSION_GRANTED

    private fun listen(id: String) {
        listeners += room(id).addSnapshotListener { snap, _ ->
            if (snap == null || chatId != id) return@addSnapshotListener
            val members = activeCallMembers(snap.data) - me
            peers.values.filter { members[it.name] != it.session }.forEach { drop(it.name) }
            members.forEach { (name, s) -> if (name !in peers) connect(name, s, offer = me < name) }
        }
        listeners += room(id).collection("signals").whereEqualTo("to", me).addSnapshotListener { snap, _ ->
            if (chatId != id) return@addSnapshotListener
            snap?.documentChanges?.filter { it.type == DocumentChange.Type.ADDED }?.forEach { change ->
                val d = change.document
                if (d.getString("toS") == session) handle(d.data)
                d.reference.delete()
            }
        }
    }

    private fun send(peer: Peer, data: Map<String, Any?>) {
        val id = chatId ?: return
        room(id).collection("signals").add(data + mapOf("from" to me, "fromS" to session, "to" to peer.name, "toS" to peer.session))
    }

    private fun connect(name: String, peerSession: String, offer: Boolean): Peer? {
        val f = factory ?: return null
        val peer = Peer(name, peerSession)
        val config = PeerConnection.RTCConfiguration(iceServers).apply { sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN }
        peer.pc = f.createPeerConnection(config, object : PeerConnection.Observer {
            override fun onIceCandidate(c: IceCandidate) {
                main.post { send(peer, mapOf("type" to "ice", "sdp" to c.sdp, "mid" to c.sdpMid, "line" to c.sdpMLineIndex)) }
            }
            override fun onTrack(transceiver: RtpTransceiver) {
                val track = transceiver.receiver.track()
                if (track is VideoTrack) main.post { peer.video = track }
            }
            override fun onSignalingChange(state: PeerConnection.SignalingState?) {}
            override fun onIceConnectionChange(state: PeerConnection.IceConnectionState?) {}
            override fun onIceConnectionReceivingChange(receiving: Boolean) {}
            override fun onIceGatheringChange(state: PeerConnection.IceGatheringState?) {}
            override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>?) {}
            override fun onAddStream(stream: MediaStream?) {}
            override fun onRemoveStream(stream: MediaStream?) {}
            override fun onDataChannel(channel: DataChannel?) {}
            override fun onRenegotiationNeeded() {}
            override fun onAddTrack(receiver: RtpReceiver?, streams: Array<out MediaStream>?) {}
        }) ?: return null
        audio?.let { peer.pc.addTrack(it, listOf("s")) }
        localVideo?.let { peer.pc.addTrack(it, listOf("s")) }
        // Без своей камеры всё равно принимаем чужое видео
        if (offer && localVideo == null) {
            peer.pc.addTransceiver(
                MediaStreamTrack.MediaType.MEDIA_TYPE_VIDEO,
                RtpTransceiver.RtpTransceiverInit(RtpTransceiver.RtpTransceiverDirection.RECV_ONLY)
            )
        }
        peers[name] = peer
        if (offer) describe(peer, isOffer = true)
        return peer
    }

    private fun describe(peer: Peer, isOffer: Boolean) {
        val observer = object : SimpleSdp() {
            override fun onCreateSuccess(sdp: SessionDescription) {
                main.post {
                    if (peers[peer.name] !== peer) return@post
                    peer.pc.setLocalDescription(SimpleSdp(), sdp)
                    send(peer, mapOf("type" to if (isOffer) "offer" else "answer", "sdp" to sdp.description))
                }
            }
        }
        if (isOffer) peer.pc.createOffer(observer, MediaConstraints()) else peer.pc.createAnswer(observer, MediaConstraints())
    }

    private fun handle(d: Map<String, Any>) {
        val from = d["from"] as? String ?: return
        val fromSession = d["fromS"] as? String ?: return
        val sdp = d["sdp"] as? String ?: return
        var peer = peers[from]
        if (peer == null || peer.session != fromSession) {
            drop(from)
            peer = connect(from, fromSession, offer = false) ?: return
        }
        val target = peer
        if (d["type"] == "ice") {
            val c = IceCandidate(d["mid"] as? String, (d["line"] as? Number)?.toInt() ?: 0, sdp)
            if (target.remoteSet) target.pc.addIceCandidate(c) else target.pending += c
            return
        }
        val type = if (d["type"] == "offer") SessionDescription.Type.OFFER else SessionDescription.Type.ANSWER
        target.pc.setRemoteDescription(object : SimpleSdp() {
            override fun onSetSuccess() {
                main.post {
                    if (peers[target.name] !== target) return@post
                    target.remoteSet = true
                    target.pending.forEach { target.pc.addIceCandidate(it) }
                    target.pending.clear()
                    if (type == SessionDescription.Type.OFFER) describe(target, isOffer = false)
                }
            }
        }, SessionDescription(type, sdp))
    }

    private fun drop(name: String) {
        val peer = peers.remove(name) ?: return
        peer.video = null
        runCatching { peer.pc.dispose() }
    }

    fun toggleMute() {
        muted = !muted
        audio?.setEnabled(!muted)
    }

    fun toggleCamera() {
        val track = localVideo ?: return
        cameraOn = !cameraOn
        track.setEnabled(cameraOn)
    }

    fun switchCamera() {
        capturer?.switchCamera(null)
    }

    fun leave() {
        val id = chatId ?: return
        chatId = null
        main.removeCallbacks(heartbeat)
        listeners.forEach { it.remove() }
        listeners.clear()
        peers.keys.toList().forEach { drop(it) }
        val ref = room(id)
        val name = me
        FirebaseFirestore.getInstance().runTransaction { t ->
            val data = t.get(ref).data ?: return@runTransaction false
            val rest = (data["members"] as? Map<*, *>).orEmpty().filterKeys { it != name }
            if (rest.isEmpty()) t.delete(ref) else t.set(ref, mapOf("members" to rest))
            true
        }
        localVideo = null
        runCatching { capturer?.stopCapture() }
        capturer?.dispose(); capturer = null
        videoSource?.dispose(); videoSource = null
        helper?.dispose(); helper = null
        audio?.dispose(); audio = null
        audioSource?.dispose(); audioSource = null
        factory?.dispose(); factory = null
        // Рендереры на экране освобождаются после перерисовки, поэтому EGL закрываем чуть позже
        val old = egl
        egl = null
        main.postDelayed({ old?.release() }, 500)
        app?.let {
            (it.getSystemService(Context.AUDIO_SERVICE) as AudioManager).mode = AudioManager.MODE_NORMAL
            CallService.stop(it)
        }
    }
}

private open class SimpleSdp : SdpObserver {
    override fun onCreateSuccess(sdp: SessionDescription) {}
    override fun onSetSuccess() {}
    override fun onCreateFailure(error: String?) {}
    override fun onSetFailure(error: String?) {}
}
