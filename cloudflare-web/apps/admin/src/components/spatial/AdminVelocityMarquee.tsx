import { useEffect, useRef } from "react";
import gsap from "gsap";
import { useAdminSpatial } from "./AdminSpatialProvider";

export function AdminVelocityMarquee({ items }: { items: string[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const spatial = useAdminSpatial();

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !trackRef.current || items.length === 0) return;

    const track = trackRef.current;
    let x = 0;
    let dir = -1;

    const tick = (_t: number, deltaMs: number) => {
      const vel = spatial.current.scrollVelocity;
      if (Math.abs(vel) > 0.25) dir = vel > 0 ? -1 : 1;
      const speed = 30 + Math.min(200, Math.abs(vel) * 14);
      x += dir * speed * (deltaMs / 1000);
      const half = track.scrollWidth / 2;
      if (half > 0) {
        if (x <= -half) x += half;
        if (x >= 0) x -= half;
      }
      gsap.set(track, { x });
    };

    gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
    };
  }, [spatial, items]);

  return (
    <div className="mb-4 overflow-hidden rounded-lg border border-line bg-base/55 py-2 backdrop-blur-md">
      <div ref={trackRef} className="flex w-max will-change-transform">
        {[...items, ...items, ...items, ...items].map((label, i) => (
          <span
            key={`${label}-${i}`}
            className="inline-flex items-center gap-5 whitespace-nowrap pr-5 font-mono text-[10px] uppercase tracking-[0.18em] text-mute"
          >
            <span>{label}</span>
            <i className="inline-block size-[4px] rounded-full bg-gradient-to-br from-[#7c5cff] to-[#00f0ff] shadow-[0_0_8px_rgba(0,240,255,0.6)]" />
          </span>
        ))}
      </div>
    </div>
  );
}
