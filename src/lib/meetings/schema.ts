import connectDB, { executeSql } from "@/lib/mysql";
import { MEETING_TABLE_DDLS } from "./ddl";

let meetingSchemaReady = false;
let meetingSchemaPromise: Promise<void> | null = null;

/**
 * Idempotently ensures Meeting Management tables and indexes exist in existing MySQL databases.
 */
export async function ensureMeetingSchema(): Promise<void> {
  await connectDB();
  if (meetingSchemaReady) return;
  if (!meetingSchemaPromise) {
    meetingSchemaPromise = (async () => {
      for (const ddl of MEETING_TABLE_DDLS) {
        await executeSql(ddl);
      }
      meetingSchemaReady = true;
    })().catch((err) => {
      meetingSchemaPromise = null;
      throw err;
    });
  }
  await meetingSchemaPromise;
}
