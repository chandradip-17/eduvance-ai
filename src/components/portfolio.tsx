import { BadgeCheck, ExternalLink, FolderOpen, Paperclip } from "lucide-react";
import type { ReactNode } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { formatDate, titleCase } from "@/lib/utils";
import { Avatar, Badge, Card, EmptyState } from "./ui/primitives";

type Portfolio = Prisma.StudentPortfolioGetPayload<{ include: { student: { include: { class: true } }; items: { include: { files: true; verifiedBy: { select: { name: true } } } } } }>;

export function PortfolioView({ portfolio, itemAction }: { portfolio: Portfolio; itemAction?: (item: Portfolio["items"][number]) => ReactNode }) {
  const { student, items } = portfolio;
  const name = `${student.firstName} ${student.lastName}`;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <Card className="p-5"><Avatar name={name} className="size-16 text-lg" /><h2 className="mt-4 text-xl">{name}</h2><p className="text-sm text-muted">{student.class?.name}</p><p className="mt-3 font-semibold">{portfolio.headline}</p><p className="mt-2 text-sm whitespace-pre-wrap">{portfolio.bio}</p>{portfolio.skills.length > 0 && <><h3 className="mt-5 border-t border-line pt-4 text-[0.9375rem]">Skills</h3><ul className="mt-2 flex flex-wrap gap-1.5">{portfolio.skills.map((s) => <li key={s}><Badge tone="info">{s}</Badge></li>)}</ul></>}</Card>
      <Card>{items.length === 0 ? <EmptyState icon={FolderOpen} title="No items yet">Projects, certificates, awards and activities go here.</EmptyState> : (
        <ol className="divide-y divide-line">{items.map((i) => (
          <li key={i.id} className="grid gap-x-6 gap-y-2 p-5 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
            <p className="text-sm text-muted">{titleCase(i.type)}<span className="block">{formatDate(i.date, "en", { month: "short", year: "numeric", timeZone: "UTC" })}</span></p>
            <div><h3 className="flex flex-wrap items-center gap-2 text-base">{i.title}{i.verifiedBy && <Badge tone="good" icon={BadgeCheck}>Verified by {i.verifiedBy.name}</Badge>}</h3>{i.issuer && <p className="text-sm text-muted">{i.issuer}</p>}<p className="mt-2 text-[0.9375rem]">{i.description}</p>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">{i.url && <a href={i.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 font-semibold text-link hover:underline"><ExternalLink className="size-4" aria-hidden />Open link<span className="sr-only"> (new tab)</span></a>}{i.files.map((f) => <a download key={f.id} href={`/api/files/${f.id}`} className="inline-flex items-center gap-1.5 font-semibold text-link hover:underline"><Paperclip className="size-4" aria-hidden />{f.name}</a>)}{itemAction?.(i)}</div></div>
          </li>
        ))}</ol>
      )}</Card>
    </div>
  );
}
