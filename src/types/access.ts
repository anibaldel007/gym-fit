import type {
  AccessDecision,
  AccessMethod,
  AccessReason,
} from "@/types/domain";

/** Entrada de la verificación: CI tal como se dictó o tecleó. */
export type AccessVerifyInput = {
  ci: string;
  method: AccessMethod;
};

/** Respuesta mínima del RPC `verify_access`; nunca incluye el CI completo. */
export type AccessVerifyResult = {
  decision: AccessDecision;
  reason: AccessReason;
  /** `null` cuando el intento no se registra (duplicado del día). */
  logId: string | null;
  checkedAt: string;
  /** Primer ingreso permitido del día; `null` salvo en un duplicado. */
  firstCheckedAt: string | null;
  memberName: string | null;
  memberCiMasked: string;
  memberPhotoUrl: string | null;
  membershipName: string | null;
  membershipEndDate: string | null;
};

/** Contexto de la pantalla de recepción. */
export type AccessScreenContext = {
  gymName: string;
  timezone: string;
  /** Instante del servidor en ISO 8601, usado para corregir el reloj local. */
  serverNow: string;
};

export type AccessHistoryItem = {
  id: string;
  memberId: string | null;
  memberName: string | null;
  /** CI enmascarado en el servidor; `null` si el intento no tuvo miembro. */
  memberCiMasked: string | null;
  checkedAt: string;
  decision: AccessDecision;
  reason: AccessReason;
  method: AccessMethod;
  userName: string | null;
};

export type AccessHistoryFilters = {
  /** Fecha ISO (YYYY-MM-DD); cadena vacía significa sin límite. */
  from: string;
  /** Fecha ISO (YYYY-MM-DD); cadena vacía significa sin límite. */
  to: string;
  decision: AccessDecision | "all";
  method: AccessMethod | "all";
  query: string;
  page: number;
};

export type AccessHistoryPage = {
  items: AccessHistoryItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

/** Contadores de hoy en la zona horaria del gimnasio. */
export type AccessStats = {
  total: number;
  allowed: number;
  denied: number;
};
