import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, post } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Button, Empty, Panel, Pill, Segmented, Toggle } from "@/components/ui";
import { AnimatedNumber } from "@/components/motion";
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
        kicker="Operations"
        title="Overview"
        description="Live telemetry across users, Orbs, quest completions, system health, and GitHub activity."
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
        <div className="mb-5 rounded-md border border-warn/40 bg-warn/10 px-4 py-2.5 font-mono text-[11.5px] text-warn">
          Degraded D1 queries: {degraded.join(", ")} — partial numbers shown.
        </div>
      )}

      {/* Flat hairline-divided metrics strip (no puffy rounded card boxes) */}
      <div className="mb-5 overflow-hidden rounded-lg border border-line bg-panel">
        <div className="grid grid-cols-2 divide-y divide-line md:grid-cols-4 md:divide-x">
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
            onClick={() => onNavigate("members")}
          />
          <MetricCell
            label="Inactive (30d+)"
            value={fmt(deadTotal)}
            sub={`${fmt(users?.inactive30to60 ?? 0)} 30–60d · ${fmt(users?.inactive60to90 ?? 0)} 60–90d · ${fmt(users?.dead90Plus ?? 0)} 90d+`}
            tone={deadTotal > 0 ? "warn" : undefined}
            onClick={() => onNavigate("members")}
          />
          <MetricCell
            label="Never Completed"
            value={fmt(users?.neverCompleted ?? 0)}
            sub={`${fmt(users?.banned ?? 0)} banned · ${fmt(users?.quarantined ?? 0)} quarantined`}
            onClick={() => onNavigate("members")}
          />
        </div>
        <div className="grid grid-cols-2 divide-y divide-line border-t border-line md:grid-cols-4 md:divide-x md:divide-y-0">
          <MetricCell
            label="Total Orbs"
            value={fmt(orbs?.total ?? data?.stats.totalOrbs ?? 0)}
            sub={`+${fmt(orbs?.last24h ?? 0)} 24h · +${fmt(orbs?.last7d ?? 0)} 7d · +${fmt(orbs?.last30d ?? 0)} 30d`}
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
            label="Open Tickets"
            value={fmt(data?.counts.openSupport ?? 0)}
            sub={
              github.data?.status && github.data.status !== "ok"
                ? `GitHub ${github.data.status.replace("_", " ")}`
                : `${fmt(github.data?.repo.openIssues ?? 0)} issues · ${fmt(github.data?.repo.forks ?? 0)} forks · ${fmt(github.data?.repo.stars ?? 0)} ★`
            }
            tone={(data?.counts.openSupport ?? 0) > 0 ? "warn" : undefined}
            onClick={() => onNavigate("support")}
          />
        </div>
      </div>

      {/* Asymmetric 2-column Operations Console body */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Primary Column: Chart + Breakdowns + GitHub Tables */}
        <div className="min-w-0 space-y-5">
          <Panel
            label={`Telemetry · ${days}d`}
            title="Quests, Orbs & New Users"
            actions={
              <div className="flex flex-wrap items-center gap-3 font-mono text-[10.5px] text-mute">
                <button type="button" onClick={() => setShowQuests((p) => !p)} className={showQuests ? "text-ink" : "opacity-35"}>— Quests</button>
                <button type="button" onClick={() => setShowOrbs((p) => !p)} className={showOrbs ? "text-ink-2" : "opacity-35"}>┄ Orbs</button>
                <button type="button" onClick={() => setShowJoined((p) => !p)} className={showJoined ? "text-mute" : "opacity-35"}>— Users</button>
              </div>
            }
          >
            <div className="relative h-64 p-3 pr-5">
              {(data?.trends ?? []).every((t) => t.quests === 0 && t.orbs === 0) && (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                  <span className="rounded-md border border-line-2 bg-base/95 px-3 py-1 font-mono text-[10.5px] text-mute">
                    No completions in last {days}d · {fmt(data?.counts.events ?? 0)} all-time event{(data?.counts.events ?? 0) === 1 ? "" : "s"}
                  </span>
                </div>
              )}
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data?.trends ?? []} margin={{ top: 8, right: 14, left: -10, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tick={{ fill: "#6b6b6b", fontSize: 10, fontFamily: "JetBrains Mono" }}
                    tickFormatter={(value: string) => value.slice(5)}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#6b6b6b", fontSize: 10, fontFamily: "JetBrains Mono" }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <Tooltip content={<ChartTip />} />
                  {showQuests && <Line type="monotone" dataKey="quests" name="Quests" stroke="#f5f5f5" strokeWidth={1.8} dot={false} />}
                  {showOrbs && <Line type="monotone" dataKey="orbs" name="Orbs" stroke="#8a8a8a" strokeWidth={1.4} strokeDasharray="3 3" dot={false} />}
                  {showJoined && <Line type="monotone" dataKey="joined" name="New Users" stroke="#525252" strokeWidth={1.4} dot={false} />}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          {/* Version Adoption & OS Breakdown side by side */}
          <div className="grid gap-5 md:grid-cols-2">
            <Panel
              label="Updater"
              title="App Version Adoption"
              actions={<Button small variant="ghost" onClick={() => onNavigate("release")}>Releases →</Button>}
            >
              {versions.length === 0 ? (
                <Empty title="No version data yet." />
              ) : (
                <div className="divide-y divide-line">
                  {versions.slice(0, 8).map((v) => {
                    const pct = Math.round((v.count / versionTotal) * 100);
                    return (
                      <div key={v.version} className="flex items-center gap-3 px-4 py-2.5 font-mono text-[11.5px]">
                        <span className="w-16 shrink-0 truncate text-ink">{v.version}</span>
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                          <div className="h-full bg-ink" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="w-20 shrink-0 text-right tabular-nums text-mute">{fmt(v.count)} ({pct}%)</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>

            <Panel
              label="Platforms"
              title="OS Breakdown"
              actions={<span className="font-mono text-[10.5px] text-mute">{fmt(platformTotal)} total</span>}
            >
              <div className="divide-y divide-line">
                {[
                  { name: "macOS", count: platforms.macos },
                  { name: "Windows", count: platforms.windows },
                  { name: "Linux", count: platforms.linux },
                  { name: "Other", count: platforms.other },
                ].map((os) => {
                  const pct = Math.round((os.count / platformTotal) * 100);
                  return (
                    <div key={os.name} className="flex items-center gap-3 px-4 py-2.5 font-mono text-[11.5px]">
                      <span className="w-20 shrink-0 text-ink">{os.name}</span>
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                        <div className="h-full bg-ink-2" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-20 shrink-0 text-right tabular-nums text-mute">{fmt(os.count)} ({pct}%)</span>
                    </div>
                  );
                })}
              </div>
            </Panel>
          </div>

          {/* GitHub Releases & Forks */}
          <div className="grid gap-5 md:grid-cols-[1.25fr_1fr]">
            <Panel
              label="GitHub"
              title="Recent Forks"
              actions={
                <a
                  href={github.data?.repo.url || "https://github.com/Its-Lunar/lunarquest"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[10.5px] text-mute hover:text-ink"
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
                      className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-white/[0.03]"
                    >
                      {f.avatarUrl && <img src={f.avatarUrl} alt={f.owner} className="size-5 rounded-full object-cover" loading="lazy" />}
                      <span className="flex-1 truncate font-mono text-[11.5px] text-ink">{f.fullName}</span>
                      <span className="font-mono text-[10.5px] text-mute">{relDate(f.pushedAt)}</span>
                      <span className="font-mono text-[10.5px] text-mute">{f.stars} ★</span>
                    </a>
                  ))}
                </div>
              )}
            </Panel>

            <Panel
              label="Releases"
              title="GitHub Downloads"
              actions={<Pill tone="muted">{github.data?.repo.license || "Source-Available"}</Pill>}
            >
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
                      className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-white/[0.03]"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-mono text-[11.5px] text-ink">{r.tag}</div>
                        <div className="font-mono text-[10px] text-mute">{relDate(r.publishedAt)}</div>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-mute">{fmt(r.downloads)} dl</span>
                    </a>
                  ))}
                </div>
              )}
            </Panel>
          </div>
        </div>

        {/* Right Ops Rail: Status + Controls + Support Queue */}
        <aside className="space-y-5">
          <Panel
            label="Status"
            title="Environment Health"
            actions={<Button small variant="ghost" onClick={() => onNavigate("diagnostics")}>Logs →</Button>}
          >
            <div className="divide-y divide-line font-mono text-[11.5px]">
              <StatusRow
                label="Active Quests"
                value={`${fmt(data?.counts.liveCampaigns ?? 0)} / ${fmt(data?.counts.campaigns ?? 0)}`}
                sub={(data?.counts.expiredLiveCampaigns ?? 0) > 0 ? `${fmt(data?.counts.expiredLiveCampaigns)} expired` : "all current"}
                onClick={() => onNavigate("catalog")}
              />
              <StatusRow
                label="User Cohorts"
                value={`${fmt(users?.active30d ?? 0)} active`}
                sub={`${fmt(deadTotal)} inactive 30d+ (sum ${fmt((users?.active30d ?? 0) + deadTotal)}/${fmt(users?.total ?? 0)})`}
                onClick={() => onNavigate("members")}
              />
              <StatusRow
                label="Open Flags"
                value={fmt(data?.counts.openFlags ?? 0)}
                sub={`${fmt(users?.flagged ?? 0)} flagged devices`}
                tone={(data?.counts.openFlags ?? 0) > 0 ? "warn" : undefined}
                onClick={() => onNavigate("abuse")}
              />
              <StatusRow
                label="GitHub Repo"
                value={github.data?.status && github.data.status !== "ok" ? github.data.status.replace("_", " ") : "healthy"}
                sub={`${fmt(github.data?.repo.openIssues ?? 0)} open issues · ${fmt(github.data?.repo.stars ?? 0)} stars`}
              />
              <StatusRow
                label="Overview Batch"
                value={`${data?.latencyMs ?? "—"} ms`}
                sub="D1 aggregated query"
              />
              <StatusRow
                label="Telemetry Window"
                value="2m / 5m live"
                sub="Online mode only · Offline excluded"
              />
            </div>
          </Panel>

          <Panel label="Controls" title="System Switches">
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
            <div className="border-t border-line px-4 py-3">
              <Button
                small
                variant="ghost"
                className="w-full"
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
                Export D1 Snapshot (JSON)
              </Button>
            </div>
          </Panel>

          <Panel
            label="Queue"
            title="Open Support Tickets"
            actions={<Button small variant="ghost" onClick={() => onNavigate("support")}>All →</Button>}
          >
            {(support.data?.requests?.length ?? 0) === 0 ? (
              <div className="px-4 py-8 text-center font-mono text-[11px] text-mute">
                No open tickets.
              </div>
            ) : (
              <div className="divide-y divide-line">
                {(support.data?.requests ?? []).map((request) => (
                  <button
                    key={request.id}
                    type="button"
                    onClick={() => onNavigate("support")}
                    className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left transition-colors hover:bg-white/[0.03]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] text-ink">{request.title || request.ticket_id}</div>
                      <div className="font-mono text-[10px] text-mute">{request.platform || "app"}</div>
                    </div>
                    <Pill tone={request.status === "open" ? "warn" : "muted"}>{request.status}</Pill>
                  </button>
                ))}
              </div>
            )}
          </Panel>
        </aside>
      </div>
    </SectionState>
  );
}

