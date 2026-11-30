"use client";

import { CompanyHolidayCalendar } from "@/components/CompanyHolidayCalendar";
import { Breadcrumb } from "@/components/modules/Breadcrumb";
import { PageShell } from "@/components/modules/DataTable";
import { moduleBreadcrumbs, MODULE_REGISTRY } from "@/lib/navigation";

const mod = MODULE_REGISTRY.calendar;

export default function HolidayCalendarPage() {
  return (
    <PageShell
      title={mod.title}
      subtitle="Company holiday schedule for 2026 and 2027 (major holidays marked in red)"
      breadcrumbs={<Breadcrumb items={moduleBreadcrumbs(mod.route)} />}
    >
      <CompanyHolidayCalendar />
    </PageShell>
  );
}
