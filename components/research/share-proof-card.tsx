"use client";

import { useState } from "react";
import { Check, Copy, Download, Share2 } from "lucide-react";
import type { ResearchReportResponse } from "@/src/shared/types";

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length >= maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines && words.length > 0) {
    const last = lines[maxLines - 1] ?? "";
    if (!text.endsWith(last) && !last.endsWith("...")) {
      lines[maxLines - 1] = last.slice(0, Math.max(0, last.length - 3)) + "...";
    }
  }
  return lines;
}

export function ShareProofCard({
  report,
}: {
  report: ResearchReportResponse;
}) {
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const summaryClean = (report.executiveSummary ?? "").replace(/\s*—\s*/g, ", ");
  const shareText = [
    `AVT Verified Crypto Check: ${report.question}`,
    "",
    summaryClean,
    "",
    "Verified with live CoinMarketCap data on https://avtmk.vercel.app",
  ].join("\n");

  const handleCopy = () => {
    void navigator.clipboard?.writeText(shareText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadPng = async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 675;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Matte obsidian card background
    ctx.fillStyle = "#0a0a0a";
    ctx.fillRect(0, 0, 1200, 675);

    // Outer subtle rounded border panel
    ctx.fillStyle = "#131314";
    ctx.strokeStyle = "#26262a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(36, 36, 1128, 603, 28);
    ctx.fill();
    ctx.stroke();

    // Draw official AVT brand emblem in top-left header
    try {
      const logoImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = "/brand/avt-logo.jpg";
      });
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(76, 68, 42, 42, 11);
      ctx.clip();
      ctx.drawImage(logoImg, 76, 68, 42, 42);
      ctx.restore();
      ctx.strokeStyle = "#2e2e34";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(76, 68, 42, 42, 11);
      ctx.stroke();
    } catch {
      // Continue cleanly if logo image fails to load
    }

    // Header badge: AVT · Ask · Verify · Trust
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 24px system-ui, -apple-system, sans-serif";
    ctx.fillText("AVT", 132, 97);
    ctx.fillStyle = "#8a8a95";
    ctx.font = "500 18px system-ui, -apple-system, sans-serif";
    ctx.fillText("Ask · Verify · Trust", 192, 97);

    // Verified Live CMC Pill on top right
    ctx.fillStyle = "rgba(16, 185, 129, 0.14)";
    ctx.strokeStyle = "rgba(16, 185, 129, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(920, 68, 204, 38, 19);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#34d399";
    ctx.font = "600 15px system-ui, -apple-system, sans-serif";
    ctx.fillText("Verified Live Data", 955, 92);

    // Question headline
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 34px system-ui, -apple-system, sans-serif";
    const qLines = wrapCanvasText(ctx, report.question, 1048, 2);
    qLines.forEach((l, i) => {
      ctx.fillText(l, 76, 168 + i * 44);
    });

    // Executive summary body
    const bodyStartY = 168 + qLines.length * 44 + 26;
    ctx.fillStyle = "#d4d4d8";
    ctx.font = "400 22px system-ui, -apple-system, sans-serif";
    const sLines = wrapCanvasText(ctx, summaryClean, 1048, 5);
    sLines.forEach((l, i) => {
      ctx.fillText(l, 76, bodyStartY + i * 33);
    });

    // Top 3 Key Numbers cards at bottom
    const topCalcs = report.calculations.slice(0, 3);
    if (topCalcs.length > 0) {
      const cardY = 468;
      const cardW = 332;
      const gap = 26;
      topCalcs.forEach((calc, i) => {
        const x = 76 + i * (cardW + gap);
        ctx.fillStyle = "#1b1b1e";
        ctx.strokeStyle = "#2b2b30";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(x, cardY, cardW, 96, 16);
        ctx.fill();
        ctx.stroke();

        const label = calc.metric.replaceAll("_", " ").slice(0, 26);
        ctx.fillStyle = "#8a8a95";
        ctx.font = "600 14px system-ui, -apple-system, sans-serif";
        ctx.fillText(
          `${calc.assetSymbol ? `${calc.assetSymbol} · ` : ""}${label}`,
          x + 18,
          cardY + 32
        );

        const valStr = `${calc.value ?? "N/A"}${calc.unit ? ` ${calc.unit}` : ""}`;
        ctx.fillStyle = valStr.startsWith("-") ? "#fb7185" : "#34d399";
        ctx.font = "700 26px ui-monospace, monospace";
        ctx.fillText(valStr, x + 18, cardY + 72);
      });
    }

    // Footer bar
    ctx.fillStyle = "#7c7c85";
    ctx.font = "500 15px ui-monospace, monospace";
    const dateStr = report.generatedAt.slice(0, 16).replace("T", " ") + " UTC";
    ctx.fillText(
      `Source: CoinMarketCap · Checked ${dateStr} · avtmk.vercel.app`,
      76,
      610
    );

    const dataUrl = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = "avt-proof-card.png";
    a.click();

    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 1800);
  };

  const xShareUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(
    `${report.question}\n\n${summaryClean.slice(0, 170)}...\n\nChecked live on AVT: https://avtmk.vercel.app`
  )}`;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] px-3 py-1.5 text-[12px] font-medium text-[var(--ink)] transition-colors cursor-pointer"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-500" />
            Copied
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" />
            Copy
          </>
        )}
      </button>

      <button
        type="button"
        onClick={handleDownloadPng}
        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] px-3 py-1.5 text-[12px] font-medium text-[var(--ink)] transition-colors cursor-pointer"
      >
        {downloaded ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-500" />
            Saved PNG
          </>
        ) : (
          <>
            <Download className="h-3.5 w-3.5" />
            Proof Card
          </>
        )}
      </button>

      <a
        href={xShareUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] px-3 py-1.5 text-[12px] font-medium text-[var(--ink)] transition-colors"
      >
        <Share2 className="h-3.5 w-3.5" />
        Share
      </a>
    </div>
  );
}
