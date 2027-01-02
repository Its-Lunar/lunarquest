/**
 * Wire types for the Mission Control admin API.
 * Shapes mirror the D1 rows returned by `cloudflare-web/functions/lib/admin-api.js`.
 */

export interface MemberRow {
  id: string;
  deviceName?: string;
  deviceCode?: string;
  adminLabel?: string;
  adminNote?: string;
  deviceLabel: string;
  platform: string;
  clientVersion: string;
  status: string;
  totalQuests: number;
  totalMinutes: number;
  totalOrbs: number;
  favoriteGame: string;
  lastActiveAt: string;
  riskScore: number;
  flagged: boolean;
  lastEventAt: string;
  banMode: string;
  moderationStatus: string;
  deviceHash: string;
  networkHash: string;
  subnetHash?: string;
  hasEd25519?: boolean;
  hwidHash: string;
  hwidChallengePending: boolean;
  isApproved?: boolean;
}

export interface BanRow {
  id: string;
  deviceName?: string;
  deviceCode?: string;
  member_id: string;
  device_hash: string;
  network_hash: string;
  hwid_hash: string;
  mode: string;
  reason: string;
  expires_at: string;
  active: number;
  created_by: string;
  created_at: string;
}

export interface AbuseFlagRow {
  id: string;
  member_id: string;
  user_id: string;
  device_hash: string;
  network_hash: string;
  kind: string;
  detail: string;
  risk_score: number;
  resolved: number;
  created_at: string;
}

export interface RiskQueueRow {
  id: string;
  deviceName?: string;
  deviceCode?: string;
  adminLabel?: string;
  adminNote?: string;
  deviceLabel: string;
  platform: string;
  clientVersion: string;
  status: string;
  riskScore: number;
  flagged: boolean;
  subnetHash: string;
  asn: number;
  hwidChallengePending: boolean;
  isApproved: boolean;
  lastEventAt: string;
  moderationStatus: string;
  clusterDevices: number;
  openFlags: number;
  evidence: string[];
}

export interface AuditRow {
  id: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
  ip_hash: string;
  created_at: string;
}

export interface SupportRow {
  id: string;
  ticket_id: string;
  type: string;
  title: string;
  description: string;
  contact: string;
  platform: string;
  arch: string;
  application_id: string;
  executable_name: string;
  status: string;
  created_at: string;
  updated_at: string;
  diagnostics_json?: string;
  client_version?: string;
  release_channel?: string;
  attachment_count?: number;
}

export interface SupportAttachment {
  id: string;
  file_name: string;
  mime_type: string;
  byte_size: number;
  width: number;
  height: number;
  created_at: string;
}

export interface SupportNoteRow {
  id: string;
  ticket_id: string;
  author: string;
  body: string;
  created_at: string;
}

export interface CampaignExecutable {
  name: string;
  os: "win32" | "darwin" | "linux";
  is_launcher: boolean;
}

export interface CampaignRow {
  id: string;
  name: string;
  category: string;
  quest_title: string;
  quest_duration_minutes: number;
  quest_reward: string;
  executables_json: string;
  icon_url: string;
  icon_hash: string;
  is_popular: number;
  is_live: number;
  task_type: string;
  starts_at: string;
  ends_at: string;
  updated_at: string;
  computedStatus?: "LIVE" | "ENDING_SOON" | "EXPIRED" | "DISABLED";
}

export interface DiscordLookupMatch {
  id: string;
  name: string;
  iconHash: string;
  iconUrl: string;
  category: string;
  executables: CampaignExecutable[];
}

export interface ConfigShape {
  pauseIngestion: boolean;
  pauseSupport: boolean;
  disableSupportUploads: boolean;
  strictAutoShadowban: boolean;
  emergencyIpcOverride?: boolean;
  blockedAppIds?: string[];
  disabledFeatures?: string[];
  complianceNotice?: string;
  appVersion: string;
  installerVersion: string;
  channel: string;
  catalogVerifiedAt: string;
  catalogChecksum: string;
}

export interface TrendPoint {
  day: string;
  quests: number;
  minutes: number;
  orbs: number;
  joined?: number;
}

export interface OverviewResponse {
  success: boolean;
  latencyMs: number;
  degraded?: string[];
  days?: number;
  config: ConfigShape;
  users?: {
    total: number;
    statusActive: number;
    active5m: number;
    active24h: number;
    active7d: number;
    active30d: number;
    inactive30to60: number;
    inactive60to90: number;
    dead90Plus: number;
    neverCompleted: number;
    desktop: number;
    extension: number;
    banned: number;
    quarantined: number;
    flagged: number;
  };
  orbs?: {
    total: number;
    orbUsers: number;
    zeroOrbUsers: number;
    avgPerOrbUser: number;
    medianPerOrbUser: number;
    maxUser: number;
    last24h: number;
    last7d: number;
    last30d: number;
  };
  quests?: {
    total: number;
    totalMinutes: number;
    totalHours: number;
    last24h: number;
    last7d: number;
    last30d: number;
  };
  stats: {
    totalMembers: number;
    desktopMembers: number;
    extensionMembers: number;
    totalQuests: number;
    totalMinutes: number;
    totalHours: number;
    totalOrbs: number;
    activeNow: number;
    activeDevices24h?: number;
    completions24h?: number;
  };
  platforms?: {
    macos: number;
    windows: number;
    linux: number;
    other: number;
  };
  versions?: Array<{
    version: string;
    count: number;
  }>;
  counts: {
    members: number;
    events: number;
    support: number;
    openSupport: number;
    banned: number;
    bans: number;
    flagged: number;
    openFlags?: number;
    campaigns: number;
    liveCampaigns?: number;
    expiredLiveCampaigns?: number;
  };
  trends: TrendPoint[];
}

