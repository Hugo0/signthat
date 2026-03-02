import { base64urlDecode, base64urlEncode, escapeHtml, truncate, splitChecksum, verifyChecksum, computeChecksum, copyToClipboard } from "./utils";
import { initScribbleCanvas } from "./scribble";
import { getFormat, getFormatsByMode, getAllFormats, type FormatHandler, type SignResult, type VerifyResult, type VerifyPayload } from "./formats/registry";
import "./formats/index"; // register all format handlers
import { validateEIP712, type EIP712TypedData } from "./formats/eip712";
import { validateTx, type TxPayload } from "./formats/transaction";
import { explorerTxUrl } from "./formats/chains";
import {
  startWalletDiscovery,
  getDiscoveredWallets,
  connectWallet,
  waitForReceipt,
  type WalletState,
} from "./wallet";

// Build-time constants injected by build.sh
declare const __GIT_HASH__: string;
declare const __BUILD_HASH__: string;

/** Parse the URL fragment: #<format>/<base64url-payload>.<checksum> */
function parseFragment(): { format: string; payload: string; checksum: string | null } | null {
  const hash = window.location.hash.slice(1); // remove #
  if (!hash) return null;
  const slashIdx = hash.indexOf("/");
  if (slashIdx === -1) return null;
  const format = hash.slice(0, slashIdx);
  const raw = hash.slice(slashIdx + 1);
  const { payload, checksum } = splitChecksum(raw);
  return { format, payload, checksum };
}

/** Application state. */
const DISCONNECTED: WalletState = { connected: false, address: null, addressRaw: null, chainId: null, providerName: null };

interface AppState {
  format: string;
  handler: FormatHandler;
  data: unknown;
}

let payloadState: AppState | null = null;
let wallet: WalletState = { ...DISCONNECTED };
let expectedSigner: string | null = null;

function $(id: string): HTMLElement {
  return document.getElementById(id)!;
}

function show(id: string) {
  $(id).classList.remove("hidden");
}

function hide(id: string) {
  $(id).classList.add("hidden");
}

/** Render error state. */
function showError(msg: string) {
  $("content").innerHTML = `<div class="error">${msg}</div>`;
}

/** Generate a checksummed SecureSign URL. */
async function buildUrl(format: string, jsonStr: string): Promise<string> {
  const encoded = base64urlEncode(jsonStr);
  const cs = await computeChecksum(encoded);
  return `${window.location.origin}${window.location.pathname}#${format}/${encoded}.${cs}`;
}

