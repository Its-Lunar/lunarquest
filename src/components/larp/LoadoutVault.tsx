import React, { useMemo, useState } from "react";
import { Copy, Download, Play, Search, Trash2, Upload } from "lucide-react";
import type { LarpProfile } from "../../types";
import { CONSOLE_PLATFORMS } from "../../lib/larp";
import { Button } from "../ui/Button";

interface LoadoutVaultProps {
  vault: LarpProfile[];
  currentId: string;
  activeBroadcastId: string | null;
  onSelect: (profile: LarpProfile) => void;
  onDuplicate: (profile: LarpProfile) => void;
  onDelete: (id: string) => void;
  onExport: () => void;
  onImport: (event: React.ChangeEvent<HTMLInputElement>) => void;
}

export const LoadoutVault: React.FC<LoadoutVaultProps> = ({
  vault,
  currentId,
  activeBroadcastId,
  onSelect,
  onDuplicate,
  onDelete,
  onExport,
  onImport,
}) => {
  const [filter, setFilter] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return vault;
    return vault.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.activityName ?? "").toLowerCase().includes(q) ||
        (p.platform ?? "desktop").toLowerCase().includes(q)
    );
  }, [vault, filter]);

  return (
    <section className="step-card space-y-3.5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <h2 className="text-[12.5px] font-semibold text-[var(--text-primary)]">
            Saved Loadouts Vault
          </h2>
          <p className="text-[9.5px] text-[var(--text-tertiary)]">
            {vault.length} profile{vault.length === 1 ? "" : "s"} saved locally on this device.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button compact onClick={onExport} icon={<Download className="h-3.5 w-3.5" />}>
            Export
          </Button>
          <label className="cursor-pointer">
            <input type="file" accept=".json" onChange={onImport} className="hidden" />
            <span className="inline-flex h-[26px] items-center gap-1.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]">
              <Upload className="h-3.5 w-3.5" />
              Import
            </span>
          </label>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2.5">
        <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter loadouts by name, game, or platform..."
          className="h-8 min-w-0 flex-1 border-0 bg-transparent font-mono text-[11px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-tertiary)]"
        />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {filtered.map((profile) => {
          const isSelected = profile.id === currentId;
          const isLive = activeBroadcastId === profile.id;
          const plat = CONSOLE_PLATFORMS[profile.platform || "desktop"];
          const isConfirming = confirmDeleteId === profile.id;

          return (
            <div
              key={profile.id}
              className={`flex flex-col gap-2 rounded-[var(--control-radius)] border p-3 transition-colors ${
                isSelected
                  ? "border-[var(--border-strong)] bg-[var(--surface-raised-2)]"
                  : "border-[var(--border-subtle)] bg-[var(--surface-sunken)] hover:border-[var(--border-strong)]"
              }`}
            >
              <div className="flex items-start gap-2.5">
                {profile.largeImage ? (
                  <img
                    src={profile.largeImage}
                    alt=""
                    className="h-10 w-10 shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono text-[10px] text-[var(--text-tertiary)]">
                    {(profile.activityName || "LQ").slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        isLive
                          ? "live-dot bg-[var(--success)]"
                          : isSelected
                            ? "bg-[var(--text-primary)]"
                            : "bg-[var(--text-tertiary)]"
                      }`}
                    />
                    <span className="truncate text-[12px] font-semibold text-[var(--text-primary)]">
                      {profile.name}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[9.5px] text-[var(--text-tertiary)]">
                    {plat.shortLabel} · {profile.activityName || "Custom game"}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-1 border-t border-[var(--border-subtle)] pt-2">
                <Button
                  compact
                  variant={isSelected ? "primary" : "secondary"}
                  onClick={() => onSelect(profile)}
                  icon={<Play className="h-3 w-3" />}
                >
                  {isSelected ? "Active" : "Load"}
                </Button>
                <Button
                  compact
                  variant="ghost"
                  onClick={() => onDuplicate(profile)}
                  aria-label={`Duplicate ${profile.name}`}
                  icon={<Copy className="h-3 w-3" />}
                />
                {vault.length > 1 &&
                  (isConfirming ? (
                    <Button
                      compact
                      variant="danger"
                      onClick={() => {
                        setConfirmDeleteId(null);
                        onDelete(profile.id);
                      }}
                    >
                      Confirm
                    </Button>
                  ) : (
                    <Button
                      compact
                      variant="ghost"
                      onClick={() => setConfirmDeleteId(profile.id)}
                      aria-label={`Delete ${profile.name}`}
                      icon={<Trash2 className="h-3 w-3" />}
                    />
                  ))}
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <p className="py-4 text-center font-mono text-[10px] text-[var(--text-tertiary)]">
          No saved loadouts match &quot;{filter}&quot;.
        </p>
      )}
    </section>
  );
};
