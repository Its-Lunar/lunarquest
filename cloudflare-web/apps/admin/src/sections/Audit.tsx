import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Button, Empty, Panel } from "@/components/ui";
import type { AuditRow } from "@/api/types";

const shortDate = (value: string | undefined) =>
  !value ? "—" : new Date(value).toLocaleString([], { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });

function actionTone(action: string): string {
  if (action.includes("login")) return "border-ok/30 bg-ok/10 text-ok";
  if (action.includes("ban") || action.includes("revoke") || action.includes("purge") || action.includes("delete") || action.includes("lockout"))
    return "border-danger/30 bg-danger/10 text-danger";
  if (action.includes("config") || action.includes("release") || action.includes("risk"))
    return "border-warn/30 bg-warn/10 text-warn";
  if (action.includes("catalog") || action.includes("verify") || action.includes("sync"))
    return "border-ion/30 bg-ion/10 text-ion";
  return "border-line-2 bg-white/[0.03] text-mute";
}

export default function Audit() {
  const [limit, setLimit] = useState(200);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"all" | "auth" | "catalog" | "release" | "moderation">("all");
  const logs = useQuery({
    queryKey: ["audit", limit],
    queryFn: () => api<{ logs: AuditRow[] }>(`/api/admin/audit?limit=${limit}`),
  });

  const all = logs.data?.logs ?? [];
  const filtered = all.filter((log) => {
    if (category === "auth" && !log.action.includes("admin.") && !log.action.includes("session.")) return false;
    if (category === "catalog" && !log.action.includes("catalog.")) return false;
    if (category === "release" && !log.action.includes("release.") && !log.action.includes("config.")) return false;
    if (category === "moderation" && !log.action.includes("ban") && !log.action.includes("risk.")) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return log.action.toLowerCase().includes(q) || (log.target || "").toLowerCase().includes(q) || (log.detail || "").toLowerCase().includes(q);
  });

  const exportLogs = () => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "lunarquest-audit-logs.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <SectionState query={logs}>
      <SectionHeader
        kicker="Audit Log"
        title="Immutable Audit Trail"
        description="Append-only record of admin logins, quest updates, releases, bans, and compliance changes."
      >
        <Button small variant="ghost" onClick={exportLogs}>Export JSON</Button>
        <Button small variant="ghost" onClick={() => void logs.refetch()}>↻ Refresh</Button>
      </SectionHeader>

      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-panel px-4 py-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter action, target, or detail…"
          className="min-w-[200px] flex-1 rounded-md border border-line-2 bg-void/60 px-3 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-ion/50"
        />
        {(["all", "auth", "catalog", "release", "moderation"] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`rounded-md border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider ${
              category === cat ? "border-ion/50 bg-ion/15 text-ion" : "border-line-2 text-mute hover:text-ink"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <Panel>
        {filtered.length === 0 ? (
          <Empty title="No matching audit entries." />
        ) : (
          <div className="divide-y divide-line/70">
            {filtered.map((log) => (
              <div key={log.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5 text-[12.5px]">
                <span className="w-32 shrink-0 font-mono text-[11px] text-ink-2">{shortDate(log.created_at)}</span>
                <span className={`w-44 shrink-0 rounded-md border px-2 py-0.5 text-center font-mono text-[10px] font-semibold ${actionTone(log.action)}`}>
                  {log.action}
                </span>
                <span className="w-36 shrink-0 truncate font-mono text-[11px] text-ion">{log.target || log.actor || "admin"}</span>
                <span className="min-w-0 flex-1 truncate text-mute">{log.detail || "—"}</span>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between border-t border-line px-4 py-2.5 font-mono text-[10.5px] text-mute">
          <span>{filtered.length} of {all.length} entries</span>
          {limit < 500 && (
            <Button small variant="ghost" onClick={() => setLimit(limit + 200)}>Load more</Button>
          )}
        </div>
      </Panel>
    </SectionState>
  );
}