/** Paired demo definitions: sign → verify for landing page. */
const DEMO_PAIRS = [
  {
    label: "EIP-712",
    sign: {
      title: "Polymarket Order",
      badge: "712",
      payload: {
        primaryType: "Order",
        types: {
          EIP712Domain: [
            { name: "name", type: "string" },
            { name: "version", type: "string" },
            { name: "chainId", type: "uint256" },
            { name: "verifyingContract", type: "address" },
          ],
          Order: [
            { name: "maker", type: "address" },
            { name: "taker", type: "address" },
            { name: "tokenId", type: "uint256" },
            { name: "makerAmount", type: "uint256" },
            { name: "takerAmount", type: "uint256" },
            { name: "side", type: "uint8" },
            { name: "expiration", type: "uint256" },
            { name: "nonce", type: "uint256" },
            { name: "feeRateBps", type: "uint256" },
            { name: "signatureType", type: "uint8" },
          ],
        },
        domain: {
          name: "Polymarket CTF Exchange",
          version: "1",
          chainId: 137,
          verifyingContract: "0xC5d563A36AE78145C45a50134d48A1215220f80a",
        },
        message: {
          maker: "0xB92FCCCc63893856Da2a445d861f0942788D6479",
          taker: "0x0000000000000000000000000000000000000000",
          tokenId: "52114319501245915516055106046884209969926127482827954674443846427813813222426",
          makerAmount: "50000000",
          takerAmount: "31000000",
          side: "0",
          expiration: "0",
          nonce: "0",
          feeRateBps: "0",
          signatureType: "0",
        },
      },
    },
    verify: {
      title: "Verify",
      badge: "v-712",
      payload: {
        typedData: {
          primaryType: "Order",
          types: {
            EIP712Domain: [{ name: "name", type: "string" }, { name: "chainId", type: "uint256" }],
            Order: [{ name: "maker", type: "address" }, { name: "amount", type: "uint256" }],
          },
          domain: { name: "TestExchange", chainId: 137 },
          message: { maker: "0xB92FCCCc63893856Da2a445d861f0942788D6479", amount: "2000000" },
        },
        signature: "0x" + "ab".repeat(32) + "cd".repeat(32) + "1b",
        signer: "0xB92FCCCc63893856Da2a445d861f0942788D6479",
      },
    },
  },
  {
    label: "Personal Message",
    sign: {
      title: "Message",
      badge: "191",
      payload: {
        message: "I agree to the terms of service for ExampleDAO.\n\nWallet: 0xB92FCCCc63893856Da2a445d861f0942788D6479\nTimestamp: 2025-01-15T10:30:00Z",
      },
    },
    verify: {
      title: "Verify",
      badge: "v-191",
      payload: {
        message: "Hello from SecureSign!",
        signature: "0x" + "ab".repeat(32) + "cd".repeat(32) + "1b",
        signer: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
      },
    },
  },
  {
    label: "Transaction",
    sign: {
      title: "USDC Approval",
      badge: "tx",
      payload: {
        to: "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174",
        data: "0x095ea7b3000000000000000000000000C5d563A36AE78145C45a50134d48A1215220f80a00000000000000000000000000000000000000000000000000000000ffffffff",
        chainId: 137,
      },
    },
    verify: {
      title: "Verify",
      badge: "v-tx",
      payload: {
        txHash: "0xae9ad84b0850dc49e81787c9c1ab1a0d88a3e99bb19b78e6b26af2b0f18f0dab",
        chainId: 1,
      },
    },
  },
];

/** Render paired demo cards HTML: sign → verify for each format. */
async function renderDemoCards(): Promise<string> {
  const pairs = await Promise.all(
    DEMO_PAIRS.map(async (pair) => {
      const signUrl = await buildUrl(pair.sign.badge, JSON.stringify(pair.sign.payload, null, 0));
      const verifyUrl = await buildUrl(pair.verify.badge, JSON.stringify(pair.verify.payload, null, 0));
      return `<div class="demo-pair">
        <div class="demo-pair-label">${escapeHtml(pair.label)}</div>
        <div class="demo-pair-row">
          <a class="demo-half demo-sign" href="${escapeHtml(signUrl)}">
            <span class="demo-card-badge">${escapeHtml(pair.sign.badge)}</span>
            <span>Sign: ${escapeHtml(pair.sign.title)}</span>
          </a>
          <span class="demo-arrow">\u2192</span>
          <a class="demo-half demo-verify" href="${escapeHtml(verifyUrl)}">
            <span class="demo-card-badge">${escapeHtml(pair.verify.badge)}</span>
            <span>${escapeHtml(pair.verify.title)}</span>
          </a>
        </div>
      </div>`;
    })
  );
  return pairs.join("");
}

let _demoCardsCache: string | null = null;

