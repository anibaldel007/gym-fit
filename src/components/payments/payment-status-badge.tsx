import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PAYMENT_STATUS_LABELS, type PaymentStatus } from "@/types/domain";

export function PaymentStatusBadge({
  status,
  className,
}: {
  status: PaymentStatus;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "font-medium",
        status === "paid" && "border-success/30 bg-success/10 text-success",
        status === "pending" &&
          "border-warning/30 bg-warning/10 text-warning",
        className,
      )}
    >
      {PAYMENT_STATUS_LABELS[status]}
    </Badge>
  );
}
