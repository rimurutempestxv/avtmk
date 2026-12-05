"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Bell, Bookmark, Play, Plus, Trash2 } from "lucide-react";
import { formatIsoShort } from "@/components/ui/format";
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
    <div className="vm-wrap py-12 lg:py-16 space-y-8">
      <div className="vm-enter-1 max-w-[62ch] space-y-2">
        <h1 className="font-display text-[36px] sm:text-[48px] leading-[1.06] tracking-[-0.035em] text-[var(--p-ink)] m-0">
          Saved assets and price alerts
        </h1>
        <p className="text-[16px] text-[var(--p-muted)] m-0">
          Track CoinMarketCap IDs in PostgreSQL and evaluate USD price-threshold
          rules with direction and cooldown controls.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        {/* Watchlist Panel */}
        <section className="vm-panel p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <Bookmark
              className="h-4 w-4 text-[var(--p-accent)]"
              aria-hidden="true"
            />
            <h2 className="font-display text-[22px] text-[var(--p-ink)] m-0">
              Asset watchlist
            </h2>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="watch-asset-select"
              className="block text-[14px] font-medium text-[var(--p-ink)]"
            >
              Asset to track
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <select
                id="watch-asset-select"
                value={watchCmcId}
                onChange={(e) => setWatchCmcId(Number(e.target.value))}
                className="vm-input flex-1"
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
                className="vm-btn vm-btn-primary shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add asset
              </button>
            </div>
          </div>

          {items.length === 0 ? (
            <p className="text-[14px] text-[var(--p-muted)] py-2 m-0">
              No saved assets yet. Add one above or send{" "}
              <code className="font-mono-num text-[var(--p-ink)]">/watch BTC</code>{" "}
              in Telegram.
            </p>
          ) : (
            <div className="divide-y divide-[var(--p-line)]">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between min-h-[52px] text-[15px]"
                >
                  <Link
                    href={`/assets/${item.asset.cmcId}`}
                    className="text-[var(--p-ink)] hover:text-[var(--p-accent)] no-underline font-medium"
                  >
                    {item.asset.name}{" "}
                    <span className="font-mono-num text-[13px] text-[var(--p-muted)]">
                      {item.asset.symbol} #{item.asset.cmcId}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => removeWatchMutation.mutate(item.asset.cmcId)}
                    className="vm-btn vm-btn-secondary !min-h-[36px] !px-2.5 text-[var(--p-muted)] hover:text-[#e5a29c]"
                    aria-label={`Remove ${item.asset.symbol} from watchlist`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Price Threshold Alerts Panel */}
        <section className="vm-panel p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Bell
                className="h-4 w-4 text-[var(--p-accent)]"
                aria-hidden="true"
              />
              <h2 className="font-display text-[22px] text-[var(--p-ink)] m-0">
                USD threshold alerts
              </h2>
            </div>
            <button
              type="button"
              onClick={() => evaluateMutation.mutate()}
              disabled={evaluateMutation.isPending}
              className="vm-btn vm-btn-secondary !min-h-[38px] !px-3.5 text-[13px]"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Check alerts
            </button>
          </div>

          <p className="text-[14px] text-[var(--p-muted)] m-0">
            Alerts run on periodic CoinMarketCap quote checks with a cooldown
            window and may not fire at exact tick crossing time.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="alert-asset"
                className="block text-[14px] font-medium text-[var(--p-ink)]"
              >
                Asset
              </label>
              <select
                id="alert-asset"
                value={alertCmcId}
                onChange={(e) => setAlertCmcId(Number(e.target.value))}
                className="vm-input"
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
                className="block text-[14px] font-medium text-[var(--p-ink)]"
              >
                Direction
              </label>
              <select
                id="alert-direction"
                value={operator}
                onChange={(e) =>
                  setOperator(e.target.value as "ABOVE" | "BELOW")
                }
                className="vm-input"
              >
                <option value="ABOVE">Above threshold</option>
                <option value="BELOW">Below threshold</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="alert-threshold"
                className="block text-[14px] font-medium text-[var(--p-ink)]"
              >
                Price threshold (USD)
              </label>
              <input
                id="alert-threshold"
                type="number"
                step="any"
                value={thresholdUsd}
                onChange={(e) => setThresholdUsd(e.target.value)}
                className="vm-input font-mono-num"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="alert-cooldown"
                className="block text-[14px] font-medium text-[var(--p-ink)]"
              >
                Cooldown (seconds)
              </label>
              <input
                id="alert-cooldown"
                type="number"
                min={60}
                max={86400}
                value={cooldownSeconds}
                onChange={(e) => setCooldownSeconds(Number(e.target.value))}
                className="vm-input font-mono-num"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => createAlertMutation.mutate()}
            className="vm-btn vm-btn-primary w-full sm:w-auto"
          >
            Create alert
          </button>

          {evalHits !== null && (
            <div
              role="status"
              className="rounded-[4px] border border-[#8fa68e]/45 bg-[#8fa68e]/10 p-4 text-[14px] text-[var(--p-ink)]"
            >
              {evalHits.length === 0 ? (
                <span>
                  Evaluation complete — no active alerts crossed threshold
                  outside cooldown.
                </span>
              ) : (
                <div className="space-y-1.5">
                  <p className="font-medium m-0">
                    Triggered {evalHits.length} alert(s):
                  </p>
                  {evalHits.map((h) => (
                    <p key={h.alertId} className="font-mono-num text-[13px] m-0">
                      • {h.assetSymbol} observed at ${h.observedPriceUsd} (
                      {h.operator} ${h.thresholdUsd})
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          {alerts.length === 0 ? (
            <p className="text-[14px] text-[var(--p-muted)] py-2 m-0">
              No active price alerts configured.
            </p>
          ) : (
            <div className="divide-y divide-[var(--p-line)]">
              {alerts.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between py-3.5 text-[14px]"
                >
                  <div className="space-y-0.5">
                    <p className="font-mono-num text-[var(--p-ink)] font-medium m-0">
                      {a.asset.symbol} {a.operator.toLowerCase()} $
                      {a.thresholdUsd} USD
                    </p>
                    <p className="font-mono-num text-[13px] text-[var(--p-muted)] m-0">
                      Cooldown {a.cooldownSeconds}s · Last triggered:{" "}
                      {formatIsoShort(a.lastTriggeredAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteAlertMutation.mutate(a.id)}
                    className="vm-btn vm-btn-secondary !min-h-[36px] !px-2.5 text-[var(--p-muted)] hover:text-[#e5a29c]"
                    aria-label={`Delete alert for ${a.asset.symbol}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
