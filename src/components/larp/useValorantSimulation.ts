import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { LarpProfile } from "../../types";
import { isValorantProfile, VALORANT_MAP_OPTIONS } from "../../lib/larp";

export interface ValorantLiveStateResult {
  isRunning: boolean;
  sessionState: string;
  partyState: string;
  queueId?: string;
  mapName?: string;
  mapSplash?: string;
  allyScore?: number;
  enemyScore?: number;
  partySize: number;
  maxPartySize: number;
  recommendedTopLine: string;
  recommendedBottomLine: string;
  recommendedLargeImage: string;
  recommendedSmallImage: string;
  recommendedSmallText: string;
  lockfilePath?: string;
}

export interface DynamicSimState {
  phase: "queue" | "agent_select" | "ingame" | "postgame";
  mapIndex: number;
  round: number;
  allyScore: number;
  enemyScore: number;
  secondsInPhase: number;
}

interface UseValorantSimulationOptions {
  current: LarpProfile;
  isLiveConnected: boolean;
  onPatch: (patch: Partial<LarpProfile>, shouldBroadcast: boolean) => void;
  showToast: (message: string, type?: "success" | "error" | "info") => void;
}

/**
 * Ref-backed simulation and Riot lockfile polling hook.
 * Avoids stale closures and never triggers IPC side effects inside React setState updaters.
 */
