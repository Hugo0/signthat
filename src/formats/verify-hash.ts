import { escapeHtml } from "../utils";
import { renderAddress } from "./chains";
import { registerFormat, verifyResultHtml, type FormatHandler, type VerifyResult } from "./registry";
import { ecrecover, keccak256 } from "../crypto";

export interface VerifyHashPayload {
  hash: string;
  signature: string;
  signer: string;
  label?: string;
}

function render(data: VerifyHashPayload): string {
  return `
    <div class="format-label">Verify Hash Attestation</div>
    <div class="section">
      <h3>Attested Hash${data.label ? ` — ${escapeHtml(data.label)}` : ""}</h3>
      <table>
        <tr><td class="field-name">hash</td><td><span class="mono" style="word-break:break-all">${escapeHtml(data.hash)}</span></td></tr>
        <tr><td class="field-name">signer</td><td>${renderAddress(null, data.signer)}</td></tr>
      </table>
    </div>`;
}

function validate(data: unknown): data is VerifyHashPayload {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  return (
    typeof d.hash === "string" &&
    /^0x[0-9a-fA-F]{64}$/.test(d.hash) &&
    typeof d.signature === "string" &&
    /^0x[0-9a-fA-F]{130}$/.test(d.signature) &&
    typeof d.signer === "string" &&
    /^0x[0-9a-fA-F]{40}$/.test(d.signer)
  );
}

/** Ethereum personal_sign prefix for a 32-byte hash (displayed as hex). */
function personalHashSign(hash: string): Uint8Array {
  // The hash was signed as a personal message: "\x19Ethereum Signed Message:\n32" + raw_hash_bytes
  const hashBytes = new Uint8Array(32);
  const clean = hash.startsWith("0x") ? hash.slice(2) : hash;
  for (let i = 0; i < 32; i++) hashBytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);

  const prefix = new TextEncoder().encode(`\x19Ethereum Signed Message:\n32`);
  const combined = new Uint8Array(prefix.length + 32);
  combined.set(prefix);
  combined.set(hashBytes, prefix.length);
  return keccak256(combined);
}

export const verifyHashHandler: FormatHandler<VerifyHashPayload> = {
  code: "v-hash",
  mode: "verify",
  label: "Verify Hash Attestation",
  description: "Verify that an address attested a hash",
  validate,
  render,
  async execute(data): Promise<VerifyResult> {
    const msgHash = personalHashSign(data.hash);
    const recovered = ecrecover(msgHash, data.signature);
    const valid = recovered.toLowerCase() === data.signer.toLowerCase();
    return { valid, html: verifyResultHtml(valid, data.signer, recovered, "Attestation") };
  },
};

registerFormat(verifyHashHandler);
