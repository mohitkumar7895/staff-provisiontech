import { NextResponse } from "next/server";
import { getAuthFromCookies } from "@/lib/auth";
import connectDB, { executeSql, generateId, queryRows } from "@/lib/mysql";
import {
  generateInviteToken,
  generateNextChatCode,
  pickAvatarColor,
  toAdminChatProfile,
} from "@/lib/chat";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import type { AccessRole } from "@/types/employee";

export const dynamic = "force-dynamic";

async function syncAllEmployeesToChat(): Promise<number> {
  const employees = await queryRows<Record<string, unknown>>(
    "SELECT id, employee_name, mobile_number, email, designation, access_role FROM employees",
  );
  let createdCount = 0;

  for (const emp of employees) {
    const empId = String(emp.id);
    const email = String(emp.email || "").trim().toLowerCase();
    const exists = await queryRows<{ id: string }>(
      "SELECT id FROM chat_profiles WHERE employee_id = ? OR (email != '' AND LOWER(email) = ?) LIMIT 1",
      [empId, email],
    );
    if (exists.length > 0) continue;

    const role = (emp.access_role as AccessRole) || "Employee";
    const prefix = role === "Admin" ? "ADM" : role === "HR" ? "HR" : role === "TL" ? "TL" : "EMP";
    const chatCode = await generateNextChatCode(prefix);
    const displayName = String(emp.employee_name || "Employee");
    const now = new Date();
    await executeSql(
      `INSERT INTO chat_profiles
        (id, employee_id, chat_code, display_name, department, role, mobile_number, email, invite_token, is_active, avatar_color, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      [
        generateId(),
        empId,
        chatCode,
        displayName,
        String(emp.designation || role),
        role,
        String(emp.mobile_number || ""),
        email,
        generateInviteToken(),
        pickAvatarColor(chatCode + displayName),
        now,
        now,
      ],
    );
    createdCount++;
  }
  return createdCount;
}

export async function GET(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth || (auth.role !== "Admin" && auth.role !== "HR")) {
      return jsonError("Unauthorized", 401);
    }

    await connectDB();
    const url = new URL(req.url);
    if (url.searchParams.get("sync") === "1") {
      await syncAllEmployeesToChat();
    }

    const rows = await queryRows<Record<string, unknown>>(
      "SELECT * FROM chat_profiles ORDER BY created_at DESC",
    );

    return NextResponse.json({
      profiles: rows.map(toAdminChatProfile),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth || (auth.role !== "Admin" && auth.role !== "HR")) {
      return jsonError("Unauthorized", 401);
    }

    await connectDB();
    const body = (await req.json()) as {
      action?: "sync_employees" | "create";
      displayName?: string;
      chatCode?: string;
      department?: string;
      role?: AccessRole;
      mobileNumber?: string;
      email?: string;
      alsoCreateEmployee?: boolean;
      chatOnly?: boolean;
    };

    if (body.action === "sync_employees") {
      const synced = await syncAllEmployeesToChat();
      const rows = await queryRows<Record<string, unknown>>(
        "SELECT * FROM chat_profiles ORDER BY created_at DESC",
      );
      return NextResponse.json({ synced, profiles: rows.map(toAdminChatProfile) });
    }

    const displayName = (body.displayName || "").trim();
    if (!displayName) return jsonError("Employee display name is required", 400);

    const role: AccessRole = body.role && ["Admin", "HR", "TL", "Employee"].includes(body.role)
      ? body.role
      : "Employee";
    const prefix = role === "Admin" ? "ADM" : role === "HR" ? "HR" : role === "TL" ? "TL" : "EMP";
    const chatCode = (body.chatCode || "").trim().toUpperCase() || (await generateNextChatCode(prefix));
    const mobileRaw = (body.mobileNumber || "").trim();
    const digits = mobileRaw.replace(/\D/g, "");
    const mobileNumber = digits.length >= 10 ? digits.slice(-10) : mobileRaw;
    const email = (body.email || "").trim().toLowerCase() || `${chatCode.toLowerCase()}@staffchat.local`;
    const department = (body.department || role).trim();

    let employeeId: string | null = null;

    // Optionally also register in main employees table so Employee/TL login works too
    if (body.alsoCreateEmployee !== false && mobileNumber.length === 10) {
      const existingEmp = await queryRows<{ id: string }>(
        "SELECT id FROM employees WHERE mobile_number = ? OR LOWER(email) = ? LIMIT 1",
        [mobileNumber, email],
      );
      if (existingEmp.length > 0) {
        employeeId = existingEmp[0].id;
      } else {
        employeeId = generateId();
        const now = new Date();
        await executeSql(
          `INSERT INTO employees
            (id, employee_name, mobile_number, alternate_number, email, designation, role, access_role, working_type, working_mode, dob, marital_status, joining_date, relation_type, relative_name, address, account_details, documents, created_at, updated_at)
           VALUES (?, ?, ?, '', ?, ?, ?, ?, 'Full Time', 'Work From Home', '1998-01-01', 'Single', ?, 'Father', 'N/A', ?, ?, ?, ?, ?)`,
          [
            employeeId,
            displayName,
            mobileNumber,
            email,
            department || role,
            role,
            role,
            now.toISOString().slice(0, 10),
            JSON.stringify({ currentAddress: "N/A", permanentAddress: "N/A" }),
            JSON.stringify({
              accountHolderName: displayName,
              accountNumber: "0000000000",
              ifscCode: "SBIN0000001",
              bankName: "N/A",
            }),
            JSON.stringify({ aadharNumber: "000000000000", panNumber: "", academicDocuments: [] }),
            now,
            now,
          ],
        );
      }
    }

    const id = generateId();
    const inviteToken = generateInviteToken();
    const now = new Date();
    const avatarColor = pickAvatarColor(chatCode + displayName);
    const chatOnly = body.chatOnly ? 1 : 0;

    await executeSql(
      `INSERT INTO chat_profiles
        (id, employee_id, chat_code, display_name, department, role, mobile_number, email, invite_token, is_active, chat_only, avatar_color, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      [
        id,
        employeeId,
        chatCode,
        displayName,
        department,
        role,
        mobileNumber,
        email,
        inviteToken,
        chatOnly,
        avatarColor,
        now,
        now,
      ],
    );

    const created = await queryRows<Record<string, unknown>>(
      "SELECT * FROM chat_profiles WHERE id = ? LIMIT 1",
      [id],
    );

    return NextResponse.json(
      { profile: toAdminChatProfile(created[0]) },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth || (auth.role !== "Admin" && auth.role !== "HR")) {
      return jsonError("Unauthorized", 401);
    }

    await connectDB();
    const body = (await req.json()) as {
      id?: string;
      action?: "regenerate_token" | "update";
      displayName?: string;
      chatCode?: string;
      department?: string;
      role?: AccessRole;
      mobileNumber?: string;
      email?: string;
      isActive?: boolean;
      chatOnly?: boolean;
    };

    const id = body.id?.trim();
    if (!id) return jsonError("Profile id required", 400);

    if (body.action === "regenerate_token") {
      const nextToken = generateInviteToken();
      await executeSql(
        "UPDATE chat_profiles SET invite_token = ?, updated_at = ? WHERE id = ?",
        [nextToken, new Date(), id],
      );
      const rows = await queryRows<Record<string, unknown>>(
        "SELECT * FROM chat_profiles WHERE id = ? LIMIT 1",
        [id],
      );
      return NextResponse.json({ profile: rows[0] ? toAdminChatProfile(rows[0]) : null });
    }

    const sets: string[] = [];
    const params: unknown[] = [];

    if (typeof body.displayName === "string" && body.displayName.trim()) {
      sets.push("display_name = ?");
      params.push(body.displayName.trim());
    }
    if (typeof body.chatCode === "string" && body.chatCode.trim()) {
      sets.push("chat_code = ?");
      params.push(body.chatCode.trim().toUpperCase());
    }
    if (typeof body.department === "string") {
      sets.push("department = ?");
      params.push(body.department.trim());
    }
    if (typeof body.role === "string" && ["Admin", "HR", "TL", "Employee"].includes(body.role)) {
      sets.push("role = ?");
      params.push(body.role);
    }
    if (typeof body.mobileNumber === "string") {
      sets.push("mobile_number = ?");
      params.push(body.mobileNumber.trim());
    }
    if (typeof body.email === "string") {
      sets.push("email = ?");
      params.push(body.email.trim().toLowerCase());
    }
    if (typeof body.isActive === "boolean") {
      sets.push("is_active = ?");
      params.push(body.isActive ? 1 : 0);
    }
    if (typeof body.chatOnly === "boolean") {
      sets.push("chat_only = ?");
      params.push(body.chatOnly ? 1 : 0);
    }

    if (sets.length > 0) {
      sets.push("updated_at = ?");
      params.push(new Date(), id);
      await executeSql(`UPDATE chat_profiles SET ${sets.join(", ")} WHERE id = ?`, params);
    }

    const rows = await queryRows<Record<string, unknown>>(
      "SELECT * FROM chat_profiles WHERE id = ? LIMIT 1",
      [id],
    );
    if (!rows.length) return jsonError("Profile not found", 404);
    return NextResponse.json({ profile: toAdminChatProfile(rows[0]) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth || (auth.role !== "Admin" && auth.role !== "HR")) {
      return jsonError("Unauthorized", 401);
    }

    const url = new URL(req.url);
    const id = url.searchParams.get("id")?.trim();
    if (!id) return jsonError("Profile id required", 400);

    await connectDB();
    await executeSql("DELETE FROM chat_participants WHERE profile_id = ?", [id]);
    await executeSql("DELETE FROM chat_profiles WHERE id = ?", [id]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
