import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  ACCESS_DECISION_LABELS,
  type AccessDecision,
} from "@/types/domain";

export function AccessDecisionBadge({
  decision,
  className,
}: {
  decision: AccessDecision;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "font-medium",
        decision === "allowed" &&
          "border-success/30 bg-success/10 text-success",
        decision === "denied" && "border-danger/30 bg-danger/10 text-danger",
        className,
      )}
    >
      {ACCESS_DECISION_LABELS[decision]}
    </Badge>
  );
}
