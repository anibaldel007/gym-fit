import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";

import { PrintButton } from "@/components/payments/print-button";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime, formatISODate } from "@/lib/utils/date";
import { formatCurrencyBs } from "@/lib/utils/format";
import { paymentIdSchema } from "@/lib/validations/payment";
import { getPaymentReceipt } from "@/services/payments";
import { PAYMENT_METHOD_LABELS } from "@/types/domain";

export const instant = false;

export const metadata: Metadata = {
  title: "Comprobante de pago",
  description:
    "Comprobante imprimible de un pago manual registrado en Fit IA.",
};

type PaymentReceiptPageProps = {
  params: Promise<{ id: string }>;
};

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
        {label}
      </dt>
      <dd className="mt-0.5 text-sm font-medium text-neutral-900">{value}</dd>
    </div>
  );
}

export default async function PaymentReceiptPage({
  params,
}: PaymentReceiptPageProps) {
  await connection();
  await requireUser();

  const { id } = await params;
  const parsed = paymentIdSchema.safeParse(id);

  if (!parsed.success) {
    notFound();
  }

  const receipt = await getPaymentReceipt(parsed.data);

  if (!receipt) {
    notFound();
  }

  const isPending = receipt.status === "pending";
  const hasPeriod = Boolean(receipt.startDate && receipt.endDate);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 print:max-w-none print:px-0 print:py-0">
      <div className="mb-5 flex items-center justify-between gap-3 print:hidden">
        <Button asChild variant="outline" size="sm">
          <Link href="/dashboard/payments">
            <ArrowLeft aria-hidden="true" />
            Volver a pagos
          </Link>
        </Button>
        <PrintButton />
      </div>

      <article className="relative overflow-hidden rounded-xl border border-neutral-200 bg-white p-6 text-neutral-900 sm:p-10 print:rounded-none print:border-0 print:p-0">
        {isPending ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
          >
            <span className="-rotate-30 text-7xl font-black tracking-[0.15em] text-red-600/15 uppercase select-none sm:text-8xl">
              PENDIENTE
            </span>
          </div>
        ) : null}

        <header className="relative flex flex-wrap items-start justify-between gap-6 border-b border-neutral-200 pb-6">
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-[0.2em] text-emerald-600 uppercase">
              Fit IA
            </p>
            <h1 className="mt-1 text-2xl font-extrabold">
              {receipt.gym.name}
            </h1>
            <div className="mt-2 space-y-0.5 text-xs text-neutral-600">
              {receipt.gym.address ? <p>{receipt.gym.address}</p> : null}
              {receipt.gym.phone || receipt.gym.email ? (
                <p>
                  {[receipt.gym.phone, receipt.gym.email]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ) : null}
            </div>
          </div>

          <div className="text-right">
            <p className="text-xs font-semibold tracking-widest text-neutral-500 uppercase">
              Comprobante de pago
            </p>
            <p className="mt-1 text-3xl font-extrabold tabular-nums">
              #{receipt.receiptNumber}
            </p>
            <p
              className={
                isPending
                  ? "mt-1 text-xs font-bold tracking-wide text-amber-600 uppercase"
                  : "mt-1 text-xs font-bold tracking-wide text-emerald-600 uppercase"
              }
            >
              {isPending ? "Pendiente" : "Pagado"}
            </p>
          </div>
        </header>

        {isPending ? (
          <p className="relative mt-4 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-center text-xs font-bold tracking-wide text-red-700 uppercase">
            No válido como comprobante
          </p>
        ) : null}

        <section className="relative mt-6 grid gap-6 sm:grid-cols-2">
          <div>
            <h2 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
              Miembro
            </h2>
            <p className="mt-1 text-base font-semibold">
              {receipt.memberName}
            </p>
            <p className="font-mono text-sm text-neutral-600">
              CI {receipt.memberCi}
            </p>
          </div>

          <dl className="grid gap-3 sm:text-right">
            <Field
              label="Fecha del pago"
              value={formatISODate(receipt.paymentDate)}
            />
            <Field
              label="Método"
              value={PAYMENT_METHOD_LABELS[receipt.method]}
            />
            <Field
              label="Registrado por"
              value={receipt.registeredByName ?? "—"}
            />
            {receipt.paidAt ? (
              <Field
                label="Confirmado"
                value={formatDateTime(receipt.paidAt, receipt.gym.timezone)}
              />
            ) : null}
          </dl>
        </section>

        <section className="relative mt-6 overflow-hidden rounded-lg border border-neutral-200">
          <table className="w-full text-sm">
            <thead className="bg-neutral-100 text-left text-xs tracking-wide text-neutral-600 uppercase">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Concepto</th>
                <th className="px-4 py-2.5 font-semibold">Detalle</th>
                <th className="px-4 py-2.5 text-right font-semibold">
                  Importe
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-neutral-200 align-top">
                <td className="px-4 py-3 font-medium">{receipt.concept}</td>
                <td className="px-4 py-3 text-neutral-600">
                  {receipt.planName ? <p>Plan: {receipt.planName}</p> : null}
                  {hasPeriod ? (
                    <p>
                      Período: {formatISODate(receipt.startDate)} –{" "}
                      {formatISODate(receipt.endDate)}
                      {isPending ? " (estimado)" : ""}
                    </p>
                  ) : null}
                  {!receipt.planName && !hasPeriod ? <p>—</p> : null}
                </td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">
                  {formatCurrencyBs(receipt.amount)}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="border-t border-neutral-200 bg-neutral-50">
                <td
                  colSpan={2}
                  className="px-4 py-3 text-right text-xs font-semibold tracking-wide text-neutral-600 uppercase"
                >
                  Total
                </td>
                <td className="px-4 py-3 text-right text-lg font-extrabold tabular-nums">
                  {formatCurrencyBs(receipt.amount)}
                </td>
              </tr>
            </tfoot>
          </table>
        </section>

        {receipt.notes ? (
          <section className="relative mt-6">
            <h2 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
              Notas
            </h2>
            <p className="mt-1 text-sm whitespace-pre-line text-neutral-700">
              {receipt.notes}
            </p>
          </section>
        ) : null}

        <footer className="relative mt-8 border-t border-neutral-200 pt-4 text-xs text-neutral-500">
          <p>Gracias por su preferencia.</p>
          <p className="mt-1">
            Comprobante generado por Fit IA · Zona horaria{" "}
            {receipt.gym.timezone}
          </p>
        </footer>
      </article>
    </div>
  );
}