/** Render compose/landing page when no payload in URL. */
async function showCompose() {
  let activeTab = "712";

  if (!_demoCardsCache) _demoCardsCache = await renderDemoCards();
  const demoCardsHtml = _demoCardsCache;

  // Build format tabs from registry
  const signFormats = getFormatsByMode("sign");
  const verifyFormats = getFormatsByMode("verify");

  const signTabs = signFormats.map((f) =>
    `<button class="tab${f.code === "712" ? " active" : ""}" data-tab="${escapeHtml(f.code)}">${escapeHtml(f.code)}</button>`
  ).join("");
  const verifyTabs = verifyFormats.map((f) =>
    `<button class="tab" data-tab="${escapeHtml(f.code)}">${escapeHtml(f.code)}</button>`
  ).join("");

  $("content").innerHTML = `
    <div class="hero">
      <div class="hero-title">Sign, share, verify</div>
      <div class="hero-sub">Ethereum signing with a built-in proof loop. No backend · IPFS-hosted · Open source</div>
    </div>

    <div class="demo-pairs">${demoCardsHtml}</div>

    <div class="compose-divider">or compose</div>

    <div class="section">
      <h3>Create URL</h3>
      <div class="format-tab-groups">
        <div class="format-tab-group">
          <span class="tab-group-label">sign</span>
          <div class="format-tabs">${signTabs}</div>
        </div>
        <div class="format-tab-group">
          <span class="tab-group-label">verify</span>
          <div class="format-tabs">${verifyTabs}</div>
        </div>
      </div>
      <div id="compose-712">
        <textarea id="compose-input-712" rows="12" style="
          width: 100%; background: var(--mono-bg); color: var(--text); border: 1px solid var(--border);
          border-radius: 4px; padding: 0.75rem; font-family: Menlo, 'Courier New', monospace;
          font-size: 0.78rem; resize: vertical; line-height: 1.4;
        " placeholder='{"primaryType":"Order","types":{...},"domain":{...},"message":{...}}'></textarea>
      </div>
      <div id="compose-tx" class="hidden">
        <div class="form-group">
          <label>To (contract address)</label>
          <input id="tx-to" type="text" placeholder="0x..." />
        </div>
        <div class="form-group">
          <label>Calldata (hex)</label>
          <textarea id="tx-data" rows="4" placeholder="0x095ea7b3..."></textarea>
        </div>
        <div class="form-group">
          <label>Value (hex wei, default 0x0)</label>
          <input id="tx-value" type="text" value="0x0" />
        </div>
        <div class="form-group">
          <label>Chain ID</label>
          <input id="tx-chainid" type="number" value="137" />
        </div>
      </div>
      <div id="compose-191" class="hidden">
        <textarea id="compose-input-191" rows="8" style="
          width: 100%; background: var(--mono-bg); color: var(--text); border: 1px solid var(--border);
          border-radius: 4px; padding: 0.75rem; font-family: Menlo, 'Courier New', monospace;
          font-size: 0.78rem; resize: vertical; line-height: 1.4;
        " placeholder="Type your message here..."></textarea>
      </div>
      <div id="compose-generic" class="hidden">
        <div class="hint" style="margin-bottom:0.5rem" id="compose-generic-hint"></div>
        <textarea id="compose-input-generic" rows="12" style="
          width: 100%; background: var(--mono-bg); color: var(--text); border: 1px solid var(--border);
          border-radius: 4px; padding: 0.75rem; font-family: Menlo, 'Courier New', monospace;
          font-size: 0.78rem; resize: vertical; line-height: 1.4;
        " placeholder="Paste JSON payload..."></textarea>
      </div>
      <div id="compose-error" style="color: var(--red); font-size: 0.82rem; margin-top: 0.5rem;" class="hidden"></div>
      <button id="compose-btn" class="btn-primary" style="margin-top: 0.75rem;">Generate URL</button>
      <div id="compose-result" class="hidden" style="margin-top: 1rem;">
        <div style="font-size: 0.78rem; color: var(--text-dim); margin-bottom: 0.4rem;">URL:</div>
        <div class="signature-box">
          <div id="compose-url" style="font-family: Menlo, 'Courier New', monospace; font-size: 0.72rem; word-break: break-all; color: var(--accent);"></div>
        </div>
        <div class="result-actions">
          <button id="compose-copy" class="btn-secondary">Copy URL</button>
          <button id="compose-open" class="btn-secondary">Open</button>
          <button id="compose-share-twitter" class="btn-secondary">Share on X</button>
          <button id="compose-copy-md" class="btn-secondary">Copy Markdown</button>
        </div>
      </div>
    </div>`;

  // Demo card clicks: let the browser update the hash, hashchange listener handles navigation

  // Expand explainer by default on landing page
  ($("explainer") as HTMLDetailsElement).open = true;

  // All compose panels
  const composePanels = ["compose-712", "compose-tx", "compose-191", "compose-generic"];

  // Tab switching
  function setTab(tab: string) {
    activeTab = tab;
    // Update active tab styling
    $("content").querySelectorAll(".format-tabs .tab").forEach((el) => {
      (el as HTMLElement).classList.toggle("active", el.getAttribute("data-tab") === tab);
    });
    // Show correct compose panel
    for (const id of composePanels) $(id).classList.add("hidden");
    if (tab === "712") $("compose-712").classList.remove("hidden");
    else if (tab === "tx") $("compose-tx").classList.remove("hidden");
    else if (tab === "191") $("compose-191").classList.remove("hidden");
    else {
      const handler = getFormat(tab);
      $("compose-generic-hint").textContent = handler ? handler.description : `Paste ${tab} JSON payload`;
      $("compose-generic").classList.remove("hidden");
    }
    $("compose-error").classList.add("hidden");
    $("compose-result").classList.add("hidden");
  }

  // Wire all tab buttons
  $("content").querySelectorAll(".format-tabs .tab").forEach((el) => {
    el.addEventListener("click", () => setTab(el.getAttribute("data-tab") ?? "712"));
  });

  $("compose-btn").addEventListener("click", async () => {
    if (activeTab === "712") {
      await handleCompose712();
    } else if (activeTab === "tx") {
      await handleComposeTx();
    } else if (activeTab === "191") {
      await handleCompose191();
    } else {
      await handleComposeGeneric(activeTab);
    }
  });

  wireComposeResultButtons();
}

