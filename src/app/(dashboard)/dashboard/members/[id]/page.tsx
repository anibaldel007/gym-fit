import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowLeft,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  IdCard,
  Mail,
  Phone,
  ReceiptText,
  ScanLine,
  Wallet,
} from "lucide-react";
import { z } from "zod";

import { MemberEditButton } from "@/components/members/member-edit-button";
import {
  MembershipBadge,
  MemberStatusBadge,
} from "@/components/members/member-status-badge";
import { PaymentCreateButton } from "@/components/payments/payment-create-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime, formatISODate, todayISO } from "@/lib/utils/date";
import { formatCurrencyBs, getInitials } from "@/lib/utils/format";
import { getGymConfig } from "@/services/gym-config";
import { getMemberProfile } from "@/services/members";
import { getActivePlanOptions } from "@/services/payments";
import {
  ACCESS_METHOD_LABELS,
  BOOKING_STATUS_LABELS,
  isMembershipWithinRange,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  toAccessDecision,
  toAccessMethod,
  toBookingStatus,
  toPaymentMethod,
  toPaymentStatus,
} from "@/types/domain";

export const instant = false;

export const metadata: Metadata = {
  title: "Perfil del miembro",
  description: "Datos, membresías, pagos y accesos de un miembro.",
};

type MemberProfilePageProps = {
  params: Promise<{ id: string }>;
};

function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Mail;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon
        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium break-words">{value}</p>
      </div>
    </div>
  );
}

