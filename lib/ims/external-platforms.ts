import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type ExternalPlatformId = "ibbn" | "sdp" | "ksei" | "ebomi";

export type ExternalPlatformDefinition = {
  id: ExternalPlatformId;
  name: string;
  fullName: string;
  description: string;
  envPrefix: string;
  accent: "blue" | "emerald" | "violet" | "amber";
  defaultTables?: string[];
};

export const EXTERNAL_PLATFORMS: ExternalPlatformDefinition[] = [
  {
    id: "ibbn",
    name: "IBBN",
    fullName: "IBBN Platform",
    description: "Live read-only data and records from the IBBN Supabase project.",
    envPrefix: "IBBN",
    accent: "blue"
  },
  {
    id: "sdp",
    name: "SDP",
    fullName: "SDP Platform",
    description: "Live read-only data and records from the SDP Supabase project.",
    envPrefix: "SDP",
    accent: "emerald"
  },
  {
    id: "ksei",
    name: "KSEI",
    fullName: "KSEI Platform",
    description: "Live read-only data and records from the KSEI Supabase project.",
    envPrefix: "KSEI",
    accent: "violet",
    defaultTables: ["Course", "StudentRegistration"]
  },
  {
    id: "ebomi",
    name: "EBOMI",
    fullName: "EBOMI Platform",
    description: "Live read-only data and records from the EBOMI Supabase project.",
    envPrefix: "EBOMI",
    accent: "amber"
  }
];

export type DiscoveredColumn = {
  name: string;
  type: string;
  format?: string;
  sensitive: boolean;
};

export type PlatformTableSummary = {
  name: string;
  label: string;
  rowCount: number | null;
  recent7d: number | null;
  recent30d: number | null;
  lastActivityAt: string | null;
  dateColumn: string | null;
  columns: DiscoveredColumn[];
  error?: string;
};

export type PlatformOverview = {
  id: ExternalPlatformId;
  name: string;
  fullName: string;
  description: string;
  accent: ExternalPlatformDefinition["accent"];
  siteUrl: string | null;
  configured: boolean;
  status: "connected" | "not_configured" | "error";
  error?: string;
  envVars: {
    urlVar: string;
    keyVar: string;
    siteUrlVar: string;
    tablesVar: string;
  };
  latencyMs: number;
  authUsersCount: number | null;
  tableCount: number;
  totalRecords: number;
  recent7dRecords: number;
  recent30dRecords: number;
  lastActivityAt: string | null;
  tables: PlatformTableSummary[];
};

export type PlatformTableRowsResult = {
  platform: ExternalPlatformId;
  table: string;
  label: string;
  totalCount: number | null;
  dateColumn: string | null;
  columns: DiscoveredColumn[];
  rows: Array<Record<string, unknown>>;
  limit: number;
  offset: number;
  fetchedAt: string;
};

const SENSITIVE_COLUMN_RE =
  /(password|passwd|pwd|secret|token|api_key|apikey|private_key|service_role|hash|salt|otp|pin_code|cvv|card_number|ssn)/i;

const IGNORED_TABLES = new Set([
  "schema_migrations",
  "spatial_ref_sys",
  "geography_columns",
  "geometry_columns",
  "pg_stat_statements"
]);

const PREFERRED_DATE_COLUMNS = [
  "created_at",
  "createdat",
  "submitted_at",
  "submittedat",
  "registered_at",
  "registeredat",
  "enrolled_at",
  "enrolledat",
  "paid_at",
  "paidat",
  "inserted_at",
  "updated_at",
  "updatedat",
  "entry_date",
  "date"
];

const MAX_DISCOVERED_TABLES = 24;
const REQUEST_TIMEOUT_MS = 9000;

export function getPlatformDefinition(id: string): ExternalPlatformDefinition | null {
  return EXTERNAL_PLATFORMS.find((p) => p.id === id.toLowerCase()) ?? null;
}

export function isSensitiveColumn(name: string) {
  return SENSITIVE_COLUMN_RE.test(name);
}

