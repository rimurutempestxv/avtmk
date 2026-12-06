import crypto from "node:crypto";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { keccak_256 } from "@noble/hashes/sha3.js";
import bs58 from "bs58";
import nacl from "tweetnacl";
import { getServerEnv } from "@/src/config/env";
import { prisma } from "@/src/db/prisma";
import { AppError } from "@/src/shared/errors";
import { clientIpFromRequest } from "@/src/shared/rate-limit";

export type WalletChainType = "EVM" | "SOLANA";

export const FREE_GUEST_QUERY_LIMIT = 3;
export const SESSION_COOKIE_NAME = "avt_session";
export const GUEST_COOKIE_NAME = "avt_guest";

export interface SessionPayload {
  userId: string;
  walletAddress: string;
  walletChain: WalletChainType;
  iat: number;
  exp: number;
}

interface MemoryNonce {
  nonce: string;
  walletAddress: string;
  chain: WalletChainType;
  message: string;
  expiresAt: number;
  consumedAt: number | null;
}

const globalForAuth = globalThis as unknown as {
  avtMemoryNonces?: Map<string, MemoryNonce>;
  avtMemoryGuests?: Map<string, number>;
  avtMemoryUsers?: Map<string, { id: string; walletAddress: string; walletChain: WalletChainType }>;
};

const memoryNonces =
  globalForAuth.avtMemoryNonces ?? new Map<string, MemoryNonce>();
const memoryGuests =
  globalForAuth.avtMemoryGuests ?? new Map<string, number>();
const memoryUsers =
  globalForAuth.avtMemoryUsers ??
  new Map<string, { id: string; walletAddress: string; walletChain: WalletChainType }>();

if (process.env.NODE_ENV !== "production") {
  globalForAuth.avtMemoryNonces = memoryNonces;
  globalForAuth.avtMemoryGuests = memoryGuests;
  globalForAuth.avtMemoryUsers = memoryUsers;
}

function hasDatabase(): boolean {
  const env = getServerEnv();
  return Boolean(env.DATABASE_URL && env.DATABASE_URL.trim().length > 0);
}

function getSigningSecret(): string {
  const env = getServerEnv();
  return (
    env.AUTH_SECRET?.trim() ||
    env.DATABASE_URL?.trim() ||
    "avt-dev-session-secret-change-in-prod"
  );
}

export function normalizeWalletAddress(
  rawAddress: string,
  chain: WalletChainType
): string {
  const trimmed = rawAddress.trim();
  if (chain === "EVM") {
    if (!/^0x[a-fA-F0-9]{40}$/.test(trimmed)) {
      throw new AppError({
        code: "VALIDATION_ERROR",
        message: "Invalid EVM wallet address format.",
      });
    }
    return trimmed.toLowerCase();
  }

  // SOLANA: valid 32-byte Ed25519 base58 public key
  try {
    const decoded = bs58.decode(trimmed);
    if (decoded.length !== 32) {
      throw new Error("Invalid key length");
    }
    return trimmed;
  } catch {
    throw new AppError({
      code: "VALIDATION_ERROR",
      message: "Invalid Solana wallet address format.",
    });
  }
}

export function shortenAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function signPayload(data: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(data)
    .digest("base64url");
}

