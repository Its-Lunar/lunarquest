import React, { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger);

const WAYPOINT_CARDS = [
  {
    index: "01 // ARCHITECTURE",
    title: "Local IPC. Zero Credentials.",
    body: "Reads standard OS process tables and connects directly to discord-ipc-0. Never touches tokens, cookies, passwords, or Discord memory.",
    metrics: ["LOCAL SOCKET", "0 TOKENS", "READ-ONLY PROC"],
  },
  {
    index: "02 // NATIVE RUNNERS",
    title: "Tiny Rust Binaries Across 3 OSes.",
    body: "Spawns lightweight native stubs with exact executable matching, HUD overlays, completion chimes, and clean PID termination on macOS, Windows, and Linux.",
    metrics: ["MACOS ARM64", "WIN X64", "LINUX X64"],
  },
  {
    index: "03 // ZERO-TRUST EDGE",
    title: "Ed25519 Signed. Privacy-First.",
    body: "Updates ship with Minisign verification, SHA-256 checksums, canonical machine-id deduplication, and live read-only support ticket tracking.",
    metrics: ["ED25519", "SHA-256", "TICKET TRACKER"],
  },
];

export const PinnedSpatialScrub: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!sectionRef.current) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const cards = gsap.utils.toArray<HTMLElement>("[data-scrub-card]", sectionRef.current);
      if (cards.length === 0) return;

      gsap.set(cards, { autoAlpha: 0, y: 42, scale: 0.97 });
      gsap.set(cards[0], { autoAlpha: 1, y: 0, scale: 1 });

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: sectionRef.current,
          start: "top top",
          end: "+=210%",
          pin: true,
          scrub: 1,
          anticipatePin: 1,
          onUpdate: (self) => {
            if (progressBarRef.current) {
              gsap.set(progressBarRef.current, { scaleX: self.progress });
            }
          },
        },
      });

      cards.forEach((card, i) => {
        if (i === 0) {
          tl.to(card, { autoAlpha: 0, y: -32, scale: 0.96, duration: 0.8 }, 0.85);
          return;
        }
        const start = i * 1.1;
        tl.to(card, { autoAlpha: 1, y: 0, scale: 1, duration: 0.8, ease: "power2.out" }, start);
        if (i < cards.length - 1) {
          tl.to(card, { autoAlpha: 0, y: -32, scale: 0.96, duration: 0.8 }, start + 0.95);
        }
      });
    },
    { scope: sectionRef }
  );

  return (
    <section
      ref={sectionRef}
      id="spatial-architecture"
      className="lq-spatial-scrub"
      aria-label="Spatial architecture walkthrough"
    >
      <div className="lq-spatial-scrub-inner">
        <div className="lq-spatial-scrub-head">
          <span className="lq-spatial-eyebrow">SPATIAL WALKTHROUGH</span>
          <div className="lq-spatial-progress-track" aria-hidden="true">
            <div ref={progressBarRef} className="lq-spatial-progress-bar" />
          </div>
        </div>

        <div className="lq-spatial-card-stage">
          {WAYPOINT_CARDS.map((card) => (
            <article key={card.index} data-scrub-card className="lq-scrub-card">
              <span className="lq-scrub-index">{card.index}</span>
              <h2 className="lq-scrub-title">{card.title}</h2>
              <p className="lq-scrub-body">{card.body}</p>
              <div className="lq-scrub-metrics">
                {card.metrics.map((metric) => (
                  <span key={metric} className="lq-scrub-pill">
                    {metric}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};
