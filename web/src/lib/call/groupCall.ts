import { addDoc, collection, deleteDoc, doc, FieldPath, onSnapshot, query, runTransaction, updateDoc, where, type Unsubscribe } from "firebase/firestore";
import { db } from "../firebase";

// Групповой звонок (mesh). Протокол совпадает с Android (GroupCall.kt)
export const GROUP_CALL_MAX = 6;
const STALE_MS = 45_000, HEARTBEAT_MS = 15_000;
const ICE: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: ["turn:openrelay.metered.ca:80", "turn:openrelay.metered.ca:443", "turn:openrelay.metered.ca:443?transport=tcp"], username: "openrelayproject", credential: "openrelayproject" },
];

export const activeMembers = (data: any): Record<string, string> =>
  Object.fromEntries(Object.entries<any>(data?.members ?? {}).filter(([, v]) => Date.now() - (v?.t ?? 0) < STALE_MS).map(([k, v]) => [k, v.s ?? ""]));

interface Peer { session: string; pc: RTCPeerConnection; stream: MediaStream; pending: RTCIceCandidateInit[]; queue: Promise<unknown> }
export interface GroupCallState { chatId: string | null; local: MediaStream | null; peers: { name: string; stream: MediaStream }[]; muted: boolean; cameraOn: boolean }
const IDLE: GroupCallState = { chatId: null, local: null, peers: [], muted: false, cameraOn: false };

class GroupCallManager {
  state = IDLE;
  private listeners = new Set<() => void>(); private peers = new Map<string, Peer>(); private unsubs: Unsubscribe[] = [];
  private me = ""; private session = ""; private timer?: ReturnType<typeof setInterval>; private joining = false;
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  snapshot = () => this.state;
  private set(patch: Partial<GroupCallState>) {
    this.state = { ...this.state, ...patch, peers: Array.from(this.peers, ([name, p]) => ({ name, stream: p.stream })) };
    this.listeners.forEach((f) => f());
  }

