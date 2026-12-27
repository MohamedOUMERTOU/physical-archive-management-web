import { useRef } from "react";
import { Link } from "react-router-dom";
import { cn } from "cn";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Icon, IconName } from "./icon";

export type Action = {
  label: string; icon: IconName;
  /** Text colour class of the icon; grey when not given. */
  iconClass?: string;
  onSelect?: () => void;
  /** Makes the action a link instead. */
  to?: string; newTab?: boolean;
  /** Draws a line above, to set the action apart. */
  separated?: boolean;
};

/** Three-dots button that opens a list of actions. Falsy entries are skipped, so conditions can be written inline. */
export function ActionMenu({ label, actions, className }: { label: string; actions: (Action | false | null | undefined)[]; className?: string }) {
  const cls = "min-h-10 cursor-pointer gap-3 px-3 text-sm text-foreground no-underline hover:text-foreground";
  // Run once the list has closed and the focus is back on the button: a dialog opened by the action then returns it there.
  const chosen = useRef<(() => void) | undefined>(undefined);
  const run = () => { const action = chosen.current; chosen.current = undefined; if (action) setTimeout(action); };
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={label} title={label}
          className={cn("inline-flex size-10 flex-none items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground data-[state=open]:bg-secondary data-[state=open]:text-foreground", className)}>
          <Icon name="more" size={22} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 rounded-xl p-1.5 shadow-xl" onCloseAutoFocus={run}>
        {actions.filter((a) => !!a).map((a) => {
          const inside = <><Icon name={a.icon} size={18} className={a.iconClass ?? "text-muted-foreground"} />{a.label}</>;
          return [
            a.separated && <DropdownMenuSeparator key={a.label + "-line"} />,
            a.to
              ? <DropdownMenuItem key={a.label} asChild className={cls}><Link to={a.to} target={a.newTab ? "_blank" : undefined}>{inside}</Link></DropdownMenuItem>
              : <DropdownMenuItem key={a.label} className={cls} onSelect={() => { chosen.current = a.onSelect; }}>{inside}</DropdownMenuItem>,
          ];
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