/** Handle compose for EIP-712 payloads. */
async function handleCompose712() {
  const input = ($("compose-input-712") as HTMLTextAreaElement).value.trim();
  const errorEl = $("compose-error");
  const resultEl = $("compose-result");

  errorEl.classList.add("hidden");
  resultEl.classList.add("hidden");

  if (!input) {
    errorEl.textContent = "Paste EIP-712 JSON above.";
    errorEl.classList.remove("hidden");
    return;
  }

  let data: unknown;
  try {
    data = JSON.parse(input);
  } catch {
    errorEl.textContent = "Invalid JSON.";
    errorEl.classList.remove("hidden");
    return;
  }

  if (!validateEIP712(data)) {
    errorEl.textContent = "Missing required EIP-712 fields: primaryType, types, domain, message.";
    errorEl.classList.remove("hidden");
    return;
  }

  const json = JSON.stringify(data, null, 0);
  const url = await buildUrl("712", json);
  showComposeResult(url);
}

/** Handle compose for transaction payloads. */
async function handleComposeTx() {
  const errorEl = $("compose-error");
  const resultEl = $("compose-result");

  errorEl.classList.add("hidden");
  resultEl.classList.add("hidden");

  const to = ($("tx-to") as HTMLInputElement).value.trim();
  const data = ($("tx-data") as HTMLTextAreaElement).value.trim();
  const value = ($("tx-value") as HTMLInputElement).value.trim() || "0x0";
  const chainId = parseInt(($("tx-chainid") as HTMLInputElement).value, 10);

  if (!to || !/^0x[0-9a-fA-F]{40}$/.test(to)) {
    errorEl.textContent = "Enter a valid contract address (0x... 40 hex chars).";
    errorEl.classList.remove("hidden");
    return;
  }

  if (isNaN(chainId) || chainId <= 0) {
    errorEl.textContent = "Enter a valid Chain ID.";
    errorEl.classList.remove("hidden");
    return;
  }

  const payload: TxPayload = { to, chainId };
  if (data && data !== "0x") payload.data = data;
  if (value && value !== "0x0") payload.value = value;

  const json = JSON.stringify(payload);
  const url = await buildUrl("tx", json);
  showComposeResult(url);
}

