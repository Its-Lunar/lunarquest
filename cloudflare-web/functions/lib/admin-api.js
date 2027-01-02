/**
 * Mission Control admin API.
 *
 * Consumed exclusively by the same-origin admin SPA on the admin host. Every handler
 * assumes the dispatcher has already verified: admin host isolation, session auth,
 * strict same-origin + CSRF on writes, and D1 availability.
 */

import {
  cleanText,
  jsonResponse,
  nowIso,
  sha256Hex,
  toInteger,
} from "./core.js";
import {
  BAN_MODES,
  SUPPORT_STATUSES,
  addAbuseFlag,
  eraseMember,
  expireBans,
  findActiveBan,
  insertBan,
  recomputeMemberStats,
  restoreProfileIfClean,
  setModerationStatus,
} from "./ingestion.js";
import {
  getSystemFlags,
  getState,
  recordAudit,
  setState,
} from "./state.js";
import { normalizeBlockedAppIds, normalizeDisabledFeatures } from "./compliance-schema.js";
import { fetchGithubCatalog, loadCatalog, purgeSupportMediaForDevice } from "./public-api.js";
import { bumpCacheEpoch } from "./fortress.js";
import { readReleaseConfig } from "./core.js";
import { normalizeRuntimeConfig, readRuntimeConfig, writeRuntimeConfig } from "./runtime-config.js";
import { isSafeAttachmentId, sanitizeAttachmentName } from "./support-media.js";

const MEMBER_SORTS = {
  orbs: "s.total_orbs DESC",
  minutes: "s.total_minutes DESC",
  quests: "s.total_quests DESC",
  risk: "COALESCE(t.risk_score, 0) DESC",
  last: "m.last_active_at DESC",
};

const BAN_ACTIVE_JOIN = `(SELECT b.mode FROM bans b
   WHERE b.active = 1 AND (b.member_id = m.id OR (b.member_id = '' AND b.device_hash <> '' AND b.device_hash = m.device_hash))
   ORDER BY CASE b.mode WHEN 'PERM' THEN 0 WHEN 'SHADOW' THEN 1 ELSE 2 END LIMIT 1)`;

/* ------------------------------------------------------------------ */
/* Row shaping                                                         */
/* ------------------------------------------------------------------ */

const DEVICE_ADJECTIVES = [
  "Amber", "Arctic", "Ash", "Azure", "Birch", "Cobalt", "Copper", "Coral",
  "Crimson", "Dawn", "Dusk", "Ember", "Flint", "Frost", "Gilded", "Granite",
  "Harbor", "Indigo", "Iron", "Ivory", "Jade", "Juniper", "Kestrel", "Lunar",
  "Marble", "Mint", "Moss", "Nova", "Onyx", "Opal", "Pine", "Quartz",
  "Raven", "Ridge", "Sable", "Sage", "Silver", "Slate", "Solar", "Steel",
  "Storm", "Tidal", "Topaz", "Umber", "Vale", "Velvet", "Vesper", "Zephyr",
];
const DEVICE_NOUNS = [
  "Badger", "Bear", "Bison", "Condor", "Crane", "Crow", "Drake", "Eagle",
  "Falcon", "Finch", "Fox", "Gale", "Hawk", "Heron", "Jackal", "Kite",
  "Lark", "Leopard", "Lynx", "Marten", "Mink", "Osprey", "Otter", "Owl",
  "Panther", "Pike", "Puma", "Quail", "Robin", "Rook", "Seal", "Shrike",
  "Sparrow", "Stag", "Stoat", "Swift", "Tern", "Tiger", "Viper", "Wolf",
  "Wren", "Yeti", "Comet", "Drift", "Forge", "Peak", "Pulse", "Spark",
];

function deviceIdentity(deviceHash, memberId = "") {
  const seed = String(deviceHash || memberId || "").toLowerCase();
  if (!seed) return { deviceName: "Unknown-Device", deviceCode: "LQ-0000" };
  let h1 = 2166136261;
  let h2 = 16777619;
  for (let i = 0; i < seed.length; i += 1) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 2246822519) >>> 0;
  }
  const adj = DEVICE_ADJECTIVES[h1 % DEVICE_ADJECTIVES.length];
  const noun = DEVICE_NOUNS[h2 % DEVICE_NOUNS.length];
  const cleanHex = String(deviceHash || "").replace(/[^a-fA-F0-9]/g, "").toUpperCase();
  const shortCode = cleanHex.length >= 4 ? cleanHex.slice(0, 4) : String(memberId || "0000").replace(/[^a-zA-Z0-9]/g, "").slice(-4).toUpperCase().padStart(4, "0");
  return {
    deviceName: `${adj}-${noun}`,
    deviceCode: `LQ-${shortCode}`,
  };
}

function memberRow(row) {
  // Usernames/handles are retired. The admin surface only exposes an opaque deterministic device
  // name + short code and anonymized platform/version/quest health fields.
  const deviceHash = String(row.device_hash || "");
  const { deviceName, deviceCode } = deviceIdentity(deviceHash, row.id);
  return {
    id: row.id,
    deviceName,
    deviceCode,
    adminLabel: String(row.admin_label || ""),
    adminNote: String(row.admin_note || ""),
    deviceLabel: row.admin_label ? String(row.admin_label) : deviceHash ? `device-${deviceHash.slice(0, 8)}` : "anonymous-device",
    platform: row.platform,
    clientVersion: row.client_version,
    status: row.status,
    totalQuests: Number(row.total_quests || 0),
    totalMinutes: Number(row.total_minutes || 0),
    totalOrbs: Number(row.total_orbs || 0),
    favoriteGame: row.favorite_game,
    lastActiveAt: row.last_active_at,
    riskScore: Number(row.risk_score || 0),
    flagged: Boolean(row.flagged),
    lastEventAt: row.last_event_at || "",
    banMode: row.ban_mode || "",
    moderationStatus: row.moderation_status || "clear",
    deviceHash: row.device_hash || "",
    networkHash: row.network_hash || "",
    subnetHash: row.subnet_hash || "",
    hasEd25519: Boolean(row.has_ed25519),
    hwidHash: row.hwid_hash || "",
    hwidChallengePending: Boolean(row.hwid_challenge_pending),
    isApproved: Boolean(row.is_approved),
  };
}

function integrityHeuristics(row) {
  const flags = [];
  const quests = Number(row.total_quests || 0);
  const minutes = Number(row.total_minutes || 0);
  const orbs = Number(row.total_orbs || 0);
  const risk = Number(row.risk_score || 0);
  if (quests > 0 && minutes > quests * 180) flags.push("minutes-per-quest-high");
  if (quests > 0 && minutes < quests * 5) flags.push("minutes-per-quest-low");
  if (quests > 0 && orbs > quests * 2000) flags.push("orbs-per-quest-high");
  if (risk >= 70) flags.push("risk-score-critical");
  else if (risk >= 40) flags.push("risk-score-elevated");
  if (Number(row.open_flags || 0) > 0) flags.push(`${Number(row.open_flags)}-open-flags`);
  return flags;
}

/** Remove a member's fraudulent leaderboard contribution and invalidate public caches. */
async function clawbackMember(db, memberId, deviceHash = "") {
  await db.batch([
    db.prepare("DELETE FROM events WHERE member_id = ?").bind(memberId),
    db
      .prepare("DELETE FROM quest_completions WHERE member_id = ? OR (device_hash <> '' AND device_hash = ?)")
      .bind(memberId, deviceHash),
    db.prepare("DELETE FROM member_stats WHERE member_id = ?").bind(memberId),
    db
      .prepare(
        "UPDATE telemetry SET risk_score = 0, flagged = 0, orbs_1h = 0, updated_at = ? WHERE member_id = ?"
      )
      .bind(nowIso(), memberId),
  ]);
}

/** Shadow = hide but keep answering 200. Perm = visible rejection plus a hard ban. */
async function enforceMember(db, { memberId, deviceHash, networkHash = "", mode, reason, expiresAt = "" }) {
  await insertBan(db, {
    memberId,
    deviceHash,
    networkHash,
    mode,
    reason,
    expiresAt,
    createdBy: "admin",
  });
  if (mode === "SHADOW") {
    await setModerationStatus(db, memberId, "quarantined", reason);
  } else if (mode === "PERM") {
    await setModerationStatus(db, memberId, "banned", reason);
    await db.prepare("UPDATE members SET status = 'banned' WHERE id = ?").bind(memberId).run();
    await clawbackMember(db, memberId, deviceHash);
  } else {
    await setModerationStatus(db, memberId, "banned", reason);
    await db.prepare("UPDATE members SET status = 'banned' WHERE id = ?").bind(memberId).run();
  }
}

/* ------------------------------------------------------------------ */
/* Overview + analytics                                                */
/* ------------------------------------------------------------------ */

