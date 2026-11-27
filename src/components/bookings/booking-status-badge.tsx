import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { BOOKING_STATUS_LABELS, type BookingStatus } from "@/types/domain";

export function BookingStatusBadge({
  status,
  className,
}: {
  status: BookingStatus;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "font-medium",
        status === "confirmed" && "border-brand/30 bg-brand/10 text-brand",
        status === "attended" && "border-success/30 bg-success/10 text-success",
        status === "cancelled" &&
          "border-border bg-muted text-muted-foreground",
        className,
      )}
    >
      {BOOKING_STATUS_LABELS[status]}
    </Badge>
  );
}
