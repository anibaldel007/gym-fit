import type { PaymentMethod, PaymentStatus } from "@/types/domain";

export type PaymentListItem = {
  id: string;
  memberId: string;
  memberName: string;
  memberCi: string;
  concept: string;
  amount: number;
  paymentDate: string;
  method: PaymentMethod;
  status: PaymentStatus;
  notes: string | null;
  receiptNumber: number;
  paidAt: string | null;
  planName: string | null;
  /** Plan vinculado a la suscripción; nulo solo si el pago no tiene suscripción. */
  membershipId: string | null;
  /** Inicio de la suscripción vinculada; estimado mientras el pago está pendiente. */
  startDate: string | null;
  /** Vencimiento de la suscripción vinculada; estimado mientras el pago está pendiente. */
  endDate: string | null;
  registeredByName: string | null;
  createdAt: string;
};

export type PaymentListFilters = {
  query: string;
  method: PaymentMethod | "all";
  status: PaymentStatus | "all";
  /** Fecha ISO (YYYY-MM-DD); cadena vacía significa sin límite. */
  from: string;
  /** Fecha ISO (YYYY-MM-DD); cadena vacía significa sin límite. */
  to: string;
  page: number;
};

export type PaymentsPageResult = {
  items: PaymentListItem[];
  total: number;
  /** Suma de los pagos `paid` que cumplen el filtro aplicado. */
  paidTotal: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type PaymentStats = {
  todayAmount: number;
  todayCount: number;
  monthAmount: number;
  monthCount: number;
  pendingAmount: number;
  pendingCount: number;
};

export type PaymentReceipt = {
  id: string;
  receiptNumber: number;
  status: PaymentStatus;
  concept: string;
  amount: number;
  paymentDate: string;
  paidAt: string | null;
  method: PaymentMethod;
  notes: string | null;
  memberName: string;
  memberCi: string;
  planName: string | null;
  /** Inicio del período contratado; estimado mientras el pago está pendiente. */
  startDate: string | null;
  /** Fin del período contratado; estimado mientras el pago está pendiente. */
  endDate: string | null;
  registeredByName: string | null;
  gym: {
    name: string;
    address: string | null;
    phone: string | null;
    email: string | null;
    timezone: string;
  };
};

export type ActivePlanOption = {
  id: string;
  name: string;
  price: number;
  durationDays: number;
};

/** Miembro preseleccionado al registrar un pago desde su perfil. */
export type PaymentMemberOption = {
  id: string;
  name: string;
  ci: string;
};
