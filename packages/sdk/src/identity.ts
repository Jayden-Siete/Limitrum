import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify,
} from "node:crypto";
import { stableJson } from "./auditHash.js";
import type { VerifyIntentInput } from "./LimitrumGuard.js";

export type LimitrumIdentityProof = {
  publicKey: string;
  signature: string;
  signedAt: number;
  keyId?: string;
};

export type LimitrumIdentityKeyPair = {
  publicKey: string;
  privateKey: string;
  fingerprint: string;
};

function identityPayload(input: VerifyIntentInput, signedAt: number) {
  const metadata = { ...(input.metadata ?? {}) };
  delete metadata.limitrumIdentity;

  return {
    agentId: input.agentId,
    action: input.action,
    target: input.target,
    amount: input.amount ?? null,
    estimatedCostUsd: input.estimatedCostUsd ?? null,
    principalId: input.principalId ?? null,
    sessionId: input.sessionId ?? null,
    capability: input.capability ?? null,
    metadata,
    signedAt,
  };
}

export function createLimitrumIdentity(): LimitrumIdentityKeyPair {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

  return {
    publicKey: publicKeyPem,
    privateKey: privateKeyPem,
    fingerprint: fingerprintPublicKey(publicKeyPem),
  };
}

export function fingerprintPublicKey(publicKeyPem: string): string {
  const key = createPublicKey(publicKeyPem).export({ type: "spki", format: "der" });
  return createHash("sha256").update(key).digest("hex");
}

export function signLimitrumIntent(
  input: VerifyIntentInput,
  privateKeyPem: string,
  options: { publicKey?: string; keyId?: string; signedAt?: number } = {},
): LimitrumIdentityProof {
  const signedAt = options.signedAt ?? Date.now();
  const privateKey = createPrivateKey(privateKeyPem);
  const publicKey =
    options.publicKey ??
    createPublicKey(privateKey).export({ type: "spki", format: "pem" }).toString();
  const payload = Buffer.from(stableJson(identityPayload(input, signedAt)));

  return {
    publicKey,
    signature: sign(null, payload, privateKey).toString("base64"),
    signedAt,
    keyId: options.keyId,
  };
}

export function verifyLimitrumIntentSignature(
  input: VerifyIntentInput,
  proof: LimitrumIdentityProof,
  options: { maxAgeMs?: number; trustedFingerprints?: string[] } = {},
): { valid: true; fingerprint: string } | { valid: false; reason: string; fingerprint?: string } {
  if (!proof.publicKey || !proof.signature || typeof proof.signedAt !== "number") {
    return { valid: false, reason: "identity proof is incomplete" };
  }

  const maxAgeMs = options.maxAgeMs ?? 5 * 60 * 1000;
  const ageMs = Math.abs(Date.now() - proof.signedAt);
  if (ageMs > maxAgeMs) {
    return { valid: false, reason: "identity signature is expired" };
  }

  let fingerprint: string;
  try {
    fingerprint = fingerprintPublicKey(proof.publicKey);
  } catch {
    return { valid: false, reason: "identity public key is invalid" };
  }

  const trusted = options.trustedFingerprints ?? [];
  if (trusted.length > 0 && !trusted.includes(fingerprint)) {
    return { valid: false, reason: "identity fingerprint is not trusted", fingerprint };
  }

  try {
    const payload = Buffer.from(stableJson(identityPayload(input, proof.signedAt)));
    const ok = verify(
      null,
      payload,
      createPublicKey(proof.publicKey),
      Buffer.from(proof.signature, "base64"),
    );
    return ok
      ? { valid: true, fingerprint }
      : { valid: false, reason: "identity signature is invalid", fingerprint };
  } catch {
    return { valid: false, reason: "identity signature could not be verified", fingerprint };
  }
}
