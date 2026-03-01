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
  address: string | null;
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

  return {
    connected: true,
    address: accounts[0]?.toLowerCase() ?? null,
    chainId: parseInt(chainIdHex, 16),
    providerName,
  };
}

/** Sign EIP-712 typed data via the active provider. */
export async function signTypedData(
  address: string,
  typedData: object
): Promise<string> {
  if (!activeProvider) {
    throw new Error("No wallet connected.");
  }

  const signature = (await activeProvider.request({
    method: "eth_signTypedData_v4",
    params: [address, JSON.stringify(typedData)],
  })) as string;

  return signature;
}
