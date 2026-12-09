"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Bell,
  Check,
  Clock,
  Copy,
  Lock,
  LogOut,
  Search,
  ShieldCheck,
  Star,
  User,
  Wallet,
} from "lucide-react";
import SplitText from "@/components/SplitText";
import { Avatar } from "@/components/base/avatar/avatar";
import type { SessionApiResponse } from "@/components/layout/app-shell";
import { ResearchButton } from "@/components/ui/avt-action-buttons";
import { AvtLogo } from "@/components/ui/brand-logos";
import { formatIsoShort } from "@/components/ui/format";
import { Input } from "@/components/ui/input";
import { MagicCard } from "@/components/ui/magic-card";
import { DataModeBadge } from "@/components/ui/status-badges";
import { TokenLogo } from "@/components/ui/token-logo";
import type { PriceAlertDTO, WatchlistDTO } from "@/src/modules/alerts/service";
import type { ResearchReportResponse } from "@/src/shared/types";

interface LocalProfilePrefs {
  displayName: string;
  focus: "Beginner" | "Swing Trader" | "Long-Term Holder" | "Researcher";
  preferredVoice: "Kore" | "Aoede" | "Zephyr" | "Puck";
}

const DEFAULT_PREFS: LocalProfilePrefs = {
  displayName: "",
  focus: "Researcher",
  preferredVoice: "Kore",
};

const FOCUS_OPTIONS: ReadonlyArray<LocalProfilePrefs["focus"]> = [
  "Beginner",
  "Swing Trader",
  "Long-Term Holder",
  "Researcher",
];

const VOICE_OPTIONS: ReadonlyArray<LocalProfilePrefs["preferredVoice"]> = [
  "Kore",
  "Aoede",
  "Zephyr",
  "Puck",
];

function profilePrefsKey(walletAddress: string): string {
  return `avt:profile-prefs:v1:${walletAddress.toLowerCase()}`;
}

