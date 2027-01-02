import { useSyncExternalStore } from "react";

export type ConnectionMode = "online" | "offline";

export const CONNECTION_MODE_STORAGE_KEY = "lunarquest_connection_mode_v1";
export const CONNECTION_MODE_CHOSEN_KEY = "lunarquest_connection_mode_chosen_v1";

const listeners = new Set<() => void>();

function normalize(value: unknown): ConnectionMode {
  return value === "offline" ? "offline" : "online";
}

function readStoredMode(): ConnectionMode {
  try {
    return normalize(localStorage.getItem(CONNECTION_MODE_STORAGE_KEY));
  } catch {
    return "online";
  }
}

let cachedMode: ConnectionMode = readStoredMode();

export function getConnectionMode(): ConnectionMode {
  return cachedMode;
}

export function isOfflineMode(): boolean {
  return cachedMode === "offline";
}

export function isOnlineMode(): boolean {
  return cachedMode === "online";
}

export function hasChosenConnectionMode(): boolean {
  try {
    return localStorage.getItem(CONNECTION_MODE_CHOSEN_KEY) === "true";
  } catch {
    return false;
  }
}

export function setConnectionMode(mode: ConnectionMode, markChosen = true): ConnectionMode {
  const next = normalize(mode);
  cachedMode = next;
  try {
    localStorage.setItem(CONNECTION_MODE_STORAGE_KEY, next);
    if (markChosen) {
      localStorage.setItem(CONNECTION_MODE_CHOSEN_KEY, "true");
    }
  } catch {
    // Storage may be unavailable; in-memory mode still updates immediately.
  }

  // Keep native settings store in sync so Rust persists the preference cleanly.
  import("@tauri-apps/api/core")
    .then(({ invoke }) => {
      invoke<Record<string, unknown>>("get_app_settings")
        .then((current) => {
          if (current && current.connectionMode !== next) {
            return invoke("save_app_settings", {
              settings: { ...current, connectionMode: next },
            });
          }
          return undefined;
        })
        .catch(() => undefined);
    })
    .catch(() => undefined);

  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  });
  return next;
}

export function hydrateConnectionModeFromSettings(settingsMode: unknown): ConnectionMode {
  if (settingsMode !== "online" && settingsMode !== "offline") {
    return cachedMode;
  }
  if (settingsMode === cachedMode) return cachedMode;
  cachedMode = settingsMode;
  try {
    localStorage.setItem(CONNECTION_MODE_STORAGE_KEY, settingsMode);
  } catch {
    // ignore
  }
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // ignore
    }
  });
  return cachedMode;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useConnectionMode(): ConnectionMode {
  return useSyncExternalStore(subscribe, getConnectionMode, () => "online");
}
