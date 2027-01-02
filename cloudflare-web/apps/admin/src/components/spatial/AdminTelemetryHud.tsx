import { useEffect, useState } from "react";
import { useAdminSpatial } from "./AdminSpatialProvider";

export function AdminTelemetryHud() {
  const spatial = useAdminSpatial();
  const [snap, setSnap] = useState({ pct: 0, fps: 60 });

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setSnap({
        pct: Math.round(spatial.current.scrollProgress * 100),
        fps: spatial.current.fps || 60,
      });
    }, 300);
    return () => window.clearInterval(id);
  }, [spatial]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed bottom-3 right-3 z-50 hidden items-center gap-3 rounded-full border border-line-2 bg-base/75 px-3 py-1 font-mono text-[9.5px] tracking-[0.14em] text-mute tabular-nums backdrop-blur-md md:inline-flex"
    >
      <span className="text-ion">MC // SPATIAL</span>
      <span>SCR {String(snap.pct).padStart(3, "0")}%</span>
      <span>{snap.fps} FPS</span>
    </div>
  );
}
