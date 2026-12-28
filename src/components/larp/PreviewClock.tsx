import { memo, useEffect, useRef, useState } from "react";

function pad2(value: number): string {
  return value.toString().padStart(2, "0");
}

function formatClock(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
}

function formatCompactClock(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return hours > 0
    ? `${hours}:${pad2(minutes)}:${pad2(seconds)}`
    : `${pad2(minutes)}:${pad2(seconds)}`;
}

/** Leaf clock so the one-second tick never re-renders the entire LARP Studio. */
export const PreviewClock = memo(
  ({
    timeMode,
    backdateHours,
    backdateMinutes,
    countdownMinutes,
    fallback,
    compact = false,
  }: {
    timeMode: "elapsed" | "backdated" | "countdown" | "off";
    backdateHours: number;
    backdateMinutes: number;
    countdownMinutes: number;
    fallback: string;
    compact?: boolean;
  }) => {
    const [now, setNow] = useState(() => Date.now());
    const anchorRef = useRef(Date.now());

    useEffect(() => {
      anchorRef.current = Date.now();
      setNow(Date.now());
    }, [timeMode, backdateHours, backdateMinutes, countdownMinutes]);

    useEffect(() => {
      const timer = window.setInterval(() => {
        if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
        setNow(Date.now());
      }, 1000);
      return () => window.clearInterval(timer);
    }, []);

    if (timeMode === "off") return <>{fallback}</>;

    const drifted = Math.max(0, Math.floor((now - anchorRef.current) / 1000));
    if (timeMode === "countdown") {
      const remaining = Math.max(0, (countdownMinutes || 30) * 60 - drifted);
      if (compact) return <>{formatCompactClock(remaining)} left</>;
      return <>{formatClock(remaining)} remaining</>;
    }

    const offsetSeconds =
      timeMode === "backdated" ? (backdateHours || 0) * 3600 + (backdateMinutes || 0) * 60 : 0;
    const elapsed = offsetSeconds + drifted;
    if (compact) return <>{formatCompactClock(elapsed)}</>;
    return <>{formatClock(elapsed)} elapsed</>;
  }
);
PreviewClock.displayName = "PreviewClock";
