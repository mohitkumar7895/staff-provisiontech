import { NextResponse } from "next/server";
import { getAuthFromCookies } from "@/lib/auth";
import connectDB, { executeSql } from "@/lib/mysql";
import { ensureChatProfileForUser } from "@/lib/chat";
import { handleApiError, jsonError } from "@/lib/apiResponse";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth) return jsonError("Unauthorized", 401);

    await connectDB();
    const me = await ensureChatProfileForUser(auth);
    if (!me) return jsonError("Chat disabled or session revoked", 401);

    const body = (await req.json().catch(() => ({}))) as { pwaInstalled?: boolean };
    const now = new Date();

    await executeSql(
      `UPDATE chat_profiles
       SET last_seen_at = ?,
           has_joined = 1,
           joined_at = COALESCE(joined_at, ?),
           pwa_installed = CASE WHEN ? = 1 THEN 1 ELSE pwa_installed END
       WHERE id = ?`,
      [now, now, body.pwaInstalled ? 1 : 0, me.id],
    );

    return NextResponse.json({ ok: true, id: me.id, pwaInstalled: Boolean(body.pwaInstalled || me.pwaInstalled) });
  } catch (error) {
    return handleApiError(error);
  }
}