async function buildOverview(db, daysParam = 14) {
  const started = performance.now();
  const days = [14, 30, 90].includes(Number(daysParam)) ? Number(daysParam) : 14;
  const degraded = [];
  const runQ = async (name, fn, fallback) => {
    try {
      const value = await fn();
      return value === undefined || value === null ? fallback : value;
    } catch {
      degraded.push(name);
      return fallback;
    }
  };

  const now = Date.now();
  const isoAgo = (ms) => new Date(now - ms).toISOString();
  const fiveMinAgo = isoAgo(5 * 60_000);
  const day1 = isoAgo(86400_000);
  const day7 = isoAgo(7 * 86400_000);
  const day30 = isoAgo(30 * 86400_000);
  const day60 = isoAgo(60 * 86400_000);
  const day90 = isoAgo(90 * 86400_000);
  const trendStart = new Date(now - (days - 1) * 86400_000).toISOString().slice(0, 10);

  const [
    lifecycle,
    orbEconomy,
    orbWindows,
    platRows,
    vRows,
    countsRow,
    trendRows,
    newMemberRows,
    flags,
    orbValuesRows,
  ] = await Promise.all([
    runQ(
      "users_lifecycle",
      () =>
        db
          .prepare(
            `SELECT
               COUNT(*) AS total,
               COALESCE(SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END), 0) AS statusActive,
               COALESCE(SUM(CASE WHEN LOWER(platform) LIKE '%extension%' THEN 1 ELSE 0 END), 0) AS extension,
               COALESCE(SUM(CASE WHEN last_active_at >= ? AND status = 'active' THEN 1 ELSE 0 END), 0) AS active5m,
               COALESCE(SUM(CASE WHEN last_active_at >= ? OR created_at >= ? THEN 1 ELSE 0 END), 0) AS active24h,
               COALESCE(SUM(CASE WHEN last_active_at >= ? OR created_at >= ? THEN 1 ELSE 0 END), 0) AS active7d,
               COALESCE(SUM(CASE WHEN last_active_at >= ? OR created_at >= ? THEN 1 ELSE 0 END), 0) AS active30d,
               COALESCE(SUM(CASE WHEN COALESCE(NULLIF(last_active_at, ''), created_at) < ? AND COALESCE(NULLIF(last_active_at, ''), created_at) >= ? THEN 1 ELSE 0 END), 0) AS inactive30to60,
               COALESCE(SUM(CASE WHEN COALESCE(NULLIF(last_active_at, ''), created_at) < ? AND COALESCE(NULLIF(last_active_at, ''), created_at) >= ? THEN 1 ELSE 0 END), 0) AS inactive60to90,
               COALESCE(SUM(CASE WHEN COALESCE(NULLIF(last_active_at, ''), created_at) < ? OR COALESCE(NULLIF(last_active_at, ''), created_at) = '' THEN 1 ELSE 0 END), 0) AS dead90Plus
             FROM members`
          )
          .bind(fiveMinAgo, day1, day1, day7, day7, day30, day30, day30, day60, day60, day90, day90)
          .first(),
      {}
    ),
    runQ(
      "orb_economy",
      () =>
        db
          .prepare(
            `SELECT
               COALESCE(SUM(s.total_quests), 0) AS totalQuests,
               COALESCE(SUM(s.total_minutes), 0) AS totalMinutes,
               COALESCE(SUM(s.total_orbs), 0) AS totalOrbs,
               COALESCE(SUM(CASE WHEN COALESCE(s.total_orbs, 0) > 0 THEN 1 ELSE 0 END), 0) AS orbUsers,
               COALESCE(MAX(s.total_orbs), 0) AS maxUserOrbs,
               COALESCE(SUM(CASE WHEN COALESCE(s.total_quests, 0) = 0 THEN 1 ELSE 0 END), 0) AS neverCompleted
             FROM members m
             LEFT JOIN member_stats s ON s.member_id = m.id`
          )
          .first(),
      {}
    ),
    runQ(
      "orb_windows",
      () =>
        db
          .prepare(
            `SELECT
               COALESCE(SUM(CASE WHEN completed_at >= ? THEN 1 ELSE 0 END), 0) AS quests24h,
               COALESCE(SUM(CASE WHEN completed_at >= ? THEN orbs ELSE 0 END), 0) AS orbs24h,
               COALESCE(SUM(CASE WHEN completed_at >= ? THEN 1 ELSE 0 END), 0) AS quests7d,
               COALESCE(SUM(CASE WHEN completed_at >= ? THEN orbs ELSE 0 END), 0) AS orbs7d,
               COALESCE(SUM(CASE WHEN completed_at >= ? THEN 1 ELSE 0 END), 0) AS quests30d,
               COALESCE(SUM(CASE WHEN completed_at >= ? THEN orbs ELSE 0 END), 0) AS orbs30d,
               COUNT(*) AS totalEvents
             FROM events`
          )
          .bind(day1, day1, day7, day7, day30, day30)
          .first(),
      {}
    ),
    runQ("platforms", () => db.prepare("SELECT platform, COUNT(*) AS c FROM members GROUP BY platform").all(), { results: [] }),
    runQ(
      "versions",
      () => db.prepare("SELECT client_version, COUNT(*) AS c FROM members GROUP BY client_version ORDER BY c DESC LIMIT 12").all(),
      { results: [] }
    ),
    runQ(
      "counts",
      () =>
        db
          .prepare(
            `SELECT
               (SELECT COUNT(*) FROM support_requests) AS support,
               (SELECT COUNT(*) FROM support_requests WHERE status = 'open') AS openSupport,
               (SELECT COUNT(*) FROM moderation WHERE status = 'banned') AS banned,
               (SELECT COUNT(*) FROM moderation WHERE status = 'quarantined') AS quarantined,
               (SELECT COUNT(*) FROM bans WHERE active = 1) AS bans,
               (SELECT COUNT(*) FROM telemetry WHERE flagged = 1) AS flagged,
               (SELECT COUNT(*) FROM catalog_campaigns) AS campaigns,
               (SELECT COUNT(*) FROM catalog_campaigns WHERE is_live = 1 AND (ends_at IS NULL OR ends_at = '' OR ends_at >= ?)) AS liveCampaigns,
               (SELECT COUNT(*) FROM catalog_campaigns WHERE is_live = 1 AND ends_at IS NOT NULL AND ends_at <> '' AND ends_at < ?) AS expiredLiveCampaigns,
               (SELECT COUNT(*) FROM abuse_flags WHERE resolved = 0) AS openFlags`
          )
          .bind(new Date(now).toISOString(), new Date(now).toISOString())
          .first(),
      {}
    ),
    runQ(
      "daily_stats",
      () =>
        db
          .prepare(
            `SELECT SUBSTR(completed_at, 1, 10) AS day, COUNT(*) AS quests, COALESCE(SUM(duration_minutes), 0) AS minutes, COALESCE(SUM(orbs), 0) AS orbs
               FROM events WHERE completed_at >= ? GROUP BY day ORDER BY day ASC`
          )
          .bind(`${trendStart}T00:00:00.000Z`)
          .all(),
      { results: [] }
    ),
    runQ(
      "new_members",
      () =>
        db
          .prepare(
            `SELECT SUBSTR(created_at, 1, 10) AS day, COUNT(*) AS joined
               FROM members WHERE created_at >= ? GROUP BY day ORDER BY day ASC`
          )
          .bind(`${trendStart}T00:00:00.000Z`)
          .all(),
      { results: [] }
    ),
    runQ("system_flags", () => getSystemFlags(db), {}),
    runQ(
      "orb_median",
      () => db.prepare("SELECT total_orbs FROM member_stats WHERE total_orbs > 0 ORDER BY total_orbs ASC LIMIT 5000").all(),
      { results: [] }
    ),
  ]);

  const platforms = { macos: 0, windows: 0, linux: 0, other: 0 };
  for (const row of platRows.results || []) {
    const p = String(row.platform || "").toLowerCase();
    const count = Number(row.c || 0);
    if (p.includes("mac") || p.includes("darwin") || p.includes("apple")) platforms.macos += count;
    else if (p.includes("win")) platforms.windows += count;
    else if (p.includes("linux")) platforms.linux += count;
    else platforms.other += count;
  }

  const versions = (vRows.results || []).map((r) => ({
    version: r.client_version || "unknown",
    count: Number(r.c || 0),
  }));

  const byDay = new Map();
  for (let index = days - 1; index >= 0; index -= 1) {
    const day = new Date(now - index * 86400_000).toISOString().slice(0, 10);
    byDay.set(day, { day, quests: 0, minutes: 0, orbs: 0, joined: 0 });
  }
  for (const row of trendRows.results || []) {
    const entry = byDay.get(String(row.day));
    if (entry) {
      entry.quests = Number(row.quests);
      entry.minutes = Number(row.minutes);
      entry.orbs = Number(row.orbs);
    }
  }
  for (const row of newMemberRows.results || []) {
    const entry = byDay.get(String(row.day));
    if (entry) entry.joined = Number(row.joined);
  }

  const totalMembers = Number(lifecycle?.total || 0);
  const extensionMembers = Math.min(totalMembers, Number(lifecycle?.extension || 0));
  const totalOrbs = Number(orbEconomy?.totalOrbs || 0);
  const orbUsers = Number(orbEconomy?.orbUsers || 0);
  const orbList = (orbValuesRows.results || []).map((r) => Number(r.total_orbs || 0)).filter((v) => v > 0);
  const medianPerOrbUser = orbList.length === 0 ? 0 : orbList[Math.floor(orbList.length / 2)];
  const totalQuests = Number(orbEconomy?.totalQuests || 0);
  const totalMinutes = Number(orbEconomy?.totalMinutes || 0);
  const latencyMs = Math.round(performance.now() - started);

  const users = {
    total: totalMembers,
    statusActive: Number(lifecycle?.statusActive || 0),
    active5m: Number(lifecycle?.active5m || 0),
    active24h: Number(lifecycle?.active24h || 0),
    active7d: Number(lifecycle?.active7d || 0),
    active30d: Number(lifecycle?.active30d || 0),
    inactive30to60: Number(lifecycle?.inactive30to60 || 0),
    inactive60to90: Number(lifecycle?.inactive60to90 || 0),
    dead90Plus: Number(lifecycle?.dead90Plus || 0),
    neverCompleted: Number(orbEconomy?.neverCompleted || 0),
    desktop: totalMembers - extensionMembers,
    extension: extensionMembers,
    banned: Number(countsRow?.banned || 0),
    quarantined: Number(countsRow?.quarantined || 0),
    flagged: Number(countsRow?.flagged || 0),
  };

  const orbs = {
    total: totalOrbs,
    orbUsers,
    zeroOrbUsers: Math.max(0, totalMembers - orbUsers),
    avgPerOrbUser: orbUsers > 0 ? Math.round(totalOrbs / orbUsers) : 0,
    medianPerOrbUser,
    maxUser: Number(orbEconomy?.maxUserOrbs || 0),
    last24h: Number(orbWindows?.orbs24h || 0),
    last7d: Number(orbWindows?.orbs7d || 0),
    last30d: Number(orbWindows?.orbs30d || 0),
  };

  const quests = {
    total: totalQuests,
    totalMinutes,
    totalHours: Math.round(totalMinutes / 60),
    last24h: Number(orbWindows?.quests24h || 0),
    last7d: Number(orbWindows?.quests7d || 0),
    last30d: Number(orbWindows?.quests30d || 0),
  };

  const counts = {
    members: totalMembers,
    events: Number(orbWindows?.totalEvents || 0),
    support: Number(countsRow?.support || 0),
    openSupport: Number(countsRow?.openSupport || 0),
    banned: users.banned,
    bans: Number(countsRow?.bans || 0),
    flagged: users.flagged,
    openFlags: Number(countsRow?.openFlags || 0),
    campaigns: Number(countsRow?.campaigns || 0),
    liveCampaigns: Number(countsRow?.liveCampaigns || 0),
    expiredLiveCampaigns: Number(countsRow?.expiredLiveCampaigns || 0),
  };

  const payloadStats = {
    totalMembers,
    desktopMembers: users.desktop,
    extensionMembers: users.extension,
    totalQuests,
    totalMinutes,
    totalHours: quests.totalHours,
    totalOrbs,
    activeNow: users.active5m,
    activeDevices24h: users.active24h,
    completions24h: quests.last24h,
    highRiskQuarantined: users.quarantined,
    activeBans: counts.bans,
    openSupportTickets: counts.openSupport,
  };

  return {
    latencyMs,
    latencyScope: "overview_batch",
    degraded,
    days,
    config: flags,
    users,
    orbs,
    quests,
    stats: payloadStats,
    totals: payloadStats,
    platforms,
    versions,
    counts,
    trends: [...byDay.values()],
  };
}

/* ------------------------------------------------------------------ */
/* Support media helpers                                               */
/* ------------------------------------------------------------------ */

/**
 * Delete every R2 object and D1 row attached to the given support-request primary ids.
 * R2 deletion is best-effort: an object that is already gone must never block the D1
 * cleanup, and a D1 failure surfaces as a normal error to the caller.
 */
async function purgeSupportMedia(db, env, requestIds) {
  const ids = requestIds.filter((id) => /^sup_[a-z0-9-]{8,64}$/i.test(id));
  if (ids.length === 0) return 0;
  const placeholders = ids.map(() => "?").join(",");
  const rows = await db
    .prepare(
      `SELECT a.r2_key AS r2_key, a.ticket_id AS ticket_id
         FROM support_attachments a
         JOIN support_requests r ON r.ticket_id = a.ticket_id
        WHERE r.id IN (${placeholders})`
    )
    .bind(...ids)
    .all();
  const records = rows.results || [];
  const bucket = env?.SUPPORT_MEDIA;
  if (bucket) {
    await Promise.allSettled(records.map((record) => bucket.delete(record.r2_key)));
  }
  const ticketIds = [...new Set(records.map((record) => record.ticket_id).filter(Boolean))];
  if (ticketIds.length > 0) {
    const ticketPlaceholders = ticketIds.map(() => "?").join(",");
    await db
      .prepare(`DELETE FROM support_attachments WHERE ticket_id IN (${ticketPlaceholders})`)
      .bind(...ticketIds)
      .run();
  }
  return records.length;
}

/* ------------------------------------------------------------------ */
/* Handler                                                             */
/* ------------------------------------------------------------------ */