export interface EconomyResponse {
  success: boolean;
  days: number;
  degraded: string[];
  topOrbUsers: Array<{
    id: string;
    deviceName?: string;
    deviceCode?: string;
    deviceLabel: string;
    platform: string;
    clientVersion: string;
    totalOrbs: number;
    totalQuests: number;
    totalMinutes: number;
    favoriteGame: string;
    lastActiveAt: string;
  }>;
  topGames: Array<{
    gameId: string;
    gameName: string;
    completions: number;
    uniqueUsers: number;
    totalOrbs: number;
    totalMinutes: number;
  }>;
  orbBuckets: Array<{ label: string; count: number }>;
  methods: Array<{ method: string; count: number; orbs: number }>;
  trends: TrendPoint[];
}

export interface DiagnosticsResponse {
  success: boolean;
  days: number;
  latencyMs: number;
  degraded: string[];
  ticketsAnalyzed: number;
  ipcOfflineReports: number;
  antiCheatConflicts: number;
  byPlatform: Array<{ label: string; count: number }>;
  byVersion: Array<{ label: string; count: number }>;
  byChannel: Array<{ label: string; count: number }>;
  byType: Array<{ label: string; count: number }>;
  topErrors: Array<{ message: string; count: number }>;
  updateStats: Array<{ day: string; channel: string; outcome: string; count: number }>;
  abuseByKind: Array<{ kind: string; count: number; openCount: number }>;
  security: {
    rateLimits: number;
    activeLockouts: number;
    activeAdminSessions: number;
    pendingHwidChallenges: number;
    subnetClusters: number;
  };
  tables: Array<{ name: string; rows: number }>;
}

export interface GitHubTelemetryResponse {
  success: boolean;
  status?: "ok" | "rate_limited" | "unavailable";
  error?: string | null;
  repo: {
    fullName: string;
    url: string;
    stars: number | null;
    forks: number | null;
    watchers: number | null;
    openIssues: number | null;
    license: string;
    pushedAt: string | null;
    isPrivate: boolean;
  };
  recentForks: Array<{
    fullName: string;
    url: string;
    owner: string;
    avatarUrl: string;
    stars: number;
    pushedAt: string;
    createdAt: string;
  }>;
  releases: Array<{
    tag: string;
    name: string;
    url: string;
    publishedAt: string;
    downloads: number;
  }>;
}

export interface MemberDetailResponse {
  success: boolean;
  member: MemberRow;
  telemetry: {
    riskScore: number;
    flagged: boolean;
    lastEventAt: string;
    orbs1h: number;
    updatedAt: string;
  };
  questsPerDay: string;
  bans: BanRow[];
  flags: AbuseFlagRow[];
}

export interface MemberEventRow {
  id: string;
  game_id: string;
  game_name: string;
  quest_title: string;
  method: string;
  duration_minutes: number;
  orbs_earned: number;
  completed_at: string;
}

export interface SupportDetailResponse {
  success: boolean;
  ticket: SupportRow;
  notes: SupportNoteRow[];
  attachments: SupportAttachment[];
}

export interface ReleaseConfigShape {
  betaVersion: string;
  betaPublishedAt: string;
  betaRolloutPct: number;
  betaGateSha: string;
  stableVersion: string;
  stableRolloutPct: number;
  minSupportedVersion: string;
  requireSignatures: boolean;
}

export interface UpdateStatRow {
  channel: string;
  outcome: string;
  count: number;
}

export interface ReleaseShape {
  success: boolean;
  appVersion: string;
  installerVersion: string;
  channel: string;
  catalogVerifiedAt: string;
  catalogChecksum: string;
  liveManifestVersion?: string;
  releaseConfig?: ReleaseConfigShape;
  channels?: {
    stable: { version: string; rolloutPct: number };
    beta: {
      version: string;
      publishedAt: string;
      rolloutPct: number;
      gateSha: string;
      deviceCount: number;
      openBugs: number;
    };
  };
  updateStats?: UpdateStatRow[];
}

export interface CatalogResponse {
  success: boolean;
  activeQuests: number;
  verifiedAt: string;
  checksum: string;
  campaigns: CampaignRow[];
}
