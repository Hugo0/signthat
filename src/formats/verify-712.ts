import { escapeHtml } from "../utils";
import { renderAddress, CHAIN_NAMES } from "./chains";
import { registerFormat, verifyResultHtml, type FormatHandler, type VerifyResult } from "./registry";
import { eip712Hash, ecrecover } from "../crypto";

export interface Verify712Payload {
  typedData: {
    primaryType: string;
    types: Record<string, Array<{ name: string; type: string }>>;
    domain: Record<string, unknown>;
    message: Record<string, unknown>;
  };
  signature: string;
  signer: string;
}

function render(data: Verify712Payload): string {
  const td = data.typedData;
  const chainId = String(td.domain.chainId ?? "");
  const chainName = CHAIN_NAMES[chainId] ?? chainId;

  let domainRows = "";
  for (const [key, val] of Object.entries(td.domain)) {
    domainRows += `<tr><td class="field-name">${escapeHtml(key)}</td><td><span class="mono">${escapeHtml(String(val))}</span></td></tr>`;
  }

  let msgRows = "";
  for (const [key, val] of Object.entries(td.message)) {
    const str = typeof val === "object" ? JSON.stringify(val) : String(val);
    msgRows += `<tr><td class="field-name">${escapeHtml(key)}</td><td><span class="mono">${escapeHtml(str)}</span></td></tr>`;
  }

  return `
    <div class="format-label">Verify EIP-712 Signature</div>
    <div class="section">
      <h3>Domain${chainName ? ` (${escapeHtml(chainName)})` : ""}</h3>
      <table>${domainRows}</table>
    </div>
    <div class="section">
      <h3>Message (${escapeHtml(td.primaryType)})</h3>
      <table>${msgRows}</table>
    </div>
    <div class="section">
      <h3>Claimed Signer</h3>
      <table>
        <tr><td class="field-name">address</td><td>${renderAddress(td.domain.chainId as number ?? null, data.signer)}</td></tr>
      </table>
    </div>`;
}

function validate(data: unknown): data is Verify712Payload {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  if (typeof d.signature !== "string" || !/^0x[0-9a-fA-F]{130}$/.test(d.signature)) return false;
  if (typeof d.signer !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(d.signer)) return false;
  if (!d.typedData || typeof d.typedData !== "object") return false;
  const td = d.typedData as Record<string, unknown>;
  return typeof td.primaryType === "string" && typeof td.types === "object" && typeof td.domain === "object" && typeof td.message === "object";
}

export const verify712Handler: FormatHandler<Verify712Payload> = {
  code: "v-712",
  mode: "verify",
  label: "Verify EIP-712 Signature",
  description: "Verify an EIP-712 typed data signature",
  validate,
  render,
  async execute(data): Promise<VerifyResult> {
    const msgHash = eip712Hash(data.typedData);
    const recovered = ecrecover(msgHash, data.signature);
    const valid = recovered.toLowerCase() === data.signer.toLowerCase();
    return { valid, html: verifyResultHtml(valid, data.signer, recovered) };
  },
};

registerFormat(verify712Handler);
