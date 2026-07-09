// Runtime config, sourced from Vite env (.env written by scripts/deploy.sh).
export interface AppConfig {
  network: string;
  networkPassphrase: string;
  rpcUrl: string;
  contractId: string;
  tokenId: string;
  tokenSymbol: string;
  tokenDecimals: number;
  demoVndPerToken: number;
}

const env = import.meta.env as Record<string, string | undefined>;

export const CONFIG: AppConfig = {
  network: env.VITE_NETWORK ?? "testnet",
  networkPassphrase: env.VITE_NETWORK_PASSPHRASE ?? "Test SDF Network ; September 2015",
  rpcUrl: env.VITE_RPC_URL ?? "https://soroban-testnet.stellar.org",
  contractId: env.VITE_CONTRACT_ID ?? "",
  tokenId: env.VITE_TOKEN_ID ?? "",
  tokenSymbol: env.VITE_TOKEN_SYMBOL ?? "USDC",
  tokenDecimals: Number(env.VITE_TOKEN_DECIMALS ?? 7),
  demoVndPerToken: Number(env.VITE_DEMO_VND_PER_TOKEN ?? 24324),
};

/** True once a real deployed contract + token are configured. */
export const isConfigured = (): boolean =>
  CONFIG.contractId.startsWith("C") && CONFIG.tokenId.startsWith("C");

export const explorerTx = (hash: string): string =>
  `https://stellar.expert/explorer/${CONFIG.network}/tx/${hash}`;
export const explorerContract = (id: string): string =>
  `https://stellar.expert/explorer/${CONFIG.network}/contract/${id}`;
export const friendbotUrl = (addr: string): string =>
  `https://friendbot.stellar.org/?addr=${addr}`;
