/** Format registry — central dispatch for all signing and verification formats. */
import { signTypedData, type WalletState } from "../wallet";
import { renderAddress } from "./chains";

export type FormatMode = "sign" | "verify";

export interface SignResult {
  value: string;
  label: string;
  txContext?: { chainId: number };
}

export interface VerifyResult {
  valid: boolean;
  html: string;
}

export interface VerifyPayload {
  format: string;   // e.g. "v-712", "v-191", "v-tx"
  data: unknown;
}

export interface FormatHandler<T = unknown> {
  code: string;
  mode: FormatMode;
  label: string;
  description: string;
  buttonLabel?: string;
  validate(data: unknown): data is T;
  render(data: T): string;
  execute(data: T, wallet?: WalletState): Promise<SignResult | VerifyResult>;
  /** Optional: extract expected signer address from payload (for wallet match hint). */
  expectedSigner?: (data: T) => string | null;
  /** Optional: custom compose form HTML. Falls back to generic JSON textarea. */
  composeHtml?: string;
  /** Optional: extract payload from custom compose form. */
  composeExtract?: () => T | null;
  /** Optional: build a verify payload from a sign result (for sign → verify loop). */
  buildVerifyPayload?: (data: T, result: SignResult, wallet: WalletState) => VerifyPayload | null;
}

const REGISTRY = new Map<string, FormatHandler>();

export function registerFormat(handler: FormatHandler): void {
  REGISTRY.set(handler.code, handler);
}

export function getFormat(code: string): FormatHandler | undefined {
  return REGISTRY.get(code);
}

export function getAllFormats(): FormatHandler[] {
  return [...REGISTRY.values()];
}

export function getFormatsByMode(mode: FormatMode): FormatHandler[] {
  return getAllFormats().filter((f) => f.mode === mode);
}

/** Shared buildVerifyPayload for EIP-712 typed data (used by 712, permit, safe handlers). */
export function buildTypedDataVerifyPayload(
  data: unknown,
  result: SignResult,
  wallet: WalletState,
): VerifyPayload {
  return { format: "v-712", data: { typedData: data, signature: result.value, signer: wallet.address } };
}

/** Shared execute() for EIP-712 typed data signing (used by 712, permit, safe handlers). */
export async function executeTypedDataSign(
  data: { domain?: Record<string, unknown> },
  wallet?: WalletState,
): Promise<SignResult> {
  const domainChainId = data.domain?.chainId;
  const requiredChain = domainChainId ? parseInt(String(domainChainId), 10) : undefined;
  const signature = await signTypedData(wallet!.addressRaw!, data, requiredChain);
  return { value: signature, label: "Signed" };
}

/** Shared verification result HTML (used by verify-191, verify-712, verify-hash). */
export function verifyResultHtml(valid: boolean, claimed: string, recovered: string, noun = "Signature"): string {
  if (valid) {
    return `<div>${noun} is <strong>valid</strong>.</div>
      <div style="margin-top:0.5rem">Recovered: ${renderAddress(null, recovered)}</div>`;
  }
  return `<div>${noun} is <strong>invalid</strong>.</div>
    <div style="margin-top:0.5rem">Expected: ${renderAddress(null, claimed)}</div>
    <div>Recovered: ${renderAddress(null, recovered)}</div>`;
}
