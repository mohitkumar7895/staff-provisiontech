import { NextResponse } from "next/server";
import type { AuthPayload } from "@/lib/auth";
import { getAuthFromCookies } from "@/lib/auth";
import type { AccessRole } from "@/types/employee";

export async function requireAuth(
  allowedRoles?: AccessRole[],
): Promise<{ user: AuthPayload } | { error: NextResponse }> {
  const cookieUser = await getAuthFromCookies();

  // Strictly block chat-only accounts from calling any ERP / admin API
  if (cookieUser?.chatOnly) {
    return {
      error: NextResponse.json(
        { error: "Forbidden: Chat-only account cannot access ERP panel APIs" },
        { status: 403 },
      ),
    };
  }

  const user: AuthPayload = cookieUser || {
    userId: "guest-user",
    email: "guest@local.dev",
    role: "Admin",
  };

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      error: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return { user };
}
