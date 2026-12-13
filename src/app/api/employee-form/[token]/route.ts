import { NextResponse } from "next/server";
import connectDB, { getDatabaseIssue, executeSql, queryRows } from "@/lib/mysql";
import { employeePublicFormSchema } from "@/lib/employeeSchema";
import { readEmployeeValuesFromFormData } from "@/lib/employeePayload";
import { saveUploadedFile } from "@/utils/upload";
import { mapEmployee } from "@/lib/employeeMapper";
import Employee from "@/models/Employee";

type EmployeeFormLinkRow = {
  id: string;
  token: string;
  status: string;
  expires_at: string | Date | null;
};

const CREATE_FORM_LINKS_TABLE_SQL = `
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

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    await connectDB();
    await executeSql(CREATE_FORM_LINKS_TABLE_SQL);

    const { token } = await params;
    const rows = await queryRows<EmployeeFormLinkRow>(
      "SELECT * FROM `employee_form_links` WHERE `token` = ? LIMIT 1",
      [token],
    );

    const link = rows[0];
    if (!link) {
      return NextResponse.json({ valid: false, error: "Invalid link" }, { status: 404 });
    }

    if (link.status !== "active") {
      return NextResponse.json({ valid: false, error: "Link already used" }, { status: 400 });
    }

    if (link.expires_at && new Date(link.expires_at) < new Date()) {
      return NextResponse.json({ valid: false, error: "Link expired" }, { status: 400 });
    }

    return NextResponse.json({ valid: true });
  } catch (error) {
    const issue = getDatabaseIssue(error);
    return NextResponse.json({ valid: false, error: issue.message }, { status: issue.status });
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    await connectDB();
    await executeSql(CREATE_FORM_LINKS_TABLE_SQL);

    const { token } = await params;
    const rows = await queryRows<EmployeeFormLinkRow>(
      "SELECT * FROM `employee_form_links` WHERE `token` = ? LIMIT 1",
      [token],
    );

    const link = rows[0];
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
    const parsed = employeePublicFormSchema.safeParse(readEmployeeValuesFromFormData(formData));
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      const firstIssue = parsed.error.issues[0]?.message || "Validation failed";
      return NextResponse.json(
        { error: firstIssue, fields: flat },
        { status: 400 },
      );
    }

    const aadharUploadCheck = formData.get("aadharFile");
    const panUploadCheck = formData.get("panCardFile");
    const academicUploadCheck = formData
      .getAll("academicDocuments")
      .filter((f) => f instanceof File && f.size > 0);
    const photoUploadCheck = formData.get("passportPhoto");

    const hasAadharFile = aadharUploadCheck instanceof File && aadharUploadCheck.size > 0;
    const hasPanFile = panUploadCheck instanceof File && panUploadCheck.size > 0;

    if (parsed.data.aadharNumber && !hasAadharFile) {
      return NextResponse.json({ error: "Please upload Aadhar card for the Aadhar number entered" }, { status: 400 });
    }
    if (parsed.data.panNumber && !hasPanFile) {
      return NextResponse.json({ error: "Please upload PAN card for the PAN number entered" }, { status: 400 });
    }
    if (!((parsed.data.aadharNumber && hasAadharFile) || (parsed.data.panNumber && hasPanFile))) {
      return NextResponse.json(
        { error: "At least one ID (Aadhar number + card OR PAN number + card) is required" },
        { status: 400 },
      );
    }
    if (academicUploadCheck.length === 0) {
      return NextResponse.json({ error: "Academic document upload is required" }, { status: 400 });
    }
    if (!(photoUploadCheck instanceof File) || photoUploadCheck.size <= 0) {
      return NextResponse.json({ error: "Passport size photo upload is required" }, { status: 400 });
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
      offeredSalary: 0, // Default 0, will be set by admin later
      interviewDate: values.interviewDate || "",
      joiningDate: values.joiningDate || "",
      relationType: values.relationType || "Father",
      relativeName: values.relativeName || "",
      address: {
        currentAddress: values.currentAddress || "",
        permanentAddress: values.permanentAddress || "",
      },
      accountDetails: {
        accountHolderName: "",
        accountNumber: "",
        ifscCode: "",
        bankName: "",
        upiId: "",
        upiHolderName: "",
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
