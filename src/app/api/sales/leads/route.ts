import { NextResponse } from "next/server";
import connectDB from "@/lib/mysql";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireModuleAuth, mapDocs } from "@/lib/modules/apiHelpers";
import {
  parseListQuery,
  buildSoftDeleteFilter,
  buildSearchFilter,
  buildSort,
  paginated,
  skip,
} from "@/lib/modules/query";
import { leadCreateSchema } from "@/lib/modules/schemas";
import { logAudit, getClientIp } from "@/lib/audit";
import { createNotification } from "@/lib/notifications";
import {
  ensureLeadConvertedToClient,
  ensureLeadSchema,
  shouldAutoConvertLead,
} from "@/lib/modules/leadConversion";
import Lead from "@/models/modules/Lead";

export async function GET(request: Request) {
  const auth = await requireModuleAuth("sales");
  if ("error" in auth) return auth.error;

  try {
    await ensureLeadSchema();
    const q = parseListQuery(request.url);
    const url = new URL(request.url);
    const includeConverted = url.searchParams.get("includeConverted") === "1";

    if (!includeConverted) {
      const pendingScope: Record<string, unknown> = {
        ...buildSoftDeleteFilter(q.includeDeleted || false),
        convertedClientId: { $in: [null, ""] },
        ...(auth.user.role === "Employee" ? { assignedTo: auth.user.userId } : {}),
      };
      const pendingCandidates = await Lead.find(pendingScope)
        .select("status receivedAmount workingDetails")
        .lean();
      for (const cand of pendingCandidates) {
        if (shouldAutoConvertLead(cand)) {
          await ensureLeadConvertedToClient(String(cand._id), auth.user, {
            markClosed: true,
          });
        }
      }
    }

    const filter: Record<string, unknown> = {
      ...buildSoftDeleteFilter(q.includeDeleted || false),
      ...(!includeConverted ? { convertedClientId: { $in: [null, ""] } } : {}),
      ...(q.status && q.status !== "All" ? { status: q.status } : {}),
      ...buildSearchFilter(q.search || "", ["name", "email", "phone", "company"]),
    };

    if (auth.user.role === "Employee") {
      filter.assignedTo = auth.user.userId;
    } else {
      const requestedStaffId = url.searchParams.get("assignedTo");
      if (requestedStaffId) {
        filter.assignedTo = requestedStaffId;
      }
    }
    const total = await Lead.countDocuments(filter);
    const items = await Lead.find(filter)
      .sort(buildSort(q.sortBy || "createdAt", q.sortOrder || "desc"))
      .skip(skip(q.page, q.limit))
      .limit(q.limit)
      .lean();

    return NextResponse.json(paginated(mapDocs(items), q.page, q.limit, total));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  const auth = await requireModuleAuth("sales");
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = leadCreateSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid lead data", 400);
    }

    await ensureLeadSchema();

    // Employees always own the leads they create so their pipeline & stats track cleanly
    let assignedTo = parsed.data.assignedTo || "";
    let assignedToName = parsed.data.assignedToName || "";
    if (auth.user.role === "Employee") {
      assignedTo = auth.user.userId;
      assignedToName = auth.user.name || auth.user.email || "";
    }

    const totalAmt = Number(parsed.data.totalAmount ?? parsed.data.expectedValue ?? 0);
    const receivedAmt = Number(parsed.data.receivedAmount ?? 0);
    const dueAmt =
      parsed.data.dueAmount !== undefined && parsed.data.dueAmount !== null
        ? Math.max(0, Number(parsed.data.dueAmount))
        : Math.max(0, totalAmt - receivedAmt);

    const item = await Lead.create({
      ...parsed.data,
      expectedValue: totalAmt,
      totalAmount: totalAmt,
      receivedAmount: receivedAmt,
      dueAmount: dueAmt,
      assignedTo,
      assignedToName: assignedToName || (assignedTo === auth.user.userId ? auth.user.name : ""),
      createdBy: auth.user.userId,
      updatedBy: auth.user.userId,
    });

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: "create",
      module: "sales",
      entityId: String(item._id),
      details: `Lead created: ${item.name}`,
      ipAddress: getClientIp(request),
    });

    await createNotification({
      title: "New Sales Lead",
      message: `New lead registered: ${item.name}`,
      type: "general",
      link: "/sales/leads",
      entityModule: "sales",
      entityId: String(item._id),
    });

    const shouldConvert = shouldAutoConvertLead({
      status: String(item.status || ""),
      receivedAmount: item.receivedAmount,
      workingDetails: item.workingDetails,
      convertToCustomer: Boolean((body as { convertToCustomer?: boolean }).convertToCustomer),
    });

    if (shouldConvert) {
      const converted = await ensureLeadConvertedToClient(String(item._id), auth.user, {
        markClosed: true,
        ipAddress: getClientIp(request),
      });
      if (converted) {
        return NextResponse.json(
          {
            item: { ...converted.lead.toObject(), _id: String(converted.lead._id) },
            client: { ...converted.client.toObject(), _id: String(converted.client._id) },
            convertedNow: converted.convertedNow,
          },
          { status: 201 },
        );
      }
    }

    return NextResponse.json({ item: { ...item.toObject(), _id: String(item._id) } }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
