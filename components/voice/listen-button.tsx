"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Square, Volume2 } from "lucide-react";

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: mimeType || "audio/wav" }));
}

export function ListenButton({
  text,
  label = "Listen",
  voice = "Kore",
}: {
  text: string;
  label?: string;
  voice?: "Kore" | "Aoede" | "Zephyr" | "Puck";
}) {
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlaying(false);
  }, []);

  useEffect(() => () => stop(), [stop]);

  const handleToggle = async () => {
    if (playing) {
      stop();
      return;
    }
    if (!text.trim() || loading) return;

    setLoading(true);
    try {
      const res = await fetch("/api/vera/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.slice(0, 800), voice }),
      });
      const json = await res.json();
      const audioBase64 = json?.data?.audioBase64 as string | null | undefined;
      const mimeType = json?.data?.audioMimeType as string | null | undefined;

      if (audioBase64) {
        const url = base64ToBlobUrl(audioBase64, mimeType || "audio/wav");
        blobUrlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onplay = () => setPlaying(true);
        audio.onended = () => stop();
        audio.onerror = () => stop();
        await audio.play();
      } else if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const utter = new SpeechSynthesisUtterance(text.slice(0, 800));
        utter.onstart = () => setPlaying(true);
        utter.onend = () => stop();
        utter.onerror = () => stop();
        window.speechSynthesis.speak(utter);
      }
    } catch {
      stop();
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleToggle()}
      disabled={loading}
      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] px-3 py-1.5 text-[12px] font-semibold text-[var(--ink)] transition-colors cursor-pointer disabled:opacity-55 shrink-0"
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />
      ) : playing ? (
        <Square className="h-3 w-3 fill-current" aria-hidden="true" />
      ) : (
        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span>{loading ? "Loading voice..." : playing ? "Stop" : label}</span>
    </button>
  );
}