export function createSessionToken(payload: Omit<SessionPayload, "iat" | "exp">): string {
  const now = Math.floor(Date.now() / 1000);
  const full: SessionPayload = {
    ...payload,
    iat: now,
    exp: now + 7 * 24 * 60 * 60, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString("base64url");
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expected = signPayload(encoded);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (
      !parsed.userId ||
      !parsed.walletAddress ||
      !parsed.walletChain ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export function getSessionFromRequest(request: Request): SessionPayload | null {
  const cookies = parseCookies(request.headers.get("cookie"));
  return verifySessionToken(cookies[SESSION_COOKIE_NAME]);
}

export function resolveGuestIdentity(request: Request): {
  guestKey: string;
  cookieValue: string;
  isNewCookie: boolean;
} {
  const cookies = parseCookies(request.headers.get("cookie"));
  const existing = cookies[GUEST_COOKIE_NAME];
  if (existing && /^[a-f0-9]{24,64}$/.test(existing)) {
    return {
      guestKey: `cookie:${existing}`,
      cookieValue: existing,
      isNewCookie: false,
    };
  }

  const ip = clientIpFromRequest(request);
  const ua = request.headers.get("user-agent") ?? "";
  const freshToken = crypto
    .createHash("sha256")
    .update(`${ip}:${ua}:${crypto.randomBytes(8).toString("hex")}`)
    .digest("hex")
    .slice(0, 32);

  // Use IP hash for lookup if no cookie yet so incognito refresh can't trivially bypass
  const ipHash = crypto
    .createHash("sha256")
    .update(`avt-guest-ip:${ip}`)
    .digest("hex")
    .slice(0, 32);

  return {
    guestKey: ip !== "local" && ip !== "unknown" ? `ip:${ipHash}` : `cookie:${freshToken}`,
    cookieValue: freshToken,
    isNewCookie: true,
  };
}

export async function createWalletNonce(params: {
  walletAddress: string;
  chain: WalletChainType;
}): Promise<{ nonce: string; message: string; expiresAt: string }> {
  const normalized = normalizeWalletAddress(params.walletAddress, params.chain);
  const nonce = crypto.randomBytes(16).toString("hex");
  const issuedAt = new Date();
  const expiresAt = new Date(issuedAt.getTime() + 10 * 60 * 1000);

  const message = [
    "Sign in to AVT (Ask · Verify · Trust)",
    "",
    `Wallet: ${normalized}`,
    `Chain: ${params.chain}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt.toISOString()}`,
    "",
    "This signature only proves wallet ownership off-chain. No transaction or gas fee is required.",
  ].join("\n");

  memoryNonces.set(nonce, {
    nonce,
    walletAddress: normalized,
    chain: params.chain,
    message,
    expiresAt: expiresAt.getTime(),
    consumedAt: null,
  });

  if (hasDatabase()) {
    await prisma.authNonce.create({
      data: {
        nonce,
        walletAddress: normalized,
        chain: params.chain,
        message,
        expiresAt,
      },
    });
  }

  return {
    nonce,
    message,
    expiresAt: expiresAt.toISOString(),
  };
}

function decodeSolanaSignature(signature: string): Uint8Array {
  // Support base58 (standard Phantom/Solflare) or base64 or hex
  try {
    const b58 = bs58.decode(signature);
    if (b58.length === 64) return b58;
  } catch {
    // fall through
  }
  const b64 = Buffer.from(signature, "base64");
  if (b64.length === 64) return new Uint8Array(b64);

  const hexClean = signature.startsWith("0x") ? signature.slice(2) : signature;
  if (/^[a-fA-F0-9]{128}$/.test(hexClean)) {
    return new Uint8Array(Buffer.from(hexClean, "hex"));
  }

  throw new AppError({
    code: "UNAUTHORIZED",
    message: "Malformed Solana signature encoding.",
  });
}

/**
 * Verify an EIP-191 `personal_sign` secp256k1 signature and check the recovered
 * Ethereum address matches `expectedAddress` (lowercase 0x...).
 */
export function verifyEvmPersonalSignature(params: {
  expectedAddress: string;
  message: string;
  signature: string;
}): boolean {
  try {
    const cleanHex = params.signature.startsWith("0x")
      ? params.signature.slice(2)
      : params.signature;
    if (!/^[a-fA-F0-9]{130}$/.test(cleanHex)) {
      return false;
    }

    const sigBytes = new Uint8Array(Buffer.from(cleanHex, "hex"));
    const compactBytes = sigBytes.subarray(0, 64);
    const vRaw = sigBytes[64]!;
    const recovery = vRaw >= 27 ? vRaw - 27 : vRaw;
    if (recovery !== 0 && recovery !== 1) {
      return false;
    }

    const msgBytes = new TextEncoder().encode(params.message);
    const prefix = new TextEncoder().encode(
      `\x19Ethereum Signed Message:\n${msgBytes.length}`
    );
    const prefixed = new Uint8Array(prefix.length + msgBytes.length);
    prefixed.set(prefix, 0);
    prefixed.set(msgBytes, prefix.length);
    const digest = keccak_256(prefixed);

    const parsedSig = secp256k1.Signature.fromBytes(
      compactBytes,
      "compact"
    ).addRecoveryBit(recovery);
    const uncompressedPubKey = parsedSig.recoverPublicKey(digest).toBytes(false);
    const addrHash = keccak_256(uncompressedPubKey.subarray(1));
    const recoveredAddress = `0x${Buffer.from(addrHash.subarray(12)).toString("hex").toLowerCase()}`;

    return recoveredAddress === params.expectedAddress.toLowerCase();
  } catch {
    return false;
  }
}

export async function verifyWalletLogin(params: {
  walletAddress: string;
  chain: WalletChainType;
  nonce: string;
  signature: string;
}): Promise<{
  token: string;
  user: {
    id: string;
    walletAddress: string;
    walletChain: WalletChainType;
  };
}> {
  const normalized = normalizeWalletAddress(params.walletAddress, params.chain);

  let storedMessage: string | null = null;
  let expiresMs = 0;
  let alreadyConsumed = false;

  if (hasDatabase()) {
    const row = await prisma.authNonce.findUnique({
      where: { nonce: params.nonce },
    });
    if (
      row &&
      row.walletAddress === normalized &&
      row.chain === params.chain
    ) {
      storedMessage = row.message;
      expiresMs = row.expiresAt.getTime();
      alreadyConsumed = Boolean(row.consumedAt);
    }
  } else {
    const mem = memoryNonces.get(params.nonce);
    if (
      mem &&
      mem.walletAddress === normalized &&
      mem.chain === params.chain
    ) {
      storedMessage = mem.message;
      expiresMs = mem.expiresAt;
      alreadyConsumed = Boolean(mem.consumedAt);
    }
  }

  if (!storedMessage || alreadyConsumed || Date.now() > expiresMs) {
    throw new AppError({
      code: "UNAUTHORIZED",
      message: "Sign-in challenge expired or already used. Please try again.",
    });
  }

  let valid = false;
  if (params.chain === "EVM") {
    valid = verifyEvmPersonalSignature({
      expectedAddress: normalized,
      message: storedMessage,
      signature: params.signature,
    });
  } else {
    try {
      const pubkeyBytes = bs58.decode(normalized);
      const sigBytes = decodeSolanaSignature(params.signature);
      const msgBytes = new TextEncoder().encode(storedMessage);
      valid = nacl.sign.detached.verify(msgBytes, sigBytes, pubkeyBytes);
    } catch {
      valid = false;
    }
  }

  if (!valid) {
    throw new AppError({
      code: "UNAUTHORIZED",
      message: "Wallet signature verification failed.",
    });
  }

  // Mark nonce consumed
  const mem = memoryNonces.get(params.nonce);
  if (mem) mem.consumedAt = Date.now();
  if (hasDatabase()) {
    await prisma.authNonce.update({
      where: { nonce: params.nonce },
      data: { consumedAt: new Date() },
    });
  }

  // Upsert User
  let user: {
    id: string;
    walletAddress: string;
    walletChain: WalletChainType;
  };

  if (hasDatabase()) {
    const dbUser = await prisma.user.upsert({
      where: { walletAddress: normalized },
      create: {
        walletAddress: normalized,
        walletChain: params.chain,
      },
      update: {
        walletChain: params.chain,
      },
    });
    user = {
      id: dbUser.id,
      walletAddress: dbUser.walletAddress ?? normalized,
      walletChain: (dbUser.walletChain ?? params.chain) as WalletChainType,
    };
  } else {
    const existing = memoryUsers.get(normalized);
    if (existing) {
      user = existing;
    } else {
      user = {
        id: `usr_${crypto.randomBytes(5).toString("hex")}`,
        walletAddress: normalized,
        walletChain: params.chain,
      };
      memoryUsers.set(normalized, user);
    }
  }

  const token = createSessionToken({
    userId: user.id,
    walletAddress: user.walletAddress,
    walletChain: user.walletChain,
  });

  return { token, user };
}

export async function getGuestQueryCount(guestKey: string): Promise<number> {
  if (!hasDatabase()) {
    return memoryGuests.get(guestKey) ?? 0;
  }

  try {
    const row = await prisma.guestUsage.findUnique({
      where: { guestKey },
      select: { queryCount: true },
    });
    return row?.queryCount ?? 0;
  } catch {
    return memoryGuests.get(guestKey) ?? 0;
  }
}

export async function incrementGuestQueryCount(guestKey: string): Promise<number> {
  const memNext = (memoryGuests.get(guestKey) ?? 0) + 1;
  memoryGuests.set(guestKey, memNext);

  if (!hasDatabase()) {
    return memNext;
  }

  try {
    const row = await prisma.guestUsage.upsert({
      where: { guestKey },
      create: { guestKey, queryCount: 1 },
      update: { queryCount: { increment: 1 } },
      select: { queryCount: true },
    });
    memoryGuests.set(guestKey, row.queryCount);
    return row.queryCount;
  } catch {
    return memNext;
  }
}

export async function getUserQueryCount(userId: string): Promise<number> {
  if (!hasDatabase()) return 0;
  try {
    return await prisma.researchJob.count({ where: { userId } });
  } catch {
    return 0;
  }
}
