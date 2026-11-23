import Link from "next/link";
import { Dumbbell } from "lucide-react";

import { cn } from "@/lib/utils";

type BrandProps = {
  className?: string;
  href?: string;
  showWordmark?: boolean;
  tone?: "default" | "inverse";
};

export function Brand({
  className,
  href = "/",
  showWordmark = true,
  tone = "default",
}: BrandProps) {
  return (
    <Link
      href={href}
      aria-label="Fit IA — Inicio"
      className={cn("group inline-flex items-center gap-2.5", className)}
    >
      <span className="grid size-9 place-items-center rounded-xl bg-brand text-brand-foreground shadow-[0_8px_24px_-8px_rgba(34,197,94,0.9)] transition-transform duration-200 group-hover:scale-105">
        <Dumbbell className="size-5" strokeWidth={2.5} aria-hidden="true" />
      </span>
      {showWordmark ? (
        <span
          className={cn(
            "text-lg font-extrabold tracking-tight",
            tone === "inverse" ? "text-white" : "text-foreground",
          )}
        >
          Fit<span className="text-brand">IA</span>
        </span>
      ) : null}
    </Link>
  );
}
