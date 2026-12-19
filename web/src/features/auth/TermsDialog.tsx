"use client";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { TERMS, TERMS_DATE } from "@/lib/terms";

export function TermsDialog({ onDismiss }: { onDismiss: () => void }) {
  return (
    <Dialog title="Соглашение" onDismiss={onDismiss} actions={<Button variant="text" onClick={onDismiss}>Закрыть</Button>}>
      <p className="text-xs text-fg/60">Редакция от {TERMS_DATE}</p>
      <div className="max-h-[55dvh] space-y-4 overflow-y-auto pr-1 text-sm leading-relaxed">
        {TERMS.map((s) => (
          <section key={s.title}>
            <h3 className="mb-1 font-bold">{s.title}</h3>
            {s.body.map((p, i) => <p key={i} className="mb-2 text-fg/85">{p}</p>)}
          </section>
        ))}
      </div>
    </Dialog>
  );
}
