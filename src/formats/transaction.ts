import { formatAmount, escapeHtml } from "../utils";
import { CHAIN_NAMES, NATIVE_CURRENCY, KNOWN_TOKENS, renderAddress, explorerTxUrl } from "./chains";
import { registerFormat, type FormatHandler, type SignResult } from "./registry";
import { sendTransaction, waitForReceipt } from "../wallet";

export interface TxPayload {
  to: string;
  data?: string;
  value?: string; // hex wei, e.g. "0x0"
  chainId: number;
}


/** ERC-20 function selectors (first 4 bytes of keccak256 of signature). */
interface DecodedCall {
  name: string;
  args: Record<string, string>;
}

function decodeAddress(hex: string): string {
  return "0x" + hex.slice(24).padStart(40, "0");
}

function decodeUint256(hex: string): string {
  return BigInt("0x" + hex).toString();
}

function decodeERC20(data: string): DecodedCall | null {
  if (!data || data.length < 10) return null;
  const selector = data.slice(2, 10).toLowerCase();

  // approve(address,uint256)
  if (selector === "095ea7b3" && data.length >= 138) {
    return {
      name: "approve",
      args: {
        spender: decodeAddress(data.slice(10, 74)),
        amount: decodeUint256(data.slice(74, 138)),
      },
    };
  }

  // transfer(address,uint256)
  if (selector === "a9059cbb" && data.length >= 138) {
    return {
      name: "transfer",
      args: {
        to: decodeAddress(data.slice(10, 74)),
        amount: decodeUint256(data.slice(74, 138)),
      },
    };
  }

  // transferFrom(address,address,uint256)
  if (selector === "23b872dd" && data.length >= 202) {
    return {
      name: "transferFrom",
      args: {
        from: decodeAddress(data.slice(10, 74)),
        to: decodeAddress(data.slice(74, 138)),
        amount: decodeUint256(data.slice(138, 202)),
      },
    };
  }

  return null;
}

/** Format a wei hex value to native currency. */
function formatWei(hex: string): string {
  const val = BigInt(hex);
  if (val === 0n) return "0";
  return formatAmount(val.toString(), 18);
}


/** Render the decoded function call. */
function renderDecodedCall(decoded: DecodedCall, chainId: number, tokenInfo: { symbol: string; decimals: number } | null): string {
  let rows = "";
  for (const [key, val] of Object.entries(decoded.args)) {
    let rendered: string;
    if (/^0x[0-9a-fA-F]{40}$/.test(val)) {
      rendered = renderAddress(chainId, val);
    } else if (key === "amount" && tokenInfo) {
      const human = formatAmount(val, tokenInfo.decimals);
      // max uint256 = unlimited approval
      const isMax = BigInt(val) >= BigInt("0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff") >> 1n;
      rendered = isMax
        ? `<span class="mono">unlimited</span> <span class="hint">(max uint256)</span>`
        : `<span class="mono">${escapeHtml(val)}</span> <span class="hint">(${human} ${escapeHtml(tokenInfo.symbol)})</span>`;
    } else {
      rendered = `<span class="mono">${escapeHtml(val)}</span>`;
    }
    rows += `<tr><td class="field-name">${escapeHtml(key)}</td><td>${rendered}</td></tr>`;
  }
  return `
    <div class="fn-decode">
      <div class="fn-name">${escapeHtml(decoded.name)}()</div>
      <table>${rows}</table>
    </div>`;
}

/** Render the full transaction for review. */
export function renderTransaction(data: TxPayload): string {
  const chainStr = String(data.chainId);
  const chainName = CHAIN_NAMES[chainStr] ?? `Chain ${data.chainId}`;
  const nativeCurrency = NATIVE_CURRENCY[chainStr] ?? "ETH";
  const tokenInfo = KNOWN_TOKENS[data.to.toLowerCase()] ?? null;

  // Warning banner
  let html = `
    <div class="format-label">Transaction</div>
    <div class="tx-warning">
      This will send a real transaction on <strong>${escapeHtml(chainName)}</strong>.
      Review carefully before confirming in your wallet.
    </div>`;

  // Transaction details
  let rows = "";

  // Chain
  rows += `<tr><td class="field-name">chain</td><td><span class="mono">${data.chainId}</span> <span class="hint">(${escapeHtml(chainName)})</span></td></tr>`;

  // To
  const toLabel = tokenInfo ? tokenInfo.symbol : undefined;
  rows += `<tr><td class="field-name">to</td><td>${renderAddress(data.chainId, data.to, { label: toLabel })}</td></tr>`;

  // Value
  if (data.value && data.value !== "0x0" && data.value !== "0x00") {
    const valueDisplay = formatWei(data.value);
    rows += `<tr><td class="field-name">value</td><td><span class="mono">${escapeHtml(data.value)}</span> <span class="hint">(${valueDisplay} ${escapeHtml(nativeCurrency)})</span></td></tr>`;
  }

  html += `<div class="section"><h3>Transaction Details</h3><table>${rows}</table></div>`;

  // Function call decoding
  if (data.data && data.data !== "0x") {
    const decoded = decodeERC20(data.data);
    if (decoded) {
      html += `<div class="section"><h3>Function Call</h3>${renderDecodedCall(decoded, data.chainId, tokenInfo)}</div>`;
    } else {
      html += `<div class="section"><h3>Calldata</h3>
        <div class="hint" style="margin-bottom:0.5rem">Unknown function (selector: <code>${escapeHtml(data.data.slice(0, 10))}</code>)</div>
        <div class="mono" style="font-size:0.72rem;word-break:break-all;max-height:200px;overflow-y:auto">${escapeHtml(data.data)}</div>
      </div>`;
    }
  }

  return html;
}

/** Validate that the parsed data is a transaction payload. */
export function validateTx(data: unknown): data is TxPayload {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  return (
    typeof d.to === "string" &&
    /^0x[0-9a-fA-F]{40}$/.test(d.to) &&
    typeof d.chainId === "number"
  );
}

/** Transaction format handler for the registry. */
export const txHandler: FormatHandler<TxPayload> = {
  code: "tx",
  mode: "sign",
  label: "Transaction",
  description: "Send a transaction (approvals, transfers, contract calls)",
  buttonLabel: "Send Transaction",
  validate: validateTx,
  render: renderTransaction,
  async execute(data, wallet): Promise<SignResult> {
    const txHash = await sendTransaction(data, wallet!.addressRaw!);
    return {
      value: txHash,
      label: "Transaction Sent",
      txContext: { chainId: data.chainId },
    };
  },
  buildVerifyPayload(data, result) {
    return {
      format: "v-tx",
      data: { txHash: result.value, chainId: data.chainId },
    };
  },
};

registerFormat(txHandler);
