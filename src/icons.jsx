// 线性图标（1.6px 描边），统一 24 视框。
const P = ({ d, size = 18, sw = 1.6, fill = 'none', ...r }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={fill}
    stroke="currentColor"
    strokeWidth={sw}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...r}
  >
    {d}
  </svg>
)
export const IPin = (p) => (
  <P
    {...p}
    d={
      <>
        <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" />
        <circle cx="12" cy="9.5" r="2.5" />
      </>
    }
  />
)
export const ICal = (p) => (
  <P
    {...p}
    d={
      <>
        <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
      </>
    }
  />
)
export const IUsers = (p) => (
  <P
    {...p}
    d={
      <>
        <circle cx="9" cy="8.5" r="3.2" />
        <path d="M3 19.5c.6-3.3 3-5 6-5s5.4 1.7 6 5" />
        <path d="M16 5.6a3 3 0 0 1 0 5.8M18 14.8c1.7.6 2.7 2.2 3 4.7" />
      </>
    }
  />
)
export const IPlane = (p) => (
  <P
    {...p}
    d={
      <>
        <path d="M21 3 10 14" />
        <path d="M21 3 14.5 21l-4.5-7-7-4.5L21 3Z" />
      </>
    }
  />
)
export const IGlobe = (p) => (
  <P
    {...p}
    d={
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" />
      </>
    }
  />
)
export const IMenu = (p) => <P {...p} d={<path d="M4 7h16M4 12h16M4 17h16" />} />
export const IUser = (p) => (
  <P
    {...p}
    d={
      <>
        <circle cx="12" cy="8" r="3.6" />
        <path d="M4.5 20c.8-3.9 3.7-6 7.5-6s6.7 2.1 7.5 6" />
      </>
    }
  />
)
export const IChevron = ({ dir = 'down', ...p }) => (
  <P
    {...p}
    d={
      <path
        d={{ down: 'm6 9 6 6 6-6', up: 'm6 15 6-6 6 6', left: 'm15 6-6 6 6 6', right: 'm9 6 6 6-6 6' }[dir]}
      />
    }
  />
)
export const IHeart = ({ filled, ...p }) => (
  <P
    {...p}
    fill={filled ? 'currentColor' : 'none'}
    d={
      <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z" />
    }
  />
)
export const IClose = (p) => <P {...p} d={<path d="M6 6l12 12M18 6 6 18" />} />
export const IPlus = (p) => <P {...p} d={<path d="M12 5v14M5 12h14" />} />
export const IMinus = (p) => <P {...p} d={<path d="M5 12h14" />} />
export const ICheck = (p) => <P {...p} d={<path d="m5 12.5 4.5 4.5L19 7.5" />} />
export const ISearch = (p) => (
  <P
    {...p}
    d={
      <>
        <circle cx="11" cy="11" r="6.5" />
        <path d="m20 20-4.2-4.2" />
      </>
    }
  />
)
export const IBook = (p) => (
  <P
    {...p}
    d={
      <>
        <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z" />
        <path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5" />
      </>
    }
  />
)
export const IRoute = (p) => (
  <P
    {...p}
    d={
      <>
        <circle cx="6" cy="18" r="2.5" />
        <circle cx="18" cy="6" r="2.5" />
        <path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5" />
      </>
    }
  />
)
export const IMap = (p) => (
  <P
    {...p}
    d={
      <>
        <path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4Z" />
        <path d="M9 4v14M15 6v14" />
      </>
    }
  />
)
export const ILayers = (p) => (
  <P
    {...p}
    d={
      <>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 13 9 5 9-5" />
      </>
    }
  />
)
export const ISettings = (p) => (
  <P
    {...p}
    d={
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
      </>
    }
  />
)
export const IChat = (p) => (
  <P {...p} d={<path d="M20 12a8 8 0 0 1-11.7 7.1L4 20l1-4.1A8 8 0 1 1 20 12Z" />} />
)
export const IStop = (p) => (
  <P {...p} fill="currentColor" d={<rect x="7" y="7" width="10" height="10" rx="2" />} />
)
export const ISidebar = (p) => (
  <P
    {...p}
    d={
      <>
        <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
        <path d="M9.5 4.5v15" />
      </>
    }
  />
)
export const ITrash = (p) => (
  <P
    {...p}
    d={
      <>
        <path d="M4.5 7h15M10 11v6M14 11v6M6 7l1 12.5A1.6 1.6 0 0 0 8.6 21h6.8a1.6 1.6 0 0 0 1.6-1.5L18 7M9 7V4.5h6V7" />
      </>
    }
  />
)
export const IEye = ({ off, ...p }) => (
  <P
    {...p}
    d={
      off ? (
        <>
          <path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 8.5 4.5 9.5 6a16 16 0 0 1-3 3.6M6.6 7.6A15.6 15.6 0 0 0 2.5 12c1 1.5 4.5 6 9.5 6a9.6 9.6 0 0 0 4.1-.9" />
          <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
        </>
      ) : (
        <>
          <path d="M2.5 12C3.5 10.5 7 6 12 6s8.5 4.5 9.5 6c-1 1.5-4.5 6-9.5 6s-8.5-4.5-9.5-6Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )
    }
  />
)
export const ISpark = (p) => (
  <P
    {...p}
    d={
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8" />
    }
  />
)
export function IMic({ size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  )
}
export const ILogout = (p) => (
  <P
    {...p}
    d={
      <>
        <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
        <path d="m10 17-5-5 5-5" />
        <path d="M5 12h11" />
      </>
    }
  />
)
export const ISun = (p) => (
  <P
    {...p}
    d={
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" />
      </>
    }
  />
)
export const IMoon = (p) => (
  <P
    {...p}
    d={<path d="M20.2 14.8A8.5 8.5 0 1 1 9.2 3.8a6.8 6.8 0 0 0 11 11Z" />}
  />
)
