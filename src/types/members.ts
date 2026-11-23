import type { MemberStatus, MembershipStatus } from "@/types/domain";

export type MembershipOption = {
  id: string;
  name: string;
  isActive: boolean;
};

export type MemberMembershipSummary = {
  planId: string;
  planName: string;
  startDate: string;
  endDate: string;
  status: MembershipStatus;
  isCurrent: boolean;
};

export type MemberListItem = {
  id: string;
  name: string;
  ci: string;
  phone: string | null;
  email: string | null;
  profileImage: string | null;
  status: MemberStatus;
  createdAt: string;
  membership: MemberMembershipSummary | null;
};

export type MemberFormMember = {
  id: string;
  name: string;
  ci: string;
  phone: string | null;
  email: string | null;
  profileImage: string | null;
  status: MemberStatus;
};

export type MemberListFilters = {
  query: string;
  status: MemberStatus | "all";
  membershipId: string | "all";
  page: number;
};

export type MembersPageResult = {
  items: MemberListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};
