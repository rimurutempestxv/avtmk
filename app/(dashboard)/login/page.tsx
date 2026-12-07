"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import bs58 from "bs58";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Loader2,
  LogOut,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import type { SessionApiResponse } from "@/components/layout/app-shell";
import {
  EthereumLogo,
  MetaMaskLogo,
  PhantomLogo,
  SolanaLogo,
} from "@/components/ui/brand-logos";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Avatar } from "@/components/base/avatar/avatar";
import { MagicCard } from "@/components/ui/magic-card";

interface EthereumProvider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  isMetaMask?: boolean;
}

interface SolanaProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  publicKey?: { toBase58: () => string; toString: () => string };
  connect: () => Promise<{
    publicKey?: { toBase58?: () => string; toString: () => string };
  }>;
  signMessage: (
    message: Uint8Array,
    display?: string
  ) => Promise<{ signature: Uint8Array } | Uint8Array>;
}

declare global {
  interface Window {
    ethereum?: EthereumProvider;
    phantom?: { solana?: SolanaProvider };
    solana?: SolanaProvider;
    solflare?: SolanaProvider;
  }
}

function getSolanaProvider(): SolanaProvider | null {
  if (typeof window === "undefined") return null;
  return window.phantom?.solana ?? window.solana ?? window.solflare ?? null;
}

