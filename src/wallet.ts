/** EIP-6963 provider info. */
interface EIP6963ProviderInfo {
  uuid: string;
  name: string;
  icon: string;       // data URI
  rdns: string;        // reverse DNS, e.g. "io.metamask"
}

/** EIP-6963 provider with both info and the actual provider object. */
interface EIP6963Provider {
  info: EIP6963ProviderInfo;
  provider: EIP1193Provider;
}

/** Minimal EIP-1193 provider interface. */
interface EIP1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
}

declare global {
  interface WindowEventMap {
    "eip6963:announceProvider": CustomEvent<EIP6963Provider>;
  }
  interface Window {
    ethereum?: EIP1193Provider & {
      isMetaMask?: boolean;
      providers?: EIP1193Provider[];
    };
  }
}

export interface WalletState {
  connected: boolean;
  address: string | null;       // lowercase for comparison
  addressRaw: string | null;    // original case from wallet (for RPC calls)
  chainId: number | null;
  providerName: string | null;
}

/** Discovered wallets via EIP-6963. */
const discovered: EIP6963Provider[] = [];

/** Start listening for EIP-6963 wallet announcements. */
export function startWalletDiscovery(): void {
  window.addEventListener("eip6963:announceProvider", ((event: CustomEvent<EIP6963Provider>) => {
    // Deduplicate by uuid
    if (!discovered.some((w) => w.info.uuid === event.detail.info.uuid)) {
      discovered.push(event.detail);
    }
  }) as EventListener);

  // Request announcements from all installed wallets
  window.dispatchEvent(new Event("eip6963:requestProvider"));
}

/** Get all discovered wallets. */
export function getDiscoveredWallets(): EIP6963Provider[] {
  return [...discovered];
}

/** The currently selected provider. */
let activeProvider: EIP1193Provider | null = null;

/** Connect to a specific EIP-6963 wallet by uuid. */
export async function connectWallet(uuid?: string): Promise<WalletState> {
  let provider: EIP1193Provider;
  let providerName: string;

  if (uuid) {
    // Use specific EIP-6963 provider
    const wallet = discovered.find((w) => w.info.uuid === uuid);
    if (!wallet) throw new Error("Wallet no longer available. Refresh and try again.");
    provider = wallet.provider;
    providerName = wallet.info.name;
  } else if (discovered.length === 1) {
    // Only one wallet — use it directly
    provider = discovered[0].provider;
    providerName = discovered[0].info.name;
  } else if (window.ethereum) {
    // Fallback to window.ethereum (legacy)
    provider = window.ethereum;
    providerName = window.ethereum.isMetaMask ? "MetaMask" : "Browser Wallet";
  } else {
    throw new Error("No wallet detected. Install MetaMask or another browser wallet.");
  }

  activeProvider = provider;

  const accounts = (await provider.request({
    method: "eth_requestAccounts",
  })) as string[];

  const chainIdHex = (await provider.request({
    method: "eth_chainId",
  })) as string;

  const raw = accounts[0] ?? null;

  return {
    connected: true,
    address: raw?.toLowerCase() ?? null,
    addressRaw: raw,
    chainId: parseInt(chainIdHex, 16),
    providerName,
  };
}

/** Switch to a specific chain if not already on it. */
async function ensureChain(provider: EIP1193Provider, requiredChainId: number): Promise<void> {
  const currentHex = (await provider.request({ method: "eth_chainId" })) as string;
  const current = parseInt(currentHex, 16);
  if (current !== requiredChainId) {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: "0x" + requiredChainId.toString(16) }],
    });
  }
}

/** Sign a personal message (EIP-191) via the active provider. */
export async function personalSign(
  address: string,
  message: string,
  requiredChainId?: number
): Promise<string> {
  if (!activeProvider) {
    throw new Error("No wallet connected.");
  }

  if (requiredChainId) {
    await ensureChain(activeProvider, requiredChainId);
  }

  // personal_sign expects hex-encoded message and address
  const hex = "0x" + Array.from(new TextEncoder().encode(message)).map((b) => b.toString(16).padStart(2, "0")).join("");
  const signature = (await activeProvider.request({
    method: "personal_sign",
    params: [hex, address],
  })) as string;

  return signature;
}

/** Sign EIP-712 typed data via the active provider, switching chain if needed. */
export async function signTypedData(
  address: string,
  typedData: object,
  requiredChainId?: number
): Promise<string> {
  if (!activeProvider) {
    throw new Error("No wallet connected.");
  }

  if (requiredChainId) {
    await ensureChain(activeProvider, requiredChainId);
  }

  const signature = (await activeProvider.request({
    method: "eth_signTypedData_v4",
    params: [address, JSON.stringify(typedData)],
  })) as string;

  return signature;
}

/** Send a transaction via the active provider (wallet signs + broadcasts). */
export async function sendTransaction(
  tx: { to: string; data?: string; value?: string; chainId: number },
  from?: string,
): Promise<string> {
  if (!activeProvider) {
    throw new Error("No wallet connected.");
  }

  await ensureChain(activeProvider, tx.chainId);

  // Resolve sender: explicit from > last connected account > fetch from wallet
  let sender = from;
  if (!sender) {
    const accounts = (await activeProvider.request({
      method: "eth_accounts",
    })) as string[];
    sender = accounts[0];
  }
  if (!sender) {
    throw new Error("No account available. Reconnect your wallet.");
  }

  const txHash = (await activeProvider.request({
    method: "eth_sendTransaction",
    params: [{
      from: sender,
      to: tx.to,
      data: tx.data,
      value: tx.value ?? "0x0",
    }],
  })) as string;

  return txHash;
}

/** Poll for a transaction receipt. Returns null on timeout. */
export async function waitForReceipt(
  txHash: string,
  timeoutMs = 60_000,
  pollMs = 3_000,
): Promise<{ status: boolean; blockNumber: number } | null> {
  if (!activeProvider) return null;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const receipt = (await activeProvider.request({
      method: "eth_getTransactionReceipt",
      params: [txHash],
    })) as Record<string, string> | null;
    if (receipt) {
      return {
        status: receipt.status === "0x1",
        blockNumber: parseInt(receipt.blockNumber, 16),
      };
    }
    await new Promise((res) => setTimeout(res, pollMs));
  }
  return null;
}
