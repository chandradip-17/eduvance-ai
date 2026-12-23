import { SearchX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/primitives";

export default function NotFound() {
  return <main className="grid min-h-dvh place-items-center"><EmptyState icon={SearchX} title="Page not found" action={<ButtonLink href="/">Go to the home page</ButtonLink>}>Check the address, or start again from the home page.</EmptyState></main>;
}
