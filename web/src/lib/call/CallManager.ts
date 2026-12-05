"use client";
import { collection, doc, getDoc, onSnapshot, query, where, type Unsubscribe } from "firebase/firestore";
import { useSyncExternalStore } from "react";
import { db } from "../firebase";
import { peerOf } from "../chatRepo";
import { playSound } from "../sound";
import { toast } from "../toast";
import { vibrate } from "../prefs";
import { FirestoreSignaling } from "./signaling";

// Те же ICE-серверы, что в WebRtcManager.kt
const ICE: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun2.l.google.com:19302", "stun:stun3.l.google.com:19302", "stun:stun4.l.google.com:19302"] },
  { urls: ["turn:openrelay.metered.ca:80", "turn:openrelay.metered.ca:443", "turn:openrelay.metered.ca:443?transport=tcp"], username: "openrelayproject", credential: "openrelayproject" },
];
const FRESH_MS = 45_000;

export type CallType = "AUDIO" | "VIDEO";
export interface CallState {
  active: boolean; showIncoming: boolean; callType: CallType; chatId: string | null; peerId: string; peerName: string; peerAvatar: string | null;
  connection: string; duration: number; ping: number; videoOn: boolean; audioOn: boolean; minimized: boolean; endReason: string | null;
  remoteStream: MediaStream | null; localStream: MediaStream | null; remoteSpeaking: boolean; localSpeaking: boolean;
}
const IDLE: CallState = { active: false, showIncoming: false, callType: "VIDEO", chatId: null, peerId: "", peerName: "", peerAvatar: null, connection: "new", duration: 0, ping: 0,
  videoOn: true, audioOn: true, minimized: false, endReason: null, remoteStream: null, localStream: null, remoteSpeaking: false, localSpeaking: false };

class CallManager {
  private s: CallState = IDLE; private subs = new Set<() => void>();
  private me = ""; private unsubIncoming: Unsubscribe | null = null;
  private pc: RTCPeerConnection | null = null; private sig: FirestoreSignaling | null = null;
  private pendingOffer: string | null = null; private pendingCands: RTCIceCandidateInit[] = []; private remoteSet = false;
  private facing: "user" | "environment" = "user";
  private timers: ReturnType<typeof setInterval>[] = []; private ring: { stop: () => void } | null = null; private outTimeout: ReturnType<typeof setTimeout> | null = null;
  private audioCtx: AudioContext | null = null;

  getState = () => this.s;
  subscribe = (cb: () => void) => { this.subs.add(cb); return () => void this.subs.delete(cb); };
  private set(p: Partial<CallState>) { this.s = { ...this.s, ...p }; this.subs.forEach((f) => f()); }

  /** Слушатель входящих: calls где recipientId == я, только свежие (до 45 с) */
  init(username: string) {
    if (this.me === username) return;
    this.me = username; this.unsubIncoming?.();
    this.unsubIncoming = onSnapshot(query(collection(db, "calls"), where("recipientId", "==", username)), (snap) => {
      const t = (d: any) => d.data().serverTimestamp?.toMillis?.() ?? d.data().timestamp ?? 0;
      const d = [...snap.docs].sort((a, b) => t(b) - t(a))[0];
      if (!d || this.s.active || Date.now() - t(d) >= FRESH_MS) return;
      const data = d.data();
      if (data.offer?.sdp && data.offer.from !== this.me) void this.startIncoming(d.id, data.offer.sdp, data.sessionId ?? null, data.offer.from, (data.callType as CallType) ?? "VIDEO");
    }, () => {});
  }
  dispose() { this.unsubIncoming?.(); this.unsubIncoming = null; this.me = ""; }

  private async loadPeer(peerId: string) {
    try { const u = await getDoc(doc(db, "users", peerId)); this.set({ peerName: u.data()?.name ?? peerId, peerAvatar: u.data()?.avatarUrl ?? null }); } catch {}
  }
  private makeSignaling(chatId: string, sessionId: string | null) {
    const sig = new FirestoreSignaling(chatId, this.me, sessionId);
    sig.onAnswer = (sdp) => void this.applyRemote({ type: "answer", sdp });
    sig.onOffer = (sdp) => { this.pendingOffer = sdp; };
    sig.onCandidate = (c) => this.addCandidate(c);
    sig.onCallEnded = () => this.hangup();
    this.sig = sig; return sig;
  }

  private async startIncoming(chatId: string, sdp: string, sessionId: string | null, from: string, type: CallType) {
    this.pendingOffer = sdp;
    this.set({ ...IDLE, active: true, showIncoming: true, chatId, callType: type, peerId: from, peerName: from, videoOn: type === "VIDEO" });
    void this.loadPeer(from);
    this.makeSignaling(chatId, sessionId);
    this.startRinging();
  }

