import { useEffect, useMemo, useState } from "react";
import { useAccount, useConnect, useDisconnect } from "wagmi";

export default function ConnectWallet() {
  const [mounted, setMounted] = useState(false);
  const { address, isConnected } = useAccount();
  const { connectAsync, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const [errorMessage, setErrorMessage] = useState("");
  const [showInstallPrompt, setShowInstallPrompt] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const preferredConnector = useMemo(() => {
    return connectors.find((connector) => connector.id === "metaMask")
      || connectors.find((connector) => connector.id === "injected")
      || connectors[0]
      || null;
  }, [connectors]);

  function hasMetaMaskInstalled() {
    if (typeof window === "undefined") return false;

    const provider = window.ethereum;
    if (!provider) return false;
    if (provider.isMetaMask) return true;
    if (Array.isArray(provider.providers)) {
      return provider.providers.some((entry) => entry?.isMetaMask);
    }
    return false;
  }

  function openInstallPage() {
    window.open("https://metamask.io/download/", "_blank", "noopener,noreferrer");
  }

  async function handleConnect() {
    setErrorMessage("");
    setShowInstallPrompt(false);

    if (!hasMetaMaskInstalled()) {
      setShowInstallPrompt(true);
      return;
    }

    if (!preferredConnector) {
      setErrorMessage("No wallet connector is available in this browser.");
      return;
    }

    try {
      await connectAsync({ connector: preferredConnector });
    } catch (error) {
      const message = String(error?.shortMessage || error?.message || "MetaMask connection failed.");
      if (message.toLowerCase().includes("rejected")) {
        setErrorMessage("MetaMask request was rejected.");
        return;
      }
      if (message.toLowerCase().includes("not found") || message.toLowerCase().includes("provider")) {
        setShowInstallPrompt(true);
        return;
      }
      setErrorMessage(message);
    }
  }

  if (!mounted) {
    return (
      <div className="flex flex-col items-end gap-2">
        <button
          disabled
          className="inline-flex items-center gap-2 rounded-full border border-[#FF5F1F]/60 bg-[#FF5F1F]/85 px-4 py-2 text-sm font-semibold text-white opacity-90"
        >
          <span className="h-2 w-2 rounded-full bg-white/80" />
          Connect MetaMask
        </button>
      </div>
    );
  }

  if (isConnected) {
    return (
      <div className="flex items-center gap-2">
        <span className="hidden sm:inline text-xs text-mauve-400 bg-mauve-900/50 border border-mauve-700/40 rounded-full px-3 py-1">
          {address.slice(0, 6)}\u2026{address.slice(-4)}
        </span>
        <button
          onClick={() => disconnect()}
          className="btn-ghost text-xs px-3 py-1.5"
        >
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        onClick={handleConnect}
        disabled={isPending}
        className="inline-flex items-center gap-2 rounded-full border border-[#FF5F1F] bg-[#FF5F1F] px-4 py-2 text-sm font-semibold text-white shadow-[0_0_30px_rgba(255,95,31,0.38),0_0_60px_rgba(255,95,31,0.16)] transition-all hover:-translate-y-0.5 hover:scale-[1.02] hover:bg-[#ff722f] disabled:cursor-not-allowed disabled:opacity-70"
      >
        <svg width="16" height="16" viewBox="0 0 35 33" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M32.9582 1L19.8241 10.7183L22.2665 4.99099L32.9582 1Z" fill="#E17726" stroke="#E17726" strokeWidth="0.25"/>
          <path d="M2.04858 1L15.0707 10.809L12.7423 4.99098L2.04858 1Z" fill="#E27625" stroke="#E27625" strokeWidth="0.25"/>
          <path d="M28.2292 23.5334L24.7346 28.872L32.2336 30.9323L34.3917 23.6501L28.2292 23.5334Z" fill="#E27625" stroke="#E27625" strokeWidth="0.25"/>
          <path d="M0.620117 23.6501L2.76636 30.9323L10.2535 28.872L6.77065 23.5334L0.620117 23.6501Z" fill="#E27625" stroke="#E27625" strokeWidth="0.25"/>
        </svg>
        {isPending ? "Connecting..." : "Connect MetaMask"}
      </button>
      {errorMessage && (
        <p className="max-w-60 text-right text-xs text-[#FFB39A]">{errorMessage}</p>
      )}
      {showInstallPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[28px] border border-[#FF5F1F]/40 bg-[#111315] p-6 text-left shadow-[0_24px_80px_rgba(0,0,0,0.45),0_0_24px_rgba(255,95,31,0.18)]">
            <p className="text-[11px] uppercase tracking-[0.28em] text-[#39FF14]">Wallet Required</p>
            <h3 className="mt-3 font-display text-2xl font-bold text-white">Install MetaMask to continue</h3>
            <p className="mt-3 text-sm leading-6 text-mauve-300">
              This platform uses MetaMask for verified ticketing, funding transactions, and WireFluid proof actions. Install the extension, then reload the page and connect your wallet.
            </p>
            <div className="mt-5 rounded-2xl border border-white/10 bg-black/25 p-4 text-sm text-mauve-300">
              <p className="font-semibold text-white">What you need:</p>
              <p className="mt-2">1. Install the MetaMask browser extension.</p>
              <p>2. Create or import a wallet.</p>
              <p>3. Return here and click Connect MetaMask again.</p>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                onClick={openInstallPage}
                className="inline-flex items-center justify-center rounded-full border border-[#FF5F1F] bg-[#FF5F1F] px-4 py-2 text-sm font-semibold text-white transition-all hover:-translate-y-0.5 hover:bg-[#ff722f]"
              >
                Download MetaMask
              </button>
              <button
                onClick={() => setShowInstallPrompt(false)}
                className="inline-flex items-center justify-center rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-mauve-200 transition-all hover:bg-white/10"
              >
                Not now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

