"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import bs58 from "bs58";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  LogOut,
  ShieldCheck,
  User,
  Wallet,
} from "lucide-react";
import type { SessionApiResponse } from "@/components/layout/app-shell";
import {
  AvtLogo,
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
import { ResearchButton } from "@/components/ui/avt-action-buttons";
import { MagicCard } from "@/components/ui/magic-card";
import type { SiwsSignInInput } from "@/src/modules/auth/service";

interface EthereumProvider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  isMetaMask?: boolean;
  isRabby?: boolean;
  isCoinbaseWallet?: boolean;
  isPhantom?: boolean;
  providers?: EthereumProvider[];
}

interface Eip6963ProviderDetail {
  info: {
    uuid: string;
    name: string;
    icon: string;
    rdns: string;
  };
  provider: EthereumProvider;
}

interface SolanaSignInOutput {
  account: {
    address?: string;
    publicKey?: Uint8Array;
  };
  signedMessage: Uint8Array;
  signature: Uint8Array;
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
  signIn?: (input: SiwsSignInInput) => Promise<SolanaSignInOutput>;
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

function resolveDefaultEvmProvider(
  discovered: readonly Eip6963ProviderDetail[]
): EthereumProvider | null {
  if (discovered.length > 0) {
    // Prefer dedicated EVM wallets (MetaMask / Rabby / Coinbase) over multi-chain overrides
    const preferred =
      discovered.find((d) =>
        /metamask|rabby|coinbase/i.test(d.info.name + " " + d.info.rdns)
      ) ?? discovered[0];
    if (preferred) return preferred.provider;
  }

  if (typeof window === "undefined" || !window.ethereum) return null;
  const list = window.ethereum.providers;
  if (Array.isArray(list) && list.length > 0) {
    return (
      list.find((p) => p.isMetaMask && !p.isPhantom) ??
      list.find((p) => p.isRabby || p.isCoinbaseWallet) ??
      list[0] ??
      window.ethereum
    );
  }
  return window.ethereum;
}

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  const [evmProviders, setEvmProviders] = useState<Eip6963ProviderDetail[]>([]);
  const [selectedRdns, setSelectedRdns] = useState<string | null>(null);
  const [connectingChain, setConnectingChain] = useState<
    "EVM" | "SOLANA" | null
  >(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);

