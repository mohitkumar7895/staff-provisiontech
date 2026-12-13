"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  employeePublicFormSchema,
  type EmployeePublicFormValues,
} from "@/lib/employeeSchema";
import {
  WORKING_MODES,
  WORKING_TYPES,
  MARITAL_STATUSES,
  RELATION_TYPES,
} from "@/types/employee";
import toast from "react-hot-toast";

interface Department {
  _id: string;
  name: string;
  roles: string[];
  workingLocations: string[];
}

function RequiredStar() {
  return <span className="ml-0.5 font-bold text-rose-600 dark:text-rose-400">*</span>;
}

export default function PublicEmployeeFormPage() {
  const params = useParams();
  const router = useRouter();
  const token = params.token as string;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [globalRoles, setGlobalRoles] = useState<{ _id: string; name: string }[]>([]);
  const [deptCategory, setDeptCategory] = useState<string>("");
  const [deptRole, setDeptRole] = useState<string>("");
  const [sameAsCurrent, setSameAsCurrent] = useState(false);
  const [fileErrors, setFileErrors] = useState<Record<string, string>>({});

  const formInput =
    "w-full rounded-xl border border-slate-300/80 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500 focus:ring-4 focus:ring-cyan-100 dark:border-slate-600 dark:bg-slate-800";
  const formInputErr =
    "w-full rounded-xl border border-rose-500 bg-rose-50/40 px-3 py-2 text-sm outline-none focus:border-rose-500 focus:ring-4 focus:ring-rose-100 dark:border-rose-500 dark:bg-rose-950/20";
  const formSelect =
    "w-full rounded-xl border border-slate-300/80 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500 focus:ring-4 focus:ring-cyan-100 dark:border-slate-600 dark:bg-slate-800";
  const formSelectErr =
    "w-full rounded-xl border border-rose-500 bg-rose-50/40 px-3 py-2 text-sm outline-none focus:border-rose-500 focus:ring-4 focus:ring-rose-100 dark:border-rose-500 dark:bg-rose-950/20";
  const formLabel = "block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1";
  const formSection =
    "rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900/80";
  const formSectionTitle = "text-sm font-bold text-slate-900 dark:text-slate-100 mb-3";
  const btnPrimary =
    "rounded-xl bg-cyan-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-cyan-700/20 hover:bg-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed";

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<EmployeePublicFormValues>({
    resolver: zodResolver(employeePublicFormSchema) as any,
    defaultValues: {
      employeeName: "",
      mobileNumber: "",
      alternateNumber: "",
      email: "",
      dob: "",
      maritalStatus: "Single",
      bloodGroup: "",
      offeredSalary: 0,
      interviewDate: "",
      joiningDate: "",
      relationType: "Father",
      relativeName: "",
      designation: "",
      role: "Employee",
      accessRole: "Employee",
      workingType: "Full Time",
      workingMode: "Work From Home",
      officeLocation: "",
      currentAddress: "",
      permanentAddress: "",
      accountHolderName: "",
      accountNumber: "",
      ifscCode: "",
      bankName: "",
      upiId: "",
      upiHolderName: "",
      aadharNumber: "",
      panNumber: "",
      reportingTLId: "",
      reportingTLName: "",
      reportingTLEmail: "",
    } as any,
  });

  const workingMode = watch("workingMode");
  const currentAddress = watch("currentAddress");

  useEffect(() => {
    fetchDepartments();
    setLoading(false);
  }, [token]);

  useEffect(() => {
    if (sameAsCurrent) {
      setValue("permanentAddress", currentAddress || "", { shouldValidate: true });
    }
  }, [sameAsCurrent, currentAddress, setValue]);

  async function fetchDepartments() {
    try {
      const [deptRes, roleRes] = await Promise.all([
        fetch("/api/settings/departments"),
        fetch("/api/settings/roles"),
      ]);
      const deptData = await deptRes.json();
      const roleData = await roleRes.json();
      setDepartments(Array.isArray(deptData) ? deptData : []);
      setGlobalRoles(Array.isArray(roleData) ? roleData : []);
    } catch (error) {
      console.error("Failed to fetch departments:", error);
    }
  }

  function handleCategoryChange(cat: string) {
    setDeptCategory(cat);
    setDeptRole("");
    if (cat === "Sales") {
      setValue("designation", "Sales", { shouldValidate: true });
    } else {
      setValue("designation", "", { shouldValidate: false });
    }
  }

  function handleRoleChange(role: string) {
    setDeptRole(role);
    setValue("designation", role, { shouldValidate: true });
  }

  const selectedDept = departments.find((d) => d.name === deptCategory);
  const roleOptions = selectedDept ? selectedDept.roles : globalRoles.map((r) => r.name);

  function validateRequiredFiles(): boolean {
    const nextFileErrors: Record<string, string> = {};
    const aadharInput = document.querySelector(
      `input[name="aadharFile"]`,
    ) as HTMLInputElement | null;
    const panInput = document.querySelector(
      `input[name="panCardFile"]`,
    ) as HTMLInputElement | null;
    const academicInput = document.querySelector(
      `input[name="academicDocuments"]`,
    ) as HTMLInputElement | null;
    const photoInput = document.querySelector(
      `input[name="passportPhoto"]`,
    ) as HTMLInputElement | null;

    const aadharNum = String(watch("aadharNumber") || "").trim();
    const panNum = String(watch("panNumber") || "").trim();
    const hasAadharFile = Boolean(aadharInput?.files?.[0]);
    const hasPanFile = Boolean(panInput?.files?.[0]);

    if (aadharNum && !hasAadharFile) {
      nextFileErrors.aadharFile = "Please upload Aadhar card for the entered Aadhar number";
    }
    if (panNum && !hasPanFile) {
      nextFileErrors.panCardFile = "Please upload PAN card for the entered PAN number";
    }
    if (!hasAadharFile && !hasPanFile) {
      nextFileErrors.aadharFile = "Upload at least Aadhar Card or PAN Card";
      nextFileErrors.panCardFile = "Upload at least Aadhar Card or PAN Card";
    }

    if (!academicInput?.files || academicInput.files.length === 0) {
      nextFileErrors.academicDocuments = "Academic document upload is required";
    }
    if (!photoInput?.files?.[0]) {
      nextFileErrors.passportPhoto = "Passport size photo upload is required";
    }

    setFileErrors(nextFileErrors);
    return Object.keys(nextFileErrors).length === 0;
  }

  function onInvalidForm() {
    validateRequiredFiles();
    toast.error("Please fill all required fields marked with *");
  }

  async function onSubmit(values: EmployeePublicFormValues) {
    if (!validateRequiredFiles()) {
      toast.error("Please upload all required documents marked with *");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      for (const [key, value] of Object.entries(values)) {
        fd.append(key, value !== undefined && value !== null ? String(value) : "");
      }

      const fileFields = [
        { name: "aadharFile" },
        { name: "panCardFile" },
        { name: "experienceLetter" },
        { name: "passportPhoto" },
      ];

      for (const field of fileFields) {
        const input = document.querySelector(
          `input[name="${field.name}"]`,
        ) as HTMLInputElement | null;
        const file = input?.files?.[0];
        if (file) {
          fd.append(field.name, file);
        }
      }

      const academicInput = document.querySelector(
        'input[name="academicDocuments"]',
      ) as HTMLInputElement | null;
      if (academicInput?.files) {
        for (const file of Array.from(academicInput.files)) {
          fd.append("academicDocuments", file);
        }
      }

      const res = await fetch(`/api/employee-form/${token}`, {
        method: "POST",
        body: fd,
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Submission failed");
        return;
      }

      toast.success("Employee details submitted successfully!");
      router.push("/employee-form/success");
    } catch {
      toast.error("An error occurred. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="text-center">
          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-b-2 border-cyan-600" />
          <p className="mt-4 text-slate-600 dark:text-slate-400">Loading form...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-cyan-50 px-4 py-8 dark:from-slate-900 dark:to-slate-800">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 text-center">
          <h1 className="mb-2 text-3xl font-bold text-slate-900 dark:text-white">
            Employee Registration Form
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Please fill in all your details accurately below
          </p>
          <p className="mt-2 inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1 text-xs font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
            <span>All fields marked with</span>
            <span className="font-extrabold text-rose-600">*</span>
            <span>are required</span>
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit as any, onInvalidForm)} className="space-y-6">
          {/* Employee Info */}
          <section className={formSection}>
            <h2 className={formSectionTitle}>Employee Information</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className={formLabel}>
                  Employee Name
                  <RequiredStar />
                </label>
                <input
                  className={errors.employeeName ? formInputErr : formInput}
                  placeholder="Enter full name"
                  {...register("employeeName")}
                />
                {errors.employeeName && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.employeeName.message}
                  </p>
                )}
              </div>

              <div>
                <label className={formLabel}>
                  Mobile Number
                  <RequiredStar />
                </label>
                <input
                  className={errors.mobileNumber ? formInputErr : formInput}
                  placeholder="10-digit mobile number"
                  {...register("mobileNumber")}
                  maxLength={10}
                  onInput={(e) => {
                    const target = e.target as HTMLInputElement;
                    target.value = target.value.replace(/[^0-9]/g, "");
                  }}
                />
                {errors.mobileNumber && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.mobileNumber.message}
                  </p>
                )}
              </div>

              <div>
                <label className={formLabel}>
                  Alternate Number <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  className={errors.alternateNumber ? formInputErr : formInput}
                  placeholder="10-digit alternate number"
                  {...register("alternateNumber")}
                  maxLength={10}
                  onInput={(e) => {
                    const target = e.target as HTMLInputElement;
                    target.value = target.value.replace(/[^0-9]/g, "");
                  }}
                />
                {errors.alternateNumber && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.alternateNumber.message}
                  </p>
                )}
              </div>

              <div>
                <label className={formLabel}>
                  Email ID
                  <RequiredStar />
                </label>
                <input
                  className={errors.email ? formInputErr : formInput}
                  type="email"
                  placeholder="name@example.com"
                  {...register("email")}
                />
                {errors.email && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{errors.email.message}</p>
                )}
              </div>

              <div>
                <label className={formLabel}>
                  Date of Birth
                  <RequiredStar />
                </label>
                <input
                  className={errors.dob ? formInputErr : formInput}
                  type="date"
                  {...register("dob")}
                />
                {errors.dob && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{errors.dob.message}</p>
                )}
              </div>

              <div>
                <label className={formLabel}>
                  Marital Status
                  <RequiredStar />
                </label>
                <select
                  className={errors.maritalStatus ? formSelectErr : formSelect}
                  {...register("maritalStatus")}
                >
                  {MARITAL_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                {errors.maritalStatus && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.maritalStatus.message}
                  </p>
                )}
              </div>

              <div>
                <label className={formLabel}>
                  Blood Group
                  <RequiredStar />
                </label>
                <input
                  className={errors.bloodGroup ? formInputErr : formInput}
                  placeholder="e.g. A+, O+, B+"
                  {...register("bloodGroup")}
                />
                {errors.bloodGroup && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.bloodGroup.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:col-span-2">
                <div>
                  <label className={formLabel}>
                    Relation Type
                    <RequiredStar />
                  </label>
                  <select
                    className={errors.relationType ? formSelectErr : formSelect}
                    {...register("relationType")}
                  >
                    {RELATION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={formLabel}>
                    Relative Name
                    <RequiredStar />
                  </label>
                  <input
                    className={errors.relativeName ? formInputErr : formInput}
                    placeholder="Enter father / guardian name"
                    {...register("relativeName")}
                  />
                  {errors.relativeName && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {errors.relativeName.message}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className={formLabel}>
                  Interview Date
                  <RequiredStar />
                </label>
                <input
                  className={errors.interviewDate ? formInputErr : formInput}
                  type="date"
                  {...register("interviewDate")}
                />
                {errors.interviewDate && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.interviewDate.message}
                  </p>
                )}
              </div>

              <div>
                <label className={formLabel}>
                  Joining Date
                  <RequiredStar />
                </label>
                <input
                  className={errors.joiningDate ? formInputErr : formInput}
                  type="date"
                  {...register("joiningDate")}
                />
                {errors.joiningDate && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.joiningDate.message}
                  </p>
                )}
              </div>

              {/* Designation */}
              <div className="md:col-span-2">
                <label className={formLabel}>
                  Designation
                  <RequiredStar />
                </label>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                      Department
                    </label>
                    <select
                      className={errors.designation ? formSelectErr : formSelect}
                      value={deptCategory}
                      onChange={(e) => handleCategoryChange(e.target.value)}
                    >
                      <option value="">— Select Department —</option>
                      {departments.map((dept) => (
                        <option key={dept._id} value={dept.name}>
                          {dept.name}
                        </option>
                      ))}
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  {deptCategory && deptCategory !== "Sales" && deptCategory !== "Other" && (
                    <div>
                      <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                        {deptCategory} Role
                      </label>
                      <select
                        className={errors.designation ? formSelectErr : formSelect}
                        value={deptRole}
                        onChange={(e) => handleRoleChange(e.target.value)}
                      >
                        <option value="">— Select Role —</option>
                        {roleOptions.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {(!deptCategory || deptCategory === "Other") && (
                    <div>
                      <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                        Designation Title
                      </label>
                      <input
                        className={errors.designation ? formInputErr : formInput}
                        placeholder="e.g. Developer, Sales, Accountant..."
                        {...register("designation")}
                      />
                    </div>
                  )}
                </div>
                {errors.designation && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.designation.message}
                  </p>
                )}
              </div>

              <div>
                <label className={formLabel}>
                  Access Role
                  <RequiredStar />
                </label>
                <select
                  className={errors.accessRole ? formSelectErr : formSelect}
                  {...register("accessRole")}
                >
                  <option value="">— Select Access Role —</option>
                  {["Admin", "HR", "TL", "Employee"].map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                  {globalRoles.map((role) => {
                    if (["Admin", "HR", "TL", "Employee"].includes(role.name)) return null;
                    return (
                      <option key={role._id} value={role.name}>
                        {role.name}
                      </option>
                    );
                  })}
                </select>
                {errors.accessRole && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.accessRole.message}
                  </p>
                )}
              </div>

              <div>
                <label className={formLabel}>
                  Working Type
                  <RequiredStar />
                </label>
                <select
                  className={errors.workingType ? formSelectErr : formSelect}
                  {...register("workingType")}
                >
                  {WORKING_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={formLabel}>
                  Working Mode
                  <RequiredStar />
                </label>
                <select
                  className={errors.workingMode ? formSelectErr : formSelect}
                  {...register("workingMode")}
                >
                  {WORKING_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {mode}
                    </option>
                  ))}
                </select>
              </div>

              {workingMode === "Office" && (
                <div>
                  <label className={formLabel}>
                    Office Name / Location
                    <RequiredStar />
                  </label>
                  <input
                    className={errors.officeLocation ? formInputErr : formInput}
                    placeholder="e.g. Noida Sector 62, Delhi HQ"
                    {...register("officeLocation")}
                  />
                  {errors.officeLocation && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {errors.officeLocation.message}
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Address */}
          <section className={formSection}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Address</h2>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={sameAsCurrent}
                  onChange={(e) => setSameAsCurrent(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-cyan-600"
                />
                Permanent address same as current address
              </label>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className={formLabel}>
                  Current Address
                  <RequiredStar />
                </label>
                <textarea
                  className={errors.currentAddress ? formInputErr : formInput}
                  rows={3}
                  placeholder="House/Flat No, Street, City, State, PIN"
                  {...register("currentAddress")}
                />
                {errors.currentAddress && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.currentAddress.message}
                  </p>
                )}
              </div>
              <div>
                <label className={formLabel}>
                  Permanent Address
                  <RequiredStar />
                </label>
                <textarea
                  className={errors.permanentAddress ? formInputErr : formInput}
                  rows={3}
                  readOnly={sameAsCurrent}
                  placeholder="House/Flat No, Street, City, State, PIN"
                  {...register("permanentAddress")}
                />
                {errors.permanentAddress && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.permanentAddress.message}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Documents */}
          <section className={formSection}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Documents</h2>
              <span className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                * ID Proof: Provide at least ONE (Aadhar OR PAN)
              </span>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className={formLabel}>
                  Aadhar Number{" "}
                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                    *(or PAN)
                  </span>
                </label>
                <input
                  className={errors.aadharNumber ? formInputErr : formInput}
                  placeholder="12-digit Aadhar number"
                  {...register("aadharNumber")}
                  maxLength={12}
                  onInput={(e) => {
                    const target = e.target as HTMLInputElement;
                    target.value = target.value.replace(/[^0-9]/g, "");
                  }}
                />
                {errors.aadharNumber && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.aadharNumber.message}
                  </p>
                )}
              </div>

              <div>
                <label className={formLabel}>
                  Aadhar Card Upload{" "}
                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                    *(or PAN Card)
                  </span>
                </label>
                <input
                  className={fileErrors.aadharFile ? formInputErr : formInput}
                  type="file"
                  name="aadharFile"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={() =>
                    setFileErrors((prev) => ({
                      ...prev,
                      aadharFile: "",
                      panCardFile: "",
                    }))
                  }
                />
                {fileErrors.aadharFile && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {fileErrors.aadharFile}
                  </p>
                )}
              </div>

              <div>
                <label className={formLabel}>
                  PAN Card Number{" "}
                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                    *(or Aadhar)
                  </span>
                </label>
                <input
                  className={errors.panNumber ? formInputErr : formInput}
                  placeholder="e.g. ABCDE1234F"
                  {...register("panNumber")}
                  maxLength={10}
                  onInput={(e) => {
                    const target = e.target as HTMLInputElement;
                    target.value = target.value.toUpperCase();
                  }}
                />
                {errors.panNumber && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.panNumber.message}
                  </p>
                )}
              </div>

              <div>
                <label className={formLabel}>
                  PAN Card Upload{" "}
                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                    *(or Aadhar Card)
                  </span>
                </label>
                <input
                  className={fileErrors.panCardFile ? formInputErr : formInput}
                  type="file"
                  name="panCardFile"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={() =>
                    setFileErrors((prev) => ({
                      ...prev,
                      aadharFile: "",
                      panCardFile: "",
                    }))
                  }
                />
                {fileErrors.panCardFile && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {fileErrors.panCardFile}
                  </p>
                )}
              </div>

              <div>
                <label className={formLabel}>
                  Academic Documents
                  <RequiredStar />
                </label>
                <input
                  className={fileErrors.academicDocuments ? formInputErr : formInput}
                  type="file"
                  name="academicDocuments"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={() =>
                    setFileErrors((prev) => ({ ...prev, academicDocuments: "" }))
                  }
                />
                {fileErrors.academicDocuments && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {fileErrors.academicDocuments}
                  </p>
                )}
              </div>

              <div>
                <label className={formLabel}>
                  Experience Letter{" "}
                  <span className="font-normal text-slate-400">(Optional for freshers)</span>
                </label>
                <input
                  className={formInput}
                  type="file"
                  name="experienceLetter"
                  accept=".pdf,.jpg,.jpeg,.png"
                />
              </div>

              <div>
                <label className={formLabel}>
                  Passport Size Photo
                  <RequiredStar />
                </label>
                <input
                  className={fileErrors.passportPhoto ? formInputErr : formInput}
                  type="file"
                  name="passportPhoto"
                  accept=".jpg,.jpeg,.png"
                  onChange={() =>
                    setFileErrors((prev) => ({ ...prev, passportPhoto: "" }))
                  }
                />
                {fileErrors.passportPhoto && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {fileErrors.passportPhoto}
                  </p>
                )}
              </div>
            </div>
          </section>

          <button
            type="submit"
            disabled={submitting}
            className={`${btnPrimary} w-full py-3 text-base`}
          >
            {submitting ? "Submitting..." : "Submit Employee Details"}
          </button>
        </form>
      </div>
    </div>
  );
}