export function humanizeIdentifier(value: string) {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function getPlatformConfig(def: ExternalPlatformDefinition) {
  const urlVar = `${def.envPrefix}_SUPABASE_URL`;
  const keyVar = `${def.envPrefix}_SUPABASE_SERVICE_ROLE_KEY`;
  const fallbackKeyVar = `${def.envPrefix}_SUPABASE_KEY`;
  const siteUrlVar = `${def.envPrefix}_SITE_URL`;
  const tablesVar = `${def.envPrefix}_SUPABASE_TABLES`;

  const rawUrl = (process.env[urlVar] ?? "").trim().replace(/\/+$/, "");
  const key = (process.env[keyVar] ?? process.env[fallbackKeyVar] ?? "").trim();
  const siteUrl = (process.env[siteUrlVar] ?? "").trim() || null;
  const envTables = (process.env[tablesVar] ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const allowTables = envTables.length > 0 ? envTables : (def.defaultTables ?? []);

  return {
    url: rawUrl,
    key,
    siteUrl,
    allowTables,
    configured: Boolean(rawUrl && key),
    envVars: { urlVar, keyVar, siteUrlVar, tablesVar }
  };
}

function createExternalClient(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });
}

function sanitizeError(err: unknown): string {
  const errObj = err as { message?: string; cause?: { code?: string; message?: string } } | null;
  const base = err instanceof Error ? err.message : String(err ?? "Connection error");
  const causeText =
    errObj?.cause?.code || errObj?.cause?.message
      ? [errObj.cause.code, errObj.cause.message].filter(Boolean).join(": ")
      : "";
  const raw = causeText && !base.includes(causeText) ? `${base} (${causeText})` : base;
  return raw
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[redacted]")
    .replace(/sb_[a-zA-Z0-9_-]+/g, "[redacted]")
    .slice(0, 260);
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`)), ms);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

type OpenApiSchemaMap = Record<
  string,
  {
    properties?: Record<string, { type?: string; format?: string }>;
  }
>;

async function discoverPublicTables(
  url: string,
  key: string,
  allowTables: string[]
): Promise<Array<{ name: string; columns: DiscoveredColumn[] }>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${url}/rest/v1/`, {
      method: "GET",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Accept: "application/openapi+json"
      },
      cache: "no-store",
      signal: controller.signal
    });

    if (!res.ok) {
      throw new Error(`Supabase REST schema returned HTTP ${res.status}`);
    }

    const spec = (await res.json()) as {
      definitions?: OpenApiSchemaMap;
      components?: { schemas?: OpenApiSchemaMap };
      paths?: Record<string, unknown>;
    };

    const definitions: OpenApiSchemaMap = spec.definitions ?? spec.components?.schemas ?? {};
    const pathNames = new Set(
      Object.keys(spec.paths ?? {})
        .filter((p) => p.startsWith("/") && !p.startsWith("/rpc/") && p !== "/")
        .map((p) => p.slice(1))
    );

    const discovered = new Map<string, DiscoveredColumn[]>();

    for (const [tableName, schema] of Object.entries(definitions)) {
      if (!tableName || IGNORED_TABLES.has(tableName) || tableName.startsWith("_")) continue;
      if (pathNames.size > 0 && !pathNames.has(tableName)) continue;

      const props = schema?.properties ?? {};
      const cols: DiscoveredColumn[] = Object.entries(props).map(([colName, meta]) => ({
        name: colName,
        type: meta?.type ?? "text",
        format: meta?.format,
        sensitive: isSensitiveColumn(colName)
      }));
      discovered.set(tableName, cols);
    }

    // Include path-only tables if OpenAPI omitted definitions for them
    for (const tableName of Array.from(pathNames)) {
      if (IGNORED_TABLES.has(tableName) || tableName.startsWith("_")) continue;
      if (!discovered.has(tableName)) discovered.set(tableName, []);
    }

    if (allowTables.length > 0) {
      return allowTables.map((name) => ({
        name,
        columns: discovered.get(name) ?? []
      }));
    }

    return Array.from(discovered.entries())
      .map(([name, columns]) => ({ name, columns }))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, MAX_DISCOVERED_TABLES);
  } finally {
    clearTimeout(timer);
  }
}

