import { NextResponse } from "next/server";
import connectDB, { getDatabaseIssue, executeSql } from "@/lib/mysql";
import { employeeSchema } from "@/lib/employeeSchema";
import { readEmployeeValuesFromFormData } from "@/lib/employeePayload";
import { saveUploadedFile } from "@/utils/upload";
import { mapEmployee } from "@/lib/employeeMapper";
import Employee from "@/models/Employee";

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const pool = await connectDB();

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

    const { token } = await params;

    console.log("Validating token:", token);

    const rows = await pool.query(
      "SELECT * FROM `employee_form_links` WHERE `token` = ?",
      [token]
    );

    console.log("Query result:", rows);

    const link = (rows as any[])[0];
    if (!link) {
      console.log("Link not found in database");
      return NextResponse.json({ valid: false, error: "Invalid link" }, { status: 404 });
    }

    if (link.status !== "active") {
      console.log("Link status not active:", link.status);
      return NextResponse.json({ valid: false, error: "Link already used" }, { status: 400 });
    }

    if (link.expires_at && new Date(link.expires_at) < new Date()) {
      console.log("Link expired:", link.expires_at);
      return NextResponse.json({ valid: false, error: "Link expired" }, { status: 400 });
    }

    console.log("Token is valid");
    return NextResponse.json({ valid: true });
  } catch (error) {
    console.error("Token validation error:", error);
    const issue = getDatabaseIssue(error);
    return NextResponse.json({ valid: false, error: issue.message }, { status: issue.status });
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const pool = await connectDB();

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

    const { token } = await params;

    const rows = await pool.query(
      "SELECT * FROM `employee_form_links` WHERE `token` = ?",
      [token]
    );

    const link = (rows as any[])[0];
    if (!link) {
      return NextResponse.json({ error: "Invalid link" }, { status: 404 });
    }

    if (link.status !== "active") {
      return NextResponse.json({ error: "Link already used" }, { status: 400 });
    }

    if (link.expires_at && new Date(link.expires_at) < new Date()) {
      return NextResponse.json({ error: "Link expired" }, { status: 400 });
    }

    const formData = await req.formData();
    const parsed = employeeSchema.safeParse(readEmployeeValuesFromFormData(formData));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", fields: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const values = parsed.data;
    const safeEmail =
      values.email?.trim().toLowerCase() ||
      `emp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@staff.local`;
    const safeDesignation = values.designation?.trim() || values.accessRole || "Employee";
    const safeAccessRole = values.accessRole?.trim() || "Employee";

    const created = await Employee.create({
      employeeName: values.employeeName,
      mobileNumber: values.mobileNumber,
      alternateNumber: values.alternateNumber || "",
      email: safeEmail,
      designation: safeDesignation,
      role: values.role || safeAccessRole,
      accessRole: safeAccessRole,
      workingType: values.workingType || "Full Time",
      workingMode: values.workingMode || "Work From Home",
      officeLocation: values.officeLocation || "",
      dob: values.dob || "",
      maritalStatus: values.maritalStatus || "Single",
      bloodGroup: values.bloodGroup || "",
      offeredSalary: values.offeredSalary || 0,
      interviewDate: values.interviewDate || "",
      joiningDate: values.joiningDate || "",
      relationType: values.relationType || "Father",
      relativeName: values.relativeName || "",
      address: {
        currentAddress: values.currentAddress || "",
        permanentAddress: values.permanentAddress || "",
      },
      accountDetails: {
        accountHolderName: values.accountHolderName || "",
        accountNumber: values.accountNumber || "",
        ifscCode: values.ifscCode || "",
        bankName: values.bankName || "",
        upiId: values.upiId || "",
        upiHolderName: values.upiHolderName || "",
      },
      documents: {
        aadharNumber: values.aadharNumber || "",
        panNumber: values.panNumber || "",
        academicDocuments: [],
      },
      reportingTL: values.reportingTLId ? {
        id: values.reportingTLId,
        employeeName: values.reportingTLName || "",
        email: values.reportingTLEmail || "",
      } : undefined,
    });

    const employeeId = String(created._id);

    const aadharFile = formData.get("aadharFile");
    if (aadharFile instanceof File && aadharFile.size > 0) {
      created.documents.aadharFile = await saveUploadedFile(
        aadharFile,
        employeeId,
        "aadhar",
      );
    }

    const panCardFile = formData.get("panCardFile");
    if (panCardFile instanceof File && panCardFile.size > 0) {
      created.documents.panCardFile = await saveUploadedFile(
        panCardFile,
        employeeId,
        "pan",
      );
    }

    const academicDocuments = formData.getAll("academicDocuments");
    const uploadedAcademics = [];
    for (const item of academicDocuments) {
      if (item instanceof File && item.size > 0) {
        uploadedAcademics.push(
          await saveUploadedFile(item, employeeId, "academic"),
        );
      }
    }
    created.documents.academicDocuments = uploadedAcademics;

    const experienceLetter = formData.get("experienceLetter");
    if (experienceLetter instanceof File && experienceLetter.size > 0) {
      created.documents.experienceLetter = await saveUploadedFile(
        experienceLetter,
        employeeId,
        "experience",
      );
    }

    const passportPhoto = formData.get("passportPhoto");
    if (passportPhoto instanceof File && passportPhoto.size > 0) {
      created.documents.passportPhoto = await saveUploadedFile(
        passportPhoto,
        employeeId,
        "photo",
      );
    }

    const passbookFile = formData.get("passbookFile");
    if (passbookFile instanceof File && passbookFile.size > 0) {
      created.documents.passbookFile = await saveUploadedFile(
        passbookFile,
        employeeId,
        "passbook",
      );
    }

    await created.save();

    // Update link status
    await executeSql(
      "UPDATE `employee_form_links` SET `status` = 'used', `employee_id` = ?, `used_at` = NOW() WHERE `token` = ?",
      [employeeId, token]
    );

    const fresh = await Employee.findById(employeeId).lean();

    return NextResponse.json(
      { item: fresh ? mapEmployee(fresh) : null },
      { status: 201 },
    );
  } catch (error) {
    const issue = getDatabaseIssue(error);
    return NextResponse.json({ error: issue.message }, { status: issue.status });
  }
}
