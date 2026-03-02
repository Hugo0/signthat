import { escapeHtml } from "../utils";
import { registerFormat, type FormatHandler, type SignResult } from "./registry";
import { personalSign } from "../wallet";

export interface PersonalPayload {
  message: string;
}

/** Render the personal message for review. */
export function renderPersonal(data: PersonalPayload): string {
  return `
    <div class="format-label">Personal Message (EIP-191)</div>
    <div class="section">
      <h3>Message</h3>
      <div class="mono" style="white-space:pre-wrap;word-break:break-word;max-height:400px;overflow-y:auto">${escapeHtml(data.message)}</div>
    </div>`;
}

export function validatePersonal(data: unknown): data is PersonalPayload {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  return typeof d.message === "string" && d.message.length > 0;
}

export const personalHandler: FormatHandler<PersonalPayload> = {
  code: "191",
  mode: "sign",
  label: "Personal Message",
  description: "Sign arbitrary text (login, attestation, agreement)",
  validate: validatePersonal,
  render: renderPersonal,
  async execute(data, wallet): Promise<SignResult> {
    const signature = await personalSign(wallet!.addressRaw!, data.message);
    return { value: signature, label: "Signed" };
  },
  buildVerifyPayload(data, result, wallet) {
    return {
      format: "v-191",
      data: { message: data.message, signature: result.value, signer: wallet.address },
    };
  },
};

registerFormat(personalHandler);
