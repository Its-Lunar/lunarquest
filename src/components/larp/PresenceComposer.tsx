import React, { useState } from "react";
import { Check, Clock, Link2, Monitor, RotateCcw, Users } from "lucide-react";
import type { GameEntry, LarpPlatform, LarpProfile } from "../../types";
import {
  CONSOLE_PLATFORMS,
  CURATED_PRESETS,
  isValidHttpsUrl,
  PRESET_BADGES,
} from "../../lib/larp";
import { Switch } from "../ui/Switch";
import { GamePicker } from "./GamePicker";
import { PreviewClock } from "./PreviewClock";

export interface ComposerRefs {
  gameInputRef: React.RefObject<HTMLInputElement | null>;
  topLineRef: React.RefObject<HTMLInputElement | null>;
  bottomLineRef: React.RefObject<HTMLInputElement | null>;
  timeSectionRef: React.RefObject<HTMLDivElement | null>;
  artworkInputRef: React.RefObject<HTMLInputElement | null>;
  button1LabelRef: React.RefObject<HTMLInputElement | null>;
}

interface PresenceComposerProps {
  current: LarpProfile;
  activeQuests: GameEntry[];
  consoleConsent: boolean;
  refs: ComposerRefs;
  onChange: (patch: Partial<LarpProfile>) => void;
  onLoadPreset: (preset: LarpProfile) => void;
  onResetFields: () => void;
  onSelectPlatform: (platform: LarpPlatform) => void;
  onOpenConsent: () => void;
  showToast: (message: string, type?: "success" | "error" | "info") => void;
}

