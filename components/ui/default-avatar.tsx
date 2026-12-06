"use client";

export function DefaultAvatar({
  size = 34,
  chain,
  className = "",
}: {
  size?: number;
  chain?: "EVM" | "SOLANA" | null;
  className?: string;
}) {
  const accentFrom =
    chain === "SOLANA"
      ? "#14F195"
      : chain === "EVM"
        ? "#627EEA"
        : "#38BDF8";
  const accentTo =
    chain === "SOLANA"
      ? "#9945FF"
      : chain === "EVM"
        ? "#9E7AFF"
        : "#A78BFA";

  const gradId = `avt-avatar-${chain ?? "guest"}-${size}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`rounded-full shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={accentFrom} />
          <stop offset="100%" stopColor={accentTo} />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="20" fill={`url(#${gradId})`} fillOpacity="0.18" />
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="19"
        stroke={`url(#${gradId})`}
        strokeWidth="1.5"
      />
      {/* Head */}
      <circle cx="20" cy="15.5" r="5.5" fill={`url(#${gradId})`} />
      {/* Shoulders */}
      <path
        d="M9.5 32.5C10.8 26.8 14.9 23.8 20 23.8C25.1 23.8 29.2 26.8 30.5 32.5"
        stroke={`url(#${gradId})`}
        strokeWidth="3.2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
