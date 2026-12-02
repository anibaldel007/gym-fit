import type { Tables } from "@/types/database";

export const GYM_ROLES = ["admin", "receptionist"] as const;
export type GymRole = (typeof GYM_ROLES)[number];

export const MEMBER_STATUSES = ["active", "inactive"] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const MEMBERSHIP_STATUSES = [
  "active",
  "pending",
  "expired",
  "cancelled",
] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const PAYMENT_METHODS = ["cash", "transfer", "pos"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ["paid", "pending"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const CLASS_SESSION_STATUSES = [
  "scheduled",
  "cancelled",
  "completed",
] as const;
export type ClassSessionStatus = (typeof CLASS_SESSION_STATUSES)[number];

export const BOOKING_STATUSES = ["confirmed", "cancelled", "attended"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const ACCESS_DECISIONS = ["allowed", "denied"] as const;
export type AccessDecision = (typeof ACCESS_DECISIONS)[number];

export const ACCESS_METHODS = ["voice", "manual"] as const;
export type AccessMethod = (typeof ACCESS_METHODS)[number];

export const ACCESS_REASONS = [
  "allowed",
  "invalid_ci",
  "ci_not_found",
  "member_inactive",
  "membership_disabled",
  "membership_pending",
  "membership_not_started",
  "membership_expired",
  "no_membership",
  "already_checked_in",
] as const;
export type AccessReason = (typeof ACCESS_REASONS)[number];

export type GymUser = Tables<"gym_users">;
export type GymConfig = Tables<"gym_config">;
export type Member = Tables<"members">;
export type Membership = Tables<"memberships">;
export type MemberMembership = Tables<"member_memberships">;
export type Payment = Tables<"payments">;
export type GymClass = Tables<"classes">;
export type ClassSession = Tables<"class_sessions">;
export type Booking = Tables<"bookings">;
export type AccessLog = Tables<"access_logs">;

export type SessionUser = {
  id: string;
  email: string | null;
  fullName: string;
  role: GymRole;
};

export const GYM_ROLE_LABELS: Record<GymRole, string> = {
  admin: "Administrador",
  receptionist: "Recepcionista",
};

export const MEMBER_STATUS_LABELS: Record<MemberStatus, string> = {
  active: "Activo",
  inactive: "Inactivo",
};

export const MEMBERSHIP_STATUS_LABELS: Record<MembershipStatus, string> = {
  active: "Vigente",
  pending: "Pendiente",
  expired: "Vencida",
  cancelled: "Cancelada",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  transfer: "Transferencia",
  pos: "POS",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  paid: "Pagado",
  pending: "Pendiente",
};

export const ACCESS_METHOD_LABELS: Record<AccessMethod, string> = {
  voice: "Dictado por voz",
  manual: "Manual",
};

export const ACCESS_DECISION_LABELS: Record<AccessDecision, string> = {
  allowed: "Permitido",
  denied: "Denegado",
};

export const ACCESS_REASON_LABELS: Record<AccessReason, string> = {
  allowed: "ACCESO PERMITIDO",
  invalid_ci: "CI inválido",
  ci_not_found: "CI no registrado",
  member_inactive: "Miembro inactivo",
  membership_disabled: "Membresía desactivada",
  membership_pending: "Membresía pendiente",
  membership_not_started: "Membresía todavía no vigente",
  membership_expired: "Membresía vencida",
  no_membership: "No existe una suscripción vigente",
  already_checked_in: "El miembro ya se registró hoy",
};

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  confirmed: "Confirmada",
  cancelled: "Cancelada",
  attended: "Asistió",
};

export const CLASS_SESSION_STATUS_LABELS: Record<ClassSessionStatus, string> = {
  scheduled: "Programada",
  cancelled: "Cancelada",
  completed: "Completada",
};

export function toClassSessionStatus(value: string): ClassSessionStatus {
  if (value === "cancelled" || value === "completed") {
    return value;
  }

  return "scheduled";
}

export function toBookingStatus(value: string): BookingStatus {
  if (value === "cancelled" || value === "attended") {
    return value;
  }

  return "confirmed";
}

export function toPaymentMethod(value: string): PaymentMethod {
  if (value === "transfer" || value === "pos") {
    return value;
  }

  return "cash";
}

export function toPaymentStatus(value: string): PaymentStatus {
  return value === "paid" ? "paid" : "pending";
}

export function toAccessMethod(value: string): AccessMethod {
  return value === "voice" ? "voice" : "manual";
}

export function toAccessDecision(value: string): AccessDecision {
  return value === "allowed" ? "allowed" : "denied";
}

export function toAccessReason(value: string): AccessReason {
  if ((ACCESS_REASONS as readonly string[]).includes(value)) {
    return value as AccessReason;
  }

  return "no_membership";
}

export function toGymRole(value: string): GymRole {
  return value === "admin" ? "admin" : "receptionist";
}

export function toMemberStatus(value: string): MemberStatus {
  return value === "inactive" ? "inactive" : "active";
}

export function toMembershipStatus(value: string): MembershipStatus {
  if (
    value === "active" ||
    value === "pending" ||
    value === "expired" ||
    value === "cancelled"
  ) {
    return value;
  }

  return "pending";
}

/**
 * Una membresía habilita el ingreso solo si está activa y hoy cae dentro del
 * rango contratado (fechas ISO comparadas como texto, sin desfase horario).
 */
export function isMembershipWithinRange(
  startDate: string,
  endDate: string,
  today: string,
): boolean {
  return startDate <= today && today <= endDate;
}
