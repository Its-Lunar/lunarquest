import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { api, post } from "@/api/client";
import { AppProvider, useApp } from "@/hooks/useApp";
import { CommandPalette, isSessionError, type PaletteAction } from "@/components/shell";
import { Pill } from "@/components/ui";
import { useFocusTrap } from "@/components/useFocusTrap";
import { useOverlay } from "@/components/useOverlay";
import { isTopOverlay } from "@/components/overlay";

import OverviewSection from "@/sections/Overview";
import EconomySection from "@/sections/Economy";
import DiagnosticsSection from "@/sections/Diagnostics";
import MembersSection from "@/sections/Members";
import AbuseSection from "@/sections/Abuse";
import AuditSection from "@/sections/Audit";
import SupportSection from "@/sections/Support";
import CatalogSection from "@/sections/Catalog";
import ReleaseSection from "@/sections/Release";

/* ---------------------------------------------------------------- */
/* Icons                                                             */
/* ---------------------------------------------------------------- */

function icon(children: React.ReactNode) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}
const OverviewIcon = () => icon(<><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>);
const MembersIcon = () => icon(<><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><path d="M16 4a3 3 0 0 1 0 6M18 14c2 .8 3 2.8 3 5" /></>);
const BanIcon = () => icon(<><circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" /></>);
const AuditIcon = () => icon(<><path d="M6 3h9l4 4v14H6z" /><path d="M15 3v4h4M9 12h7M9 16h7M9 8h2" /></>);
const SupportIcon = () => icon(<><path d="M4 5h16v12H7l-3 3V5Z" /><path d="M8 9h8M8 13h5" /></>);
const GridIcon = () => icon(<><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>);
const ReleaseIcon = () => icon(<><path d="M12 3v12m0 0 4-4m-4 4-4-4" /><path d="M4 17v3h16v-3" /></>);
const RefreshIcon = () => icon(<><path d="M20 11a8 8 0 0 0-14.8-4M4 4v5h5M4 13a8 8 0 0 0 14.8 4M20 20v-5h-5" /></>);
const LockIcon = () => icon(<><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>);
const CommandIcon = () => icon(<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6Z" />);
const DownloadIcon = () => icon(<><path d="M12 3v12m0 0 4-4m-4 4-4-4" /><path d="M4 17v3h16v-3" /></>);


const EconomyIcon = () => icon(<><circle cx="12" cy="12" r="9" /><path d="M12 7v10M9 10.5c0-1.1 1.3-2 3-2s3 .9 3 2-1.3 1.8-3 2-3 .9-3 2 1.3 2 3 2 3-.9 3-2" /></>);
const DiagIcon = () => icon(<><path d="M3 12h4l3-7 4 14 3-7h4" /></>);

type SectionId = "overview" | "economy" | "diagnostics" | "members" | "catalog" | "release" | "abuse" | "support" | "audit";

const SECTIONS: { id: SectionId; label: string; kicker: string; icon: React.ReactNode; kbd: string }[] = [
  { id: "overview", label: "Overview", kicker: "Overview", icon: <OverviewIcon />, kbd: "⌘1" },
  { id: "economy", label: "Orbs & Games", kicker: "Economy", icon: <EconomyIcon />, kbd: "⌘2" },
  { id: "diagnostics", label: "Diagnostics", kicker: "Health", icon: <DiagIcon />, kbd: "⌘3" },
  { id: "members", label: "Users", kicker: "Lifecycle", icon: <MembersIcon />, kbd: "⌘4" },
  { id: "catalog", label: "Quests", kicker: "Catalog", icon: <GridIcon />, kbd: "⌘5" },
  { id: "release", label: "Releases", kicker: "Updater", icon: <ReleaseIcon />, kbd: "⌘6" },
  { id: "abuse", label: "Risk & Bans", kicker: "Moderation", icon: <BanIcon />, kbd: "⌘7" },
  { id: "support", label: "Support", kicker: "Tickets", icon: <SupportIcon />, kbd: "⌘8" },
  { id: "audit", label: "Audit Log", kicker: "Trail", icon: <AuditIcon />, kbd: "⌘9" },
];

/* ---------------------------------------------------------------- */
/* Login gate                                                        */
/* ---------------------------------------------------------------- */

function LoginGate({ onAuthed }: { onAuthed: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const login = useMutation({
    mutationFn: () => post("/api/admin/login", { password }),
    onSuccess: () => {
      setPassword("");
      onAuthed();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Authentication failed");
      setPassword("");
    },
  });

  return (
    <main className="grid min-h-screen place-items-center bg-void p-6">
      <div className="w-full max-w-[360px]">
        <form
          className="panel rounded-xl p-7 text-center"
          onSubmit={(event) => {
            event.preventDefault();
            if (!password || pending) return;
            setError("");
            setPending(true);
            login.mutate(undefined, { onSettled: () => setPending(false) });
          }}
        >
          <div className="mx-auto mb-5 grid size-10 place-items-center rounded-[10px] border border-line-2 bg-panel-2">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M15.8 3.6a8.6 8.6 0 1 0 4.6 15.2A7.2 7.2 0 0 1 11.4 6a7.1 7.1 0 0 1 4.4-2.4Z"
                fill="#f4f4f6"
              />
            </svg>
          </div>

          <h1 className="text-[17px] font-semibold tracking-[-0.02em] text-ink">
            LunarQuest <span className="font-normal text-faint">/</span> Admin Console
          </h1>
          <p className="mt-1 text-[12.5px] text-mute">
            Enter your administrator key to access operations
          </p>

          <div className="mt-6 text-left">
            <label htmlFor="password" className="mb-1.5 block text-[11px] font-medium text-mute">
              Admin key
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="LQ-••••••••••••"
              className="w-full rounded-lg border border-line-2 bg-void px-3 py-2 font-mono text-[13px] text-ink outline-none transition-colors placeholder:text-faint focus:border-ion-2"
            />
            <button
              type="submit"
              disabled={pending || !password}
              className={`mt-3 w-full rounded-lg border px-3 py-2 text-[13px] font-medium transition-colors ${
                password && !pending
                  ? "border-transparent bg-ink text-void hover:bg-white"
                  : "cursor-not-allowed border-line bg-white/[0.04] text-faint"
              }`}
            >
              {pending ? "Verifying…" : "Sign in"}
            </button>
            {error && (
              <p className="mt-3 text-center text-xs text-danger" role="status">
                {error}
              </p>
            )}
          </div>
        </form>
        <p className="mt-4 text-center font-mono text-[10px] tracking-[0.08em] text-faint">
          ADMIN CONSOLE · CLOUDFLARE EDGE AUTH
        </p>
      </div>
    </main>
  );
}

const MenuIcon = () => icon(<><path d="M4 7h16M4 12h16M4 17h16" /></>);

/* ---------------------------------------------------------------- */
/* Inline crescent brand mark (transparent, no box background)       */
/* ---------------------------------------------------------------- */

function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-[6px] border border-line-2 bg-panel-2"
      style={{ width: size, height: size }}
    >
      <svg width={Math.round(size * 0.58)} height={Math.round(size * 0.58)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M15.8 3.6a8.6 8.6 0 1 0 4.6 15.2A7.2 7.2 0 0 1 11.4 6a7.1 7.1 0 0 1 4.4-2.4Z"
          fill="#f4f4f6"
        />
      </svg>
    </span>
  );
}

/* ---------------------------------------------------------------- */
/* Horizontal Top Navigation (desktop admin console)                 */
/* ---------------------------------------------------------------- */

function TopTabNav({
  active,
  onSelect,
}: {
  active: SectionId;
  onSelect: (id: SectionId) => void;
}) {
  return (
    <nav
      aria-label="Admin sections"
      className="hidden h-[42px] items-stretch gap-0.5 overflow-x-auto lg:flex [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {SECTIONS.map((entry) => {
        const isActive = active === entry.id;
        return (
          <button
            key={entry.id}
            type="button"
            onClick={() => onSelect(entry.id)}
            className={`relative flex shrink-0 items-center gap-1.5 px-3 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
              isActive ? "text-ink" : "text-mute hover:text-ink-2"
            }`}
          >
            <span className={isActive ? "text-ink" : "text-faint"}>{entry.icon}</span>
            <span>{entry.label}</span>
            {isActive && (
              <motion.span
                layoutId="admin-top-tab"
                className="absolute inset-x-1.5 bottom-0 h-[2px] rounded-full bg-ink"
                transition={{ type: "spring", stiffness: 520, damping: 40 }}
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}

/* ---------------------------------------------------------------- */
/* Drawer Navigation (mobile only)                                   */
/* ---------------------------------------------------------------- */

function DrawerNav({
  active,
  onSelect,
  className = "",
}: {
  active: SectionId;
  onSelect: (id: SectionId) => void;
  className?: string;
}) {
  return (
    <nav className={`space-y-0.5 px-2 pb-4 ${className}`}>
      {SECTIONS.map((entry) => (
        <button
          key={entry.id}
          type="button"
          onClick={() => onSelect(entry.id)}
          className={`group relative flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-[13px] transition-colors ${
            active === entry.id ? "bg-white/[0.08] text-ink" : "text-mute hover:bg-white/[0.04] hover:text-ink-2"
          }`}
        >
          <span className={active === entry.id ? "text-ink" : "text-faint group-hover:text-mute"}>{entry.icon}</span>
          <span className="flex-1 text-left">{entry.label}</span>
          <kbd className="font-mono text-[9.5px] text-faint">{entry.kbd}</kbd>
        </button>
      ))}
    </nav>
  );
}

/* ---------------------------------------------------------------- */
/* Shell                                                             */
/* ---------------------------------------------------------------- */

function Dashboard({ onSessionLost }: { onSessionLost: (message: string) => void }) {
  const queryClient = useQueryClient();
  const { toast, confirm } = useApp();
  const [section, setSection] = useState<SectionId>("overview");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  useOverlay("drawer", mobileNavOpen);
  useFocusTrap(drawerRef, mobileNavOpen, "drawer");
  const [clock, setClock] = useState(() => new Date());

  const health = useQuery({
    queryKey: ["health"],
    queryFn: () => api<{ latencyMs: number; counts: Record<string, number> }>("/api/admin/health"),
    refetchInterval: 30_000,
    retry: (count, error) => !isSessionError(error) && count < 2,
  });

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (health.isError && isSessionError(health.error)) onSessionLost("Session expired. Authenticate again.");
  }, [health.isError, health.error, onSessionLost]);

  const refreshAll = useCallback(() => void queryClient.invalidateQueries(), [queryClient]);

  const logout = useMutation({
    mutationFn: () => post("/api/admin/logout"),
    onSuccess: () => onSessionLost("Session locked."),
    onError: () => toast("Session lock request failed.", "danger"),
  });

  const panicRevoke = useMutation({
    mutationFn: () => post("/api/admin/sessions/revoke-all"),
    onSuccess: () => onSessionLost("All admin sessions revoked. Sign in again."),
    onError: () => toast("Panic revoke failed.", "danger"),
  });

  const paletteActions = useMemo<PaletteAction[]>(() => {
    const nav = SECTIONS.map((entry) => ({
      id: `nav-${entry.id}`,
      label: entry.label,
      detail: entry.kicker,
      kbd: entry.kbd,
      icon: entry.icon,
      run: () => setSection(entry.id),
    }));
    return [
      ...nav,
      { id: "refresh", label: "Refresh All Data", detail: "Query D1 and edge endpoints", icon: <RefreshIcon />, run: refreshAll },
      {
        id: "snapshot",
        label: "Export D1 Snapshot",
        detail: "Full JSON backup of operational state",
        icon: <DownloadIcon />,
        run: () => void exportSnapshot(toast),
      },
      {
        id: "panic",
        label: "Revoke All Admin Sessions",
        detail: "Panic: invalidate every admin cookie",
        icon: <BanIcon />,
        run: () => confirm({
          title: "Revoke every admin session",
          body: "This invalidates all admin cookies, including this one, and increments the D1 session epoch. You must sign in again.",
          actionLabel: "Revoke all",
          danger: true,
          run: () => panicRevoke.mutate(),
        }),
      },
      { id: "lock", label: "Lock Session", detail: "Sign out and clear session state", icon: <LockIcon />, run: () => confirm({
        title: "Lock mission control",
        body: "End this browser session? The next request will require the administrator key again.",
        actionLabel: "Lock session",
        run: () => logout.mutate(),
      }) },
    ];
  }, [refreshAll, confirm, logout, panicRevoke, toast]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const modifier = event.metaKey || event.ctrlKey;
      if (modifier && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(true);
      } else if (modifier && /^[1-9]$/.test(event.key)) {
        event.preventDefault();
        const target = SECTIONS[Number(event.key) - 1];
        if (target) setSection(target.id);
        setMobileNavOpen(false);
      } else if (event.key === "Escape") {
        if (isTopOverlay("palette")) setPaletteOpen(false);
        else if (isTopOverlay("drawer")) setMobileNavOpen(false);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  const active = SECTIONS.find((entry) => entry.id === section)!;
  const latency = health.data?.latencyMs;

  return (
    <>
      <div id="mc-shell" className="flex min-h-screen flex-col bg-void">
        <a
          href="#mission-main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[80] focus:rounded-md focus:bg-ink focus:px-3 focus:py-1.5 focus:text-sm focus:text-void"
        >
          Skip to content
        </a>

        {/* Two-tier horizontal admin header (distinct from desktop app left sidebar) */}
        <header className="sticky top-0 z-40 border-b border-line bg-base/95 backdrop-blur-md">
          {/* Row 1: Utility bar */}
          <div className="mx-auto flex h-[54px] max-w-[1440px] items-center gap-3 px-4 sm:px-6">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="rounded-md border border-line-2 bg-white/[0.03] p-1.5 text-mute transition-colors hover:text-ink lg:hidden"
            >
              <MenuIcon />
            </button>

            <div className="flex min-w-0 items-center gap-2.5">
              <BrandMark size={24} />
              <div className="flex items-center gap-2 text-[13px]">
                <span className="font-semibold tracking-[-0.015em] text-ink">LunarQuest</span>
                <span className="text-faint">/</span>
                <span className="truncate font-medium text-mute">Admin Console</span>
              </div>
              <span className="hidden items-center gap-1.5 rounded-full border border-line bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-2 sm:inline-flex">
                <i className="dot-live bg-ok" /> Production
              </span>
            </div>

            <div className="flex-1" />

            <div className="hidden items-center gap-2 font-mono text-[11px] text-mute md:flex">
              <span className={latency && latency > 400 ? "text-warn" : "text-mute"}>
                {latency ? `Ping ${latency} ms` : "connecting…"}
              </span>
              <span className="text-faint">·</span>
              <span className="text-faint">
                {clock.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              title="Quick actions (⌘K)"
              className="inline-flex items-center gap-2 rounded-md border border-line-2 bg-white/[0.03] px-2.5 py-1.5 text-[12px] text-mute transition-colors hover:bg-white/[0.06] hover:text-ink"
            >
              <CommandIcon />
              <span className="hidden sm:inline">Search…</span>
              <kbd className="hidden rounded border border-line px-1 py-0.5 font-mono text-[9.5px] text-faint sm:inline">⌘K</kbd>
            </button>

            <button
              type="button"
              onClick={() =>
                confirm({
                  title: "Lock admin console",
                  body: "End this browser session? The next request will require the administrator key again.",
                  actionLabel: "Lock session",
                  run: () => logout.mutate(),
                })
              }
              title="Lock admin session"
              className="rounded-md border border-line-2 bg-white/[0.03] p-1.5 text-mute transition-colors hover:bg-white/[0.06] hover:text-ink"
            >
              <LockIcon />
            </button>

            <button
              type="button"
              onClick={() =>
                confirm({
                  title: "Revoke every admin session",
                  body: "This invalidates all admin cookies, including this one, and increments the D1 session epoch. You must sign in again.",
                  actionLabel: "Revoke all",
                  danger: true,
                  run: () => panicRevoke.mutate(),
                })
              }
              className="hidden rounded-md border border-danger/30 bg-danger/10 px-2.5 py-1.5 text-[12px] font-medium text-danger transition-colors hover:bg-danger/20 md:inline-flex"
            >
              Revoke Sessions
            </button>
          </div>

          {/* Row 2: Horizontal tab strip */}
          <div className="border-t border-line/70">
            <div className="mx-auto flex max-w-[1440px] items-center justify-between px-4 sm:px-6">
              <TopTabNav active={section} onSelect={setSection} />
              <div className="hidden py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-faint xl:block">
                {active.kicker} · {active.kbd}
              </div>
            </div>
          </div>
        </header>

        <main id="mission-main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6" tabIndex={-1}>
          <AnimatePresence mode="wait">
            <motion.div
              key={section}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            >
              {section === "overview" && <OverviewSection onNavigate={setSection} />}
              {section === "economy" && <EconomySection />}
              {section === "diagnostics" && <DiagnosticsSection />}
              {section === "members" && <MembersSection />}
              {section === "catalog" && <CatalogSection />}
              {section === "release" && <ReleaseSection />}
              {section === "abuse" && <AbuseSection />}
              {section === "support" && <SupportSection />}
              {section === "audit" && <AuditSection />}
            </motion.div>
          </AnimatePresence>
        </main>

        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-4 px-4 py-3 font-mono text-[10.5px] text-mute sm:px-6">
            <span className="flex items-center gap-1.5">
              <i className="dot-live bg-ok" /> D1 Edge Connected
            </span>
            <span>Synced {clock.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
            <span className="flex-1" />
            <button type="button" onClick={() => void exportSnapshot(toast)} className="transition-colors hover:text-ink">
              Export JSON
            </button>
            <span className="text-faint">ZERO CREDENTIALS IN CLIENT</span>
          </div>
        </footer>
      </div>

      <AnimatePresence>
        {mobileNavOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[65] bg-black/70 backdrop-blur-sm lg:hidden"
            onClick={() => setMobileNavOpen(false)}
          >
            <motion.aside
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="Navigation"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: "spring", bounce: 0.15, duration: 0.35 }}
              onClick={(event) => event.stopPropagation()}
              className="flex h-full w-[280px] flex-col border-r border-line bg-base"
            >
              <div className="flex items-center gap-2.5 border-b border-line px-4 py-4">
                <BrandMark size={22} />
                <div className="flex-1 leading-tight">
                  <div className="text-[13px] font-semibold tracking-[-0.015em] text-ink">LunarQuest</div>
                  <div className="micro-label">Admin Console</div>
                </div>
                <button
                  type="button"
                  data-autofocus
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation"
                  className="rounded p-1 text-mute transition-colors hover:bg-white/5 hover:text-ink"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m5 5 14 14M19 5 5 19" /></svg>
                </button>
              </div>
              <div className="flex items-center gap-2 px-4 py-3">
                <Pill tone="ok" live>Production</Pill>
              </div>
              <DrawerNav
                active={section}
                onSelect={(id) => {
                  setSection(id);
                  setMobileNavOpen(false);
                }}
                className="scroll-fade-y flex-1 overflow-y-auto pt-1"
              />
              <button
                type="button"
                onClick={() =>
                  confirm({
                    title: "Revoke every admin session",
                    body: "This invalidates all admin cookies, including this one, and increments the D1 session epoch. You must sign in again.",
                    actionLabel: "Revoke all",
                    danger: true,
                    run: () => panicRevoke.mutate(),
                  })
                }
                className="mx-3 mb-3 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-[12px] font-medium text-danger transition-colors hover:bg-danger/20"
              >
                Revoke all sessions
              </button>
              <div className="border-t border-line px-4 py-3">
                <div className="micro-label mb-1.5">Cloudflare D1</div>
                <div className="flex items-center justify-between font-mono text-[10.5px]">
                  <span className="flex items-center gap-1.5 text-ok"><i className="dot-live bg-ok" /> Connected</span>
                  <span className={latency && latency > 400 ? "text-warn" : "text-mute"}>{latency ? `${latency} ms` : "—"}</span>
                </div>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} actions={paletteActions} />
    </>
  );
}

async function exportSnapshot(toast: (message: string, tone?: "info" | "ok" | "danger") => void) {
  try {
    const payload = await api<{ snapshot: unknown }>("/api/admin/snapshot");
    downloadFile("lunarquest-d1-snapshot.json", "application/json", JSON.stringify(payload.snapshot, null, 2));
    toast("D1 snapshot exported.", "ok");
  } catch (error) {
    toast(error instanceof Error ? error.message : "Snapshot failed.", "danger");
  }
}

function downloadFile(name: string, type: string, content: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/* ---------------------------------------------------------------- */
/* Root                                                              */
/* ---------------------------------------------------------------- */

function hasSessionHint(): boolean {
  // The session cookie is HttpOnly; the readable CSRF cookie is a safe hint that
  // a session may exist. Skipping the probe on a cold visit avoids a guaranteed 401.
  return ["__Host-lq_admin_csrf", "lq_admin_csrf"].some((name) =>
    new RegExp(`(?:^|;\\s*)${name}=`).test(document.cookie)
  );
}

function Root() {
  const queryClient = useQueryClient();
  const [sessionHint] = useState(hasSessionHint);
  const session = useQuery({
    queryKey: ["session"],
    queryFn: () => api<{ success: boolean }>("/api/admin/session"),
    retry: false,
    refetchOnWindowFocus: false,
    enabled: sessionHint,
  });
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [banner, setBanner] = useState("");

  useEffect(() => {
    if (!sessionHint) {
      setAuthed(false);
      return;
    }
    if (session.isSuccess) setAuthed(true);
    else if (session.isError) setAuthed(false);
  }, [sessionHint, session.isSuccess, session.isError]);

  if (authed === null) {
    return (
      <main className="grid min-h-screen place-items-center bg-void">
        <div className="size-6 animate-spin rounded-full border-2 border-line-2 border-t-ink" />
      </main>
    );
  }

  return authed ? (
    <Dashboard
      key={banner}
      onSessionLost={(message) => {
        setBanner(message);
        setAuthed(false);
        void queryClient.removeQueries();
      }}
    />
  ) : (
    <div className="min-h-screen bg-void">
      {banner && <div className="border-b border-warn/30 bg-warn/10 px-4 py-2 text-center text-xs text-warn">{banner}</div>}
      <LoginGate onAuthed={() => { setBanner(""); setAuthed(true); void queryClient.invalidateQueries(); }} />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Root />
    </AppProvider>
  );
}
