import connectDB, { executeSql, queryRows } from "@/lib/mysql";

let domainSchemaUpgraded = false;
let domainSchemaPromise: Promise<void> | null = null;

/**
 * Idempotently adds sales domain/hosting/credential/expense columns to existing `domains` tables.
 */
export async function ensureDomainSchema(): Promise<void> {
  await connectDB();
  if (domainSchemaUpgraded) return;
  if (!domainSchemaPromise) {
    domainSchemaPromise = (async () => {
      const cols = await queryRows<{ COLUMN_NAME: string }>(
        `SELECT COLUMN_NAME FROM information_schema.columns
         WHERE table_schema = DATABASE() AND table_name = 'domains'`,
      );
      const colSet = new Set(cols.map((c) => String(c.COLUMN_NAME).toLowerCase()));
      const additions: Array<[string, string]> = [
        ["employee_id", "ALTER TABLE `domains` ADD COLUMN `employee_id` VARCHAR(64) NULL DEFAULT NULL AFTER `project_id`"],
        ["employee_name", "ALTER TABLE `domains` ADD COLUMN `employee_name` VARCHAR(255) NOT NULL DEFAULT '' AFTER `employee_id`"],
        ["account_email", "ALTER TABLE `domains` ADD COLUMN `account_email` VARCHAR(255) NOT NULL DEFAULT '' AFTER `registrar`"],
        ["account_password", "ALTER TABLE `domains` ADD COLUMN `account_password` VARCHAR(255) NOT NULL DEFAULT '' AFTER `account_email`"],
        ["cost", "ALTER TABLE `domains` ADD COLUMN `cost` DOUBLE NOT NULL DEFAULT 0 AFTER `account_password`"],
        ["purchased_by", "ALTER TABLE `domains` ADD COLUMN `purchased_by` VARCHAR(50) NOT NULL DEFAULT 'Company' AFTER `cost`"],
        ["hosting_expiry_date", "ALTER TABLE `domains` ADD COLUMN `hosting_expiry_date` DATETIME(3) NULL DEFAULT NULL AFTER `expiry_date`"],
      ];
      for (const [col, sql] of additions) {
        if (!colSet.has(col)) {
          try {
            await executeSql(sql);
          } catch {
            // Ignore duplicate column race across concurrent workers
          }
        }
      }
      domainSchemaUpgraded = true;
    })().catch((err) => {
      domainSchemaPromise = null;
      throw err;
    });
  }
  await domainSchemaPromise;
}
