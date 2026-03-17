import Link from "next/link";
import Head from "next/head";
import { useEffect } from "react";
import ConnectWallet from "./ConnectWallet";
import { PSL_MAIN_LOGO } from "../lib/teamBranding";
import TeamLogo from "./TeamLogo";

export default function Layout({ children, title = "PSL Impact Platform" }) {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll(".reveal"));
    if (!els.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in-view");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -8% 0px" }
    );

    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [children]);

  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content="Verified PSL tickets plus transparent, on-chain funding for grassroots cricket programs." />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
      </Head>

      <div className="min-h-screen">
        {/* Ambient background layers */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden">
          <div className="constellation-field" />
          <div className="absolute -top-32 -left-20 w-[36rem] h-[36rem] rounded-full bg-mauve-900/30 blur-3xl animate-float-slow" />
          <div className="absolute top-1/2 -right-24 w-[30rem] h-[30rem] rounded-full bg-rose-mid/25 blur-3xl animate-float-mid" />
          <div className="absolute bottom-[-10rem] left-1/2 -translate-x-1/2 w-[48rem] h-[24rem] rounded-full bg-mauve-700/10 blur-3xl animate-aurora" />
          <div className="mesh-overlay" />
          <div className="absolute inset-0 opacity-[0.07]"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)",
              backgroundSize: "38px 38px",
            }}
          />
        </div>

        {/* Navbar */}
        <nav className="relative z-10 pt-3 px-3 sm:px-4">
          <div className="broadcast-accent max-w-6xl mx-auto px-4 h-16 flex items-center justify-between surface cinematic-panel border-mauve-700/40">
            <Link href="/" className="flex items-center gap-2.5 group">
              <span className="brand-logo-shell h-11 w-11 rounded-2xl hero-glow">
                <TeamLogo
                  url={PSL_MAIN_LOGO}
                  mark="PSL"
                  accent="rgba(57, 255, 20, 0.4)"
                  glowColor="rgba(57, 255, 20, 0.4)"
                  alt="PSL Impact"
                  size={44}
                  rounded="xl"
                  padding={4}
                  priority
                />
              </span>
              <span className="font-display font-bold text-lg text-white">
                PSL<span className="text-mauve-400"> Impact</span>
              </span>
            </Link>

            <div className="hidden md:flex items-center gap-6 text-sm text-mauve-300">
              <Link href="/" className="nav-link">Matches</Link>
              <Link href="/leaderboard" className="nav-link">Leaderboard</Link>
            </div>

            <ConnectWallet />
          </div>
        </nav>

        {/* Page content */}
        <main className="relative z-10 max-w-7xl mx-auto px-3 sm:px-4 py-5 sm:py-6">
          {children}
        </main>

        <footer className="relative z-10 mt-8 border-t border-mauve-900/40 py-5 text-center text-xs text-mauve-500 backdrop-blur-sm bg-mauve-950/20">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-2 px-4 sm:flex-row sm:gap-4">
            <span>PSL Impact Platform · Verified ticketing + transparent grassroots funding on WireFluid</span>
            <Link href="/admin" className="text-mauve-600 transition-colors hover:text-[#FF5F1F]">
              Control Room
            </Link>
          </div>
        </footer>
      </div>
    </>
  );
}
