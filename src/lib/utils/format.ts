export function formatCurrencyBs(amount: number): string {
  return new Intl.NumberFormat("es-BO", {
    style: "currency",
    currency: "BOB",
    minimumFractionDigits: 2,
  }).format(amount);
}

export function formatTime(value: string | null | undefined): string {
  if (!value) {
    return "—";
  }

  return value.slice(0, 5);
}

export function formatDate(
  value: string | Date | null | undefined,
  timeZone = "America/La_Paz",
): string {
  if (!value) {
    return "—";
  }

  const date = typeof value === "string" ? new Date(value) : value;

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("es-BO", {
    dateStyle: "medium",
    timeZone,
  }).format(date);
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);

  if (parts.length === 0) {
    return "?";
  }

  return parts.map((part) => part.charAt(0).toUpperCase()).join("");
}
