export type MembershipPlan = {
  id: string;
  name: string;
  price: number;
  durationDays: number;
  benefits: string[];
  isActive: boolean;
  createdAt: string;
  memberCount: number;
  activeCount: number;
};
