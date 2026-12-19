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
export const IClose = (p) => <P {...p} d={<path d="M6 6l12 12M18 6 6 18" />} />
export const IPlus = (p) => <P {...p} d={<path d="M12 5v14M5 12h14" />} />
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
