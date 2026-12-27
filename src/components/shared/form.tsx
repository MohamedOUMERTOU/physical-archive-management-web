import { ReactNode, useId } from "react";
import { cn } from "cn";
import { Switch as SwitchControl } from "@/components/ui/switch";

/** A label above its control. The control goes inside, so no id is needed to link them. */
export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label data-slot="field" className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-[13px] text-muted-foreground">{label}</span>{children}
    </label>
  );
}

/** On/off switch that says its state in words ("Obligatoire" / "Facultative"). The words are clickable too. */
export function Switch({ on, onToggle, label, onText, offText }: { on: boolean; onToggle: () => void; label: string; onText: string; offText: string }) {
  const id = useId();
  return (
    <span data-slot="labelled-switch" className="inline-flex h-11 items-center gap-2 px-1 text-[13px] text-secondary-foreground">
      <SwitchControl id={id} checked={on} onCheckedChange={onToggle} aria-label={label} />
      <label htmlFor={id} className="flex h-full cursor-pointer items-center">{on ? onText : offText}</label>
    </span>
  );
}