/** Handle compose for personal message (EIP-191). */
async function handleCompose191() {
  const errorEl = $("compose-error");
  const resultEl = $("compose-result");
  errorEl.classList.add("hidden");
  resultEl.classList.add("hidden");

  const message = ($("compose-input-191") as HTMLTextAreaElement).value;
  if (!message) {
    errorEl.textContent = "Type a message above.";
    errorEl.classList.remove("hidden");
    return;
  }

  const json = JSON.stringify({ message });
  const url = await buildUrl("191", json);
  showComposeResult(url);
}

/** Handle compose for generic JSON formats (permit, siwe, safe, verify-*). */
async function handleComposeGeneric(format: string) {
  const errorEl = $("compose-error");
  const resultEl = $("compose-result");
  errorEl.classList.add("hidden");
  resultEl.classList.add("hidden");

  const input = ($("compose-input-generic") as HTMLTextAreaElement).value.trim();
  if (!input) {
    errorEl.textContent = "Paste JSON payload above.";
    errorEl.classList.remove("hidden");
    return;
  }

  let data: unknown;
  try {
    data = JSON.parse(input);
  } catch {
    errorEl.textContent = "Invalid JSON.";
    errorEl.classList.remove("hidden");
    return;
  }

  const handler = getFormat(format);
  if (handler && !handler.validate(data)) {
    errorEl.textContent = `Invalid ${handler.label} payload.`;
    errorEl.classList.remove("hidden");
    return;
  }

  const json = JSON.stringify(data, null, 0);
  const url = await buildUrl(format, json);
  showComposeResult(url);
}

/** Flash a button to "Copied!" and back, preserving width to avoid layout shift. */
function flashButton(btn: HTMLElement, originalText: string) {
  btn.style.minWidth = btn.offsetWidth + "px";
  btn.textContent = "\u2713 Copied";
  setTimeout(() => { btn.textContent = originalText; btn.style.minWidth = ""; }, 1500);
}

/** The last generated compose URL (avoids stale closures in event listeners). */
let _composeUrl = "";

/** Display the generated URL with copy/open buttons. */
function showComposeResult(url: string) {
  _composeUrl = url;
  $("compose-url").textContent = url;
  $("compose-result").classList.remove("hidden");
}

/** Wire compose result buttons once (called from showCompose). */
function wireComposeResultButtons() {
  $("compose-copy").addEventListener("click", async () => {
    if (!_composeUrl) return;
    await copyToClipboard(_composeUrl);
    flashButton($("compose-copy"), "Copy URL");
  });

  $("compose-open").addEventListener("click", () => {
    if (!_composeUrl) return;
    // Extract the hash portion and navigate via SPA
    const hashIdx = _composeUrl.indexOf("#");
    if (hashIdx !== -1) {
      window.location.hash = _composeUrl.slice(hashIdx);
    }
  });

  $("compose-share-twitter").addEventListener("click", () => {
    if (!_composeUrl) return;
    const text = `Review and sign this Ethereum payload with your hardware wallet:\n${_composeUrl}`;
    const intentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(intentUrl, "_blank", "noopener");
  });

  $("compose-copy-md").addEventListener("click", async () => {
    if (!_composeUrl) return;
    const md = `[Review and sign this payload](${_composeUrl})`;
    await copyToClipboard(md);
    flashButton($("compose-copy-md"), "Copy Markdown");
  });
}

/** Update the wallet status display. */
function updateWalletUI() {
  if (!wallet.connected || !wallet.address) return;

  const addrDisplay = truncate(wallet.address, 6);
  const safeName = escapeHtml(wallet.providerName ?? "Wallet");
  const matchesSigner =
    expectedSigner && wallet.address.toLowerCase() === expectedSigner.toLowerCase();

  let statusHtml = `Connected via <strong>${safeName}</strong>: <span class="mono">${addrDisplay}</span>`;
  if (expectedSigner) {
    if (matchesSigner) {
      statusHtml += ' <span class="match">&#10003; matches signer</span>';
    } else {
      statusHtml += ' <span class="warn">&#9888; different from payload signer</span>';
    }
  }
  statusHtml += ' <button class="btn-link" id="disconnect-btn">change</button>';

  $("wallet-status").innerHTML = statusHtml;
  show("wallet-status");
  hide("connect-section");
  show("sign-section");

  // Update button text based on format handler
  $("sign-btn").textContent = payloadState?.handler?.buttonLabel ?? "Sign with Wallet";

  $("disconnect-btn").addEventListener("click", handleDisconnect);
}

