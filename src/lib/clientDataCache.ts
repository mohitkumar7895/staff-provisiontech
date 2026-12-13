type CacheEntry = { data: unknown; fetchedAt: number };

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();
const routePrefetched = new Map<string, number>();

const DEFAULT_TTL_MS = 120_000;
const PREFETCH_COOLDOWN_MS = 15_000;

export function getCachedJson<T>(url: string, ttlMs = DEFAULT_TTL_MS): T | undefined {
  const hit = cache.get(url);
  if (!hit) return undefined;
  if (Date.now() - hit.fetchedAt > ttlMs) return undefined;
  return hit.data as T;
}

export function setCachedJson<T>(url: string, data: T) {
  cache.set(url, { data, fetchedAt: Date.now() });
}

export function isCachedStale(url: string, staleMs = 15_000): boolean {
  const hit = cache.get(url);
  if (!hit) return true;
  return Date.now() - hit.fetchedAt > staleMs;
}

export async function fetchJsonCached<T>(
  url: string,
  opts?: { ttlMs?: number; force?: boolean; init?: RequestInit },
): Promise<T> {
  const ttlMs = opts?.ttlMs ?? DEFAULT_TTL_MS;
  if (!opts?.force) {
    const hit = getCachedJson<T>(url, ttlMs);
    if (hit !== undefined) return hit;
    const pending = inflight.get(url);
    if (pending) return pending as Promise<T>;
  }

  const request = fetch(url, { cache: "no-store", ...opts?.init })
    .then(async (res) => {
      const data = await res.json();
      if (!res.ok) throw new Error((data as { error?: string }).error || "Request failed");
      cache.set(url, { data, fetchedAt: Date.now() });
      return data as T;
    })
    .finally(() => {
      inflight.delete(url);
    });

  inflight.set(url, request);
  return request;
}

/** Silent fire-and-forget prefetch used on hover/focus/touchStart of links */
export function prefetchJsonCached(url: string, ttlMs = 30_000): void {
  if (typeof window === "undefined") return;
  if (getCachedJson(url, ttlMs) !== undefined || inflight.has(url)) return;
  void fetchJsonCached(url, { ttlMs }).catch(() => {});
}

export function invalidateCachedUrl(prefix: string) {
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) cache.delete(key);
  }
}

const ROUTE_PREFETCH_APIS: Record<string, string[]> = {
  "/dashboard": ["/api/dashboard/home", "/api/dashboard/stats"],
  "/chat": ["/api/chat/bootstrap"],
  "/sales/dashboard": ["/api/sales/performance?scope=me", "/api/sales/performance?scope=team"],
  "/developer/dashboard": ["/api/developer/work-logs?page=1&limit=15"],
  "/employee-dashboard": ["/api/tasks?page=1&limit=20&search=", "/api/auth/online-today"],
  "/tl-dashboard": ["/api/tl-dashboard"],
  "/employees": ["/api/employees?lite=1"],
  "/tls": ["/api/employees/managers", "/api/employees?lite=1", "/api/employees?filter=unassigned&lite=1"],
  "/attendance": ["/api/employees?lite=1&limit=500", "/api/salary-calculations?limit=50"],
  "/sales/leads": ["/api/sales/leads?limit=1000", "/api/employees?lite=1"],
  "/clients": ["/api/clients?page=1&limit=20&search=", "/api/employees?lite=1&limit=200"],
  "/payments": ["/api/payments?page=1&limit=20&search=", "/api/clients?lite=1"],
  "/sales/prizes": ["/api/sales/prizes"],
  "/projects": ["/api/projects?page=1&limit=20&search=", "/api/clients?lite=1"],
  "/staff-allocation": ["/api/staff-allocations?page=1&limit=20&search=", "/api/clients?lite=1", "/api/employees?lite=1"],
  "/milestones": ["/api/milestones?page=1&limit=20&search=", "/api/projects?limit=100"],
  "/tasks": ["/api/tasks?page=1&limit=20&search=", "/api/employees?lite=1&limit=200"],
  "/payment-ledger": ["/api/payment-ledger"],
  "/staff-expenses": ["/api/staff-expenses?page=1&limit=20&search=", "/api/employees?lite=1"],
  "/office-expenses": ["/api/office-expenses?page=1&limit=20&search="],
  "/maintenance": ["/api/maintenance?page=1&limit=20&search=", "/api/clients?lite=1"],
  "/domains": ["/api/domains?page=1&limit=20&search=", "/api/clients?lite=1"],
  "/notifications": ["/api/notifications?page=1&limit=30"],
  "/login-sessions": ["/api/login-sessions?"],
  "/settings": ["/api/settings/company", "/api/settings/departments", "/api/settings/roles"],
  "/offer-letter": ["/api/pdfs"],
  "/experience-letter": ["/api/experience-letters"],
  "/other": ["/api/other-documents"],
};

export function prefetchRouteData(href: string): void {
  if (typeof window === "undefined") return;
  const now = Date.now();
  const last = routePrefetched.get(href) ?? 0;
  if (now - last < PREFETCH_COOLDOWN_MS) return;
  routePrefetched.set(href, now);

  const urls = ROUTE_PREFETCH_APIS[href];
  if (!urls) return;
  for (const url of urls) {
    prefetchJsonCached(url);
  }
}
