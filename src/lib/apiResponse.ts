import { NextResponse } from "next/server";
import { getDatabaseIssue } from "@/lib/mysql";

export function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export function handleApiError(error: unknown) {
  const issue = getDatabaseIssue(error);
  return jsonError(issue.message, issue.status);
}
