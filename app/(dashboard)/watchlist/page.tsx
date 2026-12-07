"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Bell, Bookmark, Play, Plus, Trash2 } from "lucide-react";
import { VerityGlyph } from "@/components/layout/app-shell";
import { formatIsoShort } from "@/components/ui/format";
import { MagicCard } from "@/components/ui/magic-card";
import { SmoothInput } from "@/components/ui/smooth-input";
import { TokenLogo } from "@/components/ui/token-logo";
import type {
  AlertEvaluationHit,
  PriceAlertDTO,
  WatchlistDTO,
} from "@/src/modules/alerts/service";

const QUICK_ASSETS = [
  { cmcId: 1, label: "BTC · Bitcoin (#1)" },
  { cmcId: 1027, label: "ETH · Ethereum (#1027)" },
  { cmcId: 5426, label: "SOL · Solana (#5426)" },
  { cmcId: 1839, label: "BNB · BNB (#1839)" },
  { cmcId: 52, label: "XRP · XRP (#52)" },
];

export default function WatchlistPage() {
  const queryClient = useQueryClient();

  const [watchCmcId, setWatchCmcId] = useState<number>(1);
  const [alertCmcId, setAlertCmcId] = useState<number>(1);
  const [operator, setOperator] = useState<"ABOVE" | "BELOW">("ABOVE");
  const [thresholdUsd, setThresholdUsd] = useState("95000");
  const [cooldownSeconds, setCooldownSeconds] = useState(3600);
  const [evalHits, setEvalHits] = useState<AlertEvaluationHit[] | null>(null);

  const watchlistQuery = useQuery<{ success: boolean; data: WatchlistDTO }>({
    queryKey: ["watchlist"],
    queryFn: async () => (await fetch("/api/watchlists")).json(),
  });

  const alertsQuery = useQuery<{
    success: boolean;
    data: { alerts: PriceAlertDTO[] };
  }>({
    queryKey: ["alerts"],
    queryFn: async () => (await fetch("/api/alerts")).json(),
  });

  const addWatchMutation = useMutation({
    mutationFn: async (cmcId: number) => {
      const res = await fetch("/api/watchlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cmcId }),
      });
      return res.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["watchlist"] }),
  });

  const removeWatchMutation = useMutation({
    mutationFn: async (cmcId: number) => {
      await fetch(`/api/watchlists?cmcId=${cmcId}`, { method: "DELETE" });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["watchlist"] }),
  });

  const createAlertMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cmcId: alertCmcId,
          operator,
          thresholdUsd,
          cooldownSeconds,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Could not create alert");
      }
      return json;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["alerts"] }),
  });

  const deleteAlertMutation = useMutation({
    mutationFn: async (id: string) => {
      await fetch(`/api/alerts/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["alerts"] }),
  });

  const evaluateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/alerts/evaluate", { method: "POST" });
      const json = await res.json();
      return json.data as { evaluated: number; triggered: AlertEvaluationHit[] };
    },
    onSuccess: (data) => {
      setEvalHits(data.triggered);
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
    },
  });

  const items = watchlistQuery.data?.data?.items ?? [];
  const alerts = alertsQuery.data?.data?.alerts ?? [];

  return (
    <div>
      <header className="hero wrap">
        <div className="avatar">
          <VerityGlyph size={26} />
        </div>
        <h1>Watchlist &amp; Price Alerts</h1>
        <p className="intro">
          Save the coins you follow and set simple alerts so you know when a
          price goes above or below your target.
        </p>
      </header>

      <div className="wrap grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <MagicCard>
          <div className="p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Bookmark
                className="h-4 w-4 text-[var(--accent)]"
                aria-hidden="true"
              />
              <h2 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink)] m-0">
                Saved assets
              </h2>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="watch-asset-select"
                className="block text-[13px] font-medium text-[var(--muted-dark)]"
              >
                Asset to track
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <select
                  id="watch-asset-select"
                  value={watchCmcId}
                  onChange={(e) => setWatchCmcId(Number(e.target.value))}
                  className="tpl-input flex-1"
                >
                  {QUICK_ASSETS.map((a) => (
                    <option key={a.cmcId} value={a.cmcId}>
                      {a.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => addWatchMutation.mutate(watchCmcId)}
                  className="button primary shrink-0"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add asset
                </button>
              </div>
            </div>

            {items.length === 0 ? (
              <p className="text-[14px] text-[var(--muted)] py-2 m-0">
                No saved assets yet. Add one above or use{" "}
                <code className="font-mono-num text-[var(--ink)]">
                  /watch BTC
                </code>{" "}
                in Telegram.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-soft)]">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between py-3 text-[14px]"
                  >
                    <Link
                      href={`/assets/${item.asset.cmcId}`}
                      className="inline-flex items-center gap-2.5 font-medium text-[var(--ink)] hover:text-[var(--accent)]"
                    >
                      <TokenLogo
                        cmcId={item.asset.cmcId}
                        symbol={item.asset.symbol}
                        size={22}
                      />
                      <span>
                        {item.asset.name}{" "}
                        <span className="font-mono-num text-[12px] text-[var(--muted)]">
                          {item.asset.symbol} #{item.asset.cmcId}
                        </span>
                      </span>
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        removeWatchMutation.mutate(item.asset.cmcId)
                      }
                      className="button !p-2 !min-h-0 text-[var(--muted)] hover:text-[var(--neg)]"
                      aria-label={`Remove ${item.asset.symbol} from watchlist`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </MagicCard>

        <MagicCard>
          <div className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell
                  className="h-4 w-4 text-[var(--accent)]"
                  aria-hidden="true"
                />
                <h2 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink)] m-0">
                  USD threshold alerts
                </h2>
              </div>
              <button
                type="button"
                onClick={() => evaluateMutation.mutate()}
                disabled={evaluateMutation.isPending}
                className="button !py-2 !px-3.5 !min-h-0 text-[13px]"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Check alerts
              </button>
            </div>

            <p className="text-[13px] text-[var(--muted)] m-0">
              Alerts evaluate periodically against CoinMarketCap USD quotes with
              a cooldown window and may not fire at exact tick crossing.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="alert-asset"
                  className="block text-[13px] font-medium text-[var(--muted-dark)]"
                >
                  Asset
                </label>
                <select
                  id="alert-asset"
                  value={alertCmcId}
                  onChange={(e) => setAlertCmcId(Number(e.target.value))}
                  className="tpl-input"
                >
                  {QUICK_ASSETS.map((a) => (
                    <option key={a.cmcId} value={a.cmcId}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="alert-direction"
                  className="block text-[13px] font-medium text-[var(--muted-dark)]"
                >
                  Direction
                </label>
                <select
                  id="alert-direction"
                  value={operator}
                  onChange={(e) =>
                    setOperator(e.target.value as "ABOVE" | "BELOW")
                  }
                  className="tpl-input"
                >
                  <option value="ABOVE">Above threshold</option>
                  <option value="BELOW">Below threshold</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="alert-threshold"
                  className="block text-[13px] font-medium text-[var(--muted-dark)]"
                >
                  Price threshold (USD)
                </label>
                <SmoothInput
                  id="alert-threshold"
                  inputMode="decimal"
                  value={thresholdUsd}
                  onChange={(e) => setThresholdUsd(e.target.value)}
                  placeholder="100000"
                  wrapperClassName="px-3.5 py-2.5"
                  className="font-mono-num"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="alert-cooldown"
                  className="block text-[13px] font-medium text-[var(--muted-dark)]"
                >
                  Cooldown (seconds)
                </label>
                <SmoothInput
                  id="alert-cooldown"
                  inputMode="numeric"
                  value={String(cooldownSeconds)}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^\d]/g, "");
                    setCooldownSeconds(digits ? Number(digits) : 60);
                  }}
                  placeholder="900"
                  wrapperClassName="px-3.5 py-2.5"
                  className="font-mono-num"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => createAlertMutation.mutate()}
              className="button primary w-full sm:w-auto"
            >
              Create alert
            </button>

            {evalHits !== null && (
              <div
                role="status"
                className="rounded-[14px] border border-sky-500/30 bg-sky-500/10 p-4 text-[13px] text-[var(--ink)]"
              >
                {evalHits.length === 0 ? (
                  <span>
                    Evaluation complete — no active alerts crossed threshold
                    outside cooldown.
                  </span>
                ) : (
                  <div className="space-y-1">
                    <p className="font-medium m-0">
                      Triggered {evalHits.length} alert(s):
                    </p>
                    {evalHits.map((h) => (
                      <p
                        key={h.alertId}
                        className="font-mono-num text-[12px] m-0"
                      >
                        • {h.assetSymbol} observed at ${h.observedPriceUsd} (
                        {h.operator} ${h.thresholdUsd})
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {alerts.length === 0 ? (
              <p className="text-[14px] text-[var(--muted)] py-2 m-0">
                No active price alerts configured.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-soft)]">
                {alerts.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between py-3 text-[14px]"
                  >
                    <div className="space-y-0.5">
                      <p className="font-mono-num text-[var(--ink)] font-medium m-0">
                        {a.asset.symbol} {a.operator.toLowerCase()} $
                        {a.thresholdUsd} USD
                      </p>
                      <p className="font-mono-num text-[12px] text-[var(--muted)] m-0">
                        Cooldown {a.cooldownSeconds}s · Last triggered:{" "}
                        {formatIsoShort(a.lastTriggeredAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteAlertMutation.mutate(a.id)}
                      className="button !p-2 !min-h-0 text-[var(--muted)] hover:text-[var(--neg)]"
                      aria-label={`Delete alert for ${a.asset.symbol}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </MagicCard>
      </div>
    </div>
  );
}
