import React from "react";
import { FastForward, Radio, Sparkles } from "lucide-react";
import type { LarpProfile } from "../../types";
import {
  OFFICIAL_VALORANT_ICON,
  VALORANT_MAP_OPTIONS,
  VALORANT_RANK_OPTIONS,
  VALORANT_STAGE_OPTIONS,
} from "../../lib/larp";
import { ValorantIcon } from "../brand/ConsoleIcons";
import { Switch } from "../ui/Switch";
import type { DynamicSimState } from "./useValorantSimulation";

interface ValorantPanelProps {
  current: LarpProfile;
  simState: DynamicSimState;
  isSyncing: boolean;
  lockfileInfo: string | null;
  onChange: (patch: Partial<LarpProfile>) => void;
  onSyncOnce: () => void;
  onNextRound: () => void;
}

export const ValorantPanel: React.FC<ValorantPanelProps> = ({
  current,
  simState,
  isSyncing,
  lockfileInfo,
  onChange,
  onSyncOnce,
  onNextRound,
}) => (
  <section className="step-card space-y-4 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
      <div className="flex items-center gap-2">
        <ValorantIcon className="h-4 w-4 text-[var(--text-primary)]" />
        <div>
          <h2 className="text-[12.5px] font-semibold text-[var(--text-primary)]">
            Valorant Matchmaker &amp; Riot Sync
          </h2>
          <p className="text-[9.5px] text-[var(--text-tertiary)]">
            Live Riot lockfile sync, simulated rounds, map splashes, and rank badges.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onSyncOnce}
        disabled={isSyncing}
        className="larp-chip h-7 text-[10px] font-medium"
      >
        <Radio className={`h-3 w-3 ${isSyncing ? "animate-spin" : ""}`} />
        {isSyncing ? "Syncing Riot..." : "Sync Live Client"}
      </button>
    </div>

    {lockfileInfo && (
      <div className="flex items-center justify-between rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2 font-mono text-[9.5px]">
        <span className="text-[var(--text-tertiary)]">Riot Client</span>
        <span className="text-[var(--text-secondary)]">{lockfileInfo}</span>
      </div>
    )}

    <div className="space-y-3 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          <div>
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
              Dynamic Match Progression
            </span>
            <p className="text-[9px] text-[var(--text-tertiary)]">
              Auto-advances rounds, scores, and rotates maps cleanly.
            </p>
          </div>
        </div>
        <Switch
          checked={Boolean(current.dynamicProgressionEnabled)}
          onCheckedChange={(checked) => onChange({ dynamicProgressionEnabled: checked })}
          label="Enable dynamic match progression"
        />
      </div>

      <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
            Pacing
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => onChange({ progressionSpeed: "fast" })}
              className="larp-chip px-2 py-0.5 text-[9.5px]"
              data-active={(current.progressionSpeed || "fast") === "fast"}
            >
              Fast (~18s/rnd)
            </button>
            <button
              type="button"
              onClick={() => onChange({ progressionSpeed: "realistic" })}
              className="larp-chip px-2 py-0.5 text-[9.5px]"
              data-active={current.progressionSpeed === "realistic"}
            >
              Realistic (~95s/rnd)
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
            Auto-Rotate Maps
          </span>
          <Switch
            checked={current.autoRotateMaps ?? true}
            onCheckedChange={(checked) => onChange({ autoRotateMaps: checked })}
            label="Auto-rotate maps when match ends"
          />
        </div>

        <div className="flex items-center justify-between">
          <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
            Live Riot Auto-Polling
          </span>
          <Switch
            checked={Boolean(current.autoSyncRiot)}
            onCheckedChange={(checked) => onChange({ autoSyncRiot: checked })}
            label="Auto-sync from live Riot client lockfile"
          />
        </div>

        <div className="flex items-center justify-between rounded bg-[var(--surface-raised)] px-2.5 py-1.5 font-mono text-[9.5px]">
          <span className="text-[var(--text-secondary)]">
            Phase: <span className="uppercase text-[var(--text-primary)]">{simState.phase}</span> · R
            {simState.round} ({simState.allyScore}-{simState.enemyScore})
          </span>
          <button
            type="button"
            onClick={onNextRound}
            className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-0.5 text-[9px] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <FastForward className="h-3 w-3" />
            Next Round
          </button>
        </div>
      </div>
    </div>

    <div className="space-y-1.5">
      <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
        Cover Art
      </span>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onChange({ largeImage: OFFICIAL_VALORANT_ICON, largeText: "VALORANT" })}
          className="larp-chip text-[10px]"
          data-active={current.largeImage === OFFICIAL_VALORANT_ICON}
        >
          <img src={OFFICIAL_VALORANT_ICON} alt="" className="h-3 w-3 shrink-0 rounded object-cover" />
          Official Emblem
        </button>
        {VALORANT_MAP_OPTIONS.map((map) => (
          <button
            key={map.name}
            type="button"
            onClick={() =>
              onChange({
                largeImage: map.splash,
                largeText: map.name,
                details: current.details.includes("—")
                  ? `${current.details.split("—")[0].trim()} — ${map.name}`
                  : `Competitive — ${map.name}`,
              })
            }
            className="larp-chip text-[10px]"
            data-active={current.largeImage === map.splash}
          >
            {map.name}
          </button>
        ))}
      </div>
    </div>

    <div className="space-y-1.5">
      <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
        Quick Match Stage
      </span>
      <div className="flex flex-wrap gap-1.5">
        {VALORANT_STAGE_OPTIONS.map((stg) => (
          <button
            key={stg.label}
            type="button"
            onClick={() => onChange({ details: stg.details, state: stg.state })}
            className="larp-chip text-[10px]"
            data-active={current.state === stg.state && current.details === stg.details}
          >
            {stg.label}
          </button>
        ))}
      </div>
    </div>

    <div className="space-y-1.5">
      <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
        Rank Badge
      </span>
      <div className="flex flex-wrap gap-1.5">
        {VALORANT_RANK_OPTIONS.map((rank) => (
          <button
            key={rank.tier}
            type="button"
            onClick={() => onChange({ smallImage: rank.icon, smallText: rank.tier })}
            className="larp-chip text-[10px]"
            data-active={current.smallImage === rank.icon}
          >
            <img src={rank.icon} alt="" className="h-3.5 w-3.5 shrink-0 object-contain" />
            {rank.tier}
          </button>
        ))}
      </div>
    </div>
  </section>
);