export const PresenceComposer: React.FC<PresenceComposerProps> = ({
  current,
  activeQuests,
  consoleConsent,
  refs,
  onChange,
  onLoadPreset,
  onResetFields,
  onSelectPlatform,
  onOpenConsent,
  showToast,
}) => {
  const [showCustomTimeInputs, setShowCustomTimeInputs] = useState(false);
  const [linksOpen, setLinksOpen] = useState(false);

  const currentPlatform: LarpPlatform = current.platform || "desktop";
  const isConsolePresence = currentPlatform !== "desktop";
  const PresenceIcon = CONSOLE_PLATFORMS[currentPlatform]?.icon ?? Monitor;

  const isPresetHours = (hours: number) =>
    current.timeMode === "backdated" &&
    current.backdateHours === hours &&
    current.backdateMinutes === 0;

  const artworkInvalid = Boolean(current.largeImage.trim()) && !isValidHttpsUrl(current.largeImage);
  const btn1UrlInvalid =
    current.buttonsEnabled &&
    Boolean(current.button1.url.trim()) &&
    !isValidHttpsUrl(current.button1.url);
  const btn2UrlInvalid =
    current.buttonsEnabled &&
    current.button2Enabled &&
    Boolean(current.button2.url.trim()) &&
    !isValidHttpsUrl(current.button2.url);

  return (
    <div className="space-y-4">
      {/* CARD 1 — Game & platform */}
      <section className="step-card p-4">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2.5">
            <span className="step-index">01</span>
            <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
              Game &amp; platform
            </span>
          </div>
          <button
            type="button"
            onClick={onResetFields}
            className="inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]"
            title="Clear status lines, badges, and buttons"
          >
            <RotateCcw className="h-3 w-3" />
            Reset fields
          </button>
        </div>

        <div className="mt-3.5">
          <GamePicker
            current={current}
            activeQuests={activeQuests}
            consoleConsent={consoleConsent}
            gameInputRef={refs.gameInputRef}
            onChange={onChange}
            onSelectPlatform={onSelectPlatform}
            onOpenConsent={onOpenConsent}
            showToast={showToast}
          />
        </div>

        <div className="mt-3.5 border-t border-[var(--border-subtle)] pt-3">
          <div className="flex items-center justify-between">
            <span className="section-label">Quick presets</span>
            <span className="font-mono text-[8.5px] text-[var(--text-tertiary)]">
              {CURATED_PRESETS.length} ready
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {CURATED_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onLoadPreset(preset)}
                className="larp-chip"
                data-active={current.id === preset.id}
              >
                {current.id === preset.id && <Check className="h-3 w-3 shrink-0" />}
                {preset.name}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* CARD 2 — Status lines & squad */}
      <section className="step-card p-4">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2.5">
            <span className="step-index">02</span>
            <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
              Status lines
            </span>
          </div>
          <button
            type="button"
            onClick={() => onChange({ partyEnabled: !current.partyEnabled })}
            className="larp-chip"
            data-active={current.partyEnabled}
            aria-pressed={current.partyEnabled}
          >
            <Users className="h-3 w-3 shrink-0" />
            {current.partyEnabled
              ? `Squad (${current.partyCurrent}/${current.partyMax})`
              : "Squad"}
          </button>
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                className="text-[11px] font-medium text-[var(--text-secondary)]"
                htmlFor="larp-top-line"
              >
                Top line
              </label>
              <span className="font-mono text-[8.5px] tabular-nums text-[var(--text-tertiary)]">
                {current.details.length}/128
              </span>
            </div>
            <input
              id="larp-top-line"
              ref={refs.topLineRef}
              value={current.details}
              onChange={(e) => onChange({ details: e.target.value })}
              placeholder="Story Mode — Leonida"
              maxLength={128}
              className="ui-input"
            />
            <p className="text-[9px] text-[var(--text-tertiary)]">
              First line under the game title (e.g. Competitive · Sunset).
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                className="text-[11px] font-medium text-[var(--text-secondary)]"
                htmlFor="larp-bottom-line"
              >
                Bottom line
              </label>
              <span className="font-mono text-[8.5px] tabular-nums text-[var(--text-tertiary)]">
                {current.state.length}/128
              </span>
            </div>
            <input
              id="larp-bottom-line"
              ref={refs.bottomLineRef}
              value={current.state}
              onChange={(e) => onChange({ state: e.target.value })}
              maxLength={128}
              className="ui-input"
              placeholder={
                isConsolePresence
                  ? `Auto: ${CONSOLE_PLATFORMS[currentPlatform].badgeText}`
                  : "Vice City"
              }
            />
            <p className="text-[9px] text-[var(--text-tertiary)]">
              Second line on Discord (e.g. 11 - 4 · Defending or In Queue).
            </p>
          </div>
        </div>

        {current.partyEnabled && (
          <div className="mt-3 flex items-center gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2">
            <Users className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
              Squad
            </span>
            <input
              type="number"
              min={1}
              max={99}
              value={current.partyCurrent}
              onChange={(e) =>
                onChange({ partyCurrent: Math.max(1, parseInt(e.target.value, 10) || 1) })
              }
              className="ui-input h-7 w-14 text-center"
              aria-label="Current squad size"
            />
            <span className="font-mono text-[10px] text-[var(--text-tertiary)]">/</span>
            <input
              type="number"
              min={1}
              max={99}
              value={current.partyMax}
              onChange={(e) =>
                onChange({ partyMax: Math.max(1, parseInt(e.target.value, 10) || 1) })
              }
              className="ui-input h-7 w-14 text-center"
              aria-label="Max squad size"
            />
          </div>
        )}
      </section>

      {/* CARD 3 — Playtime */}
      <section ref={refs.timeSectionRef} className="step-card p-4">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2.5">
            <span className="step-index">03</span>
            <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
              Playtime
            </span>
          </div>
          <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
            <PreviewClock
              timeMode={current.timeMode}
              backdateHours={current.backdateHours}
              backdateMinutes={current.backdateMinutes}
              countdownMinutes={current.countdownMinutes}
              fallback="Hidden"
            />
          </span>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              onChange({ timeMode: "elapsed" });
              setShowCustomTimeInputs(false);
            }}
            className="larp-chip"
            data-active={current.timeMode === "elapsed"}
          >
            <Clock className="h-3 w-3 shrink-0" />
            Live (00:00)
          </button>
          {[
            { label: "15m", hours: 0, minutes: 15 },
            { label: "45m", hours: 0, minutes: 45 },
            { label: "2h", hours: 2, minutes: 0 },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                onChange({ timeMode: "backdated", backdateHours: preset.hours, backdateMinutes: preset.minutes });
                setShowCustomTimeInputs(false);
              }}
              className="larp-chip"
              data-active={
                current.timeMode === "backdated" &&
                current.backdateHours === preset.hours &&
                current.backdateMinutes === preset.minutes
              }
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setShowCustomTimeInputs(true);
              if (current.timeMode === "off" || current.timeMode === "elapsed") {
                onChange({ timeMode: "backdated", backdateHours: 1, backdateMinutes: 15 });
              }
            }}
            className="larp-chip"
            data-active={
              showCustomTimeInputs ||
              current.timeMode === "countdown" ||
              (current.timeMode === "backdated" &&
                !(current.backdateHours === 0 && (current.backdateMinutes === 15 || current.backdateMinutes === 45)) &&
                !isPresetHours(2))
            }
          >
            Custom
          </button>
          <button
            type="button"
            onClick={() => {
              onChange({ timeMode: "off" });
              setShowCustomTimeInputs(false);
            }}
            className="larp-chip"
            data-active={current.timeMode === "off"}
          >
            Hidden
          </button>
        </div>

        {(showCustomTimeInputs ||
          (current.timeMode === "backdated" &&
            !(current.backdateHours === 0 && (current.backdateMinutes === 15 || current.backdateMinutes === 45)) &&
            !isPresetHours(2)) ||
          current.timeMode === "countdown") && (
          <div className="mt-3 space-y-3 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-medium text-[var(--text-primary)]">
                Fine-tune playtime or countdown
              </span>
              <div className="flex items-center gap-1">
                {(["backdated", "countdown"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChange({ timeMode: mode })}
                    className={`rounded px-2 py-0.5 font-mono text-[10px] transition-colors ${
                      current.timeMode === mode
                        ? "bg-[var(--text-primary)] text-[var(--text-inverted)]"
                        : "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
                    }`}
                  >
                    {mode === "backdated" ? "Backdate" : "Countdown"}
                  </button>
                ))}
              </div>
            </div>

            {current.timeMode === "countdown" ? (
              <div className="space-y-1.5">
                <label className="text-[10.5px] text-[var(--text-secondary)]" htmlFor="larp-countdown">
                  Minutes remaining — Discord shows &quot;XX:XX remaining&quot;
                </label>
                <input
                  id="larp-countdown"
                  type="number"
                  min={1}
                  max={1440}
                  value={current.countdownMinutes}
                  onChange={(e) =>
                    onChange({ countdownMinutes: Math.max(1, parseInt(e.target.value, 10) || 1) })
                  }
                  className="ui-input w-32 font-mono"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[10.5px] text-[var(--text-secondary)]" htmlFor="larp-hours">
                    Hours elapsed
                  </label>
                  <input
                    id="larp-hours"
                    type="number"
                    min={0}
                    max={999}
                    value={current.backdateHours}
                    onChange={(e) =>
                      onChange({ backdateHours: Math.max(0, parseInt(e.target.value, 10) || 0) })
                    }
                    className="ui-input w-28 font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10.5px] text-[var(--text-secondary)]" htmlFor="larp-minutes">
                    Minutes elapsed
                  </label>
                  <input
                    id="larp-minutes"
                    type="number"
                    min={0}
                    max={59}
                    value={current.backdateMinutes}
                    onChange={(e) =>
                      onChange({
                        backdateMinutes: Math.min(59, Math.max(0, parseInt(e.target.value, 10) || 0)),
                      })
                    }
                    className="ui-input w-28 font-mono"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* CARD 4 — Cover art & links */}
      <section className="step-card p-4">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2.5">
            <span className="step-index">04</span>
            <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
              Cover art &amp; links
            </span>
          </div>
          <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
            Visuals
          </span>
        </div>

        <div className="mt-3.5 space-y-1.5">
          <label className="text-[11px] font-medium text-[var(--text-secondary)]" htmlFor="larp-artwork">
            Custom image or GIF URL
          </label>
          <input
            id="larp-artwork"
            ref={refs.artworkInputRef}
            value={current.largeImage}
            onChange={(e) => onChange({ largeImage: e.target.value })}
            placeholder="https://... (official game icon is used when blank)"
            className="ui-input font-mono"
          />
          {artworkInvalid ? (
            <p role="alert" className="font-mono text-[9px] text-[var(--warning)]">
              Must be a valid https:// image URL. Invalid URLs are omitted on broadcast.
            </p>
          ) : (
            <p className="text-[9px] text-[var(--text-tertiary)]">
              Accepts a direct https image or GIF. The official Discord game icon fills in automatically.
            </p>
          )}
        </div>

        <div className="mt-3.5">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">Corner badge</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {currentPlatform !== "desktop" && (
              <button
                type="button"
                onClick={() => {
                  const conf = CONSOLE_PLATFORMS[currentPlatform];
                  onChange({ smallImage: conf.badgeUrl || "", smallText: conf.badgeText || "" });
                }}
                className="larp-chip"
                data-active={current.smallImage === CONSOLE_PLATFORMS[currentPlatform]?.badgeUrl}
              >
                <PresenceIcon className="h-3 w-3 shrink-0" />
                Console badge
              </button>
            )}
            <button
              type="button"
              onClick={() => onChange({ smallImage: "", smallText: "" })}
              className="larp-chip"
              data-active={!current.smallImage}
            >
              None
            </button>
            {(["LIVE", "RANKED", "DEV"] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() =>
                  onChange({
                    smallImage: PRESET_BADGES[key].url,
                    smallText: PRESET_BADGES[key].text,
                  })
                }
                className="larp-chip"
                data-active={current.smallImage === PRESET_BADGES[key].url}
              >
                {key === "LIVE" && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />}
                {key}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3.5 border-t border-[var(--border-subtle)] pt-3">
          <button
            type="button"
            onClick={() => setLinksOpen((value) => !value)}
            className="larp-chip w-full justify-between"
            data-active={current.buttonsEnabled}
            aria-expanded={linksOpen || current.buttonsEnabled}
          >
            <span className="flex items-center gap-2">
              <Link2 className="h-3 w-3 shrink-0" />
              {current.buttonsEnabled ? "Profile link buttons on" : "Profile link buttons"}
            </span>
            <span className="font-mono text-[9px] opacity-70">
              {currentPlatform === "desktop" ? "1-2 links" : "off on consoles"}
            </span>
          </button>

          {(linksOpen || current.buttonsEnabled) && (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-[10.5px] text-[var(--text-secondary)]" htmlFor="larp-btn1-label">
                    Button label (max 32 chars)
                  </label>
                  <input
                    id="larp-btn1-label"
                    ref={refs.button1LabelRef}
                    value={current.button1.label}
                    onFocus={() => onChange({ buttonsEnabled: true })}
                    onChange={(e) =>
                      onChange({ button1: { ...current.button1, label: e.target.value } })
                    }
                    placeholder="Join Game Server"
                    maxLength={32}
                    className="ui-input"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10.5px] text-[var(--text-secondary)]" htmlFor="larp-btn1-url">
                    Destination URL (https://)
                  </label>
                  <input
                    id="larp-btn1-url"
                    value={current.button1.url}
                    onFocus={() => onChange({ buttonsEnabled: true })}
                    onChange={(e) =>
                      onChange({ button1: { ...current.button1, url: e.target.value } })
                    }
                    placeholder="https://discord.gg/..."
                    className="ui-input font-mono"
                  />
                  {btn1UrlInvalid && (
                    <p role="alert" className="font-mono text-[8.5px] text-[var(--warning)]">
                      Enter a valid https:// URL.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2">
                <span className="text-[10.5px] text-[var(--text-secondary)]">Second button</span>
                <Switch
                  checked={current.button2Enabled}
                  onCheckedChange={(checked) => onChange({ button2Enabled: checked })}
                  label="Enable second button"
                />
              </div>

              {current.button2Enabled && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      value={current.button2.label}
                      onChange={(e) =>
                        onChange({ button2: { ...current.button2, label: e.target.value } })
                      }
                      placeholder="View website"
                      maxLength={32}
                      className="ui-input"
                      aria-label="Second button label"
                    />
                    <input
                      value={current.button2.url}
                      onChange={(e) =>
                        onChange({ button2: { ...current.button2, url: e.target.value } })
                      }
                      placeholder="https://..."
                      className="ui-input font-mono"
                      aria-label="Second button URL"
                    />
                  </div>
                  {btn2UrlInvalid && (
                    <p role="alert" className="font-mono text-[8.5px] text-[var(--warning)]">
                      Second button URL must start with https://.
                    </p>
                  )}
                </div>
              )}

              <p className="text-[9px] leading-4 text-[var(--text-tertiary)]">
                Buttons default off on PS5, Xbox, and PS4 presets so console cards stay consistent.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
