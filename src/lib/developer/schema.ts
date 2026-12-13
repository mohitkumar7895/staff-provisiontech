import connectDB, { executeSql } from "@/lib/mysql";
import { DEVELOPER_TABLE_DDLS } from "./ddl";

let devSchemaReady = false;
let devSchemaPromise: Promise<void> | null = null;

/**
 * Idempotently ensures the developer_work_logs table exists in existing MySQL databases.
 */
export async function ensureDeveloperSchema(): Promise<void> {
  await connectDB();
  if (devSchemaReady) return;
  if (!devSchemaPromise) {
    devSchemaPromise = (async () => {
      for (const ddl of DEVELOPER_TABLE_DDLS) {
        await executeSql(ddl);
      }
      devSchemaReady = true;
    })().catch((err) => {
      devSchemaPromise = null;
      throw err;
    });
  }
  await devSchemaPromise;
}
