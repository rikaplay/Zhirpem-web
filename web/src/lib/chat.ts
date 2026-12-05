import { collection, doc, getDoc, getDocs, query, setDoc, where } from "firebase/firestore";
import { db } from "./firebase";

/** Порт openOrCreateChat: чат называется «userA_userB» (ники по алфавиту); старые чаты со случайным ID тоже открываются */
export async function openOrCreateChat(me: string, target: string): Promise<string> {
  const canonicalId = [me, target].sort().join("_");
  const ref = doc(db, "chats", canonicalId);
  if ((await getDoc(ref)).exists()) return canonicalId;
  const legacy = await getDocs(query(collection(db, "chats"), where("participants", "array-contains", me)));
  const found = legacy.docs.find((d) => { const p: string[] = d.data().participants ?? []; return p.includes(target) && (p.length === 2 || me === target); });
  if (found) return found.id;
  await setDoc(ref, { id: canonicalId, participants: [me, target], lastMessage: "", lastMessageTimestamp: Date.now() });
  return canonicalId;
}
