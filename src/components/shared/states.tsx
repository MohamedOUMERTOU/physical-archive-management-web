import { ReactNode } from "react";
import { cn } from "cn";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

/** Loading, empty, success and error: the four states of a screen or a block. */

const BLOCK = "px-[18px] py-7 text-center text-sm leading-relaxed text-muted-foreground";

export function Loading({ label = "Chargement…" }: { label?: string }) {
  return (
    <div data-slot="loading" role="status" className={cn(BLOCK, "flex items-center justify-center gap-2")}>
      <Spinner role={undefined} aria-label={undefined} aria-hidden="true" />{label}
    </div>
  );
}

/** Placeholder lines, for a list or table whose shape is known before its data. */
export function LoadingRows({ rows = 5 }: { rows?: number }) {
  return (
    <div data-slot="loading-rows" role="status" aria-label="Chargement" className="flex flex-col gap-3 p-[18px]">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-5 w-full" />)}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div data-slot="empty-state" className={BLOCK}>
      <div className="font-semibold text-foreground">{title}</div>
      {children && <div>{children}</div>}
      {action && <div className="mt-4 flex justify-center gap-2">{action}</div>}
    </div>
  );
}

/** The API's refusal or failure message. Renders nothing without an error. With `onRetry`, offers to try again. */
export function ErrorBox({ error, onRetry }: { error: string | null | undefined; onRetry?: () => void }) {
  if (!error) return null;
  return (
    <Alert variant="destructive" className="block">
      {error}
      {onRetry && <Button type="button" variant="outline" size="sm" className="mt-2 flex" onClick={onRetry}>Réessayer</Button>}
    </Alert>
  );
}

export function SuccessBox({ children }: { children: ReactNode }) {
  return <Alert variant="success" role="status" className="block">{children}</Alert>;
}