  /** Возвращает true, если звонок начат нами (до этого в нём никого не было) */
  async join(chatId: string, me: string, video: boolean): Promise<boolean> {
    if (this.state.chatId || this.joining) return false;
    this.joining = true;
    let local: MediaStream | null = null;
    try {
      local = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: video ? { width: { ideal: 640 }, height: { ideal: 480 } } : false });
      this.me = me; this.session = crypto.randomUUID();
      const ref = doc(db, "group_calls", chatId);
      const first = await runTransaction(db, async (t) => {
        const data = (await t.get(ref)).data();
        const others = Object.keys(activeMembers(data)).filter((u) => u !== me);
        if (others.length >= GROUP_CALL_MAX) throw new Error(`В звонке максимум ${GROUP_CALL_MAX} человек`);
        const members = Object.fromEntries(others.map((u) => [u, data!.members[u]]));
        t.set(ref, { members: { ...members, [me]: { s: this.session, t: Date.now() } } });
        return others.length === 0;
      });
      this.set({ chatId, local, muted: false, cameraOn: video });
      this.listen(chatId);
      this.timer = setInterval(() => void updateDoc(ref, new FieldPath("members", me, "t"), Date.now()).catch(() => {}), HEARTBEAT_MS);
      window.addEventListener("pagehide", this.leave);
      return first;
    } catch (e) {
      local?.getTracks().forEach((t) => t.stop());
      throw e;
    } finally { this.joining = false; }
  }

  private listen(chatId: string) {
    const ref = doc(db, "group_calls", chatId);
    this.unsubs.push(onSnapshot(ref, (snap) => {
      const members = activeMembers(snap.data()); delete members[this.me];
      this.peers.forEach((p, name) => { if (members[name] !== p.session) this.drop(name); });
      Object.entries(members).forEach(([name, s]) => { if (!this.peers.has(name)) this.connect(name, s, this.me < name); });
      this.set({});
    }));
    this.unsubs.push(onSnapshot(query(collection(ref, "signals"), where("to", "==", this.me)), (snap) => {
      snap.docChanges().filter((c) => c.type === "added").forEach((c) => {
        const d = c.doc.data();
        if (d.toS === this.session) this.handle(d);
        void deleteDoc(c.doc.ref).catch(() => {});
      });
    }));
  }

  private send(name: string, p: Peer, data: Record<string, any>) {
    const id = this.state.chatId; if (!id) return;
    void addDoc(collection(db, "group_calls", id, "signals"), { ...data, from: this.me, fromS: this.session, to: name, toS: p.session }).catch(() => {});
  }

  private connect(name: string, session: string, offer: boolean): Peer {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const p: Peer = { session, pc, stream: new MediaStream(), pending: [], queue: Promise.resolve() };
    this.peers.set(name, p);
    const local = this.state.local!;
    local.getTracks().forEach((t) => pc.addTrack(t, local));
    // Без своей камеры всё равно принимаем чужое видео
    if (offer && !local.getVideoTracks().length) pc.addTransceiver("video", { direction: "recvonly" });
    pc.ontrack = (e) => { p.stream = new MediaStream([...p.stream.getTracks(), e.track]); this.set({}); };
    pc.onicecandidate = (e) => { if (e.candidate) this.send(name, p, { type: "ice", sdp: e.candidate.candidate, mid: e.candidate.sdpMid ?? "", line: e.candidate.sdpMLineIndex ?? 0 }); };
    if (offer) p.queue = pc.createOffer().then(async (o) => { await pc.setLocalDescription(o); this.send(name, p, { type: "offer", sdp: o.sdp }); }).catch(console.error);
    return p;
  }

  private handle(d: any) {
    let p = this.peers.get(d.from);
    if (!p || p.session !== d.fromS) { this.drop(d.from); p = this.connect(d.from, d.fromS, false); }
    const peer = p;
    // Сигналы одного собеседника обрабатываются строго по очереди
    peer.queue = peer.queue.then(async () => {
      if (d.type === "ice") {
        const c = { candidate: d.sdp, sdpMid: d.mid, sdpMLineIndex: d.line };
        if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(c); else peer.pending.push(c);
        return;
      }
      await peer.pc.setRemoteDescription({ type: d.type, sdp: d.sdp });
      for (const c of peer.pending.splice(0)) await peer.pc.addIceCandidate(c);
      if (d.type === "offer") {
        const a = await peer.pc.createAnswer(); await peer.pc.setLocalDescription(a);
        this.send(d.from, peer, { type: "answer", sdp: a.sdp });
      }
    }).catch(console.error);
    this.set({});
  }

  private drop(name: string) { this.peers.get(name)?.pc.close(); this.peers.delete(name); }

  toggleMute = () => { const muted = !this.state.muted; this.state.local?.getAudioTracks().forEach((t) => (t.enabled = !muted)); this.set({ muted }); };
  toggleCamera = () => { const cameraOn = !this.state.cameraOn; this.state.local?.getVideoTracks().forEach((t) => (t.enabled = cameraOn)); this.set({ cameraOn }); };

  leave = () => {
    const id = this.state.chatId; if (!id) return;
    clearInterval(this.timer); window.removeEventListener("pagehide", this.leave);
    this.unsubs.forEach((u) => u()); this.unsubs = [];
    Array.from(this.peers.keys()).forEach((n) => this.drop(n));
    this.state.local?.getTracks().forEach((t) => t.stop());
    this.set(IDLE);
    const ref = doc(db, "group_calls", id); const me = this.me;
    void runTransaction(db, async (t) => {
      const members = { ...((await t.get(ref)).data()?.members ?? {}) }; delete members[me];
      if (Object.keys(members).length) t.set(ref, { members }); else t.delete(ref);
    }).catch(() => {});
  };
}
export const groupCall = new GroupCallManager();
