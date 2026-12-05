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
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Watchlist Panel */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Bookmark className="h-4 w-4 text-sky-400" />
          <h1 className="text-base font-semibold text-slate-100">
            Saved Assets Watchlist
          </h1>
        </div>

        <div className="flex gap-2">
          <select
            value={watchCmcId}
            onChange={(e) => setWatchCmcId(Number(e.target.value))}
            className="flex-1 rounded-md border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-xs text-slate-100"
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
            className="inline-flex items-center gap-1 rounded-md bg-sky-500 px-3 py-1.5 text-xs font-medium text-slate-950 hover:bg-sky-400"
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </div>

        {items.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">
            No saved assets yet. Add one above or use <code>/watch BTC</code> in
            Telegram.
          </p>
        ) : (
          <div className="divide-y divide-slate-800">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between py-2.5 text-xs"
              >
                <Link
                  href={`/assets/${item.asset.cmcId}`}
                  className="hover:text-sky-300"
                >
                  <span className="font-medium text-slate-100">
                    {item.asset.name}
                  </span>{" "}
                  <span className="font-mono text-slate-400">
                    {item.asset.symbol} #{item.asset.cmcId}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => removeWatchMutation.mutate(item.asset.cmcId)}
                  className="text-slate-500 hover:text-rose-400"
                  aria-label="Remove from watchlist"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Price Threshold Alerts Panel */}
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-sky-400" />
            <h2 className="text-base font-semibold text-slate-100">
              USD Price-Threshold Alerts
            </h2>
          </div>
          <button
            type="button"
            onClick={() => evaluateMutation.mutate()}
            disabled={evaluateMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
          >
            <Play className="h-3 w-3" />
            Evaluate Now
          </button>
        </div>

        <p className="text-[11px] text-slate-400">
          Alerts are evaluated periodically against CoinMarketCap USD quotes
          with a configurable cooldown and may not fire at the exact millisecond
          of market crossing.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <select
            value={alertCmcId}
            onChange={(e) => setAlertCmcId(Number(e.target.value))}
            className="rounded-md border border-slate-700 bg-[#0b1120] px-2.5 py-1.5 text-xs text-slate-100"
          >
            {QUICK_ASSETS.map((a) => (
              <option key={a.cmcId} value={a.cmcId}>
                {a.label.split(" · ")[0]}
              </option>
            ))}
          </select>

          <select
            value={operator}
            onChange={(e) => setOperator(e.target.value as "ABOVE" | "BELOW")}
            className="rounded-md border border-slate-700 bg-[#0b1120] px-2.5 py-1.5 text-xs text-slate-100"
          >
            <option value="ABOVE">ABOVE</option>
            <option value="BELOW">BELOW</option>
          </select>

          <input
            type="number"
            step="any"
            value={thresholdUsd}
            onChange={(e) => setThresholdUsd(e.target.value)}
            placeholder="USD threshold"
            className="rounded-md border border-slate-700 bg-[#0b1120] px-2.5 py-1.5 text-xs font-mono text-slate-100"
          />

          <button
            type="button"
            onClick={() => createAlertMutation.mutate()}
            className="rounded-md bg-sky-500 px-3 py-1.5 text-xs font-medium text-slate-950 hover:bg-sky-400"
          >
            Create Alert
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <span>Cooldown (seconds):</span>
          <input
            type="number"
            min={60}
            max={86400}
            value={cooldownSeconds}
            onChange={(e) => setCooldownSeconds(Number(e.target.value))}
            className="w-24 rounded border border-slate-700 bg-[#0b1120] px-2 py-0.5 font-mono text-slate-200"
          />
        </div>

        {evalHits !== null && (
          <div className="rounded border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-200">
            {evalHits.length === 0 ? (
              <span>Evaluation completed — no alerts crossed threshold outside cooldown.</span>
            ) : (
              <div className="space-y-1">
                <p className="font-semibold">
                  Triggered {evalHits.length} alert(s):
                </p>
                {evalHits.map((h) => (
                  <p key={h.alertId} className="font-mono text-[11px]">
                    • {h.assetSymbol} observed at ${h.observedPriceUsd} ({h.operator} ${h.thresholdUsd})
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {alerts.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">No active alerts yet.</p>
        ) : (
          <div className="divide-y divide-slate-800">
            {alerts.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between py-2.5 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-mono text-slate-100">
                    {a.asset.symbol} {a.operator} ${a.thresholdUsd} USD
                  </p>
                  <p className="font-mono text-[10px] text-slate-400">
                    Cooldown: {a.cooldownSeconds}s · Last triggered:{" "}
                    {formatIsoShort(a.lastTriggeredAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteAlertMutation.mutate(a.id)}
                  className="text-slate-500 hover:text-rose-400"
                  aria-label="Delete alert"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