export async function handleAdminApi(ctx) {
  const { path, request, url, db, env, origin, ipHash, session } = ctx;
  // Defense in depth: the dispatcher verifies the session, but this module is also imported
  // directly by tests and future routers. Refuse to serve admin data without a verified
  // session object so a future wiring mistake cannot silently reopen the surface.
  if (!session) {
    return jsonResponse({ success: false, error: "Authentication required." }, 401, origin);
  }
  const method = request.method;
  const audit = (action, target, detail) => recordAudit(db, request, { action, target, detail, ipHash });

  /* ---------------- overview / health / config ---------------- */

  if (path === "admin/overview" && method === "GET") {
    const days = toInteger(url.searchParams.get("days"), 7, 90, 14);
    return jsonResponse({ success: true, ...(await buildOverview(db, days)) }, 200, origin);
  }

  if (path === "admin/analytics/economy" && method === "GET") {
    const days = [7, 14, 30, 90].includes(Number(url.searchParams.get("days")))
      ? Number(url.searchParams.get("days"))
      : 30;
    const since = new Date(Date.now() - days * 86400_000).toISOString();
    const degraded = [];
    const safeAll = async (name, fn) => {
      try {
        const res = await fn();
        return res?.results || [];
      } catch {
        degraded.push(name);
        return [];
      }
    };
    const [topOrbRows, topGameRows, bucketRow, methodRows, dailyOrbRows] = await Promise.all([
      safeAll("top_orb_users", () =>
        db
          .prepare(
            `SELECT m.id, m.device_hash, m.platform, m.client_version, m.last_active_at,
                    COALESCE(s.total_orbs, 0) AS total_orbs,
                    COALESCE(s.total_quests, 0) AS total_quests,
                    COALESCE(s.total_minutes, 0) AS total_minutes,
                    COALESCE(s.favorite_game, 'General Quests') AS favorite_game
               FROM members m
               JOIN member_stats s ON s.member_id = m.id
              WHERE s.total_orbs > 0
              ORDER BY s.total_orbs DESC, s.total_quests DESC
              LIMIT 50`
          )
          .all()
      ),
      safeAll("top_games", () =>
        db
          .prepare(
            `SELECT game_id, game_name,
                    COUNT(*) AS completions,
                    COUNT(DISTINCT member_id) AS unique_users,
                    COALESCE(SUM(orbs), 0) AS total_orbs,
                    COALESCE(SUM(duration_minutes), 0) AS total_minutes
               FROM events
              WHERE completed_at >= ?
              GROUP BY game_id, game_name
              ORDER BY completions DESC, total_orbs DESC
              LIMIT 25`
          )
          .bind(since)
          .all()
      ),
      (async () => {
        try {
          return await db
            .prepare(
              `SELECT
                 COALESCE(SUM(CASE WHEN COALESCE(s.total_orbs, 0) = 0 THEN 1 ELSE 0 END), 0) AS b0,
                 COALESCE(SUM(CASE WHEN s.total_orbs BETWEEN 1 AND 699 THEN 1 ELSE 0 END), 0) AS b1,
                 COALESCE(SUM(CASE WHEN s.total_orbs BETWEEN 700 AND 2999 THEN 1 ELSE 0 END), 0) AS b2,
                 COALESCE(SUM(CASE WHEN s.total_orbs BETWEEN 3000 AND 9999 THEN 1 ELSE 0 END), 0) AS b3,
                 COALESCE(SUM(CASE WHEN s.total_orbs >= 10000 THEN 1 ELSE 0 END), 0) AS b4
               FROM members m
               LEFT JOIN member_stats s ON s.member_id = m.id`
            )
            .first();
        } catch {
          degraded.push("orb_buckets");
          return {};
        }
      })(),
      safeAll("methods", () =>
        db
          .prepare(
            `SELECT COALESCE(NULLIF(method, ''), 'desktop') AS method,
                    COUNT(*) AS count,
                    COALESCE(SUM(orbs), 0) AS orbs
               FROM events
              WHERE completed_at >= ?
              GROUP BY method
              ORDER BY count DESC`
          )
          .bind(since)
          .all()
      ),
      safeAll("daily_orbs", () =>
        db
          .prepare(
            `SELECT day,
                    COALESCE(SUM(quest_count), 0) AS quests,
                    COALESCE(SUM(orbs), 0) AS orbs,
                    COALESCE(SUM(minutes), 0) AS minutes
               FROM daily_stats
              WHERE day >= ?
              GROUP BY day
              ORDER BY day ASC`
          )
          .bind(since.slice(0, 10))
          .all()
      ),
    ]);
    return jsonResponse(
      {
        success: true,
        days,
        degraded,
        topOrbUsers: topOrbRows.map((r) => {
          const { deviceName, deviceCode } = deviceIdentity(r.device_hash, r.id);
          return {
            id: r.id,
            deviceName,
            deviceCode,
            deviceLabel: r.device_hash ? `device-${String(r.device_hash).slice(0, 8)}` : "anonymous-device",
          platform: r.platform || "Desktop",
          clientVersion: r.client_version || "unknown",
          totalOrbs: Number(r.total_orbs || 0),
          totalQuests: Number(r.total_quests || 0),
          totalMinutes: Number(r.total_minutes || 0),
          favoriteGame: r.favorite_game || "General Quests",
          lastActiveAt: r.last_active_at || "",
          };
        }),
        topGames: topGameRows.map((r) => ({
          gameId: r.game_id || "0",
          gameName: r.game_name || "Unknown",
          completions: Number(r.completions || 0),
          uniqueUsers: Number(r.unique_users || 0),
          totalOrbs: Number(r.total_orbs || 0),
          totalMinutes: Number(r.total_minutes || 0),
        })),
        orbBuckets: [
          { label: "0", count: Number(bucketRow?.b0 || 0) },
          { label: "1–699", count: Number(bucketRow?.b1 || 0) },
          { label: "700–2,999", count: Number(bucketRow?.b2 || 0) },
          { label: "3,000–9,999", count: Number(bucketRow?.b3 || 0) },
          { label: "10,000+", count: Number(bucketRow?.b4 || 0) },
        ],
        methods: methodRows.map((r) => ({
          method: r.method || "desktop",
          count: Number(r.count || 0),
          orbs: Number(r.orbs || 0),
        })),
        trends: dailyOrbRows.map((r) => ({
          day: String(r.day),
          quests: Number(r.quests || 0),
          orbs: Number(r.orbs || 0),
          minutes: Number(r.minutes || 0),
        })),
      },
      200,
      origin
    );
  }

  if (path === "admin/diagnostics" && method === "GET") {
    const days = [7, 14, 30, 90].includes(Number(url.searchParams.get("days")))
      ? Number(url.searchParams.get("days"))
      : 30;
    const sinceIso = new Date(Date.now() - days * 86400_000).toISOString();
    const sinceDay = sinceIso.slice(0, 10);
    const degraded = [];
    const safeFirst = async (name, fn, fb = {}) => {
      try {
        return (await fn()) || fb;
      } catch {
        degraded.push(name);
        return fb;
      }
    };
    const safeAll = async (name, fn) => {
      try {
        return (await fn())?.results || [];
      } catch {
        degraded.push(name);
        return [];
      }
    };

    const started = performance.now();
    const [tickets, updateStats, flagKinds, securityCounts, tableCounts] = await Promise.all([
      safeAll("support_diagnostics", () =>
        db
          .prepare(
            `SELECT ticket_id, type, platform, arch, client_version, release_channel, status, diagnostics_json, created_at
               FROM support_requests
              WHERE created_at >= ?
              ORDER BY created_at DESC
              LIMIT 500`
          )
          .bind(sinceIso)
          .all()
      ),
      safeAll("update_check_stats", () =>
        db
          .prepare(
            `SELECT day, channel, outcome, SUM(count) AS count
               FROM update_check_stats
              WHERE day >= ?
              GROUP BY day, channel, outcome
              ORDER BY day ASC`
          )
          .bind(sinceDay)
          .all()
      ),
      safeAll("abuse_flags", () =>
        db
          .prepare(
            `SELECT kind, COUNT(*) AS count, SUM(CASE WHEN resolved = 0 THEN 1 ELSE 0 END) AS open_count
               FROM abuse_flags
              GROUP BY kind
              ORDER BY count DESC
              LIMIT 20`
          )
          .all()
      ),
      safeFirst("security_counts", () =>
        db
          .prepare(
            `SELECT
               (SELECT COUNT(*) FROM rate_limits) AS rateLimits,
               (SELECT COUNT(*) FROM admin_login_attempts WHERE locked_until > ?) AS activeLockouts,
               (SELECT COUNT(*) FROM admin_sessions WHERE revoked = 0) AS activeAdminSessions,
               (SELECT COUNT(*) FROM hwid_challenges) AS pendingHwidChallenges,
               (SELECT COUNT(*) FROM subnet_clusters) AS subnetClusters`
          )
          .bind(nowIso())
          .first()
      ),
      safeFirst("table_counts", () =>
        db
          .prepare(
            `SELECT
               (SELECT COUNT(*) FROM members) AS members,
               (SELECT COUNT(*) FROM events) AS events,
               (SELECT COUNT(*) FROM member_stats) AS member_stats,
               (SELECT COUNT(*) FROM telemetry) AS telemetry,
               (SELECT COUNT(*) FROM support_requests) AS support_requests,
               (SELECT COUNT(*) FROM catalog_campaigns) AS catalog_campaigns,
               (SELECT COUNT(*) FROM bans) AS bans,
               (SELECT COUNT(*) FROM abuse_flags) AS abuse_flags,
               (SELECT COUNT(*) FROM admin_audit_logs) AS admin_audit_logs`
          )
          .first()
      ),
    ]);

    const byPlatform = {};
    const byVersion = {};
    const byChannel = {};
    const byType = {};
    const topErrors = new Map();
    let ipcOfflineReports = 0;
    let antiCheatConflicts = 0;

    for (const t of tickets) {
      const plat = `${t.platform || "unknown"}${t.arch && t.arch !== "unknown" ? ` (${t.arch})` : ""}`;
      byPlatform[plat] = (byPlatform[plat] || 0) + 1;
      const ver = t.client_version || "unknown";
      byVersion[ver] = (byVersion[ver] || 0) + 1;
      const ch = t.release_channel || "stable";
      byChannel[ch] = (byChannel[ch] || 0) + 1;
      const typ = t.type || "bug_report";
      byType[typ] = (byType[typ] || 0) + 1;

      if (t.diagnostics_json) {
        try {
          const diag = JSON.parse(t.diagnostics_json);
          if (diag && typeof diag === "object") {
            if (diag.discordOnline === false || diag.ipcConnected === false) ipcOfflineReports += 1;
            if (Array.isArray(diag.conflicts) && diag.conflicts.length > 0) antiCheatConflicts += 1;
            const errList = Array.isArray(diag.recentErrors) ? diag.recentErrors : Array.isArray(diag.errors) ? diag.errors : [];
            for (const entry of errList.slice(0, 10)) {
              const raw = typeof entry === "string" ? entry : entry?.message || entry?.code || "";
              const sig = String(raw).trim().slice(0, 120);
              if (sig) topErrors.set(sig, (topErrors.get(sig) || 0) + 1);
            }
          }
        } catch {
          // Malformed client diagnostic JSON is skipped cleanly.
        }
      }
    }

    const toSortedList = (obj) =>
      Object.entries(obj)
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count);

    return jsonResponse(
      {
        success: true,
        days,
        latencyMs: Math.round(performance.now() - started),
        degraded,
        ticketsAnalyzed: tickets.length,
        ipcOfflineReports,
        antiCheatConflicts,
        byPlatform: toSortedList(byPlatform),
        byVersion: toSortedList(byVersion),
        byChannel: toSortedList(byChannel),
        byType: toSortedList(byType),
        topErrors: [...topErrors.entries()]
          .map(([message, count]) => ({ message, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 15),
        updateStats: updateStats.map((r) => ({
          day: String(r.day || ""),
          channel: String(r.channel || "stable"),
          outcome: String(r.outcome || "unknown"),
          count: Number(r.count || 0),
        })),
        abuseByKind: flagKinds.map((r) => ({
          kind: String(r.kind || "unknown"),
          count: Number(r.count || 0),
          openCount: Number(r.open_count || 0),
        })),
        security: {
          rateLimits: Number(securityCounts?.rateLimits || 0),
          activeLockouts: Number(securityCounts?.activeLockouts || 0),
          activeAdminSessions: Number(securityCounts?.activeAdminSessions || 0),
          pendingHwidChallenges: Number(securityCounts?.pendingHwidChallenges || 0),
          subnetClusters: Number(securityCounts?.subnetClusters || 0),
        },
        tables: Object.entries(tableCounts || {}).map(([name, rows]) => ({
          name,
          rows: Number(rows || 0),
        })),
      },
      200,
      origin
    );
  }

  if (path === "admin/github" && method === "GET") {
    const ghHeaders = {
      "User-Agent": "LunarQuest-Admin/2.1",
      Accept: "application/vnd.github+json",
      ...(env.GITHUB_TOKEN ? { Authorization: `Bearer ${env.GITHUB_TOKEN}` } : {}),
    };
    const canonicalRepo = "Its-Lunar/lunarquest";
    try {
      const [repoResp, forksResp, releasesResp] = await Promise.all([
        fetch(`https://api.github.com/repos/${canonicalRepo}`, { headers: ghHeaders, redirect: "follow", cf: { cacheTtl: 120, cacheEverything: true } }),
        fetch(`https://api.github.com/repos/${canonicalRepo}/forks?sort=newest&per_page=10`, { headers: ghHeaders, redirect: "follow", cf: { cacheTtl: 120, cacheEverything: true } }),
        fetch(`https://api.github.com/repos/${canonicalRepo}/releases?per_page=5`, { headers: ghHeaders, redirect: "follow", cf: { cacheTtl: 120, cacheEverything: true } }),
      ]);
      const status = repoResp.ok
        ? "ok"
        : repoResp.status === 403 || repoResp.status === 429
          ? "rate_limited"
          : "unavailable";
      const repo = repoResp.ok ? await repoResp.json() : null;
      const forks = forksResp.ok ? await forksResp.json() : [];
      const releases = releasesResp.ok ? await releasesResp.json() : [];
      const spdx = repo?.license?.spdx_id;
      const licenseLabel =
        !repo ? "Unknown" : spdx === "NOASSERTION" || !spdx ? "Source-Available" : spdx;

      return jsonResponse({
        success: true,
        status,
        error: repoResp.ok ? null : `GitHub returned HTTP ${repoResp.status}`,
        repo: {
          fullName: repo?.full_name || canonicalRepo,
          url: repo?.html_url || `https://github.com/${canonicalRepo}`,
          stars: repo ? Number(repo.stargazers_count || 0) : null,
          forks: repo ? Number(repo.forks_count || 0) : null,
          watchers: repo ? Number(repo.subscribers_count || 0) : null,
          openIssues: repo ? Number(repo.open_issues_count || 0) : null,
          license: licenseLabel,
          pushedAt: repo?.pushed_at || null,
          isPrivate: Boolean(repo?.private),
        },
        recentForks: Array.isArray(forks) ? forks.map((f) => ({
          fullName: f.full_name,
          url: f.html_url,
          owner: f.owner?.login || "",
          avatarUrl: f.owner?.avatar_url || "",
          stars: Number(f.stargazers_count || 0),
          pushedAt: f.pushed_at,
          createdAt: f.created_at,
        })) : [],
        releases: Array.isArray(releases) ? releases.map((r) => ({
          tag: r.tag_name,
          name: r.name,
          url: r.html_url,
          publishedAt: r.published_at,
          downloads: Array.isArray(r.assets) ? r.assets.reduce((acc, a) => acc + Number(a.download_count || 0), 0) : 0,
        })) : [],
      }, 200, origin);
    } catch (err) {
      return jsonResponse({ success: false, status: "unavailable", error: err?.message || "GitHub fetch failed" }, 502, origin);
    }
  }

  if (path === "admin/health" && method === "GET") {
    const started = performance.now();
    const row = await db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM members) AS members,
           (SELECT COUNT(*) FROM events) AS events,
           (SELECT COUNT(*) FROM support_requests) AS support,
           (SELECT COUNT(*) FROM support_requests WHERE status = 'open') AS openSupport,
           (SELECT COUNT(*) FROM moderation WHERE status = 'banned') AS banned`
      )
      .first();
    const counts = {
      members: Number(row?.members || 0),
      events: Number(row?.events || 0),
      support: Number(row?.support || 0),
      openSupport: Number(row?.openSupport || 0),
      banned: Number(row?.banned || 0),
    };
    return jsonResponse(
      {
        success: true,
        latencyMs: Math.round(performance.now() - started),
        counts,
      },
      200,
      origin
    );
  }

  if (path === "admin/config" && method === "GET") {
    return jsonResponse(
      { success: true, config: await getSystemFlags(db), runtimeConfig: await readRuntimeConfig(db) },
      200,
      origin
    );
  }

  if (path === "admin/runtime-config" && method === "GET") {
    return jsonResponse({ success: true, runtimeConfig: await readRuntimeConfig(db) }, 200, origin);
  }

  if (path === "admin/runtime-config" && method === "POST") {
    let normalized;
    try {
      normalized = normalizeRuntimeConfig(ctx.body?.runtimeConfig ?? ctx.body);
    } catch (error) {
      return jsonResponse({ success: false, error: error.message }, 400, origin);
    }
    const saved = await writeRuntimeConfig(db, normalized);
    await audit("runtime_config.update", "system_state", `revision-length=${JSON.stringify(saved).length}`);
    return jsonResponse({ success: true, runtimeConfig: saved }, 200, origin);
  }

  if (path === "admin/config" && method === "POST") {
    const body = ctx.body;
    if (typeof body.pauseIngestion === "boolean") await setState(db, "pause_telemetry_ingestion", body.pauseIngestion ? "1" : "0");
    if (typeof body.pauseSupport === "boolean") await setState(db, "pause_support_submissions", body.pauseSupport ? "1" : "0");
    if (typeof body.disableSupportUploads === "boolean") await setState(db, "disable_support_uploads", body.disableSupportUploads ? "1" : "0");
    if (typeof body.strictAutoShadowban === "boolean") await setState(db, "strict_auto_shadowban", body.strictAutoShadowban ? "1" : "0");
    if (typeof body.emergencyIpcOverride === "boolean") await setState(db, "emergency_ipc_override", body.emergencyIpcOverride ? "1" : "0");
    let complianceChanged = false;
    if (body.blockedAppIds !== undefined) {
      await setState(db, "blocked_app_ids", JSON.stringify(normalizeBlockedAppIds(body.blockedAppIds)));
      complianceChanged = true;
    }
    if (body.disabledFeatures !== undefined) {
      await setState(db, "disabled_features", JSON.stringify(normalizeDisabledFeatures(body.disabledFeatures)));
      complianceChanged = true;
    }
    if (body.complianceNotice !== undefined) {
      await setState(db, "compliance_notice", String(body.complianceNotice || "").slice(0, 280));
      complianceChanged = true;
    }
    if (complianceChanged) {
      await setState(db, "compliance_updated_at", new Date().toISOString());
    }
    await audit(
      "config.update",
      "system_state",
      JSON.stringify({
        pauseIngestion: body.pauseIngestion ?? undefined,
        pauseSupport: body.pauseSupport ?? undefined,
        disableSupportUploads: body.disableSupportUploads ?? undefined,
        strictAutoShadowban: body.strictAutoShadowban ?? undefined,
        emergencyIpcOverride: body.emergencyIpcOverride ?? undefined,
        blockedAppIds: body.blockedAppIds ?? undefined,
        disabledFeatures: body.disabledFeatures ?? undefined,
        complianceNotice: body.complianceNotice ?? undefined,
      })
    );
    return jsonResponse({ success: true, config: await getSystemFlags(db) }, 200, origin);
  }

  if (path === "admin/release" && method === "GET") {
    const flags = await getSystemFlags(db);
    const release = await readReleaseConfig(db);
    const betaVersion = release.betaVersion;
    // Beta cohort + triage metrics. Everything here is aggregate or already-hashed; no raw
    // device identifiers, addresses, or handles cross this boundary.
    let betaDeviceCount = 0;
    let betaOpenBugs = 0;
    let updateStats = [];
    try {
      if (betaVersion) {
        const deviceRow = await db
          .prepare("SELECT COUNT(*) AS count FROM members WHERE client_version = ?")
          .bind(betaVersion)
          .first();
        betaDeviceCount = Number(deviceRow?.count) || 0;
        const bugRow = await db
          .prepare(
            "SELECT COUNT(*) AS count FROM support_requests WHERE release_channel = 'beta' AND status IN ('open','triaged')"
          )
          .first();
        betaOpenBugs = Number(bugRow?.count) || 0;
      }
      const stats = await db
        .prepare(
          `SELECT channel, outcome, SUM(count) AS count
             FROM update_check_stats
            WHERE day >= date('now', '-7 days')
            GROUP BY channel, outcome`
        )
        .all();
      updateStats = stats.results || [];
    } catch {
      /* metrics are best-effort */
    }
    let liveManifestVersion = "";
    try {
      const mRes = await fetch("https://lunarquest.pages.dev/releases/latest.json", {
        cf: { cacheTtl: 30 },
        headers: { Accept: "application/json" },
      });
      if (mRes.ok) {
        const manifest = await mRes.json();
        liveManifestVersion = String(manifest?.version || "");
      }
    } catch {
      // Best-effort check against the public manifest CDN.
    }
    return jsonResponse(
      {
        success: true,
        appVersion: flags.appVersion,
        installerVersion: flags.installerVersion,
        channel: flags.channel,
        catalogVerifiedAt: flags.catalogVerifiedAt,
        catalogChecksum: flags.catalogChecksum,
        liveManifestVersion,
        releaseConfig: release,
        channels: {
          stable: { version: release.stableVersion || flags.appVersion, rolloutPct: release.stableRolloutPct },
          beta: {
            version: betaVersion,
            publishedAt: release.betaPublishedAt,
            rolloutPct: release.betaRolloutPct,
            gateSha: release.betaGateSha,
            deviceCount: betaDeviceCount,
            openBugs: betaOpenBugs,
          },
        },
        updateStats,
      },
      200,
      origin
    );
  }

  if (path === "admin/release" && method === "POST") {
    const body = ctx.body;
    const appVersion = cleanText(body?.appVersion, 20);
    const installerVersion = cleanText(body?.installerVersion, 20);
    const channel = cleanText(body?.channel, 16);
    if (!/^\d+\.\d+\.\d+$/.test(appVersion) || !/^\d+\.\d+\.\d+$/.test(installerVersion) || !["stable", "beta"].includes(channel)) {
      return jsonResponse({ success: false, error: "Invalid release configuration." }, 400, origin);
    }
    await setState(db, "app_version", appVersion);
    await setState(db, "installer_version", installerVersion);
    await setState(db, "release_channel", channel);
    // Keep release_config.stable_version synchronized with the saved stable version so
    // /api/update never silently stalls at HTTP 204 after a release.
    if (channel === "stable" && body?.syncStableFeed !== false) {
      await db
        .prepare(
          "INSERT INTO release_config (key, value) VALUES ('stable_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
        )
        .bind(appVersion)
        .run();
    }

    const policy = body?.releaseConfig;
    if (policy && typeof policy === "object") {
      const setPolicy = async (key, value) => {
        await db
          .prepare(
            "INSERT INTO release_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
          )
          .bind(key, String(value))
          .run();
      };
      if (typeof policy.requireSignatures === "boolean") {
        await setPolicy("require_signatures", policy.requireSignatures ? "1" : "0");
      }
      if (/^\d+\.\d+\.\d+$/.test(String(policy.signatureRequiredVersion || ""))) {
        await setPolicy("signature_required_version", String(policy.signatureRequiredVersion));
      }
      if (/^\d+\.\d+\.\d+$/.test(String(policy.minSupportedVersion || ""))) {
        await setPolicy("min_supported_version", String(policy.minSupportedVersion));
      }
      for (const [key, min, max] of [
        ["session_min_seconds", 60, 3600],
        ["session_max_seconds", 3600, 86400],
        ["subnet_device_burst", 1, 500],
      ]) {
        if (policy[key] !== undefined && Number.isFinite(Number(policy[key]))) {
          await setPolicy(key, toInteger(policy[key], min, max, min));
        }
      }
    }

    await audit("release.update", `${appVersion}/${installerVersion}`, `channel=${channel}${policy ? " policy" : ""}`);
    return jsonResponse(
      {
        success: true,
        appVersion,
        installerVersion,
        channel,
        releaseConfig: await readReleaseConfig(db),
      },
      200,
      origin
    );
  }

  const setReleaseConfig = async (key, value) => {
    await db
      .prepare(
        "INSERT INTO release_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      )
      .bind(key, String(value))
      .run();
  };

  if (path === "admin/release/promote" && method === "POST") {
    const body = ctx.body;
    const version = cleanText(body?.version, 20);
    // Two-step confirmation: the client must echo the exact version it is promoting.
    const confirm = cleanText(body?.confirm, 20);
    const rollout = Number(body?.rollout);
    if (!/^\d+\.\d+\.\d+$/.test(version) || confirm !== version) {
      return jsonResponse({ success: false, error: "Promotion confirmation does not match." }, 400, origin);
    }
    if (!Number.isInteger(rollout) || ![10, 25, 50, 100].includes(rollout)) {
      return jsonResponse({ success: false, error: "Rollout must be 10, 25, 50, or 100 percent." }, 400, origin);
    }
    const release = await readReleaseConfig(db);
    if (release.betaVersion !== version) {
      return jsonResponse({ success: false, error: "Version is not the current public beta." }, 409, origin);
    }
    // Fail closed: a beta that never passed the automated gate can never be promoted.
    if (!/^[0-9a-f]{64}$/i.test(release.betaGateSha)) {
      return jsonResponse({ success: false, error: "Beta release has no passing gate report." }, 409, origin);
    }
    await setReleaseConfig("stable_version", version);
    await setReleaseConfig("stable_rollout_pct", String(rollout));
    // Close the beta window: the promoted build now flows through the stable feed only.
    await setReleaseConfig("beta_rollout_pct", "0");
    await setState(db, "release_channel", "stable");
    await setState(db, "app_version", version);
    await setState(db, "installer_version", version);
    await audit("release.promote", version, `rollout=${rollout}% gate=${release.betaGateSha.slice(0, 12)}`);
    return jsonResponse(
      {
        success: true,
        version,
        rollout,
        releaseConfig: await readReleaseConfig(db),
      },
      200,
      origin
    );
  }

  if (path === "admin/release/rollout" && method === "POST") {
    const body = ctx.body;
    const channel = cleanText(body?.channel, 16);
    const pct = Number(body?.pct);
    if (!["stable", "beta"].includes(channel) || !Number.isInteger(pct) || ![0, 10, 25, 50, 100].includes(pct)) {
      return jsonResponse({ success: false, error: "Invalid rollout configuration." }, 400, origin);
    }
    const release = await readReleaseConfig(db);
    if (channel === "beta" && !release.betaVersion) {
      return jsonResponse({ success: false, error: "No beta release is published." }, 409, origin);
    }
    await setReleaseConfig(`${channel}_rollout_pct`, String(pct));
    await audit("release.rollout", channel, `${pct}%`);
    return jsonResponse({ success: true, channel, pct }, 200, origin);
  }

  if (path === "admin/release/halt" && method === "POST") {
    const body = ctx.body;
    const channel = cleanText(body?.channel, 16);
    if (!["stable", "beta"].includes(channel)) {
      return jsonResponse({ success: false, error: "Invalid channel." }, 400, origin);
    }
    await setReleaseConfig(`${channel}_rollout_pct`, "0");
    await audit("release.halt", channel, "rollout halted at 0%");
    return jsonResponse({ success: true, channel, pct: 0 }, 200, origin);
  }

  /* ---------------- members ---------------- */

  if (path === "admin/members" && method === "GET") {
    const q = cleanText(url.searchParams.get("q"), 64);
    const status = cleanText(url.searchParams.get("status"), 20) || "all";
    const os = cleanText(url.searchParams.get("os"), 20) || "all";
    const sort = MEMBER_SORTS[cleanText(url.searchParams.get("sort"), 16)] || MEMBER_SORTS.quests;
    const limit = toInteger(url.searchParams.get("limit"), 1, 500, 200);

    const where = [];
    const binds = [];
    if (q) {
      // Search opaque identifiers plus admin-only custom labels/notes.
      const normalized = q.toUpperCase().startsWith("LQ-") ? q.slice(3).toLowerCase() : q;
      where.push("(m.id LIKE ? OR m.device_hash LIKE ? OR LOWER(COALESCE(dl.label, '')) LIKE ? OR LOWER(COALESCE(dl.note, '')) LIKE ?)");
      binds.push(`${q}%`, `${normalized}%`, `%${q.toLowerCase()}%`, `%${q.toLowerCase()}%`);
    }
    if (os === "macos" || os === "windows" || os === "linux") {
      where.push("LOWER(m.platform) LIKE ?");
      binds.push(`%${os}%`);
    }
    if (status === "flagged") where.push("COALESCE(t.flagged, 0) = 1");
    if (status === "approved") where.push("COALESCE(m.is_approved, 0) = 1");
    if (status === "temp") where.push(`${BAN_ACTIVE_JOIN} = 'TEMP'`);
    if (status === "perm") where.push(`${BAN_ACTIVE_JOIN} = 'PERM'`);
    if (status === "shadow") where.push(`${BAN_ACTIVE_JOIN} = 'SHADOW'`);
    if (status === "active" || status === "active7d") {
      const sevenDaysAgoIso = new Date(Date.now() - 7 * 86400_000).toISOString();
      where.push("(m.last_active_at >= ? OR m.created_at >= ? OR COALESCE(t.last_event_ts, 0) >= ?)");
      binds.push(sevenDaysAgoIso, sevenDaysAgoIso, Date.now() - 7 * 86400_000);
    }
    if (status === "active24h") {
      const dayIso = new Date(Date.now() - 86400_000).toISOString();
      where.push("(m.last_active_at >= ? OR m.created_at >= ?)");
      binds.push(dayIso, dayIso);
    }
    if (status === "inactive30to60") {
      const d30 = new Date(Date.now() - 30 * 86400_000).toISOString();
      const d60 = new Date(Date.now() - 60 * 86400_000).toISOString();
      where.push("COALESCE(NULLIF(m.last_active_at, ''), m.created_at) < ? AND COALESCE(NULLIF(m.last_active_at, ''), m.created_at) >= ?");
      binds.push(d30, d60);
    }
    if (status === "inactive60to90") {
      const d60 = new Date(Date.now() - 60 * 86400_000).toISOString();
      const d90 = new Date(Date.now() - 90 * 86400_000).toISOString();
      where.push("COALESCE(NULLIF(m.last_active_at, ''), m.created_at) < ? AND COALESCE(NULLIF(m.last_active_at, ''), m.created_at) >= ?");
      binds.push(d60, d90);
    }
    if (status === "dead90d") {
      const d90 = new Date(Date.now() - 90 * 86400_000).toISOString();
      where.push("(COALESCE(NULLIF(m.last_active_at, ''), m.created_at) < ? OR COALESCE(NULLIF(m.last_active_at, ''), m.created_at) = '')");
      binds.push(d90);
    }
    if (status === "hasOrbs") where.push("COALESCE(s.total_orbs, 0) > 0");
    if (status === "noOrbs") where.push("COALESCE(s.total_orbs, 0) = 0");
    if (status === "neverCompleted") where.push("COALESCE(s.total_quests, 0) = 0");

    const sql = `SELECT m.id, m.device_hash, m.platform, m.client_version, m.status,
        m.last_active_at, COALESCE(m.is_approved, 0) AS is_approved,
        COALESCE(s.total_quests,0) AS total_quests, COALESCE(s.total_minutes,0) AS total_minutes,
        COALESCE(s.total_orbs,0) AS total_orbs, COALESCE(s.favorite_game,'General Quests') AS favorite_game,
        COALESCE(t.risk_score,0) AS risk_score, COALESCE(t.flagged,0) AS flagged, COALESCE(t.last_event_at,'') AS last_event_at,
        COALESCE(t.network_hash,'') AS network_hash, COALESCE(t.subnet_hash,'') AS subnet_hash, COALESCE(t.hwid_hash,'') AS hwid_hash,
        COALESCE(t.hwid_challenge_pending,0) AS hwid_challenge_pending,
        EXISTS(SELECT 1 FROM device_keys dk WHERE dk.device_hash = m.device_hash) AS has_ed25519,
        COALESCE(mod.status,'clear') AS moderation_status,
        COALESCE(dl.label,'') AS admin_label,
        COALESCE(dl.note,'') AS admin_note,
        ${BAN_ACTIVE_JOIN} AS ban_mode
      FROM members m
      LEFT JOIN member_stats s ON s.member_id = m.id
      LEFT JOIN telemetry t ON t.member_id = m.id
      LEFT JOIN moderation mod ON mod.member_id = m.id
      LEFT JOIN device_labels dl ON dl.member_id = m.id
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY ${sort} LIMIT ?`;
    let result;
    try {
      result = await db.prepare(sql).bind(...binds, limit).all();
    } catch (err) {
      // Safe fallback if optional table/column has edge discrepancy
      const fallbackSql = `SELECT m.id, m.device_hash, m.platform, m.client_version, m.status,
          m.last_active_at,
          COALESCE(s.total_quests,0) AS total_quests, COALESCE(s.total_minutes,0) AS total_minutes,
          COALESCE(s.total_orbs,0) AS total_orbs, COALESCE(s.favorite_game,'General Quests') AS favorite_game,
          COALESCE(t.risk_score,0) AS risk_score, COALESCE(t.flagged,0) AS flagged, COALESCE(t.last_event_at,'') AS last_event_at,
          COALESCE(t.network_hash,'') AS network_hash, COALESCE(t.subnet_hash,'') AS subnet_hash, COALESCE(t.hwid_hash,'') AS hwid_hash,
          COALESCE(t.hwid_challenge_pending,0) AS hwid_challenge_pending,
          0 AS has_ed25519,
          'clear' AS moderation_status,
          NULL AS ban_mode
        FROM members m
        LEFT JOIN member_stats s ON s.member_id = m.id
        LEFT JOIN telemetry t ON t.member_id = m.id
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY ${sort} LIMIT ?`;
      result = await db.prepare(fallbackSql).bind(...binds, limit).all();
    }
    const members = (result.results || []).map(memberRow);
    if (url.searchParams.get("format") === "csv") {
      const csvCell = (val) => {
        const s = String(val ?? "");
        const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
        return `"${safe.replace(/"/g, '""')}"`;
      };
      const header = ["id", "deviceLabel", "platform", "clientVersion", "status", "totalQuests", "totalOrbs", "totalMinutes", "favoriteGame", "riskScore", "flagged", "banMode", "lastActiveAt"];
      const lines = [header.join(",")];
      for (const m of members) {
        lines.push(header.map((k) => csvCell(m[k])).join(","));
      }
      return new Response(lines.join("\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="lunarquest-users.csv"',
          "Cache-Control": "no-store, max-age=0",
          "X-Content-Type-Options": "nosniff",
          "X-Frame-Options": "DENY",
          "Referrer-Policy": "no-referrer",
          "Cross-Origin-Resource-Policy": "same-origin",
        },
      });
    }
    return jsonResponse({ success: true, members, count: members.length }, 200, origin);
  }

  if (path === "admin/members/detail" && method === "GET") {
    const memberId = cleanText(url.searchParams.get("userId"), 64);
    const member = await db
      .prepare(
        `SELECT m.id, m.device_hash, m.platform, m.client_version, m.status, m.created_at, m.last_active_at,
                COALESCE(s.total_quests,0) AS total_quests, COALESCE(s.total_minutes,0) AS total_minutes,
                COALESCE(s.total_orbs,0) AS total_orbs, COALESCE(s.favorite_game,'General Quests') AS favorite_game
         FROM members m LEFT JOIN member_stats s ON s.member_id = m.id WHERE m.id = ?`
      )
      .bind(memberId)
      .first();
    if (!member) return jsonResponse({ success: false, error: "Member not found." }, 404, origin);
    const telemetry = await db.prepare("SELECT * FROM telemetry WHERE member_id = ?").bind(memberId).first();
    let deviceKey = null;
    try {
      deviceKey = await db
        .prepare("SELECT public_key, first_seen FROM device_keys WHERE device_hash = ?")
        .bind(member.device_hash)
        .first();
    } catch {}
    const bans = await db
      .prepare("SELECT * FROM bans WHERE active = 1 AND (member_id = ? OR (device_hash <> '' AND device_hash = ?) OR (network_hash <> '' AND network_hash = ?)) ORDER BY created_at DESC")
      .bind(memberId, member.device_hash || "", telemetry?.network_hash || "")
      .all();
    let labelRow = null;
    try {
      labelRow = await db.prepare("SELECT label, note FROM device_labels WHERE member_id = ?").bind(memberId).first();
    } catch {}
    const flags = await db
      .prepare("SELECT * FROM abuse_flags WHERE member_id = ? ORDER BY resolved ASC, created_at DESC LIMIT 50")
      .bind(memberId)
      .all();
    const days = Math.max(1, Math.ceil((Date.now() - new Date(member.created_at || Date.now()).getTime()) / 86400_000));
    let clusterSize = 1;
    if (telemetry?.subnet_hash) {
      try {
        const clusterRow = await db
          .prepare("SELECT COUNT(*) AS c FROM telemetry WHERE subnet_hash = ? AND subnet_hash <> ''")
          .bind(telemetry.subnet_hash)
          .first();
        clusterSize = Math.max(1, Number(clusterRow?.c || 1));
      } catch {}
    }
    return jsonResponse(
      {
        success: true,
        member: memberRow({
          ...member,
          risk_score: telemetry?.risk_score || 0,
          flagged: telemetry?.flagged || 0,
          last_event_at: telemetry?.last_event_at || "",
          network_hash: telemetry?.network_hash || "",
          subnet_hash: telemetry?.subnet_hash || "",
          hwid_hash: telemetry?.hwid_hash || "",
          hwid_challenge_pending: telemetry?.hwid_challenge_pending || 0,
          has_ed25519: Boolean(deviceKey),
          admin_label: labelRow?.label || "",
          admin_note: labelRow?.note || "",
        }),
        telemetry: {
          riskScore: Number(telemetry?.risk_score || 0),
          flagged: Boolean(telemetry?.flagged),
          lastEventAt: telemetry?.last_event_at || "",
          orbs1h: Number(telemetry?.orbs_1h || 0),
          subnetHash: telemetry?.subnet_hash || "",
          asn: Number(telemetry?.asn || 0),
          updatedAt: telemetry?.updated_at || "",
        },
        clusterSize,
        deviceKey: deviceKey ? { pubkey: deviceKey.public_key || deviceKey.pubkey, registeredAt: deviceKey.first_seen || deviceKey.created_at } : null,
        questsPerDay: (Number(member.total_quests || 0) / days).toFixed(2),
        bans: bans.results || [],
        flags: flags.results || [],
      },
      200,
      origin
    );
  }

  if (path === "admin/members/events" && method === "GET") {
    const memberId = cleanText(url.searchParams.get("userId"), 64);
    const result = await db
      .prepare(
        "SELECT id, game_id, game_name, quest_title, method, duration_minutes, orbs AS orbs_earned, completed_at FROM events WHERE member_id = ? ORDER BY completed_at DESC LIMIT 250"
      )
      .bind(memberId)
      .all();
    return jsonResponse({ success: true, events: result.results || [] }, 200, origin);
  }

  if (path === "admin/members/event/revoke" && method === "POST") {
    const body = ctx.body;
    const memberId = cleanText(body?.userId, 64);
    const eventId = cleanText(body?.eventId, 64);
    if (!memberId || !eventId) return jsonResponse({ success: false, error: "Event id required." }, 400, origin);
    await db.prepare("DELETE FROM events WHERE id = ? AND member_id = ?").bind(eventId, memberId).run();
    await recomputeMemberStats(db, memberId);
    await audit("member.event_revoke", memberId, eventId);
    return jsonResponse({ success: true }, 200, origin);
  }

  if (path === "admin/members/action" && method === "POST") {
    const body = ctx.body;
    const memberId = cleanText(body?.userId, 64);
    const action = cleanText(body?.action, 24);
    const member = await db.prepare("SELECT * FROM members WHERE id = ?").bind(memberId).first();
    if (!member) return jsonResponse({ success: false, error: "Member not found." }, 404, origin);
    const reason = cleanText(body?.reason, 200);
    const telemetry = await db.prepare("SELECT network_hash FROM telemetry WHERE member_id = ?").bind(memberId).first();
    const networkHash = telemetry?.network_hash || "";

    if (action === "shadow_ban" || action === "shadow") {
      await enforceMember(db, {
        memberId,
        deviceHash: member.device_hash,
        networkHash,
        mode: "SHADOW",
        reason: reason || "Shadow-ban issued from member drawer.",
      });
      await bumpCacheEpoch(db);
      await audit("member.shadow_ban", memberId, reason || "shadow ban");
      return jsonResponse({ success: true, mode: "SHADOW" }, 200, origin);
    }
    if (action === "temp_ban" || action === "temp") {
      const hours = TEMP_HOURS[body?.duration] || 24;
      const expiresAt = new Date(Date.now() + hours * 3600_000).toISOString();
      await enforceMember(db, {
        memberId,
        deviceHash: member.device_hash,
        networkHash,
        mode: "TEMP",
        reason: reason || "Temporary ban issued from member drawer.",
        expiresAt,
      });
      await bumpCacheEpoch(db);
      await audit("member.temp_ban", memberId, `TEMP ${hours}h: ${reason || "temporary ban"}`);
      return jsonResponse({ success: true, mode: "TEMP", expiresAt }, 200, origin);
    }
    if (action === "perm_ban" || action === "perm") {
      await enforceMember(db, {
        memberId,
        deviceHash: member.device_hash,
        networkHash,
        mode: "PERM",
        reason: reason || "Permanent ban issued from member drawer.",
      });
      await bumpCacheEpoch(db);
      await audit("member.perm_ban", memberId, reason || "perm ban");
      return jsonResponse({ success: true, mode: "PERM" }, 200, origin);
    }
    if (action === "hwid_ban" || action === "perm_hwid") {
      const banReason = reason || "Hardware ban issued by administrator.";
      await db
        .prepare(
          `INSERT INTO telemetry (member_id, device_hash, updated_at, hwid_challenge_pending)
           VALUES (?, ?, ?, 1)
           ON CONFLICT(member_id) DO UPDATE SET hwid_challenge_pending = 1, updated_at = excluded.updated_at`
        )
        .bind(memberId, member.device_hash, nowIso())
        .run();
      await db.prepare("DELETE FROM hwid_challenges WHERE member_id = ?").bind(memberId).run();
      await insertBan(db, {
        memberId,
        deviceHash: member.device_hash,
        networkHash,
        mode: "HWID_PENDING",
        reason: banReason,
      });
      await addAbuseFlag(db, { memberId, deviceHash: member.device_hash, kind: "hwid_challenge", detail: banReason, risk: 100 });
      await bumpCacheEpoch(db);
      await audit("member.hwid_ban", memberId, banReason);
      return jsonResponse({ success: true, hwidChallengeIssued: true }, 200, origin);
    }
    if (action === "unban" || action === "lift_ban") {
      await db.prepare("UPDATE bans SET active = 0 WHERE member_id = ? OR (device_hash <> '' AND device_hash = ?)").bind(memberId, member.device_hash || "").run();
      await db.prepare("UPDATE abuse_flags SET resolved = 1 WHERE member_id = ? OR (device_hash <> '' AND device_hash = ?)").bind(memberId, member.device_hash || "").run();
      await db.prepare("DELETE FROM hwid_challenges WHERE member_id = ?").bind(memberId).run();
      await db.prepare("UPDATE telemetry SET hwid_challenge_pending = 0, flagged = 0, risk_score = 0, updated_at = ? WHERE member_id = ?").bind(nowIso(), memberId).run();
      await restoreProfileIfClean(db, memberId, member.device_hash || "");
      await bumpCacheEpoch(db);
      await audit("member.unban", memberId, "all bans and hardware locks lifted");
      return jsonResponse({ success: true, unbanned: true }, 200, origin);
    }
    if (action === "set_approved") {
      const approved = reason === "1" || reason === "true" || body?.approved === true ? 1 : 0;
      await db.prepare("UPDATE members SET is_approved = ? WHERE id = ?").bind(approved, memberId).run();
      await audit("member.set_approved", memberId, approved ? "approved for beta extreme claim" : "approval revoked");
      return jsonResponse({ success: true, isApproved: Boolean(approved) }, 200, origin);
    }
    if (action === "clawback") {
      await clawbackMember(db, memberId, member.device_hash);
      await bumpCacheEpoch(db);
      await audit("member.clawback", memberId, reason || "score clawback");
      return jsonResponse({ success: true, clawedBack: true }, 200, origin);
    }
    if (action === "flag") {
      await db.prepare("UPDATE telemetry SET flagged = 1, updated_at = ? WHERE member_id = ?").bind(nowIso(), memberId).run();
      await addAbuseFlag(db, { memberId, deviceHash: member.device_hash, kind: "manual", detail: reason, risk: 80 });
      await audit("member.flag", memberId, reason);
      return jsonResponse({ success: true }, 200, origin);
    }
    if (action === "reset") {
      await db.prepare("DELETE FROM events WHERE member_id = ?").bind(memberId).run();
      await recomputeMemberStats(db, memberId);
      await db
        .prepare("UPDATE telemetry SET risk_score = 0, flagged = 0, last_event_at = '', orbs_1h = 0, updated_at = ? WHERE member_id = ?")
        .bind(nowIso(), memberId)
        .run();
      await bumpCacheEpoch(db);
      await audit("member.reset", memberId, "stats zeroed");
      return jsonResponse({ success: true }, 200, origin);
    }
    if (action === "recalculate") {
      await recomputeMemberStats(db, memberId);
      const stats = await db.prepare("SELECT * FROM member_stats WHERE member_id = ?").bind(memberId).first();
      await audit("member.recalculate", memberId, "totals recomputed from events");
      return jsonResponse(
        {
          success: true,
          totals: {
            quests: Number(stats?.total_quests || 0),
            minutes: Number(stats?.total_minutes || 0),
            orbs: Number(stats?.total_orbs || 0),
          },
        },
        200,
        origin
      );
    }
    if (action === "purge" || action === "erase") {
      await purgeSupportMediaForDevice(db, env, member?.device_hash || "").catch(() => undefined);
      await eraseMember(db, memberId, member?.device_hash || "");
      await db.prepare("DELETE FROM device_labels WHERE member_id = ?").bind(memberId).run().catch(() => undefined);
      await bumpCacheEpoch(db);
      await audit("member.purge", memberId, "GDPR full profile erase");
      return jsonResponse({ success: true, purged: true }, 200, origin);
    }
    if (action === "export") {
      const events = await db.prepare("SELECT * FROM events WHERE member_id = ? ORDER BY completed_at DESC LIMIT 5000").bind(memberId).all();
      await audit("member.export", memberId, "member JSON exported");
      return jsonResponse({ success: true, member, events: events.results || [] }, 200, origin);
    }
    return jsonResponse({ success: false, error: "Unknown action." }, 400, origin);
  }

  /* ---------------- bans ---------------- */

  if (path === "admin/bans" && method === "GET") {
    await expireBans(db);
    const result = await db.prepare("SELECT * FROM bans ORDER BY active DESC, created_at DESC LIMIT 500").all();
    const bans = (result.results || []).map((b) => ({ ...b, ...deviceIdentity(b.device_hash, b.member_id) }));
    return jsonResponse({ success: true, bans }, 200, origin);
  }

  if (path === "admin/bans" && method === "POST") {
    const body = ctx.body;
    const rawMode = cleanText(body?.mode, 16).toUpperCase();
    const isHwid = rawMode === "HWID" || rawMode === "HWID_PENDING";
    const mode = isHwid ? "HWID_PENDING" : rawMode;
    const reason = cleanText(body?.reason, 240);
    if ((!BAN_MODES.has(mode) && !isHwid) || reason.length < 3) {
      return jsonResponse({ success: false, error: "A valid mode and reason are required." }, 400, origin);
    }
    let deviceHash = cleanText(body?.deviceHash, 64);
    let networkHash = cleanText(body?.networkHash, 64);
    let memberId = cleanText(body?.userId, 64);
    // Allow short LQ-XXXX device codes or hash prefixes by resolving to the matching member.
    if (deviceHash && !/^[a-f0-9]{64}$/.test(deviceHash)) {
      const codePrefix = deviceHash.toUpperCase().startsWith("LQ-")
        ? deviceHash.slice(3).toLowerCase()
        : deviceHash.toLowerCase();
      if (/^[a-f0-9]{4,63}$/.test(codePrefix)) {
        const matched = await db
          .prepare("SELECT id, device_hash FROM members WHERE device_hash LIKE ? LIMIT 2")
          .bind(`${codePrefix}%`)
          .all();
        const rows = matched.results || [];
        if (rows.length === 1) {
          deviceHash = rows[0].device_hash;
          memberId = memberId || rows[0].id;
        } else if (rows.length > 1) {
          return jsonResponse({ success: false, error: "Multiple devices match that prefix; use a longer ID or usr_ ID." }, 409, origin);
        } else {
          return jsonResponse({ success: false, error: "No device matched that LQ-code / hash prefix." }, 404, origin);
        }
      } else {
        return jsonResponse({ success: false, error: "Invalid ban target hash or device code." }, 400, origin);
      }
    }
    if (networkHash && !/^[a-f0-9]{64}$/.test(networkHash)) {
      return jsonResponse({ success: false, error: "Invalid ban target hash." }, 400, origin);
    }
    if (memberId && (!deviceHash || !networkHash)) {
      const member = await db.prepare("SELECT * FROM members WHERE id = ?").bind(memberId).first();
      if (!member) return jsonResponse({ success: false, error: "Member not found." }, 404, origin);
      deviceHash = deviceHash || member.device_hash;
      if (!networkHash) {
        const telemetry = await db.prepare("SELECT network_hash FROM telemetry WHERE member_id = ?").bind(memberId).first();
        networkHash = networkHash || telemetry?.network_hash || "";
      }
    }
    if (!deviceHash && !networkHash) {
      return jsonResponse({ success: false, error: "A device or network hash is required." }, 400, origin);
    }
    let expiresAt = "";
    if (mode === "TEMP") {
      const hours = TEMP_HOURS[body?.duration] || 24;
      expiresAt = new Date(Date.now() + hours * 3600_000).toISOString();
    }
    if (isHwid && memberId) {
      await db
        .prepare(
          `INSERT INTO telemetry (member_id, device_hash, updated_at, hwid_challenge_pending)
           VALUES (?, ?, ?, 1)
           ON CONFLICT(member_id) DO UPDATE SET hwid_challenge_pending = 1, updated_at = excluded.updated_at`
        )
        .bind(memberId, deviceHash, nowIso())
        .run();
      await db.prepare("DELETE FROM hwid_challenges WHERE member_id = ?").bind(memberId).run();
    }
    const id = await insertBan(db, { memberId, deviceHash, networkHash, mode, reason, expiresAt });
    if (memberId) {
      await setModerationStatus(db, memberId, "banned", `${mode}: ${reason}`);
      await db.prepare("UPDATE members SET status = 'banned' WHERE id = ?").bind(memberId).run();
    }
    await bumpCacheEpoch(db);
    await audit("ban.create", memberId || deviceHash.slice(0, 12), `${mode} ${reason}`);
    return jsonResponse({ success: true, id, mode, expiresAt }, 200, origin);
  }

  if (path === "admin/bans/lift" && method === "POST") {
    const body = ctx.body;
    const id = cleanText(body?.id, 64);
    let memberId = "";
    let deviceHash = cleanText(body?.deviceHash, 64);
    let networkHash = cleanText(body?.networkHash, 64);
    if (id) {
      const ban = await db.prepare("SELECT * FROM bans WHERE id = ?").bind(id).first();
      if (!ban) return jsonResponse({ success: false, error: "Ban not found." }, 404, origin);
      memberId = ban.member_id || "";
      deviceHash = ban.device_hash;
      networkHash = ban.network_hash;
      await db.prepare("UPDATE bans SET active = 0 WHERE id = ?").bind(id).run();
    } else {
      if (!deviceHash && !networkHash) return jsonResponse({ success: false, error: "Ban id required." }, 400, origin);
      await db
        .prepare("UPDATE bans SET active = 0 WHERE (device_hash <> '' AND device_hash = ?) OR (network_hash <> '' AND network_hash = ?)")
        .bind(deviceHash, networkHash)
        .run();
    }
    await restoreProfileIfClean(db, memberId, deviceHash, networkHash);
    await bumpCacheEpoch(db);
    await audit("ban.lift", id || deviceHash.slice(0, 12), "ban lifted");
    return jsonResponse({ success: true }, 200, origin);
  }

  if (path === "admin/bans/bulk" && method === "POST") {
    const body = ctx.body;
    if (!body || !Array.isArray(body.userIds)) return jsonResponse({ success: false, error: "Invalid body." }, 400, origin);
    const mode = cleanText(body?.mode, 16).toUpperCase() === "TEMP" ? "TEMP" : "PERM";
    const reason = cleanText(body?.reason, 240) || "bulk moderation";
    let count = 0;
    for (const raw of body.userIds.slice(0, 200)) {
      const memberId = cleanText(raw, 64);
      const member = await db.prepare("SELECT * FROM members WHERE id = ?").bind(memberId).first();
      if (!member) continue;
      const telemetry = await db.prepare("SELECT network_hash FROM telemetry WHERE member_id = ?").bind(memberId).first();
      const expiresAt =
        mode === "TEMP" ? new Date(Date.now() + (TEMP_HOURS[body?.duration] || 24) * 3600_000).toISOString() : "";
      await insertBan(db, {
        memberId,
        deviceHash: member.device_hash,
        networkHash: telemetry?.network_hash || "",
        mode,
        reason,
        expiresAt,
      });
      if (mode === "PERM") {
        await clawbackMember(db, memberId, member.device_hash || "");
      }
      await setModerationStatus(db, memberId, "banned", `${mode}: ${reason}`);
      await db.prepare("UPDATE members SET status = 'banned' WHERE id = ?").bind(memberId).run();
      count += 1;
    }
    await bumpCacheEpoch(db);
    await audit("ban.bulk", `${count} members`, mode === "PERM" ? `${mode} ${reason}; scores wiped` : `${mode} ${reason}`);
    return jsonResponse({ success: true, banned: count }, 200, origin);
  }

  if (path === "admin/members/label" && method === "POST") {
    const body = ctx.body;
    const memberId = cleanText(body?.userId, 64);
    const label = cleanText(body?.label, 64);
    const note = cleanText(body?.note, 280);
    if (!memberId) return jsonResponse({ success: false, error: "userId required." }, 400, origin);
    await db
      .prepare(
        `INSERT INTO device_labels (member_id, label, note, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(member_id) DO UPDATE SET label = excluded.label, note = excluded.note, updated_at = excluded.updated_at`
      )
      .bind(memberId, label, note, nowIso())
      .run();
    await audit("member.label", memberId, label || "(cleared)");
    return jsonResponse({ success: true, label, note }, 200, origin);
  }

  /* ---------------- abuse flags ---------------- */

  if (path === "admin/abuse/flags" && method === "GET") {
    const result = await db
      .prepare(
        `SELECT f.* FROM abuse_flags f
         ORDER BY f.resolved ASC, f.created_at DESC LIMIT 300`
      )
      .all();
    return jsonResponse({ success: true, flags: result.results || [] }, 200, origin);
  }

  if (path === "admin/abuse/flags/resolve" && method === "POST") {
    const id = cleanText(ctx.body?.id, 64);
    if (!id) return jsonResponse({ success: false, error: "Flag id required." }, 400, origin);
    await db.prepare("UPDATE abuse_flags SET resolved = 1 WHERE id = ?").bind(id).run();
    await audit("flag.resolve", id, "abuse flag resolved");
    return jsonResponse({ success: true }, 200, origin);
  }

  /* ---------------- audit ---------------- */

  if (path === "admin/audit" && method === "GET") {
    const limit = toInteger(url.searchParams.get("limit"), 1, 500, 200);
    const result = await db.prepare("SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT ?").bind(limit).all();
    return jsonResponse({ success: true, logs: result.results || [] }, 200, origin);
  }

  /* ---------------- support ---------------- */

  if (path === "admin/support" && method === "GET") {
    const status = url.searchParams.get("status") || "all";
    const q = cleanText(url.searchParams.get("q"), 64);
    const limit = toInteger(url.searchParams.get("limit"), 1, 200, 100);
    const select = `SELECT sr.*,
        (SELECT COUNT(*) FROM support_attachments a WHERE a.ticket_id = sr.ticket_id) AS attachment_count
       FROM support_requests sr`;
    const where = [];
    const binds = [];
    if (status !== "all" && SUPPORT_STATUSES.has(status)) {
      where.push("sr.status = ?");
      binds.push(status);
    }
    if (q) {
      where.push("(sr.ticket_id LIKE ? OR sr.title LIKE ? OR sr.platform LIKE ? OR sr.client_version LIKE ?)");
      const like = `%${q}%`;
      binds.push(like, like, like, like);
    }
    const sql = `${select}${where.length ? ` WHERE ${where.join(" AND ")}` : ""} ORDER BY sr.created_at DESC LIMIT ?`;
    const rows = await db.prepare(sql).bind(...binds, limit).all();
    const counts = await db.prepare("SELECT status, COUNT(*) AS count FROM support_requests GROUP BY status").all();
    return jsonResponse({ success: true, requests: rows.results || [], counts: counts.results || [] }, 200, origin);
  }

  if (path === "admin/support/detail" && method === "GET") {
    const id = cleanText(url.searchParams.get("id"), 64);
    const ticket = await db.prepare("SELECT * FROM support_requests WHERE id = ?").bind(id).first();
    if (!ticket) return jsonResponse({ success: false, error: "Ticket not found." }, 404, origin);
    const notes = await db.prepare("SELECT * FROM support_notes WHERE ticket_id = ? ORDER BY created_at ASC").bind(ticket.ticket_id).all();
    const attachments = await db
      .prepare(
        `SELECT id, file_name, mime_type, byte_size, width, height, created_at
           FROM support_attachments WHERE ticket_id = ? ORDER BY created_at ASC`
      )
      .bind(ticket.ticket_id)
      .all();
    return jsonResponse(
      { success: true, ticket, notes: notes.results || [], attachments: attachments.results || [] },
      200,
      origin
    );
  }

  if (path.startsWith("admin/support/attachments/") && method === "GET") {
    const attachmentId = cleanText(path.slice("admin/support/attachments/".length), 64);
    if (!isSafeAttachmentId(attachmentId)) {
      return jsonResponse({ success: false, error: "Invalid attachment." }, 400, origin);
    }
    const attachment = await db
      .prepare("SELECT * FROM support_attachments WHERE id = ?")
      .bind(attachmentId)
      .first();
    if (!attachment) return jsonResponse({ success: false, error: "Attachment not found." }, 404, origin);
    const bucket = env?.SUPPORT_MEDIA;
    if (!bucket) {
      return jsonResponse({ success: false, error: "Attachment storage is not configured." }, 503, origin);
    }
    const object = await bucket.get(attachment.r2_key);
    if (!object) {
      // Metadata without bytes is a dangling row; remove it so the drawer stops asking.
      await db.prepare("DELETE FROM support_attachments WHERE id = ?").bind(attachmentId).run();
      return jsonResponse({ success: false, error: "Attachment bytes are unavailable." }, 404, origin);
    }
    const fileName = sanitizeAttachmentName(attachment.file_name, attachment.mime_type);
    return new Response(object.body, {
      status: 200,
      headers: {
        "Content-Type": attachment.mime_type || "application/octet-stream",
        "Content-Length": String(attachment.byte_size || 0),
        "Content-Disposition": `inline; filename="${fileName}"`,
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Cache-Control": "no-store, max-age=0",
        "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; sandbox",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  if (path === "admin/support/purge" && method === "POST") {
    // Retention: media for resolved tickets older than 30 days is destroyed, metadata included.
    const stale = await db
      .prepare(
        `SELECT id FROM support_requests
          WHERE status = 'resolved'
            AND updated_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days')
          LIMIT 50`
      )
      .all();
    const ids = (stale.results || []).map((row) => row.id);
    const purged = await purgeSupportMedia(db, env, ids);
    await audit("support.purge", `${purged} attachment(s)`, `${ids.length} resolved ticket(s) older than 30 days`);
    return jsonResponse({ success: true, tickets: ids.length, attachments: purged }, 200, origin);
  }

  if (path === "admin/support/status" && method === "POST") {
    const body = ctx.body;
    const status = String(body?.status || "");
    const ids = Array.isArray(body?.ids) ? body.ids : body?.id ? [body.id] : [];
    if (!SUPPORT_STATUSES.has(status) || ids.length < 1 || ids.length > 50) {
      return jsonResponse({ success: false, error: "Invalid support update." }, 400, origin);
    }
    const cleanIds = ids.map((id) => cleanText(id, 64)).filter((id) => /^sup_[a-z0-9-]{8,64}$/i.test(id));
    if (cleanIds.length !== ids.length) {
      return jsonResponse({ success: false, error: "Invalid support record." }, 400, origin);
    }
    const now = nowIso();
    await db.batch(
      cleanIds.map((id) => db.prepare("UPDATE support_requests SET status = ?, updated_at = ? WHERE id = ?").bind(status, now, id))
    );
    // Spam classification is also a media deletion: never keep screenshots for junk tickets.
    const purged = status === "spam" ? await purgeSupportMedia(db, env, cleanIds) : 0;
    await audit("support.status", cleanIds.join(",").slice(0, 128), `${status}${purged ? ` media_purged=${purged}` : ""}`);
    return jsonResponse({ success: true, updated: cleanIds.length, status, attachmentsPurged: purged }, 200, origin);
  }

  if (path === "admin/support/delete" && method === "POST") {
    const body = ctx.body;
    const ids = Array.isArray(body?.ids) ? body.ids : body?.id ? [body.id] : [];
    const cleanIds = ids.map((id) => cleanText(id, 64)).filter((id) => /^sup_[a-z0-9-]{8,64}$/i.test(id));
    if (!cleanIds.length || cleanIds.length !== ids.length || cleanIds.length > 50) {
      return jsonResponse({ success: false, error: "Invalid support record." }, 400, origin);
    }
    // Destroy objects first: after the request rows are gone there is no key left to find.
    const purged = await purgeSupportMedia(db, env, cleanIds);
    await db.batch(cleanIds.map((id) => db.prepare("DELETE FROM support_notes WHERE ticket_id = (SELECT ticket_id FROM support_requests WHERE id = ?)").bind(id)));
    await db.batch(cleanIds.map((id) => db.prepare("DELETE FROM support_requests WHERE id = ?").bind(id)));
    await audit("support.delete", cleanIds.join(",").slice(0, 128), `requests and ${purged} attachment(s) deleted`);
    return jsonResponse({ success: true, deleted: cleanIds.length, attachmentsPurged: purged }, 200, origin);
  }

  if (path === "admin/support/notes" && method === "POST") {
    const body = ctx.body;
    const id = cleanText(body?.id, 64);
    const text = cleanText(body?.body, 1000);
    if (!id || text.length < 2) return jsonResponse({ success: false, error: "A ticket id and note body are required." }, 400, origin);
    const ticket = await db.prepare("SELECT ticket_id FROM support_requests WHERE id = ?").bind(id).first();
    if (!ticket) return jsonResponse({ success: false, error: "Ticket not found." }, 404, origin);
    await db
      .prepare("INSERT INTO support_notes (id, ticket_id, author, body, created_at) VALUES (?, ?, 'admin', ?, ?)")
      .bind(`note_${crypto.randomUUID()}`, ticket.ticket_id, text, nowIso())
      .run();
    await audit("support.note", ticket.ticket_id, "internal note added");
    const notes = await db.prepare("SELECT * FROM support_notes WHERE ticket_id = ? ORDER BY created_at ASC").bind(ticket.ticket_id).all();
    return jsonResponse({ success: true, notes: notes.results || [] }, 200, origin);
  }

  if (path === "admin/support/notes/delete" && method === "POST") {
    const id = cleanText(ctx.body?.id, 64);
    if (!id) return jsonResponse({ success: false, error: "Note id required." }, 400, origin);
    await db.prepare("DELETE FROM support_notes WHERE id = ?").bind(id).run();
    await audit("support.note_delete", id, "internal note deleted");
    return jsonResponse({ success: true }, 200, origin);
  }

  /* ---------------- catalog ---------------- */

  if (path === "admin/catalog" && method === "GET") {
    const campaigns = await db.prepare("SELECT * FROM catalog_campaigns ORDER BY name LIMIT 5000").all();
    const flags = await getSystemFlags(db);
    const now = Date.now();
    const shaped = (campaigns.results || []).map((c) => {
      let computedStatus = "LIVE";
      if (Number(c.is_live) !== 1) {
        computedStatus = "DISABLED";
      } else if (c.ends_at) {
        const end = new Date(c.ends_at).getTime();
        if (!Number.isNaN(end)) {
          if (end < now) computedStatus = "EXPIRED";
          else if (end - now <= 72 * 3600 * 1000) computedStatus = "ENDING_SOON";
        }
      }
      return {
        ...c,
        computedStatus,
      };
    });
    return jsonResponse(
      {
        success: true,
        activeQuests: shaped.length,
        verifiedAt: flags.catalogVerifiedAt,
        checksum: flags.catalogChecksum,
        campaigns: shaped,
      },
      200,
      origin
    );
  }

  if (path === "admin/catalog/verify" && method === "POST") {
    // Load directly in-process: fetching /api/active-quests on the admin host hits the
    // admin-host isolation 404 block.
    const quests = await loadCatalog(db);
    const fingerprint = await sha256Hex(JSON.stringify(quests));
    const verifiedAt = nowIso();
    await setState(db, "catalog_verified_at", verifiedAt);
    await setState(db, "catalog_checksum", fingerprint);
    await audit("catalog.verify", fingerprint.slice(0, 16), `${quests.length} campaigns verified`);
    return jsonResponse({ success: true, activeQuests: quests.length, verifiedAt, checksum: fingerprint }, 200, origin);
  }

  if (path === "admin/catalog/sync-github" && method === "POST") {
    const quests = await fetchGithubCatalog();
    if (quests.length === 0) {
      return jsonResponse({ success: false, error: "Could not load data/active-quests.json from GitHub." }, 502, origin);
    }
    const ts = nowIso();
    await db.batch(
      quests.map((quest) =>
        db
          .prepare(
            `INSERT INTO catalog_campaigns
              (id, name, category, quest_title, quest_duration_minutes, quest_reward, executables_json, icon_url, icon_hash, is_popular, is_live, task_type, starts_at, ends_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               name = excluded.name,
               category = excluded.category,
               quest_title = excluded.quest_title,
               quest_duration_minutes = excluded.quest_duration_minutes,
               quest_reward = excluded.quest_reward,
               executables_json = excluded.executables_json,
               icon_url = excluded.icon_url,
               icon_hash = excluded.icon_hash,
               is_popular = excluded.is_popular,
               is_live = excluded.is_live,
               task_type = excluded.task_type,
               starts_at = excluded.starts_at,
               ends_at = excluded.ends_at,
               updated_at = excluded.updated_at`
          )
          .bind(
            quest.id,
            quest.name,
            quest.category,
            quest.questTitle,
            quest.questDurationMinutes,
            quest.questReward,
            JSON.stringify(quest.executables || []),
            quest.iconUrl || "",
            quest.icon_hash || "",
            quest.isPopular ? 1 : 0,
            quest.isLiveQuest ? 1 : 0,
            quest.taskType || "desktop",
            quest.startsAt || "",
            quest.endsAt || "",
            ts
          )
      )
    );
    await bumpCacheEpoch(db);
    await audit("catalog.sync_github", "catalog_campaigns", `${quests.length} campaigns upserted from GitHub`);
    const campaigns = await db.prepare("SELECT * FROM catalog_campaigns ORDER BY name LIMIT 5000").all();
    return jsonResponse({ success: true, synced: quests.length, activeQuests: (campaigns.results || []).length, campaigns: campaigns.results || [] }, 200, origin);
  }

  if (path === "admin/catalog/lookup" && method === "GET") {
    const q = cleanText(url.searchParams.get("q"), 80).toLowerCase();
    if (!q || q.length < 2) {
      return jsonResponse({ success: false, error: "Query must be at least 2 characters." }, 400, origin);
    }
    try {
      const resp = await fetch("https://discord.com/api/v10/applications/detectable", {
        cf: { cacheTtl: 3600, cacheEverything: true },
        headers: { Accept: "application/json", "User-Agent": "LunarQuest-Admin/2.0" },
      });
      if (!resp.ok) {
        return jsonResponse({ success: false, error: `Discord API returned HTTP ${resp.status}.` }, 502, origin);
      }
      const apps = await resp.json();
      const matches = [];
      for (const app of Array.isArray(apps) ? apps : []) {
        const id = String(app?.id || "");
        const name = String(app?.name || "");
        if (id === q || name.toLowerCase().includes(q)) {
          const iconHash = String(app?.icon_hash || "");
          matches.push({
            id,
            name,
            iconHash,
            iconUrl: iconHash ? `https://cdn.discordapp.com/app-icons/${id}/${iconHash}.webp?size=128` : "",
            category: Array.isArray(app?.themes) ? app.themes.slice(0, 2).join(" / ") : "Game",
            executables: Array.isArray(app?.executables)
              ? app.executables
                  .filter((e) => e && e.name && ["win32", "darwin", "linux"].includes(e.os))
                  .map((e) => ({ name: String(e.name), os: String(e.os), is_launcher: Boolean(e.is_launcher) }))
              : [],
          });
          if (matches.length >= 15) break;
        }
      }
      return jsonResponse({ success: true, matches }, 200, origin);
    } catch (err) {
      return jsonResponse({ success: false, error: err?.message || "Discord lookup failed." }, 502, origin);
    }
  }

  if (path === "admin/catalog/export" && method === "GET") {
    const quests = await loadCatalog(db);
    return jsonResponse({ success: true, quests }, 200, origin);
  }

  if (path === "admin/catalog/seed" && method === "POST") {
    // Self-heal: fill the editable catalog from the embedded edge snapshot when the table is
    // empty (fresh installs where the migration seed has not run yet). Idempotent.
    const existing = await db.prepare("SELECT COUNT(*) AS count FROM catalog_campaigns").first();
    if (Number(existing?.count || 0) === 0) {
      const quests = await loadCatalog(db);
      await db.batch(
        quests.map((quest) =>
          db
            .prepare(
              `INSERT OR IGNORE INTO catalog_campaigns
                (id, name, category, quest_title, quest_duration_minutes, quest_reward, executables_json, icon_url, icon_hash, is_popular, is_live, task_type, starts_at, ends_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              quest.id,
              quest.name,
              quest.category,
              quest.questTitle,
              quest.questDurationMinutes,
              quest.questReward,
              JSON.stringify(quest.executables || []),
              quest.iconUrl || "",
              quest.icon_hash || "",
              quest.isPopular ? 1 : 0,
              quest.isLiveQuest ? 1 : 0,
              quest.taskType || "desktop",
              quest.startsAt || "",
              quest.endsAt || "",
              nowIso()
            )
        )
      );
      await audit("catalog.seed", "catalog_campaigns", `${quests.length} campaigns seeded from edge snapshot`);
    }
    const campaigns = await db.prepare("SELECT * FROM catalog_campaigns ORDER BY name LIMIT 5000").all();
    return jsonResponse({ success: true, activeQuests: (campaigns.results || []).length, campaigns: campaigns.results || [] }, 200, origin);
  }

  if (path === "admin/catalog/campaign" && method === "POST") {
    const body = ctx.body;
    const id = cleanText(body?.id, 32).replace(/[^0-9]/g, "");
    if (!id) return jsonResponse({ success: false, error: "Valid numeric Campaign App ID required." }, 400, origin);
    const existing = await db.prepare("SELECT * FROM catalog_campaigns WHERE id = ?").bind(id).first();
    const name = cleanText(body?.name, 80) || existing?.name || id;
    const category = cleanText(body?.category, 60) || existing?.category || "Action";
    const reward = cleanText(body?.questReward, 32) || existing?.quest_reward || "700 Orbs";
    const questTitle = cleanText(body?.questTitle, 100) || existing?.quest_title || `Play ${name}`;
    const duration = toInteger(body?.questDurationMinutes, 1, 180, existing?.quest_duration_minutes || 15);
    const endsAt = body?.endsAt !== undefined ? cleanText(body.endsAt, 40) : (existing?.ends_at || "");
    const startsAt = body?.startsAt !== undefined ? cleanText(body.startsAt, 40) : (existing?.starts_at || "");
    const taskType = ["desktop", "video", "console"].includes(body?.taskType) ? body.taskType : (existing?.task_type || "desktop");
    const isLive = typeof body?.isLive === "boolean" ? (body.isLive ? 1 : 0) : (existing ? existing.is_live : 1);
    const isPopular = typeof body?.isPopular === "boolean" ? (body.isPopular ? 1 : 0) : (existing ? existing.is_popular : 1);
    const iconHash = body?.iconHash !== undefined ? cleanText(body.iconHash, 64) : (existing?.icon_hash || "");
    const rawIconUrl = body?.iconUrl !== undefined ? cleanText(body.iconUrl, 300) : (existing?.icon_url || "");
    const iconUrl = rawIconUrl && /^https:\/\//.test(rawIconUrl) ? rawIconUrl : (iconHash ? `https://cdn.discordapp.com/app-icons/${id}/${iconHash}.webp?size=128` : (existing?.icon_url || ""));
    const executables = Array.isArray(body?.executables)
      ? JSON.stringify(
          body.executables
            .filter((e) => e && typeof e.name === "string" && e.name.trim() && !e.name.includes("..") && ["win32", "darwin", "linux"].includes(e.os))
            .map((e) => ({ name: e.name.trim().slice(0, 200), os: e.os, is_launcher: Boolean(e.is_launcher) }))
        )
      : (existing?.executables_json || "[]");

    if (existing) {
      await db
        .prepare(
          `UPDATE catalog_campaigns
              SET name = ?, category = ?, quest_reward = ?, quest_title = ?, quest_duration_minutes = ?,
                  ends_at = ?, starts_at = ?, is_live = ?, is_popular = ?, task_type = ?,
                  icon_url = ?, icon_hash = ?, executables_json = ?, updated_at = ?
            WHERE id = ?`
        )
        .bind(name, category, reward, questTitle, duration, endsAt, startsAt, isLive, isPopular, taskType, iconUrl, iconHash, executables, nowIso(), id)
        .run();
    } else {
      await db
        .prepare(
          `INSERT INTO catalog_campaigns
            (id, name, category, quest_title, quest_duration_minutes, quest_reward, executables_json, icon_url, icon_hash, is_popular, is_live, task_type, starts_at, ends_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(id, name, category, questTitle, duration, reward, executables, iconUrl, iconHash, isPopular, isLive, taskType, startsAt, endsAt, nowIso())
        .run();
    }
    await bumpCacheEpoch(db);
    await audit("catalog.campaign", id, `reward=${reward} live=${isLive} ${existing ? "updated" : "created"}`);
    return jsonResponse({ success: true, id }, 200, origin);
  }

  if (path === "admin/catalog/campaign/delete" && method === "POST") {
    const id = cleanText(ctx.body?.id, 32).replace(/[^0-9]/g, "");
    if (!id) return jsonResponse({ success: false, error: "Campaign id required." }, 400, origin);
    await db.prepare("DELETE FROM catalog_campaigns WHERE id = ?").bind(id).run();
    await bumpCacheEpoch(db);
    await audit("catalog.campaign_delete", id, "campaign deleted");
    return jsonResponse({ success: true, id }, 200, origin);
  }

  /* ---------------- snapshot ---------------- */

  if (path === "admin/snapshot" && method === "GET") {
    const [members, events, stats, telemetry, support, supportNotes, moderation, bans, flags, auditLogs, state, campaigns, filters] = await Promise.all([
      db.prepare("SELECT * FROM members LIMIT 5000").all(),
      db.prepare("SELECT * FROM events LIMIT 5000").all(),
      db.prepare("SELECT * FROM member_stats LIMIT 5000").all(),
      db.prepare("SELECT * FROM telemetry LIMIT 5000").all(),
      db.prepare("SELECT * FROM support_requests LIMIT 2000").all(),
      db.prepare("SELECT * FROM support_notes LIMIT 2000").all(),
      db.prepare("SELECT * FROM moderation LIMIT 5000").all(),
      db.prepare("SELECT * FROM bans LIMIT 2000").all(),
      db.prepare("SELECT * FROM abuse_flags LIMIT 2000").all(),
      db.prepare("SELECT * FROM admin_audit_logs LIMIT 2000").all(),
      db.prepare("SELECT key, value FROM system_state").all(),
      db.prepare("SELECT * FROM catalog_campaigns").all(),
      db.prepare("SELECT * FROM content_filters").all(),
    ]);
    return jsonResponse(
      {
        success: true,
        exportedAt: nowIso(),
        snapshot: {
          members: members.results || [],
          events: events.results || [],
          member_stats: stats.results || [],
          telemetry: telemetry.results || [],
          support_requests: support.results || [],
          support_notes: supportNotes.results || [],
          moderation: moderation.results || [],
          bans: bans.results || [],
          abuse_flags: flags.results || [],
          admin_audit_logs: auditLogs.results || [],
          system_state: state.results || [],
          catalog_campaigns: campaigns.results || [],
          content_filters: filters.results || [],
        },
      },
      200,
      origin
    );
  }

  /* ---------------- integrity risk queue ---------------- */

  if (path === "admin/risk-queue" && method === "GET") {
    const rows = await db
      .prepare(
        `SELECT m.id, m.device_hash, m.platform, m.client_version, m.status,
                COALESCE(m.is_approved, 0) AS is_approved,
                COALESCE(t.risk_score, 0) AS risk_score,
                COALESCE(t.flagged, 0) AS flagged,
                COALESCE(t.subnet_hash, '') AS subnet_hash,
                COALESCE(t.asn, 0) AS asn,
                COALESCE(t.hwid_challenge_pending, 0) AS hwid_challenge_pending,
                COALESCE(t.last_event_at, '') AS last_event_at,
                COALESCE(mod.status, 'clear') AS moderation_status,
                COALESCE((SELECT COUNT(*) FROM telemetry t2 WHERE t2.subnet_hash <> '' AND t2.subnet_hash = t.subnet_hash), 0) AS cluster_devices,
                COALESCE((SELECT COUNT(*) FROM abuse_flags a WHERE a.member_id = m.id AND a.resolved = 0), 0) AS open_flags,
                COALESCE((SELECT a.detail FROM abuse_flags a WHERE a.member_id = m.id ORDER BY a.created_at DESC LIMIT 1), '') AS evidence
         FROM members m
         LEFT JOIN telemetry t ON t.member_id = m.id
         LEFT JOIN moderation mod ON mod.member_id = m.id
         WHERE COALESCE(t.risk_score, 0) >= 50
            OR COALESCE(t.flagged, 0) = 1
            OR COALESCE(t.hwid_challenge_pending, 0) = 1
            OR mod.status IN ('quarantined', 'banned')
         ORDER BY COALESCE(t.risk_score, 0) DESC, m.last_active_at DESC
         LIMIT 200`
      )
      .all();
    const queue = (rows.results || []).map((row) => ({
      ...deviceIdentity(row.device_hash, row.id),
      id: row.id,
      deviceLabel: row.device_hash ? `device-${String(row.device_hash).slice(0, 8)}` : "anonymous-device",
      platform: row.platform,
      clientVersion: row.client_version,
      status: row.status,
      riskScore: Number(row.risk_score || 0),
      flagged: Boolean(row.flagged),
      subnetHash: row.subnet_hash || "",
      asn: Number(row.asn || 0),
      hwidChallengePending: Boolean(row.hwid_challenge_pending),
      isApproved: Boolean(row.is_approved),
      lastEventAt: row.last_event_at || "",
      moderationStatus: row.moderation_status || "clear",
      clusterDevices: Number(row.cluster_devices || 0),
      openFlags: Number(row.open_flags || 0),
      evidence: String(row.evidence || "")
        .split(",")
        .map((code) => code.trim())
        .filter(Boolean),
    }));
    return jsonResponse({ success: true, queue }, 200, origin);
  }

  if (path === "admin/risk/action" && method === "POST") {
    const body = ctx.body || {};
    const action = cleanText(body.action, 16);
    const memberId = cleanText(body.memberId, 64);
    const subnetHash = cleanText(body.subnetHash, 64);
    const reason = cleanText(body.reason, 240) || "integrity enforcement";
    if (!["shadow", "perm", "hwid", "cluster", "clawback"].includes(action)) {
      return jsonResponse({ success: false, error: "Unknown enforcement action." }, 400, origin);
    }

    const member = memberId
      ? await db
          .prepare(
            `SELECT m.id, m.device_hash, COALESCE(t.network_hash, '') AS network_hash, COALESCE(t.subnet_hash, '') AS subnet_hash
             FROM members m LEFT JOIN telemetry t ON t.member_id = m.id WHERE m.id = ?`
          )
          .bind(memberId)
          .first()
      : null;
    if (!member) return jsonResponse({ success: false, error: "Member not found." }, 404, origin);

    if (action === "shadow" || action === "perm") {
      await enforceMember(db, {
        memberId: member.id,
        deviceHash: member.device_hash,
        networkHash: member.network_hash,
        mode: action === "shadow" ? "SHADOW" : "PERM",
        reason,
      });
      await bumpCacheEpoch(db);
      await audit(action === "shadow" ? "risk.shadow" : "risk.perm", member.id, reason);
      return jsonResponse({ success: true, action }, 200, origin);
    }

    if (action === "hwid") {
      await db
        .prepare(
          `INSERT INTO telemetry (member_id, device_hash, updated_at, hwid_challenge_pending)
           VALUES (?, ?, ?, 1)
           ON CONFLICT(member_id) DO UPDATE SET hwid_challenge_pending = 1, updated_at = excluded.updated_at`
        )
        .bind(member.id, member.device_hash, nowIso())
        .run();
      await addAbuseFlag(db, {
        memberId: member.id,
        deviceHash: member.device_hash,
        kind: "hwid_challenge",
        detail: reason,
        risk: 100,
      });
      await audit("risk.hwid", member.id, reason);
      return jsonResponse({ success: true, hwidChallengeIssued: true }, 200, origin);
    }

    if (action === "clawback") {
      await clawbackMember(db, member.id, member.device_hash);
      await bumpCacheEpoch(db);
      await audit("risk.clawback", member.id, reason);
      return jsonResponse({ success: true, clawedBack: true }, 200, origin);
    }

    // Cluster sweep: shadow-ban every device sharing the confirmed salted subnet.
    const targetSubnet = subnetHash || member.subnet_hash;
    if (!targetSubnet) return jsonResponse({ success: false, error: "No subnet cluster is associated." }, 400, origin);
    const cluster = await db
      .prepare(
        `SELECT DISTINCT t.member_id, t.device_hash, COALESCE(t.network_hash, '') AS network_hash
         FROM telemetry t
         WHERE t.subnet_hash = ? AND t.subnet_hash <> ''
         LIMIT 500`
      )
      .bind(targetSubnet)
      .all();
    const devices = cluster.results || [];
    for (const device of devices) {
      if (!device.member_id) continue;
      await enforceMember(db, {
        memberId: device.member_id,
        deviceHash: device.device_hash,
        networkHash: device.network_hash,
        mode: "SHADOW",
        reason: `cluster sweep: ${reason}`,
      });
    }
    await bumpCacheEpoch(db);
    await audit("risk.cluster_sweep", targetSubnet.slice(0, 12), `${devices.length} devices shadowed`);
    return jsonResponse({ success: true, shadowed: devices.length }, 200, origin);
  }

  return null;
}

const TEMP_HOURS = { "1h": 1, "24h": 24, "7d": 168, "30d": 720 };
