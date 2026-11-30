import type { ReactNode } from "react";

/* A small symbol set drawn on a 24px grid with rounded strokes. */
const paths = {
  sun: (
    <>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.6v2.1M12 19.3v2.1M4.6 4.6l1.5 1.5M17.9 17.9l1.5 1.5M2.6 12h2.1M19.3 12h2.1M4.6 19.4l1.5-1.5M17.9 6.1l1.5-1.5" />
    </>
  ),
  moon: <path d="M20.2 14.6A8.4 8.4 0 0 1 9.4 3.8a8.4 8.4 0 1 0 10.8 10.8Z" />,
  auto: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M12 3.6a8.4 8.4 0 0 1 0 16.8Z" fill="currentColor" stroke="none" />
    </>
  ),
  grid: (
    <>
      <rect x="3.8" y="3.8" width="6.8" height="6.8" rx="1.9" />
      <rect x="13.4" y="3.8" width="6.8" height="6.8" rx="1.9" />
      <rect x="3.8" y="13.4" width="6.8" height="6.8" rx="1.9" />
      <rect x="13.4" y="13.4" width="6.8" height="6.8" rx="1.9" />
    </>
  ),
  windows: (
    <>
      <rect x="2.8" y="6.5" width="13" height="11" rx="2.4" />
      <path d="M8.2 6.5V5.2a2 2 0 0 1 2-2h8.8a2 2 0 0 1 2 2V13a2 2 0 0 1-2 2h-3.2" />
    </>
  ),
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  minus: <path d="M5.5 12h13" />,
  expand: <path d="M14.5 4.5h5v5M19.5 4.5l-6 6M9.5 19.5h-5v-5M4.5 19.5l6-6" />,
  collapse: <path d="M19.5 9.5h-5v-5M14.5 9.5l5.5-5.5M4.5 14.5h5v5M9.5 14.5L4 20" />,
  info: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 11v5.6" />
      <circle cx="12" cy="7.7" r="0.6" fill="currentColor" />
    </>
  ),
  external: (
    <path d="M13.5 4.5h6v6M19.5 4.5l-8.5 8.5M18 13.8v3.7a2 2 0 0 1-2 2H6.5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.7" />
  ),
  chevronRight: <path d="M9.5 5.5L16 12l-6.5 6.5" />,
  chevronDown: <path d="M5.5 9.5L12 16l6.5-6.5" />,
  arrowUp: <path d="M12 19V5.5M6.5 11L12 5.5l5.5 5.5" />,
  download: <path d="M12 3.5v11m-4-4 4 4 4-4M5 15v4a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-4" />,
  copy: (
    <>
      <rect x="8.4" y="8.4" width="11.8" height="11.8" rx="2.6" />
      <path d="M15.6 8.4V6.4a2.6 2.6 0 0 0-2.6-2.6H6.4a2.6 2.6 0 0 0-2.6 2.6V13a2.6 2.6 0 0 0 2.6 2.6h2" />
    </>
  ),
  check: <path d="M5 12.6l4.4 4.4L19 7.4" />,
  sliders: (
    <>
      <rect x="3" y="4.8" width="18" height="6" rx="3" />
      <rect x="3" y="13.2" width="18" height="6" rx="3" />
      <circle cx="17.2" cy="7.8" r="1.6" fill="currentColor" />
      <circle cx="6.8" cy="16.2" r="1.6" fill="currentColor" />
    </>
  ),
  layers: <path d="M12 3.6l8.6 4.6L12 12.8 3.4 8.2ZM3.4 12.4l8.6 4.6 8.6-4.6M3.4 16.4l8.6 4.6 8.6-4.6" />,
  code: <path d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5M13.2 4.6l-2.4 14.8" />,
  list: <path d="M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1" />,
  pin: (
    <>
      <path d="M12 21s-6.8-5.9-6.8-11.2a6.8 6.8 0 0 1 13.6 0C18.8 15.1 12 21 12 21Z" />
      <circle cx="12" cy="9.8" r="2.4" />
    </>
  ),
  lock: (
    <>
      <rect x="5.4" y="10.4" width="13.2" height="9.6" rx="2.4" />
      <path d="M8.4 10.4V7.8a3.6 3.6 0 0 1 7.2 0v2.6" />
    </>
  ),
  reset: <path d="M4.6 12a7.4 7.4 0 1 0 2.2-5.3M4.4 3.8v3.6H8" />,
  home: <path d="M4.5 10.6L12 4.4l7.5 6.2V19a1.4 1.4 0 0 1-1.4 1.4h-3.6v-5.6h-5v5.6H5.9A1.4 1.4 0 0 1 4.5 19Z" />,
  user: (
    <>
      <circle cx="12" cy="8.4" r="3.8" />
      <path d="M4.8 20.2a7.4 7.4 0 0 1 14.4 0" />
    </>
  ),
  bubble: (
    <path d="M12 4.2c4.6 0 8.3 3.1 8.3 7s-3.7 7-8.3 7c-1 0-2-.15-2.9-.43L4.6 19.6l1.3-3.7A6.6 6.6 0 0 1 3.7 11.2c0-3.9 3.7-7 8.3-7Z" />
  ),
  chevronLeft: <path d="M14.5 5.5L8 12l6.5 6.5" />,
  radar: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <circle cx="12" cy="12" r="4.4" />
      <path d="M12 12l5.8-5.8" />
      <circle cx="15.4" cy="15" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  chart: <path d="M4.5 19.5h15M7.5 16v-4.2M12 16V7.6M16.5 16v-6.4" />,
  crosshair: (
    <>
      <circle cx="12" cy="12" r="7.4" />
      <path d="M12 2.8v5M12 16.2v5M2.8 12h5M16.2 12h5" />
    </>
  ),
  cap: <path d="M2.8 9.4L12 5l9.2 4.4L12 13.8ZM6.6 11.4v4.2c0 1.6 2.4 3 5.4 3s5.4-1.4 5.4-3v-4.2M21.2 9.4v5.2" />,
  coffee: <path d="M4 8h12v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8Zm12 1h2a2.5 2.5 0 0 1 0 5h-2M3 21h15M8 3v2m4-2v2" />,
  linkedin: (
    <>
      <rect x="3.6" y="3.6" width="16.8" height="16.8" rx="3.6" />
      <path d="M8 10.8v5.4M8 7.9v.1M11.6 16.2v-5.4M11.6 13.4c0-1.7 1-2.8 2.4-2.8s2.2.9 2.2 2.7v2.9" />
    </>
  ),
  github: (
    <path
      fill="currentColor"
      stroke="none"
      d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.86c-2.78.6-3.37-1.18-3.37-1.18-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03a9.5 9.5 0 0 1 5 0c1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.76c0 .27.18.58.69.48A10 10 0 0 0 12 2Z"
    />
  ),
  instagram: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  discord: (
    <>
      <path d="M8.2 17.1 7 19.2a17 17 0 0 1-4.7-2.4c.1-4 1-7.4 3-10.4l4.1-1.2.7 1.5a13 13 0 0 1 3.8 0l.7-1.5 4.1 1.2c2 3 2.9 6.4 3 10.4a17 17 0 0 1-4.7 2.4l-1.2-2.1M6.3 16.1a12 12 0 0 0 11.4 0" />
      <ellipse cx="8.8" cy="12.6" rx="1.35" ry="1.6" fill="currentColor" stroke="none" />
      <ellipse cx="15.2" cy="12.6" rx="1.35" ry="1.6" fill="currentColor" stroke="none" />
    </>
  ),
  viber: (
    <>
      <path d="M12 3.2c-4.9 0-8.2 1.7-8.2 6.9 0 2.9.9 4.6 2.5 5.6v3.9l2.9-2.7c.9.1 1.8.2 2.8.2 4.9 0 8.2-1.7 8.2-6.9S16.9 3.2 12 3.2Z" />
      <path d="M9.4 7.6c.3-.2.7-.2.9.1l.8 1.2c.2.3.1.6-.1.8l-.4.4c.4 1 1.2 1.8 2.2 2.2l.4-.4c.2-.2.6-.3.8-.1l1.2.8c.3.2.3.6.1.9l-.4.5c-.5.5-1.3.6-2 .3a6.6 6.6 0 0 1-3.7-3.7c-.3-.7-.2-1.5.3-2Z" />
    </>
  ),
  whatsapp: (
    <>
      <path d="M3.8 20.2l1.2-4.1A8.4 8.4 0 1 1 8 19.1Z" />
      <path d="M9 8.2c.3-.3.7-.3.9 0l.7 1.3c.1.3.1.6-.1.8l-.4.4c.5 1 1.2 1.7 2.2 2.2l.4-.4c.2-.2.5-.3.8-.1l1.3.7c.3.2.3.6 0 .9l-.4.4c-.5.5-1.3.6-1.9.3a6.6 6.6 0 0 1-3.8-3.8c-.3-.6-.2-1.4.3-1.9Z" />
    </>
  ),
  gmail: <path d="M3.5 18.5V6.6l8.5 6.3 8.5-6.3v11.9M3.5 10.6l8.5 6.3 8.5-6.3" />,
  camera: (
    <>
      <path d="M4 8.6a1.8 1.8 0 0 1 1.8-1.8h2l1.4-2h5.6l1.4 2h2a1.8 1.8 0 0 1 1.8 1.8v8.6a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 17.2Z" />
      <circle cx="12" cy="12.6" r="3.4" />
    </>
  ),
  briefcase: (
    <>
      <rect x="3.5" y="7.5" width="17" height="12.5" rx="2.4" />
      <path d="M8.5 7.5V5.6A1.6 1.6 0 0 1 10.1 4h3.8a1.6 1.6 0 0 1 1.6 1.6v1.9M3.5 12.2h17" />
    </>
  ),
  award: (
    <>
      <circle cx="12" cy="9.2" r="5.2" />
      <path d="M8.6 13.6 7.4 20.5 12 18.2l4.6 2.3-1.2-6.9" />
    </>
  ),
  rocket: (
    <>
      <path d="M12 3.2c3.2 1.8 5 5.1 5 8.8l-2.4 2.4H9.4L7 12c0-3.7 1.8-7 5-8.8Z" />
      <path d="M7 12 4.2 14.2v3l3.4-1.2M17 12l2.8 2.2v3l-3.4-1.2M10.2 18.2 12 20.8l1.8-2.6" />
      <circle cx="12" cy="9.6" r="1.4" />
    </>
  ),
  mic: (
    <>
      <rect x="8.8" y="3.4" width="6.4" height="10.2" rx="3.2" />
      <path d="M5.6 11.4a6.4 6.4 0 0 0 12.8 0M12 17.8v3M8.8 20.8h6.4" />
    </>
  ),
  share: (
    <>
      <circle cx="17.5" cy="5.5" r="2.5" />
      <circle cx="6.5" cy="12" r="2.5" />
      <circle cx="17.5" cy="18.5" r="2.5" />
      <path d="m8.7 10.7 6.6-3.9M8.7 13.3l6.6 3.9" />
    </>
  ),
  bold: (
    <path d="M7 5h6.2a3.5 3.5 0 0 1 0 7H7V5Zm0 7h7a3.5 3.5 0 0 1 0 7H7v-7Z" />
  ),
  italic: (
    <path d="M10.5 5h7M6.5 19h7M14 5l-4 14" />
  ),
  link: (
    <>
      <path d="M10 14a4.2 4.2 0 0 0 6 0l2.8-2.8a4.2 4.2 0 0 0-6-6L11.2 6.8" />
      <path d="M14 10a4.2 4.2 0 0 0-6 0L5.2 12.8a4.2 4.2 0 0 0 6 6l1.6-1.6" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof paths;

export function Icon({
  name,
  size = 20,
  strokeWidth = 1.8,
  className,
}: {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {paths[name]}
    </svg>
  );
}
