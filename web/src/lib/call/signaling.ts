import { addDoc, collection, deleteDoc, doc, getDocs, onSnapshot, serverTimestamp, setDoc, updateDoc, writeBatch, type Unsubscribe } from "firebase/firestore";
import { db } from "../firebase";

/** Порт FirestoreSignalingClient: calls/{chatId} {offer, answer, sessionId, recipientId, callType} + calls/{chatId}/candidates */
export class FirestoreSignaling {
  onOffer?: (sdp: string) => void; onAnswer?: (sdp: string) => void; onCandidate?: (c: RTCIceCandidateInit) => void; onCallEnded?: () => void;
  private created = false; private offerHandled = false; private answerHandled = false; private unsubs: Unsubscribe[] = [];
  constructor(private callId: string, private me: string, private sessionId: string | null = null) { this.listen(); }
  private same(d: any, key: string) { return !this.sessionId || d?.[key] === this.sessionId; }
  private listen() {
    const ref = doc(db, "calls", this.callId);
    this.unsubs.push(onSnapshot(ref, (snap) => {
      if (!snap.exists()) { if (this.created) this.onCallEnded?.(); return; } // документ был и пропал — собеседник положил трубку
      const d = snap.data();
      if (this.same(d, "sessionId")) this.created = true; else return;
      if (!this.offerHandled && d.offer?.sdp && d.offer.from !== this.me) { this.offerHandled = true; this.onOffer?.(d.offer.sdp); }
      if (!this.answerHandled && d.answer?.sdp && d.answer.from !== this.me) { this.answerHandled = true; this.onAnswer?.(d.answer.sdp); }
    }, () => {}));
    this.unsubs.push(onSnapshot(collection(ref, "candidates"), (snap) => {
      snap.docChanges().filter((c) => c.type === "added").forEach((c) => {
        const d = c.doc.data();
        if (d.from !== this.me && this.same(d, "session") && d.sdp) this.onCandidate?.({ candidate: d.sdp, sdpMid: d.sdpMid ?? "", sdpMLineIndex: d.sdpMLineIndex ?? 0 });
      });
    }, () => {}));
  }
  sendOffer(sdp: string, callType: string, recipientId: string) {
    return setDoc(doc(db, "calls", this.callId), { offer: { sdp, from: this.me, to: recipientId }, sessionId: this.sessionId, timestamp: Date.now(), serverTimestamp: serverTimestamp(), recipientId, callType });
  }
  sendAnswer(sdp: string) { return updateDoc(doc(db, "calls", this.callId), { answer: { sdp, from: this.me } }); }
  sendCandidate(c: RTCIceCandidate) {
    return addDoc(collection(doc(db, "calls", this.callId), "candidates"), { sdpMid: c.sdpMid ?? "", sdpMLineIndex: c.sdpMLineIndex ?? 0, sdp: c.candidate, from: this.me, session: this.sessionId });
  }
  dispose() { this.unsubs.forEach((u) => u()); this.unsubs = []; }
  async clear() {
    const ref = doc(db, "calls", this.callId);
    try { const s = await getDocs(collection(ref, "candidates")); const b = writeBatch(db); s.docs.forEach((d) => b.delete(d.ref)); await b.commit(); } catch {}
    try { await deleteDoc(ref); } catch {}
  }
}
