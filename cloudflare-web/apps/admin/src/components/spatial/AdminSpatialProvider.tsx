import { createContext, useContext, useEffect, useRef, type MutableRefObject, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ReactLenis, type LenisRef } from "lenis/react";

gsap.registerPlugin(ScrollTrigger);

export interface AdminSpatialState {
  scrollProgress: number;
  scrollVelocity: number;
  pointerX: number;
  pointerY: number;
  fps: number;
}

const DEFAULT_STATE: AdminSpatialState = {
  scrollProgress: 0,
  scrollVelocity: 0,
  pointerX: 0,
  pointerY: 0,
  fps: 60,
};

const SpatialContext = createContext<MutableRefObject<AdminSpatialState>>({ current: DEFAULT_STATE });

export function useAdminSpatial() {
  return useContext(SpatialContext);
}

export function AdminSpatialProvider({ children }: { children: ReactNode }) {
  const lenisRef = useRef<LenisRef | null>(null);
  const stateRef = useRef<AdminSpatialState>({ ...DEFAULT_STATE });

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const tick = (time: number) => {
      lenisRef.current?.lenis?.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const onScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      stateRef.current.scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      stateRef.current.scrollVelocity = lenisRef.current?.lenis?.velocity ?? 0;
      ScrollTrigger.update();
    };

    const onPointer = (event: PointerEvent) => {
      stateRef.current.pointerX = (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      stateRef.current.pointerY = -((event.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });
    onScroll();

    return () => {
      gsap.ticker.remove(tick);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
    };
  }, []);

  return (
    <SpatialContext.Provider value={stateRef}>
      <ReactLenis
        ref={lenisRef}
        root
        options={{ autoRaf: false, lerp: 0.09, smoothWheel: true, syncTouch: false }}
      >
        {children}
      </ReactLenis>
    </SpatialContext.Provider>
  );
}
