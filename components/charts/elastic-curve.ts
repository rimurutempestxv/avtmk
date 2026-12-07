"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

export const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const zoomOf = (el: HTMLElement) =>
  el.getBoundingClientRect().width / (el.offsetWidth || 1) || 1;

export const stillness = () =>
  typeof window !== "undefined" &&
  !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export const springOf = (tune: number) => ({
  k: 0.08 + (tune / 100) * 0.16,
  d: 0.62 + (tune / 100) * 0.2,
});

export function useElasticSpring(target: number, tune = 50, instant = false) {
  const [at, setAt] = useState(target);
  const cur = useRef(target);
  const vel = useRef(0);
  const raf = useRef(0);

  useEffect(() => {
    if (instant) {
      cur.current = target;
      vel.current = 0;
      setAt(target);
      return;
    }
    const { k, d } = springOf(tune);
    let prev = 0;
    const tick = (t: number) => {
      const dt = prev ? clamp((t - prev) / 16.67, 0, 2.5) : 1;
      prev = t;
      vel.current += (target - cur.current) * k * dt;
      vel.current *= Math.pow(d, dt);
      cur.current += vel.current * dt;
      if (
        Math.abs(target - cur.current) < 0.02 &&
        Math.abs(vel.current) < 0.02
      ) {
        cur.current = target;
        vel.current = 0;
        setAt(target);
        raf.current = 0;
        return;
      }
      setAt(cur.current);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
  }, [target, tune, instant]);

  return at;
}

export function useGooScale() {
  const box = useRef<HTMLDivElement | null>(null);
  const [k, setK] = useState(1);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      const next = r.width / (el.offsetWidth || r.width) || 1;
      setK((was) => (Math.abs(was - next) < 0.001 ? was : next));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    const t = window.setInterval(read, 500);
    return () => {
      ro.disconnect();
      window.clearInterval(t);
    };
  }, []);

  return { box, k };
}

export type Pt = { x: number; y: number };

export function segments(pt: Pt[]) {
  if (pt.length < 2) return [];
  const out: Array<{ p1: Pt; p2: Pt; c1: Pt; c2: Pt }> = [];
  for (let i = 0; i < pt.length - 1; i++) {
    const p1 = pt[i];
    const p2 = pt[i + 1];
    if (!p1 || !p2) continue;
    const p0 = pt[i - 1] ?? p1;
    const p3 = pt[i + 2] ?? p2;
    out.push({
      p1,
      p2,
      c1: { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
      c2: { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
    });
  }
  return out;
}

export function trace(pt: Pt[]) {
  const first = pt[0];
  if (!first) return "";
  if (pt.length === 1) return `M${first.x.toFixed(2)} ${first.y.toFixed(2)}`;
  let d = `M${first.x.toFixed(2)} ${first.y.toFixed(2)}`;
  for (const g of segments(pt)) {
    d += ` C${g.c1.x.toFixed(2)} ${g.c1.y.toFixed(2)} ${g.c2.x.toFixed(2)} ${g.c2.y.toFixed(2)} ${g.p2.x.toFixed(2)} ${g.p2.y.toFixed(2)}`;
  }
  return d;
}

export function curve(
  vals: number[],
  w: number,
  h: number,
  pad: number,
  domain?: { lo: number; hi: number },
) {
  const firstVal = vals[0] ?? 0;
  const safeVals: number[] =
    vals.length >= 2 ? vals : vals.length === 1 ? [firstVal, firstVal] : [0, 0];
  const lo = domain ? domain.lo : Math.min(...safeVals);
  const hi = domain ? domain.hi : Math.max(...safeVals);
  const span = hi - lo || 1;
  const pt: Pt[] = safeVals.map((v, i) => ({
    x: (i / (safeVals.length - 1)) * w,
    y: h - pad - ((v - lo) / span) * (h - pad * 2),
  }));
  const seg = segments(pt);
  const d = trace(pt);

  const at = (u: number): Pt => {
    const fallback = pt[0] ?? { x: 0, y: h / 2 };
    if (seg.length === 0) return fallback;
    const i = Math.min(seg.length - 1, Math.max(0, Math.floor(u)));
    const g = seg[i];
    if (!g) return fallback;
    const t = Math.min(1, Math.max(0, u - i));
    const m = 1 - t;
    return {
      x:
        m ** 3 * g.p1.x +
        3 * m * m * t * g.c1.x +
        3 * m * t * t * g.c2.x +
        t ** 3 * g.p2.x,
      y:
        m ** 3 * g.p1.y +
        3 * m * m * t * g.c1.y +
        3 * m * t * t * g.c2.y +
        t ** 3 * g.p2.y,
    };
  };

  return { d, area: `${d} L${w} ${h} L0 ${h} Z`, pt, at };
}

/** Smart precision for both $85,000 BTC and $0.000412 micro-cap tokens */
export function cryptoDecimals(n: number): number {
  const abs = Math.abs(n);
  if (abs === 0) return 2;
  if (abs >= 1) return 2;
  if (abs >= 0.01) return 4;
  if (abs >= 0.0001) return 6;
  return 8;
}

export function formatCryptoMoney(n: number, decimals?: number): string {
  const d = decimals ?? cryptoDecimals(n);
  return n.toLocaleString("en-US", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
}

export function splitCryptoMoney(n: number): [string, string] {
  const s = formatCryptoMoney(n);
  const dot = s.lastIndexOf(".");
  if (dot === -1) return [s, ""];
  return [s.slice(0, dot), s.slice(dot)];
}

export function formatSignedCrypto(n: number, referencePrice?: number): string {
  const d = cryptoDecimals(referencePrice ?? n);
  return `${n < 0 ? "−" : "+"}$${formatCryptoMoney(Math.abs(n), d)}`;
}

export function formatScrubDate(iso: string | undefined): string {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  return dt.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