function toHexUtf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  return (
    "0x" +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
  );
}

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  const [connectingChain, setConnectingChain] = useState<
    "EVM" | "SOLANA" | null
  >(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const sessionQuery = useQuery<SessionApiResponse>({
    queryKey: ["auth-session"],
    queryFn: async () => {
      const res = await fetch("/api/auth/session");
      return res.json();
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await fetch("/api/auth/logout", { method: "POST" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["auth-session"] });
      setStatusMessage("Wallet disconnected.");
      setErrorMessage(null);
    },
  });

  const completeAuth = async (params: {
    walletAddress: string;
    chain: "EVM" | "SOLANA";
    nonce: string;
    signature: string;
  }) => {
    const verifyRes = await fetch("/api/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    const verifyJson = await verifyRes.json();
    if (!verifyRes.ok || !verifyJson.success) {
      throw new Error(
        verifyJson.error?.message ?? "Signature verification failed."
      );
    }
    await queryClient.invalidateQueries({ queryKey: ["auth-session"] });
    await queryClient.invalidateQueries({ queryKey: ["watchlist"] });
    await queryClient.invalidateQueries({ queryKey: ["alerts"] });
    setStatusMessage("Wallet verified! Redirecting to AVT Research…");
    setTimeout(() => router.push("/research"), 650);
  };

  const handleEvmLogin = async () => {
    setErrorMessage(null);
    setStatusMessage(null);

    const ethereum = typeof window !== "undefined" ? window.ethereum : undefined;
    if (!ethereum) {
      setErrorMessage(
        "No EVM wallet extension detected. Install MetaMask, Rabby, or Coinbase Wallet and reload."
      );
      return;
    }

    setConnectingChain("EVM");
    try {
      setStatusMessage("Requesting EVM wallet account…");
      const accounts = (await ethereum.request({
        method: "eth_requestAccounts",
      })) as string[];
      const address = accounts?.[0];
      if (!address) {
        throw new Error("No EVM account selected.");
      }

      setStatusMessage("Generating off-chain sign-in challenge…");
      const nonceRes = await fetch("/api/auth/nonce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress: address, chain: "EVM" }),
      });
      const nonceJson = await nonceRes.json();
      if (!nonceRes.ok || !nonceJson.success) {
        throw new Error(
          nonceJson.error?.message ?? "Failed to create sign-in challenge."
        );
      }

      const { nonce, message } = nonceJson.data as {
        nonce: string;
        message: string;
      };

      setStatusMessage("Approve the off-chain signature in your EVM wallet…");
      const signature = (await ethereum.request({
        method: "personal_sign",
        params: [toHexUtf8(message), address],
      })) as string;

      setStatusMessage("Verifying EVM cryptographic signature…");
      await completeAuth({
        walletAddress: address,
        chain: "EVM",
        nonce,
        signature,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "EVM wallet sign-in cancelled.";
      setErrorMessage(msg);
      setStatusMessage(null);
    } finally {
      setConnectingChain(null);
    }
  };

  const handleSolanaLogin = async () => {
    setErrorMessage(null);
    setStatusMessage(null);

    const provider = getSolanaProvider();
    if (!provider) {
      setErrorMessage(
        "No Solana wallet extension detected. Install Phantom or Solflare and reload."
      );
      return;
    }

    setConnectingChain("SOLANA");
    try {
      setStatusMessage("Connecting Solana wallet…");
      const connected = await provider.connect();
      const pubKeyObj = connected?.publicKey ?? provider.publicKey;
      const address = pubKeyObj?.toBase58
        ? pubKeyObj.toBase58()
        : pubKeyObj?.toString();
      if (!address) {
        throw new Error("No Solana public key returned.");
      }

      setStatusMessage("Generating off-chain sign-in challenge…");
      const nonceRes = await fetch("/api/auth/nonce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress: address, chain: "SOLANA" }),
      });
      const nonceJson = await nonceRes.json();
      if (!nonceRes.ok || !nonceJson.success) {
        throw new Error(
          nonceJson.error?.message ?? "Failed to create sign-in challenge."
        );
      }

      const { nonce, message } = nonceJson.data as {
        nonce: string;
        message: string;
      };

      setStatusMessage("Approve the off-chain signature in your Solana wallet…");
      const encodedMessage = new TextEncoder().encode(message);
      const signed = await provider.signMessage(encodedMessage, "utf8");
      const sigBytes =
        signed instanceof Uint8Array ? signed : signed.signature;
      const signatureBase58 = bs58.encode(sigBytes);

      setStatusMessage("Verifying Solana Ed25519 signature…");
      await completeAuth({
        walletAddress: address,
        chain: "SOLANA",
        nonce,
        signature: signatureBase58,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Solana wallet sign-in cancelled.";
      setErrorMessage(msg);
      setStatusMessage(null);
    } finally {
      setConnectingChain(null);
    }
  };

  const session = sessionQuery.data?.data;
  const authUser = session?.user ?? null;
  const guest = session?.guest ?? { used: 0, limit: 3, remaining: 3 };
  const gradientColor =
    mounted && resolvedTheme === "dark" ? "#262626" : "#D9D9D955";

  return (
    <div className="wrap py-12 sm:py-16">
      <div className="mx-auto max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1 text-[12px] font-medium text-[var(--muted-dark)]">
            <Wallet className="h-3.5 w-3.5 text-[var(--accent)]" />
            Wallet Sign In · No Passwords Needed
          </div>
          <h1 className="font-display text-[32px] sm:text-[36px] font-bold tracking-[-0.03em] text-[var(--ink)] m-0">
            Sign in to AVT
          </h1>
          <p className="text-[14.5px] text-[var(--muted)] m-0">
            Connect your crypto wallet so your questions and saved watchlists
            stay linked to you.
          </p>
        </div>

        {/* MagicCard following @magicui/magic-card structure */}
        <Card className="w-full border-none p-0 shadow-none bg-transparent">
          <MagicCard gradientColor={gradientColor} className="p-0">
            <CardHeader className="border-b border-[var(--border)] p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle>
                    {authUser ? "Connected Wallet" : "Connect Web3 Wallet"}
                  </CardTitle>
                  <CardDescription className="mt-1">
                    {authUser
                      ? "Your research queries and watchlists are linked to this wallet."
                      : "Supported networks: EVM (MetaMask, Rabby, Coinbase) & Solana (Phantom, Solflare)."}
                  </CardDescription>
                </div>
                <Avatar
                  size="lg"
                  color={
                    authUser?.walletChain === "EVM"
                      ? "blue"
                      : authUser?.walletChain === "SOLANA"
                        ? "lime"
                        : "neutral"
                  }
                  initials={
                    authUser
                      ? authUser.walletChain === "EVM"
                        ? "E"
                        : "S"
                      : "W"
                  }
                  aria-label={
                    authUser
                      ? `${authUser.walletChain} connected wallet`
                      : "Web3 wallet"
                  }
                />
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-4">
              {authUser ? (
                <div className="space-y-4">
                  <div className="rounded-[14px] border border-[var(--border)] bg-[var(--surface-muted)] p-4 space-y-2">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="text-[var(--muted)]">Network</span>
                      <span className="font-mono-num font-semibold text-[var(--accent)]">
                        {authUser.walletChain}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[12.5px] gap-3">
                      <span className="text-[var(--muted)] shrink-0">
                        Address
                      </span>
                      <span className="font-mono-num text-[var(--ink)] truncate">
                        {authUser.walletAddress}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="text-[var(--muted)]">
                        Accounted queries
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--ink)]">
                        {authUser.queryCount}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <Link
                      href="/research"
                      className="button primary w-full text-center"
                    >
                      <Sparkles className="h-4 w-4" />
                      Continue to AI Research
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => logoutMutation.mutate()}
                      disabled={logoutMutation.isPending}
                      className="w-full"
                    >
                      <LogOut className="h-4 w-4" />
                      Disconnect Wallet
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Guest Trial Meter */}
                  <div className="rounded-[14px] border border-[var(--border)] bg-[var(--surface-muted)]/75 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="font-medium text-[var(--ink)]">
                        Guest free trial allowance
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--accent)]">
                        {guest.remaining} / {guest.limit} remaining
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--border)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent)] transition-all"
                        style={{
                          width: `${Math.min(100, (guest.used / Math.max(1, guest.limit)) * 100)}%`,
                        }}
                      />
                    </div>
                    <p className="text-[12px] text-[var(--muted)] m-0">
                      Guests get 3 free questions to try AVT. Connect your
                      wallet to keep asking without limits.
                    </p>
                  </div>

                  {/* EVM Wallet 3D Button with Official MetaMask + Ethereum Logos */}
                  <button
                    type="button"
                    onClick={handleEvmLogin}
                    disabled={connectingChain !== null}
                    className="btn-3d-primary w-full justify-between px-5 py-3 text-[14px]"
                  >
                    <span className="flex items-center gap-3">
                      <span className="h-7 w-7 rounded-full bg-black/10 dark:bg-black/15 inline-flex items-center justify-center">
                        <MetaMaskLogo size={18} />
                      </span>
                      <span>
                        {connectingChain === "EVM"
                          ? "Signing with EVM…"
                          : "Continue with EVM Wallet"}
                      </span>
                    </span>
                    {connectingChain === "EVM" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[11px] opacity-80 font-mono-num">
                        <EthereumLogo size={14} />
                        MetaMask · Rabby
                      </span>
                    )}
                  </button>

                  {/* Solana Wallet 3D Button with Official Phantom + Solana Logos */}
                  <button
                    type="button"
                    onClick={handleSolanaLogin}
                    disabled={connectingChain !== null}
                    className="btn-3d-secondary w-full justify-between px-5 py-3 text-[14px]"
                  >
                    <span className="flex items-center gap-3">
                      <span className="h-7 w-7 rounded-full inline-flex items-center justify-center">
                        <PhantomLogo size={20} />
                      </span>
                      <span>
                        {connectingChain === "SOLANA"
                          ? "Signing with Solana…"
                          : "Continue with Solana Wallet"}
                      </span>
                    </span>
                    {connectingChain === "SOLANA" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[11px] opacity-80 font-mono-num">
                        <SolanaLogo size={14} />
                        Phantom · Solflare
                      </span>
                    )}
                  </button>

                  {statusMessage && (
                    <div
                      role="status"
                      className="rounded-[12px] border border-emerald-500/30 bg-emerald-500/10 p-3 text-[13px] text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>{statusMessage}</span>
                    </div>
                  )}

                  {errorMessage && (
                    <div
                      role="alert"
                      className="rounded-[12px] border border-rose-500/30 bg-rose-500/10 p-3 text-[13px] text-rose-700 dark:text-rose-300 space-y-2"
                    >
                      <div className="flex items-start gap-2">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{errorMessage}</span>
                      </div>
                      <div className="flex flex-wrap gap-3 pl-6 text-[12px]">
                        <a
                          href="https://metamask.io/download/"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 underline"
                        >
                          Install MetaMask <ExternalLink className="h-3 w-3" />
                        </a>
                        <a
                          href="https://phantom.app/"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 underline"
                        >
                          Install Phantom <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>

            <CardFooter className="border-t border-[var(--border)] p-5 flex items-start gap-2.5 text-[12px] text-[var(--muted)]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent)] mt-0.5" />
              <span>
                Just a free quick signature to prove the wallet is yours. No
                money moves, no gas fees, and we never touch your private keys.
              </span>
            </CardFooter>
          </MagicCard>
        </Card>
      </div>
    </div>
  );
}
