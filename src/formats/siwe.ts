import { escapeHtml } from "../utils";
import { renderAddress } from "./chains";
import { registerFormat, type FormatHandler, type SignResult } from "./registry";
import { personalSign } from "../wallet";

export interface SiwePayload {
  domain: string;
  address: string;
  statement?: string;
  uri: string;
  version: string;
  chainId: number;
  nonce: string;
  issuedAt: string;
  expirationTime?: string;
  resources?: string[];
}

/** Build the EIP-4361 message string from structured fields. */
export function buildSiweMessage(data: SiwePayload): string {
  let msg = `${data.domain} wants you to sign in with your Ethereum account:\n${data.address}\n\n`;
  if (data.statement) msg += `${data.statement}\n\n`;
  msg += `URI: ${data.uri}\n`;
  msg += `Version: ${data.version}\n`;
  msg += `Chain ID: ${data.chainId}\n`;
  msg += `Nonce: ${data.nonce}\n`;
  msg += `Issued At: ${data.issuedAt}`;
  if (data.expirationTime) msg += `\nExpiration Time: ${data.expirationTime}`;
  if (data.resources?.length) {
    msg += `\nResources:`;
    for (const r of data.resources) msg += `\n- ${r}`;
  }
  return msg;
}

function renderSiwe(data: SiwePayload): string {
  let rows = "";
  rows += `<tr><td class="field-name">domain</td><td><span class="mono">${escapeHtml(data.domain)}</span></td></tr>`;
  rows += `<tr><td class="field-name">address</td><td>${renderAddress(data.chainId, data.address)}</td></tr>`;
  if (data.statement) {
    rows += `<tr><td class="field-name">statement</td><td>${escapeHtml(data.statement)}</td></tr>`;
  }
  rows += `<tr><td class="field-name">uri</td><td><span class="mono">${escapeHtml(data.uri)}</span></td></tr>`;
  rows += `<tr><td class="field-name">chain</td><td><span class="mono">${data.chainId}</span></td></tr>`;
  rows += `<tr><td class="field-name">nonce</td><td><span class="mono">${escapeHtml(data.nonce)}</span></td></tr>`;
  rows += `<tr><td class="field-name">issued</td><td><span class="mono">${escapeHtml(data.issuedAt)}</span></td></tr>`;
  if (data.expirationTime) {
    rows += `<tr><td class="field-name">expires</td><td><span class="mono">${escapeHtml(data.expirationTime)}</span></td></tr>`;
  }
  if (data.resources?.length) {
    const resList = data.resources.map((r) => `<li class="mono">${escapeHtml(r)}</li>`).join("");
    rows += `<tr><td class="field-name">resources</td><td><ul style="margin:0;padding-left:1.2rem">${resList}</ul></td></tr>`;
  }

  return `
    <div class="format-label">Sign-In With Ethereum (EIP-4361)</div>
    <div class="section"><h3>Login Request</h3><table>${rows}</table></div>`;
}

function validateSiwe(data: unknown): data is SiwePayload {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  return (
    typeof d.domain === "string" &&
    typeof d.address === "string" &&
    /^0x[0-9a-fA-F]{40}$/.test(d.address) &&
    typeof d.uri === "string" &&
    typeof d.version === "string" &&
    typeof d.chainId === "number" &&
    typeof d.nonce === "string" &&
    typeof d.issuedAt === "string"
  );
}

export const siweHandler: FormatHandler<SiwePayload> = {
  code: "siwe",
  mode: "sign",
  label: "SIWE Login",
  description: "Sign-In With Ethereum (EIP-4361)",
  validate: validateSiwe,
  render: renderSiwe,
  expectedSigner(data) {
    return data.address;
  },
  async execute(data, wallet): Promise<SignResult> {
    const message = buildSiweMessage(data);
    const signature = await personalSign(wallet!.addressRaw!, message, data.chainId);
    return { value: signature, label: "Signed" };
  },
  buildVerifyPayload(data, result, wallet) {
    return {
      format: "v-191",
      data: { message: buildSiweMessage(data), signature: result.value, signer: wallet.address },
    };
  },
};

registerFormat(siweHandler);
