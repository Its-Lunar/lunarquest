import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, post } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Button, Empty, Panel, Pill, Segmented, Toggle } from "@/components/ui";
import { SpotlightCard } from "@/components/motion";
import { AdminVelocityMarquee } from "@/components/spatial/AdminVelocityMarquee";
import { useApp } from "@/hooks/useApp";
import type { GitHubTelemetryResponse, OverviewResponse, SupportRow } from "@/api/types";

const nf = new Intl.NumberFormat("en-US");
const fmt = (value: unknown) => nf.format(Number(value) || 0);

function relDate(iso?: string | null) {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function Overview({
  onNavigate,
}: {
  onNavigate: (
    section: "economy" | "diagnostics" | "members" | "abuse" | "audit" | "support" | "catalog" | "release"
  ) => void;
}) {
  const { toast, confirm } = useApp();
  const [days, setDays] = useState<"14" | "30" | "90">("14");
  const [showQuests, setShowQuests] = useState(true);
  const [showOrbs, setShowOrbs] = useState(true);
  const [showJoined, setShowJoined] = useState(false);

  const overview = useQuery({
    queryKey: ["overview", days],
    queryFn: () => api<OverviewResponse>(`/api/admin/overview?days=${days}`),
    refetchInterval: 45_000,
  });

  const github = useQuery({
    queryKey: ["github-telemetry"],
    queryFn: () => api<GitHubTelemetryResponse>("/api/admin/github"),
    refetchInterval: 120_000,
  });

  const support = useQuery({
    queryKey: ["support", "open-preview"],
    queryFn: () => api<{ requests: SupportRow[] }>("/api/admin/support?status=open&limit=5"),
  });

  const config = useMutation({
    mutationFn: (patch: Record<string, unknown>) =>
      post<{ config: OverviewResponse["config"] }>("/api/admin/config", patch),
    onSuccess: () => {
      toast("Saved.", "ok");
      void overview.refetch();
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Update failed.", "danger"),
  });

  const data = overview.data;
  const users = data?.users;
  const orbs = data?.orbs;
  const quests = data?.quests;
  const cfg = data?.config;
  const degraded = data?.degraded ?? [];
  const deadTotal = (users?.inactive30to60 ?? 0) + (users?.inactive60to90 ?? 0) + (users?.dead90Plus ?? 0);

  const platforms = data?.platforms ?? { macos: 0, windows: 0, linux: 0, other: 0 };
  const platformTotal = Math.max(1, platforms.macos + platforms.windows + platforms.linux + platforms.other);
  const versions = data?.versions ?? [];
  const versionTotal = Math.max(1, versions.reduce((acc, v) => acc + v.count, 0));

  return (
    <SectionState query={overview}>
      <SectionHeader
        kicker="Overview"
        title="LunarQuest Telemetry"
        description="Live users, dead/inactive cohorts, total Orbs, quests, diagnostics, and GitHub activity."
      >
        <Segmented
          size="sm"
          value={days}
          onChange={setDays}
          options={[
            { value: "14", label: "14d" },
            { value: "30", label: "30d" },
            { value: "90", label: "90d" },
          ]}
        />
        <Pill tone={data?.latencyMs && data.latencyMs > 400 ? "warn" : "ok"}>
          Batch {data?.latencyMs ?? "—"} ms
        </Pill>
      </SectionHeader>

      {degraded.length > 0 && (
        <div className="mb-4 rounded-lg border border-warn/40 bg-warn/10 px-4 py-2.5 font-mono text-[11.5px] text-warn">
          Degraded D1 queries: {degraded.join(", ")} — partial numbers shown.
        </div>
      )}

      {/* Live Scroll-Velocity Telemetry Ticker */}
      <AdminVelocityMarquee
        items={[
          `USERS ${fmt(users?.total ?? data?.stats.totalMembers ?? 0)}`,
          `ACTIVE 24H ${fmt(users?.active24h ?? data?.stats.activeDevices24h ?? 0)}`,
          `LIVE NOW ${fmt(users?.active5m ?? 0)}`,
          `TOTAL ORBS ${fmt(orbs?.total ?? data?.stats.totalOrbs ?? 0)}`,
          `QUESTS ${fmt(quests?.total ?? data?.stats.totalQuests ?? 0)}`,
          `ACTIVE CAMPAIGNS ${fmt(data?.counts.liveCampaigns ?? 0)}/${fmt(data?.counts.campaigns ?? 0)}`,
          `OPEN TICKETS ${fmt(data?.counts.openSupport ?? 0)}`,
          `BATCH ${data?.latencyMs ?? "—"} MS`,
        ]}
      />

      {/* Primary KPI Grid: Users (Total / Active / Dead), Orbs, Quests, Support, GitHub */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line/80 backdrop-blur-md md:grid-cols-4">
        <MetricCell
          label="Total Users"
          value={fmt(users?.total ?? data?.stats.totalMembers ?? 0)}
          sub={`${fmt(users?.desktop ?? 0)} desktop · ${fmt(users?.extension ?? 0)} ext`}
          onClick={() => onNavigate("members")}
        />
        <MetricCell
          label="Active Users"
          value={fmt(users?.active24h ?? data?.stats.activeDevices24h ?? 0)}
          sub={`${fmt(users?.active5m ?? 0)} live · ${fmt(users?.active7d ?? 0)} in 7d · ${fmt(users?.active30d ?? 0)} in 30d`}
          tone="ok"
          onClick={() => onNavigate("members")}
        />
        <MetricCell
          label="Dead / Inactive (30d+)"
          value={fmt(deadTotal)}
          sub={`${fmt(users?.inactive30to60 ?? 0)} 30–60d · ${fmt(users?.inactive60to90 ?? 0)} 60–90d · ${fmt(users?.dead90Plus ?? 0)} 90d+ (sum ${fmt((users?.active30d ?? 0) + deadTotal)}/${fmt(users?.total ?? 0)})`}
          tone={deadTotal > 0 ? "warn" : undefined}
          onClick={() => onNavigate("members")}
        />
        <MetricCell
          label="Never Completed"
          value={fmt(users?.neverCompleted ?? 0)}
          sub={`${fmt(users?.banned ?? 0)} banned · ${fmt(users?.quarantined ?? 0)} quarantined`}
          onClick={() => onNavigate("members")}
        />
        <MetricCell
          label="Total Orbs"
          value={fmt(orbs?.total ?? data?.stats.totalOrbs ?? 0)}
          sub={`+${fmt(orbs?.last24h ?? 0)} 24h · +${fmt(orbs?.last7d ?? 0)} 7d · +${fmt(orbs?.last30d ?? 0)} 30d`}
          tone="info"
          onClick={() => onNavigate("economy")}
        />
        <MetricCell
          label="Orb Users"
          value={fmt(orbs?.orbUsers ?? 0)}
          sub={`avg ${fmt(orbs?.avgPerOrbUser ?? 0)} · med ${fmt(orbs?.medianPerOrbUser ?? 0)} · max ${fmt(orbs?.maxUser ?? 0)}`}
          onClick={() => onNavigate("economy")}
        />
        <MetricCell
          label="Quests Completed"
          value={fmt(quests?.total ?? data?.stats.totalQuests ?? 0)}
          sub={`${fmt(quests?.last24h ?? 0)} 24h · ${fmt(quests?.totalHours ?? 0)}h emulated`}
          onClick={() => onNavigate("economy")}
        />
        <MetricCell
          label="Support / GitHub"
          value={fmt(data?.counts.openSupport ?? 0)}
          sub={
            github.data?.status && github.data.status !== "ok"
              ? `open tickets · GitHub ${github.data.status.replace("_", " ")}`
              : `open · ${fmt(github.data?.repo.openIssues ?? 0)} issues · ${fmt(github.data?.repo.forks ?? 0)} forks · ${fmt(github.data?.repo.stars ?? 0)} ★`
          }
          tone={(data?.counts.openSupport ?? 0) > 0 ? "warn" : undefined}
          onClick={() => onNavigate("support")}
        />
      </div>

      {/* Activity Trend + Controls */}
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.45fr_1fr]">
        <Panel label={`Trend (${days}d)`} title="Quests, Orbs & New Users">
          <div className="relative h-60 p-3 pr-5">
            {(data?.trends ?? []).every((t) => t.quests === 0 && t.orbs === 0 && t.joined === 0) && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                <span className="rounded-full border border-line-2 bg-base/90 px-3 py-1 font-mono text-[10.5px] text-mute backdrop-blur">
                  No completions in last {days}d · {fmt(data?.counts.events ?? 0)} all-time event{(data?.counts.events ?? 0) === 1 ? "" : "s"}
                </span>
              </div>
            )}
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.trends ?? []} margin={{ top: 8, right: 14, left: -10, bottom: 0 }}>
                <CartesianGrid stroke="#22262f" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fill: "#676f80", fontSize: 10, fontFamily: "JetBrains Mono" }}
                  tickFormatter={(value: string) => value.slice(5)}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#676f80", fontSize: 10, fontFamily: "JetBrains Mono" }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip content={<ChartTip />} />
                {showQuests && <Line type="monotone" dataKey="quests" name="Quests" stroke="#7c5cff" strokeWidth={2} dot={false} />}
                {showOrbs && <Line type="monotone" dataKey="orbs" name="Orbs" stroke="#00f0ff" strokeWidth={1.6} dot={false} />}
                {showJoined && <Line type="monotone" dataKey="joined" name="New Users" stroke="#eab308" strokeWidth={1.5} dot={false} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-4 border-t border-line px-5 py-2.5 font-mono text-[11px] text-mute">
            <button type="button" onClick={() => setShowQuests((p) => !p)} className={showQuests ? "text-ion" : "opacity-40"}>● Quests</button>
            <button type="button" onClick={() => setShowOrbs((p) => !p)} className={showOrbs ? "text-ok" : "opacity-40"}>● Orbs</button>
            <button type="button" onClick={() => setShowJoined((p) => !p)} className={showJoined ? "text-warn" : "opacity-40"}>● New Users</button>
          </div>
        </Panel>

        <Panel label="Settings" title="Quick Controls" actions={<Button small variant="ghost" onClick={() => onNavigate("diagnostics")}>Diagnostics →</Button>}>
          <div className="divide-y divide-line">
            <SwitchRow
              label="Pause telemetry"
              description="Stop incoming quest & heartbeat logs"
              checked={Boolean(cfg?.pauseIngestion)}
              onChange={(value) => config.mutate({ pauseIngestion: value })}
            />
            <SwitchRow
              label="Pause support"
              description="Disable new support tickets"
              checked={Boolean(cfg?.pauseSupport)}
              onChange={(value) => config.mutate({ pauseSupport: value })}
            />
            <SwitchRow
              label="Strict auto-ban"
              description="Auto-shadowban flagged anomalies"
              checked={Boolean(cfg?.strictAutoShadowban)}
              onChange={(value) => config.mutate({ strictAutoShadowban: value })}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-2.5 font-mono text-[10.5px] text-mute">
            <span>
              Flagged {fmt(users?.flagged ?? 0)} · Open Flags {fmt(data?.counts.openFlags ?? 0)} · Active Quests {fmt(data?.counts.liveCampaigns ?? 0)}/{fmt(data?.counts.campaigns ?? 0)}
              {(data?.counts.expiredLiveCampaigns ?? 0) > 0 ? ` (${fmt(data?.counts.expiredLiveCampaigns)} expired)` : ""}
            </span>
            <Button
              small
              variant="ghost"
              onClick={() =>
                confirm({
                  title: "Export D1 Snapshot",
                  body: "Download the full D1 database snapshot as JSON?",
                  actionLabel: "Export",
                  run: async () => {
                    try {
                      const payload = await api<{ snapshot: unknown }>("/api/admin/snapshot");
                      const blob = new Blob([JSON.stringify(payload.snapshot, null, 2)], { type: "application/json" });
                      const url = URL.createObjectURL(blob);
                      const anchor = document.createElement("a");
                      anchor.href = url;
                      anchor.download = "lunarquest-d1-snapshot.json";
                      anchor.click();
                      URL.revokeObjectURL(url);
                      toast("Exported.", "ok");
                    } catch (error) {
                      toast(error instanceof Error ? error.message : "Export failed.", "danger");
                    }
                  },
                })
              }
            >
              Export JSON
            </Button>
          </div>
        </Panel>
      </div>

      {/* App Versions + OS Breakdown */}
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel label="Updater" title="App Version Adoption" actions={<Button small variant="ghost" onClick={() => onNavigate("release")}>Releases →</Button>}>
          {versions.length === 0 ? (
            <Empty title="No version data yet." />
          ) : (
            <div className="divide-y divide-line">
              {versions.slice(0, 8).map((v) => {
                const pct = Math.round((v.count / versionTotal) * 100);
                return (
                  <div key={v.version} className="flex items-center gap-4 px-5 py-2.5 font-mono text-[12px]">
                    <span className="w-24 truncate text-ink">{v.version}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded bg-white/[0.06]">
                      <div className="h-full bg-ion-2" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-24 text-right tabular-nums text-mute">{fmt(v.count)} ({pct}%)</span>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        <Panel label="Platforms" title="OS Breakdown" actions={<span className="font-mono text-[11px] text-mute">{fmt(platformTotal)} total</span>}>
          <div className="divide-y divide-line">
            {[
              { name: "macOS", count: platforms.macos },
              { name: "Windows", count: platforms.windows },
              { name: "Linux", count: platforms.linux },
              { name: "Other", count: platforms.other },
            ].map((os) => {
              const pct = Math.round((os.count / platformTotal) * 100);
              return (
                <div key={os.name} className="flex items-center gap-4 px-5 py-2.5 font-mono text-[12px]">
                  <span className="w-24 text-ink">{os.name}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded bg-white/[0.06]">
                    <div className="h-full bg-ink-2" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-24 text-right tabular-nums text-mute">{fmt(os.count)} ({pct}%)</span>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>

      {/* GitHub Forks & Releases */}
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <Panel
          label="GitHub"
          title="Recent Forks"
          actions={
            <a
              href={github.data?.repo.url || "https://github.com/Its-Lunar/lunarquest"}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[11px] text-mute hover:text-ink"
            >
              {github.data?.repo.fullName || "Its-Lunar/lunarquest"} →
            </a>
          }
        >
          {(github.data?.recentForks?.length ?? 0) === 0 ? (
            <Empty title="No forks yet." />
          ) : (
            <div className="divide-y divide-line">
              {(github.data?.recentForks ?? []).slice(0, 6).map((f) => (
                <a
                  key={f.fullName}
                  href={f.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 px-5 py-2.5 transition-colors hover:bg-white/[0.03]"
                >
                  {f.avatarUrl && <img src={f.avatarUrl} alt={f.owner} className="size-5 rounded-full object-cover" loading="lazy" />}
                  <span className="flex-1 truncate font-mono text-[12px] text-ink">{f.fullName}</span>
                  <span className="font-mono text-[11px] text-mute">{relDate(f.pushedAt)}</span>
                  <span className="font-mono text-[11px] text-mute">{f.stars} ★</span>
                </a>
              ))}
            </div>
          )}
        </Panel>

        <Panel label="Releases" title="GitHub Downloads" actions={<Pill tone="muted">{github.data?.repo.license || "MIT"}</Pill>}>
          {(github.data?.releases?.length ?? 0) === 0 ? (
            <Empty title="No GitHub releases published." />
          ) : (
            <div className="divide-y divide-line">
              {(github.data?.releases ?? []).map((r) => (
                <a
                  key={r.tag}
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 px-5 py-2.5 transition-colors hover:bg-white/[0.03]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono text-[12px] text-ink">{r.tag}</div>
                    <div className="font-mono text-[10px] text-mute">{relDate(r.publishedAt)}</div>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-mute">{fmt(r.downloads)} dl</span>
                </a>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* Support Preview */}
      <div className="mt-4">
        <Panel label="Support" title="Open Tickets" actions={<Button small variant="ghost" onClick={() => onNavigate("support")}>View all →</Button>}>
          {(support.data?.requests?.length ?? 0) === 0 ? (
            <Empty title="No open tickets." />
          ) : (
            <div className="divide-y divide-line">
              {(support.data?.requests ?? []).map((request) => (
                <button
                  key={request.id}
                  type="button"
                  onClick={() => onNavigate("support")}
                  className="flex w-full items-center gap-3 px-5 py-2.5 text-left transition-colors hover:bg-white/[0.03]"
                >
                  <span className="flex-1 truncate text-[13px]">{request.title || request.ticket_id}</span>
                  <span className="font-mono text-[11px] text-mute">{request.platform || "app"}</span>
                  <Pill tone={request.status === "open" ? "warn" : "muted"}>{request.status}</Pill>
                </button>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </SectionState>
  );
}

function MetricCell({
  label,
  value,
  sub,
  tone,
  onClick,
}: {
  label: string;
  value: string;
  sub: string;
  tone?: "ok" | "warn" | "info";
  onClick?: () => void;
}) {
  const color = tone === "ok" ? "text-ok" : tone === "warn" ? "text-warn" : tone === "info" ? "text-ion" : "text-ink";
  const rgb = tone === "ok" ? "0, 240, 255" : tone === "warn" ? "234, 179, 8" : "124, 92, 255";
  return (
    <SpotlightCard className="bg-panel/85 backdrop-blur-md" rgb={rgb} radius={210}>
      <button
        type="button"
        data-magnetic=""
        onClick={onClick}
        className="relative z-10 w-full px-5 py-4 text-left transition-colors hover:bg-panel-2/40"
      >
        <div className="text-[10.5px] font-medium uppercase tracking-wider text-mute">{label}</div>
        <div className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${color}`}>{value}</div>
        <div className="mt-1 truncate font-mono text-[10.5px] text-faint">{sub}</div>
      </button>
    </SpotlightCard>
  );
}

function ChartTip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; dataKey?: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line-2 bg-panel-2 px-3 py-2 font-mono text-[11px]">
      <div className="mb-1 text-[10px] text-faint">{label}</div>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="flex items-center gap-3 py-0.5">
          <span className="text-mute">{entry.name}</span>
          <span className="ml-auto tabular-nums text-ink">{nf.format(Number(entry.value) || 0)}</span>
        </div>
      ))}
    </div>
  );
}

function SwitchRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3">
      <div>
        <div className="text-[13px] font-medium">{label}</div>
        <div className="text-[11.5px] text-mute">{description}</div>
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </div>
  );
}