/** Render wallet picker buttons (EIP-6963). */
function renderWalletPicker() {
  const wallets = getDiscoveredWallets();

  if (wallets.length === 0) {
    $("connect-section").innerHTML =
      '<button id="connect-btn" class="btn-primary">Connect Wallet</button>';
    $("connect-btn").addEventListener("click", () => handleConnect());
    return;
  }

  if (wallets.length === 1) {
    const w = wallets[0];
    $("connect-section").innerHTML = `
      <button id="connect-btn" class="btn-primary wallet-btn">
        <img src="${escapeHtml(w.info.icon)}" alt="" class="wallet-icon">
        Connect ${escapeHtml(w.info.name)}
      </button>`;
    $("connect-btn").addEventListener("click", () => handleConnect(w.info.uuid));
    return;
  }

  const buttons = wallets
    .map(
      (w) => `
      <button class="btn-wallet" data-uuid="${escapeHtml(w.info.uuid)}">
        <img src="${escapeHtml(w.info.icon)}" alt="" class="wallet-icon">
        <span>${escapeHtml(w.info.name)}</span>
      </button>`
    )
    .join("");

  $("connect-section").innerHTML = `
    <div class="wallet-picker-label">Choose wallet</div>
    <div class="wallet-picker">${buttons}</div>`;

  for (const w of wallets) {
    const btn = $("connect-section").querySelector(`[data-uuid="${w.info.uuid}"]`) as HTMLElement;
    btn?.addEventListener("click", () => handleConnect(w.info.uuid));
  }
}

/** Handle wallet connection. */
async function handleConnect(uuid?: string) {
  const buttons = $("connect-section").querySelectorAll("button");
  buttons.forEach((b) => {
    (b as HTMLButtonElement).disabled = true;
  });

  try {
    wallet = await connectWallet(uuid);
    updateWalletUI();
  } catch (err) {
    buttons.forEach((b) => {
      (b as HTMLButtonElement).disabled = false;
    });
    $("sign-error").textContent = errorMessage(err, "Failed to connect wallet");
    show("sign-error");
  }
}

/** Extract a user-friendly error message from a wallet RPC error. */
function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null) {
    const rpcErr = err as Record<string, unknown>;
    return String(rpcErr.message || rpcErr.reason || JSON.stringify(err));
  }
  return fallback;
}

/** Render a verify CTA block after signing, with Verify Now / Copy Link / Share on X. */
async function renderVerifyCTA(verifyPayload: VerifyPayload) {
  const json = JSON.stringify(verifyPayload.data, null, 0);
  const url = await buildUrl(verifyPayload.format, json);

  // Remove any previous CTA before appending
  $("result-section").querySelector(".verify-cta")?.remove();

  const cta = document.createElement("div");
  cta.className = "verify-cta";
  cta.innerHTML = `
    <div class="verify-cta-label">Verify this signature</div>
    <div class="verify-cta-actions">
      <button class="btn-secondary verify-now">Verify Now</button>
      <button class="btn-secondary verify-copy">Copy Link</button>
      <button class="btn-secondary verify-share">Share on X</button>
    </div>`;

  $("result-section").appendChild(cta);

  cta.querySelector(".verify-now")!.addEventListener("click", () => {
    window.location.hash = url.slice(url.indexOf("#"));
  });

  const copyBtn = cta.querySelector(".verify-copy") as HTMLElement;
  copyBtn.addEventListener("click", async () => {
    await copyToClipboard(url);
    flashButton(copyBtn, "Copy Link");
  });

  cta.querySelector(".verify-share")!.addEventListener("click", () => {
    const text = `Verify this Ethereum signature:\n${url}`;
    const intentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(intentUrl, "_blank", "noopener");
  });
}

