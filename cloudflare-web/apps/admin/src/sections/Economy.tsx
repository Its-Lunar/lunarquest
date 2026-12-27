import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Empty, Panel, Pill, Segmented } from "@/components/ui";
import type { EconomyResponse, OverviewResponse } from "@/api/types";

const nf = new Intl.NumberFormat("en-US");
const fmt = (value: unknown) => nf.format(Number(value) || 0);
const shortDate = (value: string | undefined) =>
  !value ? "—" : new Date(value).toLocaleString([], { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function Economy() {
  const [days, setDays] = useState<"7" | "14" | "30" | "90">("30");

  const economy = useQuery({
    queryKey: ["economy", days],
    queryFn: () => api<EconomyResponse>(`/api/admin/analytics/economy?days=${days}`),
  });

  const overview = useQuery({
    queryKey: ["overview", "14"],
    queryFn: () => api<OverviewResponse>("/api/admin/overview?days=14"),
  });

  const orbs = overview.data?.orbs;
  const maxBucket = Math.max(1, ...(economy.data?.orbBuckets ?? []).map((b) => b.count));

  return (
    <SectionState query={economy}>
      <SectionHeader
        kicker="Orbs & Economy"
        title="Orb Users & Game Telemetry"
        description="Track total Orbs, Orb-earning users, distribution buckets, top earners, and top games."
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
      </SectionHeader>

      {(economy.data?.degraded?.length ?? 0) > 0 && (
        <div className="mb-4 rounded-lg border border-warn/40 bg-warn/10 px-4 py-2.5 font-mono text-[11.5px] text-warn">
          Degraded queries: {economy.data?.degraded.join(", ")}
        </div>
      )}

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-5">
        {[
          ["Total Orbs", fmt(orbs?.total ?? 0), `+${fmt(orbs?.last24h ?? 0)} in 24h`],
          ["Orb Users", fmt(orbs?.orbUsers ?? 0), `${fmt(orbs?.zeroOrbUsers ?? 0)} with 0 Orbs`],
          ["Avg / Orb User", fmt(orbs?.avgPerOrbUser ?? 0), `median ${fmt(orbs?.medianPerOrbUser ?? 0)}`],
          ["Highest User", fmt(orbs?.maxUser ?? 0), "single device peak"],
          ["Last 30 Days", fmt(orbs?.last30d ?? 0), `${fmt(orbs?.last7d ?? 0)} in last 7d`],
        ].map(([label, val, sub]) => (
          <div key={label} className="bg-panel px-4 py-3.5">
            <div className="text-[10.5px] uppercase tracking-wider text-mute">{label}</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">{val}</div>
            <div className="mt-0.5 font-mono text-[10.5px] text-faint">{sub}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <Panel label={`Daily Orbs (${days}d)`} title="Orbs Earned Per Day">
          <div className="h-56 p-3 pr-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={economy.data?.trends ?? []} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                <CartesianGrid stroke="#22262f" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fill: "#676f80", fontSize: 10, fontFamily: "JetBrains Mono" }}
                  tickFormatter={(v: string) => v.slice(5)}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis tick={{ fill: "#676f80", fontSize: 10, fontFamily: "JetBrains Mono" }} axisLine={false} tickLine={false} width={54} />
                <Tooltip
                  contentStyle={{ background: "#181c23", border: "1px solid #2d333f", borderRadius: 8, fontFamily: "JetBrains Mono", fontSize: 11 }}
                />
                <Bar dataKey="orbs" name="Orbs" fill="#3b82f6" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel label="Distribution" title="Users by Orb Tier">
          <div className="divide-y divide-line">
            {(economy.data?.orbBuckets ?? []).map((b) => (
              <div key={b.label} className="flex items-center gap-3 px-5 py-3 font-mono text-[12px]">
                <span className="w-24 text-ink-2">{b.label}</span>
                <div className="h-2 flex-1 overflow-hidden rounded bg-white/[0.06]">
                  <div className="h-full bg-ok" style={{ width: `${Math.round((b.count / maxBucket) * 100)}%` }} />
                </div>
                <span className="w-16 text-right tabular-nums text-mute">{fmt(b.count)}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 border-t border-line px-5 py-3 font-mono text-[11px] text-mute">
            {(economy.data?.methods ?? []).map((m) => (
              <span key={m.method}>
                <strong className="text-ink">{m.method}:</strong> {fmt(m.count)} ({fmt(m.orbs)} orbs)
              </span>
            ))}
          </div>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel label={`Top Games (${days}d)`} title="Most Completed Quests">
          {(economy.data?.topGames?.length ?? 0) === 0 ? (
            <Empty title="No completions in this window." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-[11.5px]">
                <thead className="border-b border-line text-[10px] uppercase tracking-wider text-faint">
                  <tr>
                    <th className="px-4 py-2.5">Game</th>
                    <th className="px-3 py-2.5 text-right">Runs</th>
                    <th className="px-3 py-2.5 text-right">Users</th>
                    <th className="px-4 py-2.5 text-right">Orbs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(economy.data?.topGames ?? []).map((g) => (
                    <tr key={`${g.gameId}-${g.gameName}`} className="hover:bg-white/[0.03]">
                      <td className="px-4 py-2.5">
                        <div className="truncate font-sans text-[12.5px] font-medium text-ink">{g.gameName}</div>
                        <div className="text-[10px] text-faint">{g.gameId}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-ink-2">{fmt(g.completions)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-mute">{fmt(g.uniqueUsers)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-ok">{fmt(g.totalOrbs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel label="Leaderboard (Anonymous)" title="Top Orb Users" actions={<Pill tone="muted">Top 50</Pill>}>
          {(economy.data?.topOrbUsers?.length ?? 0) === 0 ? (
            <Empty title="No Orb-earning users yet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-[11.5px]">
                <thead className="border-b border-line text-[10px] uppercase tracking-wider text-faint">
                  <tr>
                    <th className="px-4 py-2.5">Device</th>
                    <th className="px-3 py-2.5">OS / Ver</th>
                    <th className="px-3 py-2.5 text-right">Quests</th>
                    <th className="px-4 py-2.5 text-right">Orbs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(economy.data?.topOrbUsers ?? []).map((u) => (
                    <tr key={u.id} className="hover:bg-white/[0.03]">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="font-sans text-[12.5px] font-semibold text-ink">{u.deviceName || u.deviceLabel}</span>
                          {u.deviceCode && (
                            <span className="rounded border border-ion/30 bg-ion/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ion">
                              {u.deviceCode}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-faint">{shortDate(u.lastActiveAt)}</div>
                      </td>
                      <td className="px-3 py-2.5 text-mute">{u.platform} · {u.clientVersion}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-ink-2">{fmt(u.totalQuests)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-ion">{fmt(u.totalOrbs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </SectionState>
  );
}
