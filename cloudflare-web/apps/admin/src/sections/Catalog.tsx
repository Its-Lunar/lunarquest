import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, post } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Button, Empty, Modal, Panel, Pill } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import type {
  CampaignExecutable,
  CampaignRow,
  CatalogResponse,
  DiscordLookupMatch,
} from "@/api/types";

const shortDate = (value: string | undefined) =>
  !value ? "—" : new Date(value).toLocaleString([], { month: "short", day: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

interface QuestDraft {
  id: string;
  name: string;
  questTitle: string;
  category: string;
  questReward: string;
  questDurationMinutes: number;
  taskType: "desktop" | "video" | "console";
  startsAt: string;
  endsAt: string;
  iconUrl: string;
  iconHash: string;
  isLive: boolean;
  isPopular: boolean;
  executables: CampaignExecutable[];
}

const EMPTY_DRAFT: QuestDraft = {
  id: "",
  name: "",
  questTitle: "",
  category: "Discord Quest",
  questReward: "700 Orbs",
  questDurationMinutes: 15,
  taskType: "desktop",
  startsAt: "",
  endsAt: "",
  iconUrl: "",
  iconHash: "",
  isLive: true,
  isPopular: true,
  executables: [],
};

function parseExecs(json?: string): CampaignExecutable[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function Catalog() {
  const { toast, confirm } = useApp();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "LIVE" | "ENDING_SOON" | "EXPIRED" | "DISABLED">("ALL");
  const [editing, setEditing] = useState<QuestDraft | null>(null);
  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupResults, setLookupResults] = useState<DiscordLookupMatch[]>([]);
  const [lookingUp, setLookingUp] = useState(false);

  const catalog = useQuery({
    queryKey: ["catalog"],
    queryFn: () => api<CatalogResponse>("/api/admin/catalog"),
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["catalog"] });

  const verify = useMutation({
    mutationFn: () => post<{ verifiedAt: string; checksum: string; activeQuests: number }>("/api/admin/catalog/verify"),
    onSuccess: (res) => {
      toast(`Catalog verified (${res.activeQuests} live quests).`, "ok");
      invalidate();
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Verify failed.", "danger"),
  });

  const syncGithub = useMutation({
    mutationFn: () => post<{ synced: number }>("/api/admin/catalog/sync-github"),
    onSuccess: (res) => {
      toast(`Synced ${res.synced} quests from GitHub main.`, "ok");
      invalidate();
    },
    onError: (err) => toast(err instanceof Error ? err.message : "GitHub sync failed.", "danger"),
  });

  const saveCampaign = useMutation({
    mutationFn: (draft: QuestDraft) => post("/api/admin/catalog/campaign", draft),
    onSuccess: () => {
      toast("Quest saved to D1 edge catalog.", "ok");
      setEditing(null);
      setLookupResults([]);
      invalidate();
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Save failed.", "danger"),
  });

  const deleteCampaign = useMutation({
    mutationFn: (id: string) => post("/api/admin/catalog/campaign/delete", { id }),
    onSuccess: () => {
      toast("Quest deleted.", "ok");
      invalidate();
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Delete failed.", "danger"),
  });

  const toggleLive = useMutation({
    mutationFn: ({ id, isLive }: { id: string; isLive: boolean }) =>
      post("/api/admin/catalog/campaign", { id, isLive }),
    onSuccess: () => {
      toast("Updated.", "ok");
      invalidate();
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Update failed.", "danger"),
  });

  const runLookup = async () => {
    const q = lookupQuery.trim();
    if (q.length < 2) return;
    setLookingUp(true);
    try {
      const res = await api<{ matches: DiscordLookupMatch[] }>(`/api/admin/catalog/lookup?q=${encodeURIComponent(q)}`);
      setLookupResults(res.matches ?? []);
      if ((res.matches ?? []).length === 0) toast("No matching Discord apps found.", "info");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Lookup failed.", "danger");
    } finally {
      setLookingUp(false);
    }
  };

  const exportJson = async () => {
    try {
      const res = await api<{ quests: unknown[] }>("/api/admin/catalog/export");
      const blob = new Blob([JSON.stringify(res.quests, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "active-quests.json";
      a.click();
      URL.revokeObjectURL(url);
      toast("Exported active-quests.json.", "ok");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Export failed.", "danger");
    }
  };

  const openEdit = (c: CampaignRow) => {
    setLookupResults([]);
    setEditing({
      id: c.id,
      name: c.name,
      questTitle: c.quest_title,
      category: c.category,
      questReward: c.quest_reward,
      questDurationMinutes: Number(c.quest_duration_minutes) || 15,
      taskType:
        c.task_type === "video"
          ? "video"
          : c.task_type === "console"
          ? "console"
          : "desktop",
      startsAt: c.starts_at || "",
      endsAt: c.ends_at || "",
      iconUrl: c.icon_url || "",
      iconHash: c.icon_hash || "",
      isLive: Number(c.is_live) === 1,
      isPopular: Number(c.is_popular) === 1,
      executables: parseExecs(c.executables_json),
    });
  };

  const all = catalog.data?.campaigns ?? [];
  const filtered = all.filter((c) => {
    if (statusFilter !== "ALL" && c.computedStatus !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return c.name.toLowerCase().includes(q) || c.id.includes(q) || (c.quest_title || "").toLowerCase().includes(q);
  });

  return (
    <SectionState query={catalog}>
      <SectionHeader
        kicker="Quests Manager"
        title="Edge Catalog CRUD"
        description="Add, edit, delete, verify, and sync active quests between D1, Discord's detectable registry, and GitHub."
      >
        <Button small variant="ghost" disabled={syncGithub.isPending} onClick={() => syncGithub.mutate()}>
          {syncGithub.isPending ? "Syncing…" : "Sync from GitHub"}
        </Button>
        <Button small variant="ghost" onClick={() => void exportJson()}>Export JSON</Button>
        <Button small variant="ghost" disabled={verify.isPending} onClick={() => verify.mutate()}>
          {verify.isPending ? "Verifying…" : "Verify Mirror"}
        </Button>
        <Button small variant="primary" onClick={() => { setLookupResults([]); setEditing({ ...EMPTY_DRAFT }); }}>
          + Add Quest
        </Button>
      </SectionHeader>

      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-line bg-panel px-4 py-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, quest title, or App ID…"
          className="min-w-[220px] flex-1 rounded-md border border-line-2 bg-void/60 px-3 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-ion/50"
        />
        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "LIVE", "ENDING_SOON", "EXPIRED", "DISABLED"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`rounded-md border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                statusFilter === s
                  ? "border-ion/50 bg-ion/15 text-ion"
                  : "border-line-2 text-mute hover:text-ink"
              }`}
            >
              {s.replace("_", " ")}
            </button>
          ))}
        </div>
        <div className="font-mono text-[10.5px] text-faint">
          {filtered.length}/{all.length} · checksum {catalog.data?.checksum ? catalog.data.checksum.slice(0, 12) : "—"}
        </div>
      </div>

      {filtered.length === 0 ? (
        <Panel>
          <Empty
            title="No matching quests"
            text="Add a quest manually, use Discord App Lookup, or click Sync from GitHub."
          />
        </Panel>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((c) => {
            const execs = parseExecs(c.executables_json);
            const tone =
              c.computedStatus === "LIVE"
                ? "ok"
                : c.computedStatus === "ENDING_SOON"
                ? "warn"
                : c.computedStatus === "EXPIRED"
                ? "danger"
                : "muted";
            return (
              <div key={c.id} className="panel flex flex-col gap-3 p-4">
                <div className="flex items-start gap-3">
                  {c.icon_url ? (
                    <img src={c.icon_url} alt="" className="size-10 shrink-0 rounded-lg border border-line object-cover" loading="lazy" />
                  ) : (
                    <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-line bg-void font-mono text-xs text-faint">?</div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="truncate text-[14px] font-semibold text-ink">{c.name}</div>
                      <div className="flex shrink-0 items-center gap-1">
                        {c.task_type === "console" && <Pill tone="warn">CONSOLE</Pill>}
                        <Pill tone={tone}>{c.computedStatus ?? (Number(c.is_live) ? "LIVE" : "OFF")}</Pill>
                      </div>
                    </div>
                    <div className="truncate text-[11.5px] text-mute">{c.quest_title || c.category}</div>
                    <div className="mt-1 font-mono text-[10px] text-faint">{c.id} · {c.quest_reward} · {c.quest_duration_minutes}m</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {execs.length === 0 ? (
                    <span className="rounded border border-warn/30 bg-warn/10 px-1.5 py-0.5 font-mono text-[10px] text-warn">No executables</span>
                  ) : (
                    execs.slice(0, 3).map((e) => (
                      <span key={`${e.os}-${e.name}`} className="truncate rounded border border-line-2 bg-void/70 px-1.5 py-0.5 font-mono text-[10px] text-ink-2">
                        {e.os}: {e.name}
                      </span>
                    ))
                  )}
                </div>
                <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-2.5">
                  <span className="font-mono text-[10px] text-faint">ends {c.ends_at ? shortDate(c.ends_at) : "—"}</span>
                  <div className="flex items-center gap-1.5">
                    <Button small variant="ghost" onClick={() => toggleLive.mutate({ id: c.id, isLive: Number(c.is_live) !== 1 })}>
                      {Number(c.is_live) === 1 ? "Disable" : "Enable"}
                    </Button>
                    <Button small variant="ghost" onClick={() => openEdit(c)}>Edit</Button>
                    <Button
                      small
                      variant="danger-ghost"
                      onClick={() =>
                        confirm({
                          title: `Delete ${c.name}?`,
                          body: `Removes campaign ${c.id} from D1 catalog_campaigns.`,
                          actionLabel: "Delete",
                          danger: true,
                          run: () => deleteCampaign.mutate(c.id),
                        })
                      }
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <Modal
          open={Boolean(editing)}
          onClose={() => setEditing(null)}
          title={editing.id && all.some((x) => x.id === editing.id) ? `Edit ${editing.name}` : "Add New Quest"}
          width="max-w-2xl"
        >
          <div className="space-y-4">
            {/* 1-click Discord App Lookup */}
            <div className="rounded-lg border border-line bg-void/40 p-3">
              <div className="micro-label mb-2">1-Click Discord Detectable Lookup</div>
              <div className="flex gap-2">
                <input
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void runLookup(); } }}
                  placeholder="Search game name or App ID (e.g. Stranger Than Heaven)…"
                  className="flex-1 rounded-md border border-line-2 bg-void px-3 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-ion/50"
                />
                <Button small variant="primary" disabled={lookingUp} onClick={() => void runLookup()}>
                  {lookingUp ? "Searching…" : "Lookup"}
                </Button>
              </div>
              {lookupResults.length > 0 && (
                <div className="mt-2 max-h-40 divide-y divide-line overflow-y-auto rounded-md border border-line bg-panel">
                  {lookupResults.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setEditing({
                          ...editing,
                          id: m.id,
                          name: m.name,
                          questTitle: editing.questTitle || `${m.name} Quest`,
                          category: m.category || editing.category,
                          iconHash: m.iconHash,
                          iconUrl: m.iconUrl,
                          executables: m.executables,
                        });
                        setLookupResults([]);
                      }}
                      className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-white/[0.04]"
                    >
                      {m.iconUrl && <img src={m.iconUrl} alt="" className="size-6 rounded object-cover" />}
                      <span className="flex-1 truncate text-[12.5px] font-medium text-ink">{m.name}</span>
                      <span className="font-mono text-[10px] text-mute">{m.id} · {m.executables.length} exec</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Discord App ID" value={editing.id} onChange={(v) => setEditing({ ...editing, id: v.replace(/[^0-9]/g, "") })} mono placeholder="1515195453799665706" />
              <Field label="Game Name" value={editing.name} onChange={(v) => setEditing({ ...editing, name: v })} placeholder="Stranger Than Heaven" />
              <Field label="Quest Title" value={editing.questTitle} onChange={(v) => setEditing({ ...editing, questTitle: v })} placeholder="STRANGER THAN HEAVEN PROLOGUE DEMO QUEST" />
              <Field label="Category" value={editing.category} onChange={(v) => setEditing({ ...editing, category: v })} placeholder="Action / Open World · SEGA" />
              <Field label="Reward" value={editing.questReward} onChange={(v) => setEditing({ ...editing, questReward: v })} placeholder="700 Orbs" />
              <Field label="Duration (minutes)" type="number" value={String(editing.questDurationMinutes)} onChange={(v) => setEditing({ ...editing, questDurationMinutes: Number(v) || 15 })} />
              <Field label="Starts At (ISO)" value={editing.startsAt} onChange={(v) => setEditing({ ...editing, startsAt: v })} mono placeholder="2026-12-20T00:00:00Z" />
              <Field label="Ends At (ISO)" value={editing.endsAt} onChange={(v) => setEditing({ ...editing, endsAt: v })} mono placeholder="2027-01-01T23:59:59Z" />
              <Field label="Icon Hash" value={editing.iconHash} onChange={(v) => setEditing({ ...editing, iconHash: v })} mono />
              <Field label="Icon URL (https)" value={editing.iconUrl} onChange={(v) => setEditing({ ...editing, iconUrl: v })} mono />
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-[12.5px] text-ink-2">
                <input type="checkbox" checked={editing.isLive} onChange={(e) => setEditing({ ...editing, isLive: e.target.checked })} />
                Live
              </label>
              <label className="flex items-center gap-2 text-[12.5px] text-ink-2">
                <input type="checkbox" checked={editing.isPopular} onChange={(e) => setEditing({ ...editing, isPopular: e.target.checked })} />
                Featured / Popular
              </label>
              <select
                value={editing.taskType}
                onChange={(e) => {
                  const v = e.target.value;
                  setEditing({
                    ...editing,
                    taskType: v === "video" || v === "console" ? v : "desktop",
                  });
                }}
                className="rounded-md border border-line-2 bg-void px-2.5 py-1 font-mono text-[11.5px] text-ink"
              >
                <option value="desktop">desktop</option>
                <option value="video">video</option>
                <option value="console">console</option>
              </select>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="micro-label">Executables ({editing.executables.length})</span>
                <Button
                  small
                  variant="ghost"
                  onClick={() =>
                    setEditing({
                      ...editing,
                      executables: [...editing.executables, { name: "", os: "win32", is_launcher: false }],
                    })
                  }
                >
                  + Add Executable
                </Button>
              </div>
              <div className="space-y-1.5">
                {editing.executables.map((ex, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={ex.os}
                      onChange={(e) => {
                        const next = [...editing.executables];
                        next[idx] = { ...ex, os: e.target.value as CampaignExecutable["os"] };
                        setEditing({ ...editing, executables: next });
                      }}
                      className="rounded-md border border-line-2 bg-void px-2 py-1 font-mono text-[11px] text-ink"
                    >
                      <option value="win32">win32</option>
                      <option value="darwin">darwin</option>
                      <option value="linux">linux</option>
                    </select>
                    <input
                      value={ex.name}
                      onChange={(e) => {
                        const next = [...editing.executables];
                        next[idx] = { ...ex, name: e.target.value };
                        setEditing({ ...editing, executables: next });
                      }}
                      placeholder="stranger than heaven.exe"
                      className="flex-1 rounded-md border border-line-2 bg-void px-2.5 py-1 font-mono text-[11.5px] text-ink outline-none focus:border-ion/50"
                    />
                    <Button
                      small
                      variant="danger-ghost"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          executables: editing.executables.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      ×
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-line pt-3">
              <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!editing.id || !editing.name || saveCampaign.isPending}
                onClick={() => saveCampaign.mutate(editing)}
              >
                {saveCampaign.isPending ? "Saving…" : "Save Quest"}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </SectionState>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  mono,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  mono?: boolean;
  type?: string;
}) {
  return (
    <label className="block">
      <span className="micro-label mb-1 block">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full rounded-md border border-line-2 bg-void/60 px-3 py-1.5 text-[12.5px] text-ink outline-none focus:border-ion/50 ${mono ? "font-mono" : ""}`}
      />
    </label>
  );
}