  async startOutgoing(chatId: string, type: CallType) {
    if (this.s.active || !this.me) return;
    let peer = peerOf(chatId, this.me);
    if (!peer) { try { peer = ((await getDoc(doc(db, "chats", chatId))).data()?.participants as string[] ?? []).find((p) => p !== this.me) ?? ""; } catch {} }
    if (!peer) { toast("Не удалось определить собеседника"); return; }
    this.set({ ...IDLE, active: true, chatId, callType: type, peerId: peer, peerName: peer, videoOn: type === "VIDEO", connection: "calling" });
    void this.loadPeer(peer);
    const sessionId = crypto.randomUUID();
    const sig = this.makeSignaling(chatId, sessionId);
    try {
      const stream = await this.getMedia(type === "VIDEO");
      this.set({ localStream: stream });
      const pc = this.createPc(stream);
      const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
      await sig.sendOffer(offer.sdp ?? "", type, peer);
      this.listenStats();
      this.outTimeout = setTimeout(() => { if (this.s.active && this.s.connection !== "connected") { this.s = { ...this.s, endReason: "Нет ответа" }; this.hangup(); } }, FRESH_MS);
    } catch (e: any) { toast(e?.name === "NotAllowedError" ? "Нужен доступ к микрофону и камере" : "Не удалось начать звонок"); this.hangup(); }
  }

  async accept() {
    if (!this.s.showIncoming || !this.pendingOffer) return;
    vibrate(20); this.stopRinging(); this.set({ showIncoming: false });
    try {
      const stream = await this.getMedia(this.s.callType === "VIDEO"); this.set({ localStream: stream });
      const pc = this.createPc(stream);
      await this.applyRemote({ type: "offer", sdp: this.pendingOffer });
      const answer = await pc.createAnswer(); await pc.setLocalDescription(answer);
      await this.sig?.sendAnswer(answer.sdp ?? ""); this.pendingOffer = null; this.listenStats();
    } catch (e: any) { toast(e?.name === "NotAllowedError" ? "Нужен доступ к микрофону и камере" : "Не удалось ответить на звонок"); this.hangup(); }
  }
  reject() { vibrate(20); this.hangup(); }

