"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Loader2, Play, Radio, Square } from "lucide-react";
import { Avatar } from "@/components/base/avatar/avatar";
import { MagicCard } from "@/components/ui/magic-card";

type VoiceOption = "Kore" | "Aoede" | "Zephyr" | "Puck";

interface BriefingPayload {
  script: string;
  audioBase64: string | null;
  audioMimeType: string | null;
  voice: VoiceOption;
  usedGeminiVoice: boolean;
  generatedAt: string;
  dataMode: "LIVE" | "DEMO_FIXTURE";
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return URL.createObjectURL(
    new Blob([bytes], { type: mimeType || "audio/wav" })
  );
}

function fmtSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function DailyBriefingCard() {
  const [voice, setVoice] = useState<VoiceOption>("Kore");
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [showScript, setShowScript] = useState(false);
  const [briefing, setBriefing] = useState<BriefingPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(30);
  const [bars, setBars] = useState<number[]>(() =>
    Array.from({ length: 24 }, (_, i) => 22 + ((i * 17) % 34))
  );

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobRef = useRef<string | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (blobRef.current) {
      URL.revokeObjectURL(blobRef.current);
      blobRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlaying(false);
    setProgress(0);
    setElapsed(0);
    setBars(Array.from({ length: 24 }, (_, i) => 22 + ((i * 17) % 34)));
  }, []);

  useEffect(() => {
    return () => {
      stop();
      void ctxRef.current?.close();
    };
  }, [stop]);

  const playPayload = useCallback(
    (payload: BriefingPayload) => {
      stop();
      if (payload.audioBase64) {
        const url = base64ToBlobUrl(
          payload.audioBase64,
          payload.audioMimeType || "audio/wav"
        );
        blobRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;

        audio.onloadedmetadata = () => {
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            setDuration(audio.duration);
          }
        };

        try {
          const Ctx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext })
              .webkitAudioContext;
          if (Ctx) {
            if (!ctxRef.current || ctxRef.current.state === "closed") {
              ctxRef.current = new Ctx();
            }
            const ctx = ctxRef.current;
            if (ctx.state === "suspended") void ctx.resume();
            const src = ctx.createMediaElementSource(audio);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 64;
            src.connect(analyser);
            analyser.connect(ctx.destination);

            const freq = new Uint8Array(analyser.frequencyBinCount);
            const draw = () => {
              analyser.getByteFrequencyData(freq);
              setBars(
                Array.from({ length: 24 }, (_, i) => {
                  const v = freq[(i % 16) + 1] ?? 0;
                  return Math.max(16, Math.min(98, Math.round((v / 255) * 98)));
                })
              );
              if (audio.duration > 0) {
                setElapsed(audio.currentTime);
                setProgress(Math.min(100, (audio.currentTime / audio.duration) * 100));
              }
              rafRef.current = requestAnimationFrame(draw);
            };
            audio.onplay = () => {
              setPlaying(true);
              rafRef.current = requestAnimationFrame(draw);
            };
          } else {
            audio.onplay = () => setPlaying(true);
          }
        } catch {
          audio.onplay = () => setPlaying(true);
        }

        audio.onended = () => stop();
        audio.onerror = () => stop();
        void audio.play().catch(() => stop());
        return;
      }

      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const utter = new SpeechSynthesisUtterance(payload.script);
        utter.onstart = () => setPlaying(true);
        utter.onend = () => stop();
        utter.onerror = () => stop();
        window.speechSynthesis.speak(utter);
      }
    },
    [stop]
  );

  const handlePlayToggle = async () => {
    if (playing) {
      stop();
      return;
    }
    if (briefing && briefing.voice === voice) {
      playPayload(briefing);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/vera/briefing?voice=${encodeURIComponent(voice)}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Could not load today's briefing.");
      }
      const data = json.data as BriefingPayload;
      setBriefing(data);
      playPayload(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not load today's briefing."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <MagicCard className="rounded-[24px]">
      <div className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Left: VERA Radio Identity */}
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative shrink-0">
              {playing && (
                <span
                  aria-hidden="true"
                  className="avt-radar-ring pointer-events-none absolute -inset-1 rounded-full border border-blue-400/55"
                />
              )}
              <Avatar
                size="lg"
                src="/brand/vera-logo.jpg"
                alt="VERA"
                className="bg-[#0a0a0c] ring-1 ring-sky-400/35"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--muted)]">
                  <Radio className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  30-Second Daily Market Briefing
                </span>
                <span className="font-mono-num text-[10.5px] rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-0.5 text-[var(--muted)]">
                  VERA Voice
                </span>
              </div>
              <h2 className="font-display text-[17px] sm:text-[18px] font-semibold text-[var(--ink)] m-0 mt-0.5">
                Hear today&apos;s crypto market in 30 seconds
              </h2>
              <p className="text-[12.5px] text-[var(--muted)] m-0">
                Live Bitcoin move, Fear &amp; Greed mood, strongest crypto group, and top trending coin.
              </p>
            </div>
          </div>

          {/* Right: Play Button + Voice Picker */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] p-0.5">
              {(["Kore", "Aoede", "Zephyr", "Puck"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    if (playing) stop();
                    setVoice(v);
                  }}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer border-0 transition-colors ${
                    voice === v
                      ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                      : "bg-transparent text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handlePlayToggle()}
              disabled={loading}
              className="btn-3d-primary px-5 py-2.5 text-[13px] disabled:opacity-55"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                  Generating...
                </>
              ) : playing ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  Stop Briefing
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  Play Briefing
                </>
              )}
            </button>
          </div>
        </div>

        {/* Audio Waveform & Progress Bar */}
        <div className="flex items-center gap-3 rounded-[16px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/60 px-4 py-2.5">
          <div className="flex items-center gap-[3px] h-7 shrink-0" aria-hidden="true">
            {bars.map((h, i) => (
              <span
                key={i}
                className="w-[2.5px] rounded-full transition-[height] duration-75"
                style={{
                  height: `${Math.max(18, h)}%`,
                  backgroundColor: playing ? "var(--ink)" : "var(--border)",
                }}
              />
            ))}
          </div>

          <div className="flex-1 h-1.5 rounded-full bg-[var(--surface)] overflow-hidden border border-[var(--border-soft)]">
            <div
              className="h-full rounded-full bg-[var(--ink)] transition-[width] duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>

          <span className="font-mono-num text-[11.5px] text-[var(--muted)] shrink-0">
            {fmtSec(elapsed)} / {fmtSec(duration)}
          </span>

          {briefing?.script && (
            <button
              type="button"
              onClick={() => setShowScript((v) => !v)}
              className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--muted-dark)] hover:text-[var(--ink)] bg-transparent border-0 p-0 cursor-pointer shrink-0"
            >
              Transcript
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${showScript ? "rotate-180" : ""}`}
              />
            </button>
          )}
        </div>

        {errorMsg && (
          <p className="text-[12.5px] text-[var(--neg)] m-0">{errorMsg}</p>
        )}

        {showScript && briefing?.script && (
          <p className="text-[13.5px] leading-relaxed text-[var(--muted-dark)] rounded-[14px] border border-[var(--border-soft)] bg-[var(--bg)]/60 p-3.5 m-0">
            {briefing.script}
          </p>
        )}
      </div>
    </MagicCard>
  );
}
