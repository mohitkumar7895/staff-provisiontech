import { NextResponse } from "next/server";
import connectDB from "@/lib/mysql";
import { getAuthCookieName, signAuthToken } from "@/lib/auth";
import { handleApiError } from "@/lib/apiResponse";
import Employee from "@/models/Employee";
import LoginSession from "@/models/LoginSession";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { name?: string; mobileNumber?: string };
    const name = body.name?.trim().replace(/\s+/g, " ");
    const rawMobile = body.mobileNumber?.trim() || "";
    const digitsOnly = rawMobile.replace(/\D/g, "");
    const normalizedMobile = digitsOnly.length >= 10 ? digitsOnly.slice(-10) : rawMobile;

    if (!name || !rawMobile) {
      return NextResponse.json(
        { error: "Name and mobile number are required" },
        { status: 400 },
      );
    }

    await connectDB();
    const mobileCandidates = Array.from(new Set([rawMobile, normalizedMobile].filter(Boolean)));
    const employee = await Employee.findOne({
      employeeName: { $regex: `^${escapeRegExp(name)}$`, $options: "i" },
      mobileNumber: mobileCandidates.length > 1 ? { $in: mobileCandidates } : rawMobile,
      accessRole: { $in: ["Employee", "TL", "HR", "Admin"] },
    })
      .select("_id employeeName email mobileNumber accessRole designation")
      .lean();

    if (!employee) {
      return NextResponse.json(
        { error: "Account not found. Check name and mobile number, or use Email Login (/login) for Admin." },
        { status: 401 },
      );
    }

    const role =
      employee.accessRole === "Admin"
        ? "Admin"
        : employee.accessRole === "HR"
          ? "HR"
          : employee.accessRole === "TL"
            ? "TL"
            : "Employee";
    const session = await LoginSession.create({
      userId: String(employee._id),
      name: employee.employeeName,
      email: employee.email,
      mobileNumber: employee.mobileNumber,
      role,
      ipAddress: req.headers.get("x-forwarded-for") || "",
      userAgent: req.headers.get("user-agent") || "",
    });

    const token = signAuthToken({
      userId: String(employee._id),
      email: employee.email,
      role,
      name: employee.employeeName,
      sessionId: String(session._id),
    });

    const redirectTo =
      role === "Admin" || role === "HR"
        ? "/dashboard"
        : role === "TL"
          ? "/tl-dashboard"
          : "/sales/dashboard";
    const res = NextResponse.json({
      ok: true,
      redirectTo,
      user: {
        id: String(employee._id),
        email: employee.email,
        role,
        name: employee.employeeName,
      },
    });

    res.cookies.set({
      name: getAuthCookieName(),
      value: token,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 12,
    });

    return res;
  } catch (error) {
    return handleApiError(error);
  }
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
