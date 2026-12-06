import { describe, expect, it } from "vitest";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { keccak_256 } from "@noble/hashes/sha3.js";
import bs58 from "bs58";
import nacl from "tweetnacl";
import {
  FREE_GUEST_QUERY_LIMIT,
  createSessionToken,
  createWalletNonce,
  getGuestQueryCount,
  incrementGuestQueryCount,
  normalizeWalletAddress,
  verifyEvmPersonalSignature,
  verifySessionToken,
  verifyWalletLogin,
} from "@/src/modules/auth/service";

function signEvmMessageWithKey(message: string, secretKey: Uint8Array): {
  address: string;
  signature: string;
} {
  const pubUncompressed = secp256k1.getPublicKey(secretKey, false);
  const addrHash = keccak_256(pubUncompressed.subarray(1));
  const address = `0x${Buffer.from(addrHash.subarray(12)).toString("hex").toLowerCase()}`;

  const msgBytes = new TextEncoder().encode(message);
  const prefix = new TextEncoder().encode(
    `\x19Ethereum Signed Message:\n${msgBytes.length}`
  );
  const prefixed = new Uint8Array(prefix.length + msgBytes.length);
  prefixed.set(prefix, 0);
  prefixed.set(msgBytes, prefix.length);
  const digest = keccak_256(prefixed);

  const recoveredBytes = secp256k1.sign(digest, secretKey, {
    prehash: false,
    format: "recovered",
  });
  // @noble/curves v2 recovered format is [recoveryBit, ...64 compact bytes]
  const recovery = recoveredBytes[0]!;
  const compact = recoveredBytes.subarray(1, 65);
  const v = recovery + 27;
  const evmSig = new Uint8Array(65);
  evmSig.set(compact, 0);
  evmSig[64] = v;

  return {
    address,
    signature: `0x${Buffer.from(evmSig).toString("hex")}`,
  };
}

describe("AVT Web3 Wallet Authentication & Guest Quota", () => {
  it("normalizes valid EVM & Solana addresses and rejects malformed inputs", () => {
    const evm = normalizeWalletAddress(
      "0xAbCdEf0123456789aBcDeF0123456789AbCdEf01",
      "EVM"
    );
    expect(evm).toBe("0xabcdef0123456789abcdef0123456789abcdef01");

    expect(() => normalizeWalletAddress("0x1234", "EVM")).toThrow();

    const solKey = nacl.sign.keyPair();
    const solAddr = bs58.encode(solKey.publicKey);
    expect(normalizeWalletAddress(solAddr, "SOLANA")).toBe(solAddr);
    expect(() => normalizeWalletAddress("not-a-valid-sol-key", "SOLANA")).toThrow();
  });

  it("completes full EVM nonce + EIP-191 signature login and blocks nonce replay", async () => {
    const { secretKey } = secp256k1.keygen();
    const dummy = signEvmMessageWithKey("init", secretKey);
    const challenge = await createWalletNonce({
      walletAddress: dummy.address,
      chain: "EVM",
    });

    const signed = signEvmMessageWithKey(challenge.message, secretKey);
    expect(
      verifyEvmPersonalSignature({
        expectedAddress: signed.address,
        message: challenge.message,
        signature: signed.signature,
      })
    ).toBe(true);

    const login = await verifyWalletLogin({
      walletAddress: signed.address,
      chain: "EVM",
      nonce: challenge.nonce,
      signature: signed.signature,
    });

    expect(login.user.walletAddress).toBe(signed.address);
    expect(login.user.walletChain).toBe("EVM");
    const verifiedSession = verifySessionToken(login.token);
    expect(verifiedSession?.walletAddress).toBe(signed.address);

    // Replay with the same nonce must fail
    await expect(
      verifyWalletLogin({
        walletAddress: signed.address,
        chain: "EVM",
        nonce: challenge.nonce,
        signature: signed.signature,
      })
    ).rejects.toThrow();
  });

  it("completes full Solana Ed25519 nonce + signature login and rejects tampered signatures", async () => {
    const keypair = nacl.sign.keyPair();
    const solAddress = bs58.encode(keypair.publicKey);

    const challenge = await createWalletNonce({
      walletAddress: solAddress,
      chain: "SOLANA",
    });

    const msgBytes = new TextEncoder().encode(challenge.message);
    const sigBytes = nacl.sign.detached(msgBytes, keypair.secretKey);
    const signature = bs58.encode(sigBytes);

    const login = await verifyWalletLogin({
      walletAddress: solAddress,
      chain: "SOLANA",
      nonce: challenge.nonce,
      signature,
    });

    expect(login.user.walletAddress).toBe(solAddress);
    expect(login.user.walletChain).toBe("SOLANA");

    // Wrong key signing a fresh challenge must fail
    const challenge2 = await createWalletNonce({
      walletAddress: solAddress,
      chain: "SOLANA",
    });
    const attacker = nacl.sign.keyPair();
    const badSig = bs58.encode(
      nacl.sign.detached(new TextEncoder().encode(challenge2.message), attacker.secretKey)
    );
    await expect(
      verifyWalletLogin({
        walletAddress: solAddress,
        chain: "SOLANA",
        nonce: challenge2.nonce,
        signature: badSig,
      })
    ).rejects.toThrow();
  });

  it("rejects tampered HMAC session tokens", () => {
    const token = createSessionToken({
      userId: "usr_test",
      walletAddress: "0xabcdef0123456789abcdef0123456789abcdef01",
      walletChain: "EVM",
    });
    expect(verifySessionToken(token)?.userId).toBe("usr_test");
    expect(verifySessionToken(`${token}tampered`)).toBeNull();
  });

  it("enforces the 3-query free guest trial allowance", async () => {
    expect(FREE_GUEST_QUERY_LIMIT).toBe(3);
    const guestKey = `test-guest-${Date.now()}`;
    expect(await getGuestQueryCount(guestKey)).toBe(0);
    expect(await incrementGuestQueryCount(guestKey)).toBe(1);
    expect(await incrementGuestQueryCount(guestKey)).toBe(2);
    expect(await incrementGuestQueryCount(guestKey)).toBe(3);
    expect(await getGuestQueryCount(guestKey)).toBe(3);
  });
});
