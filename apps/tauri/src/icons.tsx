import type { ReactNode } from 'react'

// Semua ikon adalah SVG inline — tidak ada emoji sebagai ikon.
export type IconName =
  | 'home' | 'cart' | 'receipt' | 'chart' | 'grid' | 'users' | 'settings'
  | 'plus' | 'minus' | 'trash' | 'edit' | 'search' | 'check' | 'printer'
  | 'calendar' | 'camera' | 'x' | 'logout' | 'arrowRight' | 'clock'
  | 'wallet' | 'qr' | 'info' | 'chevronDown' | 'user' | 'store'
  | 'refresh' | 'database' | 'shield' | 'image'

const paths: Record<IconName, ReactNode> = {
  home: (
    <>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5.5 9.5V21h13V9.5" />
      <path d="M9.5 21v-6h5v6" />
    </>
  ),
  cart: (
    <>
      <circle cx="9" cy="20" r="1.4" />
      <circle cx="18" cy="20" r="1.4" />
      <path d="M2.5 3.5H5l2.3 11h11.4l2.3-8.2H6.2" />
    </>
  ),
  receipt: (
    <>
      <path d="M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21z" />
      <path d="M9 8h6M9 12h6" />
    </>
  ),
  chart: (
    <>
      <path d="M3 21h18" />
      <rect x="5" y="12" width="3" height="7" rx="0.5" />
      <rect x="10.5" y="6" width="3" height="13" rx="0.5" />
      <rect x="16" y="9" width="3" height="10" rx="0.5" />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="7.5" height="7.5" rx="1" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="1" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="1" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <path d="M16 5.5a3 3 0 0 1 0 5.6M18.5 14.4c1.5.8 2.5 2.5 2.5 4.6" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.2 14.5a1.5 1.5 0 0 0 .3 1.7l.1.1-2.3 2.3-.1-.1a1.5 1.5 0 0 0-1.7-.3 1.5 1.5 0 0 0-.9 1.4v.2h-3.2v-.2a1.5 1.5 0 0 0-.9-1.4 1.5 1.5 0 0 0-1.7.3l-.1.1-2.3-2.3.1-.1a1.5 1.5 0 0 0 .3-1.7 1.5 1.5 0 0 0-1.4-.9H5v-3.2h.2a1.5 1.5 0 0 0 1.4-.9 1.5 1.5 0 0 0-.3-1.7l-.1-.1 2.3-2.3.1.1a1.5 1.5 0 0 0 1.7.3 1.5 1.5 0 0 0 .9-1.4V5h3.2v.2a1.5 1.5 0 0 0 .9 1.4 1.5 1.5 0 0 0 1.7-.3l.1-.1 2.3 2.3-.1.1a1.5 1.5 0 0 0-.3 1.7 1.5 1.5 0 0 0 1.4.9h.2v3.2h-.2a1.5 1.5 0 0 0-1.4.9z" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  trash: (
    <>
      <path d="M4 7h16M9.5 7V4h5v3" />
      <path d="M6.5 7 7.5 21h9l1-14M10.5 11v6M13.5 11v6" />
    </>
  ),
  edit: (
    <>
      <path d="M4 20h4L18.5 9.5l-4-4L4 16z" />
      <path d="m13.5 6.5 4 4" />
    </>
  ),
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m20 20-3.8-3.8" />
    </>
  ),
  check: <path d="m4 12.5 5 5L20 6.5" />,
  printer: (
    <>
      <path d="M6.5 9V3.5h11V9" />
      <path d="M6.5 18H4.5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h15a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6.5" y="14" width="11" height="7" rx="1" />
      <path d="M17.5 17h1" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7.5 3v4M16.5 3v4M3 10h18" />
    </>
  ),
  camera: (
    <>
      <path d="M3 8h3.8l1.8-2.2h6.8L17 8h4v11.5H3z" />
      <circle cx="12" cy="13.2" r="3.4" />
    </>
  ),
  x: <path d="M6 6 18 18M18 6 6 18" />,
  logout: (
    <>
      <path d="M10 4H5v16h5" />
      <path d="m13.5 8 4 4-4 4M17.5 12H9" />
    </>
  ),
  arrowRight: <path d="M4 12h15M14 6l6 6-6 6" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5.3l3.2 1.9" />
    </>
  ),
  wallet: (
    <>
      <rect x="3" y="6" width="18" height="14" rx="2.5" />
      <path d="M3 10.5h18M16 15h2" />
    </>
  ),
  qr: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3zM20 14v3M14 20h3M20 20h1" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  chevronDown: <path d="m6 9 6 6 6-6" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 21c0-4 3.4-7 7.5-7s7.5 3 7.5 7" />
    </>
  ),
  store: (
    <>
      <path d="M3.5 9.5 5.5 3h13l2 6.5" />
      <path d="M5.5 9.5V21h13V9.5" />
      <path d="M3.5 9.5a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 1 0-1.8 6.2" />
      <path d="M20 4.5V11h-6.5" />
    </>
  ),
  database: (
    <>
      <ellipse cx="12" cy="5.5" rx="8" ry="3" />
      <path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13" />
      <path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3 4.5 6v6c0 4.8 3.2 8.2 7.5 9 4.3-.8 7.5-4.2 7.5-9V6z" />
      <path d="m9 12 2.2 2.2L15.5 10" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="2" />
      <circle cx="8.5" cy="9.5" r="1.4" />
      <path d="m21 15.5-4.5-4.5L7 20" />
    </>
  ),
}

export interface IconProps {
  name: IconName
  size?: number
  className?: string
}

export function Icon({ name, size = 18, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths[name]}
    </svg>
  )
}