export function useValorantSimulation({
  current,
  isLiveConnected,
  onPatch,
  showToast,
}: UseValorantSimulationOptions) {
  const [simState, setSimState] = useState<DynamicSimState>({
    phase: "ingame",
    mapIndex: 0,
    round: 1,
    allyScore: 0,
    enemyScore: 0,
    secondsInPhase: 0,
  });
  const [isSyncing, setIsSyncing] = useState(false);
  const [lockfileInfo, setLockfileInfo] = useState<string | null>(null);

  const currentRef = useRef(current);
  const simRef = useRef(simState);
  const liveRef = useRef(isLiveConnected);
  const onPatchRef = useRef(onPatch);

  useEffect(() => {
    currentRef.current = current;
  }, [current]);
  useEffect(() => {
    simRef.current = simState;
  }, [simState]);
  useEffect(() => {
    liveRef.current = isLiveConnected;
  }, [isLiveConnected]);
  useEffect(() => {
    onPatchRef.current = onPatch;
  }, [onPatch]);

  const advanceSimulationStep = useCallback((forceNext = false) => {
    const profile = currentRef.current;
    const prev = simRef.current;
    const secondsPerRound = profile.progressionSpeed === "realistic" ? 95 : 18;
    const nextSeconds = prev.secondsInPhase + 1;

    if (!forceNext && nextSeconds < secondsPerRound) {
      const updated = { ...prev, secondsInPhase: nextSeconds };
      simRef.current = updated;
      setSimState(updated);
      return;
    }

    let { phase, mapIndex, round, allyScore, enemyScore } = prev;
    let newDetails = profile.details;
    let newState = profile.state;
    let newLargeImage = profile.largeImage;
    let newLargeText = profile.largeText;

    if (phase === "queue") {
      phase = "agent_select";
      const mapName = VALORANT_MAP_OPTIONS[mapIndex % VALORANT_MAP_OPTIONS.length].name;
      newDetails = `Competitive — ${mapName}`;
      newState = "Agent Select · Locking In";
    } else if (phase === "agent_select") {
      phase = "ingame";
      round = 1;
      allyScore = Math.random() > 0.4 ? 1 : 0;
      enemyScore = allyScore === 1 ? 0 : 1;
      const mapName = VALORANT_MAP_OPTIONS[mapIndex % VALORANT_MAP_OPTIONS.length].name;
      newDetails = `Competitive — ${mapName}`;
      newState = `In Match · Round 1 (${allyScore} - ${enemyScore})`;
    } else if (phase === "ingame") {
      round += 1;
      if (Math.random() > 0.45) allyScore += 1;
      else enemyScore += 1;

      const mapName = VALORANT_MAP_OPTIONS[mapIndex % VALORANT_MAP_OPTIONS.length].name;
      newDetails = `Competitive — ${mapName}`;

      const isOvertime = allyScore >= 12 && enemyScore >= 12;
      const isMatchPoint =
        (allyScore === 12 || enemyScore === 12) && Math.abs(allyScore - enemyScore) >= 1;
      const isMatchWon =
        (allyScore >= 13 || enemyScore >= 13) && Math.abs(allyScore - enemyScore) >= 2;

      if (isMatchWon || round > 28) {
        phase = "postgame";
        const outcome = allyScore > enemyScore ? "Victory" : "Defeat";
        newState = `Match Finished · ${outcome} (${allyScore} - ${enemyScore})`;
      } else if (isOvertime) {
        newState = `In Match · Overtime (${allyScore} - ${enemyScore})`;
      } else if (isMatchPoint) {
        newState = `In Match · Match Point (${allyScore} - ${enemyScore})`;
      } else {
        newState = `In Match · Round ${round} (${allyScore} - ${enemyScore})`;
      }
    } else {
      phase = "queue";
      mapIndex = (mapIndex + 1) % VALORANT_MAP_OPTIONS.length;
      round = 1;
      allyScore = 0;
      enemyScore = 0;

      if (profile.autoRotateMaps !== false) {
        const nextMap = VALORANT_MAP_OPTIONS[mapIndex];
        newLargeImage = nextMap.splash;
        newLargeText = nextMap.name;
        newDetails = "Competitive — Queueing";
        newState = "In Queue · Finding Match";
      } else {
        newDetails = "Competitive — Matchmaking";
        newState = "Queueing (01:15)";
      }
    }

    const nextSim: DynamicSimState = {
      phase,
      mapIndex,
      round,
      allyScore,
      enemyScore,
      secondsInPhase: 0,
    };
    simRef.current = nextSim;
    setSimState(nextSim);

    const changed =
      profile.details !== newDetails ||
      profile.state !== newState ||
      profile.largeImage !== newLargeImage ||
      profile.largeText !== newLargeText;

    if (changed) {
      onPatchRef.current(
        {
          details: newDetails,
          state: newState,
          largeImage: newLargeImage,
          largeText: newLargeText,
        },
        liveRef.current
      );
    }
  }, []);

  const isValorant = isValorantProfile(current);
  const simActive = isValorant && Boolean(current.dynamicProgressionEnabled);
  const pollActive = isValorant && Boolean(current.autoSyncRiot);

  useEffect(() => {
    if (!simActive && !pollActive) return;

    const timer = window.setInterval(async () => {
      if (pollActive) {
        try {
          const live = await invoke<ValorantLiveStateResult>("get_valorant_live_state");
          if (live.isRunning) {
            const p = currentRef.current;
            const changed =
              p.details !== live.recommendedTopLine ||
              p.state !== live.recommendedBottomLine ||
              p.largeImage !== live.recommendedLargeImage;
            if (changed) {
              onPatchRef.current(
                {
                  details: live.recommendedTopLine,
                  state: live.recommendedBottomLine,
                  largeImage: live.recommendedLargeImage,
                  largeText: live.mapName || "VALORANT",
                  smallImage: live.recommendedSmallImage,
                  smallText: live.recommendedSmallText,
                  partyCurrent: live.partySize,
                  partyMax: live.maxPartySize,
                },
                liveRef.current
              );
            }
            setLockfileInfo(
              live.lockfilePath ? `Syncing Live: ${live.sessionState}` : "Live client linked"
            );
            return;
          }
          setLockfileInfo("Live client idle · Running simulation");
        } catch {
          // Ignore transient lockfile read errors.
        }
      }

      if (simActive) {
        advanceSimulationStep(false);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [simActive, pollActive, advanceSimulationStep]);

  const syncOnce = useCallback(async () => {
    setIsSyncing(true);
    try {
      const live = await invoke<ValorantLiveStateResult>("get_valorant_live_state");
      if (live.isRunning) {
        onPatchRef.current(
          {
            activityName: "VALORANT",
            appId: "700136079562375258",
            details: live.recommendedTopLine,
            state: live.recommendedBottomLine,
            largeImage: live.recommendedLargeImage,
            largeText: live.mapName || "VALORANT",
            smallImage: live.recommendedSmallImage,
            smallText: live.recommendedSmallText,
            partyEnabled: true,
            partyCurrent: live.partySize,
            partyMax: live.maxPartySize,
          },
          false
        );
        setLockfileInfo(live.lockfilePath ? `Connected: ${live.sessionState}` : "Live client linked");
        showToast(`Synced live Valorant state (${live.sessionState}).`, "success");
      } else {
        setLockfileInfo("Valorant not detected locally");
        showToast("Riot Client / Valorant is not running. Use the presets or simulation.", "info");
      }
    } catch (err) {
      setLockfileInfo(null);
      showToast(`Riot sync error: ${String(err)}`, "error");
    } finally {
      setIsSyncing(false);
    }
  }, [showToast]);

  return {
    simState,
    isSyncing,
    lockfileInfo,
    advanceSimulationStep,
    syncOnce,
  };
}
