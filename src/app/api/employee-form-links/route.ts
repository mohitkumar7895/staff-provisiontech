import { NextResponse } from "next/server";
import connectDB, { getDatabaseIssue, executeSql, generateId } from "@/lib/mysql";
import { getAuthFromCookies } from "@/lib/auth";
import { randomBytes } from "crypto";

export async function POST(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const pool = await connectDB();

    const body = await req.json();
    const { expiresInHours = 24 } = body;

    if (typeof expiresInHours !== "number" || expiresInHours <= 0 || expiresInHours > 720) {
      return NextResponse.json({ error: "Invalid expiry time. Must be between 1 and 720 hours (30 days)." }, { status: 400 });
    }

    // Ensure table exists
    await executeSql(`
      CREATE TABLE IF NOT EXISTS \`employee_form_links\` (
        \`id\` VARCHAR(64) NOT NULL,
        \`token\` VARCHAR(128) NOT NULL,
        \`created_by\` VARCHAR(64) NOT NULL,
        \`created_by_name\` VARCHAR(255) NOT NULL DEFAULT '',
        \`created_by_email\` VARCHAR(191) NOT NULL DEFAULT '',
        \`status\` VARCHAR(50) NOT NULL DEFAULT 'active',
        \`employee_id\` VARCHAR(64) NULL DEFAULT NULL,
        \`used_at\` DATETIME(3) NULL DEFAULT NULL,
        \`expires_at\` DATETIME(3) NULL DEFAULT NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_employee_form_links_token\` (\`token\`),
        KEY \`idx_employee_form_links_status\` (\`status\`),
        KEY \`idx_employee_form_links_created_by\` (\`created_by\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    const token = randomBytes(32).toString("hex");
    const id = generateId();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + expiresInHours);

    console.log("Generating link with token:", token);
    console.log("Auth user:", auth.userId, auth.name, auth.email);

    await executeSql(
      `INSERT INTO \`employee_form_links\` (\`id\`, \`token\`, \`created_by\`, \`created_by_name\`, \`created_by_email\`, \`status\`, \`expires_at\`) VALUES (?, ?, ?, ?, ?, 'active', ?)`,
      [id, token, auth.userId, auth.name, auth.email, expiresAt]
    );

    console.log("Link inserted into database");

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || (req.headers.get("host") ? `https://${req.headers.get("host")}` : "http://localhost:3000");
    const formUrl = `${baseUrl}/employee-form/${token}`;

    console.log("Generated form URL:", formUrl);

    return NextResponse.json({
      id,
      token,
      formUrl,
      expiresAt,
    });
  } catch (error) {
    console.error("Error generating link:", error);
    const issue = getDatabaseIssue(error);
    return NextResponse.json({ error: issue.message }, { status: issue.status });
  }
}

export async function GET(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const pool = await connectDB();

    const url = new URL(req.url || "", "http://localhost");
    const status = url.searchParams.get("status") || "all";

    let query = "SELECT * FROM `employee_form_links` ORDER BY `created_at` DESC";
    const params: any[] = [];

    if (status !== "all") {
      query += " WHERE `status` = ?";
      params.push(status);
    }

    const rows = await pool.query(query, params);

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";

    return NextResponse.json({
      items: (rows as any[]).map((row) => ({
        id: row.id,
        token: row.token,
        formUrl: `${baseUrl}/employee-form/${row.token}`,
        status: row.status,
        createdByName: row.created_by_name,
        createdByEmail: row.created_by_email,
        usedAt: row.used_at,
        expiresAt: row.expires_at,
        createdAt: row.created_at,
      })),
    });
  } catch (error) {
    const issue = getDatabaseIssue(error);
    return NextResponse.json({ error: issue.message }, { status: issue.status });
  }
}
