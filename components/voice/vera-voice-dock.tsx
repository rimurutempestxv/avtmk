"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  GripVertical,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { Avatar } from "@/components/base/avatar/avatar";
import { SmoothInput } from "@/components/ui/smooth-input";

type VoiceOption = "Kore" | "Aoede" | "Zephyr" | "Puck";

interface VoiceActionChip {
  type: string;
  label: string;
  href?: string;
  executedOnServer?: boolean;
  invalidateQueries?: string[];
}

interface VoiceMessage {
  id: string;
  role: "user" | "vera";
  text: string;
  audioBase64?: string | null;
  audioMimeType?: string | null;
  contextSummary?: string;
  action?: VoiceActionChip | null;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const VOICE_OPTIONS: Array<{ id: VoiceOption; label: string }> = [
  { id: "Kore", label: "Kore" },
  { id: "Aoede", label: "Aoede" },
  { id: "Zephyr", label: "Zephyr" },
  { id: "Puck", label: "Puck" },
];

const VOICE_STARTERS = [
  "Open Solana's Trader chart",
  "Compare BTC, ETH, and HYPE",
  "Explain what I am looking at on this page",
  "What do market cap and volume mean?",
];

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || "audio/wav" });
  return URL.createObjectURL(blob);
}

export function VeraVoiceDock() {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [voice, setVoice] = useState<VoiceOption>("Kore");
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [inputText, setInputText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [micSupported, setMicSupported] = useState(false);
  const [bars, setBars] = useState<number[]>(() => Array(16).fill(14));
  const [messages, setMessages] = useState<VoiceMessage[]>([
    {
      id: "welcome",
      role: "vera",
      text: "Hey, I am VERA. Ask me anything you do not understand about crypto, charts, trading terms, or anything on this page, and I will explain it out loud in plain English.",
    },
  ]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<VoiceMessage[]>(messages);
  messagesRef.current = messages;

  // Movable floating launcher coordinates (persisted per browser)
  const dockRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const [dockPos, setDockPos] = useState<{ x: number; y: number } | null>(null);
  const [isDraggingDock, setIsDraggingDock] = useState(false);

  const clampDockPos = useCallback((x: number, y: number) => {
    if (typeof window === "undefined") return { x, y };
    const w = dockRef.current?.offsetWidth ?? 210;
    const h = dockRef.current?.offsetHeight ?? 54;
    const pad = 12;
    return {
      x: Math.max(pad, Math.min(window.innerWidth - w - pad, x)),
      y: Math.max(pad, Math.min(window.innerHeight - h - pad, y)),
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem("avt:vera-dock-pos:v1");
      if (saved) {
        const parsed = JSON.parse(saved) as { x?: number; y?: number };
        if (
          typeof parsed.x === "number" &&
          typeof parsed.y === "number" &&
          Number.isFinite(parsed.x) &&
          Number.isFinite(parsed.y)
        ) {
          setDockPos(clampDockPos(parsed.x, parsed.y));
        }
      }
    } catch {
      // Ignore storage errors
    }

    const onResize = () => {
      setDockPos((prev) => (prev ? clampDockPos(prev.x, prev.y) : null));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [clampDockPos]);

  const handleDockPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    const el = dockRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: rect.left,
      originY: rect.top,
      moved: false,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleDockPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 6) {
      drag.moved = true;
      setIsDraggingDock(true);
    }
    if (drag.moved) {
      setDockPos(clampDockPos(drag.originX + dx, drag.originY + dy));
    }
  };

  const handleDockPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);

    if (drag.moved) {
      setIsDraggingDock(false);
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      const finalPos = clampDockPos(drag.originX + dx, drag.originY + dy);
      setDockPos(finalPos);
      try {
        window.localStorage.setItem(
          "avt:vera-dock-pos:v1",
          JSON.stringify(finalPos)
        );
      } catch {
        // Ignore storage errors
      }
    } else {
      setOpen((prev) => !prev);
    }
  };

  const handleDockPointerCancel = () => {
    dragStateRef.current = null;
    setIsDraggingDock(false);
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const w = window as unknown as {
        SpeechRecognition?: unknown;
        webkitSpeechRecognition?: unknown;
      };
      setMicSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    }
  }, []);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking, interimText, open]);

  const stopAudio = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setBars(Array(16).fill(14));
  }, []);

  useEffect(() => {
    return () => {
      stopAudio();
      recognitionRef.current?.stop();
      void audioCtxRef.current?.close();
    };
  }, [stopAudio]);

  // Animate gentle listening pulse while mic is active
  useEffect(() => {
    if (!isListening) return;
    let raf = 0;
    const animate = (t: number) => {
      setBars(
        Array.from({ length: 16 }, (_, i) => {
          const wave = Math.sin(t / 150 + i * 0.55) * 0.5 + 0.5;
          return Math.round(16 + wave * 58);
        })
      );
      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [isListening]);

  const playAudioPayload = useCallback(
    (audioBase64: string | null | undefined, mimeType: string | null | undefined, fallbackText: string) => {
      stopAudio();

      if (audioBase64) {
        try {
          const url = base64ToBlobUrl(audioBase64, mimeType || "audio/wav");
          blobUrlRef.current = url;
          const audio = new Audio(url);
          audioRef.current = audio;

          // Wire Web Audio API AnalyserNode for live frequency bars
          try {
            const Ctx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext: typeof AudioContext })
                .webkitAudioContext;
            if (Ctx) {
              if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
                audioCtxRef.current = new Ctx();
              }
              const ctx = audioCtxRef.current;
              if (ctx.state === "suspended") {
                void ctx.resume();
              }
              const source = ctx.createMediaElementSource(audio);
              const analyser = ctx.createAnalyser();
              analyser.fftSize = 64;
              source.connect(analyser);
              analyser.connect(ctx.destination);

              const freq = new Uint8Array(analyser.frequencyBinCount);
              const draw = () => {
                analyser.getByteFrequencyData(freq);
                const nextBars = Array.from({ length: 16 }, (_, i) => {
                  const val = freq[i + 1] ?? 0;
                  return Math.max(14, Math.min(96, Math.round((val / 255) * 96)));
                });
                setBars(nextBars);
                rafRef.current = requestAnimationFrame(draw);
              };
              audio.onplay = () => {
                setIsSpeaking(true);
                rafRef.current = requestAnimationFrame(draw);
              };
            } else {
              audio.onplay = () => setIsSpeaking(true);
            }
          } catch {
            audio.onplay = () => setIsSpeaking(true);
          }

          audio.onended = () => stopAudio();
          audio.onerror = () => stopAudio();
          void audio.play().catch(() => {
            stopAudio();
          });
          return;
        } catch {
          // Fall through to browser speech synthesis below
        }
      }

      // Graceful browser speech fallback if Gemini TTS audio wasn't returned
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const utter = new SpeechSynthesisUtterance(fallbackText);
        utter.rate = 1.02;
        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => stopAudio();
        utter.onerror = () => stopAudio();
        window.speechSynthesis.speak(utter);
      }
    },
    [stopAudio]
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isThinking) return;

      stopAudio();
      setErrorMsg(null);
      setInputText("");
      setInterimText("");

      const userTurn: VoiceMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        text: trimmed,
      };
      const priorHistory = messagesRef.current
        .filter((m) => m.id !== "welcome")
        .slice(-6)
        .map((m) => ({ role: m.role, text: m.text }));

      setMessages((prev) => [...prev, userTurn]);
      setIsThinking(true);

      try {
        const res = await fetch("/api/vera/talk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: trimmed,
            history: priorHistory,
            voice,
            speak: autoSpeak,
            currentPath: pathname,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error?.message ?? "VERA could not respond right now.");
        }

        const data = json.data as {
          replyText: string;
          audioBase64: string | null;
          audioMimeType: string | null;
          contextSummary?: string;
          action?: VoiceActionChip | null;
        };

        const veraTurn: VoiceMessage = {
          id: `v-${Date.now()}`,
          role: "vera",
          text: data.replyText,
          audioBase64: data.audioBase64,
          audioMimeType: data.audioMimeType,
          contextSummary: data.contextSummary,
          action: data.action ?? null,
        };
        setMessages((prev) => [...prev, veraTurn]);

        // Execute VERA Autopilot actions (cache invalidations & live navigation)
        if (data.action) {
          for (const key of data.action.invalidateQueries ?? []) {
            void queryClient.invalidateQueries({ queryKey: [key] });
          }
          if (
            data.action.href &&
            (data.action.type === "NAVIGATE" ||
              data.action.type === "OPEN_COMPARE" ||
              data.action.type === "RUN_RESEARCH")
          ) {
            router.push(data.action.href);
          }
        }

        if (autoSpeak) {
          playAudioPayload(data.audioBase64, data.audioMimeType, data.replyText);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Something went wrong talking to VERA."
        );
      } finally {
        setIsThinking(false);
      }
    },
    [autoSpeak, isThinking, pathname, playAudioPayload, queryClient, router, stopAudio, voice]
  );

  const toggleMic = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    stopAudio();
    setErrorMsg(null);

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const RecognitionCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!RecognitionCtor) {
      setErrorMsg(
        "Voice microphone works best in Chrome, Edge, or Safari. You can still type below and VERA will talk back."
      );
      return;
    }

    try {
      const recognition = new RecognitionCtor();
      recognition.lang = "en-US";
      recognition.interimResults = true;
      recognition.continuous = false;

      let finalTranscript = "";
      recognition.onresult = (event) => {
        let interim = "";
        for (let i = 0; i < event.results.length; i++) {
          const r = event.results[i];
          if (!r) continue;
          const piece = r[0]?.transcript ?? "";
          if (r.isFinal) {
            finalTranscript += piece;
          } else {
            interim += piece;
          }
        }
        setInterimText((finalTranscript + " " + interim).trim());
      };

      recognition.onerror = (ev) => {
        setIsListening(false);
        if (ev.error && ev.error !== "no-speech" && ev.error !== "aborted") {
          setErrorMsg(`Microphone error: ${ev.error}`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        const spoken = finalTranscript.trim();
        if (spoken) {
          void sendMessage(spoken);
        }
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      setInterimText("");
      recognition.start();
    } catch {
      setIsListening(false);
      setErrorMsg("Could not start microphone. Check browser mic permissions.");
    }
  };

  // Compute smart studio panel anchor relative to the movable VERA button
  const panelAnchorStyle: React.CSSProperties | undefined = (() => {
    if (!dockPos || typeof window === "undefined" || window.innerWidth < 640) {
      return undefined;
    }
    const panelW = 400;
    const gap = 14;
    const dockH = dockRef.current?.offsetHeight ?? 54;
    const dockW = dockRef.current?.offsetWidth ?? 210;
    const openBelow = dockPos.y < window.innerHeight * 0.42;
    const left = Math.max(
      16,
      Math.min(
        window.innerWidth - panelW - 16,
        dockPos.x + dockW / 2 - panelW / 2
      )
    );
    if (openBelow) {
      return {
        left,
        top: Math.min(window.innerHeight - 260, dockPos.y + dockH + gap),
        right: "auto",
        bottom: "auto",
      };
    }
    return {
      left,
      bottom: Math.max(16, window.innerHeight - dockPos.y + gap),
      right: "auto",
      top: "auto",
    };
  })();

  const isLiveActive = isSpeaking || isListening;

  return (
    <>
      {/* Movable Floating VERA Orbital Voice Launcher */}
      <div
        ref={dockRef}
        className="fixed z-40 flex items-center gap-2 select-none"
        style={
          dockPos
            ? { left: dockPos.x, top: dockPos.y, touchAction: "none" }
            : { right: 20, bottom: 20, touchAction: "none" }
        }
      >
        {isSpeaking && !open && (
          <button
            type="button"
            onClick={stopAudio}
            aria-label="Stop VERA speaking"
            className="h-11 w-11 rounded-full border border-sky-400/35 bg-[#0c0d12]/95 text-white shadow-xl inline-flex items-center justify-center hover:bg-[#161822] cursor-pointer transition-colors"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
          </button>
        )}

        <div
          className="vera-orb-shell"
          data-dragging={isDraggingDock ? "true" : undefined}
          data-active={isLiveActive || open ? "true" : undefined}
        >
          <button
            type="button"
            onPointerDown={handleDockPointerDown}
            onPointerMove={handleDockPointerMove}
            onPointerUp={handleDockPointerUp}
            onPointerCancel={handleDockPointerCancel}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setOpen((prev) => !prev);
              }
            }}
            aria-expanded={open}
            aria-label={
              open
                ? "Close VERA voice studio (drag to move)"
                : "Talk to VERA voice assistant (drag to move)"
            }
            title="Click to talk to VERA · Drag anywhere to move"
            className={`vera-orb-inner group relative flex items-center gap-2.5 rounded-full pl-2 pr-3.5 py-1.5 text-white border-0 outline-none ${
              isDraggingDock ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            {/* VERA Resonance Mark Avatar with Live Halo */}
            <span className="relative inline-flex shrink-0 items-center justify-center">
              {(isLiveActive || open) && (
                <span
                  aria-hidden="true"
                  className="avt-radar-ring pointer-events-none absolute -inset-1 rounded-full border border-sky-400/60"
                />
              )}
              <Avatar
                size="md"
                src="/brand/vera-logo.jpg"
                alt="VERA"
                className="bg-[#0a0a0c] ring-1 ring-sky-400/45"
                aria-hidden="true"
              />
              <span
                aria-hidden="true"
                className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#0c0d12] ${
                  isListening
                    ? "bg-rose-400 motion-safe:animate-pulse"
                    : isSpeaking
                      ? "bg-sky-400 motion-safe:animate-pulse"
                      : "bg-emerald-400"
                }`}
              />
            </span>

            {/* Label + Status Sub-line */}
            <span className="flex flex-col items-start text-left leading-tight pr-0.5">
              <span className="font-display text-[13px] font-semibold tracking-[-0.01em] text-white">
                {isListening
                  ? "Listening..."
                  : isSpeaking
                    ? "VERA Speaking"
                    : open
                      ? "Close VERA"
                      : "Talk to VERA"}
              </span>
              <span className="text-[10px] font-medium text-sky-300/80">
                {isDraggingDock
                  ? "Drop anywhere"
                  : isLiveActive
                    ? `${voice} live voice`
                    : "AI Voice · Drag"}
              </span>
            </span>

            {/* Live Mini Soundwave Bars + Subtle Drag Grip */}
            <span
              className="flex items-center gap-0.5 h-4 pl-1"
              aria-hidden="true"
            >
              {[0, 1, 2, 3].map((idx) => {
                const liveH = isLiveActive
                  ? Math.max(4, Math.min(16, Math.round((bars[idx * 3] ?? 24) / 6)))
                  : 12;
                return (
                  <span
                    key={idx}
                    className={`w-[2.5px] rounded-full bg-gradient-to-t from-sky-400 to-indigo-300 ${
                      isLiveActive ? "" : "vera-eq-idle"
                    }`}
                    style={{
                      height: `${liveH}px`,
                      animationDelay: `${idx * 170}ms`,
                      transition: isLiveActive ? "height 75ms ease-out" : undefined,
                    }}
                  />
                );
              })}
            </span>

            <GripVertical
              className="h-3.5 w-3.5 text-white/35 group-hover:text-white/75 transition-colors -mr-1"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* VERA Voice Studio Panel */}
      {open && (
        <section
          aria-label="VERA live voice conversation"
          style={panelAnchorStyle}
          className="fixed bottom-20 right-4 left-4 sm:left-auto sm:right-5 sm:w-[400px] z-50 rounded-[24px] border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden flex flex-col max-h-[78vh]"
        >
          {/* Studio Header */}
          <div className="px-4 py-3.5 border-b border-[var(--border-soft)] flex items-center justify-between gap-2 bg-[var(--surface-elevated)]/60">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative">
                {isSpeaking && (
                  <span
                    aria-hidden="true"
                    className="avt-radar-ring pointer-events-none absolute -inset-1 rounded-full border border-blue-400/50"
                  />
                )}
                <Avatar
                  size="md"
                  src="/brand/vera-logo.jpg"
                  alt="VERA"
                  className="bg-[#0a0a0c] ring-1 ring-sky-400/35"
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0">
                <p className="font-display text-[14.5px] font-semibold text-[var(--ink)] m-0 leading-tight">
                  VERA Voice
                </p>
                <p className="text-[11.5px] text-[var(--muted)] m-0 truncate">
                  {isListening
                    ? "Listening to you..."
                    : isThinking
                      ? "Checking live CoinMarketCap data..."
                      : isSpeaking
                        ? `Speaking with ${voice} voice`
                        : "Live talking crypto guide"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (autoSpeak) stopAudio();
                  setAutoSpeak((v) => !v);
                }}
                title={autoSpeak ? "Mute voice replies" : "Unmute voice replies"}
                aria-label={autoSpeak ? "Mute voice replies" : "Unmute voice replies"}
                className="h-8 w-8 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-elevated)] inline-flex items-center justify-center cursor-pointer"
              >
                {autoSpeak ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 text-[var(--muted)]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopAudio();
                  setMessages([
                    {
                      id: "welcome",
                      role: "vera",
                      text: "Fresh start. Ask me anything about live crypto prices, market mood, or trending coins.",
                    },
                  ]);
                }}
                title="Clear conversation"
                aria-label="Clear conversation"
                className="h-8 w-8 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--muted-dark)] hover:text-[var(--ink)] hover:bg-[var(--surface-elevated)] inline-flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close voice panel"
                className="h-8 w-8 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--muted-dark)] hover:text-[var(--ink)] hover:bg-[var(--surface-elevated)] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Live Audio Waveform + Voice Picker Bar */}
          <div className="px-4 py-3 border-b border-[var(--border-soft)] flex items-center justify-between gap-3 bg-[var(--bg)]/50">
            <div
              className="flex items-center gap-[3px] h-8 flex-1"
              aria-hidden="true"
            >
              {bars.map((height, idx) => (
                <span
                  key={idx}
                  className="w-[3px] rounded-full transition-[height] duration-75"
                  style={{
                    height: `${Math.max(14, height)}%`,
                    backgroundColor: isListening
                      ? "#10b981"
                      : isSpeaking
                        ? "var(--ink)"
                        : "var(--border)",
                  }}
                />
              ))}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {VOICE_OPTIONS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVoice(v.id)}
                  className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer border transition-colors ${
                    voice === v.id
                      ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)]"
                      : "bg-transparent text-[var(--muted)] border-[var(--border)] hover:text-[var(--ink)]"
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          {/* Conversation Transcript */}
          <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3 min-h-[210px] max-h-[330px]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-[16px] px-3.5 py-2.5 text-[13.5px] leading-relaxed ${
                    msg.role === "user"
                      ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                      : "border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)]"
                  }`}
                >
                  <p className="m-0">{msg.text}</p>
                  {msg.action && (
                    <div className="mt-2">
                      {msg.action.href ? (
                        <Link
                          href={msg.action.href}
                          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/12 px-2.5 py-1 text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                        >
                          <Zap className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{msg.action.label}</span>
                          <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/12 px-2.5 py-1 text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                          <Zap className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {msg.action.label}
                        </span>
                      )}
                    </div>
                  )}
                  {msg.role === "vera" && msg.id !== "welcome" && (
                    <div className="mt-2 pt-1.5 border-t border-[var(--border-soft)] flex items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
                      <span className="truncate">{msg.contextSummary ?? "Live CMC"}</span>
                      <button
                        type="button"
                        onClick={() =>
                          playAudioPayload(msg.audioBase64, msg.audioMimeType, msg.text)
                        }
                        className="inline-flex items-center gap-1 text-[var(--ink)] font-medium hover:underline bg-transparent border-0 p-0 cursor-pointer shrink-0"
                      >
                        <Volume2 className="h-3 w-3" />
                        Replay
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {interimText && (
              <div className="flex justify-end">
                <div className="max-w-[88%] rounded-[16px] border border-dashed border-[var(--border)] px-3.5 py-2 text-[13px] text-[var(--muted-dark)] italic">
                  {interimText}
                </div>
              </div>
            )}

            {isThinking && (
              <div className="flex items-center gap-2 text-[12.5px] text-[var(--muted)]">
                <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" />
                <span>VERA is checking live numbers and preparing her voice...</span>
              </div>
            )}

            {errorMsg && (
              <p className="text-[12px] text-[var(--neg)] m-0">{errorMsg}</p>
            )}

            <div ref={transcriptEndRef} />
          </div>

          {/* Starter Prompts on First Turn */}
          {messages.length <= 1 && !isThinking && (
            <div className="px-4 pb-2 flex flex-wrap gap-1.5">
              {VOICE_STARTERS.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => void sendMessage(starter)}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface-elevated)]/75 hover:bg-[var(--surface-hover)] px-2.5 py-1 text-[11.5px] text-[var(--ink)] cursor-pointer transition-colors"
                >
                  {starter}
                </button>
              ))}
            </div>
          )}

          {/* Voice + Text Controls */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(inputText);
            }}
            className="p-3 border-t border-[var(--border-soft)] bg-[var(--surface)] flex items-center gap-2"
          >
            <button
              type="button"
              onClick={toggleMic}
              disabled={isThinking}
              aria-label={isListening ? "Stop listening" : "Speak to VERA"}
              title={
                micSupported
                  ? isListening
                    ? "Stop listening"
                    : "Tap to speak"
                  : "Voice input requires Chrome, Edge, or Safari"
              }
              className={`h-10 w-10 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer transition-all border ${
                isListening
                  ? "bg-emerald-500 text-white border-emerald-400 shadow-lg scale-105"
                  : "bg-[var(--surface-elevated)] text-[var(--ink)] border-[var(--border)] hover:border-[var(--muted)]"
              }`}
            >
              {isListening ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>

            <SmoothInput
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                isListening ? "Listening..." : "Say or type anything..."
              }
              disabled={isThinking}
              wrapperClassName="px-3.5 py-2 rounded-full flex-1"
              className="text-[13.5px]"
            />

            {isSpeaking ? (
              <button
                type="button"
                onClick={stopAudio}
                aria-label="Stop VERA speaking"
                className="h-10 w-10 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={isThinking || !inputText.trim()}
                aria-label="Send message to VERA"
                className="btn-3d-primary h-10 w-10 !p-0 shrink-0 disabled:opacity-45"
              >
                {isThinking ? (
                  <Loader2 className="h-4 w-4 motion-safe:animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </button>
            )}
          </form>
        </section>
      )}
    </>
  );
}
