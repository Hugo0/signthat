import { base64urlDecode, truncate } from "./utils";
import { renderEIP712, validateEIP712, type EIP712TypedData } from "./formats/eip712";
import { connectWallet, signTypedData, type WalletState } from "./wallet";

// Build-time constants injected by build.sh
declare const __GIT_HASH__: string;
declare const __BUILD_HASH__: string;

/** Parse the URL fragment: #<format>/<base64url-payload> */
function parseFragment(): { format: string; payload: string } | null {
  const hash = window.location.hash.slice(1); // remove #
  if (!hash) return null;
  const slashIdx = hash.indexOf("/");
  if (slashIdx === -1) return null;
  return {
    format: hash.slice(0, slashIdx),
    payload: hash.slice(slashIdx + 1),
  };
}

/** Application state. */
let typedData: EIP712TypedData | null = null;
let wallet: WalletState = { connected: false, address: null, chainId: null };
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

/** Update the wallet status display. */
function updateWalletUI() {
  if (!wallet.connected || !wallet.address) return;

  const addrDisplay = truncate(wallet.address, 6);
  const matchesSigner =
    expectedSigner && wallet.address.toLowerCase() === expectedSigner.toLowerCase();

  let statusHtml = `Connected: <span class="mono">${addrDisplay}</span>`;
  if (expectedSigner) {
    if (matchesSigner) {
      statusHtml += ' <span class="match">&#10003; matches signer</span>';
    } else {
      statusHtml += ' <span class="warn">&#9888; different from payload signer</span>';
    }
  }

  $("wallet-status").innerHTML = statusHtml;
  show("wallet-status");
  hide("connect-section");
  show("sign-section");
}

/** Handle wallet connection. */
async function handleConnect() {
  const btn = $("connect-btn") as HTMLButtonElement;
  btn.disabled = true;
  btn.textContent = "Connecting...";

  try {
    wallet = await connectWallet();
    updateWalletUI();
  } catch (err) {
    btn.disabled = false;
    btn.textContent = "Connect Wallet";
    showError(err instanceof Error ? err.message : "Failed to connect wallet");
  }
}

/** Handle signing. */
async function handleSign() {
  if (!typedData || !wallet.address) return;

  const btn = $("sign-btn") as HTMLButtonElement;
  btn.disabled = true;
  btn.textContent = "Check your wallet...";

  try {
    const signature = await signTypedData(wallet.address, typedData);

    // Show signature result
    hide("sign-section");
    $("signature-value").textContent = signature;
    show("result-section");
  } catch (err) {
    btn.disabled = false;
    btn.textContent = "Sign with Wallet";
    const msg = err instanceof Error ? err.message : "Signing failed";
    $("sign-error").textContent = msg;
    show("sign-error");
  }
}

/** Copy signature to clipboard. */
async function handleCopy() {
  const sig = $("signature-value").textContent;
  if (!sig) return;
  await navigator.clipboard.writeText(sig);
  const btn = $("copy-btn");
  btn.textContent = "Copied!";
  setTimeout(() => (btn.textContent = "Copy"), 1500);
}

/** Initialize the app. */
function init() {
  // Set build info in footer
  const gitHash = typeof __GIT_HASH__ !== "undefined" ? __GIT_HASH__ : "dev";
  const buildHash = typeof __BUILD_HASH__ !== "undefined" ? __BUILD_HASH__ : "dev";
  $("git-hash").textContent = `git:${gitHash}`;
  $("build-hash").textContent = `sha256:${buildHash}`;

  // Parse URL fragment
  const parsed = parseFragment();
  if (!parsed) {
    showError("No signing payload in URL. Expected format: #712/&lt;base64url-data&gt;");
    return;
  }

  if (parsed.format !== "712") {
    showError(`Unsupported format: "${parsed.format}". Currently supported: 712`);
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

  // Validate EIP-712 structure
  if (!validateEIP712(data)) {
    showError(
      "Invalid EIP-712 data. Expected: primaryType, types, domain, message."
    );
    return;
  }

  typedData = data;

  // Extract expected signer from message (if present)
  const msg = data.message as Record<string, unknown>;
  if (typeof msg.signer === "string") {
    expectedSigner = msg.signer;
  } else if (typeof msg.maker === "string") {
    expectedSigner = msg.maker;
  }

  // Render the EIP-712 data
  $("content").innerHTML = renderEIP712(data);
  show("connect-section");

  // Wire up buttons
  $("connect-btn").addEventListener("click", handleConnect);
  $("sign-btn").addEventListener("click", handleSign);
  $("copy-btn").addEventListener("click", handleCopy);

  // Explainer toggle
  $("explainer-toggle").addEventListener("click", () => {
    const toggle = $("explainer-toggle");
    const content = $("explainer-content");
    toggle.classList.toggle("open");
    content.classList.toggle("hidden");
  });

  // Auto-connect if wallet is already available
  if (window.ethereum) {
    window.ethereum.on("accountsChanged", () => window.location.reload());
    window.ethereum.on("chainChanged", () => window.location.reload());
  }
}

document.addEventListener("DOMContentLoaded", init);
