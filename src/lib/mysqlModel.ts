import connectDB, { executeSql, generateId, queryRows } from "@/lib/mysql";

export type ColumnType =
  | "string"
  | "text"
  | "number"
  | "boolean"
  | "date"
  | "json"
  | "jsonArray"
  | "buffer";

export interface ColumnDef {
  type: ColumnType;
  default?: unknown | (() => unknown);
  required?: boolean;
  trim?: boolean;
  lowercase?: boolean;
  uppercase?: boolean;
  ref?: string;
  column?: string;
}

export interface MysqlModelConfig {
  name: string;
  table: string;
  columns: Record<string, ColumnDef>;
  timestamps?: boolean | "createdOnly";
}

export type DocRecord<T = any> = T & {
  _id: string;
  id?: string;
  createdAt?: Date;
  updatedAt?: Date;
  save(): Promise<DocRecord<T>>;
  toObject(): T & { _id: string; createdAt?: Date; updatedAt?: Date };
};

export function toSnakeCase(name: string): string {
  if (name === "_id" || name === "id") return "id";
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
    .toLowerCase();
}

function quoteIdent(ident: string): string {
  return `\`${ident.replace(/`/g, "``")}\``;
}

function escapeLike(str: string): string {
  return str.replace(/[\\%_]/g, (m) => `\\${m}`);
}

function normalizeDateInput(val: unknown): Date | null {
  if (val === null || val === undefined || val === "") return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }
  const d = new Date(val as string | number);
  return Number.isNaN(d.getTime()) ? null : d;
}

function stripNestedPath(obj: Record<string, unknown>, pathParts: string[]): void {
  if (!obj || typeof obj !== "object" || pathParts.length === 0) return;
  const [head, ...rest] = pathParts;
  if (rest.length === 0) {
    delete obj[head];
    return;
  }
  const next = obj[head];
  if (next && typeof next === "object" && !Array.isArray(next)) {
    stripNestedPath(next as Record<string, unknown>, rest);
  }
}

// Global model registry for .populate()
type RegistryEntry = {
  table: string;
  config: MysqlModelConfig;
  colMap: Map<string, { field: string; col: string; def: ColumnDef }>;
  hydrateRow: (row: Record<string, unknown>, lean: boolean) => any;
};

declare global {
  var _mysqlModelRegistry: Map<string, RegistryEntry> | undefined;
}

const modelRegistry: Map<string, RegistryEntry> =
  global._mysqlModelRegistry ?? new Map<string, RegistryEntry>();
global._mysqlModelRegistry = modelRegistry;

type PopulateSpec = {
  path: string;
  select?: string;
};

class QueryBuilder<T = any> implements PromiseLike<T> {
  private _select?: string;
  private _sort?: Record<string, 1 | -1 | "asc" | "desc">;
  private _skip?: number;
  private _limit?: number;
  private _lean = false;
  private _populates: PopulateSpec[] = [];
  private _executor: (opts: {
    select?: string;
    sort?: Record<string, 1 | -1 | "asc" | "desc">;
    skip?: number;
    limit?: number;
    lean: boolean;
    populates: PopulateSpec[];
  }) => Promise<T>;

  constructor(
    executor: (opts: {
      select?: string;
      sort?: Record<string, 1 | -1 | "asc" | "desc">;
      skip?: number;
      limit?: number;
      lean: boolean;
      populates: PopulateSpec[];
    }) => Promise<T>,
  ) {
    this._executor = executor;
  }

  select(fields: string): this {
    this._select = fields;
    return this;
  }

  sort(spec: Record<string, 1 | -1 | "asc" | "desc">): this {
    this._sort = spec;
    return this;
  }

  skip(n: number): this {
    this._skip = Math.max(0, Number(n) || 0);
    return this;
  }

  limit(n: number): this {
    this._limit = Math.max(0, Number(n) || 0);
    return this;
  }

  lean(): this {
    this._lean = true;
    return this;
  }

  populate(path: string, select?: string): this {
    this._populates.push({ path, select });
    return this;
  }

  exec(): Promise<T> {
    return this._executor({
      select: this._select,
      sort: this._sort,
      skip: this._skip,
      limit: this._limit,
      lean: this._lean,
      populates: this._populates,
    });
  }

  then<TResult1 = T, TResult2 = never>(
    onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.exec().then(onfulfilled, onrejected);
  }

  catch<TResult = never>(
    onrejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null,
  ): Promise<T | TResult> {
    return this.exec().catch(onrejected);
  }

  finally(onfinally?: (() => void) | null): Promise<T> {
    return this.exec().finally(onfinally);
  }
}

export interface MysqlModel<T = any> {
  new (data?: Partial<T>): DocRecord<T>;
  modelName: string;
  tableName: string;
  find(filter?: Record<string, unknown>): QueryBuilder<Array<DocRecord<T>>>;
  findOne(filter?: Record<string, unknown>): QueryBuilder<DocRecord<T> | null>;
  findById(id: string | unknown): QueryBuilder<DocRecord<T> | null>;
  create(data: Record<string, unknown>): Promise<DocRecord<T>>;
  insertMany(docs: Array<Record<string, unknown>>): Promise<Array<DocRecord<T>>>;
  findByIdAndUpdate(
    id: string | unknown,
    update: Record<string, unknown>,
    options?: { new?: boolean; runValidators?: boolean; lean?: boolean },
  ): QueryBuilder<DocRecord<T> | null>;
  findOneAndUpdate(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
    options?: { new?: boolean; runValidators?: boolean; upsert?: boolean; lean?: boolean },
  ): QueryBuilder<DocRecord<T> | null>;
  updateOne(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
  ): Promise<{ matchedCount: number; modifiedCount: number }>;
  updateMany(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
  ): Promise<{ matchedCount: number; modifiedCount: number }>;
  findByIdAndDelete(id: string | unknown): QueryBuilder<DocRecord<T> | null>;
  findOneAndDelete(filter: Record<string, unknown>): QueryBuilder<DocRecord<T> | null>;
  deleteOne(filter: Record<string, unknown>): Promise<{ deletedCount: number }>;
  deleteMany(filter?: Record<string, unknown>): Promise<{ deletedCount: number }>;
  countDocuments(filter?: Record<string, unknown>): Promise<number>;
  estimatedDocumentCount(): Promise<number>;
  distinct<V = unknown>(field: string, filter?: Record<string, unknown>): Promise<V[]>;
  aggregate<R = Record<string, any>>(pipeline: Array<Record<string, any>>): Promise<R[]>;
}

