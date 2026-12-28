import React from "react";
import { Monitor } from "lucide-react";
import type { GameEntry, LarpButton, LarpPlatform, LarpProfile } from "../types";
import { PlayStationIcon, XboxIcon } from "../components/brand/ConsoleIcons";

export const STORAGE_VAULT_KEY = "lunarquest_larp_vault_v2";
export const STORAGE_ACTIVE_KEY = "lunarquest_larp_active_v2";
export const STORAGE_AUTORESUME_KEY = "lunarquest_larp_autoresume";
/** One-time disclosure gate before any console platform preset can be broadcast. */
export const CONSOLE_CONSENT_KEY = "lunarquest_console_consent_v1";
export const CONSOLE_CONSENT_VERSION = "2026-11-21";

export const GTA6_APP_ID = "1445160676522856458";
export const GTA6_ICON_URL =
  "https://cdn.discordapp.com/app-icons/1445160676522856458/251322eb2a778edc62ecce8d791e3701.png";
export const LEGACY_SPACE_MARINE_ID = "1261405904797044819";
export const VALORANT_APP_ID = "700136079562375258";

// Preset status badges (hosted CDN URLs, rendered inside Discord's image proxy).
export const PRESET_BADGES = {
  VALORANT: {
    label: "VALORANT",
    url: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/27/largeicon.png",
    text: "Radiant",
  },
  LIVE: {
    label: "LIVE",
    url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=150&q=80",
    text: "LIVE",
  },
  RANKED: {
    label: "RANKED",
    url: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/27/largeicon.png",
    text: "Radiant #1",
  },
  DEV: {
    label: "DEV",
    url: "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=150&q=80",
    text: "DEV BUILD",
  },
};

// Console platform definitions and hosted corner badges.
export const CONSOLE_PLATFORMS: Record<
  LarpPlatform,
  {
    label: string;
    shortLabel: string;
    /** Brand family shown in Discord's "Playing on …" presence header. */
    presenceLabel: string;
    badgeUrl?: string;
    badgeText?: string;
    platformKey: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  desktop: {
    label: "PC",
    shortLabel: "PC",
    presenceLabel: "PC",
    platformKey: "desktop",
    icon: Monitor,
  },
  ps5: {
    label: "PlayStation 5",
    shortLabel: "PS5",
    presenceLabel: "PlayStation",
    badgeUrl: "https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/playstation.png",
    badgeText: "PlayStation 5",
    platformKey: "ps5",
    icon: PlayStationIcon,
  },
  xbox: {
    label: "Xbox Series X|S",
    shortLabel: "Xbox",
    presenceLabel: "Xbox",
    badgeUrl: "https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/xbox.png",
    badgeText: "Xbox Series X|S",
    platformKey: "xbox",
    icon: XboxIcon,
  },
  ps4: {
    label: "PlayStation 4",
    shortLabel: "PS4",
    presenceLabel: "PlayStation",
    badgeUrl: "https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/playstation.png",
    badgeText: "PlayStation 4",
    platformKey: "ps4",
    icon: PlayStationIcon,
  },
};

export const OFFICIAL_VALORANT_ICON =
  "https://cdn.discordapp.com/app-icons/700136079562375258/e55fc8259df1548328f977d302779ab7.png";

export interface ValorantMapOption {
  name: string;
  splash: string;
}

