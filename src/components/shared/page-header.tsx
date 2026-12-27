import { ReactNode } from "react";

/** Top of a page: small line above, title, and the page's main actions on the right (below on small screens). */
export function PageHeader({ eyebrow, title, actions }: { eyebrow?: ReactNode; title: ReactNode; actions?: ReactNode }) {
  return (
    <header data-slot="page-header" className="mb-[22px] flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p data-slot="page-eyebrow" className="text-[13px] text-muted-foreground">{eyebrow}</p>}
        <h1 data-slot="page-title" className="mt-1 text-[30px] leading-tight font-semibold tracking-[-0.022em]">{title}</h1>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
