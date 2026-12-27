import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Empty, Panel, Pill, Segmented } from "@/components/ui";
import type { DiagnosticsResponse } from "@/api/types";

const nf = new Intl.NumberFormat("en-US");
const fmt = (v: unknown) => nf.format(Number(v) || 0);

export default function Diagnostics() {
  const [days, setDays] = useState<"7" | "14" | "30" | "90">("30");

  const diag = useQuery({
    queryKey: ["diagnostics", days],
    queryFn: () => api<DiagnosticsResponse>(`/api/admin/diagnostics?days=${days}`),
    refetchInterval: 60_000,
  });

  const d = diag.data;
  const updateByOutcome: Record<string, number> = {};
  for (const row of d?.updateStats ?? []) {
    updateByOutcome[row.outcome] = (updateByOutcome[row.outcome] || 0) + row.count;
  }

  return (
    <SectionState query={diag}>
      <SectionHeader
        kicker="Diagnostics"
        title="Client Health, Updater Funnel & D1 Status"
        description="Aggregated diagnostics from support tickets, update checks, abuse telemetry, and database table health."
      >
        <Segmented
          size="sm"
          value={days}
          onChange={setDays}
          options={[
            { value: "7", label: "7d" },
            { value: "14", label: "14d" },
            { value: "30", label: "30d" },
            { value: "90", label: "90d" },
          ]}
        />
        <Pill tone={d?.latencyMs && d.latencyMs > 400 ? "warn" : "ok"}>
          Query {d?.latencyMs ?? "—"} ms
        </Pill>
      </SectionHeader>

      {(d?.degraded?.length ?? 0) > 0 && (
        <div className="mb-4 rounded-lg border border-warn/40 bg-warn/10 px-4 py-2.5 font-mono text-[11.5px] text-warn">
          Degraded diagnostic sources: {d?.degraded.join(", ")}
        </div>
      )}

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-5">
        {[
          ["Tickets Analyzed", fmt(d?.ticketsAnalyzed ?? 0), `last ${days}d`],
          ["IPC Offline", fmt(d?.ipcOfflineReports ?? 0), "from diagnostics_json"],
          ["Anti-Cheat Hits", fmt(d?.antiCheatConflicts ?? 0), "conflict warnings"],
          ["Active Rate Limits", fmt(d?.security.rateLimits ?? 0), `${fmt(d?.security.activeLockouts ?? 0)} admin lockouts`],
          ["Admin Sessions", fmt(d?.security.activeAdminSessions ?? 0), `${fmt(d?.security.pendingHwidChallenges ?? 0)} HWID pending`],
        ].map(([label, value, sub]) => (
          <div key={label} className="bg-panel px-4 py-3.5">
            <div className="text-[10.5px] uppercase tracking-wider text-mute">{label}</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">{value}</div>
            <div className="mt-0.5 font-mono text-[10.5px] text-faint">{sub}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel label="Updater" title={`Update Check Outcomes (${days}d)`}>
          {Object.keys(updateByOutcome).length === 0 ? (
            <Empty title="No update check stats recorded in this window." />
          ) : (
            <div className="divide-y divide-line">
              {Object.entries(updateByOutcome)
                .sort((a, b) => b[1] - a[1])
                .map(([outcome, count]) => (
                  <div key={outcome} className="flex items-center justify-between px-5 py-2.5 font-mono text-[12px]">
                    <Pill tone={outcome === "served" ? "ok" : outcome === "halted" ? "danger" : outcome === "held" ? "warn" : "muted"}>
                      {outcome}
                    </Pill>
                    <span className="tabular-nums text-ink">{fmt(count)} checks</span>
                  </div>
                ))}
            </div>
          )}
        </Panel>

        <Panel label="Client Logs" title="Top Reported Error Signatures">
          {(d?.topErrors?.length ?? 0) === 0 ? (
            <Empty title="No error signatures extracted from diagnostics JSON." />
          ) : (
            <div className="divide-y divide-line">
              {(d?.topErrors ?? []).map((e) => (
                <div key={e.message} className="flex items-center justify-between gap-3 px-5 py-2.5 font-mono text-[11.5px]">
                  <span className="min-w-0 flex-1 truncate text-ink-2">{e.message}</span>
                  <span className="shrink-0 tabular-nums text-danger">{fmt(e.count)}×</span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <BreakdownPanel title="Tickets by OS / Arch" rows={d?.byPlatform ?? []} />
        <BreakdownPanel title="Tickets by Client Version" rows={d?.byVersion ?? []} />
        <BreakdownPanel title="Abuse Flags by Kind" rows={(d?.abuseByKind ?? []).map((f) => ({ label: f.kind, count: f.count, extra: `${f.openCount} open` }))} />
      </div>

      <Panel className="mt-4" label="Database" title="Cloudflare D1 Table Row Counts">
        <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-3 lg:grid-cols-5">
          {(d?.tables ?? []).map((t) => (
            <div key={t.name} className="bg-panel px-4 py-3 font-mono">
              <div className="truncate text-[10.5px] text-faint">{t.name}</div>
              <div className="mt-1 text-base font-semibold tabular-nums text-ink">{fmt(t.rows)}</div>
            </div>
          ))}
        </div>
      </Panel>
    </SectionState>
  );
}

function BreakdownPanel({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ label: string; count: number; extra?: string }>;
}) {
  return (
    <Panel title={title}>
      {rows.length === 0 ? (
        <Empty title="No data in this window." />
      ) : (
        <div className="divide-y divide-line">
          {rows.slice(0, 10).map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-2 px-5 py-2 font-mono text-[11.5px]">
              <span className="truncate text-ink-2">{row.label}</span>
              <span className="shrink-0 tabular-nums text-mute">
                {fmt(row.count)}
                {row.extra ? ` (${row.extra})` : ""}
              </span>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}