export default function ProfilePage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [prefs, setPrefs] = useState<LocalProfilePrefs>(DEFAULT_PREFS);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [searchFilter, setSearchFilter] = useState("");

  const sessionQuery = useQuery<SessionApiResponse>({
    queryKey: ["auth-session"],
    queryFn: async () => {
      const res = await fetch("/api/auth/session");
      return res.json();
    },
  });

  const authUser = sessionQuery.data?.data?.user ?? null;
  const walletScope = authUser?.walletAddress ?? "guest";

  // Load private profile customization for THIS connected wallet
  useEffect(() => {
    if (!authUser || typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(
        profilePrefsKey(authUser.walletAddress)
      );
      if (!raw) {
        setPrefs(DEFAULT_PREFS);
        return;
      }
      const parsed = JSON.parse(raw) as Partial<LocalProfilePrefs>;
      setPrefs({
        displayName:
          typeof parsed.displayName === "string" ? parsed.displayName : "",
        focus: FOCUS_OPTIONS.includes(parsed.focus as LocalProfilePrefs["focus"])
          ? (parsed.focus as LocalProfilePrefs["focus"])
          : "Researcher",
        preferredVoice: VOICE_OPTIONS.includes(
          parsed.preferredVoice as LocalProfilePrefs["preferredVoice"]
        )
          ? (parsed.preferredVoice as LocalProfilePrefs["preferredVoice"])
          : "Kore",
      });
    } catch {
      setPrefs(DEFAULT_PREFS);
    }
  }, [authUser]);

  const historyQuery = useQuery<{
    success: boolean;
    data: { reports: ResearchReportResponse[] };
  }>({
    queryKey: ["research-history", walletScope],
    enabled: Boolean(authUser),
    queryFn: async () => {
      const res = await fetch("/api/research?limit=30");
      return res.json();
    },
  });

  const watchlistQuery = useQuery<{ success: boolean; data: WatchlistDTO }>({
    queryKey: ["watchlist", walletScope],
    enabled: Boolean(authUser),
    queryFn: async () => {
      const res = await fetch("/api/watchlists");
      return res.json();
    },
  });

  const alertsQuery = useQuery<{
    success: boolean;
    data: { alerts: PriceAlertDTO[] };
  }>({
    queryKey: ["alerts", walletScope],
    enabled: Boolean(authUser),
    queryFn: async () => {
      const res = await fetch("/api/alerts");
      return res.json();
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await fetch("/api/auth/logout", { method: "POST" });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["auth-session"] }),
        queryClient.invalidateQueries({ queryKey: ["research-history"] }),
        queryClient.invalidateQueries({ queryKey: ["evidence-ledger-reports"] }),
        queryClient.invalidateQueries({ queryKey: ["watchlist"] }),
        queryClient.invalidateQueries({ queryKey: ["alerts"] }),
      ]);
      router.push("/login");
    },
  });

  const handleSavePrefs = (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        profilePrefsKey(authUser.walletAddress),
        JSON.stringify(prefs)
      );
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 1800);
    } catch {
      // Ignore storage failures
    }
  };

  const handleCopyAddress = async () => {
    if (!authUser) return;
    try {
      await navigator.clipboard.writeText(authUser.walletAddress);
      setCopiedAddr(true);
      setTimeout(() => setCopiedAddr(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const reports = historyQuery.data?.data?.reports ?? [];
  const watchlistItems = watchlistQuery.data?.data?.items ?? [];
  const alerts = alertsQuery.data?.data?.alerts ?? [];

  const filteredReports = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter(
      (r) =>
        r.question.toLowerCase().includes(q) ||
        (r.executiveSummary ?? "").toLowerCase().includes(q)
    );
  }, [reports, searchFilter]);

  if (sessionQuery.isLoading) {
    return (
      <div className="wrap py-16">
        <div className="skeleton h-48 rounded-[24px]" />
      </div>
    );
  }

  if (!authUser) {
    return (
      <div className="wrap py-16">
        <div className="mx-auto max-w-lg">
          <MagicCard className="rounded-[24px]">
            <div className="p-7 text-center space-y-4">
              <div className="flex justify-center">
                <AvtLogo size={52} rounded="rounded-[16px]" />
              </div>
              <h1 className="font-display text-[28px] font-bold tracking-[-0.03em] text-[var(--ink)] m-0">
                Your Private AVT Profile
              </h1>
              <p className="text-[14.5px] text-[var(--muted)] m-0">
                Connect your EVM or Solana wallet to get your own private
                profile, private AI search history, saved watchlists, price
                alerts, and per-coin Trader chart drawings.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link
                  href="/login"
                  className="btn-3d-primary px-6 py-2.5 text-[14px]"
                >
                  <Wallet className="h-4 w-4" />
                  Connect Wallet
                </Link>
                <ResearchButton href="/research" size="md">
                  Try as Guest
                </ResearchButton>
              </div>
            </div>
          </MagicCard>
        </div>
      </div>
    );
  }

  const avatarColor = authUser.walletChain === "EVM" ? "blue" : "lime";
  const avatarInitials = prefs.displayName.trim()
    ? prefs.displayName.trim().slice(0, 2).toUpperCase()
    : authUser.walletChain === "EVM"
      ? "E"
      : "S";

  return (
    <div className="wrap py-10 space-y-8">
      {/* Header Identity Banner */}
      <MagicCard className="rounded-[26px]">
        <div className="p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <Avatar
              size="lg"
              color={avatarColor}
              initials={avatarInitials}
              className="!size-14 !text-[20px] ring-2 ring-[var(--border)]"
              aria-label="Personal wallet profile avatar"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <SplitText
                  text={prefs.displayName.trim() || `${authUser.walletChain} Member`}
                  tag="h1"
                  trigger="load"
                  effect="rise"
                  delay={20}
                  duration={0.6}
                  textAlign="left"
                  className="font-display text-[24px] sm:text-[30px] font-bold tracking-[-0.03em] leading-tight text-[var(--ink)] m-0"
                />
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <Lock className="h-3 w-3" />
                  Private Workspace
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-mono-num text-[var(--muted)]">
                <span>{authUser.walletChain}</span>
                <span>·</span>
                <span className="text-[var(--ink)] truncate max-w-[260px] sm:max-w-md">
                  {authUser.walletAddress}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyAddress()}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-0.5 text-[11px] text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  {copiedAddr ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              {authUser.createdAt && (
                <p className="text-[11.5px] text-[var(--muted)] m-0">
                  Member since {formatIsoShort(authUser.createdAt)} · Verified via
                  standard off-chain wallet signature
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <ResearchButton href="/research" size="sm">
              New Search
            </ResearchButton>
            <button
              type="button"
              onClick={() => logoutMutation.mutate()}
              disabled={logoutMutation.isPending}
              className="btn-3d-secondary !min-h-[36px] px-4 py-1.5 text-[12.5px] text-[var(--neg)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Disconnect
            </button>
          </div>
        </div>
      </MagicCard>

      {/* Personal Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-1">
          <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--muted)]">
            <Search className="h-3.5 w-3.5" />
            My Private Searches
          </span>
          <p className="font-display text-[28px] font-bold font-mono-num text-[var(--ink)] m-0">
            {reports.length || authUser.queryCount}
          </p>
          <p className="text-[12px] text-[var(--muted)] m-0">
            Visible only when this wallet is connected
          </p>
        </div>

        <div className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-1">
          <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--muted)]">
            <Star className="h-3.5 w-3.5" />
            My Watchlist Coins
          </span>
          <p className="font-display text-[28px] font-bold font-mono-num text-[var(--ink)] m-0">
            {watchlistItems.length || authUser.watchlistCount || 0}
          </p>
          <Link
            href="/watchlist"
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ink)] hover:underline"
          >
            Manage watchlist <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-1">
          <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--muted)]">
            <Bell className="h-3.5 w-3.5" />
            My Active Price Alerts
          </span>
          <p className="font-display text-[28px] font-bold font-mono-num text-[var(--ink)] m-0">
            {alerts.length || authUser.alertCount || 0}
          </p>
          <Link
            href="/watchlist"
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ink)] hover:underline"
          >
            Manage alerts <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* Main Split: Private Search History (Left) + Personal Preferences & Saved Coins (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Private Search History */}
        <section className="lg:col-span-2 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[20px] font-semibold text-[var(--ink)] m-0">
                My Search History
              </h2>
              <p className="text-[12.5px] text-[var(--muted)] m-0">
                Only questions asked by {authUser.shortAddress} appear here.
              </p>
            </div>
            <div className="w-full sm:w-64">
              <Input
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filter your searches..."
                aria-label="Filter your personal search history"
              />
            </div>
          </div>

          {historyQuery.isLoading ? (
            <div className="space-y-3">
              <div className="skeleton h-24 rounded-[18px]" />
              <div className="skeleton h-24 rounded-[18px]" />
            </div>
          ) : filteredReports.length === 0 ? (
            <div className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-3">
              <p className="font-display text-[17px] font-semibold text-[var(--ink)] m-0">
                {reports.length === 0
                  ? "No saved searches for this wallet yet"
                  : "No searches match your filter"}
              </p>
              <p className="text-[13px] text-[var(--muted)] m-0 max-w-md mx-auto">
                Ask AVT any crypto question and it will automatically save privately
                to your wallet profile.
              </p>
              <div className="pt-1">
                <ResearchButton href="/research" size="sm">
                  Ask Your First Question
                </ResearchButton>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReports.map((rep) => (
                <Link
                  key={rep.researchId}
                  href={`/research?id=${encodeURIComponent(rep.researchId)}`}
                  className="block rounded-[18px] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-elevated)] hover:border-[var(--muted)] p-4 transition-all space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-display text-[15.5px] font-semibold text-[var(--ink)] m-0 leading-snug">
                      {rep.question}
                    </p>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--muted)] mt-0.5" />
                  </div>
                  {rep.executiveSummary && (
                    <p className="text-[13px] text-[var(--muted-dark)] m-0 line-clamp-2">
                      {rep.executiveSummary}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11.5px] text-[var(--muted)]">
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      <Clock className="h-3 w-3" />
                      {formatIsoShort(rep.generatedAt)}
                    </span>
                    <span>·</span>
                    <span>{rep.findings.length} verified findings</span>
                    <DataModeBadge mode={rep.dataMode} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Right Column: Profile Settings & Saved Watchlist */}
        <aside className="space-y-5">
          <div className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-[var(--ink)]" />
              <h2 className="font-display text-[16px] font-semibold text-[var(--ink)] m-0">
                Profile Preferences
              </h2>
            </div>

            <form onSubmit={handleSavePrefs} className="space-y-3.5">
              <div className="space-y-1">
                <label
                  htmlFor="avt-display-name"
                  className="text-[12px] font-medium text-[var(--muted-dark)]"
                >
                  Display nickname
                </label>
                <Input
                  id="avt-display-name"
                  value={prefs.displayName}
                  maxLength={28}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, displayName: e.target.value }))
                  }
                  placeholder="e.g. Alex · Swing Desk"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-[12px] font-medium text-[var(--muted-dark)]">
                  Focus style
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {FOCUS_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, focus: opt }))}
                      className={`rounded-full px-3 py-1 text-[11.5px] font-semibold border cursor-pointer transition-colors ${
                        prefs.focus === opt
                          ? "border-[var(--ink)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                          : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--muted-dark)] hover:text-[var(--ink)]"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[12px] font-medium text-[var(--muted-dark)]">
                  Preferred VERA voice
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {VOICE_OPTIONS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() =>
                        setPrefs((p) => ({ ...p, preferredVoice: v }))
                      }
                      className={`rounded-full px-3 py-1 text-[11.5px] font-semibold border cursor-pointer transition-colors ${
                        prefs.preferredVoice === v
                          ? "border-[var(--ink)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                          : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--muted-dark)] hover:text-[var(--ink)]"
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="btn-3d-primary w-full py-2 text-[13px]"
              >
                {savedNotice ? (
                  <>
                    <Check className="h-4 w-4" />
                    Saved to this wallet
                  </>
                ) : (
                  "Save Preferences"
                )}
              </button>
            </form>
          </div>

          {/* Saved Watchlist Preview */}
          <div className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[16px] font-semibold text-[var(--ink)] m-0">
                My Watchlist
              </h2>
              <Link
                href="/watchlist"
                className="text-[12px] text-[var(--muted)] hover:text-[var(--ink)]"
              >
                View all
              </Link>
            </div>
            {watchlistItems.length === 0 ? (
              <p className="text-[12.5px] text-[var(--muted)] m-0">
                No coins pinned yet. Add coins on Watchlist or ask VERA to add
                one for you.
              </p>
            ) : (
              <div className="space-y-2">
                {watchlistItems.slice(0, 6).map((item) => (
                  <Link
                    key={item.id}
                    href={`/assets/${item.asset.cmcId}`}
                    className="flex items-center justify-between rounded-[12px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/60 hover:border-[var(--muted)] px-3 py-2 transition-colors"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <TokenLogo
                        cmcId={item.asset.cmcId}
                        symbol={item.asset.symbol}
                        size={20}
                      />
                      <span className="text-[13px] font-semibold text-[var(--ink)] truncate">
                        {item.asset.name}
                      </span>
                    </span>
                    <span className="font-mono-num text-[11.5px] text-[var(--muted)]">
                      {item.asset.symbol}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[18px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/40 p-4 flex items-start gap-2.5 text-[12px] text-[var(--muted)]">
            <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              Your searches, evidence checks, watchlist, alerts, and Trader
              chart drawings are isolated to {authUser.shortAddress}.
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
