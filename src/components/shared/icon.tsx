import { ReactNode } from "react";

/** 24px line icons. In the menu and the header each has its own colour, set by name in styles.css ("icon colours"). */
const ICONS = {
  dashboard: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  rooms: <><path d="M3 20h18M6 20V4h9v16M15 6h3v14" /><path d="M12 11.5v1" /></>,
  folders: <path d="M3 6h6l2 2h10v11H3z" />,
  scan: <path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 12h8" />,
  config: <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4" />,
  admin: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M17 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></>,
  destruction: <><path d="M7 11V3h7l3 3v5" /><rect x="3" y="11" width="18" height="4.5" rx="1" /><path d="M7 18.5V21M10.3 18.5V21M13.7 18.5V21M17 18.5V21" /></>,
  incident: <path d="M12 4l9 16H3zM12 10v4M12 17v.5" />,
  check: <path d="M9 4h6v3H9zM6 6h12v15H6zM9 12l2 2 4-4" />,
  plan: <><path d="M5 4h5v5H5zM14 15h5v5h-5zM5 15h5v5H5z" /><path d="M7.5 9v6M10 17.5h4M7.5 12h9v3" /></>,
  structure: <><rect x="4" y="3" width="16" height="18" rx="1.5" /><path d="M12 3v18M10 11v2M14 11v2" /></>,
  logout: <><path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" /><path d="M15 17l5-5-5-5M20 12H9" /></>,
  collapse: <path d="M15 6l-6 6 6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  edit: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>,
  trash: <><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /><path d="M10 11v6M14 11v6" /></>,
  floorplan: <><rect x="3" y="4" width="18" height="16" rx="1" /><path d="M3 10h6M13 4v6M9 14h3v6M16 14h5" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></>,
  bell: <><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  printer: <><path d="M7 9V3h10v6" /><rect x="3" y="9" width="18" height="8" rx="1.5" /><path d="M7 14h10v7H7z" /></>,
  upload: <><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" /><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" /></>,
  download: <><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" /><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" /></>,
  box: <><path d="M3 8l9-4 9 4v9l-9 4-9-4z" /><path d="M3 8l9 4 9-4M12 12v9" /></>,
  more: <path d="M12 5v.01M12 12v.01M12 19v.01" strokeWidth="3" />,
  move: <><path d="M12 3v18M3 12h18" /><path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" /></>,
  list: <path d="M8 6h12M8 12h12M8 18h12M4 6v.01M4 12v.01M4 18v.01" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
} satisfies Record<string, ReactNode>;
export type IconName = keyof typeof ICONS;

export const Icon = ({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) => (
  <svg data-icon={name} className={className} aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICONS[name]}</svg>
);
