"use client";

/* eslint-disable @next/next/no-img-element */

export function AvtLogo({
  size = 32,
  rounded = "rounded-[10px]",
  className = "",
}: {
  size?: number;
  rounded?: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-[#0a0a0c] border border-[var(--border)] ${rounded} ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src="/brand/avt-logo.jpg"
        alt="AVT logo"
        width={size}
        height={size}
        decoding="async"
        className="h-full w-full object-cover scale-[1.08]"
      />
    </span>
  );
}

export function VeraLogo({
  size = 32,
  rounded = "rounded-full",
  className = "",
}: {
  size?: number;
  rounded?: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-[#0a0a0c] border border-[var(--border)] ${rounded} ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src="/brand/vera-logo.jpg"
        alt="VERA logo"
        width={size}
        height={size}
        decoding="async"
        className="h-full w-full object-cover scale-[1.08]"
      />
    </span>
  );
}

export function EthereumLogo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2L5.5 12.2L12 16L18.5 12.2L12 2Z" fill="#627EEA" />
      <path d="M12 2V16L18.5 12.2L12 2Z" fill="#8EA2F3" />
      <path d="M12 17.4L5.5 13.6L12 22L18.5 13.6L12 17.4Z" fill="#627EEA" />
      <path d="M12 17.4V22L18.5 13.6L12 17.4Z" fill="#8EA2F3" />
    </svg>
  );
}

export function MetaMaskLogo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M20.6 3L13.3 8.4L14.7 5.2L20.6 3Z" fill="#E17726" />
      <path d="M3.4 3L10.6 8.5L9.3 5.2L3.4 3Z" fill="#E27625" />
      <path d="M17.9 16.5L16 19.5L20.2 20.7L21.4 16.6L17.9 16.5Z" fill="#E27625" />
      <path d="M2.6 16.6L3.8 20.7L8 19.5L6.1 16.5L2.6 16.6Z" fill="#E27625" />
      <path d="M7.8 11L6.6 12.8L10.8 13L10.6 8.5L7.8 11Z" fill="#E27625" />
      <path d="M16.2 11L13.3 8.4L13.2 13L17.4 12.8L16.2 11Z" fill="#E27625" />
      <path d="M8 19.5L10.5 18.3L8.3 16.6L8 19.5Z" fill="#D5BFB2" />
      <path d="M13.5 18.3L16 19.5L15.7 16.6L13.5 18.3Z" fill="#D5BFB2" />
      <path d="M10.5 15.2L8.3 16.6L10.8 13L10.5 15.2Z" fill="#233447" />
      <path d="M13.5 15.2L13.2 13L15.7 16.6L13.5 15.2Z" fill="#233447" />
      <path d="M10.5 15.2H13.5L13.8 18.3L12 17.5L10.2 18.3L10.5 15.2Z" fill="#CD6116" />
    </svg>
  );
}

export function SolanaLogo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="sol-official" x1="3" y1="20" x2="21" y2="4" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9945FF" />
          <stop offset="50%" stopColor="#19FB9B" />
          <stop offset="100%" stopColor="#00FFA3" />
        </linearGradient>
      </defs>
      <path d="M5.6 15.8C5.8 15.6 6.1 15.5 6.4 15.5H20.3C20.8 15.5 21 16.1 20.7 16.4L18.4 18.7C18.2 18.9 17.9 19 17.6 19H3.7C3.2 19 3 18.4 3.3 18.1L5.6 15.8Z" fill="url(#sol-official)" />
      <path d="M5.6 5.3C5.8 5.1 6.1 5 6.4 5H20.3C20.8 5 21 5.6 20.7 5.9L18.4 8.2C18.2 8.4 17.9 8.5 17.6 8.5H3.7C3.2 8.5 3 7.9 3.3 7.6L5.6 5.3Z" fill="url(#sol-official)" />
      <path d="M18.4 10.5C18.2 10.3 17.9 10.2 17.6 10.2H3.7C3.2 10.2 3 10.8 3.3 11.1L5.6 13.4C5.8 13.6 6.1 13.7 6.4 13.7H20.3C20.8 13.7 21 13.1 20.7 12.8L18.4 10.5Z" fill="url(#sol-official)" />
    </svg>
  );
}

export function PhantomLogo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#AB9FF2" />
      <path
        d="M18.8 12.4C18.8 15.7 15.8 18.5 11.7 18.5C9.2 18.5 6.9 17.4 5.5 15.9C5.2 15.6 5.4 15.1 5.8 15.1H6.4C7.2 15.1 7.9 14.6 8.3 13.9C9.3 11.9 11.4 7.5 14.8 7.5C17.2 7.5 18.8 9.6 18.8 12.4Z"
        fill="#FFFFFF"
      />
      <circle cx="14.2" cy="11.5" r="1.1" fill="#1C1917" />
      <circle cx="16.8" cy="11.5" r="1.1" fill="#1C1917" />
    </svg>
  );
}

export function CoinMarketCapLogo({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="#3861FB" strokeWidth="2.1" />
      <path
        d="M7.2 15.6V9.2L10.3 13.8L13.1 9.4V14.2C13.1 15 13.7 15.5 14.5 15.5C15.4 15.5 16.3 14.8 16.8 13.9"
        stroke="#3861FB"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