  private getMedia(video: boolean) {
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: video ? { facingMode: this.facing, width: { ideal: 1280 }, height: { ideal: 720 } } : false });
  }
  private createPc(stream: MediaStream) {
    const pc = new RTCPeerConnection({ iceServers: ICE }); this.pc = pc; this.remoteSet = false; this.pendingCands = [];
    stream.getTracks().forEach((t) => pc.addTrack(t, stream));
    pc.onicecandidate = (e) => { if (e.candidate) void this.sig?.sendCandidate(e.candidate); };
    pc.ontrack = (e) => { const rs = this.s.remoteStream ?? new MediaStream(); if (!rs.getTracks().includes(e.track)) rs.addTrack(e.track); this.set({ remoteStream: rs }); this.watchSpeaking(rs, "remoteSpeaking"); };
    pc.oniceconnectionstatechange = () => {
      const st = pc.iceConnectionState; this.set({ connection: st });
      if (st === "connected" || st === "completed") { this.set({ endReason: null }); this.stopRinging(); if (this.outTimeout) clearTimeout(this.outTimeout); this.startTimer(); }
      else if (st === "disconnected") this.set({ endReason: "Disconnected" });
      else if (st === "failed") this.set({ endReason: "Failed" });
    };
    this.watchSpeaking(stream, "localSpeaking");
    return pc;
  }
  private async applyRemote(desc: RTCSessionDescriptionInit) {
    const pc = this.pc; if (!pc) return;
    await pc.setRemoteDescription(desc); this.remoteSet = true;
    for (const c of this.pendingCands) await pc.addIceCandidate(c).catch(() => {}); this.pendingCands = [];
  }
  private addCandidate(c: RTCIceCandidateInit) { if (this.pc && this.remoteSet) void this.pc.addIceCandidate(c).catch(() => {}); else this.pendingCands.push(c); }

  private startTimer() {
    if (this.timers.length) return; const t0 = Date.now();
    this.timers.push(setInterval(() => this.set({ duration: Math.floor((Date.now() - t0) / 1000) }), 1000));
  }
  private listenStats() {
    this.timers.push(setInterval(async () => {
      try { const r = await this.pc?.getStats(); let rtt = 0; r?.forEach((x: any) => { if (x.type === "candidate-pair" && x.state === "succeeded" && x.currentRoundTripTime) rtt = Math.round(x.currentRoundTripTime * 1000); }); if (rtt) this.set({ ping: rtt }); } catch {}
    }, 2000));
  }
  /** Реальный индикатор «говорит» по уровню звука (в Android он симулируется случайно) */
  private watchSpeaking(stream: MediaStream, key: "remoteSpeaking" | "localSpeaking") {
    if (!stream.getAudioTracks().length) return;
    try {
      this.audioCtx ??= new (window.AudioContext || (window as any).webkitAudioContext)();
      const an = this.audioCtx.createAnalyser(); an.fftSize = 256; this.audioCtx.createMediaStreamSource(stream).connect(an); const buf = new Uint8Array(an.fftSize);
      this.timers.push(setInterval(() => { an.getByteTimeDomainData(buf); let mx = 0; for (const v of buf) mx = Math.max(mx, Math.abs(v - 128)); const on = key === "localSpeaking" && !this.s.audioOn ? false : mx > 14; if (this.s[key] !== on) this.set({ [key]: on } as Partial<CallState>); }, 200));
    } catch {}
  }

  toggleAudio() { const on = !this.s.audioOn; this.s.localStream?.getAudioTracks().forEach((t) => (t.enabled = on)); this.set({ audioOn: on }); }
  toggleVideo() { const on = !this.s.videoOn; this.s.localStream?.getVideoTracks().forEach((t) => (t.enabled = on)); this.set({ videoOn: on }); }
  async flipCamera() {
    if (!this.s.localStream?.getVideoTracks().length || !this.pc) { toast("Камера выключена в этом звонке"); return; }
    this.facing = this.facing === "user" ? "environment" : "user";
    try {
      const next = await navigator.mediaDevices.getUserMedia({ video: { facingMode: this.facing, width: { ideal: 1280 }, height: { ideal: 720 } } });
      const track = next.getVideoTracks()[0]; track.enabled = this.s.videoOn;
      await this.pc.getSenders().find((x) => x.track?.kind === "video")?.replaceTrack(track);
      this.s.localStream.getVideoTracks().forEach((t) => { t.stop(); this.s.localStream!.removeTrack(t); }); this.s.localStream.addTrack(track);
      this.set({ localStream: new MediaStream(this.s.localStream.getTracks()) });
    } catch { this.facing = this.facing === "user" ? "environment" : "user"; toast("Не удалось переключить камеру"); }
  }
  toggleMinimize() { this.set({ minimized: !this.s.minimized }); }

  hangup() {
    if (this.outTimeout) clearTimeout(this.outTimeout);
    const wasActive = this.s.active; const reason = this.s.endReason && this.s.endReason !== "Disconnected" && this.s.endReason !== "Failed" ? this.s.endReason : wasActive ? "Call ended" : null;
    vibrate(20); if (wasActive) playSound("beep"); this.stopRinging();
    this.timers.forEach(clearInterval); this.timers = [];
    this.pc?.getSenders().forEach((x) => x.track?.stop()); this.pc?.close(); this.pc = null;
    this.s.localStream?.getTracks().forEach((t) => t.stop());
    this.sig?.dispose(); void this.sig?.clear(); this.sig = null; this.pendingOffer = null; this.pendingCands = []; this.remoteSet = false;
    void this.audioCtx?.close(); this.audioCtx = null;
    this.set({ ...IDLE, endReason: reason });
    setTimeout(() => { if (!this.s.active) this.set({ endReason: null }); }, 3000);
  }

  // --- рингтон (синтез: 2 тона, 1 с звонок / 2 с тишина) и вибрация ---
  private startRinging() {
    this.stopRinging();
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)(); const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination);
      [440, 480].forEach((f) => { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(gain); o.start(); });
      const cycle = () => { const t = ctx.currentTime; gain.gain.setValueAtTime(0.15, t); gain.gain.setValueAtTime(0, t + 1); };
      cycle(); const iv = setInterval(cycle, 3000);
      const vib = setInterval(() => navigator.vibrate?.([400, 200, 400]), 3000); navigator.vibrate?.([400, 200, 400]);
      this.ring = { stop: () => { clearInterval(iv); clearInterval(vib); navigator.vibrate?.(0); void ctx.close(); } };
    } catch {}
  }
  private stopRinging() { this.ring?.stop(); this.ring = null; }
}
export const callManager = new CallManager();
export const useCall = (): CallState => useSyncExternalStore(callManager.subscribe, callManager.getState, () => IDLE);
