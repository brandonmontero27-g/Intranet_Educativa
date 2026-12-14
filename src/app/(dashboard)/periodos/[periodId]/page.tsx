import { redirect, notFound } from "next/navigation";
import { getSession } from "@/lib/actions/session";
import { canPerform } from "@/modules/authorization/services/can-perform";
import { getAcademicPeriod } from "@/modules/academic-periods/services/period";
import { PeriodDetail } from "./period-detail";

export const dynamic = "force-dynamic";

export default async function PeriodDetailPage({
  params,
}: {
  params: Promise<{ periodId: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const auth = await canPerform(session.userId, "periods:view");
  if (!auth.allowed) redirect("/dashboard");

  const { periodId } = await params;
  const period = await getAcademicPeriod(periodId);
  if (!period) notFound();

  const canManage = await canPerform(session.userId, "periods:manage");

  return <PeriodDetail period={period} canManage={canManage.allowed} />;
}
