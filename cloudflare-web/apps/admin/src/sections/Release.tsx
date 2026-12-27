import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, post } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Button, Panel, Pill, Segmented, Toggle } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import type { ConfigShape, ReleaseShape } from "@/api/types";

type RolloutPct = "0" | "10" | "25" | "50" | "100";

export default function Release() {
  const { toast } = useApp();
  const queryClient = useQueryClient();
  const release = useQuery({ queryKey: ["release"], queryFn: () => api<ReleaseShape>("/api/admin/release") });
  const config = useQuery({
    queryKey: ["config"],
    queryFn: () => api<{ config: ConfigShape; runtimeConfig?: unknown }>("/api/admin/config"),
  });

  const [appVersion, setAppVersion] = useState("");
  const [installerVersion, setInstallerVersion] = useState("");
  const [channel, setChannel] = useState<"stable" | "beta">("stable");
  const [betaRollout, setBetaRollout] = useState<RolloutPct>("0");
  const [stableRollout, setStableRollout] = useState<RolloutPct>("100");
  const [pendingPromote, setPendingPromote] = useState<string | null>(null);
  const [runtimeJson, setRuntimeJson] = useState("");
  const [runtimeError, setRuntimeError] = useState("");
  const [blockedAppIds, setBlockedAppIds] = useState("");
  const [complianceNotice, setComplianceNotice] = useState("");

  useEffect(() => {
    if (release.data) {
      setAppVersion(release.data.appVersion);
      setInstallerVersion(release.data.installerVersion);
      setChannel(release.data.channel === "beta" ? "beta" : "stable");
      setStableRollout(String(release.data.channels?.stable.rolloutPct ?? 100) as RolloutPct);
      setBetaRollout(String(release.data.channels?.beta.rolloutPct ?? 0) as RolloutPct);
    }
  }, [release.data]);

  useEffect(() => {
    if (config.data?.runtimeConfig) {
      setRuntimeJson(JSON.stringify(config.data.runtimeConfig, null, 2));
    }
    if (config.data?.config) {
      setBlockedAppIds((config.data.config.blockedAppIds ?? []).join(", "));
      setComplianceNotice(config.data.config.complianceNotice ?? "");
    }
  }, [config.data]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["release"] });
    void queryClient.invalidateQueries({ queryKey: ["overview"] });
    void queryClient.invalidateQueries({ queryKey: ["config"] });
  };

  const save = useMutation({
    mutationFn: (override?: { appVersion: string; installerVersion: string; channel: "stable" | "beta" }) =>
      post<ReleaseShape>("/api/admin/release", {
        appVersion: override?.appVersion ?? appVersion,
        installerVersion: override?.installerVersion ?? installerVersion,
        channel: override?.channel ?? channel,
        syncStableFeed: true,
      }),
    onSuccess: () => {
      toast("Version config and D1 updater feed synced.", "ok");
      invalidate();
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Save failed.", "danger"),
  });

  const rollout = useMutation({
    mutationFn: ({ target, pct }: { target: "stable" | "beta"; pct: number }) =>
      post("/api/admin/release/rollout", { channel: target, pct }),
    onSuccess: (_p, vars) => {
      toast(`${vars.target} rollout set to ${vars.pct}%.`, "ok");
      invalidate();
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Rollout update failed.", "danger"),
  });

  const halt = useMutation({
    mutationFn: (target: "stable" | "beta") => post("/api/admin/release/halt", { channel: target }),
    onSuccess: (_p, target) => {
      toast(`${target} rollout halted at 0%.`, "ok");
      if (target === "stable") setStableRollout("0");
      else setBetaRollout("0");
      setPendingPromote(null);
      invalidate();
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Halt failed.", "danger"),
  });

  const promote = useMutation({
    mutationFn: ({ version, pct }: { version: string; pct: number }) =>
      post<{ version?: string }>("/api/admin/release/promote", { version, confirm: version, rollout: pct }),
    onSuccess: (payload) => {
      toast(`v${payload?.version ?? "release"} promoted to stable.`, "ok");
      setPendingPromote(null);
      invalidate();
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Promotion failed.", "danger"),
  });

  const saveRuntime = useMutation({
    mutationFn: (runtimeConfig: unknown) => post("/api/admin/runtime-config", { runtimeConfig }),
    onSuccess: () => {
      toast("Runtime config published.", "ok");
      setRuntimeError("");
      invalidate();
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Runtime config update failed.";
      setRuntimeError(msg);
      toast(msg, "danger");
    },
  });

  const saveConfigPatch = useMutation({
    mutationFn: (patch: Record<string, unknown>) => post("/api/admin/config", patch),
    onSuccess: () => {
      toast("Compliance / kill-switch updated.", "ok");
      invalidate();
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Update failed.", "danger"),
  });

  const versionPattern = /^\d+\.\d+\.\d+$/;
  const valid = versionPattern.test(appVersion) && versionPattern.test(installerVersion);
  const stableChannel = release.data?.channels?.stable;
  const betaChannel = release.data?.channels?.beta;
  const liveManifest = release.data?.liveManifestVersion || "";
  const mismatch =
    Boolean(liveManifest) &&
    (liveManifest !== stableChannel?.version || liveManifest !== release.data?.appVersion);

  const rolloutOptions: Array<{ value: RolloutPct; label: string }> = [
    { value: "0", label: "0%" },
    { value: "10", label: "10%" },
    { value: "25", label: "25%" },
    { value: "50", label: "50%" },
    { value: "100", label: "100%" },
  ];

  return (
    <SectionState query={release}>
      <SectionHeader
        kicker="Releases & Updater"
        title="Version Surfaces & Compliance"
        description="Sync D1 stable_version with /releases/latest.json, manage rollout percentages, runtime config, and compliance controls."
      />

      {mismatch && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warn/40 bg-warn/10 px-4 py-3">
          <div className="font-mono text-[12px] text-warn">
            Manifest mismatch: live CDN is <strong>v{liveManifest}</strong>, D1 stable_version is{" "}
            <strong>v{stableChannel?.version || "—"}</strong>, app_version is{" "}
            <strong>v{release.data?.appVersion || "—"}</strong>.
          </div>
          <Button
            small
            variant="primary"
            disabled={save.isPending}
            onClick={() => save.mutate({ appVersion: liveManifest, installerVersion: liveManifest, channel: "stable" })}
          >
            Sync D1 to v{liveManifest}
          </Button>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <Panel
          label="Version Control"
          title="Release Surfaces"
          actions={
            <Button small variant="ghost" onClick={() => window.open("https://lunarquest.pages.dev/downloads", "_blank", "noopener")}>
              Downloads ↗
            </Button>
          }
        >
          <div className="space-y-4 p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="micro-label mb-1 block">Desktop App Version</span>
                <input
                  value={appVersion}
                  onChange={(e) => setAppVersion(e.target.value)}
                  className="w-full rounded-md border border-line-2 bg-void/60 px-3 py-2 font-mono text-[13px] outline-none focus:border-ion/50"
                />
              </label>
              <label className="block">
                <span className="micro-label mb-1 block">Installer Build Version</span>
                <input
                  value={installerVersion}
                  onChange={(e) => setInstallerVersion(e.target.value)}
                  className="w-full rounded-md border border-line-2 bg-void/60 px-3 py-2 font-mono text-[13px] outline-none focus:border-ion/50"
                />
              </label>
            </div>
            <div>
              <span className="micro-label mb-1.5 block">Active Channel</span>
              <Segmented
                value={channel}
                onChange={setChannel}
                options={[
                  { value: "stable", label: "Stable" },
                  { value: "beta", label: "Beta" },
                ]}
              />
            </div>
            <div className="flex items-center gap-3 border-t border-line pt-4">
              <Button variant="primary" disabled={!valid || save.isPending} onClick={() => save.mutate(undefined)}>
                Save & Sync Updater Feed
              </Button>
              {!valid && <span className="text-[11px] text-warn">Must match X.Y.Z</span>}
            </div>
          </div>
        </Panel>

        <Panel label="Live Comparison" title="Updater Sources">
          <div className="grid grid-cols-2 gap-px bg-line">
            {[
              ["Live CDN Manifest", liveManifest ? `v${liveManifest}` : "—"],
              ["D1 stable_version", stableChannel?.version ? `v${stableChannel.version}` : "—"],
              ["system_state app", release.data?.appVersion ? `v${release.data.appVersion}` : "—"],
              ["Beta Feed", betaChannel?.version ? `v${betaChannel.version}` : "none"],
            ].map(([label, val]) => (
              <div key={label} className="bg-panel px-4 py-3.5">
                <div className="micro-label mb-1">{label}</div>
                <div className="font-mono text-[15px] font-semibold text-ink">{val}</div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <Panel className="mt-4" label="Rollout Control" title="Stable & Beta Rollout (0–100%)">
        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-4">
            <span className="micro-label w-28">Stable rollout</span>
            <Segmented
              size="sm"
              value={stableRollout}
              onChange={(value) => {
                setStableRollout(value);
                rollout.mutate({ target: "stable", pct: Number(value) });
              }}
              options={rolloutOptions}
            />
            <Button small variant="danger-ghost" disabled={halt.isPending} onClick={() => halt.mutate("stable")}>
              Halt Stable
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <span className="micro-label w-28">Beta rollout</span>
            <Segmented
              size="sm"
              value={betaRollout}
              onChange={(value) => {
                setBetaRollout(value);
                rollout.mutate({ target: "beta", pct: Number(value) });
              }}
              options={rolloutOptions}
            />
            <Button small variant="danger-ghost" disabled={halt.isPending} onClick={() => halt.mutate("beta")}>
              Halt Beta
            </Button>
          </div>
          {betaChannel?.version && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
              {pendingPromote === betaChannel.version ? (
                <>
                  <Button
                    small
                    variant="primary"
                    disabled={promote.isPending}
                    onClick={() =>
                      promote.mutate({
                        version: betaChannel.version,
                        pct: [10, 25, 50, 100].includes(Number(stableRollout)) ? Number(stableRollout) : 100,
                      })
                    }
                  >
                    Confirm promote v{betaChannel.version} → stable
                  </Button>
                  <Button small variant="ghost" onClick={() => setPendingPromote(null)}>Cancel</Button>
                </>
              ) : (
                <Button small variant="primary" onClick={() => setPendingPromote(betaChannel.version)}>
                  Promote v{betaChannel.version} → stable
                </Button>
              )}
              <span className="font-mono text-[10.5px] text-faint">
                {betaChannel.deviceCount} devices · {betaChannel.openBugs} open bugs
              </span>
            </div>
          )}
        </div>
      </Panel>

      <Panel className="mt-4" label="Compliance & Safety" title="Kill Switches & Blocked App IDs">
        <div className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["Pause telemetry", "pauseIngestion", Boolean(config.data?.config.pauseIngestion)],
              ["Pause support", "pauseSupport", Boolean(config.data?.config.pauseSupport)],
              ["Disable uploads", "disableSupportUploads", Boolean(config.data?.config.disableSupportUploads)],
              ["Strict auto-shadowban", "strictAutoShadowban", Boolean(config.data?.config.strictAutoShadowban)],
              ["Emergency IPC override", "emergencyIpcOverride", Boolean(config.data?.config.emergencyIpcOverride)],
            ].map(([label, key, checked]) => (
              <div key={String(key)} className="flex items-center justify-between rounded-md border border-line bg-void/40 px-3.5 py-2.5">
                <span className="text-[12.5px] text-ink-2">{String(label)}</span>
                <Toggle checked={Boolean(checked)} onChange={(val) => saveConfigPatch.mutate({ [String(key)]: val })} />
              </div>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="micro-label mb-1 block">Blocked App IDs (comma-separated)</span>
              <input
                value={blockedAppIds}
                onChange={(e) => setBlockedAppIds(e.target.value)}
                placeholder="123456789012345678, …"
                className="w-full rounded-md border border-line-2 bg-void/60 px-3 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-ion/50"
              />
            </label>
            <label className="block">
              <span className="micro-label mb-1 block">Compliance Notice</span>
              <input
                value={complianceNotice}
                onChange={(e) => setComplianceNotice(e.target.value)}
                placeholder="Optional notice displayed to clients"
                className="w-full rounded-md border border-line-2 bg-void/60 px-3 py-1.5 text-[12.5px] text-ink outline-none focus:border-ion/50"
              />
            </label>
          </div>
          <Button
            small
            variant="primary"
            onClick={() =>
              saveConfigPatch.mutate({
                blockedAppIds: blockedAppIds.split(",").map((s) => s.trim()).filter(Boolean),
                complianceNotice,
              })
            }
          >
            Save Compliance Settings
          </Button>
        </div>
      </Panel>

      <Panel className="mt-4" label="Runtime Config" title="Remote JSON Override">
        <div className="space-y-3 p-5">
          <textarea
            value={runtimeJson}
            onChange={(e) => setRuntimeJson(e.target.value)}
            spellCheck={false}
            rows={10}
            className="w-full resize-y rounded-lg border border-line-2 bg-void/70 p-3 font-mono text-[11.5px] leading-5 text-ink outline-none focus:border-ion/50"
          />
          {runtimeError && <p className="text-[11px] text-danger">{runtimeError}</p>}
          <Button
            small
            variant="primary"
            disabled={saveRuntime.isPending}
            onClick={() => {
              try {
                const parsed = JSON.parse(runtimeJson);
                setRuntimeError("");
                saveRuntime.mutate(parsed);
              } catch (err) {
                setRuntimeError(err instanceof Error ? err.message : "Invalid JSON.");
              }
            }}
          >
            {saveRuntime.isPending ? "Publishing…" : "Publish Runtime Config"}
          </Button>
        </div>
      </Panel>
    </SectionState>
  );
}
