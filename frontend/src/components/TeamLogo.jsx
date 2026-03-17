import { useState } from "react";

export default function TeamLogo({
  url,
  mark,
  accent,
  alt,
  size = 42,
  className = "",
  glowColor,
  priority = false,
  rounded = "full",
  padding = 6,
}) {
  const [failed, setFailed] = useState(false);
  const resolvedGlow = glowColor || accent || "rgba(255,255,255,0.28)";
  const borderRadius = rounded === "xl" ? 18 : 999;

  const shellStyle = {
    width: size,
    height: size,
    borderRadius,
    filter: `drop-shadow(0 0 14px ${resolvedGlow})`,
    animation: "smoothEnter 620ms cubic-bezier(0.22, 1, 0.36, 1) forwards",
    boxShadow: `0 0 18px ${resolvedGlow}, inset 0 0 0 1px rgba(255,255,255,0.08)`,
  };

  if (failed || !url) {
    return (
      <div
        className={`flex items-center justify-center border border-white/10 bg-[linear-gradient(160deg,rgba(255,255,255,0.08),rgba(10,10,10,0.32))] text-sm font-bold text-white ${className}`.trim()}
        style={shellStyle}
        aria-label={alt}
        title={alt}
      >
        {mark}
      </div>
    );
  }

  return (
    <div
      className={`flex items-center justify-center overflow-hidden border border-white/10 bg-[linear-gradient(160deg,rgba(255,255,255,0.08),rgba(10,10,10,0.32))] ${className}`.trim()}
      style={shellStyle}
    >
      <img
        src={url}
        alt={alt}
        width={size}
        height={size}
        loading={priority ? "eager" : "lazy"}
        onError={() => setFailed(true)}
        style={{ width: "100%", height: "100%", objectFit: "contain", padding }}
      />
    </div>
  );
}