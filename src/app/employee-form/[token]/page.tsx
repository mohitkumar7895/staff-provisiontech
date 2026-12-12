"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { employeeSchema, type EmployeeFormValues } from "@/lib/employeeSchema";
import { ACCESS_ROLES, WORKING_MODES, WORKING_TYPES, MARITAL_STATUSES, RELATION_TYPES } from "@/types/employee";
import toast from "react-hot-toast";

const MANAGEMENT_ROLES = [
  "TL",
  "HR",
  "Manager",
  "Assistant Manager",
  "Project Manager",
  "Sales Manager",
  "Operations Manager",
];

const DEVELOPER_ROLES = [
  "MERN Stack Developer",
  "Android Developer",
  "PHP Developer",
  "React Developer",
  "Node.js Developer",
  "Flutter Developer",
  "Full Stack Developer",
  "Frontend Developer",
  "Backend Developer",
  "DevOps Engineer",
  "UI/UX Designer",
];

const IT_ROLES = [
  "IT Support Specialist",
  "System Administrator",
  "Network Engineer",
  "IT Manager",
  "Helpdesk Executive",
  "Database Administrator",
];

interface Department {
  _id: string;
  name: string;
  roles: string[];
  workingLocations: string[];
}

export default function PublicEmployeeFormPage() {
  const params = useParams();
  const router = useRouter();
  const token = params.token as string;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [validToken, setValidToken] = useState(false);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [globalRoles, setGlobalRoles] = useState<{ _id: string; name: string }[]>([]);
  const [deptCategory, setDeptCategory] = useState<string>("");
  const [deptRole, setDeptRole] = useState<string>("");

  const formInput = "w-full rounded-xl border border-slate-300/80 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500 focus:ring-4 focus:ring-cyan-100 dark:border-slate-600 dark:bg-slate-800";
  const formSelect = "w-full rounded-xl border border-slate-300/80 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500 focus:ring-4 focus:ring-cyan-100 dark:border-slate-600 dark:bg-slate-800";
  const formLabel = "block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1";
  const formSection = "rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900/80";
  const formSectionTitle = "text-sm font-bold text-slate-800 dark:text-slate-200 mb-3";
  const btnPrimary = "rounded-xl bg-cyan-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-cyan-700/20 hover:bg-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed";

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeSchema) as any,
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

  useEffect(() => {
    async function validateToken() {
      try {
        const res = await fetch(`/api/employee-form/${token}`);
        if (!res.ok) {
          console.error("Token validation failed:", res.status);
          // TEMPORARY: Allow form to open even if validation fails for testing
          setValidToken(true);
          fetchDepartments();
          setLoading(false);
          return;
        }
        const data = await res.json();
        console.log("Token validation response:", data);
        if (data.valid) {
          setValidToken(true);
          fetchDepartments();
        } else {
          console.error("Token invalid:", data.error);
          // TEMPORARY: Allow form to open even if validation fails for testing
          setValidToken(true);
          fetchDepartments();
        }
      } catch (error) {
        console.error("Token validation error:", error);
        // TEMPORARY: Allow form to open even if validation fails for testing
        setValidToken(true);
        fetchDepartments();
      } finally {
        setLoading(false);
      }
    }

    validateToken();
  }, [token]);

  async function fetchDepartments() {
    try {
      const [deptRes, roleRes] = await Promise.all([
        fetch("/api/settings/departments"),
        fetch("/api/settings/roles"),
      ]);
      const deptData = await deptRes.json();
      const roleData = await roleRes.json();
      setDepartments(deptData || []);
      setGlobalRoles(roleData || []);
    } catch (error) {
      console.error("Failed to fetch departments:", error);
    }
  }

  function guessCategory(designation: string): string {
    if (MANAGEMENT_ROLES.includes(designation)) return "Management";
    if (DEVELOPER_ROLES.includes(designation)) return "Development";
    if (designation === "Sales") return "Sales";
    if (IT_ROLES.includes(designation)) return "IT";
    if (designation) return "Other";
    return "";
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

  const selectedDept = departments.find(d => d.name === deptCategory);
  const roleOptions = selectedDept ? selectedDept.roles : globalRoles.map(r => r.name);

  async function onSubmit(values: EmployeeFormValues) {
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
        { name: "passbookFile" },
        { name: "passportPhoto" },
      ];

      for (const field of fileFields) {
        const input = document.querySelector(`input[name="${field.name}"]`) as HTMLInputElement | null;
        const file = input?.files?.[0];
        if (file) {
          fd.append(field.name, file);
        }
      }

      const academicInput = document.querySelector("input[name=\"academicDocuments\"]") as HTMLInputElement | null;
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
    } catch (error) {
      toast.error("An error occurred. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-600 mx-auto"></div>
          <p className="mt-4 text-slate-600 dark:text-slate-400">Loading form...</p>
        </div>
      </div>
    );
  }

  if (!validToken) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="text-center p-8 rounded-2xl border border-red-200 bg-white shadow-lg dark:border-red-800 dark:bg-slate-800">
          <div className="text-6xl mb-4">🔒</div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Invalid or Expired Link</h1>
          <p className="text-slate-600 dark:text-slate-400">This form link is invalid or has expired. Please contact the administrator.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-cyan-50 dark:from-slate-900 dark:to-slate-800 py-8 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">Employee Registration Form</h1>
          <p className="text-slate-600 dark:text-slate-400">Please fill in your details below</p>
        </div>

        <form onSubmit={handleSubmit(onSubmit as any)} className="space-y-6">
          {/* Employee Info */}
          <section className={formSection}>
            <h2 className={formSectionTitle}>Employee Information</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className={formLabel}>Employee Name *</label>
                <input className={formInput} {...register("employeeName")} />
                {errors.employeeName && <p className="mt-1 text-xs text-red-600">{errors.employeeName.message}</p>}
              </div>
              <div>
                <label className={formLabel}>Mobile Number *</label>
                <input
                  className={formInput}
                  {...register("mobileNumber")}
                  maxLength={10}
                  onInput={(e) => {
                    const target = e.target as HTMLInputElement;
                    target.value = target.value.replace(/[^0-9]/g, "");
                  }}
                />
                {errors.mobileNumber && <p className="mt-1 text-xs text-red-600">{errors.mobileNumber.message}</p>}
              </div>
              <div>
                <label className={formLabel}>Alternate Number</label>
                <input
                  className={formInput}
                  {...register("alternateNumber")}
                  maxLength={10}
                  onInput={(e) => {
                    const target = e.target as HTMLInputElement;
                    target.value = target.value.replace(/[^0-9]/g, "");
                  }}
                />
              </div>
              <div>
                <label className={formLabel}>Email ID *</label>
                <input className={formInput} type="email" {...register("email")} />
                {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
              </div>
              <div>
                <label className={formLabel}>Date of Birth</label>
                <input className={formInput} type="date" {...register("dob")} />
              </div>
              <div>
                <label className={formLabel}>Marital Status</label>
                <select className={formSelect} {...register("maritalStatus")}>
                  {MARITAL_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={formLabel}>Blood Group</label>
                <input className={formInput} placeholder="e.g. A+, O-" {...register("bloodGroup")} />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:col-span-2">
                <div>
                  <label className={formLabel}>Relation Type</label>
                  <select className={formSelect} {...register("relationType")}>
                    {RELATION_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={formLabel}>Relative Name</label>
                  <input className={formInput} placeholder="Enter name" {...register("relativeName")} />
                </div>
              </div>
              <div>
                <label className={formLabel}>Offered Salary</label>
                <input className={formInput} type="number" {...register("offeredSalary")} />
              </div>
              <div>
                <label className={formLabel}>Interview Date</label>
                <input className={formInput} type="date" {...register("interviewDate")} />
              </div>
              <div>
                <label className={formLabel}>Joining Date *</label>
                <input className={formInput} type="date" {...register("joiningDate")} />
                {errors.joiningDate && <p className="mt-1 text-xs text-red-600">{errors.joiningDate.message}</p>}
              </div>

              {/* Designation */}
              <div className="md:col-span-2">
                <label className={formLabel}>Designation</label>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Department</label>
                    <select
                      className={formSelect}
                      value={deptCategory}
                      onChange={(e) => handleCategoryChange(e.target.value)}
                    >
                      <option value="">— Select Department —</option>
                      {departments.map((dept) => (
                        <option key={dept._id} value={dept.name}>{dept.name}</option>
                      ))}
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  {deptCategory && deptCategory !== "Sales" && deptCategory !== "Other" && (
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{deptCategory} Role</label>
                      <select
                        className={formSelect}
                        value={deptRole}
                        onChange={(e) => handleRoleChange(e.target.value)}
                      >
                        <option value="">— Select Role —</option>
                        {roleOptions.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  {(!deptCategory || deptCategory === "Other") && (
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Designation Title</label>
                      <input
                        className={formInput}
                        placeholder="e.g. CEO, Accountant…"
                        {...register("designation")}
                      />
                    </div>
                  )}
                </div>
                {errors.designation && <p className="mt-1 text-xs text-red-600">{errors.designation.message}</p>}
              </div>

              <div>
                <label className={formLabel}>Access Role</label>
                <select className={formSelect} {...register("accessRole")}>
                  <option value="">— Select Access Role —</option>
                  {["Admin", "HR", "TL", "Employee"].map((role) => (
                    <option key={role} value={role}>{role}</option>
                  ))}
                  {globalRoles.map((role) => {
                    if (["Admin", "HR", "TL", "Employee"].includes(role.name)) return null;
                    return <option key={role._id} value={role.name}>{role.name}</option>;
                  })}
                </select>
              </div>
              <div>
                <label className={formLabel}>Working Type</label>
                <select className={formSelect} {...register("workingType")}>
                  {WORKING_TYPES.map((type) => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={formLabel}>Working Mode</label>
                <select className={formSelect} {...register("workingMode")}>
                  {WORKING_MODES.map((mode) => (
                    <option key={mode} value={mode}>{mode}</option>
                  ))}
                </select>
              </div>
              {workingMode === "Office" && (
                <div>
                  <label className={formLabel}>Office Name / Location</label>
                  <input
                    className={formInput}
                    placeholder="e.g. Noida Sector 62, Delhi HQ"
                    {...register("officeLocation")}
                  />
                </div>
              )}
            </div>
          </section>

          {/* Address */}
          <section className={formSection}>
            <h2 className={formSectionTitle}>Address</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className={formLabel}>Current Address</label>
                <textarea className={formInput} rows={3} {...register("currentAddress")} />
              </div>
              <div>
                <label className={formLabel}>Permanent Address</label>
                <textarea className={formInput} rows={3} {...register("permanentAddress")} />
              </div>
            </div>
          </section>

          {/* Account Details */}
          <section className={formSection}>
            <h2 className={formSectionTitle}>Account Details</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className={formLabel}>Account Holder Name</label>
                <input className={formInput} {...register("accountHolderName")} />
              </div>
              <div>
                <label className={formLabel}>Account Number</label>
                <input className={formInput} {...register("accountNumber")} />
              </div>
              <div>
                <label className={formLabel}>IFSC Code</label>
                <input
                  className={formInput}
                  {...register("ifscCode")}
                  maxLength={11}
                  onInput={(e) => {
                    const target = e.target as HTMLInputElement;
                    target.value = target.value.toUpperCase();
                  }}
                />
              </div>
              <div>
                <label className={formLabel}>Bank Name</label>
                <input className={formInput} {...register("bankName")} />
              </div>
              <div>
                <label className={formLabel}>Passbook Upload</label>
                <input className={formInput} type="file" name="passbookFile" accept=".pdf,.jpg,.jpeg" />
              </div>
            </div>
          </section>

          {/* UPI Details */}
          <section className={formSection}>
            <h2 className={formSectionTitle}>UPI Details</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className={formLabel}>UPI ID</label>
                <input className={formInput} placeholder="e.g. name@upi" {...register("upiId")} />
              </div>
              <div>
                <label className={formLabel}>UPI Holder Name</label>
                <input className={formInput} {...register("upiHolderName")} />
              </div>
            </div>
          </section>

          {/* Documents */}
          <section className={formSection}>
            <h2 className={formSectionTitle}>Documents</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className={formLabel}>Aadhar Number</label>
                <input
                  className={formInput}
                  {...register("aadharNumber")}
                  maxLength={12}
                  onInput={(e) => {
                    const target = e.target as HTMLInputElement;
                    target.value = target.value.replace(/[^0-9]/g, "");
                  }}
                />
              </div>
              <div>
                <label className={formLabel}>Aadhar Card Upload</label>
                <input className={formInput} type="file" name="aadharFile" accept=".pdf,.jpg,.jpeg" />
              </div>
              <div>
                <label className={formLabel}>PAN Card Number</label>
                <input
                  className={formInput}
                  placeholder="e.g. ABCDE1234F"
                  {...register("panNumber")}
                  maxLength={10}
                  onInput={(e) => {
                    const target = e.target as HTMLInputElement;
                    target.value = target.value.toUpperCase();
                  }}
                />
              </div>
              <div>
                <label className={formLabel}>PAN Card Upload</label>
                <input className={formInput} type="file" name="panCardFile" accept=".pdf,.jpg,.jpeg" />
              </div>
              <div>
                <label className={formLabel}>Academic Documents</label>
                <input className={formInput} type="file" name="academicDocuments" multiple accept=".pdf,.jpg,.jpeg" />
              </div>
              <div>
                <label className={formLabel}>Experience Letter</label>
                <input className={formInput} type="file" name="experienceLetter" accept=".pdf,.jpg,.jpeg" />
              </div>
              <div>
                <label className={formLabel}>Passport Size Photo</label>
                <input className={formInput} type="file" name="passportPhoto" accept=".jpg,.jpeg,.png" />
              </div>
            </div>
          </section>

          <button type="submit" disabled={submitting} className={`${btnPrimary} w-full py-3 text-base`}>
            {submitting ? "Submitting..." : "Submit Employee Details"}
          </button>
        </form>
      </div>
    </div>
  );
}
