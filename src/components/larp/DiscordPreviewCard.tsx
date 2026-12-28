import React, { useEffect, useState } from "react";
import { Check, Copy, Monitor } from "lucide-react";
import type { DiscordIpcStatus, GameEntry, LarpPlatform, LarpProfile } from "../../types";
import {
  activityHeaderLabelFor,
  CONSOLE_PLATFORMS,
  CURATED_PRESETS,
} from "../../lib/larp";
import { PreviewClock } from "./PreviewClock";

/** Filled controller glyph Discord prints next to the green playtime on game cards. */
const GameActivityGlyph: React.FC<{ className?: string }> = ({ className = "h-3.5 w-3.5" }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="currentColor"
      fillRule="evenodd"
      clipRule="evenodd"
      d="M6.9 6.8h10.2a4.8 4.8 0 0 1 4.73 4.01l.8 5.02a2.75 2.75 0 0 1-4.9 2.24l-1.42-1.83a2.1 2.1 0 0 0-1.64-.75H9.33a2.1 2.1 0 0 0-1.64.75L6.27 18.1a2.75 2.75 0 0 1-4.9-2.24l.8-5.02A4.8 4.8 0 0 1 6.9 6.8ZM8 9.6a.9.9 0 0 0-.9.9v.9h-.9a.9.9 0 1 0 0 1.8h.9v.9a.9.9 0 1 0 1.8 0v-.9h.9a.9.9 0 1 0 0-1.8h-.9v-.9a.9.9 0 0 0-.9-.9Zm7.35 1.15a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm1.9 2.35a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z"
    />
  </svg>
);

interface DiscordPreviewCardProps {
  current: LarpProfile;
  ipcStatus: DiscordIpcStatus | null;
  activeQuests: GameEntry[];
  isBroadcastLive: boolean;
  isDirty: boolean;
  onFocusField: (field: "game" | "top" | "bottom" | "time" | "artwork" | "button1") => void;
  onCopyPayload: () => Promise<void>;
}

