/* Iconos de línea fina (regla de la casa: nunca emojis como iconos). */
const base = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.9,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

export const IconSearch = ({ size = 19 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.8-3.8" />
  </svg>
)

export const IconPlus = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base} strokeWidth={2.4}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export const IconArrow = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base} strokeWidth={2.2}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
)

export const IconFlame = ({ size = 26 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
    <path d="M12 3c1 3-2 4.2-2 7a4.5 4.5 0 0 0 9 0c0-1.5-.5-2.6-1.2-3.8-.3 1-1 1.7-1.8 2.2C16.3 6.4 14.5 4 12 3Z" />
    <path d="M5.5 13.5A4.8 4.8 0 0 0 10 21" />
  </svg>
)

export const IconMesero = ({ size = 21 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
    <path d="M4 9.4C4 6 7.6 3.9 12 3.9c4.4 0 8 2.1 8 5.5H4Z" />
    <path d="M3.6 13.4c1.8-1.3 3.1 1 4.9 0 1.7-1 3.1 1 4.9 0 1.8-1 3.2 1.1 5 0" />
    <path d="M4.6 16.9h14.8" />
    <path d="M5.2 20.1c4.4 1.1 9.2 1.1 13.6 0" />
  </svg>
)

export const IconCaja = ({ size = 21 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
    <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
    <path d="M9 8h6M9 12h6" />
  </svg>
)

export const IconAdmin = ({ size = 21 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
    <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1" />
    <circle cx="15" cy="7" r="2.1" />
    <circle cx="9" cy="12" r="2.1" />
    <circle cx="17" cy="17" r="2.1" />
  </svg>
)

export const IconTv = ({ size = 21 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
    <rect x="3" y="5" width="18" height="13" rx="2.5" />
    <path d="M9 21h6" />
  </svg>
)

export const IconSalir = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
    <path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3" />
    <path d="M16 17l5-5-5-5M21 12H9" />
  </svg>
)

export const IconInstalar = ({ size = 19 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
    <path d="M12 3v10" />
    <path d="m7.5 9 4.5 4.5L16.5 9" />
    <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
  </svg>
)

export const IconEye = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="3.2" />
  </svg>
)

export const IconEyeOff = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base}>
    <path d="M4 4l16 16" />
    <path d="M9.9 6.2A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17.6 17.6 0 0 1-3.3 3.9M6.1 8.1A16.9 16.9 0 0 0 2.5 12S6 18 12 18c1 0 2-.2 2.9-.5" />
    <path d="M9.6 9.8a3.2 3.2 0 0 0 4.6 4.4" />
  </svg>
)
