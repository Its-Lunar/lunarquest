import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Check, Copy, Layers, Radio, Sparkles, Square } from "lucide-react";
import type { DiscordIpcStatus, GameEntry, LarpPlatform, LarpProfile } from "../types";
import {
  buildLarpPayload,
  CONSOLE_PLATFORMS,
  CURATED_PRESETS,
  isValorantProfile,
  loadActiveProfile,
  loadVault,
  migrateProfile,
  OFFICIAL_VALORANT_ICON,
  persistConsoleConsent,
  PRESET_BADGES,
  profileFingerprint,
  readConsoleConsent,
  STORAGE_ACTIVE_KEY,
  STORAGE_AUTORESUME_KEY,
  STORAGE_VAULT_KEY,
  VALORANT_MAP_OPTIONS,
  VALORANT_RANK_OPTIONS,
  VALORANT_STAGE_OPTIONS,
} from "../lib/larp";
import { ValorantIcon } from "./brand/ConsoleIcons";
import { Button } from "./ui/Button";
import { SegmentedControl } from "./ui/SegmentedControl";
import { Switch } from "./ui/Switch";
import { ConsoleConsentDialog } from "./larp/ConsoleConsentDialog";
import { DiscordPreviewCard } from "./larp/DiscordPreviewCard";
import { LoadoutVault } from "./larp/LoadoutVault";
import { PresenceComposer } from "./larp/PresenceComposer";
import { ValorantPanel } from "./larp/ValorantPanel";
import { useValorantSimulation } from "./larp/useValorantSimulation";

// Re-export legacy constants so any external imports continue to work seamlessly.
export {
  PRESET_BADGES,
  CONSOLE_PLATFORMS,
  OFFICIAL_VALORANT_ICON,
  VALORANT_MAP_OPTIONS,
  VALORANT_RANK_OPTIONS,
  VALORANT_STAGE_OPTIONS,
  CURATED_PRESETS,
};

export interface LarpStudioProps {
  ipcStatus: DiscordIpcStatus | null;
  onRefreshIpcStatus: () => Promise<void>;
  showToast: (message: string, type?: "success" | "error" | "info") => void;
  preferredSocketSlot?: number | null;
  onSelectSocketSlot?: (slot: number) => void;
  prefillGame?: { id: string; name: string } | null;
  activeQuests?: GameEntry[];
}

type StudioTab = "compose" | "valorant" | "vault";

