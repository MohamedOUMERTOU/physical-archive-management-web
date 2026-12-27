import { FormEvent, ReactNode, useState } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { ErrorBox } from "./states";

/**
 * Dialog mounted by its parent while it is open. Closes on Escape or a click outside, unless `locked`
 * (work in progress). Keyboard focus stays inside and goes back where it was on closing.
 */
export function Modal({ title, intro, onClose, locked = false, className, children }: {
  title: string; intro?: ReactNode; onClose: () => void; locked?: boolean; className?: string; children: ReactNode;
}) {
  // Radix only gives the focus back to a <DialogTrigger>, which these dialogs do not have: remember what opened this one.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !locked) onClose(); }}>
      <DialogContent showCloseButton={false} className={className} {...(intro ? {} : { "aria-describedby": undefined })}
        onCloseAutoFocus={() => { if (opener?.isConnected) opener.focus(); }}
        // Closing a toast shown above the dialog must not close the dialog. The toast itself is matched, not its
        // container: by the time this runs, the click may already have taken the toast off the page.
        onInteractOutside={(e) => { if ((e.detail.originalEvent.target as Element | null)?.closest?.(".toast")) e.preventDefault(); }}>
        <DialogTitle className={intro ? "mb-1" : "mb-4"}>{title}</DialogTitle>
        {intro && <DialogDescription className="mb-4 text-[13px] leading-normal">{intro}</DialogDescription>}
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function ModalFooter({ className, children }: { className?: string; children: ReactNode }) {
  return <DialogFooter className={cn("mt-5 flex-row flex-wrap justify-end", className)}>{children}</DialogFooter>;
}

/** Dialog with a form: calls onSubmit, shows the API's refusal message if it fails, closes on success. */
export function FormModal({ title, intro, submitLabel, onClose, onSubmit, children }: {
  title: string; intro?: ReactNode; submitLabel: string; danger?: boolean;
  onClose: () => void; onSubmit: () => Promise<void>; children?: ReactNode;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try { await onSubmit(); onClose(); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={title} intro={intro} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="flex flex-col gap-3.5">{children}</div>
        {error && <div className="mt-3.5"><ErrorBox error={error} /></div>}
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
          <Button type="submit" disabled={busy}>{busy ? "…" : submitLabel}</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
