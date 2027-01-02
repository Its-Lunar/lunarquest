import { useEffect, useRef } from "react";
import gsap from "gsap";

export function AdminMagneticCursor() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduced || !dotRef.current || !ringRef.current) return;

    const dot = dotRef.current;
    const ring = ringRef.current;
    const xd = gsap.quickTo(dot, "x", { duration: 0.1, ease: "power3.out" });
    const yd = gsap.quickTo(dot, "y", { duration: 0.1, ease: "power3.out" });
    const xr = gsap.quickTo(ring, "x", { duration: 0.28, ease: "power3.out" });
    const yr = gsap.quickTo(ring, "y", { duration: 0.28, ease: "power3.out" });

    let shown = false;
    const onMove = (e: PointerEvent) => {
      if (!shown) {
        shown = true;
        gsap.to([dot, ring], { opacity: 1, duration: 0.2 });
      }
      xd(e.clientX);
      yd(e.clientY);
      xr(e.clientX);
      yr(e.clientY);
    };
    const onOver = (e: Event) => {
      if ((e.target as HTMLElement | null)?.closest("[data-magnetic], button, a")) {
        gsap.to(ring, { scale: 1.75, duration: 0.22, ease: "power3.out" });
        gsap.to(dot, { scale: 0.45, duration: 0.18 });
      }
    };
    const onOut = (e: Event) => {
      if ((e.target as HTMLElement | null)?.closest("[data-magnetic], button, a")) {
        gsap.to(ring, { scale: 1, duration: 0.25, ease: "power3.out" });
        gsap.to(dot, { scale: 1, duration: 0.18 });
      }
    };
    const onLeave = () => {
      shown = false;
      gsap.to([dot, ring], { opacity: 0, duration: 0.18 });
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
      <div
        ref={dotRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-[115] size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f4f4f6] opacity-0 mix-blend-difference max-md:hidden"
      />
      <div
        ref={ringRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-[115] size-[32px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#f4f4f6]/70 opacity-0 mix-blend-difference max-md:hidden"
      />
    </>
  );
}
