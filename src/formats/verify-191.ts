import { escapeHtml } from "../utils";
import { renderAddress } from "./chains";
import { registerFormat, verifyResultHtml, type FormatHandler, type VerifyResult } from "./registry";
import { personalSignHash, ecrecover } from "../crypto";

export interface Verify191Payload {
  message: string;
  signature: string;
  signer: string;
}

function render(data: Verify191Payload): string {
  return `
    <div class="format-label">Verify Personal Signature (EIP-191)</div>
    <div class="section">
      <h3>Message</h3>
      <div class="mono" style="white-space:pre-wrap;word-break:break-word;max-height:300px;overflow-y:auto">${escapeHtml(data.message)}</div>
    </div>
    <div class="section">
      <h3>Claimed Signer</h3>
      <table>
        <tr><td class="field-name">address</td><td>${renderAddress(null, data.signer)}</td></tr>
      </table>
    </div>`;
}

function validate(data: unknown): data is Verify191Payload {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  return (
    typeof d.message === "string" &&
    typeof d.signature === "string" &&
    /^0x[0-9a-fA-F]{130}$/.test(d.signature) &&
    typeof d.signer === "string" &&
    /^0x[0-9a-fA-F]{40}$/.test(d.signer)
  );
}

export const verify191Handler: FormatHandler<Verify191Payload> = {
  code: "v-191",
  mode: "verify",
  label: "Verify Personal Signature",
  description: "Verify an EIP-191 personal_sign signature",
  validate,
  render,
  async execute(data): Promise<VerifyResult> {
    const msgHash = personalSignHash(data.message);
    const recovered = ecrecover(msgHash, data.signature);
    const valid = recovered.toLowerCase() === data.signer.toLowerCase();
    return { valid, html: verifyResultHtml(valid, data.signer, recovered) };
  },
};

registerFormat(verify191Handler);
