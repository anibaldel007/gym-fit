"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MEMBER_STATUS_LABELS, MEMBER_STATUSES } from "@/types/domain";
import type { MembershipOption } from "@/types/members";

type MembersFiltersProps = {
  initialQuery: string;
  initialStatus: string;
  initialMembershipId: string;
  memberships: MembershipOption[];
};

export function MembersFilters({
  initialQuery,
  initialStatus,
  initialMembershipId,
  memberships,
}: MembersFiltersProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState(initialQuery);
  const [status, setStatus] = useState(initialStatus);
  const [plan, setPlan] = useState(initialMembershipId);

  function navigate(next: { q: string; status: string; plan: string }) {
    const params = new URLSearchParams();

    if (next.q.trim()) {
      params.set("q", next.q.trim());
    }

    if (next.status !== "all") {
      params.set("status", next.status);
    }

    if (next.plan !== "all") {
      params.set("plan", next.plan);
    }

    const search = params.toString();
    startTransition(() => {
      router.push(search ? `/dashboard/members?${search}` : "/dashboard/members");
    });
  }

  const hasFilters =
    query.trim() !== "" || status !== "all" || plan !== "all";

  function clearFilters() {
    setQuery("");
    setStatus("all");
    setPlan("all");
    startTransition(() => {
      router.push("/dashboard/members");
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        navigate({ q: query, status, plan });
      }}
      className="rounded-xl border border-border bg-card p-3 sm:p-4"
      role="search"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="member-search" className="text-xs">
            Buscar miembro
          </Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="member-search"
              name="q"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nombre, CI o teléfono"
              className="h-9 pl-8"
              autoComplete="off"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:w-auto lg:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="member-status" className="text-xs">
              Estado
            </Label>
            <Select
              value={status}
              onValueChange={(value) => {
                setStatus(value);
                navigate({ q: query, status: value, plan });
              }}
            >
              <SelectTrigger id="member-status" className="h-9 w-full lg:w-40">
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {MEMBER_STATUSES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {MEMBER_STATUS_LABELS[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="member-plan" className="text-xs">
              Membresía
            </Label>
            <Select
              value={plan}
              onValueChange={(value) => {
                setPlan(value);
                navigate({ q: query, status, plan: value });
              }}
            >
              <SelectTrigger id="member-plan" className="h-9 w-full lg:w-48">
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {memberships.map((membership) => (
                  <SelectItem key={membership.id} value={membership.id}>
                    {membership.name}
                    {membership.isActive ? "" : " (inactiva)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button type="submit" className="h-9" disabled={isPending}>
            {isPending ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Search aria-hidden="true" />
            )}
            Buscar
          </Button>
          {hasFilters ? (
            <Button
              type="button"
              variant="ghost"
              className="h-9"
              onClick={clearFilters}
              disabled={isPending}
            >
              <X aria-hidden="true" />
              Limpiar
            </Button>
          ) : null}
        </div>
      </div>
    </form>
  );
}