function detectDateColumn(columns: DiscoveredColumn[]): string | null {
  const byName = new Map(columns.map((c) => [c.name.toLowerCase(), c]));
  for (const preferred of PREFERRED_DATE_COLUMNS) {
    const match = byName.get(preferred);
    if (match) return match.name;
  }
  const timestampCol = columns.find(
    (c) =>
      c.format?.includes("timestamp") ||
      c.format === "date" ||
      c.format === "date-time" ||
      /_at$/i.test(c.name) ||
      /_date$/i.test(c.name)
  );
  return timestampCol?.name ?? null;
}

function isTimestampColumn(col: DiscoveredColumn | undefined): boolean {
  if (!col) return false;
  const fmt = (col.format ?? "").toLowerCase();
  return fmt.includes("timestamp") || fmt === "date-time" || /(?:_at|At)$/.test(col.name);
}

async function fetchAuthUsersCount(client: SupabaseClient): Promise<number | null> {
  try {
    const { data, error } = await withTimeout(
      client.auth.admin.listUsers({ page: 1, perPage: 1 }),
      5000,
      "Auth users"
    );
    if (error || !data) return null;
    const maybeTotal = (data as { total?: number; users?: unknown[] }).total;
    if (typeof maybeTotal === "number") return maybeTotal;
    return Array.isArray(data.users) ? data.users.length : null;
  } catch {
    return null;
  }
}

async function summarizeTable(
  client: SupabaseClient,
  table: { name: string; columns: DiscoveredColumn[] },
  sevenDaysAgoIso: string,
  thirtyDaysAgoIso: string,
  sevenDaysAgoDate: string,
  thirtyDaysAgoDate: string
): Promise<PlatformTableSummary> {
  const dateColumn = detectDateColumn(table.columns);
  const dateColMeta = table.columns.find((c) => c.name === dateColumn);
  const isTs = isTimestampColumn(dateColMeta);
  const since7 = isTs ? sevenDaysAgoIso : sevenDaysAgoDate;
  const since30 = isTs ? thirtyDaysAgoIso : thirtyDaysAgoDate;

  try {
    const countPromise = client.from(table.name).select("*", { count: "exact", head: true });

    const recent7Promise = dateColumn
      ? client.from(table.name).select("*", { count: "exact", head: true }).gte(dateColumn, since7)
      : Promise.resolve({ count: null, error: null });

    const recent30Promise = dateColumn
      ? client.from(table.name).select("*", { count: "exact", head: true }).gte(dateColumn, since30)
      : Promise.resolve({ count: null, error: null });

    const latestPromise = dateColumn
      ? client
          .from(table.name)
          .select(dateColumn)
          .not(dateColumn, "is", null)
          .order(dateColumn, { ascending: false })
          .limit(1)
      : Promise.resolve({ data: null, error: null });

    const [countRes, r7Res, r30Res, latestRes] = await withTimeout(
      Promise.all([countPromise, recent7Promise, recent30Promise, latestPromise]),
      REQUEST_TIMEOUT_MS,
      `Table ${table.name}`
    );

    if (countRes.error) {
      return {
        name: table.name,
        label: humanizeIdentifier(table.name),
        rowCount: null,
        recent7d: null,
        recent30d: null,
        lastActivityAt: null,
        dateColumn,
        columns: table.columns,
        error: sanitizeError(countRes.error.message)
      };
    }

    const latestRow =
      latestRes && "data" in latestRes && Array.isArray(latestRes.data) && latestRes.data[0]
        ? (latestRes.data[0] as unknown as Record<string, unknown>)
        : null;
    const rawLatest = dateColumn && latestRow ? latestRow[dateColumn] : null;
    const lastActivityAt = typeof rawLatest === "string" && rawLatest.trim() ? rawLatest : null;

    return {
      name: table.name,
      label: humanizeIdentifier(table.name),
      rowCount: typeof countRes.count === "number" ? countRes.count : 0,
      recent7d: !r7Res.error && typeof r7Res.count === "number" ? r7Res.count : null,
      recent30d: !r30Res.error && typeof r30Res.count === "number" ? r30Res.count : null,
      lastActivityAt,
      dateColumn,
      columns: table.columns
    };
  } catch (err) {
    return {
      name: table.name,
      label: humanizeIdentifier(table.name),
      rowCount: null,
      recent7d: null,
      recent30d: null,
      lastActivityAt: null,
      dateColumn,
      columns: table.columns,
      error: sanitizeError(err)
    };
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function run() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  }

  const runners = Array.from({ length: Math.min(concurrency, items.length) }, () => run());
  await Promise.all(runners);
  return results;
}

