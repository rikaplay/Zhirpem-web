"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { MAX_ACCOUNTS, getLinkedAccounts, removeAccount, switchToAccount } from "@/lib/accounts";
import { clearSession } from "@/lib/session";

/** Порт AccountSwitcherDialog: список привязанных аккаунтов (до 10), переключение, отвязка, добавление */
export function AccountSwitcher({ current, onDismiss }: { current: string; onDismiss: () => void }) {
  const [list, setList] = useState(getLinkedAccounts());
  const [toast, setToast] = useState("");

  return (
    <Dialog title="Сменить аккаунт" onDismiss={onDismiss}
      actions={<Button variant="text" onClick={onDismiss}>Закрыть</Button>}>
      <p className="-mt-3 text-xs text-fg/60">{list.length}/{MAX_ACCOUNTS}</p>
      <div className="flex max-h-72 flex-col gap-1 overflow-y-auto no-scrollbar">
        {list.map((a) => (
          <div key={a.username} className="flex items-center gap-3 rounded-2xl p-2 hover:bg-fg/5">
            <button className="flex flex-1 items-center gap-3 text-left" disabled={a.username === current}
              onClick={() => { if (switchToAccount(a.username)) onDismiss(); }}>
              <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-primary/20 font-bold text-primary">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {a.avatarUrl ? <img src={a.avatarUrl} alt="" className="h-full w-full object-cover" /> : a.name.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="truncate font-medium">{a.name}</div>
                <div className="truncate text-xs text-fg/60">@{a.username}{a.username === current ? " · текущий" : ""}</div>
              </div>
            </button>
            {a.username !== current && (
              <button aria-label="Отвязать" className="p-2 text-fg/60" onClick={() => {
                removeAccount(a.username); setList(getLinkedAccounts()); setToast(`Аккаунт @${a.username} отвязан`);
              }}><Icon name="trash" size={20} /></button>
            )}
          </div>
        ))}
      </div>
      {toast && <p className="text-xs text-primary animate-fade-in">{toast}</p>}
      {list.length < MAX_ACCOUNTS && (
        <button className="flex items-center gap-3 rounded-2xl p-2 font-medium text-primary hover:bg-fg/5"
          onClick={() => { clearSession(); onDismiss(); }}>
          <span className="flex h-11 w-11 items-center justify-center rounded-full border border-primary/40"><Icon name="plus" size={22} /></span>
          Добавить аккаунт
        </button>
      )}
    </Dialog>
  );
}
