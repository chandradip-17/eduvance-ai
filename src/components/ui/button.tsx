import { cva, type VariantProps } from "class-variance-authority";
import Link from "next/link";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const buttonStyles = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-control text-sm font-semibold whitespace-nowrap transition-colors active:translate-y-px disabled:pointer-events-none disabled:opacity-55 aria-disabled:pointer-events-none aria-disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-white hover:bg-primary-hover",
        secondary: "border border-control/50 bg-surface text-ink hover:bg-sunken",
        ghost: "text-ink hover:bg-sunken",
        danger: "bg-bad text-white hover:brightness-90",
        ai: "border border-ai/40 bg-ai-soft text-ai-ink hover:border-ai",
        link: "h-auto! px-0! text-link underline-offset-4 hover:underline",
      },
      size: { sm: "h-9 px-3", md: "h-10 px-4", lg: "h-12 px-6 text-base", icon: "size-10" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type Variants = VariantProps<typeof buttonStyles>;

export function Button({ className, variant, size, asChild, type, ...props }: ComponentProps<"button"> & Variants & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp data-button type={asChild ? undefined : (type ?? "button")} className={cn(buttonStyles({ variant, size }), className)} {...props} />;
}

export function ButtonLink({ className, variant, size, ...props }: ComponentProps<typeof Link> & Variants) {
  return <Link data-button className={cn(buttonStyles({ variant, size }), className)} {...props} />;
}