export function createMysqlModel<T = any>(
  config: MysqlModelConfig,
): MysqlModel<T> {
  const table = config.table;
  const hasCreatedAt = config.timestamps === true || config.timestamps === "createdOnly";
  const hasUpdatedAt = config.timestamps === true;

  // Build field <-> SQL column mapping
  const colMap = new Map<string, { field: string; col: string; def: ColumnDef }>();
  const sqlToField = new Map<string, { field: string; def: ColumnDef }>();

  for (const [field, def] of Object.entries(config.columns)) {
    const col = def.column || toSnakeCase(field);
    colMap.set(field, { field, col, def });
    sqlToField.set(col, { field, def });
  }

  function resolveFieldColumn(field: string): { col: string; def?: ColumnDef } | null {
    if (field === "_id" || field === "id") {
      return { col: "id", def: { type: "string" } };
    }
    if (field === "createdAt" && hasCreatedAt) {
      return { col: "created_at", def: { type: "date" } };
    }
    if (field === "updatedAt" && hasUpdatedAt) {
      return { col: "updated_at", def: { type: "date" } };
    }
    const found = colMap.get(field);
    if (found) return { col: found.col, def: found.def };
    return null;
  }

  function getDefaultValue(def: ColumnDef): unknown {
    if (def.default === undefined) return undefined;
    if (typeof def.default === "function") return (def.default as () => unknown)();
    if (Array.isArray(def.default)) return [...def.default];
    if (def.default && typeof def.default === "object" && !(def.default instanceof Date)) {
      return { ...(def.default as Record<string, unknown>) };
    }
    return def.default;
  }

  function serializeValue(val: unknown, def: ColumnDef): unknown {
    if (val === undefined || val === null) {
      return null;
    }
    switch (def.type) {
      case "string":
      case "text": {
        let s = String(val);
        if (def.trim) s = s.trim();
        if (def.lowercase) s = s.toLowerCase();
        if (def.uppercase) s = s.toUpperCase();
        return s;
      }
      case "number": {
        const n = Number(val);
        return Number.isFinite(n) ? n : 0;
      }
      case "boolean": {
        return val ? 1 : 0;
      }
      case "date": {
        return normalizeDateInput(val);
      }
      case "json": {
        return JSON.stringify(val);
      }
      case "jsonArray": {
        const arr = Array.isArray(val) ? val : [val];
        return JSON.stringify(arr.map((item) => (item !== null && item !== undefined && typeof item === "object" && "_id" in (item as object) ? String((item as { _id: unknown })._id) : item)));
      }
      case "buffer": {
        if (Buffer.isBuffer(val)) return val;
        if (val instanceof Uint8Array) return Buffer.from(val);
        return Buffer.from(String(val));
      }
      default:
        return val;
    }
  }

  function deserializeValue(val: unknown, def: ColumnDef): unknown {
    if (val === null || val === undefined) {
      if (def.type === "jsonArray") return [];
      return val;
    }
    switch (def.type) {
      case "boolean":
        return Boolean(val);
      case "number":
        return Number(val);
      case "date":
        return val instanceof Date ? val : new Date(val as string | number);
      case "json": {
        if (typeof val === "string") {
          try {
            return JSON.parse(val);
          } catch {
            return null;
          }
        }
        return val;
      }
      case "jsonArray": {
        if (typeof val === "string") {
          try {
            const parsed = JSON.parse(val);
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        }
        return Array.isArray(val) ? val : [];
      }
      case "buffer": {
        if (Buffer.isBuffer(val)) return val;
        if (val instanceof Uint8Array) return Buffer.from(val);
        return val;
      }
      default:
        return val;
    }
  }

  function attachDocMethods(obj: Record<string, unknown>, isNew: boolean): DocRecord<T> {
    let persisted = !isNew;

    Object.defineProperty(obj, "toObject", {
      enumerable: false,
      configurable: true,
      value: () => {
        const copy: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(obj)) {
          copy[k] = v;
        }
        return copy;
      },
    });

    Object.defineProperty(obj, "save", {
      enumerable: false,
      configurable: true,
      value: async () => {
        await connectDB();
        const now = new Date();
        if (!persisted) {
          const id = obj._id ? String(obj._id) : generateId();
          obj._id = id;
          const cols: string[] = [quoteIdent("id")];
          const placeholders: string[] = ["?"];
          const params: unknown[] = [id];

          for (const [field, entry] of colMap.entries()) {
            let v = obj[field];
            if (v === undefined) {
              v = getDefaultValue(entry.def);
              if (v !== undefined) obj[field] = v;
            }
            if (v !== undefined) {
              cols.push(quoteIdent(entry.col));
              placeholders.push("?");
              params.push(serializeValue(v, entry.def));
            }
          }
          if (hasCreatedAt) {
            obj.createdAt = obj.createdAt instanceof Date ? obj.createdAt : now;
            cols.push(quoteIdent("created_at"));
            placeholders.push("?");
            params.push(obj.createdAt);
          }
          if (hasUpdatedAt) {
            obj.updatedAt = now;
            cols.push(quoteIdent("updated_at"));
            placeholders.push("?");
            params.push(now);
          }

          await executeSql(
            `INSERT INTO ${quoteIdent(table)} (${cols.join(", ")}) VALUES (${placeholders.join(", ")})`,
            params,
          );
          persisted = true;
          return obj as DocRecord<T>;
        } else {
          const sets: string[] = [];
          const params: unknown[] = [];

          for (const [field, entry] of colMap.entries()) {
            const v = obj[field];
            if (v === undefined) {
              // For nullable json/date/string columns explicitly cleared to undefined (e.g. reportingTL = undefined)
              if (entry.def.type === "json" || entry.def.type === "date" || !entry.def.required) {
                sets.push(`${quoteIdent(entry.col)} = ?`);
                params.push(null);
              }
              continue;
            }
            sets.push(`${quoteIdent(entry.col)} = ?`);
            params.push(serializeValue(v, entry.def));
          }

          if (hasUpdatedAt) {
            obj.updatedAt = now;
            sets.push(`${quoteIdent("updated_at")} = ?`);
            params.push(now);
          }

          if (sets.length > 0) {
            params.push(String(obj._id));
            await executeSql(
              `UPDATE ${quoteIdent(table)} SET ${sets.join(", ")} WHERE \`id\` = ?`,
              params,
            );
          }
          return obj as DocRecord<T>;
        }
      },
    });

    return obj as DocRecord<T>;
  }

  function hydrateRow(row: Record<string, unknown>, lean: boolean): any {
    const doc: Record<string, unknown> = {};
    if ("id" in row) {
      doc._id = String(row.id);
    }
    for (const [sqlCol, val] of Object.entries(row)) {
      if (sqlCol === "id") continue;
      if (sqlCol === "created_at") {
        doc.createdAt = val instanceof Date ? val : val ? new Date(val as string) : val;
        continue;
      }
      if (sqlCol === "updated_at") {
        doc.updatedAt = val instanceof Date ? val : val ? new Date(val as string) : val;
        continue;
      }
      const meta = sqlToField.get(sqlCol);
      if (meta) {
        doc[meta.field] = deserializeValue(val, meta.def);
      } else {
        doc[sqlCol] = val;
      }
    }
    return lean ? doc : attachDocMethods(doc, false);
  }

  function buildJsonPathExpr(sqlCol: string, jsonPath: string): string {
    const safePath = `$.${jsonPath.replace(/[^a-zA-Z0-9_.]/g, "")}`;
    return `JSON_UNQUOTE(JSON_EXTRACT(${quoteIdent(sqlCol)}, '${safePath}'))`;
  }

  function buildJsonExtractRaw(sqlCol: string, jsonPath: string): string {
    const safePath = `$.${jsonPath.replace(/[^a-zA-Z0-9_.]/g, "")}`;
    return `JSON_EXTRACT(${quoteIdent(sqlCol)}, '${safePath}')`;
  }

  function buildRegexCondition(expr: string, pattern: string, options: string | undefined, params: unknown[]): string {
    const caseInsensitive = !options || options.includes("i");
    // Exact anchored match: ^...$ (e.g. employee-login exact case-insensitive name match)
    if (pattern.startsWith("^") && pattern.endsWith("$")) {
      const inner = pattern.slice(1, -1).replace(/\\([.*+?^${}()|[\]\\])/g, "$1");
      if (!/[.*+?^${}()|[\]\\]/.test(inner)) {
        params.push(inner);
        return caseInsensitive
          ? `LOWER(COALESCE(${expr}, '')) = LOWER(?)`
          : `COALESCE(${expr}, '') = ?`;
      }
    }
    // Simple substring match (from buildSearchFilter or simple search string)
    const hasRegexMeta = /[.*+?^${}()|[\]\\]/.test(pattern);
    if (!hasRegexMeta) {
      params.push(`%${escapeLike(pattern)}%`);
      return caseInsensitive
        ? `LOWER(COALESCE(${expr}, '')) LIKE LOWER(?)`
        : `COALESCE(${expr}, '') LIKE ?`;
    }
    // Fallback to MariaDB/MySQL REGEXP
    params.push(pattern);
    return caseInsensitive
      ? `LOWER(COALESCE(${expr}, '')) REGEXP LOWER(?)`
      : `COALESCE(${expr}, '') REGEXP ?`;
  }

  function buildFieldCondition(
    key: string,
    val: unknown,
    params: unknown[],
  ): string | null {
    if (val === undefined) return null;

    // Nested JSON path like "reportingTL.email", "reportingTL.id", "domainDetails.renewalDate"
    if (key.includes(".")) {
      const dotIdx = key.indexOf(".");
      const rootField = key.slice(0, dotIdx);
      const subPath = key.slice(dotIdx + 1);
      const rootMeta = resolveFieldColumn(rootField);
      if (!rootMeta) return "1 = 0";

      const col = rootMeta.col;
      const expr = buildJsonPathExpr(col, subPath);
      const rawExpr = buildJsonExtractRaw(col, subPath);

      if (val === null) {
        return `(${quoteIdent(col)} IS NULL OR ${rawExpr} IS NULL OR ${rawExpr} = 'null')`;
      }

      if (typeof val === "object" && !(val instanceof Date) && !(val instanceof RegExp)) {
        const ops = val as Record<string, unknown>;
        const clauses: string[] = [];
        if ("$exists" in ops) {
          if (ops.$exists) {
            clauses.push(`(${quoteIdent(col)} IS NOT NULL AND ${rawExpr} IS NOT NULL AND ${rawExpr} != 'null')`);
          } else {
            clauses.push(`(${quoteIdent(col)} IS NULL OR ${rawExpr} IS NULL OR ${rawExpr} = 'null')`);
          }
        }
        if ("$regex" in ops) {
          clauses.push(buildRegexCondition(expr, String(ops.$regex), ops.$options as string | undefined, params));
        }
        if ("$in" in ops && Array.isArray(ops.$in)) {
          const arr = ops.$in;
          const hasNull = arr.some((x) => x === null);
          const nonNull = arr.filter((x) => x !== null);
          const sub: string[] = [];
          if (nonNull.length > 0) {
            sub.push(`${expr} IN (${nonNull.map(() => "?").join(", ")})`);
            params.push(...nonNull.map(String));
          }
          if (hasNull) {
            sub.push(`(${quoteIdent(col)} IS NULL OR ${rawExpr} IS NULL)`);
          }
          clauses.push(sub.length ? `(${sub.join(" OR ")})` : "1 = 0");
        }
        if ("$ne" in ops) {
          if (ops.$ne === null) {
            clauses.push(`(${quoteIdent(col)} IS NOT NULL AND ${rawExpr} IS NOT NULL)`);
          } else {
            clauses.push(`(${expr} IS NULL OR ${expr} != ?)`);
            params.push(String(ops.$ne));
          }
        }
        if ("$gte" in ops) {
          clauses.push(`${expr} >= ?`);
          params.push(ops.$gte instanceof Date ? ops.$gte.toISOString() : ops.$gte);
        }
        if ("$gt" in ops) {
          clauses.push(`${expr} > ?`);
          params.push(ops.$gt instanceof Date ? ops.$gt.toISOString() : ops.$gt);
        }
        if ("$lte" in ops) {
          clauses.push(`${expr} <= ?`);
          params.push(ops.$lte instanceof Date ? ops.$lte.toISOString() : ops.$lte);
        }
        if ("$lt" in ops) {
          clauses.push(`${expr} < ?`);
          params.push(ops.$lt instanceof Date ? ops.$lt.toISOString() : ops.$lt);
        }
        return clauses.length ? `(${clauses.join(" AND ")})` : null;
      }

      params.push(String(val));
      return `${expr} = ?`;
    }

    const meta = resolveFieldColumn(key);
    if (!meta) return null;

    const colSql = quoteIdent(meta.col);
    const colType = meta.def?.type;

    // Special handling for JSON array columns (e.g. Task.assignedStaffIds)
    if (colType === "jsonArray") {
      if (val === null) {
        return `(${colSql} IS NULL OR ${colSql} = '[]')`;
      }
      if (typeof val === "object" && !(val instanceof Date) && !Array.isArray(val)) {
        const ops = val as Record<string, unknown>;
        if ("$in" in ops && Array.isArray(ops.$in)) {
          const items = ops.$in.filter((x) => x !== null && x !== undefined).map(String);
          if (items.length === 0) return "1 = 0";
          const parts = items.map((item) => {
            params.push(item);
            return `JSON_SEARCH(COALESCE(${colSql}, '[]'), 'one', ?) IS NOT NULL`;
          });
          return `(${parts.join(" OR ")})`;
        }
        if ("$exists" in ops) {
          return ops.$exists ? `${colSql} IS NOT NULL` : `${colSql} IS NULL`;
        }
      }
      params.push(String(val));
      return `JSON_SEARCH(COALESCE(${colSql}, '[]'), 'one', ?) IS NOT NULL`;
    }

    // Special handling for JSON object column checked for null / $exists: false (e.g. reportingTL)
    if (colType === "json") {
      if (val === null) {
        return `(${colSql} IS NULL OR ${colSql} = '' OR ${colSql} = '{}' OR ${colSql} = 'null')`;
      }
      if (typeof val === "object" && !(val instanceof Date) && "$exists" in (val as Record<string, unknown>)) {
        const exists = (val as Record<string, unknown>).$exists;
        return exists
          ? `(${colSql} IS NOT NULL AND ${colSql} != '' AND ${colSql} != '{}' AND ${colSql} != 'null')`
          : `(${colSql} IS NULL OR ${colSql} = '' OR ${colSql} = '{}' OR ${colSql} = 'null')`;
      }
    }

    if (val === null) {
      return `${colSql} IS NULL`;
    }

    if (val instanceof RegExp) {
      return buildRegexCondition(colSql, val.source, val.flags, params);
    }

    // Operator objects ($in, $nin, $ne, $gt, $gte, $lt, $lte, $exists, $regex)
    if (typeof val === "object" && !(val instanceof Date)) {
      const ops = val as Record<string, unknown>;
      const clauses: string[] = [];

      if ("$in" in ops && Array.isArray(ops.$in)) {
        const arr = ops.$in;
        const hasNull = arr.some((x) => x === null);
        const nonNull = arr
          .filter((x) => x !== null && x !== undefined)
          .map((x) => (colType === "boolean" ? (x ? 1 : 0) : x instanceof Date ? x : String(x)));
        const sub: string[] = [];
        if (nonNull.length > 0) {
          sub.push(`${colSql} IN (${nonNull.map(() => "?").join(", ")})`);
          params.push(...nonNull);
        }
        if (hasNull) {
          sub.push(`${colSql} IS NULL`);
        }
        clauses.push(sub.length ? `(${sub.join(" OR ")})` : "1 = 0");
      }

      if ("$nin" in ops && Array.isArray(ops.$nin)) {
        const arr = ops.$nin;
        const hasNull = arr.some((x) => x === null);
        const nonNull = arr.filter((x) => x !== null && x !== undefined);
        const sub: string[] = [];
        if (nonNull.length > 0) {
          if (hasNull) {
            sub.push(`(${colSql} NOT IN (${nonNull.map(() => "?").join(", ")}) AND ${colSql} IS NOT NULL)`);
          } else {
            sub.push(`(${colSql} IS NULL OR ${colSql} NOT IN (${nonNull.map(() => "?").join(", ")}))`);
          }
          params.push(...nonNull);
        } else if (hasNull) {
          sub.push(`${colSql} IS NOT NULL`);
        }
        clauses.push(sub.length ? `(${sub.join(" AND ")})` : "1 = 1");
      }

      if ("$ne" in ops) {
        if (ops.$ne === null) {
          clauses.push(`${colSql} IS NOT NULL`);
        } else {
          const v = colType === "boolean" ? (ops.$ne ? 1 : 0) : ops.$ne;
          clauses.push(`(${colSql} IS NULL OR ${colSql} != ?)`);
          params.push(v);
        }
      }

      if ("$gt" in ops) {
        clauses.push(`${colSql} > ?`);
        params.push(colType === "date" ? normalizeDateInput(ops.$gt) : ops.$gt);
      }
      if ("$gte" in ops) {
        clauses.push(`${colSql} >= ?`);
        params.push(colType === "date" ? normalizeDateInput(ops.$gte) : ops.$gte);
      }
      if ("$lt" in ops) {
        clauses.push(`${colSql} < ?`);
        params.push(colType === "date" ? normalizeDateInput(ops.$lt) : ops.$lt);
      }
      if ("$lte" in ops) {
        clauses.push(`${colSql} <= ?`);
        params.push(colType === "date" ? normalizeDateInput(ops.$lte) : ops.$lte);
      }
      if ("$exists" in ops) {
        clauses.push(ops.$exists ? `${colSql} IS NOT NULL` : `${colSql} IS NULL`);
      }
      if ("$regex" in ops) {
        clauses.push(buildRegexCondition(colSql, String(ops.$regex), ops.$options as string | undefined, params));
      }

      return clauses.length ? `(${clauses.join(" AND ")})` : null;
    }

    // Scalar equality
    if (colType === "boolean") {
      params.push(val ? 1 : 0);
      return `${colSql} = ?`;
    }
    if (colType === "date") {
      params.push(normalizeDateInput(val));
      return `${colSql} = ?`;
    }
    params.push(val);
    return `${colSql} = ?`;
  }

  function buildWhere(filter?: Record<string, unknown>): { sql: string; params: unknown[] } {
    if (!filter || Object.keys(filter).length === 0) {
      return { sql: "", params: [] };
    }
    const params: unknown[] = [];

    const compile = (obj: Record<string, unknown>): string => {
      const parts: string[] = [];
      for (const [k, v] of Object.entries(obj)) {
        if (v === undefined) continue;
        if (k === "$or" && Array.isArray(v)) {
          const sub = v
            .map((branch) => compile(branch as Record<string, unknown>))
            .filter(Boolean);
          parts.push(sub.length ? `(${sub.join(" OR ")})` : "1 = 0");
        } else if (k === "$and" && Array.isArray(v)) {
          const sub = v
            .map((branch) => compile(branch as Record<string, unknown>))
            .filter(Boolean);
          parts.push(sub.length ? `(${sub.join(" AND ")})` : "1 = 1");
        } else {
          const cond = buildFieldCondition(k, v, params);
          if (cond) parts.push(cond);
        }
      }
      return parts.length ? `(${parts.join(" AND ")})` : "";
    };

    const clause = compile(filter);
    return {
      sql: clause ? `WHERE ${clause}` : "",
      params,
    };
  }

  function parseSelect(selectStr?: string): {
    sqlCols: string[];
    excludeNested: string[][];
  } {
    const allSqlCols: string[] = [
      "id",
      ...Array.from(colMap.values()).map((c) => c.col),
      ...(hasCreatedAt ? ["created_at"] : []),
      ...(hasUpdatedAt ? ["updated_at"] : []),
    ];

    if (!selectStr || !selectStr.trim()) {
      return { sqlCols: allSqlCols, excludeNested: [] };
    }

    const tokens = selectStr.trim().split(/\s+/).filter(Boolean);
    const isExclusion = tokens.every((t) => t.startsWith("-"));

    if (isExclusion) {
      const excludedTop = new Set<string>();
      const excludeNested: string[][] = [];
      for (const tok of tokens) {
        const clean = tok.slice(1);
        if (clean.includes(".")) {
          excludeNested.push(clean.split("."));
        } else {
          const meta = resolveFieldColumn(clean);
          if (meta) excludedTop.add(meta.col);
        }
      }
      return {
        sqlCols: allSqlCols.filter((c) => !excludedTop.has(c)),
        excludeNested,
      };
    }

    const included = new Set<string>(["id"]);
    for (const tok of tokens) {
      if (tok.startsWith("-")) continue;
      const rootField = tok.includes(".") ? tok.slice(0, tok.indexOf(".")) : tok;
      const meta = resolveFieldColumn(rootField);
      if (meta) included.add(meta.col);
    }
    return { sqlCols: Array.from(included), excludeNested: [] };
  }

  function buildOrderBy(sort?: Record<string, 1 | -1 | "asc" | "desc">): string {
    if (!sort || Object.keys(sort).length === 0) return "";
    const parts: string[] = [];
    for (const [field, dir] of Object.entries(sort)) {
      const meta = resolveFieldColumn(field);
      if (!meta) continue;
      const sqlDir = dir === 1 || dir === "asc" ? "ASC" : "DESC";
      parts.push(`${quoteIdent(meta.col)} ${sqlDir}`);
    }
    return parts.length ? `ORDER BY ${parts.join(", ")}` : "";
  }

  async function applyPopulates(
    docs: Array<Record<string, unknown>>,
    populates: PopulateSpec[],
  ): Promise<void> {
    if (!populates.length || !docs.length) return;

    for (const pop of populates) {
      const colEntry = colMap.get(pop.path);
      const refName = colEntry?.def.ref;
      if (!refName) continue;
      const refEntry = modelRegistry.get(refName);
      if (!refEntry) continue;

      const ids = Array.from(
        new Set(
          docs
            .map((d) => d[pop.path])
            .filter((v): v is string => typeof v === "string" && v.length > 0),
        ),
      );
      if (!ids.length) continue;

      const selectCols = new Set<string>(["id"]);
      if (pop.select) {
        for (const tok of pop.select.trim().split(/\s+/)) {
          if (!tok || tok.startsWith("-")) continue;
          const found = refEntry.colMap.get(tok);
          if (found) selectCols.add(found.col);
        }
      } else {
        for (const c of refEntry.colMap.values()) selectCols.add(c.col);
      }

      const sql = `SELECT ${Array.from(selectCols).map(quoteIdent).join(", ")} FROM ${quoteIdent(refEntry.table)} WHERE \`id\` IN (${ids.map(() => "?").join(", ")})`;
      const refRows = await queryRows<Record<string, unknown>>(sql, ids);
      const refMap = new Map<string, Record<string, unknown>>();
      for (const r of refRows) {
        const hydrated = refEntry.hydrateRow(r, true);
        refMap.set(String(hydrated._id), hydrated);
      }

      for (const d of docs) {
        const fk = d[pop.path];
        if (typeof fk === "string" && refMap.has(fk)) {
          d[pop.path] = refMap.get(fk);
        }
      }
    }
  }

  function hasNestedDotKeys(update: Record<string, unknown>): boolean {
    for (const [k, v] of Object.entries(update)) {
      if ((k === "$set" || k === "$unset") && v && typeof v === "object") {
        if (Object.keys(v as Record<string, unknown>).some((sub) => sub.includes("."))) {
          return true;
        }
      } else if (!k.startsWith("$") && k.includes(".")) {
        return true;
      }
    }
    return false;
  }

  function setNestedPath(target: Record<string, unknown>, path: string, value: unknown) {
    const parts = path.split(".").filter(Boolean);
    if (parts.length === 0) return;
    let cursor: Record<string, unknown> = target;
    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      const next = cursor[part];
      if (!next || typeof next !== "object" || Array.isArray(next)) {
        cursor[part] = {};
      } else {
        cursor[part] = { ...(next as Record<string, unknown>) };
      }
      cursor = cursor[part] as Record<string, unknown>;
    }
    cursor[parts[parts.length - 1]] = value;
  }

  function deleteNestedPath(target: Record<string, unknown>, path: string) {
    const parts = path.split(".").filter(Boolean);
    if (parts.length === 0) return;
    let cursor: Record<string, unknown> = target;
    for (let i = 0; i < parts.length - 1; i++) {
      const next = cursor[parts[i]];
      if (!next || typeof next !== "object") return;
      cursor = next as Record<string, unknown>;
    }
    delete cursor[parts[parts.length - 1]];
  }

  function prepareUpdateAssignments(
    update: Record<string, unknown>,
    existingDoc?: Record<string, unknown> | null,
  ): {
    sets: string[];
    params: unknown[];
  } {
    const sets: string[] = [];
    const params: unknown[] = [];

    const setPayload: Record<string, unknown> = {};
    const unsetPayload: Record<string, unknown> = {};
    const incPayload: Record<string, number> = {};

    for (const [k, v] of Object.entries(update)) {
      if (k === "$set" && v && typeof v === "object") {
        Object.assign(setPayload, v);
      } else if (k === "$unset" && v && typeof v === "object") {
        Object.assign(unsetPayload, v);
      } else if (k === "$inc" && v && typeof v === "object") {
        Object.assign(incPayload, v);
      } else if (!k.startsWith("$")) {
        setPayload[k] = v;
      }
    }

    const nestedRoots = new Map<string, Record<string, unknown>>();
    const ensureRootClone = (rootField: string) => {
      let cloned = nestedRoots.get(rootField);
      if (!cloned) {
        const base =
          setPayload[rootField] && typeof setPayload[rootField] === "object"
            ? setPayload[rootField]
            : existingDoc?.[rootField];
        cloned =
          base && typeof base === "object" && !Array.isArray(base)
            ? { ...(base as Record<string, unknown>) }
            : {};
        nestedRoots.set(rootField, cloned);
      }
      return cloned;
    };

    for (const [field, val] of Object.entries(setPayload)) {
      if (val === undefined) continue;
      if (field === "_id" || field === "id") continue;
      if (field.includes(".")) {
        const dotIdx = field.indexOf(".");
        const rootField = field.slice(0, dotIdx);
        const subPath = field.slice(dotIdx + 1);
        if (!colMap.has(rootField)) continue;
        setNestedPath(ensureRootClone(rootField), subPath, val);
        continue;
      }
      const entry = colMap.get(field);
      if (!entry) continue;
      if (nestedRoots.has(field)) continue;
      sets.push(`${quoteIdent(entry.col)} = ?`);
      params.push(serializeValue(val, entry.def));
    }

    for (const field of Object.keys(unsetPayload)) {
      if (field.includes(".")) {
        const dotIdx = field.indexOf(".");
        const rootField = field.slice(0, dotIdx);
        const subPath = field.slice(dotIdx + 1);
        if (!colMap.has(rootField)) continue;
        deleteNestedPath(ensureRootClone(rootField), subPath);
        continue;
      }
      const entry = colMap.get(field);
      if (!entry) continue;
      sets.push(`${quoteIdent(entry.col)} = NULL`);
    }

    for (const [rootField, mergedObj] of nestedRoots.entries()) {
      const entry = colMap.get(rootField);
      if (!entry) continue;
      sets.push(`${quoteIdent(entry.col)} = ?`);
      params.push(serializeValue(mergedObj, entry.def));
    }

    for (const [field, amount] of Object.entries(incPayload)) {
      const entry = colMap.get(field);
      if (!entry) continue;
      sets.push(`${quoteIdent(entry.col)} = COALESCE(${quoteIdent(entry.col)}, 0) + ?`);
      params.push(Number(amount) || 0);
    }

    if (hasUpdatedAt) {
      sets.push(`${quoteIdent("updated_at")} = ?`);
      params.push(new Date());
    }

    return { sets, params };
  }

  // Register model in global registry for .populate()
  modelRegistry.set(config.name, {
    table,
    config,
    colMap,
    hydrateRow,
  });

  // Constructor function supporting `new Model(data)`
  function ModelConstructor(this: Record<string, unknown>, data: Record<string, unknown> = {}) {
    this._id = data._id ? String(data._id) : generateId();
    for (const [field, entry] of colMap.entries()) {
      if (data[field] !== undefined) {
        this[field] = data[field];
      } else {
        const defVal = getDefaultValue(entry.def);
        if (defVal !== undefined) {
          this[field] = defVal;
        }
      }
    }
    return attachDocMethods(this, true);
  }

  const Model = ModelConstructor as unknown as MysqlModel<T>;
  Model.modelName = config.name;
  Model.tableName = table;

  Model.find = (filter = {}) =>
    new QueryBuilder(async (opts) => {
      await connectDB();
      const { sqlCols, excludeNested } = parseSelect(opts.select);
      const { sql: whereSql, params } = buildWhere(filter);
      const orderSql = buildOrderBy(opts.sort);
      let limitSql = "";
      if (opts.limit !== undefined && opts.skip !== undefined) {
        limitSql = `LIMIT ${opts.limit} OFFSET ${opts.skip}`;
      } else if (opts.limit !== undefined) {
        limitSql = `LIMIT ${opts.limit}`;
      } else if (opts.skip !== undefined) {
        limitSql = `LIMIT 18446744073709551615 OFFSET ${opts.skip}`;
      }

      const sql = `SELECT ${sqlCols.map(quoteIdent).join(", ")} FROM ${quoteIdent(table)} ${whereSql} ${orderSql} ${limitSql}`;
      const rows = await queryRows<Record<string, unknown>>(sql, params);
      const docs = rows.map((r) => {
        const doc = hydrateRow(r, opts.lean);
        for (const pathParts of excludeNested) {
          stripNestedPath(doc, pathParts);
        }
        return doc;
      });
      await applyPopulates(docs, opts.populates);
      return docs;
    });

  Model.findOne = (filter = {}) =>
    new QueryBuilder(async (opts) => {
      await connectDB();
      const { sqlCols, excludeNested } = parseSelect(opts.select);
      const { sql: whereSql, params } = buildWhere(filter);
      const orderSql = buildOrderBy(opts.sort);
      const sql = `SELECT ${sqlCols.map(quoteIdent).join(", ")} FROM ${quoteIdent(table)} ${whereSql} ${orderSql} LIMIT 1`;
      const rows = await queryRows<Record<string, unknown>>(sql, params);
      if (!rows.length) return null;
      const doc = hydrateRow(rows[0], opts.lean);
      for (const pathParts of excludeNested) {
        stripNestedPath(doc, pathParts);
      }
      await applyPopulates([doc], opts.populates);
      return doc;
    });

  Model.findById = (id: string | unknown) =>
    new QueryBuilder(async (opts) => {
      if (!id || typeof id !== "string" && typeof id !== "number") return null;
      const strId = String(id).trim();
      if (!strId) return null;
      await connectDB();
      const { sqlCols, excludeNested } = parseSelect(opts.select);
      const sql = `SELECT ${sqlCols.map(quoteIdent).join(", ")} FROM ${quoteIdent(table)} WHERE \`id\` = ? LIMIT 1`;
      const rows = await queryRows<Record<string, unknown>>(sql, [strId]);
      if (!rows.length) return null;
      const doc = hydrateRow(rows[0], opts.lean);
      for (const pathParts of excludeNested) {
        stripNestedPath(doc, pathParts);
      }
      await applyPopulates([doc], opts.populates);
      return doc;
    });

  Model.create = async (data: Record<string, unknown>) => {
    await connectDB();
    const id = data._id ? String(data._id) : generateId();
    const now = new Date();
    const docObj: Record<string, unknown> = { _id: id };

    const cols: string[] = [quoteIdent("id")];
    const placeholders: string[] = ["?"];
    const params: unknown[] = [id];

    for (const [field, entry] of colMap.entries()) {
      let val = data[field];
      if (val === undefined) {
        val = getDefaultValue(entry.def);
      }
      if (val !== undefined) {
        const serialized = serializeValue(val, entry.def);
        cols.push(quoteIdent(entry.col));
        placeholders.push("?");
        params.push(serialized);
        docObj[field] = deserializeValue(serialized, entry.def);
      }
    }

    if (hasCreatedAt) {
      const createdAt = data.createdAt ? normalizeDateInput(data.createdAt) || now : now;
      cols.push(quoteIdent("created_at"));
      placeholders.push("?");
      params.push(createdAt);
      docObj.createdAt = createdAt;
    }
    if (hasUpdatedAt) {
      cols.push(quoteIdent("updated_at"));
      placeholders.push("?");
      params.push(now);
      docObj.updatedAt = now;
    }

    await executeSql(
      `INSERT INTO ${quoteIdent(table)} (${cols.join(", ")}) VALUES (${placeholders.join(", ")})`,
      params,
    );

    return attachDocMethods(docObj, false);
  };

  Model.insertMany = async (docs: Array<Record<string, unknown>>) => {
    const results: Array<DocRecord<T>> = [];
    for (const d of docs) {
      results.push(await Model.create(d));
    }
    return results;
  };

  Model.findByIdAndUpdate = (id, update, options = {}) =>
    new QueryBuilder(async (opts) => {
      if (!id) return null;
      const strId = String(id).trim();
      if (!strId) return null;
      await connectDB();

      if (options.new === false) {
        const existing = await Model.findById(strId).lean();
        if (!existing) return null;
        const { sets, params } = prepareUpdateAssignments(update, existing as Record<string, unknown>);
        if (sets.length > 0) {
          params.push(strId);
          await executeSql(
            `UPDATE ${quoteIdent(table)} SET ${sets.join(", ")} WHERE \`id\` = ?`,
            params,
          );
        }
        return ((opts.lean || options.lean) ? existing : attachDocMethods({ ...existing }, false)) as DocRecord<T>;
      }

      const existingForNested = hasNestedDotKeys(update)
        ? ((await Model.findById(strId).lean()) as Record<string, unknown> | null)
        : null;
      const { sets, params } = prepareUpdateAssignments(update, existingForNested);
      if (sets.length > 0) {
        params.push(strId);
        const res = await executeSql(
          `UPDATE ${quoteIdent(table)} SET ${sets.join(", ")} WHERE \`id\` = ?`,
          params,
        );
        if (res.affectedRows === 0) return null;
      }

      const freshQuery = Model.findById(strId);
      if (opts.select) freshQuery.select(opts.select);
      if (opts.lean || options.lean) freshQuery.lean();
      for (const pop of opts.populates) freshQuery.populate(pop.path, pop.select);
      return freshQuery;
    });

  Model.findOneAndUpdate = (filter, update, options = {}) =>
    new QueryBuilder<DocRecord<T> | null>(async (opts) => {
      await connectDB();
      const existing = await Model.findOne(filter).lean();
      if (!existing) {
        if (options.upsert) {
          const created = await Model.create({ ...filter, ...update });
          return ((opts.lean || options.lean) ? created.toObject() : created) as DocRecord<T>;
        }
        return null;
      }

      const strId = String(existing._id);
      const { sets, params } = prepareUpdateAssignments(update, existing as Record<string, unknown>);
      if (sets.length > 0) {
        params.push(strId);
        await executeSql(
          `UPDATE ${quoteIdent(table)} SET ${sets.join(", ")} WHERE \`id\` = ?`,
          params,
        );
      }

      if (options.new === false) {
        return ((opts.lean || options.lean) ? existing : attachDocMethods({ ...existing }, false)) as DocRecord<T>;
      }

      const freshQuery = Model.findById(strId);
      if (opts.select) freshQuery.select(opts.select);
      if (opts.lean || options.lean) freshQuery.lean();
      for (const pop of opts.populates) freshQuery.populate(pop.path, pop.select);
      return freshQuery;
    });

  Model.updateOne = async (filter, update) => {
    await connectDB();
    const existing = hasNestedDotKeys(update)
      ? await Model.findOne(filter).lean()
      : await Model.findOne(filter).select("_id").lean();
    if (!existing) return { matchedCount: 0, modifiedCount: 0 };
    const { sets, params } = prepareUpdateAssignments(update, existing as Record<string, unknown>);
    if (!sets.length) return { matchedCount: 1, modifiedCount: 0 };
    params.push(String(existing._id));
    const res = await executeSql(
      `UPDATE ${quoteIdent(table)} SET ${sets.join(", ")} WHERE \`id\` = ?`,
      params,
    );
    return { matchedCount: res.affectedRows, modifiedCount: res.changedRows ?? res.affectedRows };
  };

  Model.updateMany = async (filter, update) => {
    await connectDB();
    if (hasNestedDotKeys(update)) {
      const docs = await Model.find(filter).lean();
      let modified = 0;
      for (const doc of docs) {
        const { sets, params } = prepareUpdateAssignments(update, doc as Record<string, unknown>);
        if (!sets.length) continue;
        params.push(String(doc._id));
        const res = await executeSql(
          `UPDATE ${quoteIdent(table)} SET ${sets.join(", ")} WHERE \`id\` = ?`,
          params,
        );
        modified += res.changedRows ?? res.affectedRows;
      }
      return { matchedCount: docs.length, modifiedCount: modified };
    }
    const { sets, params: setParams } = prepareUpdateAssignments(update);
    if (!sets.length) return { matchedCount: 0, modifiedCount: 0 };
    const { sql: whereSql, params: whereParams } = buildWhere(filter);
    const res = await executeSql(
      `UPDATE ${quoteIdent(table)} SET ${sets.join(", ")} ${whereSql}`,
      [...setParams, ...whereParams],
    );
    return { matchedCount: res.affectedRows, modifiedCount: res.changedRows ?? res.affectedRows };
  };

  Model.findByIdAndDelete = (id) =>
    new QueryBuilder(async (opts) => {
      if (!id) return null;
      const strId = String(id).trim();
      if (!strId) return null;
      await connectDB();
      const existing = await Model.findById(strId).lean();
      if (!existing) return null;
      await executeSql(`DELETE FROM ${quoteIdent(table)} WHERE \`id\` = ?`, [strId]);
      return opts.lean ? existing : attachDocMethods({ ...existing }, false);
    });

  Model.findOneAndDelete = (filter) =>
    new QueryBuilder(async (opts) => {
      await connectDB();
      const existing = await Model.findOne(filter).lean();
      if (!existing) return null;
      await executeSql(`DELETE FROM ${quoteIdent(table)} WHERE \`id\` = ?`, [String(existing._id)]);
      return opts.lean ? existing : attachDocMethods({ ...existing }, false);
    });

  Model.deleteOne = async (filter) => {
    await connectDB();
    const existing = await Model.findOne(filter).select("_id").lean();
    if (!existing) return { deletedCount: 0 };
    const res = await executeSql(`DELETE FROM ${quoteIdent(table)} WHERE \`id\` = ?`, [String(existing._id)]);
    return { deletedCount: res.affectedRows };
  };

  Model.deleteMany = async (filter = {}) => {
    await connectDB();
    const { sql: whereSql, params } = buildWhere(filter);
    const res = await executeSql(`DELETE FROM ${quoteIdent(table)} ${whereSql}`, params);
    return { deletedCount: res.affectedRows };
  };

  Model.countDocuments = async (filter = {}) => {
    await connectDB();
    const { sql: whereSql, params } = buildWhere(filter);
    const rows = await queryRows<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM ${quoteIdent(table)} ${whereSql}`,
      params,
    );
    return Number(rows[0]?.cnt ?? 0);
  };

  Model.estimatedDocumentCount = async () => {
    return Model.countDocuments({});
  };

  Model.distinct = async <V = unknown>(field: string, filter: Record<string, unknown> = {}) => {
    await connectDB();
    const meta = resolveFieldColumn(field);
    if (!meta) return [];
    const { sql: whereSql, params } = buildWhere(filter);
    const rows = await queryRows<Record<string, unknown>>(
      `SELECT DISTINCT ${quoteIdent(meta.col)} AS val FROM ${quoteIdent(table)} ${whereSql}`,
      params,
    );
    return rows
      .map((r) => (meta.def ? deserializeValue(r.val, meta.def) : r.val))
      .filter((v) => v !== null && v !== undefined) as V[];
  };

  Model.aggregate = async <R = Record<string, any>>(pipeline: Array<Record<string, any>>) => {
    await connectDB();
    let matchFilter: Record<string, unknown> = {};
    let groupSpec: Record<string, any> | null = null;
    let sortSpec: Record<string, 1 | -1> | null = null;
    let limitNum: number | null = null;

    for (const stage of pipeline) {
      if ("$match" in stage) {
        matchFilter = { ...matchFilter, ...stage.$match };
      } else if ("$group" in stage) {
        groupSpec = stage.$group;
      } else if ("$sort" in stage) {
        sortSpec = stage.$sort;
      } else if ("$limit" in stage) {
        limitNum = Number(stage.$limit);
      }
    }

    const { sql: whereSql, params } = buildWhere(matchFilter);

    if (!groupSpec) {
      const orderSql = sortSpec ? buildOrderBy(sortSpec) : "";
      const limSql = limitNum ? `LIMIT ${limitNum}` : "";
      const rows = await queryRows<Record<string, unknown>>(
        `SELECT * FROM ${quoteIdent(table)} ${whereSql} ${orderSql} ${limSql}`,
        params,
      );
      return rows.map((r) => hydrateRow(r, true)) as R[];
    }

    const selectParts: string[] = [];
    let groupBySql = "";
    let idColSql: string | null = null;

    const idExpr = groupSpec._id;
    if (idExpr === null) {
      selectParts.push("NULL AS `_id`");
    } else if (typeof idExpr === "string" && idExpr.startsWith("$")) {
      const field = idExpr.slice(1);
      const meta = resolveFieldColumn(field);
      if (meta) {
        idColSql = quoteIdent(meta.col);
        selectParts.push(`${idColSql} AS \`_id\``);
        groupBySql = `GROUP BY ${idColSql}`;
      } else {
        selectParts.push("NULL AS `_id`");
      }
    }

    for (const [alias, expr] of Object.entries(groupSpec)) {
      if (alias === "_id") continue;
      if (expr && typeof expr === "object") {
        if ("$sum" in expr) {
          if (expr.$sum === 1) {
            selectParts.push(`COUNT(*) AS ${quoteIdent(alias)}`);
          } else if (typeof expr.$sum === "string" && expr.$sum.startsWith("$")) {
            const f = expr.$sum.slice(1);
            const meta = resolveFieldColumn(f);
            if (meta) {
              selectParts.push(`COALESCE(SUM(${quoteIdent(meta.col)}), 0) AS ${quoteIdent(alias)}`);
            }
          }
        } else if ("$avg" in expr && typeof expr.$avg === "string" && expr.$avg.startsWith("$")) {
          const meta = resolveFieldColumn(expr.$avg.slice(1));
          if (meta) {
            selectParts.push(`COALESCE(AVG(${quoteIdent(meta.col)}), 0) AS ${quoteIdent(alias)}`);
          }
        } else if ("$min" in expr && typeof expr.$min === "string" && expr.$min.startsWith("$")) {
          const meta = resolveFieldColumn(expr.$min.slice(1));
          if (meta) {
            selectParts.push(`MIN(${quoteIdent(meta.col)}) AS ${quoteIdent(alias)}`);
          }
        } else if ("$max" in expr && typeof expr.$max === "string" && expr.$max.startsWith("$")) {
          const meta = resolveFieldColumn(expr.$max.slice(1));
          if (meta) {
            selectParts.push(`MAX(${quoteIdent(meta.col)}) AS ${quoteIdent(alias)}`);
          }
        }
      }
    }

    let orderSql = "";
    if (sortSpec) {
      const orderParts: string[] = [];
      for (const [k, dir] of Object.entries(sortSpec)) {
        const d = dir === 1 ? "ASC" : "DESC";
        if (k === "_id" && idColSql) {
          orderParts.push(`\`_id\` ${d}`);
        } else {
          orderParts.push(`${quoteIdent(k)} ${d}`);
        }
      }
      if (orderParts.length) orderSql = `ORDER BY ${orderParts.join(", ")}`;
    }

    const limSql = limitNum ? `LIMIT ${limitNum}` : "";
    const sql = `SELECT ${selectParts.join(", ")} FROM ${quoteIdent(table)} ${whereSql} ${groupBySql} ${orderSql} ${limSql}`;
    const rows = await queryRows<Record<string, unknown>>(sql, params);

    // Ensure numeric aggregate results are JS numbers
    return rows.map((row) => {
      const out: Record<string, unknown> = { ...row };
      for (const [k, v] of Object.entries(out)) {
        if (k !== "_id" && typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v)) {
          out[k] = Number(v);
        }
      }
      return out;
    }) as R[];
  };

  return Model;
}
