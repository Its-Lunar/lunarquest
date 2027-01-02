import { useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

const SESSION_KEY = "mc_preloader_seen_v1";

export function AdminPreloader() {
  const ref = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const [done, setDone] = useState(() => {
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
      if (done || !ref.current) return;
      const obj = { value: 0 };
      const tl = gsap.timeline({
        onComplete: () => {
          try {
            sessionStorage.setItem(SESSION_KEY, "1");
          } catch {}
          setDone(true);
        },
      });
      tl.to(obj, {
        value: 100,
        duration: 0.85,
        ease: "power2.inOut",
        onUpdate: () => {
          if (countRef.current) countRef.current.textContent = String(Math.round(obj.value)).padStart(3, "0");
        },
      }).to(ref.current, {
        clipPath: "polygon(0% 0%, 100% 0%, 100% 0%, 0% 0%)",
        duration: 0.6,
        ease: "expo.inOut",
      });
    },
    { scope: ref, dependencies: [done] }
  );

  if (done) return null;

  return (
    <div
      ref={ref}
      className="fixed inset-0 z-[120] grid place-items-center bg-[#070709]"
      style={{ clipPath: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)" }}
      aria-hidden="true"
    >
      <div className="flex flex-col items-center gap-3 font-mono">
        <span className="text-[10px] uppercase tracking-[0.26em] text-mute">
          00 // Mission Control Spatial Engine
        </span>
        <div className="flex items-baseline gap-1">
          <span
            ref={countRef}
            className="bg-gradient-to-r from-[#f4f4f6] via-[#7c5cff] to-[#00f0ff] bg-clip-text text-[clamp(3.2rem,10vw,6.8rem)] font-medium leading-none tracking-[-0.04em] text-transparent tabular-nums"
          >
            000
          </span>
          <span className="text-lg text-mute">%</span>
        </div>
        <span className="text-[10px] uppercase tracking-[0.24em] text-faint">
          Syncing Cloudflare D1 &amp; WebGL Core
        </span>
      </div>
    </div>
  );
}