export const VALORANT_MAP_OPTIONS: ValorantMapOption[] = [
  { name: "Ascent", splash: "https://media.valorant-api.com/maps/7eaecc1b-4337-bbf6-6ab9-04b8f06b3319/splash.png" },
  { name: "Sunset", splash: "https://media.valorant-api.com/maps/92584fbe-486a-b1b2-9faa-39b0f486b498/splash.png" },
  { name: "Abyss", splash: "https://media.valorant-api.com/maps/224b0a95-48b9-f703-1bd8-67aca101a61f/splash.png" },
  { name: "Bind", splash: "https://media.valorant-api.com/maps/2c9d57ec-4431-9c5e-2939-8f9ef6dd5cba/splash.png" },
  { name: "Haven", splash: "https://media.valorant-api.com/maps/2bee0dc9-4ffe-519b-1cbd-7fbe763a6047/splash.png" },
  { name: "Split", splash: "https://media.valorant-api.com/maps/d960549e-486a-b1b2-9faa-39b0f486b498/splash.png" },
  { name: "Lotus", splash: "https://media.valorant-api.com/maps/2fe4ed3a-450a-948b-6d6b-e89a78e680a9/splash.png" },
];

export interface ValorantRankOption {
  tier: string;
  icon: string;
}

export const VALORANT_RANK_OPTIONS: ValorantRankOption[] = [
  { tier: "Radiant", icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/27/largeicon.png" },
  { tier: "Immortal 3", icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/26/largeicon.png" },
  { tier: "Ascendant 3", icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/23/largeicon.png" },
  { tier: "Diamond 3", icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/20/largeicon.png" },
  { tier: "Platinum 3", icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/17/largeicon.png" },
  { tier: "Gold 3", icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/14/largeicon.png" },
];

export interface ValorantStageOption {
  label: string;
  details: string;
  state: string;
}

export const VALORANT_STAGE_OPTIONS: ValorantStageOption[] = [
  { label: "In Match · Haven", details: "Competitive (Haven) 0 - 1", state: "" },
  { label: "In Match · Ascent", details: "Competitive (Ascent) 13 - 12", state: "Overtime" },
  { label: "In Match · Sunset", details: "Competitive (Sunset) 11 - 4", state: "Defending" },
  { label: "Agent Select", details: "Competitive (Abyss)", state: "Agent Select · Locking In" },
  { label: "In Lobby · Ready", details: "Competitive — Lobby", state: "In Lobby · Ready" },
  { label: "In Queue", details: "Competitive — Matchmaking", state: "Queueing (01:45)" },
];

// Curated launch-day presets (console and PC LARP).
export const CURATED_PRESETS: LarpProfile[] = [
  {
    id: "gta-6-clean",
    name: "GTA VI · Clean",
    platform: "desktop",
    appId: GTA6_APP_ID,
    activityName: "Grand Theft Auto VI",
    activityType: 0,
    details: "",
    state: "",
    largeImage: GTA6_ICON_URL,
    largeText: "Grand Theft Auto VI",
    smallImage: "",
    smallText: "",
    timeMode: "backdated",
    backdateHours: 0,
    backdateMinutes: 17,
    countdownMinutes: 60,
    partyEnabled: false,
    partyCurrent: 1,
    partyMax: 4,
    buttonsEnabled: false,
    button1: { label: "Rockstar Games", url: "https://www.rockstargames.com" },
    button2Enabled: false,
    button2: { label: "Rockstar Games", url: "https://www.rockstargames.com" },
    dualMode: false,
    execName: "GTA6.exe",
  },
  {
    id: "gta-6-ps5",
    name: "GTA VI · PlayStation 5",
    platform: "ps5",
    appId: GTA6_APP_ID,
    activityName: "Grand Theft Auto VI",
    activityType: 0,
    details: "",
    state: "",
    largeImage: GTA6_ICON_URL,
    largeText: "Grand Theft Auto VI",
    smallImage: CONSOLE_PLATFORMS.ps5.badgeUrl || "",
    smallText: "PlayStation 5",
    timeMode: "backdated",
    backdateHours: 0,
    backdateMinutes: 17,
    countdownMinutes: 60,
    partyEnabled: false,
    partyCurrent: 1,
    partyMax: 4,
    buttonsEnabled: false,
    button1: { label: "PlayStation Store", url: "https://store.playstation.com" },
    button2Enabled: false,
    button2: { label: "Rockstar Games", url: "https://www.rockstargames.com" },
    dualMode: false,
    execName: "GTA6.exe",
  },
  {
    id: "gta-6-xbox",
    name: "GTA VI · Xbox Series X|S",
    platform: "xbox",
    appId: GTA6_APP_ID,
    activityName: "Grand Theft Auto VI",
    activityType: 0,
    details: "",
    state: "",
    largeImage: GTA6_ICON_URL,
    largeText: "Grand Theft Auto VI",
    smallImage: CONSOLE_PLATFORMS.xbox.badgeUrl || "",
    smallText: "Xbox Series X|S",
    timeMode: "backdated",
    backdateHours: 0,
    backdateMinutes: 48,
    countdownMinutes: 60,
    partyEnabled: false,
    partyCurrent: 1,
    partyMax: 4,
    buttonsEnabled: false,
    button1: { label: "Xbox Wire", url: "https://news.xbox.com" },
    button2Enabled: false,
    button2: { label: "Rockstar Games", url: "https://www.rockstargames.com" },
    dualMode: false,
    execName: "GTA6.exe",
  },
  {
    id: "valorant-radiant-ranked",
    name: "VALORANT · Radiant (Official)",
    platform: "desktop",
    appId: VALORANT_APP_ID,
    activityName: "VALORANT",
    activityType: 0,
    details: "Competitive (Haven) 0 - 1",
    state: "",
    largeImage: OFFICIAL_VALORANT_ICON,
    largeText: "VALORANT",
    smallImage: PRESET_BADGES.VALORANT.url,
    smallText: "Radiant",
    timeMode: "backdated",
    backdateHours: 0,
    backdateMinutes: 2,
    countdownMinutes: 40,
    partyEnabled: true,
    partyCurrent: 2,
    partyMax: 5,
    buttonsEnabled: false,
    button1: { label: "Tracker.gg Profile", url: "https://tracker.gg/valorant" },
    button2Enabled: false,
    button2: { label: "Watch Live", url: "https://twitch.tv" },
    dualMode: false,
    execName: "VALORANT-Win64-Shipping.exe",
  },
  {
    id: "valorant-sunset-immortal",
    name: "VALORANT · Immortal (Sunset)",
    platform: "desktop",
    appId: VALORANT_APP_ID,
    activityName: "VALORANT",
    activityType: 0,
    details: "Competitive (Sunset) 11 - 4",
    state: "In Match · Defending",
    largeImage: "https://media.valorant-api.com/maps/92584fbe-486a-b1b2-9faa-39b0f486b498/splash.png",
    largeText: "Sunset",
    smallImage: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/26/largeicon.png",
    smallText: "Immortal 3",
    timeMode: "backdated",
    backdateHours: 0,
    backdateMinutes: 28,
    countdownMinutes: 40,
    partyEnabled: true,
    partyCurrent: 5,
    partyMax: 5,
    buttonsEnabled: false,
    button1: { label: "Tracker.gg Profile", url: "https://tracker.gg/valorant" },
    button2Enabled: false,
    button2: { label: "Watch Match", url: "https://twitch.tv" },
    dualMode: false,
    execName: "VALORANT-Win64-Shipping.exe",
  },
  {
    id: "valorant-lobby-queue",
    name: "VALORANT · In Queue (Lobby)",
    platform: "desktop",
    appId: VALORANT_APP_ID,
    activityName: "VALORANT",
    activityType: 0,
    details: "Competitive — Queueing",
    state: "In Queue · Party (5 of 5)",
    largeImage: "https://media.valorant-api.com/maps/224b0a95-48b9-f703-1bd8-67aca101a61f/splash.png",
    largeText: "Abyss",
    smallImage: PRESET_BADGES.VALORANT.url,
    smallText: "Radiant",
    timeMode: "elapsed",
    backdateHours: 0,
    backdateMinutes: 2,
    countdownMinutes: 40,
    partyEnabled: true,
    partyCurrent: 5,
    partyMax: 5,
    buttonsEnabled: true,
    button1: { label: "Tracker.gg Profile", url: "https://tracker.gg/valorant" },
    button2Enabled: false,
    button2: { label: "Join Party", url: "https://tracker.gg/valorant" },
    dualMode: false,
    execName: "VALORANT-Win64-Shipping.exe",
  },
  {
    id: "cs2-faceit-lvl10",
    name: "CS2 · Faceit Lvl 10",
    platform: "desktop",
    appId: "1158877933042143272",
    activityName: "Counter-Strike 2",
    activityType: 5,
    details: "Mirage · Overtime",
    state: "Faceit Level 10 Match",
    largeImage: "https://cdn.discordapp.com/app-icons/1158877933042143272/558f5a26ecb3b17c3dea3d15c1df537a.png",
    largeText: "Counter-Strike 2",
    smallImage: PRESET_BADGES.LIVE.url,
    smallText: "LIVE",
    timeMode: "backdated",
    backdateHours: 1,
    backdateMinutes: 15,
    countdownMinutes: 60,
    partyEnabled: true,
    partyCurrent: 5,
    partyMax: 5,
    buttonsEnabled: true,
    button1: { label: "Faceit Match Room", url: "https://www.faceit.com" },
    button2Enabled: false,
    button2: { label: "HLTV Scoreboard", url: "https://www.hltv.org" },
    dualMode: false,
    execName: "cs2.exe",
  },
  {
    id: "hl3-playtest-build",
    name: "Half-Life 3",
    platform: "desktop",
    appId: "1440139778141196421",
    activityName: "Half-Life 3",
    activityType: 0,
    details: "Source 2 Engine Test",
    state: "Campaign Chapter 4 · Xen Citadel",
    largeImage: "https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=300&q=80",
    largeText: "Half-Life 3 Confidential Playtest",
    smallImage: PRESET_BADGES.DEV.url,
    smallText: "DEV BUILD",
    timeMode: "backdated",
    backdateHours: 6,
    backdateMinutes: 30,
    countdownMinutes: 60,
    partyEnabled: false,
    partyCurrent: 1,
    partyMax: 4,
    buttonsEnabled: false,
    button1: { label: "Steam Community", url: "https://store.steampowered.com" },
    button2Enabled: false,
    button2: { label: "Valve Corporation", url: "https://www.valvesoftware.com" },
    dualMode: false,
    execName: "hl3.exe",
  },
];

export function readConsoleConsent(): boolean {
  try {
    const raw = localStorage.getItem(CONSOLE_CONSENT_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { accepted?: boolean; version?: string };
    return parsed.accepted === true && parsed.version === CONSOLE_CONSENT_VERSION;
  } catch {
    return false;
  }
}

export function persistConsoleConsent(): void {
  try {
    localStorage.setItem(
      CONSOLE_CONSENT_KEY,
      JSON.stringify({
        accepted: true,
        version: CONSOLE_CONSENT_VERSION,
        at: new Date().toISOString(),
      })
    );
  } catch {
    // Best-effort persistence.
  }
}

export function isValidHttpsUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function isValorantProfile(profile: Pick<LarpProfile, "activityName" | "appId">): boolean {
  return (
    profile.appId === VALORANT_APP_ID ||
    Boolean(profile.activityName?.toLowerCase().includes("valorant"))
  );
}

/** Single canonical migration + normalization helper for vault, active profile, and JSON imports. */
export function migrateProfile(raw: unknown): LarpProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Partial<LarpProfile>;
  if (!p.id || typeof p.id !== "string") return null;

  const activityName =
    typeof p.activityName === "string" && p.activityName.trim()
      ? p.activityName
      : typeof p.name === "string"
        ? p.name
        : "Custom Game";

  let appId = typeof p.appId === "string" ? p.appId : "";
  let largeImage = typeof p.largeImage === "string" ? p.largeImage : "";
  let smallImage = typeof p.smallImage === "string" ? p.smallImage : "";
  let smallText = typeof p.smallText === "string" ? p.smallText : "";

  // Repair legacy Space Marine 2 ID stuck to GTA VI presets.
  if (
    appId === LEGACY_SPACE_MARINE_ID ||
    (activityName.toLowerCase().includes("grand theft auto vi") && appId !== GTA6_APP_ID)
  ) {
    appId = GTA6_APP_ID;
    largeImage = GTA6_ICON_URL;
  }

  // Upgrade legacy Unsplash placeholder badge to the official Radiant tier icon.
  if (
    smallImage.includes("photo-1579546929518-9e396f3cc809") ||
    smallImage.includes("photo-1511512578047")
  ) {
    smallImage = PRESET_BADGES.VALORANT.url;
    smallText = "Radiant";
  }

  const platform: LarpPlatform =
    p.platform === "ps5" || p.platform === "xbox" || p.platform === "ps4" ? p.platform : "desktop";
  const activityType: 0 | 2 | 3 | 5 =
    p.activityType === 2 || p.activityType === 3 || p.activityType === 5 ? p.activityType : 0;
  const timeMode: LarpProfile["timeMode"] =
    p.timeMode === "elapsed" || p.timeMode === "backdated" || p.timeMode === "countdown" || p.timeMode === "off"
      ? p.timeMode
      : "elapsed";

  return {
    id: p.id,
    name: typeof p.name === "string" && p.name.trim() ? p.name : activityName,
    platform,
    appId,
    activityName,
    activityType,
    details: typeof p.details === "string" ? p.details : "",
    state: typeof p.state === "string" ? p.state : "",
    largeImage,
    largeText: typeof p.largeText === "string" ? p.largeText : activityName,
    smallImage,
    smallText,
    timeMode,
    backdateHours: Number.isFinite(p.backdateHours) ? Math.max(0, Number(p.backdateHours)) : 0,
    backdateMinutes: Number.isFinite(p.backdateMinutes)
      ? Math.min(59, Math.max(0, Number(p.backdateMinutes)))
      : 0,
    countdownMinutes: Number.isFinite(p.countdownMinutes)
      ? Math.max(1, Number(p.countdownMinutes))
      : 30,
    partyEnabled: Boolean(p.partyEnabled),
    partyCurrent: Number.isFinite(p.partyCurrent) ? Math.max(1, Number(p.partyCurrent)) : 1,
    partyMax: Number.isFinite(p.partyMax) ? Math.max(1, Number(p.partyMax)) : 4,
    buttonsEnabled: Boolean(p.buttonsEnabled),
    button1: {
      label: typeof p.button1?.label === "string" ? p.button1.label : "",
      url: typeof p.button1?.url === "string" ? p.button1.url : "",
    },
    button2Enabled: Boolean(p.button2Enabled),
    button2: {
      label: typeof p.button2?.label === "string" ? p.button2.label : "",
      url: typeof p.button2?.url === "string" ? p.button2.url : "",
    },
    dualMode: Boolean(p.dualMode),
    execName: typeof p.execName === "string" ? p.execName : undefined,
    dynamicProgressionEnabled:
      typeof p.dynamicProgressionEnabled === "boolean" ? p.dynamicProgressionEnabled : undefined,
    progressionSpeed: p.progressionSpeed === "realistic" ? "realistic" : "fast",
    autoRotateMaps: typeof p.autoRotateMaps === "boolean" ? p.autoRotateMaps : undefined,
    autoSyncRiot: typeof p.autoSyncRiot === "boolean" ? p.autoSyncRiot : undefined,
  };
}

export function loadVault(): LarpProfile[] {
  try {
    const stored = localStorage.getItem(STORAGE_VAULT_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        const migrated = parsed.map(migrateProfile).filter((p): p is LarpProfile => p !== null);
        if (migrated.length > 0) return migrated;
      }
    }
  } catch {
    // Fall back to curated presets.
  }
  return CURATED_PRESETS;
}

export function loadActiveProfile(): LarpProfile {
  try {
    const stored = localStorage.getItem(STORAGE_ACTIVE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed?.id === "gta-6-ps5" || parsed?.id === "gta-6-xbox") {
        return CURATED_PRESETS[0];
      }
      const migrated = migrateProfile(parsed);
      if (migrated) return migrated;
    }
  } catch {
    // Fall back to first curated preset.
  }
  return CURATED_PRESETS[0];
}

export function computeBroadcastTimestamps(
  profile: Pick<LarpProfile, "timeMode" | "backdateHours" | "backdateMinutes" | "countdownMinutes">,
  nowUnix: number = Math.floor(Date.now() / 1000)
): { start?: number; end?: number } {
  switch (profile.timeMode) {
    case "elapsed":
      return { start: nowUnix, end: undefined };
    case "backdated": {
      const offset = (profile.backdateHours || 0) * 3600 + (profile.backdateMinutes || 0) * 60;
      return { start: nowUnix - offset, end: undefined };
    }
    case "countdown": {
      const remaining = (profile.countdownMinutes || 30) * 60;
      return { start: undefined, end: nowUnix + remaining };
    }
    case "off":
    default:
      return { start: undefined, end: undefined };
  }
}

export interface LarpIpcPayload {
  clientId: string;
  name?: string;
  activityType: 0 | 2 | 3 | 5;
  statusDisplayType: number;
  platform?: LarpPlatform;
  details?: string;
  state?: string;
  largeImageKey?: string;
  largeImageText: string;
  smallImageKey?: string;
  smallImageText?: string;
  startTimestamp?: number;
  endTimestamp?: number;
  partyCurrent?: number;
  partyMax?: number;
  buttons?: LarpButton[];
  socketSlot?: number;
}

export function buildLarpPayload(
  profile: LarpProfile,
  options: {
    activeQuests?: GameEntry[];
    preferredSocketSlot?: number | null;
    nowUnix?: number;
  } = {}
): LarpIpcPayload {
  const currentPlat: LarpPlatform = profile.platform || "desktop";
  const activeQuests = options.activeQuests ?? [];

  const buttons: LarpButton[] = [];
  if (
    profile.buttonsEnabled &&
    profile.button1.label.trim() &&
    profile.button1.url.trim() &&
    isValidHttpsUrl(profile.button1.url)
  ) {
    buttons.push({ label: profile.button1.label.trim().slice(0, 32), url: profile.button1.url.trim() });
  }
  if (
    profile.buttonsEnabled &&
    profile.button2Enabled &&
    profile.button2.label.trim() &&
    profile.button2.url.trim() &&
    isValidHttpsUrl(profile.button2.url)
  ) {
    buttons.push({ label: profile.button2.label.trim().slice(0, 32), url: profile.button2.url.trim() });
  }

  const largeText = profile.activityName?.trim() || profile.largeText?.trim() || "LunarQuest";
  let smallImage = profile.smallImage?.trim() || undefined;
  let smallText = profile.smallText?.trim() || undefined;

  if (currentPlat !== "desktop") {
    if (!smallImage || smallImage === CONSOLE_PLATFORMS[currentPlat]?.badgeUrl) {
      smallImage = CONSOLE_PLATFORMS[currentPlat]?.badgeUrl;
      smallText = CONSOLE_PLATFORMS[currentPlat]?.badgeText;
    }
  } else if (smallImage && !smallText) {
    smallText = "Ranked";
  }

  if (smallImage && (smallImage.startsWith("data:") || smallImage.startsWith("blob:") || !isValidHttpsUrl(smallImage))) {
    smallImage = undefined;
  }
  let largeImage = profile.largeImage?.trim() || undefined;
  if (largeImage && (largeImage.startsWith("data:") || largeImage.startsWith("blob:") || !isValidHttpsUrl(largeImage))) {
    largeImage = undefined;
  }

  let resolvedAppId = profile.appId?.trim() || "";
  const currentName = profile.activityName?.trim() || "";
  let isCatalogMatched = false;

  const questMatch = activeQuests.find(
    (q) =>
      q.name.toLowerCase() === currentName.toLowerCase() ||
      (resolvedAppId && q.id === resolvedAppId)
  );
  if (questMatch) {
    resolvedAppId = questMatch.id;
    isCatalogMatched = true;
  } else if (
    currentName.toLowerCase().includes("grand theft auto vi") ||
    currentName.toLowerCase() === "gta vi" ||
    currentName.toLowerCase() === "gta 6"
  ) {
    resolvedAppId = GTA6_APP_ID;
    isCatalogMatched = true;
  } else if (resolvedAppId && resolvedAppId !== LEGACY_SPACE_MARINE_ID) {
    isCatalogMatched = true;
  }

  if (resolvedAppId === LEGACY_SPACE_MARINE_ID) {
    resolvedAppId = GTA6_APP_ID;
  }

  const timestamps = computeBroadcastTimestamps(profile, options.nowUnix);
  const isValorantApp =
    resolvedAppId === VALORANT_APP_ID || currentName.toUpperCase() === "VALORANT";
  const statusDisplayType = isValorantApp ? 2 : isCatalogMatched ? 0 : 2;

  return {
    clientId: resolvedAppId,
    name: currentName || undefined,
    activityType: profile.activityType,
    statusDisplayType,
    platform: currentPlat !== "desktop" ? currentPlat : undefined,
    details: profile.details?.trim() || undefined,
    state:
      profile.state?.trim() ||
      (currentPlat !== "desktop" ? CONSOLE_PLATFORMS[currentPlat]?.badgeText : undefined) ||
      undefined,
    largeImageKey: largeImage,
    largeImageText: largeText,
    smallImageKey: smallImage,
    smallImageText: smallText,
    startTimestamp: timestamps.start,
    endTimestamp: timestamps.end,
    partyCurrent: profile.partyEnabled ? profile.partyCurrent : undefined,
    partyMax: profile.partyEnabled ? profile.partyMax : undefined,
    buttons: buttons.length > 0 ? buttons : undefined,
    socketSlot: options.preferredSocketSlot ?? undefined,
  };
}

/** Deterministic fingerprint of broadcastable fields for Live Synced vs Unsaved changes detection. */
export function profileFingerprint(profile: LarpProfile): string {
  return JSON.stringify({
    platform: profile.platform || "desktop",
    appId: profile.appId || "",
    activityName: profile.activityName || "",
    activityType: profile.activityType,
    details: profile.details || "",
    state: profile.state || "",
    largeImage: profile.largeImage || "",
    largeText: profile.largeText || "",
    smallImage: profile.smallImage || "",
    smallText: profile.smallText || "",
    timeMode: profile.timeMode,
    backdateHours: profile.backdateHours,
    backdateMinutes: profile.backdateMinutes,
    countdownMinutes: profile.countdownMinutes,
    partyEnabled: profile.partyEnabled,
    partyCurrent: profile.partyCurrent,
    partyMax: profile.partyMax,
    buttonsEnabled: profile.buttonsEnabled,
    button1: profile.button1,
    button2Enabled: profile.button2Enabled,
    button2: profile.button2,
  });
}

export function activityHeaderLabelFor(profile: Pick<LarpProfile, "activityType" | "platform">): string {
  let action = "Playing";
  if (profile.activityType === 2) action = "Listening to";
  else if (profile.activityType === 3) action = "Watching";
  else if (profile.activityType === 5) action = "Competing in";
  const plat: LarpPlatform = profile.platform || "desktop";
  if (plat === "desktop") return action;
  return `${action} on ${CONSOLE_PLATFORMS[plat]?.presenceLabel || "PlayStation"}`;
}
