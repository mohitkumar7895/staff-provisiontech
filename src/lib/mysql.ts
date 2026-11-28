import mysql, { type Pool, type PoolOptions, type RowDataPacket, type ResultSetHeader } from "mysql2/promise";
import { randomBytes } from "crypto";
import { MYSQL_TABLE_DDLS } from "@/lib/mysqlSchema";

export type DatabaseIssue = {
  message: string;
  status: number;
};

type MysqlGlobalCache = {
  pool: Pool | null;
  initPromise: Promise<void> | null;
  initialized: boolean;
};

declare global {
  var _mysqlCache: MysqlGlobalCache | undefined;
}

const cache: MysqlGlobalCache = global._mysqlCache ?? {
  pool: null,
  initPromise: null,
  initialized: false,
};

if (process.env.NODE_ENV !== "production") {
  global._mysqlCache = cache;
}

function getPoolOptions(): PoolOptions {
  const urlString = (process.env.MYSQL_URL || process.env.DATABASE_URL || "").trim();
  if (urlString && /^mysql2?:\/\//i.test(urlString)) {
    const parsed = new URL(urlString);
    return {
      host: parsed.hostname || "127.0.0.1",
      port: parsed.port ? Number(parsed.port) : 3306,
      user: decodeURIComponent(parsed.username || "root"),
      password: decodeURIComponent(parsed.password || ""),
      database: parsed.pathname.replace(/^\//, "") || "staff",
      waitForConnections: true,
      connectionLimit: 15,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
      charset: "utf8mb4",
      timezone: "Z",
      decimalNumbers: true,
    };
  }

  return {
    host: (process.env.MYSQL_HOST || "127.0.0.1").trim(),
    port: Number(process.env.MYSQL_PORT || 3306),
    user: (process.env.MYSQL_USER || "root").trim(),
    password: process.env.MYSQL_PASSWORD ?? "",
    database: (process.env.MYSQL_DATABASE || "staff").trim(),
    waitForConnections: true,
    connectionLimit: 15,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    charset: "utf8mb4",
    timezone: "Z",
    decimalNumbers: true,
  };
}

export function getPool(): Pool {
  if (!cache.pool) {
    cache.pool = mysql.createPool(getPoolOptions());
  }
  return cache.pool;
}

export async function queryRows<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const pool = getPool();
  const [rows] = await pool.query<RowDataPacket[]>(sql, params);
  return rows as unknown as T[];
}

export async function executeSql(
  sql: string,
  params: unknown[] = [],
): Promise<ResultSetHeader> {
  const pool = getPool();
  const [result] = await pool.query<ResultSetHeader>(sql, params);
  return result;
}

async function ensureSchemaInitialized(): Promise<void> {
  if (cache.initialized) return;
  if (!cache.initPromise) {
    cache.initPromise = (async () => {
      const pool = getPool();
      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS cnt FROM information_schema.tables WHERE table_schema = DATABASE()",
      );
      const tableCount = Number(rows[0]?.cnt ?? 0);
      if (tableCount < MYSQL_TABLE_DDLS.length) {
        for (const ddl of MYSQL_TABLE_DDLS) {
          await pool.query(ddl);
        }
      }
      cache.initialized = true;
    })().catch((err) => {
      cache.initPromise = null;
      throw err;
    });
  }
  await cache.initPromise;
}

export function generateId(): string {
  return randomBytes(12).toString("hex");
}

export function isValidId(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) return false;
  return /^[a-zA-Z0-9_-]+$/.test(trimmed);
}

export function getDatabaseIssue(error: unknown): DatabaseIssue {
  const err = error as {
    code?: string;
    errno?: number;
    sqlMessage?: string;
    message?: string;
  } | null;

  const code = err?.code || "";
  const errno = err?.errno;
  const message = err?.sqlMessage || (error instanceof Error ? error.message : "Database unavailable");
  const lower = message.toLowerCase();

  if (code === "ER_DUP_ENTRY" || errno === 1062 || lower.includes("duplicate entry")) {
    const keyMatch = message.match(/for key ['`]?(?:[^.'`]+\.)?([^'`]+)['`]?/i);
    let fieldName = keyMatch ? keyMatch[1] : "field";
    fieldName = fieldName
      .replace(/^uq_[a-z0-9_]+_/, "")
      .replace(/^idx_[a-z0-9_]+_/, "")
      .replace(/_unique$/, "");
    return {
      status: 409,
      message: `An entry with this ${fieldName} already exists.`,
    };
  }

  if (
    code === "ECONNREFUSED" ||
    code === "ENOTFOUND" ||
    code === "ETIMEDOUT" ||
    code === "PROTOCOL_CONNECTION_LOST" ||
    lower.includes("econnrefused")
  ) {
    return {
      status: 503,
      message:
        "Could not connect to MySQL server. Make sure MySQL (XAMPP / MariaDB) is running and MYSQL_HOST/MYSQL_PORT/MYSQL_DATABASE are configured.",
    };
  }

  if (code === "ER_ACCESS_DENIED_ERROR" || errno === 1045) {
    return {
      status: 503,
      message: "MySQL authentication failed. Check MYSQL_USER and MYSQL_PASSWORD in .env.local.",
    };
  }

  if (code === "ER_BAD_DB_ERROR" || errno === 1049) {
    return {
      status: 503,
      message: `MySQL database "${process.env.MYSQL_DATABASE || "staff"}" does not exist. Create it first.`,
    };
  }

  return {
    status: 503,
    message,
  };
}

// Keep alias for clean imports
export const getMysqlIssue = getDatabaseIssue;

export default async function connectDB(): Promise<Pool> {
  const pool = getPool();
  await ensureSchemaInitialized();
  return pool;
}
