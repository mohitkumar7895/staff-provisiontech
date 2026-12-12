import { NextResponse } from "next/server";
import { getDatabaseIssue } from "@/lib/mysql";
import { getAuthFromCookies } from "@/lib/auth";
import connectDB from "@/lib/mysql";

export async function POST(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const pool = await connectDB();

    const createTableSQL = `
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
    `;

    await pool.query(createTableSQL);

    return NextResponse.json({ success: true, message: "Table created successfully" });
  } catch (error) {
    const issue = getDatabaseIssue(error);
    return NextResponse.json({ error: issue.message }, { status: issue.status });
  }
}
