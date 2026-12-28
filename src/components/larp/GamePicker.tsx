import React, { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Lock, Plus, Search } from "lucide-react";
import type { DetectableGame, GameEntry, LarpPlatform, LarpProfile } from "../../types";
import { CONSOLE_PLATFORMS } from "../../lib/larp";
import { Popover } from "../ui/Popover";
import { SegmentedControl } from "../ui/SegmentedControl";

interface GamePickerProps {
  current: LarpProfile;
  activeQuests: GameEntry[];
  consoleConsent: boolean;
  gameInputRef: React.RefObject<HTMLInputElement | null>;
  onChange: (patch: Partial<LarpProfile>) => void;
  onSelectPlatform: (platform: LarpPlatform) => void;
  onOpenConsent: () => void;
  showToast: (message: string, type?: "success" | "error" | "info") => void;
}

export const GamePicker: React.FC<GamePickerProps> = ({
  current,
  activeQuests,
  consoleConsent,
  gameInputRef,
  onChange,
  onSelectPlatform,
  onOpenConsent,
  showToast,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<DetectableGame[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);

  const currentPlatform: LarpPlatform = current.platform || "desktop";

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const timeout = window.setTimeout(async () => {
      try {
        const results = await invoke<DetectableGame[]>("query_detectable_games", {
          query: trimmed,
          limit: 12,
        });
        setSearchResults(results || []);
        setIsOpen(true);
      } catch {
        // Offline: live quests and custom title remain available.
      } finally {
        setIsSearching(false);
      }
    }, 180);

    return () => window.clearTimeout(timeout);
  }, [searchQuery]);

  const activeQuestQuickPicks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeQuests
      .filter((quest) => {
        if (!q) return true;
        return (
          quest.name.toLowerCase().includes(q) ||
          quest.id.includes(q) ||
          (quest.questReward ?? "").toLowerCase().includes(q)
        );
      })
      .slice(0, 4);
  }, [activeQuests, searchQuery]);

  const handleSelectGame = (game: DetectableGame) => {
    const iconUrl = game.icon_hash
      ? `https://cdn.discordapp.com/app-icons/${game.id}/${game.icon_hash}.png`
      : "";
    const execName = game.executables?.[0]?.name || `${game.name.replace(/[^a-zA-Z0-9]/g, "")}.exe`;
    onChange({
      appId: game.id,
      activityName: game.name,
      largeImage: iconUrl || current.largeImage,
      largeText: game.name,
      execName,
    });
    setIsOpen(false);
    setSearchQuery("");
    showToast(`Loaded "${game.name}" from the catalog.`, "success");
  };

  const handleSelectQuest = (quest: GameEntry) => {
    const iconUrl =
      quest.iconUrl ||
      (quest.icon_hash
        ? `https://cdn.discordapp.com/app-icons/${quest.id}/${quest.icon_hash}.png`
        : "");
    onChange({
      activityName: quest.name,
      appId: quest.id || current.appId,
      largeImage: iconUrl || current.largeImage,
      largeText: quest.name,
      execName: quest.executables?.[0]?.name || current.execName,
    });
    setIsOpen(false);
    setSearchQuery("");
    showToast(`Loaded live quest "${quest.name}".`, "success");
  };

  const handleUseCustomTitle = (title: string) => {
    const matched = searchResults.find((g) => g.name.toLowerCase() === title.toLowerCase());
    const iconUrl = matched?.icon_hash
      ? `https://cdn.discordapp.com/app-icons/${matched.id}/${matched.icon_hash}.png`
      : "";
    onChange({
      appId: matched?.id || current.appId || "",
      activityName: title,
      largeImage: iconUrl || current.largeImage,
      largeText: title,
    });
    setIsOpen(false);
    setSearchQuery("");
    showToast(`Set custom game title: "${title}".`, "info");
  };

  return (
    <div className="space-y-3.5">
      <div ref={anchorRef} className="relative">
        <div className="flex items-center gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 shadow-[inset_0_1px_2px_rgba(0,0,0,0.16)] focus-within:border-[var(--border-strong)]">
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
          <input
            ref={gameInputRef}
            value={searchQuery.length > 0 ? searchQuery : current.activityName || ""}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              onChange({ activityName: e.target.value });
            }}
            onFocus={() => {
              if (searchQuery.trim().length > 0 || activeQuestQuickPicks.length > 0) {
                setIsOpen(true);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setIsOpen(false);
              if (e.key === "Enter" && searchQuery.trim()) {
                e.preventDefault();
                if (searchResults.length > 0) handleSelectGame(searchResults[0]);
                else handleUseCustomTitle(searchQuery.trim());
              }
            }}
            placeholder="Search GTA VI, Valorant, Half-Life 3, or any game..."
            className="h-[var(--control-height)] min-w-0 flex-1 border-0 bg-transparent font-mono text-[12px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-tertiary)]"
            aria-label="Search games or type a custom title"
          />
          {isSearching && (
            <span className="h-3 w-3 shrink-0 animate-spin rounded-full border border-[var(--border-strong)] border-t-[var(--text-primary)]" />
          )}
        </div>

        <Popover
          anchor={anchorRef.current}
          open={isOpen}
          onClose={() => setIsOpen(false)}
          ariaLabel="Game search results"
        >
          <div className="p-1.5">
            {activeQuestQuickPicks.length > 0 && (
              <>
                <div className="px-2 pb-1 pt-1 font-mono text-[8px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
                  New Quest Added
                </div>
                {activeQuestQuickPicks.map((quest) => (
                  <button
                    key={quest.id}
                    type="button"
                    onClick={() => handleSelectQuest(quest)}
                    className="flex w-full items-center justify-between gap-3 rounded px-2 py-2 text-left text-[11px] transition-colors hover:bg-[var(--surface-hover)]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--success)]" />
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {quest.name}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[9px] text-[var(--text-tertiary)]">
                      {quest.questReward ?? "Live"}
                    </span>
                  </button>
                ))}
              </>
            )}

            {searchResults.length > 0 && (
              <div className="px-2 pb-1 pt-1 font-mono text-[8px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
                Catalog · {searchResults.length} matches
              </div>
            )}
            {searchResults.map((game) => (
              <button
                key={game.id}
                type="button"
                onClick={() => handleSelectGame(game)}
                className="flex w-full items-center justify-between gap-3 rounded px-2 py-2 text-left text-[11px] transition-colors hover:bg-[var(--surface-hover)]"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  {game.icon_hash ? (
                    <img
                      src={`https://cdn.discordapp.com/app-icons/${game.id}/${game.icon_hash}.png`}
                      alt=""
                      className="h-6 w-6 shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] object-cover"
                    />
                  ) : (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] font-mono text-[9px] text-[var(--text-tertiary)]">
                      {game.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <span className="truncate font-medium text-[var(--text-primary)]">{game.name}</span>
                </span>
                <span className="shrink-0 font-mono text-[9px] text-[var(--text-tertiary)]">{game.id}</span>
              </button>
            ))}

            {searchQuery.trim().length > 0 && (
              <button
                type="button"
                onClick={() => handleUseCustomTitle(searchQuery.trim())}
                className="mt-1 flex w-full items-center gap-2 border-t border-[var(--border-subtle)] px-2 pb-1 pt-2 text-left text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:text-[var(--text-secondary)]"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  Use &quot;{searchQuery.trim()}&quot; as a custom title
                </span>
              </button>
            )}
          </div>
        </Popover>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(["desktop", "ps5", "xbox", "ps4"] as LarpPlatform[]).map((plt) => {
          const conf = CONSOLE_PLATFORMS[plt];
          const Icon = conf.icon;
          const isSelected = currentPlatform === plt;
          const isLocked = plt !== "desktop" && !consoleConsent;
          return (
            <button
              key={plt}
              type="button"
              onClick={() => onSelectPlatform(plt)}
              className="larp-chip justify-center"
              data-active={isSelected}
              aria-pressed={isSelected}
              title={isLocked ? `${conf.label} — accept the console disclosure first` : conf.label}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {conf.shortLabel}
              {isLocked && <Lock className="h-2.5 w-2.5 shrink-0 opacity-60" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      {!consoleConsent && (
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[9.5px] leading-tight text-[var(--text-tertiary)]">
          <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>Console presets are locked until you accept the simulation disclosure.</span>
          <button
            type="button"
            onClick={onOpenConsent}
            className="font-medium text-[var(--text-secondary)] underline decoration-[var(--border-strong)] underline-offset-2 transition-colors hover:text-[var(--text-primary)]"
          >
            Review
          </button>
        </div>
      )}

      <SegmentedControl
        ariaLabel="Activity type"
        value={String(current.activityType) as "0" | "2" | "3" | "5"}
        onChange={(val) => onChange({ activityType: Number(val) as 0 | 2 | 3 | 5 })}
        options={[
          { value: "0", label: "Playing" },
          { value: "3", label: "Watching" },
          { value: "2", label: "Listening" },
          { value: "5", label: "Competing" },
        ]}
      />
    </div>
  );
};