export const DiscordPreviewCard: React.FC<DiscordPreviewCardProps> = ({
  current,
  ipcStatus,
  activeQuests,
  isBroadcastLive,
  isDirty,
  onFocusField,
  onCopyPayload,
}) => {
  const [largeImgFailed, setLargeImgFailed] = useState(false);
  const [smallImgFailed, setSmallImgFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLargeImgFailed(false);
  }, [current.largeImage]);

  useEffect(() => {
    setSmallImgFailed(false);
  }, [current.smallImage]);

  const currentPlatform: LarpPlatform = current.platform || "desktop";
  const isConsolePresence = currentPlatform !== "desktop";
  const isPlayingGame = current.activityType === 0;
  const PresenceIcon = CONSOLE_PLATFORMS[currentPlatform]?.icon ?? Monitor;
  const headerLabel = activityHeaderLabelFor(current);

  const showUnindexedWarning = Boolean(
    current.activityName &&
      !activeQuests.some(
        (q) => q.name.toLowerCase() === (current.activityName ?? "").toLowerCase()
      ) &&
      !CURATED_PRESETS.some(
        (p) => (p.activityName ?? "").toLowerCase() === (current.activityName ?? "").toLowerCase()
      ) &&
      !ipcStatus?.socket_path?.toLowerCase().includes("arrpc")
  );

  const handleCopy = async () => {
    await onCopyPayload();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section>
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="section-label">Live Discord preview</span>
          {isBroadcastLive ? (
            <span
              className={`rounded-full border px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-wider ${
                isDirty
                  ? "border-[color-mix(in_srgb,var(--warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,transparent)] text-[var(--warning)]"
                  : "border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] text-[var(--success)]"
              }`}
            >
              {isDirty ? "Unsaved changes" : "Live · Synced"}
            </span>
          ) : (
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-wider text-[var(--text-tertiary)]">
              Preview
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 font-mono text-[9px] text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]"
          title="Copy Discord IPC payload JSON"
        >
          {copied ? <Check className="h-3 w-3 text-[var(--success)]" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy JSON"}
        </button>
      </div>

      <div className="mt-3 flex items-center gap-1.5 px-1 text-[13px] font-medium leading-none text-[var(--text-primary)]">
        <span>{headerLabel}</span>
        <PresenceIcon className="h-[13px] w-[13px] shrink-0" />
      </div>

      <div className="larp-preview mt-2 select-none p-4 text-white">
        <div className="flex items-start gap-3.5">
          <div
            className="group relative shrink-0 cursor-pointer"
            onClick={() => onFocusField("artwork")}
            title="Click to change artwork"
          >
            <div className="relative h-16 w-16 overflow-hidden rounded-lg border border-white/15 bg-white/5 transition-transform group-hover:scale-[1.03]">
              {current.largeImage && !largeImgFailed ? (
                <img
                  src={current.largeImage}
                  alt=""
                  onError={() => setLargeImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-white/5 font-mono text-base font-semibold text-white/50">
                  {(current.activityName || "LQ").slice(0, 2).toUpperCase()}
                </div>
              )}
            </div>

            {current.smallImage && !smallImgFailed && (
              <div
                className="absolute -bottom-1.5 -right-1.5 h-6 w-6 overflow-hidden rounded-full border-2 border-[#111214] bg-white/10 transition-transform group-hover:scale-110"
                title={current.smallText || "Status badge"}
              >
                <img
                  src={current.smallImage}
                  alt=""
                  onError={() => setSmallImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-0.5 pt-0.5 text-xs">
            <div
              onClick={() => onFocusField("game")}
              className="larp-preview-click -mx-1 truncate px-1 text-[15px] font-bold leading-tight text-white"
              title="Click to edit the game"
            >
              {current.activityName || "Select a game..."}
            </div>

            {current.details?.trim() &&
              current.details.trim().toLowerCase() !==
                (current.activityName || "").trim().toLowerCase() && (
                <div
                  onClick={() => onFocusField("top")}
                  className="larp-preview-click -mx-1 truncate px-1 text-white/75"
                  title="Click to edit the top line"
                >
                  {current.details}
                </div>
              )}

            {(current.state?.trim() ||
              isConsolePresence ||
              (current.partyEnabled && current.partyCurrent > 0)) && (
              <div
                onClick={() => onFocusField("bottom")}
                className="larp-preview-click -mx-1 truncate px-1 text-white/55"
                title="Click to edit the bottom line"
              >
                {current.state?.trim() ||
                  (isConsolePresence ? CONSOLE_PLATFORMS[currentPlatform].badgeText : "")}
                {current.partyEnabled && current.partyCurrent > 0 && (
                  <span>
                    {current.state?.trim() || isConsolePresence ? " " : ""}({current.partyCurrent} of{" "}
                    {current.partyMax})
                  </span>
                )}
              </div>
            )}

            <div
              onClick={() => onFocusField("time")}
              className={`larp-preview-click -mx-1 flex items-center gap-1 px-1 ${
                isPlayingGame
                  ? "text-[13px] font-semibold text-emerald-400"
                  : "font-mono text-[11px] text-white/45"
              }`}
              title="Click to edit playtime"
            >
              {isPlayingGame && <GameActivityGlyph className="h-3.5 w-3.5 shrink-0" />}
              <PreviewClock
                timeMode={current.timeMode}
                backdateHours={current.backdateHours}
                backdateMinutes={current.backdateMinutes}
                countdownMinutes={current.countdownMinutes}
                fallback="00:00 elapsed"
                compact={isPlayingGame}
              />
            </div>
          </div>
        </div>

        {showUnindexedWarning && (
          <div className="mt-2.5 flex items-center gap-1.5 rounded border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[9px] text-white/60">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
            <span className="truncate">
              Stock Discord enforces verified App IDs · Vesktop and process runners show custom titles
            </span>
          </div>
        )}

        {isConsolePresence && (
          <div className="mt-2.5 flex items-center gap-1.5 rounded border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[9px] leading-tight text-white/55">
            <PresenceIcon className="h-3 w-3 shrink-0" />
            <span className="truncate">
              &quot;Playing on {CONSOLE_PLATFORMS[currentPlatform].presenceLabel}&quot; is console-only ·
              platform name + crest attached
            </span>
          </div>
        )}

        {current.buttonsEnabled && (
          <div className="mt-3 space-y-1.5 border-t border-white/5 pt-3">
            {current.button1.label.trim() && (
              <div
                onClick={() => onFocusField("button1")}
                className="larp-preview-click w-full px-3 py-1.5 text-center text-xs font-medium text-white"
              >
                {current.button1.label}
              </div>
            )}
            {current.button2Enabled && current.button2.label.trim() && (
              <div
                onClick={() => onFocusField("button1")}
                className="larp-preview-click w-full px-3 py-1.5 text-center text-xs font-medium text-white"
              >
                {current.button2.label}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
