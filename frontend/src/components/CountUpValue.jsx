import { useEffect, useMemo, useState } from "react";

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

export default function CountUpValue({ value, duration = 900, decimals = 0, suffix = "" }) {
  const numericTarget = useMemo(() => {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }, [value]);

  const [display, setDisplay] = useState(numericTarget ?? value);

  useEffect(() => {
    if (numericTarget === null) {
      setDisplay(value);
      return;
    }

    let raf = 0;
    const start = performance.now();

    function tick(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = easeOutCubic(t);
      const current = numericTarget * eased;
      setDisplay(current);
      if (t < 1) raf = requestAnimationFrame(tick);
    }

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [numericTarget, value, duration]);

  if (numericTarget === null) {
    return <>{value}</>;
  }

  return <>{Number(display).toFixed(decimals)}{suffix}</>;
}
