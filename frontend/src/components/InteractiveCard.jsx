import { useEffect, useRef } from "react";

export default function InteractiveCard({ children, className = "", as: Tag = "div", style, ...props }) {
  const ref = useRef(null);
  const frameRef = useRef(0);
  const pointerRef = useRef({ x: 0, y: 0 });
  const interactiveRef = useRef(true);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointerQuery = window.matchMedia("(hover: hover) and (pointer: fine)");

    function syncInteractionMode() {
      interactiveRef.current = !motionQuery.matches && pointerQuery.matches;
    }

    syncInteractionMode();
    motionQuery.addEventListener("change", syncInteractionMode);
    pointerQuery.addEventListener("change", syncInteractionMode);

    return () => {
      motionQuery.removeEventListener("change", syncInteractionMode);
      pointerQuery.removeEventListener("change", syncInteractionMode);
      if (frameRef.current) window.cancelAnimationFrame(frameRef.current);
    };
  }, []);

  function applyPointerStyles() {
    frameRef.current = 0;
    const el = ref.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const x = pointerRef.current.x - rect.left;
    const y = pointerRef.current.y - rect.top;
    const mx = (x / rect.width) * 100;
    const my = (y / rect.height) * 100;
    const rx = ((y / rect.height) - 0.5) * -5;
    const ry = ((x / rect.width) - 0.5) * 5;

    el.style.setProperty("--mx", `${mx}%`);
    el.style.setProperty("--my", `${my}%`);
    el.style.setProperty("--rx", `${rx}deg`);
    el.style.setProperty("--ry", `${ry}deg`);
  }

  function handleMove(e) {
    if (!interactiveRef.current) return;
    pointerRef.current = { x: e.clientX, y: e.clientY };
    if (!frameRef.current) {
      frameRef.current = window.requestAnimationFrame(applyPointerStyles);
    }
  }

  function reset() {
    const el = ref.current;
    if (!el) return;
    if (frameRef.current) {
      window.cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    }
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  }

  return (
    <Tag
      ref={ref}
      className={`interactive-card ${className}`.trim()}
      style={style}
      onMouseMove={handleMove}
      onMouseLeave={reset}
      {...props}
    >
      {children}
    </Tag>
  );
}
