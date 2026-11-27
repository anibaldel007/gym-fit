import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  CLASS_SESSION_STATUS_LABELS,
  type ClassSessionStatus,
} from "@/types/domain";

export function SessionStatusBadge({
  status,
  className,
}: {
  status: ClassSessionStatus;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "font-medium",
        status === "scheduled" &&
          "border-brand/30 bg-brand/10 text-brand",
        status === "completed" &&
          "border-border bg-muted text-muted-foreground",
        status === "cancelled" &&
          "border-destructive/30 bg-destructive/10 text-destructive",
        className,
      )}
    >
      {CLASS_SESSION_STATUS_LABELS[status]}
    </Badge>
  );
}
