import { SearchX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/primitives";

export default function NotFound() {
  return <EmptyState icon={SearchX} title="Nothing to show here" action={<ButtonLink href="/dashboard">Go to your dashboard</ButtonLink>}>This page does not exist, or your role does not have access to it.</EmptyState>;
}