/** Generic sign/execute handler — delegates to the format handler. */
async function handleAction() {
  if (!payloadState || !wallet.addressRaw) return;

  const { handler, data } = payloadState;
  const btn = $("sign-btn") as HTMLButtonElement;
  const originalLabel = btn.textContent ?? "Sign with Wallet";
  btn.disabled = true;
  btn.textContent = "Check your wallet...";

  try {
    const result = (await handler.execute(data, wallet)) as SignResult;

    hide("sign-section");
    $("result-label").textContent = result.label;
    $("signature-value").textContent = result.value;

    // Transaction-specific: explorer link + confirmation polling
    if (result.txContext) {
      $("signature-value").classList.add("tx-hash");
      const txUrl = explorerTxUrl(result.txContext.chainId, result.value);
      if (txUrl) {
        const link = $("explorer-link") as HTMLAnchorElement;
        link.href = txUrl;
        link.classList.remove("hidden");
      }
    }

    show("result-section");

    // Render verify CTA if handler supports it
    if (handler.buildVerifyPayload) {
      const verifyPayload = handler.buildVerifyPayload(data, result, wallet);
      if (verifyPayload) renderVerifyCTA(verifyPayload).catch(() => {});
    }

    // Poll for tx confirmation if applicable
    if (result.txContext) {
      $("tx-confirmation").innerHTML = '<div class="tx-confirming">Waiting for confirmation...</div>';
      show("tx-confirmation");

      const receipt = await waitForReceipt(result.value);
      if (receipt) {
        if (receipt.status) {
          $("tx-confirmation").innerHTML = `<div class="tx-confirming" style="color:var(--green)">&#10003; Confirmed in block #${receipt.blockNumber}</div>`;
        } else {
          $("tx-confirmation").innerHTML = '<div class="tx-confirming" style="color:var(--red)">&#10007; Transaction reverted</div>';
        }
      } else {
        $("tx-confirmation").innerHTML = '<div class="tx-confirming">Confirmation timed out. Check the explorer for status.</div>';
      }
    }
  } catch (err: unknown) {
    btn.disabled = false;
    btn.textContent = originalLabel;
    console.error("Action error:", err);
    $("sign-error").textContent = errorMessage(err, "Action failed");
    show("sign-error");
  }
}

/** Copy result to clipboard. */
async function handleCopy() {
  const sig = $("signature-value").textContent;
  if (!sig) return;
  await copyToClipboard(sig);
  flashButton($("copy-btn"), "Copy");
}

/** Disconnect and go back to wallet picker. */
function handleDisconnect() {
  wallet = { ...DISCONNECTED };
  hide("wallet-status");
  hide("sign-section");
  hide("sign-error");
  renderWalletPicker();
  show("connect-section");
}

/** Reset app state between navigations. */
function resetState() {
  payloadState = null;
  wallet = { ...DISCONNECTED };
  expectedSigner = null;
  // Reset UI sections that persist across navigations
  hide("wallet-status");
  hide("connect-section");
  hide("sign-section");
  hide("sign-error");
  hide("result-section");
  $("result-section").querySelector(".verify-cta")?.remove();
  $("sign-btn").textContent = "Sign with Wallet";
}