export const LarpStudio: React.FC<LarpStudioProps> = ({
  ipcStatus,
  onRefreshIpcStatus,
  showToast,
  preferredSocketSlot,
  onSelectSocketSlot,
  prefillGame,
  activeQuests = [],
}) => {
  const [vault, setVault] = useState<LarpProfile[]>(loadVault);
  const [current, setCurrent] = useState<LarpProfile>(loadActiveProfile);
  const [activeTab, setActiveTab] = useState<StudioTab>("compose");
  const [autoResume, setAutoResume] = useState<boolean>(
    () => localStorage.getItem(STORAGE_AUTORESUME_KEY) === "true"
  );
  const [autoApply, setAutoApply] = useState(false);

  const [consoleConsent, setConsoleConsent] = useState<boolean>(readConsoleConsent);
  const [consoleConsentOpen, setConsoleConsentOpen] = useState(false);
  const [consoleConsentChecked, setConsoleConsentChecked] = useState(false);
  const [pendingConsolePlatform, setPendingConsolePlatform] = useState<LarpPlatform | null>(null);

  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [activeBroadcastProfileId, setActiveBroadcastProfileId] = useState<string | null>(null);
  const [lastBroadcastFp, setLastBroadcastFp] = useState<string | null>(null);

  const gameInputRef = useRef<HTMLInputElement>(null);
  const topLineRef = useRef<HTMLInputElement>(null);
  const bottomLineRef = useRef<HTMLInputElement>(null);
  const timeSectionRef = useRef<HTMLDivElement>(null);
  const artworkInputRef = useRef<HTMLInputElement>(null);
  const button1LabelRef = useRef<HTMLInputElement>(null);
  const lastPrefillRef = useRef<string | null>(null);

  const isValorant = isValorantProfile(current);
  const isBroadcastLive = activeBroadcastProfileId !== null && Boolean(ipcStatus?.is_connected);
  const currentFp = useMemo(() => profileFingerprint(current), [current]);
  const isDirty = isBroadcastLive && lastBroadcastFp !== null && currentFp !== lastBroadcastFp;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_VAULT_KEY, JSON.stringify(vault));
    } catch {
      // Best-effort persistence.
    }
  }, [vault]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ACTIVE_KEY, JSON.stringify(current));
    } catch {
      // Best-effort persistence.
    }
  }, [current]);

  useEffect(() => {
    localStorage.setItem(STORAGE_AUTORESUME_KEY, autoResume ? "true" : "false");
  }, [autoResume]);

  // Apply prefill once per distinct game (prevents duplicate toast on re-renders).
  useEffect(() => {
    if (!prefillGame?.name) return;
    const key = `${prefillGame.id}:${prefillGame.name}`;
    if (lastPrefillRef.current === key) return;
    lastPrefillRef.current = key;
    setCurrent((prev) => ({
      ...prev,
      appId: prefillGame.id || prev.appId,
      activityName: prefillGame.name,
      largeText: prefillGame.name,
    }));
    setActiveTab("compose");
    showToast(`Selected "${prefillGame.name}" in LARP Studio.`, "info");
  }, [prefillGame, showToast]);

  const sendPresence = useCallback(
    async (profile: LarpProfile) => {
      const plat = profile.platform || "desktop";
      if (plat !== "desktop" && !consoleConsent) {
        setPendingConsolePlatform(plat);
        setConsoleConsentChecked(false);
        setConsoleConsentOpen(true);
        throw new Error("Console presence is locked until you accept the simulation disclosure.");
      }
      const payload = buildLarpPayload(profile, { activeQuests, preferredSocketSlot });
      const res = await invoke<string>("set_larp_activity", { payload });
      setActiveBroadcastProfileId(profile.id);
      setLastBroadcastFp(profileFingerprint(profile));
      return res;
    },
    [activeQuests, consoleConsent, preferredSocketSlot]
  );

  // Optional debounced auto-apply while live.
  useEffect(() => {
    if (!autoApply || !isBroadcastLive || !isDirty) return;
    const timer = window.setTimeout(() => {
      void sendPresence(current).catch(() => undefined);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [autoApply, isBroadcastLive, isDirty, current, sendPresence]);

  const handlePatch = useCallback((patch: Partial<LarpProfile>) => {
    setCurrent((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSimPatch = useCallback(
    (patch: Partial<LarpProfile>, shouldBroadcast: boolean) => {
      setCurrent((prev) => {
        const next = { ...prev, ...patch };
        if (shouldBroadcast) {
          void sendPresence(next).catch(() => undefined);
        }
        return next;
      });
    },
    [sendPresence]
  );

  const { simState, isSyncing, lockfileInfo, advanceSimulationStep, syncOnce } =
    useValorantSimulation({
      current,
      isLiveConnected: isBroadcastLive,
      onPatch: handleSimPatch,
      showToast,
    });

  const applyPlatform = (platform: LarpPlatform) => {
    const isConsole = platform !== "desktop";
    const consoleBadgeTexts = new Set(["PlayStation 5", "PlayStation 4", "Xbox Series X|S"]);
    const consoleBadgeUrls = new Set(
      Object.values(CONSOLE_PLATFORMS)
        .map((c) => c.badgeUrl)
        .filter((u): u is string => Boolean(u))
    );
    let smallImage = current.smallImage;
    let smallText = current.smallText;
    if (isConsole) {
      smallImage = CONSOLE_PLATFORMS[platform].badgeUrl || "";
      smallText = CONSOLE_PLATFORMS[platform].badgeText || "";
    } else if (consoleBadgeTexts.has(smallText) || consoleBadgeUrls.has(smallImage)) {
      smallImage = "";
      smallText = "";
    }
    setCurrent((prev) => ({
      ...prev,
      platform,
      smallImage,
      smallText,
      buttonsEnabled: isConsole ? false : prev.buttonsEnabled,
    }));
  };

  const handleSelectPlatform = (platform: LarpPlatform) => {
    if (platform !== "desktop" && !consoleConsent) {
      setPendingConsolePlatform(platform);
      setConsoleConsentChecked(false);
      setConsoleConsentOpen(true);
      return;
    }
    applyPlatform(platform);
  };

  const handleAcceptConsent = () => {
    if (!consoleConsentChecked) return;
    persistConsoleConsent();
    setConsoleConsent(true);
    setConsoleConsentOpen(false);
    setConsoleConsentChecked(false);
    const next = pendingConsolePlatform;
    setPendingConsolePlatform(null);
    if (next) applyPlatform(next);
    showToast("Console presence disclosure accepted.", "success");
  };

  const handleDeclineConsent = () => {
    setConsoleConsentOpen(false);
    setConsoleConsentChecked(false);
    setPendingConsolePlatform(null);
  };

  const handleBroadcast = async () => {
    if ((current.platform || "desktop") !== "desktop" && !consoleConsent) {
      setPendingConsolePlatform(current.platform || "ps5");
      setConsoleConsentChecked(false);
      setConsoleConsentOpen(true);
      showToast("Accept the console presence disclosure to broadcast this preset.", "info");
      return;
    }
    setIsBroadcasting(true);
    try {
      const res = await sendPresence(current);
      showToast(res || "LARP Rich Presence broadcasted to Discord.", "success");
      await onRefreshIpcStatus();
    } catch (err) {
      showToast(`Broadcast failed: ${String(err)}`, "error");
    } finally {
      setIsBroadcasting(false);
    }
  };

  const handleStop = async () => {
    setIsBroadcasting(true);
    try {
      await invoke<string>("disconnect_discord_ipc");
      setActiveBroadcastProfileId(null);
      setLastBroadcastFp(null);
      showToast("LARP presence stopped cleanly.", "info");
      await onRefreshIpcStatus();
    } catch (err) {
      showToast(`Stop error: ${String(err)}`, "error");
    } finally {
      setIsBroadcasting(false);
    }
  };

  const handleSaveProfile = () => {
    setVault((prev) => {
      const idx = prev.findIndex((p) => p.id === current.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = current;
        return next;
      }
      return [current, ...prev];
    });
    showToast(`Saved "${current.name}" to the vault.`, "success");
  };

  const handleDuplicate = (profile: LarpProfile = current) => {
    const copy: LarpProfile = {
      ...profile,
      id: `larp-${crypto.randomUUID()}`,
      name: `${profile.name} (Copy)`,
    };
    setVault((prev) => [copy, ...prev]);
    setCurrent(copy);
    showToast(`Created "${copy.name}".`, "success");
  };

  const handleDeleteProfile = (id: string) => {
    if (vault.length <= 1) {
      showToast("Cannot delete the last remaining profile.", "error");
      return;
    }
    const next = vault.filter((p) => p.id !== id);
    setVault(next);
    if (current.id === id) setCurrent(next[0]);
    showToast("Profile removed from the vault.", "info");
  };

  const handleExportJson = () => {
    try {
      const blob = new Blob([JSON.stringify(vault, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `lunarquest-larp-vault-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Exported LARP profiles JSON.", "success");
    } catch {
      showToast("Export failed.", "error");
    }
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(String(event.target?.result ?? ""));
        if (!Array.isArray(parsed)) {
          showToast("Invalid JSON profile list format.", "error");
          return;
        }
        const migrated = parsed.map(migrateProfile).filter((p): p is LarpProfile => p !== null);
        if (migrated.length === 0) {
          showToast("No valid profiles found in JSON file.", "error");
          return;
        }
        setVault(migrated);
        setCurrent(migrated[0]);
        showToast(`Imported ${migrated.length} profile${migrated.length === 1 ? "" : "s"}.`, "success");
      } catch {
        showToast("Failed to parse the JSON file.", "error");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleResetFields = () => {
    setCurrent((prev) => ({
      ...prev,
      details: "",
      state: "",
      smallImage: "",
      smallText: "",
      partyEnabled: false,
      buttonsEnabled: false,
    }));
    showToast("Cleared status lines, badge, and buttons.", "info");
  };

  const focusField = (field: "game" | "top" | "bottom" | "time" | "artwork" | "button1") => {
    setActiveTab("compose");
    const refMap = {
      game: gameInputRef,
      top: topLineRef,
      bottom: bottomLineRef,
      time: timeSectionRef,
      artwork: artworkInputRef,
      button1: button1LabelRef,
    };
    window.setTimeout(() => {
      const el = refMap[field].current;
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      if ("focus" in el && typeof el.focus === "function") el.focus();
    }, 60);
  };

  const handleCopyPayload = async () => {
    try {
      const payload = buildLarpPayload(current, { activeQuests, preferredSocketSlot });
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      showToast("Copied Discord IPC payload JSON.", "success");
    } catch {
      showToast("Could not copy payload JSON.", "error");
    }
  };

  const tabOptions = useMemo(
    () => [
      { value: "compose", label: "Compose", icon: <Sparkles className="h-3.5 w-3.5" /> },
      ...(isValorant
        ? [{ value: "valorant", label: "Valorant", icon: <ValorantIcon className="h-3.5 w-3.5" /> }]
        : []),
      { value: "vault", label: `Vault (${vault.length})`, icon: <Layers className="h-3.5 w-3.5" /> },
    ],
    [isValorant, vault.length]
  );

  useEffect(() => {
    if (activeTab === "valorant" && !isValorant) setActiveTab("compose");
  }, [activeTab, isValorant]);

  return (
    <div className="flex flex-1 flex-col gap-5 pb-16">
      <header className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <span className="eyebrow">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                ipcStatus?.is_connected ? "live-dot bg-[var(--success)]" : "bg-[var(--text-tertiary)]"
              }`}
            />
            Rich presence studio
            <span className="eyebrow-rule" aria-hidden="true" />
            <span className="text-[var(--text-secondary)]">25,000+ games + custom titles</span>
          </span>
          <h1 className="mt-2 text-[23px] font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
            LARP Studio
          </h1>
          <p className="mt-0.5 max-w-2xl text-[11px] leading-5 text-[var(--text-secondary)]">
            Broadcast custom games, unreleased titles, console presets, and live playtime to Discord.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                ipcStatus?.is_connected ? "live-dot bg-[var(--success)]" : "bg-[var(--text-tertiary)]"
              }`}
            />
            <span className="font-mono text-[10.5px] text-[var(--text-secondary)]">
              {ipcStatus?.is_connected
                ? ipcStatus.socket_path?.split("/").pop() || "Connected"
                : "Socket ready"}
            </span>
          </div>
          <Button compact onClick={handleSaveProfile} icon={<Check className="h-3.5 w-3.5" />}>
            Save
          </Button>
          <Button compact onClick={() => handleDuplicate(current)} icon={<Copy className="h-3.5 w-3.5" />}>
            Duplicate
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-7">
          <SegmentedControl
            ariaLabel="LARP Studio section"
            value={activeTab}
            onChange={(value) => setActiveTab(value as StudioTab)}
            options={tabOptions}
          />

          {activeTab === "compose" && (
            <PresenceComposer
              current={current}
              activeQuests={activeQuests}
              consoleConsent={consoleConsent}
              refs={{
                gameInputRef,
                topLineRef,
                bottomLineRef,
                timeSectionRef,
                artworkInputRef,
                button1LabelRef,
              }}
              onChange={handlePatch}
              onLoadPreset={(preset) => {
                setCurrent(preset);
                showToast(`Loaded preset "${preset.name}".`, "info");
              }}
              onResetFields={handleResetFields}
              onSelectPlatform={handleSelectPlatform}
              onOpenConsent={() => {
                setPendingConsolePlatform(
                  (current.platform || "desktop") !== "desktop" ? current.platform! : null
                );
                setConsoleConsentChecked(false);
                setConsoleConsentOpen(true);
              }}
              showToast={showToast}
            />
          )}

          {activeTab === "valorant" && isValorant && (
            <ValorantPanel
              current={current}
              simState={simState}
              isSyncing={isSyncing}
              lockfileInfo={lockfileInfo}
              onChange={handlePatch}
              onSyncOnce={() => void syncOnce()}
              onNextRound={() => advanceSimulationStep(true)}
            />
          )}

          {activeTab === "vault" && (
            <LoadoutVault
              vault={vault}
              currentId={current.id}
              activeBroadcastId={isBroadcastLive ? activeBroadcastProfileId : null}
              onSelect={(profile) => {
                setCurrent(profile);
                setActiveTab("compose");
                showToast(`Loaded "${profile.name}".`, "info");
              }}
              onDuplicate={handleDuplicate}
              onDelete={handleDeleteProfile}
              onExport={handleExportJson}
              onImport={handleImportJson}
            />
          )}
        </div>

        <div className="space-y-4 xl:sticky xl:top-4 xl:col-span-5">
          <section className="step-card p-4">
            <div className="flex items-center justify-between">
              <span className="section-label">Broadcast controls</span>
              {ipcStatus?.available_slots &&
                ipcStatus.available_slots.length > 1 &&
                onSelectSocketSlot && (
                  <div className="flex items-center gap-1.5 font-mono text-[10px] text-[var(--text-tertiary)]">
                    <span>Slot</span>
                    <select
                      value={preferredSocketSlot ?? ipcStatus.available_slots[0]}
                      onChange={(e) => onSelectSocketSlot(Number(e.target.value))}
                      className="ui-select h-6 w-[104px] text-[10px]"
                      aria-label="Target IPC socket slot"
                    >
                      {ipcStatus.available_slots.map((s) => (
                        <option key={s} value={s}>
                          discord-ipc-{s}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
            </div>

            <div className="mt-3 flex gap-2">
              <Button
                variant="primary"
                className="flex-1"
                disabled={isBroadcasting}
                onClick={() => void handleBroadcast()}
                icon={<Radio className="h-3.5 w-3.5" />}
              >
                {isBroadcasting
                  ? "Broadcasting..."
                  : isBroadcastLive
                    ? isDirty
                      ? "Update presence"
                      : "Live · Synced"
                    : "Broadcast LARP"}
              </Button>
              {ipcStatus?.is_connected && (
                <Button
                  variant="danger"
                  disabled={isBroadcasting}
                  onClick={() => void handleStop()}
                  icon={<Square className="h-3.5 w-3.5 fill-current" />}
                >
                  Stop
                </Button>
              )}
            </div>

            <div className="mt-3 space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] text-[var(--text-secondary)]">
                  Auto-apply edits while live
                </span>
                <Switch
                  checked={autoApply}
                  onCheckedChange={setAutoApply}
                  label="Auto-apply edits while live"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] text-[var(--text-secondary)]">
                  Resume active LARP on app launch
                </span>
                <Switch
                  checked={autoResume}
                  onCheckedChange={setAutoResume}
                  label="Resume active LARP on app launch"
                />
              </div>
            </div>
          </section>

          <DiscordPreviewCard
            current={current}
            ipcStatus={ipcStatus}
            activeQuests={activeQuests}
            isBroadcastLive={isBroadcastLive}
            isDirty={isDirty}
            onFocusField={focusField}
            onCopyPayload={handleCopyPayload}
          />
        </div>
      </div>

      <ConsoleConsentDialog
        open={consoleConsentOpen}
        checked={consoleConsentChecked}
        onCheckedChange={setConsoleConsentChecked}
        onAccept={handleAcceptConsent}
        onDecline={handleDeclineConsent}
      />
    </div>
  );
};
