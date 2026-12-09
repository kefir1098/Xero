import React, { useId } from "react";

export interface XeroIconProps {
  className?: string;
}

/**
 * Bespoke XERO Start / Launch glyph:
 * A sharp play triangle bisected by the same `-0.56` diagonal stencil
 * negative-space channel used in `XeroMark`.
 */
export const XeroStartIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <polygon points="5,4 11.35,7.26 5,18.61" fill="currentColor" />
    <polygon points="13.06,8.14 20.6,12 6.99,18.98" fill="currentColor" />
  </svg>
);

export const XeroSearchIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <path d="M16.2 12.2A5.8 5.8 0 1 1 12.2 4.8" />
    <path d="M14.7 14.7L20.2 20.2" />
  </svg>
);

export const XeroGridIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <rect x="4" y="4" width="6.5" height="6.5" />
    <rect x="13.5" y="4" width="6.5" height="6.5" />
    <rect x="4" y="13.5" width="6.5" height="6.5" />
    <polygon points="13.5,13.5 20,13.5 20,17.2 17.2,20 13.5,20" />
  </svg>
);

export const XeroShelfIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <rect x="9.25" y="4" width="5.5" height="16" />
    <path d="M3.5 6H7V18H3.5" />
    <path d="M20.5 6H17V18H20.5" />
  </svg>
);

export const XeroPlusIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.05"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 4.5V10.4" />
    <path d="M12 13.6V19.5" />
    <path d="M4.5 12H19.5" />
  </svg>
);

export const XeroSyncIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <path d="M5 10V6H18.5" />
    <polyline points="15.5,3 18.5,6 15.5,9" />
    <path d="M19 14V18H5.5" />
    <polyline points="8.5,15 5.5,18 8.5,21" />
  </svg>
);

export const XeroSortIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <path d="M4 7H12" />
    <path d="M4 12H10" />
    <path d="M4 17H8" />
    <path d="M17 5V19" />
    <polyline points="14,8 17,5 20,8" />
    <polyline points="14,16 17,19 20,16" />
  </svg>
);

export const XeroSunIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="4.2" />
    <path d="M12 2.5V5.2M12 18.8V21.5M2.5 12H5.2M18.8 12H21.5" />
    <path d="M5.3 5.3L7.2 7.2M16.8 16.8L18.7 18.7M18.7 5.3L16.8 7.2M7.2 16.8L5.3 18.7" />
  </svg>
);

export const XeroMoonIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5A7.8 7.8 0 1 0 19.5 14.5Z" />
  </svg>
);

export const XeroMonitorIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <rect x="3" y="4.5" width="18" height="11.5" />
    <path d="M12 16V19.5M8 19.5H16" />
  </svg>
);

export const XeroConsoleIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.85"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <polygon points="5.5,6.5 18.5,6.5 21.5,11 20,17.5 15.8,17.5 14,14.5 10,14.5 8.2,17.5 4,17.5 2.5,11" />
    <path d="M6.2 11.2H10.2M8.2 9.2V13.2" />
    <rect x="14.2" y="9.4" width="1.6" height="1.6" fill="currentColor" stroke="none" />
    <rect x="16.5" y="11.6" width="1.6" height="1.6" fill="currentColor" stroke="none" />
  </svg>
);

export const XeroClockIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="8.5" />
    <polyline points="12,7.2 12,12 15.6,14.2" />
  </svg>
);

const XERO_STAR_PATH =
  "M12 2.4L14.9 9.1L21.6 12L14.9 14.9L12 21.6L9.1 14.9L2.4 12L9.1 9.1Z";

/**
 * XERO Swiss-stencil 4-point diamond emblem:
 * Razor-sharp architectural star bisected by the exact `-0.56` diagonal `/`
 * negative-space channel used in `XeroMark` and `XeroStartIcon`.
 */
export const XeroStarIcon: React.FC<XeroIconProps & { filled?: boolean }> = ({
  className = "h-4 w-4",
  filled = false,
}) => {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const clipTlId = `xero-star-tl-${rawId}`;
  const clipBrId = `xero-star-br-${rawId}`;

  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <clipPath id={clipTlId}>
          <polygon points="0,0 17.57,0 4.13,24 0,24" />
        </clipPath>
        <clipPath id={clipBrId}>
          <polygon points="19.87,0 24,0 24,24 6.43,24" />
        </clipPath>
      </defs>

      <path
        d={XERO_STAR_PATH}
        clipPath={`url(#${clipTlId})`}
        fill={filled ? "currentColor" : "none"}
        stroke={filled ? "none" : "currentColor"}
        strokeWidth={filled ? undefined : "1.9"}
        strokeLinecap="butt"
        strokeLinejoin="miter"
      />
      <path
        d={XERO_STAR_PATH}
        clipPath={`url(#${clipBrId})`}
        fill={filled ? "currentColor" : "none"}
        stroke={filled ? "none" : "currentColor"}
        strokeWidth={filled ? undefined : "1.9"}
        strokeLinecap="butt"
        strokeLinejoin="miter"
      />
    </svg>
  );
};

export const XeroImportIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <polygon points="5,3.5 14.5,3.5 19,8 19,20.5 5,20.5" />
    <path d="M14.5 3.5V8H19" />
    <path d="M12 17V10.5" />
    <polyline points="9,13.5 12,10.5 15,13.5" />
  </svg>
);

export const XeroDownloadIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 4V15.5" />
    <polyline points="7.5,11 12,15.5 16.5,11" />
    <path d="M4.5 16.5V19.5H19.5V16.5" />
  </svg>
);

