import React, { useEffect, useRef } from "react";
import gsap from "gsap";

export const MagneticCursor: React.FC = () => {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reduced) return;

    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;

    const xDot = gsap.quickTo(dot, "x", { duration: 0.12, ease: "power3.out" });
    const yDot = gsap.quickTo(dot, "y", { duration: 0.12, ease: "power3.out" });
    const xRing = gsap.quickTo(ring, "x", { duration: 0.32, ease: "power3.out" });
    const yRing = gsap.quickTo(ring, "y", { duration: 0.32, ease: "power3.out" });

    let visible = false;

    const onMove = (event: PointerEvent) => {
      if (!visible) {
        visible = true;
        gsap.to([dot, ring], { opacity: 1, duration: 0.25 });
      }
      xDot(event.clientX);
      yDot(event.clientY);
      xRing(event.clientX);
      yRing(event.clientY);
    };

    const onOver = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-magnetic], a, button")) {
        gsap.to(ring, { scale: 1.8, duration: 0.25, ease: "power3.out" });
        gsap.to(dot, { scale: 0.45, duration: 0.2 });
      }
    };

    const onOut = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-magnetic], a, button")) {
        gsap.to(ring, { scale: 1, duration: 0.28, ease: "power3.out" });
        gsap.to(dot, { scale: 1, duration: 0.2 });
      }
    };

    const onLeave = () => {
      visible = false;
      gsap.to([dot, ring], { opacity: 0, duration: 0.2 });
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerover", onOver, { passive: true });
    document.addEventListener("pointerout", onOut, { passive: true });
    document.documentElement.addEventListener("mouseleave", onLeave);

    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerout", onOut);
      document.documentElement.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  return (
    <>
      <div ref={dotRef} className="lq-cursor-dot" aria-hidden="true" />
      <div ref={ringRef} className="lq-cursor-ring" aria-hidden="true" />
    </>
  );
};
