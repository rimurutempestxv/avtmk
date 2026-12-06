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
  const fillBg =
    chain === "SOLANA"
      ? "rgba(15, 138, 95, 0.12)"
      : chain === "EVM"
        ? "rgba(20, 117, 170, 0.12)"
        : "var(--surface-muted)";
  const strokeTone =
    chain === "SOLANA"
      ? "#0f8a5f"
      : chain === "EVM"
        ? "#1475aa"
        : "var(--muted-dark)";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`rounded-full shrink-0 ${className}`}
    >
      <rect width="40" height="40" rx="20" fill={fillBg} />
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="19"
        stroke="var(--border)"
        strokeWidth="1.5"
      />
      <circle cx="20" cy="15.5" r="5.2" fill={strokeTone} />
      <path
        d="M9.5 32.5C10.8 26.8 14.9 23.8 20 23.8C25.1 23.8 29.2 26.8 30.5 32.5"
        stroke={strokeTone}
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
