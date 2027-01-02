import React, { createContext, useContext, useEffect, useRef } from "react";
import { MotionConfig } from "framer-motion";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ReactLenis, useLenis, type LenisRef } from "lenis/react";

gsap.registerPlugin(ScrollTrigger);

export interface SpatialTelemetryRef {
  scrollProgress: number;
  scrollVelocity: number;
  pointerX: number;
  pointerY: number;
  fps: number;
}

const DEFAULT_SPATIAL_STATE: SpatialTelemetryRef = {
  scrollProgress: 0,
  scrollVelocity: 0,
  pointerX: 0,
  pointerY: 0,
  fps: 60,
};

const SpatialContext = createContext<React.MutableRefObject<SpatialTelemetryRef>>({
  current: DEFAULT_SPATIAL_STATE,
});

export function useSpatialState() {
  return useContext(SpatialContext);
}

/** Smooth Lenis scroll-to helper usable from footer CTAs and header anchors. */
export function useSpatialScrollTo() {
  const lenis = useLenis();
  return (target: number | string | HTMLElement) => {
    if (lenis) {
      lenis.scrollTo(target, { duration: 1.1 });
    } else if (typeof target === "number") {
      window.scrollTo({ top: target, behavior: "smooth" });
    } else if (typeof target === "string") {
      document.querySelector(target)?.scrollIntoView({ behavior: "smooth" });
    } else {
      target.scrollIntoView({ behavior: "smooth" });
    }
  };
}

export const MotionProviders: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const lenisRef = useRef<LenisRef | null>(null);
  const spatialRef = useRef<SpatialTelemetryRef>({ ...DEFAULT_SPATIAL_STATE });

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const update = (time: number) => {
      lenisRef.current?.lenis?.raf(time * 1000);
    };

    gsap.ticker.add(update);
    gsap.ticker.lagSmoothing(0);

    const onScroll = () => {
      const lenis = lenisRef.current?.lenis;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      spatialRef.current.scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      spatialRef.current.scrollVelocity = lenis ? lenis.velocity : 0;
      ScrollTrigger.update();
    };

    const onPointerMove = (event: PointerEvent) => {
      spatialRef.current.pointerX = (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      spatialRef.current.pointerY = -((event.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    onScroll();

    return () => {
      gsap.ticker.remove(update);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <SpatialContext.Provider value={spatialRef}>
        <ReactLenis
          ref={lenisRef}
          root
          options={{
            autoRaf: false,
            lerp: 0.085,
            smoothWheel: true,
            syncTouch: false,
          }}
        >
          {children}
        </ReactLenis>
      </SpatialContext.Provider>
    </MotionConfig>
  );
};