export const XeroAutoTrackIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <polygon points="7.5,5.5 18.5,5.5 18.5,16.5 16.5,18.5 5.5,18.5 5.5,7.5" />
    <path d="M9.5 3V5.5M14.5 3V5.5M9.5 18.5V21M14.5 18.5V21M3 9.5H5.5M3 14.5H5.5M18.5 9.5H21M18.5 14.5H21" />
    <path d="M13.6 9L10.4 15" />
  </svg>
);

export const XeroRestoreIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <path d="M5.5 7H17.5V18H6.5" />
    <polyline points="9,3.5 5.5,7 9,10.5" />
  </svg>
);

export const XeroChevronLeftIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <polyline points="15,4.5 7.5,12 15,19.5" />
  </svg>
);

export const XeroChevronRightIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <polyline points="9,4.5 16.5,12 9,19.5" />
  </svg>
);

export const XeroCloseIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.05"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <path d="M5.5 5.5L18.5 18.5M18.5 5.5L5.5 18.5" />
  </svg>
);

export const XeroFolderIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <polygon points="3.5,5.5 9.5,5.5 11.5,8 20.5,8 20.5,18.5 3.5,18.5" />
  </svg>
);

export const XeroEditIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <polygon points="4.5,19.5 5.3,15.1 15.8,4.6 19.4,8.2 8.9,18.7" />
    <path d="M13.6 6.8L17.2 10.4" />
  </svg>
);

export const XeroTrashIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <path d="M4.5 7H19.5" />
    <path d="M9 7V4.5H15V7" />
    <path d="M6.8 7L7.8 19.5H16.2L17.2 7" />
    <path d="M10.5 10.5V16M13.5 10.5V16" />
  </svg>
);

export const XeroImageIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <rect x="3.5" y="4.5" width="17" height="15" />
    <polyline points="4.5,16.5 9.5,11.5 13.5,15.5 16,13 19.5,16.5" />
    <rect x="14.5" y="7.8" width="2.2" height="2.2" fill="currentColor" stroke="none" />
  </svg>
);

export const XeroBellIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <path d="M6.5 15.5V10A5.5 5.5 0 0 1 17.5 10V15.5L19.5 17.5H4.5L6.5 15.5Z" />
    <path d="M10 19.5H14" />
  </svg>
);

export const XeroSaveIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <polygon points="4.5,4.5 16.5,4.5 19.5,7.5 19.5,19.5 4.5,19.5" />
    <path d="M8 4.5V9.5H15V4.5" />
    <rect x="8" y="13.5" width="8" height="6" />
  </svg>
);

export const XeroDriveIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <polygon points="5.5,5 18.5,5 20.5,13.5 20.5,19 3.5,19 3.5,13.5" />
    <path d="M3.5 13.5H20.5" />
    <path d="M7.5 16.25H10" />
    <rect x="15.5" y="15.4" width="1.8" height="1.8" fill="currentColor" stroke="none" />
  </svg>
);

export const XeroChipIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <rect x="6.5" y="6.5" width="11" height="11" />
    <rect x="10" y="10" width="4" height="4" />
    <path d="M9.5 3.5V6.5M14.5 3.5V6.5M9.5 17.5V20.5M14.5 17.5V20.5" />
    <path d="M3.5 9.5H6.5M3.5 14.5H6.5M17.5 9.5H20.5M17.5 14.5H20.5" />
  </svg>
);

export const XeroLayersIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <polygon points="12,4 20.5,8.5 12,13 3.5,8.5" />
    <polyline points="3.5,12.5 12,17 20.5,12.5" />
    <polyline points="3.5,16.5 12,21 20.5,16.5" />
  </svg>
);

export const XeroPaletteIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <polygon points="4.5,4.5 16.5,4.5 19.5,7.5 19.5,19.5 4.5,19.5" />
    <rect x="7.8" y="8" width="3" height="3" fill="currentColor" stroke="none" />
    <rect x="13.2" y="8" width="3" height="3" fill="currentColor" stroke="none" />
    <rect x="7.8" y="13.4" width="3" height="3" fill="currentColor" stroke="none" />
    <polygon points="13.2,13.4 16.2,13.4 16.2,16.4" fill="currentColor" stroke="none" />
  </svg>
);

export const XeroSlidersIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <path d="M4 6.5H10M14.5 6.5H20" />
    <rect x="10" y="4.5" width="4.5" height="4" />
    <path d="M4 12H6.5M11 12H20" />
    <rect x="6.5" y="10" width="4.5" height="4" />
    <path d="M4 17.5H13.5M18 17.5H20" />
    <rect x="13.5" y="15.5" width="4.5" height="4" />
  </svg>
);

export const XeroInfoIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <polygon points="8,3.8 16,3.8 20.2,8 20.2,16 16,20.2 8,20.2 3.8,16 3.8,8" />
    <path d="M12 11.2V16.5" />
    <rect x="11" y="7.4" width="2" height="2" fill="currentColor" stroke="none" />
  </svg>
);

export const XeroTrophyIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <path d="M7.5 4.5H16.5V10.5L14 14H10L7.5 10.5V4.5Z" />
    <path d="M7.5 6.5H4.2V9.8L7.5 11.2" />
    <path d="M16.5 6.5H19.8V9.8L16.5 11.2" />
    <path d="M12 14V18.5" />
    <path d="M8 19.5H16" />
  </svg>
);

export const XeroCheckIcon: React.FC<XeroIconProps> = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.05"
    strokeLinecap="butt"
    strokeLinejoin="miter"
    className={className}
    aria-hidden="true"
  >
    <polygon points="6.5,3.8 17.5,3.8 20.2,6.5 20.2,17.5 17.5,20.2 6.5,20.2 3.8,17.5 3.8,6.5" />
    <polyline points="8.2,12.2 11,15 16.2,9.4" />
  </svg>
);
