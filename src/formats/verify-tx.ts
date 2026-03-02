import { escapeHtml, truncate } from "../utils";
import { CHAIN_NAMES, PUBLIC_RPC, explorerTxUrl, renderAddress } from "./chains";
import { registerFormat, type FormatHandler, type VerifyResult } from "./registry";

export interface VerifyTxPayload {
  txHash: string;
  chainId: number;
}

function render(data: VerifyTxPayload): string {
  const chainStr = String(data.chainId);
  const chainName = CHAIN_NAMES[chainStr] ?? `Chain ${data.chainId}`;
  const txUrl = explorerTxUrl(data.chainId, data.txHash);

  return `
    <div class="format-label">Verify Transaction</div>
    <div class="section">
      <h3>Transaction Lookup</h3>
      <table>
        <tr><td class="field-name">hash</td><td><span class="mono" style="word-break:break-all">${escapeHtml(data.txHash)}</span></td></tr>
        <tr><td class="field-name">chain</td><td><span class="mono">${data.chainId}</span> <span class="hint">(${escapeHtml(chainName)})</span></td></tr>
        ${txUrl ? `<tr><td class="field-name">explorer</td><td><a href="${escapeHtml(txUrl)}" target="_blank" rel="noopener" class="mono">${escapeHtml(txUrl)}</a></td></tr>` : ""}
      </table>
    </div>
    <div class="verify-loading">Fetching transaction from RPC...</div>`;
}

function validate(data: unknown): data is VerifyTxPayload {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  return (
    typeof d.txHash === "string" &&
    /^0x[0-9a-fA-F]{64}$/.test(d.txHash) &&
    typeof d.chainId === "number"
  );
}

async function rpcCall(rpcUrl: string, method: string, params: unknown[]): Promise<Record<string, string> | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const resp = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: ctrl.signal,
    });
    const json = await resp.json();
    return json.result ?? null;
  } finally {
    clearTimeout(timer);
  }
}

export const verifyTxHandler: FormatHandler<VerifyTxPayload> = {
  code: "v-tx",
  mode: "verify",
  label: "Verify Transaction",
  description: "Look up a transaction receipt from a public RPC",
  validate,
  render,
  async execute(data): Promise<VerifyResult> {
    const chainStr = String(data.chainId);
    const rpcUrl = PUBLIC_RPC[chainStr];
    if (!rpcUrl) {
      return {
        valid: false,
        html: `<div>No public RPC available for chain ${escapeHtml(chainStr)}.</div>`,
      };
    }

    const [receipt, tx] = await Promise.all([
      rpcCall(rpcUrl, "eth_getTransactionReceipt", [data.txHash]),
      rpcCall(rpcUrl, "eth_getTransactionByHash", [data.txHash]),
    ]);

    if (!receipt) {
      return {
        valid: false,
        html: `<div>Transaction not found. It may be pending or on a different chain.</div>`,
      };
    }

    const success = receipt.status === "0x1";
    const blockNum = parseInt(receipt.blockNumber, 16);
    const from = tx?.from ?? receipt.from ?? "unknown";
    const to = tx?.to ?? receipt.to ?? "unknown";
    const gasUsed = parseInt(receipt.gasUsed, 16).toLocaleString();

    let html = `<div>Transaction ${success ? "<strong>succeeded</strong>" : "<strong>reverted</strong>"} in block #${blockNum}.</div>`;
    html += `<table style="margin-top:0.5rem">`;
    html += `<tr><td class="field-name">from</td><td>${renderAddress(data.chainId, from)}</td></tr>`;
    html += `<tr><td class="field-name">to</td><td>${renderAddress(data.chainId, to)}</td></tr>`;
    html += `<tr><td class="field-name">gas used</td><td><span class="mono">${gasUsed}</span></td></tr>`;
    html += `<tr><td class="field-name">block</td><td><span class="mono">${blockNum}</span></td></tr>`;
    html += `</table>`;

    return { valid: success, html };
  },
};

registerFormat(verifyTxHandler);