    // EIP-6963 standard multi-wallet discovery (prevents wallet provider collisions)
    const onAnnounce = (event: Event) => {
      const custom = event as CustomEvent<Eip6963ProviderDetail>;
      const detail = custom.detail;
      if (!detail?.info?.rdns || !detail.provider) return;
      setEvmProviders((prev) =>
        prev.some((p) => p.info.rdns === detail.info.rdns)
          ? prev
          : [...prev, detail]
      );
    };

    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    return () => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
    };
  }, []);

  const sessionQuery = useQuery<SessionApiResponse>({
    queryKey: ["auth-session"],
    queryFn: async () => {
      const res = await fetch("/api/auth/session");
      return res.json();
    },
  });

  const invalidateUserScopedCaches = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["auth-session"] }),
      queryClient.invalidateQueries({ queryKey: ["research-history"] }),
      queryClient.invalidateQueries({ queryKey: ["evidence-ledger-reports"] }),
      queryClient.invalidateQueries({ queryKey: ["watchlist"] }),
      queryClient.invalidateQueries({ queryKey: ["alerts"] }),
      queryClient.invalidateQueries({ queryKey: ["user-profile"] }),
    ]);
  };

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await fetch("/api/auth/logout", { method: "POST" });
    },
    onSuccess: async () => {
      await invalidateUserScopedCaches();
      setStatusMessage("Wallet disconnected.");
      setErrorMessage(null);
    },
  });

  const completeAuth = async (params: {
    walletAddress: string;
    chain: "EVM" | "SOLANA";
    nonce: string;
    signature: string;
    signedMessage?: string;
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
    await invalidateUserScopedCaches();
    setStatusMessage("Wallet verified! Opening your personal profile...");
    setTimeout(() => router.push("/profile"), 550);
  };

  const handleEvmLogin = async (explicitProvider?: EthereumProvider) => {
    setErrorMessage(null);
    setStatusMessage(null);

    const chosenFromList = selectedRdns
      ? evmProviders.find((p) => p.info.rdns === selectedRdns)?.provider
      : undefined;
    const ethereum =
      explicitProvider ??
      chosenFromList ??
      resolveDefaultEvmProvider(evmProviders);

    if (!ethereum) {
      setErrorMessage(
        "No EVM wallet extension detected. Install MetaMask, Rabby, or Coinbase Wallet and reload."
      );
      return;
    }

    setConnectingChain("EVM");
    try {
      setStatusMessage("Select your EVM wallet account...");
      const accounts = (await ethereum.request({
        method: "eth_requestAccounts",
      })) as string[];
      const address = accounts?.[0];
      if (!address) {
        throw new Error("No EVM account selected.");
      }

      // Read active network chainId so EIP-4361 (SIWE) matches the wallet's chain
      let activeChainId = 1;
      try {
        const rawChainId = (await ethereum.request({
          method: "eth_chainId",
        })) as string;
        const parsed = parseInt(rawChainId, 16);
        if (Number.isInteger(parsed) && parsed > 0) {
          activeChainId = parsed;
        }
      } catch {
        activeChainId = 1;
      }

      setStatusMessage("Preparing standard EIP-4361 Sign-In request...");
      const nonceRes = await fetch("/api/auth/nonce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletAddress: address,
          chain: "EVM",
          chainId: activeChainId,
        }),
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

      setStatusMessage("Approve the Sign-In request in your EVM wallet...");
      // Send standard UTF-8 EIP-4361 SIWE message so MetaMask/Rabby display their
      // verified domain Sign-In prompt instead of a raw-hex warning.
      let signature: string;
      try {
        signature = (await ethereum.request({
          method: "personal_sign",
          params: [message, address],
        })) as string;
      } catch (signErr) {
        const errCode = (signErr as { code?: number })?.code;
        // User explicitly rejected (4001) -> do not retry
        if (errCode === 4001) throw signErr;
        // Fallback for older wallets requiring hex-encoded payload
        signature = (await ethereum.request({
          method: "personal_sign",
          params: [toHexUtf8(message), address],
        })) as string;
      }

      setStatusMessage("Verifying signature...");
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
      setStatusMessage("Connecting Solana wallet...");
      const connected = await provider.connect();
      const pubKeyObj = connected?.publicKey ?? provider.publicKey;
      const address = pubKeyObj?.toBase58
        ? pubKeyObj.toBase58()
        : pubKeyObj?.toString();
      if (!address) {
        throw new Error("No Solana public key returned.");
      }

      setStatusMessage("Preparing standard Sign-In With Solana request...");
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

      const { nonce, message, siwsInput } = nonceJson.data as {
        nonce: string;
        message: string;
        siwsInput?: SiwsSignInInput;
      };

      let signatureBase58: string;
      let signedMessageStr: string | undefined;

      // Prefer Phantom / Solflare native SIWS `provider.signIn` so the wallet
      // displays its verified native Sign-In sheet instead of a raw warning.
      if (typeof provider.signIn === "function" && siwsInput) {
        setStatusMessage("Approve Sign-In in your Solana wallet...");
        try {
          const signInRes = await provider.signIn(siwsInput);
          signatureBase58 = bs58.encode(signInRes.signature);
          signedMessageStr = new TextDecoder().decode(signInRes.signedMessage);
        } catch (siwsErr) {
          const errCode = (siwsErr as { code?: number })?.code;
          if (errCode === 4001) throw siwsErr;
          // Graceful fallback to standard SIWS-formatted signMessage
          const encodedMessage = new TextEncoder().encode(message);
          const signed = await provider.signMessage(encodedMessage, "utf8");
          const sigBytes =
            signed instanceof Uint8Array ? signed : signed.signature;
          signatureBase58 = bs58.encode(sigBytes);
        }
      } else {
        setStatusMessage("Approve Sign-In in your Solana wallet...");
        const encodedMessage = new TextEncoder().encode(message);
        const signed = await provider.signMessage(encodedMessage, "utf8");
        const sigBytes =
          signed instanceof Uint8Array ? signed : signed.signature;
        signatureBase58 = bs58.encode(sigBytes);
      }

      setStatusMessage("Verifying Solana signature...");
      await completeAuth({
        walletAddress: address,
        chain: "SOLANA",
        nonce,
        signature: signatureBase58,
        ...(signedMessageStr ? { signedMessage: signedMessageStr } : {}),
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
        <div className="text-center space-y-2.5">
          <div className="flex justify-center">
            <AvtLogo size={48} rounded="rounded-[15px]" className="shadow-md" />
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1 text-[12px] font-medium text-[var(--muted-dark)]">
            <Wallet className="h-3.5 w-3.5 text-[var(--accent)]" />
            Standard SIWE &amp; SIWS Sign In · Zero Gas
          </div>
          <h1 className="font-display text-[32px] sm:text-[36px] font-bold tracking-[-0.03em] text-[var(--ink)] m-0">
            Sign in to AVT
          </h1>
          <p className="text-[14.5px] text-[var(--muted)] m-0">
            Every wallet gets its own private profile, private search history,
            saved watchlists, price alerts, and chart drawings.
          </p>
        </div>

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
                      ? "Your profile, searches, watchlists, and alerts are private to this wallet."
                      : "Verified off-chain sign-in for MetaMask, Rabby, Coinbase, Phantom, and Solflare."}
                  </CardDescription>
                </div>
                <AvtLogo size={38} rounded="rounded-[12px]" />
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
                        Saved searches
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--ink)]">
                        {authUser.queryCount}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <Link
                      href="/profile"
                      className="btn-3d-primary w-full py-2.5 text-[14px]"
                    >
                      <User className="h-4 w-4" />
                      Open My Profile
                    </Link>
                    <ResearchButton
                      href="/research"
                      size="md"
                      className="w-full"
                    >
                      Continue to AI Research
                    </ResearchButton>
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
                      Guests get 3 free questions. Connect your wallet for your
                      own private profile and unlimited saved searches.
                    </p>
                  </div>

                  {/* EIP-6963 Detected EVM Wallet Picker when multiple extensions exist */}
                  {evmProviders.length > 1 && (
                    <div className="space-y-1.5">
                      <span className="text-[11.5px] font-medium text-[var(--muted)]">
                        Detected EVM wallets (choose one):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {evmProviders.map((item) => {
                          const isSelected = selectedRdns === item.info.rdns;
                          return (
                            <button
                              key={item.info.rdns}
                              type="button"
                              onClick={() => setSelectedRdns(item.info.rdns)}
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium cursor-pointer transition-colors ${
                                isSelected
                                  ? "border-[var(--ink)] bg-[var(--surface-elevated)] text-[var(--ink)]"
                                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted-dark)] hover:text-[var(--ink)]"
                              }`}
                            >
                              {item.info.icon && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={item.info.icon}
                                  alt=""
                                  width={14}
                                  height={14}
                                  className="h-3.5 w-3.5 rounded-sm"
                                />
                              )}
                              <span>{item.info.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* EVM Wallet 3D Button */}
                  <button
                    type="button"
                    onClick={() => void handleEvmLogin()}
                    disabled={connectingChain !== null}
                    className="btn-3d-primary w-full justify-between px-5 py-3 text-[14px]"
                  >
                    <span className="flex items-center gap-3">
                      <span className="h-7 w-7 rounded-full bg-black/10 dark:bg-black/15 inline-flex items-center justify-center">
                        <MetaMaskLogo size={18} />
                      </span>
                      <span>
                        {connectingChain === "EVM"
                          ? "Signing with EVM..."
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

                  {/* Solana Wallet 3D Button */}
                  <button
                    type="button"
                    onClick={() => void handleSolanaLogin()}
                    disabled={connectingChain !== null}
                    className="btn-3d-secondary w-full justify-between px-5 py-3 text-[14px]"
                  >
                    <span className="flex items-center gap-3">
                      <span className="h-7 w-7 rounded-full inline-flex items-center justify-center">
                        <PhantomLogo size={20} />
                      </span>
                      <span>
                        {connectingChain === "SOLANA"
                          ? "Signing with Solana..."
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
                Uses official EIP-4361 (SIWE) and Solana Sign-In (SIWS) domain
                verification. Read-only off-chain signature: no transactions, no
                token approvals, and zero gas fees.
              </span>
            </CardFooter>
          </MagicCard>
        </Card>
      </div>
    </div>
  );
}
