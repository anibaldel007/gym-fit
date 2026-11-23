import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  AlarmClock,
  ArrowRight,
  CalendarDays,
  CircleCheck,
  CircleSlash,
  ScanLine,
  Users,
  UserRoundCheck,
  UserRoundX,
  Wallet,
} from "lucide-react";

import { MembersGrowthChart } from "@/components/dashboard/members-growth-chart";
import { RevenueChart } from "@/components/dashboard/revenue-chart";
import { StatCard } from "@/components/dashboard/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime, formatISODate } from "@/lib/utils/date";
import { formatCurrencyBs, formatTime } from "@/lib/utils/format";
import { getDashboardData } from "@/services/dashboard";
import {
  ACCESS_METHOD_LABELS,
  toAccessDecision,
  toAccessMethod,
  toPaymentMethod,
  toPaymentStatus,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/types/domain";

export const instant = false;

export const metadata: Metadata = {
  title: "Panel",
  description: "Resumen operativo del gimnasio en tiempo real.",
};

export default async function DashboardPage() {
  await connection();
  const [user, data] = await Promise.all([requireUser(), getDashboardData()]);
  const { stats } = data;
  const firstName = user.fullName.split(/\s+/)[0] ?? user.fullName;

  const todayLabel = new Intl.DateTimeFormat("es-BO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: data.timezone,
  }).format(new Date());

  const maxPlanMembers = Math.max(
    1,
    ...data.planDistribution.map((plan) => plan.members),
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Hola, ${firstName}`}
        description={`Resumen de ${data.gymName} · ${todayLabel}. Todos los indicadores se calculan con datos reales de Supabase.`}
      >
        <Button asChild>
          <Link href="/dashboard/members">
            <Users aria-hidden="true" />
            Ver miembros
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard/memberships">Membresías</Link>
        </Button>
      </PageHeader>

      <section aria-label="Indicadores principales">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Miembros registrados"
            value={stats.totalMembers}
            hint="Total histórico del gimnasio"
            icon={Users}
          />
          <StatCard
            label="Miembros activos"
            value={stats.activeMembers}
            hint="Habilitados para operar"
            icon={UserRoundCheck}
            tone="info"
          />
          <StatCard
            label="Membresías vencidas"
            value={stats.expiredMemberships}
            hint="Requieren renovación"
            icon={UserRoundX}
            tone="danger"
          />
          <StatCard
            label="Por vencer"
            value={stats.expiringSoon}
            hint="Vencen en los próximos 7 días"
            icon={AlarmClock}
            tone="warning"
          />
          <StatCard
            label="Ingresos del mes"
            value={formatCurrencyBs(stats.monthRevenue)}
            hint="Solo pagos confirmados"
            icon={Wallet}
          />
          <StatCard
            label="Ingresos de hoy"
            value={formatCurrencyBs(stats.todayRevenue)}
            hint="Caja del día"
            icon={Wallet}
            tone="info"
          />
          <StatCard
            label="Clases para hoy"
            value={stats.classesToday}
            hint="Sesiones programadas"
            icon={CalendarDays}
            tone="neutral"
          />
          <StatCard
            label="Accesos registrados hoy"
            value={stats.accessToday}
            hint="Ingresos permitidos y denegados"
            icon={ScanLine}
            tone="neutral"
          />
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Evolución de miembros</CardTitle>
            <CardDescription>
              Total acumulado por mes en los últimos 6 meses.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MembersGrowthChart data={data.membersGrowth} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Distribución de membresías</CardTitle>
            <CardDescription>
              Miembros con suscripción vigente hoy.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.planDistribution.length === 0 ? (
              <div className="grid h-64 place-items-center rounded-lg border border-dashed border-border bg-muted/20 px-6 text-center">
                <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
                  Sin suscripciones vigentes todavía. La distribución se
                  completará al asignar membresías con pagos confirmados.
                </p>
              </div>
            ) : (
              <ul className="space-y-3.5">
                {data.planDistribution.map((plan) => (
                  <li key={plan.name}>
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="truncate font-medium">{plan.name}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {plan.members}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-brand"
                        style={{
                          width: `${Math.round(
                            (plan.members / maxPlanMembers) * 100,
                          )}%`,
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Ingresos mensuales</CardTitle>
            <CardDescription>
              Suma de pagos confirmados por mes (Bs).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <RevenueChart data={data.revenueByMonth} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Próximas clases</CardTitle>
            <CardDescription>Sesiones programadas desde hoy.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.upcomingSessions.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border bg-muted/20 px-3 py-8 text-center text-xs leading-relaxed text-muted-foreground">
                No hay clases programadas. El calendario de clases se habilita
                en la Etapa 4.
              </p>
            ) : (
              data.upcomingSessions.map((session) => (
                <div
                  key={session.id}
                  className="rounded-lg border border-border bg-muted/30 px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold">
                      {session.className}
                    </p>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {formatISODate(session.sessionDate)} ·{" "}
                      {formatTime(session.startTime)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {session.instructor} · {session.capacity} cupos
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Últimos miembros</CardTitle>
            <CardDescription>
              Registros más recientes del gimnasio.
            </CardDescription>
            <CardAction>
              <Button asChild variant="ghost" size="sm">
                <Link href="/dashboard/members">
                  Ver todos
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {data.recentMembers.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Todavía no se registraron miembros.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {data.recentMembers.map((member) => (
                  <li key={member.id}>
                    <Link
                      href={`/dashboard/members/${member.id}`}
                      className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted/50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {member.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          CI {member.ci}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatISODate(member.createdAt.slice(0, 10))}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Próximos vencimientos</CardTitle>
            <CardDescription>
              Membresías vigentes que vencen primero.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.upcomingExpirations.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No hay membresías por vencer.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {data.upcomingExpirations.map((item) => (
                  <li
                    key={`${item.memberId}-${item.endDate}`}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/dashboard/members/${item.memberId}`}
                        className="truncate text-sm font-medium hover:text-brand hover:underline"
                      >
                        {item.memberName}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {item.planName}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <Badge
                        variant={
                          item.daysLeft <= 2 ? "destructive" : "secondary"
                        }
                        className="font-medium"
                      >
                        {item.daysLeft === 0
                          ? "Vence hoy"
                          : `En ${item.daysLeft} día${item.daysLeft === 1 ? "" : "s"}`}
                      </Badge>
                      <p className="mt-1 text-[0.7rem] text-muted-foreground">
                        {formatISODate(item.endDate)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Últimos pagos</CardTitle>
            <CardDescription>
              Movimientos de caja registrados manualmente.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.recentPayments.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Sin pagos registrados. El módulo de pagos llega en la Etapa 5.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {data.recentPayments.map((payment) => (
                  <li
                    key={payment.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {payment.memberName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {payment.concept} ·{" "}
                        {PAYMENT_METHOD_LABELS[toPaymentMethod(payment.method)]}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold tabular-nums">
                        {formatCurrencyBs(payment.amount)}
                      </p>
                      <Badge
                        variant={
                          toPaymentStatus(payment.status) === "paid"
                            ? "default"
                            : "secondary"
                        }
                        className="mt-1 text-[0.65rem]"
                      >
                        {PAYMENT_STATUS_LABELS[toPaymentStatus(payment.status)]}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Últimos accesos</CardTitle>
            <CardDescription>
              Intentos de ingreso verificados en recepción.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.recentAccess.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Sin intentos de acceso. El control por dictado de CI llega en la
                Etapa 6.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {data.recentAccess.map((log) => {
                  const decision = toAccessDecision(log.decision);
                  return (
                    <li
                      key={log.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {decision === "allowed" ? (
                          <CircleCheck
                            className="size-4 shrink-0 text-brand"
                            aria-hidden="true"
                          />
                        ) : (
                          <CircleSlash
                            className="size-4 shrink-0 text-danger"
                            aria-hidden="true"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {log.memberName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {ACCESS_METHOD_LABELS[toAccessMethod(log.method)]}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatDateTime(log.checkedAt, data.timezone)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
