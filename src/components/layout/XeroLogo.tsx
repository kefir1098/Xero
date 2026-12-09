import React, { useId } from "react";

interface XeroMarkProps {
  className?: string;
  /** Enables tactile 3-piece boot motion when rendered in the startup screen. */
  animated?: boolean;
}

const STADIUM_RING_PATH =
  "M20 5A10.6 10.6 0 0 1 30.6 15.6V24.4A10.6 10.6 0 0 1 20 35A10.6 10.6 0 0 1 9.4 24.4V15.6A10.6 10.6 0 0 1 20 5ZM20 10A5.6 5.6 0 0 0 14.4 15.6V24.4A5.6 5.6 0 0 0 20 30A5.6 5.6 0 0 0 25.6 24.4V15.6A5.6 5.6 0 0 0 20 10Z";

/**
 * Precision Swiss-stencil crossed-out zero (`0`) mark:
 * A vertical stadium `0` cleanly bisected by a negative-space channel and a
 * sharp flat-terminal diagonal bar (`--xero-accent`), with zero blurs or gradients.
 */
export const XeroMark: React.FC<XeroMarkProps> = ({
  className = "h-9 w-9",
  animated = false,
}) => {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const clipTlId = `xero-zero-tl-${rawId}`;
  const clipBrId = `xero-zero-br-${rawId}`;

  return (
    <svg
      viewBox="0 0 40 40"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipTlId}>
          <polygon points="0,0 26.04,0 3.64,40 0,40" />
        </clipPath>
        <clipPath id={clipBrId}>
          <polygon points="36.36,0 40,0 40,40 13.96,40" />
        </clipPath>
      </defs>

      {/* Upper-left half of the stadium 0 */}
      <g className={animated ? "xero-boot-zero-tl" : undefined}>
        <path
          d={STADIUM_RING_PATH}
          fill="var(--xero-accent, #eb5848)"
          fillRule="evenodd"
          clipPath={`url(#${clipTlId})`}
        />
      </g>

      {/* Lower-right half of the stadium 0 */}
      <g className={animated ? "xero-boot-zero-br" : undefined}>
        <path
          d={STADIUM_RING_PATH}
          fill="var(--xero-accent, #eb5848)"
          fillRule="evenodd"
          clipPath={`url(#${clipBrId})`}
        />
      </g>

      {/* Flat-terminal diagonal slash cutting cleanly through the 0 */}
      <polygon
        points="26.43,3.5 32.05,3.5 13.57,36.5 7.95,36.5"
        fill="var(--xero-accent, #eb5848)"
        className={animated ? "xero-boot-zero-slash" : undefined}
      />
    </svg>
  );
};

interface XeroWordmarkProps {
  className?: string;
  color?: string;
}

/**
 * Custom architectural vector wordmark ("XERO") with flat-cut horizontal
 * terminals and optical overshoot so it renders identically across systems.
 */
export const XeroWordmark: React.FC<XeroWordmarkProps> = ({
  className = "h-[19px] w-auto",
  color = "currentColor",
}) => {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const clipId = `xero-cap-clip-${rawId}`;

  return (
    <svg
      viewBox="0 0 98 22"
      className={className}
      fill="none"
      role="img"
      aria-label="XERO"
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="0" y="2.5" width="98" height="17" />
        </clipPath>
      </defs>

      {/* X and R diagonal legs are clipped cleanly to exact cap/baseline horizontals */}
      <g
        clipPath={`url(#${clipId})`}
        stroke={color}
        strokeWidth="2.05"
        strokeLinecap="butt"
        strokeLinejoin="miter"
      >
        {/* X */}
        <path d="M0.6 1.4L17.4 20.6M17.4 1.4L0.6 20.6" />

        {/* R diagonal leg */}
        <path d="M61.3 11.55L68.4 21.2" />
      </g>

      <g
        stroke={color}
        strokeWidth="2.05"
        strokeLinecap="butt"
        strokeLinejoin="miter"
      >
        {/* E */}
        <path d="M41.6 3.525H29.525V18.475H41.6M29.525 10.85H39.8" />

        {/* R stem & bowl */}
        <path d="M54.525 19.5V3.525H61.8C64.75 3.525 66.65 5.15 66.65 7.54C66.65 9.93 64.75 11.55 61.8 11.55H54.525" />

        {/* O with subtle 0.25px optical overshoot */}
        <ellipse cx="87.8" cy="11" rx="7.8" ry="7.72" />
      </g>
    </svg>
  );
};

interface XeroLogoProps {
  className?: string;
}

/** Complete horizontal XERO console header lockup (crossed-out 0 + wordmark). */
export const XeroLogo: React.FC<XeroLogoProps> = ({ className = "" }) => {
  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      <XeroMark className="h-[38px] w-[38px] shrink-0" />
      <XeroWordmark className="h-[18.5px] w-auto shrink-0 text-[#454a54] dark:text-[#eceff5]" />
    </div>
  );
};
