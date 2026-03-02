import { escapeHtml, formatAmount } from "../utils";
import { CHAIN_NAMES, renderAddress } from "./chains";
import { registerFormat, executeTypedDataSign, buildTypedDataVerifyPayload, type FormatHandler, type SignResult } from "./registry";

export interface SafePayload {
  primaryType: string;
  types: Record<string, Array<{ name: string; type: string }>>;
  domain: Record<string, unknown>;
  message: Record<string, unknown>;
}

/** Known Safe operation types. */
const OP_NAMES: Record<string, string> = {
  "0": "CALL",
  "1": "DELEGATECALL",
};

function renderSafe(data: SafePayload): string {
  const chainId = String(data.domain.chainId ?? "");
  const chainName = CHAIN_NAMES[chainId] ?? `Chain ${chainId}`;
  const msg = data.message;

  let rows = "";
  rows += `<tr><td class="field-name">chain</td><td><span class="mono">${escapeHtml(chainId)}</span> <span class="hint">(${escapeHtml(chainName)})</span></td></tr>`;
  if (data.domain.verifyingContract) {
    rows += `<tr><td class="field-name">safe</td><td>${renderAddress(data.domain.chainId as number, String(data.domain.verifyingContract), { label: "Safe" })}</td></tr>`;
  }
  if (msg.to) rows += `<tr><td class="field-name">to</td><td>${renderAddress(data.domain.chainId as number, String(msg.to))}</td></tr>`;
  if (msg.value !== undefined && String(msg.value) !== "0") {
    const val = BigInt(String(msg.value));
    rows += `<tr><td class="field-name">value</td><td><span class="mono">${escapeHtml(String(msg.value))}</span> <span class="hint">(${formatAmount(val.toString(), 18)} ETH)</span></td></tr>`;
  }
  if (msg.operation !== undefined) {
    const op = String(msg.operation);
    rows += `<tr><td class="field-name">operation</td><td><span class="mono">${escapeHtml(op)}</span> <span class="hint">(${OP_NAMES[op] ?? "unknown"})</span></td></tr>`;
  }
  if (msg.safeTxGas !== undefined) rows += `<tr><td class="field-name">safeTxGas</td><td><span class="mono">${escapeHtml(String(msg.safeTxGas))}</span></td></tr>`;
  if (msg.nonce !== undefined) rows += `<tr><td class="field-name">nonce</td><td><span class="mono">${escapeHtml(String(msg.nonce))}</span></td></tr>`;
  if (msg.data && String(msg.data) !== "0x") {
    const d = String(msg.data);
    rows += `<tr><td class="field-name">data</td><td><div class="mono" style="font-size:0.72rem;word-break:break-all;max-height:120px;overflow-y:auto">${escapeHtml(d)}</div></td></tr>`;
  }

  return `
    <div class="format-label">Safe Multisig Transaction</div>
    <div class="tx-warning">
      This signs a Safe transaction proposal on <strong>${escapeHtml(chainName)}</strong>.
      The transaction executes when enough owners confirm.
    </div>
    <div class="section"><h3>Safe Transaction</h3><table>${rows}</table></div>`;
}

function validateSafe(data: unknown): data is SafePayload {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  if (typeof d.primaryType !== "string") return false;
  if (typeof d.types !== "object" || typeof d.domain !== "object" || typeof d.message !== "object") return false;
  const msg = d.message as Record<string, unknown>;
  // Must have Safe-like fields
  return msg.to !== undefined && msg.safeTxGas !== undefined;
}

export const safeHandler: FormatHandler<SafePayload> = {
  code: "safe",
  mode: "sign",
  label: "Safe Multisig",
  description: "Sign a Safe multisig transaction proposal",
  buttonLabel: "Sign Safe Transaction",
  validate: validateSafe,
  render: renderSafe,
  execute: executeTypedDataSign,
  buildVerifyPayload: buildTypedDataVerifyPayload,
};

registerFormat(safeHandler);
