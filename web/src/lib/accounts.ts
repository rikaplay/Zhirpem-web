"use client";
import { saveSession, readSession } from "./session";

// Порт AccountSwitcherManager (до 10 аккаунтов)
export interface LinkedAccount { username: string; name: string; avatarUrl?: string | null }
const KEY = "linked_accounts";
export const MAX_ACCOUNTS = 10;

export function getLinkedAccounts(): LinkedAccount[] {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; }
}
function save(l: LinkedAccount[]) { localStorage.setItem(KEY, JSON.stringify(l.slice(0, MAX_ACCOUNTS))); }

export function addOrUpdateAccount(a: LinkedAccount) {
  if (!a.username || a.username === "anonymous") return;
  const l = getLinkedAccounts();
  const i = l.findIndex((x) => x.username === a.username);
  if (i !== -1) l[i] = a; else if (l.length < MAX_ACCOUNTS) l.push(a);
  save(l);
}
export const removeAccount = (u: string) => save(getLinkedAccounts().filter((a) => a.username !== u));
export function switchToAccount(username: string): boolean {
  const t = getLinkedAccounts().find((a) => a.username === username);
  if (!t) return false;
  const cur = readSession();
  saveSession({ username: t.username, name: t.name, blueBadge: cur?.username === t.username ? cur.blueBadge : false });
  return true;
}
