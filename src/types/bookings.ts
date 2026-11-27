import type {
  BookingStatus,
  ClassSessionStatus,
  MemberStatus,
  MembershipStatus,
} from "@/types/domain";

export type SessionParticipant = {
  bookingId: string;
  memberId: string;
  memberName: string;
  memberCi: string;
  memberStatus: MemberStatus;
  status: BookingStatus;
  createdAt: string;
};

export type BookingListItem = {
  id: string;
  memberId: string;
  memberName: string;
  memberCi: string;
  classSessionId: string;
  className: string;
  instructor: string;
  sessionDate: string;
  startTime: string;
  sessionStatus: ClassSessionStatus;
  status: BookingStatus;
  createdAt: string;
};

export type BookingListFilters = {
  query: string;
  classId: string | "all";
  status: BookingStatus | "all";
  /** Fecha ISO (YYYY-MM-DD); cadena vacía significa sin límite. */
  from: string;
  /** Fecha ISO (YYYY-MM-DD); cadena vacía significa sin límite. */
  to: string;
  page: number;
};

export type BookingsPageResult = {
  items: BookingListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type BookableMembership = {
  planName: string;
  /** Estado guardado de la suscripción. */
  status: MembershipStatus;
  startDate: string;
  endDate: string;
  /** El plan sigue habilitado para nuevas reservas. */
  planActive: boolean;
  /** Suscripción activa, plan activo y hoy dentro del rango contratado. */
  isCurrent: boolean;
};

/** Miembro encontrado en la búsqueda previa a una reserva. */
export type BookableMember = {
  id: string;
  name: string;
  ci: string;
  status: MemberStatus;
  membership: BookableMembership | null;
};
