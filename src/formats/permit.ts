import { formatAmount, escapeHtml } from "../utils";
import { CHAIN_NAMES, KNOWN_TOKENS, renderAddress } from "./chains";
import { registerFormat, executeTypedDataSign, buildTypedDataVerifyPayload, type FormatHandler, type SignResult } from "./registry";

export interface PermitPayload {
  /** Full EIP-712 typed data for the permit. */
  primaryType: string;
  types: Record<string, Array<{ name: string; type: string }>>;
  domain: Record<string, unknown>;
  message: Record<string, unknown>;
}


function renderPermit(data: PermitPayload): string {
  const chainId = String(data.domain.chainId ?? "");
  const chainName = CHAIN_NAMES[chainId] ?? `Chain ${chainId}`;
  const msg = data.message;

  // Try to resolve token from verifyingContract
  const contract = String(data.domain.verifyingContract ?? "").toLowerCase();
  const token = KNOWN_TOKENS[contract];
  const tokenLabel = token?.symbol ?? "tokens";

  // Format value
  let valueDisplay = String(msg.value ?? "0");
  const isMax = (() => {
    try { return BigInt(valueDisplay) >= (BigInt(1) << BigInt(255)); } catch { return false; }
  })();
  if (isMax) {
    valueDisplay = "unlimited";
  } else if (token) {
    valueDisplay = `${formatAmount(valueDisplay, token.decimals)} ${token.symbol}`;
  }

  // Format deadline
  let deadlineDisplay = String(msg.deadline ?? msg.expiry ?? "0");
  const deadlineNum = parseInt(deadlineDisplay, 10);
  if (deadlineNum > 1e9 && deadlineNum < 1e12) {
    deadlineDisplay = new Date(deadlineNum * 1000).toLocaleString();
  } else if (deadlineDisplay === "0") {
    deadlineDisplay = "never";
  }

  let rows = "";
  rows += `<tr><td class="field-name">chain</td><td><span class="mono">${escapeHtml(chainId)}</span> <span class="hint">(${escapeHtml(chainName)})</span></td></tr>`;
  if (token) {
    rows += `<tr><td class="field-name">token</td><td>${renderAddress(data.domain.chainId as number, contract, { label: token.symbol })}</td></tr>`;
  }
  if (msg.owner) rows += `<tr><td class="field-name">owner</td><td>${renderAddress(data.domain.chainId as number, String(msg.owner))}</td></tr>`;
  if (msg.spender) rows += `<tr><td class="field-name">spender</td><td>${renderAddress(data.domain.chainId as number, String(msg.spender))}</td></tr>`;
  rows += `<tr><td class="field-name">value</td><td><span class="mono">${escapeHtml(valueDisplay)}</span> ${isMax ? '<span class="hint">(max uint256)</span>' : ""}</td></tr>`;
  rows += `<tr><td class="field-name">deadline</td><td><span class="mono">${escapeHtml(deadlineDisplay)}</span></td></tr>`;
  if (msg.nonce !== undefined) rows += `<tr><td class="field-name">nonce</td><td><span class="mono">${escapeHtml(String(msg.nonce))}</span></td></tr>`;

  return `
    <div class="format-label">EIP-2612 Permit</div>
    <div class="tx-warning">
      This will authorize <strong>${escapeHtml(tokenLabel)}</strong> spending on <strong>${escapeHtml(chainName)}</strong>.
      Review the spender and amount carefully.
    </div>
    <div class="section"><h3>Permit Details</h3><table>${rows}</table></div>`;
}

function validatePermit(data: unknown): data is PermitPayload {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  if (typeof d.primaryType !== "string") return false;
  if (typeof d.types !== "object" || typeof d.domain !== "object" || typeof d.message !== "object") return false;
  const msg = d.message as Record<string, unknown>;
  // Must have permit-like fields
  return (typeof msg.owner === "string" || typeof msg.holder === "string") &&
    typeof msg.spender === "string" &&
    msg.value !== undefined;
}

export const permitHandler: FormatHandler<PermitPayload> = {
  code: "permit",
  mode: "sign",
  label: "EIP-2612 Permit",
  description: "Approve token spending without gas (EIP-2612)",
  validate: validatePermit,
  render: renderPermit,
  expectedSigner(data) {
    const msg = data.message as Record<string, unknown>;
    if (typeof msg.owner === "string") return msg.owner;
    if (typeof msg.holder === "string") return msg.holder;
    return null;
  },
  execute: executeTypedDataSign,
  buildVerifyPayload: buildTypedDataVerifyPayload,
};

registerFormat(permitHandler);