/** Navigate based on current URL hash. Called on init and hashchange. */
async function navigate() {
  resetState();

  // Parse URL fragment
  const parsed = parseFragment();
  if (!parsed) {
    await showCompose();
    return;
  }

  // Verify checksum
  const checksumValid = await verifyChecksum(parsed.payload, parsed.checksum);
  if (!checksumValid) {
    showError("URL checksum mismatch — this link may be corrupted or truncated. Ask the sender for the original URL.");
    return;
  }

  // Decode payload
  let decoded: string;
  try {
    decoded = base64urlDecode(parsed.payload);
  } catch {
    showError("Failed to decode payload. The URL may be corrupted.");
    return;
  }

  // Parse JSON
  let data: unknown;
  try {
    data = JSON.parse(decoded);
  } catch {
    showError("Payload is not valid JSON.");
    return;
  }

  // Dispatch via format registry
  const handler = getFormat(parsed.format);
  if (!handler) {
    const supported = getAllFormats().map((f) => f.code).join(", ");
    showError(`Unsupported format: "${escapeHtml(parsed.format)}". Supported: ${supported}`);
    return;
  }

  if (!handler.validate(data)) {
    showError(`Invalid ${handler.label} payload.`);
    return;
  }

  payloadState = { format: parsed.format, handler, data };

  // Extract expected signer if the handler provides it
  if (handler.expectedSigner) {
    expectedSigner = handler.expectedSigner(data);
  }

  $("content").innerHTML = handler.render(data);

  if (handler.mode === "sign") {
    // Set button label and wire generic action handler
    $("sign-btn").textContent = handler.buttonLabel ?? "Sign with Wallet";
    ($("sign-btn") as HTMLButtonElement).onclick = handleAction;

    // Give EIP-6963 announcements time to arrive, then render wallet picker
    setTimeout(() => {
      renderWalletPicker();
      show("connect-section");
    }, 100);
  } else {
    // Verification mode — execute immediately, no wallet needed
    hide("connect-section");
    hide("sign-section");
    try {
      const result = (await handler.execute(data)) as VerifyResult;
      const statusClass = result.valid ? "verify-pass" : "verify-fail";
      const icon = result.valid ? "&#10003;" : "&#10007;";
      $("content").innerHTML += `
        <div class="verify-result ${statusClass}">
          <span class="verify-icon">${icon}</span>
          ${result.html}
        </div>`;
    } catch (err: unknown) {
      $("content").innerHTML += `<div class="verify-result verify-fail">
        <span class="verify-icon">&#10007;</span>
        Verification error: ${escapeHtml(errorMessage(err, "Unknown error"))}
      </div>`;
    }
  }

  // Wire up copy button (onclick= to avoid stacking listeners across navigations)
  ($("copy-btn") as HTMLButtonElement).onclick = handleCopy;
}

/** Initialize the app (one-time setup on DOMContentLoaded). */
async function init() {
  // Start EIP-6963 wallet discovery immediately
  startWalletDiscovery();

  // Initialize scribble canvas
  initScribbleCanvas();

  // Set build info in footer
  const gitHash = typeof __GIT_HASH__ !== "undefined" ? __GIT_HASH__ : "dev";
  const buildHash = typeof __BUILD_HASH__ !== "undefined" ? __BUILD_HASH__ : "dev";
  $("git-hash").textContent = `git:${gitHash}`;
  $("build-hash").textContent = `sha256:${buildHash}`;

  // Make header title a home link
  $("home-link").addEventListener("click", (e) => {
    e.preventDefault();
    history.pushState(null, "", window.location.pathname);
    navigate();
  });

  // Global copy-inline handler (once, delegated)
  document.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest(".copy-inline") as HTMLElement | null;
    if (!btn) return;
    const text = btn.dataset.copy;
    if (!text) return;
    copyToClipboard(text).then(() => {
      const orig = btn.innerHTML;
      btn.textContent = "\u2713";
      setTimeout(() => (btn.innerHTML = orig), 1000);
    });
  });

  // Deduplicate hashchange + popstate (both fire on hash changes in most browsers)
  let lastNav = "";
  const onNav = () => {
    const key = window.location.hash + "|" + window.location.pathname;
    if (key === lastNav) return;
    lastNav = key;
    navigate();
  };
  window.addEventListener("hashchange", onNav);
  window.addEventListener("popstate", onNav);

  // Initial navigation
  await navigate();
}

document.addEventListener("DOMContentLoaded", init);
