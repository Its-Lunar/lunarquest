import React, { useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

const SESSION_KEY = "lq_preloader_seen_v1";

interface CinematicPreloaderProps {
  onComplete?: () => void;
}

export const CinematicPreloader: React.FC<CinematicPreloaderProps> = ({ onComplete }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);
  const [hidden, setHidden] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
    try {
      return sessionStorage.getItem(SESSION_KEY) === "1";
    } catch {
      return false;
    }
  });

  useGSAP(
    () => {
      if (hidden || !containerRef.current) {
        onComplete?.();
        return;
      }

      const state = { progress: 0 };
      const tl = gsap.timeline({
        onComplete: () => {
          try {
            sessionStorage.setItem(SESSION_KEY, "1");
          } catch {
            // Ignore privacy-mode storage errors.
          }
          setHidden(true);
          onComplete?.();
        },
      });

      tl.to(state, {
        progress: 100,
        duration: 0.95,
        ease: "power2.inOut",
        onUpdate: () => {
          if (counterRef.current) {
            counterRef.current.textContent = String(Math.round(state.progress)).padStart(3, "0");
          }
        },
      })
        .to(containerRef.current, {
          clipPath: "polygon(0% 0%, 100% 0%, 100% 0%, 0% 0%)",
          duration: 0.65,
          ease: "expo.inOut",
        });
    },
    { scope: containerRef, dependencies: [hidden] }
  );

  if (hidden) return null;

  return (
    <div
      ref={containerRef}
      className="lq-preloader"
      style={{ clipPath: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)" }}
      aria-hidden="true"
    >
      <div className="lq-preloader-inner">
        <span className="lq-preloader-meta">00 // LUNARQUEST SPATIAL ENGINE</span>
        <div className="lq-preloader-count-wrap">
          <span ref={counterRef} className="lq-preloader-count">000</span>
          <span className="lq-preloader-pct">%</span>
        </div>
        <span className="lq-preloader-sub">INITIALIZING LOCAL IPC &amp; WEBGL</span>
      </div>
    </div>
  );
};
