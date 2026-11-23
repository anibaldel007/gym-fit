import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  MEMBER_STATUS_LABELS,
  MEMBERSHIP_STATUS_LABELS,
  type MemberStatus,
  type MembershipStatus,
} from "@/types/domain";

export function MemberStatusBadge({ status }: { status: MemberStatus }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "font-medium",
        status === "active"
          ? "border-success/30 bg-success/10 text-success"
          : "border-border bg-muted text-muted-foreground",
      )}
    >
      {MEMBER_STATUS_LABELS[status]}
    </Badge>
  );
}

type MembershipBadgeProps = {
  status: MembershipStatus;
  isCurrent: boolean;
};

export function MembershipBadge({ status, isCurrent }: MembershipBadgeProps) {
  const label = isCurrent ? "Vigente" : MEMBERSHIP_STATUS_LABELS[status];

  const styles = isCurrent
    ? "border-success/30 bg-success/10 text-success"
    : status === "pending"
      ? "border-warning/30 bg-warning/10 text-warning"
      : status === "cancelled"
        ? "border-border bg-muted text-muted-foreground"
        : "border-danger/30 bg-danger/10 text-danger";

  return (
    <Badge variant="outline" className={cn("font-medium", styles)}>
      {label}
    </Badge>
  );
}
