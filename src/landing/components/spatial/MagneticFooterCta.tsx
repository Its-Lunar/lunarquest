import React, { useRef } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";
import { ArrowUp, Download } from "lucide-react";
import { PLATFORMS, RELEASE, type PlatformKey } from "../../content";
import { requestDownload } from "../../lib/download";
import { useDetectedPlatform } from "../../lib/platform";
import { formatBytes, useReleaseMeta } from "../../lib/useReleaseMeta";
import { useSpatialScrollTo } from "./MotionProviders";

export const MagneticFooterCta: React.FC = () => {
  const detected = useDetectedPlatform();
  const platformKey: PlatformKey = detected === "unknown" ? "macos" : (detected as PlatformKey);
  const platform = PLATFORMS[platformKey];
  const releaseMeta = useReleaseMeta();
  const sizeLabel = formatBytes(releaseMeta?.assets?.[platform.fileName]);
  const scrollTo = useSpatialScrollTo();

  const btnRef = useRef<HTMLAnchorElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 180, damping: 18 });
  const sy = useSpring(y, { stiffness: 180, damping: 18 });

  const handleMove = (event: React.PointerEvent<HTMLAnchorElement>) => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) return;
    x.set((event.clientX - (rect.left + rect.width / 2)) * 0.28);
    y.set((event.clientY - (rect.top + rect.height / 2)) * 0.28);
  };

  const handleLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <section className="lq-magnetic-cta" aria-label="Final download call to action">
      <div className="lq-container lq-magnetic-cta-inner">
        <span className="lq-magnetic-eyebrow">04 // READY TO LAUNCH</span>
        <h2 className="lq-magnetic-title">Skip the 80 GB install.</h2>
        <div className="lq-magnetic-actions">
          <motion.a
            ref={btnRef}
            href={platform.href}
            download={platform.fileName}
            data-magnetic=""
            style={{ x: sx, y: sy }}
            onPointerMove={handleMove}
            onPointerLeave={handleLeave}
            onClick={(event) => {
              event.preventDefault();
              void requestDownload(platform.href, platform.fileName);
            }}
            className="lq-magnetic-btn"
          >
            <Download className="h-5 w-5" aria-hidden="true" />
            <span>Download for {platform.label}</span>
            <span className="lq-magnetic-meta">
              v{RELEASE.appVersion}
              {sizeLabel ? ` · ${sizeLabel}` : ""}
            </span>
          </motion.a>
          <button
            type="button"
            data-magnetic=""
            onClick={() => scrollTo(0)}
            className="lq-scroll-top-btn"
            aria-label="Scroll back to top"
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
            <span>Top</span>
          </button>
        </div>
      </div>
    </section>
  );
};
