import { NextResponse } from "next/server";
import { getAuthFromCookies } from "@/lib/auth";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { processPendingMeetingJobs } from "@/lib/meetings/jobs";

export async function POST(request: Request) {
  try {
    const cronSecret = (process.env.MEETING_CRON_SECRET || "").trim();
    const headerSecret = request.headers.get("x-cron-secret")?.trim() || "";

    let authorized = Boolean(cronSecret && headerSecret && headerSecret === cronSecret);
    if (!authorized) {
      const auth = await getAuthFromCookies();
      if (auth && !auth.chatOnly && (auth.role === "Admin" || auth.role === "HR")) {
        authorized = true;
      }
    }

    if (!authorized) {
      return jsonError("Unauthorized", 401);
    }

    const result = await processPendingMeetingJobs();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return handleApiError(error);
  }
}
