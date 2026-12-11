// Small stroke icon set (24px grid) so the UI never leans on emoji.
type P = { size?: number };

const svg = (size: number, children: React.ReactNode, fill = false) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={fill ? "currentColor" : "none"}
    stroke={fill ? "none" : "currentColor"}
    strokeWidth={2.2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    {children}
  </svg>
);

export const IconX = ({ size = 22 }: P) => svg(size, <path d="M6 6l12 12M18 6L6 18" />);
export const IconCheck = ({ size = 22 }: P) => svg(size, <path d="M5 12.5l4.5 4.5L19 7.5" />);
export const IconPlus = ({ size = 22 }: P) => svg(size, <path d="M12 5v14M5 12h14" />);
export const IconArrowRight = ({ size = 22 }: P) => svg(size, <path d="M5 12h14M13 6l6 6-6 6" />);
export const IconArrowLeft = ({ size = 22 }: P) => svg(size, <path d="M19 12H5M11 6l-6 6 6 6" />);
export const IconUndo = ({ size = 22 }: P) => svg(size, <path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" />);
export const IconHeart = ({ size = 26 }: P) =>
  svg(size, <path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0112 7.6a4.3 4.3 0 017.5 2.7c0 5.6-7.5 10.2-7.5 10.2z" />, true);
export const IconPlay = ({ size = 22 }: P) => svg(size, <path d="M8 5.5v13l11-6.5z" />, true);
export const IconSound = ({ size = 20, on }: P & { on: boolean }) =>
  svg(
    size,
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      {on ? <path d="M16 9a4 4 0 010 6M18.5 6.5a7.5 7.5 0 010 11" /> : <path d="M16.5 9.5l5 5M21.5 9.5l-5 5" />}
    </>,
  );
export const IconImage = ({ size = 22 }: P) =>
  svg(
    size,
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
      <circle cx="9" cy="10" r="1.8" />
      <path d="M20.5 16l-5-5-8.5 8.5" />
    </>,
  );
export const IconExpand = ({ size = 18 }: P) => svg(size, <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />);
export const IconGrid = ({ size = 22 }: P) =>
  svg(
    size,
    <>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
    </>,
  );
export const IconTrophy = ({ size = 16 }: P) =>
  svg(
    size,
    <path d="M7 4h10v4a5 5 0 01-10 0V4zM7 6H4.5a2.5 2.5 0 003 4M17 6h2.5a2.5 2.5 0 01-3 4M12 13v4M8.5 20h7M9.5 17h5" />,
  );
export const IconInfo = ({ size = 18 }: P) =>
  svg(
    size,
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>,
  );
export const IconPen = ({ size = 18 }: P) => svg(size, <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />);
