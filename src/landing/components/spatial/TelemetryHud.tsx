import React, { useEffect, useState } from "react";
import { RELEASE } from "../../content";
import { useSpatialState } from "./MotionProviders";

export const TelemetryHud: React.FC = () => {
  const spatial = useSpatialState();
  const [snap, setSnap] = useState({ pct: 0, fps: 60 });

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setSnap({
        pct: Math.round(spatial.current.scrollProgress * 100),
        fps: spatial.current.fps || 60,
      });
    }, 250);
    return () => window.clearInterval(timer);
  }, [spatial]);

  return (
    <div className="lq-telemetry-hud" aria-hidden="true">
      <span>LQ // V{RELEASE.appVersion}</span>
      <span>SCR {String(snap.pct).padStart(3, "0")}%</span>
      <span>{snap.fps} FPS</span>
    </div>
  );
};
