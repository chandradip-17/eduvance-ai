import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { verifyPortfolioItem } from "@/actions/community";
import { ActionButton } from "@/components/form";
import { PortfolioView } from "@/components/portfolio";
import { PrintButton } from "@/components/small";
import { PageHeader } from "@/components/ui/primitives";
import { can } from "@/lib/permissions";
import { db } from "@/server/db";
import { studentScope } from "@/server/scope";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Student portfolio" };

export default async function StudentPortfolioPage({ params }: PageProps<"/portfolio/[studentId]">) {
  const viewer = await requireMember("roadmap.view");
  const { studentId } = await params;
  const portfolio = await db.studentPortfolio.findFirst({ where: { student: { AND: [{ id: studentId }, studentScope(viewer)] } }, include: { student: { include: { class: true } }, items: { include: { files: true, verifiedBy: { select: { name: true } } }, orderBy: { date: "desc" } } } });
  if (!portfolio) notFound();
  const staff = can(viewer.role, "portfolio.verify");
  return (
    <>
      <PageHeader title="Student portfolio" description={staff ? "Verify an item when you know it is genuine." : undefined} back={staff ? { href: `/students/${studentId}`, label: "the profile" } : { href: "/dashboard", label: "the dashboard" }}><PrintButton /></PageHeader>
      <PortfolioView portfolio={portfolio} itemAction={staff ? (i) => (i.verifiedBy ? <ActionButton action={verifyPortfolioItem} data={{ id: i.id }} variant="link" label="Remove verification" ariaLabel={`Remove verification of ${i.title}`} /> : <ActionButton action={verifyPortfolioItem} data={{ id: i.id, verified: "on" }} label="Verify" ariaLabel={`Verify ${i.title}`} />) : undefined} />
    </>
  );
}
