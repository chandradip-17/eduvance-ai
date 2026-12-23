import { Pencil, Plus } from "lucide-react";
import type { Metadata } from "next";
import { addPortfolioItem, deletePortfolioItem, savePortfolio } from "@/actions/community";
import { ActionButton, ActionForm, FormDialog, type Field } from "@/components/form";
import { PortfolioView } from "@/components/portfolio";
import { PrintButton } from "@/components/small";
import { Card, PageHeader } from "@/components/ui/primitives";
import { PortfolioItemType } from "@/generated/prisma/enums";
import { dayKey, titleCase, todayUtc } from "@/lib/utils";
import { db } from "@/server/db";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Portfolio" };

export default async function PortfolioPage() {
  const viewer = await requireMember("portfolio.edit");
  const portfolio = await db.studentPortfolio.findUnique({ where: { studentId: viewer.studentId ?? "" }, include: { student: { include: { class: true } }, items: { include: { files: true, verifiedBy: { select: { name: true } } }, orderBy: { date: "desc" } } } });
  const about: Field[] = [{ name: "headline", label: "Headline", required: true, maxLength: 120, placeholder: "Young engineer who likes building things that help", defaultValue: portfolio?.headline }, { name: "bio", label: "Introduction", type: "textarea", required: true, rows: 5, maxLength: 1000, defaultValue: portfolio?.bio }, { name: "skills", label: "Skills", maxLength: 400, help: "Separate with commas.", placeholder: "Python, public speaking, football", defaultValue: portfolio?.skills.join(", ") }];
  if (!portfolio) return <div className="max-w-2xl"><PageHeader title="Start your portfolio" description="Collect the things you are proud of. Only your school and your guardians can see it." /><Card className="p-5 sm:p-6"><ActionForm action={savePortfolio} fields={about} submitLabel="Create portfolio" /></Card></div>;
  return (
    <>
      <PageHeader title="Portfolio" description="Only your school and your guardians can see it. Teachers can verify items."><PrintButton label="Print or save as PDF" /><FormDialog label="Edit introduction" triggerVariant="secondary" icon={<Pencil aria-hidden />} title="Edit your introduction" action={savePortfolio} submitLabel="Save" fields={about} />
        <FormDialog label="Add item" icon={<Plus aria-hidden />} title="Add an item" action={addPortfolioItem} submitLabel="Add item" fields={[{ name: "type", label: "Type", type: "select", required: true, half: true, options: Object.values(PortfolioItemType).map((t) => ({ value: t, label: titleCase(t) })) }, { name: "date", label: "Date", type: "date", required: true, half: true, max: dayKey(todayUtc()) }, { name: "title", label: "Title", required: true, maxLength: 120 }, { name: "description", label: "What did you do?", type: "textarea", required: true, maxLength: 1000 }, { name: "issuer", label: "Issued by", maxLength: 100 }, { name: "url", label: "Link", type: "url", placeholder: "https://" }, { name: "file", label: "File", type: "file", accept: ".pdf,.png,.jpg,.jpeg,.docx,.txt", help: "Up to 4 MB." }]} /></PageHeader>
      <PortfolioView portfolio={portfolio} itemAction={(i) => <ActionButton action={deletePortfolioItem} data={{ id: i.id }} variant="link" danger label="Remove" ariaLabel={`Remove ${i.title}`} confirm={{ title: `Remove ${i.title}?`, description: "The item and its files are deleted.", label: "Remove item" }} />} />
    </>
  );
}