function StatusRow({
  label,
  value,
  sub,
  tone,
  onClick,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "warn";
  onClick?: () => void;
}) {
  const inner = (
    <div className="flex items-start justify-between gap-3 px-4 py-2.5">
      <div>
        <div className="text-mute">{label}</div>
        {sub && <div className="mt-0.5 text-[10px] text-faint">{sub}</div>}
      </div>
      <div className={`shrink-0 text-right tabular-nums ${tone === "warn" ? "text-warn" : "text-ink"}`}>{value}</div>
    </div>
  );
  if (!onClick) return inner;
  return (
    <button type="button" onClick={onClick} className="block w-full text-left transition-colors hover:bg-white/[0.03]">
      {inner}
    </button>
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
  const color = tone === "warn" ? "text-warn" : "text-ink";
  const numeric = Number(String(value).replace(/,/g, ""));
  const canAnimate = Number.isFinite(numeric) && /^[0-9,]+$/.test(value);
  return (
    <button
      type="button"
      onClick={onClick}
      className="group px-4 py-3.5 text-left transition-colors hover:bg-panel-2 active:bg-panel-2"
    >
      <div className="text-[10px] font-medium uppercase tracking-[0.09em] text-faint transition-colors group-hover:text-mute">{label}</div>
      <div className={`mt-1.5 font-mono text-[24px] font-semibold leading-none tracking-[-0.025em] tabular-nums ${color}`}>
        {canAnimate ? <AnimatedNumber value={numeric} /> : value}
      </div>
      <div className="mt-2 font-mono text-[10.5px] leading-snug text-mute">{sub}</div>
    </button>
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
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <div>
        <div className="text-[12.5px] font-medium text-ink">{label}</div>
        <div className="text-[11px] text-mute">{description}</div>
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </div>
  );
}
