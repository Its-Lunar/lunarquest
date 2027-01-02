import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import { RELEASE } from "../../content";
import { useSpatialState } from "./MotionProviders";

const MARQUEE_ITEMS = [
  "01 // LOCAL IPC ONLY",
  "ZERO DISCORD TOKENS",
  "25,894+ DETECTABLE GAMES",
  "MACOS · WINDOWS · LINUX",
  "ED25519 SIGNED UPDATES",
  `RELEASE V${RELEASE.appVersion}`,
];

export const VelocityMarquee: React.FC = () => {
  const trackRef = useRef<HTMLDivElement>(null);
  const spatial = useSpatialState();

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !trackRef.current) return;

    const track = trackRef.current;
    let x = 0;
    let direction = -1;

    const tick = (_time: number, deltaMs: number) => {
      const vel = spatial.current.scrollVelocity;
      if (Math.abs(vel) > 0.25) {
        direction = vel > 0 ? -1 : 1;
      }
      const speed = 38 + Math.min(260, Math.abs(vel) * 18);
      x += direction * speed * (deltaMs / 1000);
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
  }, [spatial]);

  return (
    <div className="lq-velocity-marquee" aria-label="LunarQuest capabilities marquee">
      <div ref={trackRef} className="lq-velocity-track">
        {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS, ...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
          <span key={`${item}-${idx}`} className="lq-velocity-item">
            <span>{item}</span>
            <span className="lq-velocity-dot" aria-hidden="true" />
          </span>
        ))}
      </div>
    </div>
  );
};