export async function fetchPlatformOverview(def: ExternalPlatformDefinition): Promise<PlatformOverview> {
  const startedAt = Date.now();
  const cfg = getPlatformConfig(def);

  if (!cfg.configured) {
    return {
      id: def.id,
      name: def.name,
      fullName: def.fullName,
      description: def.description,
      accent: def.accent,
      siteUrl: cfg.siteUrl,
      configured: false,
      status: "not_configured",
      envVars: cfg.envVars,
      latencyMs: 0,
      authUsersCount: null,
      tableCount: 0,
      totalRecords: 0,
      recent7dRecords: 0,
      recent30dRecords: 0,
      lastActivityAt: null,
      tables: []
    };
  }

  try {
    const client = createExternalClient(cfg.url, cfg.key);
    const now = new Date();
    const d7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const d30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const sevenDaysAgoIso = d7.toISOString();
    const thirtyDaysAgoIso = d30.toISOString();
    const sevenDaysAgoDate = sevenDaysAgoIso.slice(0, 10);
    const thirtyDaysAgoDate = thirtyDaysAgoIso.slice(0, 10);

    const [discoveredTables, authUsersCount] = await Promise.all([
      discoverPublicTables(cfg.url, cfg.key, cfg.allowTables),
      fetchAuthUsersCount(client)
    ]);

    const summaries = await mapWithConcurrency(discoveredTables, 5, (tbl) =>
      summarizeTable(client, tbl, sevenDaysAgoIso, thirtyDaysAgoIso, sevenDaysAgoDate, thirtyDaysAgoDate)
    );

    summaries.sort((a, b) => (b.rowCount ?? -1) - (a.rowCount ?? -1) || a.name.localeCompare(b.name));

    let totalRecords = 0;
    let recent7dRecords = 0;
    let recent30dRecords = 0;
    let lastActivityAt: string | null = null;

    for (const tbl of summaries) {
      totalRecords += tbl.rowCount ?? 0;
      recent7dRecords += tbl.recent7d ?? 0;
      recent30dRecords += tbl.recent30d ?? 0;
      if (tbl.lastActivityAt && (!lastActivityAt || tbl.lastActivityAt > lastActivityAt)) {
        lastActivityAt = tbl.lastActivityAt;
      }
    }

    return {
      id: def.id,
      name: def.name,
      fullName: def.fullName,
      description: def.description,
      accent: def.accent,
      siteUrl: cfg.siteUrl,
      configured: true,
      status: "connected",
      envVars: cfg.envVars,
      latencyMs: Date.now() - startedAt,
      authUsersCount,
      tableCount: summaries.length,
      totalRecords,
      recent7dRecords,
      recent30dRecords,
      lastActivityAt,
      tables: summaries
    };
  } catch (err) {
    return {
      id: def.id,
      name: def.name,
      fullName: def.fullName,
      description: def.description,
      accent: def.accent,
      siteUrl: cfg.siteUrl,
      configured: true,
      status: "error",
      error: sanitizeError(err),
      envVars: cfg.envVars,
      latencyMs: Date.now() - startedAt,
      authUsersCount: null,
      tableCount: 0,
      totalRecords: 0,
      recent7dRecords: 0,
      recent30dRecords: 0,
      lastActivityAt: null,
      tables: []
    };
  }
}

export async function fetchAllPlatformOverviews(filterId?: ExternalPlatformId): Promise<PlatformOverview[]> {
  const targets = filterId ? EXTERNAL_PLATFORMS.filter((p) => p.id === filterId) : EXTERNAL_PLATFORMS;
  const settled = await Promise.allSettled(targets.map((def) => fetchPlatformOverview(def)));
  return settled.map((result, idx) => {
    if (result.status === "fulfilled") return result.value;
    const def = targets[idx];
    const cfg = getPlatformConfig(def);
    return {
      id: def.id,
      name: def.name,
      fullName: def.fullName,
      description: def.description,
      accent: def.accent,
      siteUrl: cfg.siteUrl,
      configured: cfg.configured,
      status: "error",
      error: sanitizeError(result.reason),
      envVars: cfg.envVars,
      latencyMs: 0,
      authUsersCount: null,
      tableCount: 0,
      totalRecords: 0,
      recent7dRecords: 0,
      recent30dRecords: 0,
      lastActivityAt: null,
      tables: []
    };
  });
}

