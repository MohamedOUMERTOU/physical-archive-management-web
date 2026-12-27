import { Link } from "react-router-dom";
import { cn } from "cn";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "../toast";
import { Icon, IconName } from "./icon";

const TONE = {
  add: "bg-green-50 text-green-700 hover:bg-green-700 focus-visible:bg-green-700",
  edit: "bg-orange-50 text-orange-700 hover:bg-orange-700 focus-visible:bg-orange-700",
  danger: "bg-rose-50 text-destructive hover:bg-destructive focus-visible:bg-destructive",
  info: "text-muted-foreground hover:bg-primary focus-visible:bg-primary",
} as const;

/** Square icon button with a tooltip on hover and keyboard focus. Renders a link when `to` is given.
 *  Add is green, edit orange, danger red, in both styles; info stays grey. The colour fills the button when pointed at. */
export function IconAction({ icon, tip, onClick, to, tone = "info", newTab = false }: {
  icon: IconName; tip: string; onClick?: () => void; to?: string; tone?: keyof typeof TONE; newTab?: boolean;
}) {
  const cls = cn("inline-flex size-9 flex-none items-center justify-center rounded-md transition-colors hover:text-white focus-visible:text-white", TONE[tone]);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {to
          ? <Link to={to} className={cls} aria-label={tip} target={newTab ? "_blank" : undefined}><Icon name={icon} size={18} /></Link>
          : <button type="button" className={cls} aria-label={tip} onClick={onClick}><Icon name={icon} size={18} /></button>}
      </TooltipTrigger>
      <TooltipContent sideOffset={4}>{tip}</TooltipContent>
    </Tooltip>
  );
}

/** A delete that is refused for now: faded red. Its tooltip says why, and so does a click (phones have no hover). */
export function IconActionBlocked({ icon, reason }: { icon: IconName; reason: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-disabled="true" aria-label={reason} onClick={() => toast(reason, "info")}
          className="inline-flex size-9 flex-none items-center justify-center rounded-md bg-rose-50 text-destructive opacity-45">
          <Icon name={icon} size={18} />
        </button>
      </TooltipTrigger>
      <TooltipContent sideOffset={4}>{reason}</TooltipContent>
    </Tooltip>
  );
}

/** Empty slot the size of an IconAction, so the icons of every row stay in the same columns. */
export const IconSlot = () => <span className="size-9 flex-none" aria-hidden="true" />;
