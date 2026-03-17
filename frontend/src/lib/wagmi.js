import { http, createConfig } from "wagmi";
import { injected, metaMask, walletConnect } from "wagmi/connectors";

// WireFluid network definition
const wirefluid = {
  id: parseInt(process.env.NEXT_PUBLIC_CHAIN_ID || "7777"),
  name: "WireFluid",
  nativeCurrency: { name: "WireFluid ETH", symbol: "ETH", decimals: 18 },
  rpcUrls: {
    default: { http: [process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545"] },
  },
  blockExplorers: {
    default: { name: "WireFluid Explorer", url: process.env.NEXT_PUBLIC_EXPLORER_URL || "" },
  },
};

export const config = createConfig({
  chains: [wirefluid],
  connectors: [
    metaMask(),
    injected(),
    ...(process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
      ? [walletConnect({ projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID })]
      : []),
  ],
  transports: {
    [wirefluid.id]: http(),
  },
});