function sanitizeCellValue(key: string, value: unknown): unknown {
  if (isSensitiveColumn(key)) return "••••••";
  if (value === null || value === undefined) return null;
  if (typeof value === "string") {
    if (value.startsWith("data:image/")) return "[image data]";
    return value.length > 260 ? `${value.slice(0, 257)}...` : value;
  }
  if (typeof value === "object") {
    try {
      const json = JSON.stringify(value);
      return json.length > 240 ? `${json.slice(0, 237)}...` : json;
    } catch {
      return "[object]";
    }
  }
  return value;
}

export async function fetchPlatformTableRows(params: {
  platformId: ExternalPlatformId;
  tableName: string;
  limit?: number;
  offset?: number;
  search?: string;
}): Promise<PlatformTableRowsResult> {
  const def = getPlatformDefinition(params.platformId);
  if (!def) throw new Error("Unknown platform");

  const cfg = getPlatformConfig(def);
  if (!cfg.configured) {
    throw new Error(`${def.name} is not configured yet (${cfg.envVars.urlVar} / ${cfg.envVars.keyVar})`);
  }

  const discovered = await discoverPublicTables(cfg.url, cfg.key, cfg.allowTables);
  const match = discovered.find((t) => t.name === params.tableName);
  if (!match) {
    throw new Error(`Table "${params.tableName}" was not found in ${def.name}`);
  }

  const limit = Math.min(100, Math.max(5, Number(params.limit || 25)));
  const offset = Math.max(0, Number(params.offset || 0));
  const search = (params.search ?? "").trim();

  const client = createExternalClient(cfg.url, cfg.key);
  const dateColumn = detectDateColumn(match.columns);
  const hasIdColumn = match.columns.some((c) => c.name === "id");

  const textColumns = match.columns
    .filter(
      (c) =>
        !c.sensitive &&
        c.type === "string" &&
        !c.format?.includes("uuid") &&
        !c.format?.includes("timestamp") &&
        c.format !== "date" &&
        c.format !== "date-time"
    )
    .slice(0, 8)
    .map((c) => c.name);

  let query = client.from(match.name).select("*", { count: "exact" });

  if (search && textColumns.length > 0) {
    const safeNeedle = search.replace(/[,()*%]/g, " ").trim();
    if (safeNeedle) {
      query = query.or(textColumns.map((col) => `${col}.ilike.%${safeNeedle}%`).join(","));
    }
  }

  if (dateColumn) {
    query = query.order(dateColumn, { ascending: false, nullsFirst: false });
  } else if (hasIdColumn) {
    query = query.order("id", { ascending: false });
  }

  const { data, count, error } = await withTimeout(
    Promise.resolve(query.range(offset, offset + limit - 1)),
    REQUEST_TIMEOUT_MS,
    `Query ${match.name}`
  );

  if (error) {
    throw new Error(sanitizeError(error.message));
  }

  const rawRows = (Array.isArray(data) ? data : []) as Array<Record<string, unknown>>;

  // Infer columns from actual row keys if OpenAPI had empty properties
  const columns: DiscoveredColumn[] =
    match.columns.length > 0
      ? match.columns
      : Array.from(new Set(rawRows.flatMap((r) => Object.keys(r)))).map((name) => ({
          name,
          type: "string",
          sensitive: isSensitiveColumn(name)
        }));

  const rows = rawRows.map((row) => {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      clean[k] = sanitizeCellValue(k, v);
    }
    return clean;
  });

  return {
    platform: def.id,
    table: match.name,
    label: humanizeIdentifier(match.name),
    totalCount: typeof count === "number" ? count : rows.length,
    dateColumn,
    columns,
    rows,
    limit,
    offset,
    fetchedAt: new Date().toISOString()
  };
}