export default async function MemberProfilePage({
  params,
}: MemberProfilePageProps) {
  await connection();
  await requireUser();
  const { id } = await params;

  if (!z.uuid().safeParse(id).success) {
    notFound();
  }

  const [profile, config, plans] = await Promise.all([
    getMemberProfile(id),
    getGymConfig(),
    getActivePlanOptions(),
  ]);

  if (!profile) {
    notFound();
  }

  const timezone = config?.timezone ?? "America/La_Paz";
  const today = todayISO(timezone);
  const paidTotal = profile.payments
    .filter((payment) => toPaymentStatus(payment.status) === "paid")
    .reduce((sum, payment) => sum + payment.amount, 0);

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/dashboard/members">
          <ArrowLeft aria-hidden="true" />
          Volver a miembros
        </Link>
      </Button>

      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            {profile.member.profile_image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.member.profile_image}
                alt={`Foto de ${profile.member.name}`}
                className="size-16 rounded-full object-cover ring-2 ring-border"
              />
            ) : (
              <span className="grid size-16 shrink-0 place-items-center rounded-full bg-brand/10 text-lg font-extrabold text-brand ring-2 ring-brand/15">
                {getInitials(profile.member.name)}
              </span>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-extrabold">{profile.member.name}</h1>
                <MemberStatusBadge
                  status={
                    profile.member.status === "inactive" ? "inactive" : "active"
                  }
                />
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                <IdCard className="size-4" aria-hidden="true" />
                CI {profile.member.ci}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Miembro desde{" "}
                {formatDateTime(profile.member.created_at, timezone)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PaymentCreateButton
              plans={plans}
              member={{
                id: profile.member.id,
                name: profile.member.name,
                ci: profile.member.ci,
              }}
            />

            <MemberEditButton
              member={{
                id: profile.member.id,
                name: profile.member.name,
                ci: profile.member.ci,
                phone: profile.member.phone,
                email: profile.member.email,
                profileImage: profile.member.profile_image,
                status:
                  profile.member.status === "inactive" ? "inactive" : "active",
              }}
            />
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Contacto</CardTitle>
            <CardDescription>Datos registrados del miembro.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <DetailRow
              icon={Phone}
              label="Teléfono"
              value={profile.member.phone ?? "No registrado"}
            />
            <DetailRow
              icon={Mail}
              label="Correo electrónico"
              value={profile.member.email ?? "No registrado"}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Membresía actual</CardTitle>
            <CardDescription>Estado verificado con las fechas.</CardDescription>
          </CardHeader>
          <CardContent>
            {profile.currentMembership ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">
                    {profile.currentMembership.planName}
                  </p>
                  <MembershipBadge
                    status={profile.currentMembership.status}
                    isCurrent={profile.currentMembership.isCurrent}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-muted/50 p-2">
                    <p className="text-muted-foreground">Inicio</p>
                    <p className="mt-0.5 font-medium">
                      {formatISODate(profile.currentMembership.startDate)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-2">
                    <p className="text-muted-foreground">Vence</p>
                    <p className="mt-0.5 font-medium">
                      {formatISODate(profile.currentMembership.endDate)}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-muted-foreground">
                Sin membresía registrada. Las membresías se asignan al registrar
                un pago y confirmarlo.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Resumen</CardTitle>
            <CardDescription>Actividad acumulada del miembro.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Membresías</span>
              <span className="font-semibold tabular-nums">
                {profile.subscriptions.length}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Pagos registrados</span>
              <span className="font-semibold tabular-nums">
                {profile.payments.length}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Total pagado</span>
              <span className="font-semibold tabular-nums">
                {formatCurrencyBs(paidTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Accesos</span>
              <span className="font-semibold tabular-nums">
                {profile.accessLogs.length}
              </span>
            </div>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarRange className="size-4 text-brand" aria-hidden="true" />
            Historial de membresías
          </CardTitle>
          <CardDescription>
            Todas las suscripciones registradas, de la más reciente a la más
            antigua.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {profile.subscriptions.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              Sin membresías registradas.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Plan</TableHead>
                  <TableHead>Inicio</TableHead>
                  <TableHead>Vence</TableHead>
                  <TableHead>Precio</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {profile.subscriptions.map((subscription) => (
                  <TableRow key={subscription.id}>
                    <TableCell className="font-medium">
                      {subscription.planName}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatISODate(subscription.startDate)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatISODate(subscription.endDate)}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatCurrencyBs(subscription.price)}
                    </TableCell>
                    <TableCell>
                      <MembershipBadge
                        status={subscription.status}
                        isCurrent={
                          subscription.status === "active" &&
                          isMembershipWithinRange(
                            subscription.startDate,
                            subscription.endDate,
                            today,
                          )
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="size-4 text-brand" aria-hidden="true" />
              Historial de pagos
            </CardTitle>
            <CardDescription>Últimos 20 movimientos.</CardDescription>
          </CardHeader>
          <CardContent>
            {profile.payments.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                Sin pagos registrados.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Concepto</TableHead>
                    <TableHead>Monto</TableHead>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>
                      <span className="sr-only">Comprobante</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {profile.payments.map((payment) => (
                    <TableRow key={payment.id}>
                      <TableCell className="max-w-40 truncate font-medium">
                        {payment.concept}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {formatCurrencyBs(payment.amount)}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatISODate(payment.paymentDate)}
                        <span className="block text-[0.7rem]">
                          {PAYMENT_METHOD_LABELS[toPaymentMethod(payment.method)]}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            toPaymentStatus(payment.status) === "paid"
                              ? "default"
                              : "secondary"
                          }
                        >
                          {PAYMENT_STATUS_LABELS[toPaymentStatus(payment.status)]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant="ghost" size="sm">
                          <Link
                            href={`/print/payments/${payment.id}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <ReceiptText aria-hidden="true" />
                            Comprobante
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ScanLine className="size-4 text-brand" aria-hidden="true" />
              Historial de accesos
            </CardTitle>
            <CardDescription>Últimos 20 intentos de ingreso.</CardDescription>
          </CardHeader>
          <CardContent>
            {profile.accessLogs.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                Sin intentos de acceso registrados.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha y hora</TableHead>
                    <TableHead>Resultado</TableHead>
                    <TableHead>Método</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {profile.accessLogs.map((log) => {
                    const decision = toAccessDecision(log.decision);
                    return (
                      <TableRow key={log.id}>
                        <TableCell className="text-muted-foreground">
                          {formatDateTime(log.checkedAt, timezone)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              decision === "allowed" ? "default" : "destructive"
                            }
                          >
                            {decision === "allowed" ? "Permitido" : "Denegado"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {ACCESS_METHOD_LABELS[toAccessMethod(log.method)]}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="size-4 text-brand" aria-hidden="true" />
            Reservas de clases
          </CardTitle>
          <CardDescription>
            Últimas 20 reservas del miembro en sesiones concretas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {profile.bookings.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              Sin reservas registradas. El módulo de clases llega en la Etapa 4.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Clase</TableHead>
                  <TableHead>Instructor</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Hora</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {profile.bookings.map((booking) => (
                  <TableRow key={booking.id}>
                    <TableCell className="font-medium">
                      {booking.className}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {booking.instructor}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatISODate(booking.sessionDate)}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {booking.startTime.slice(0, 5)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {BOOKING_STATUS_LABELS[toBookingStatus(booking.status)]}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <p className="flex items-center gap-1.5 pb-2 text-xs text-muted-foreground">
        <CalendarDays className="size-3.5" aria-hidden="true" />
        Zona horaria del gimnasio: {timezone}
      </p>
    </div>
  );
}
