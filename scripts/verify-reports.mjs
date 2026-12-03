#!/usr/bin/env node
/**
 * Verificación de los 11 reportes y del CSV (SPEC 05).
 *
 * Crea fixtures reales con `service_role`, consulta las filas como lo hace el
 * servicio, ejecuta los agregadores puros y el serializador CSV, comprueba las
 * definiciones de la spec y elimina todo lo creado.
 *
 * No necesita una cuenta admin: los agregadores y el serializador son funciones
 * puras. La autorización de la página y del Route Handler se verifica aparte.
 *
 * Uso:
 *   npm run verify:reports
 *   npm run verify:reports -- --keep
 *
 * Requiere NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en .env o
 * .env.local. La clave de servicio nunca sale de este proceso de Node.
 */
import { existsSync } from "node:fs";

import { createClient } from "@supabase/supabase-js";

import {
  aggregateActiveMembers,
  aggregateBookings,
  aggregateClassAttendance,
  aggregateCompletedClasses,
  aggregateDeniedAccess,
  aggregateExpiredMemberships,
  aggregateGymEntries,
  aggregatePaymentsByMethod,
  aggregateRegisteredMembers,
  aggregateRenewals,
  aggregateRevenue,
} from "../src/lib/reports/aggregate.ts";
import { serializeReportCsv } from "../src/lib/reports/csv.ts";

for (const file of [".env", ".env.local"]) {
  if (existsSync(file)) {
    process.loadEnvFile(file);
  }
}

const results = [];

function parseArgs(argv) {
  const values = {};

  for (const arg of argv) {
    if (arg === "--keep") {
      values.keep = "true";
    }

    if (arg === "--help" || arg === "-h") {
      values.help = "true";
    }
  }

  return values;
}

function report(id, label, status, detail = "") {
  results.push({ id, label, status, detail });

  const icon =
    status === "PASS" ? "✔" : status === "FAIL" ? "✖" : status === "SKIP" ? "○" : "·";

  console.log(`${icon} ${id.padEnd(5)} ${label}${detail ? ` — ${detail}` : ""}`);

  if (status === "FAIL") {
    process.exitCode = 1;
  }
}

function check(id, label, condition, detail = "") {
  report(id, label, condition ? "PASS" : "FAIL", detail);
}

function todayInZone(timeZone) {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/La_Paz",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }
}

function addDaysISO(isoDate, days) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

function requireEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;

  if (!url) {
    throw new Error(
      "Falta NEXT_PUBLIC_SUPABASE_URL. Configúrala en .env o .env.local.",
    );
  }

  if (!serviceKey) {
    throw new Error(
      "Falta SUPABASE_SERVICE_ROLE_KEY. Es necesaria para crear y limpiar los fixtures.",
    );
  }

  return { url: url.replace(/\/$/, ""), serviceKey };
}

function firstEmbed(value) {
  if (!value) {
    return null;
  }

  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function metric(body, label) {
  return body.metrics.find((entry) => entry.label === label)?.value ?? "";
}

function rowsOf(body) {
  return body.table.rows;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help === "true") {
    console.log(`
Fit IA — Verificación de reportes y CSV (spec 05)

  npm run verify:reports
  npm run verify:reports -- --keep

Variables:
  NEXT_PUBLIC_SUPABASE_URL        URL del proyecto.
  SUPABASE_SERVICE_ROLE_KEY       Clave de servicio (solo en este proceso).

Argumentos:
  --keep                          No borra los fixtures al terminar.

El script crea dos planes, diez miembros, suscripciones, pagos, una clase con
cuatro sesiones, reservas y registros de acceso; ejecuta los agregadores y el
serializador CSV; y al final elimina todo salvo con --keep.
`);
    return;
  }

  const { url, serviceKey } = requireEnv();
  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: config, error: configError } = await admin
    .from("gym_config")
    .select("timezone")
    .limit(1)
    .maybeSingle();

  if (configError) {
    throw new Error(`No se pudo leer gym_config: ${configError.message}`);
  }

  const timeZone = config?.timezone ?? "America/La_Paz";
  const today = todayInZone(timeZone);
  const from = addDaysISO(today, -29);

  const boundsCache = new Map();

  async function bounds(date) {
    if (!boundsCache.has(date)) {
      const { data, error } = await admin.rpc("gym_day_bounds", {
        p_date: date,
      });

      if (error || !data?.[0]) {
        throw new Error(
          `No se pudo calcular gym_day_bounds(${date}): ${error?.message ?? "sin fila"}`,
        );
      }

      boundsCache.set(date, data[0]);
    }

    return boundsCache.get(date);
  }

  async function instantAt(date, hour = 9) {
    const day = await bounds(date);
    return new Date(Date.parse(day.start_at) + hour * 3_600_000).toISOString();
  }

  const [fromBounds, toBounds] = await Promise.all([bounds(from), bounds(today)]);
  const context = {
    from,
    to: today,
    today,
    timezone: timeZone,
    rangeStart: fromBounds.start_at,
    rangeEnd: toBounds.end_at,
  };

  const runId = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)
    .toString(36)
    .padStart(3, "0")}`;
  const ciBase = String(Date.now()).slice(-6);
  const fixtures = {
    memberIds: [],
    membershipIds: [],
    subscriptionIds: [],
    classIds: [],
    sessionIds: [],
    bookingIds: [],
    accessLogIds: [],
  };

  async function insertRow(table, payload, bucket) {
    const { data, error } = await admin
      .from(table)
      .insert(payload)
      .select("id")
      .single();

    if (error || !data) {
      throw new Error(`No se pudo crear ${table}: ${error?.message ?? "sin id"}`);
    }

    if (bucket) {
      bucket.push(data.id);
    }

    return data.id;
  }

  console.log("\nFit IA — Verificación de reportes y CSV (spec 05)\n");
  console.log(`Proyecto: ${url}`);
  console.log(`Zona:     ${timeZone}`);
  console.log(`Hoy:      ${today}`);
  console.log(`Rango:    ${from} → ${today}\n`);

  try {
    const planActive = await insertRow(
      "memberships",
      {
        name: `Plan activo ${runId}`,
        price: 100,
        duration_days: 30,
        benefits: [],
        is_active: true,
      },
      fixtures.membershipIds,
    );
    const planInactive = await insertRow(
      "memberships",
      {
        name: `Plan inactivo ${runId}`,
        price: 100,
        duration_days: 30,
        benefits: [],
        is_active: false,
      },
      fixtures.membershipIds,
    );

    const memberSpecs = [
      ["Vigente", "active", -5],
      ["PlanInactivo", "active", -6],
      ["SinSub", "active", -7],
      ["Vencida", "active", -8],
      ["Cancelada", "active", -9],
      ["Pendiente", "active", -10],
      ["Renovacion", "active", -11],
      ["Inicial", "active", -12],
      ["Inactivo", "inactive", -13],
      ["Fuera", "active", -45],
    ];
    const members = {};

    for (let index = 0; index < memberSpecs.length; index += 1) {
      const [key, status, offset] = memberSpecs[index];
      const ci = `${ciBase}${String(index + 1).padStart(2, "0")}`;
      const id = await insertRow(
        "members",
        {
          name: `Reporte ${key} ${runId}`,
          ci,
          phone: `7${String(index + 1).padStart(7, "0")}`,
          email: `${key.toLowerCase()}-${runId}@example.com`,
          status,
          created_at: await instantAt(addDaysISO(today, offset), 9),
        },
        fixtures.memberIds,
      );

      members[key] = { id, ci, name: `Reporte ${key} ${runId}` };
    }

    const subscriptions = [
      {
        key: "Vigente",
        membershipId: planActive,
        start: addDaysISO(today, -10),
        end: addDaysISO(today, 10),
        status: "active",
        created: -10,
      },
      {
        key: "PlanInactivo",
        membershipId: planInactive,
        start: addDaysISO(today, -10),
        end: addDaysISO(today, 10),
        status: "active",
        created: -8,
      },
      {
        key: "Vencida",
        membershipId: planActive,
        start: addDaysISO(today, -33),
        end: addDaysISO(today, -3),
        status: "active",
        created: -33,
      },
      {
        key: "Cancelada",
        membershipId: planActive,
        start: addDaysISO(today, -30),
        end: addDaysISO(today, -2),
        status: "cancelled",
        created: -30,
      },
      {
        key: "Pendiente",
        membershipId: planActive,
        start: addDaysISO(today, -20),
        end: addDaysISO(today, -1),
        status: "pending",
        created: -20,
      },
      {
        key: "RenovacionOld",
        membershipId: planActive,
        start: addDaysISO(today, -40),
        end: addDaysISO(today, -11),
        status: "expired",
        created: -40,
        memberKey: "Renovacion",
      },
      {
        key: "RenovacionNew",
        membershipId: planActive,
        start: addDaysISO(today, -10),
        end: addDaysISO(today, 10),
        status: "active",
        created: -4,
        memberKey: "Renovacion",
        price: 120,
      },
      {
        key: "Inicial",
        membershipId: planActive,
        start: addDaysISO(today, -3),
        end: addDaysISO(today, 27),
        status: "active",
        created: -3,
      },
    ];

    for (const subscription of subscriptions) {
      const memberKey = subscription.memberKey ?? subscription.key;

      await insertRow(
        "member_memberships",
        {
          member_id: members[memberKey].id,
          membership_id: subscription.membershipId,
          start_date: subscription.start,
          end_date: subscription.end,
          price_at_purchase: subscription.price ?? 100,
          status: subscription.status,
          created_at: await instantAt(
            addDaysISO(today, subscription.created),
            9,
          ),
        },
        fixtures.subscriptionIds,
      );
    }

    const paymentSpecs = [
      ["Vigente", 100, "cash", "paid", -3],
      ["SinSub", 200, "transfer", "paid", -2],
      ["Inactivo", 50, "pos", "paid", -1],
      ["PlanInactivo", 999, "cash", "pending", -1],
    ];

    for (const [memberKey, amount, method, status, offset] of paymentSpecs) {
      const paymentDate = addDaysISO(today, offset);

      await insertRow("payments", {
        member_id: members[memberKey].id,
        amount,
        concept: `Pago ${memberKey} ${runId}`,
        payment_date: paymentDate,
        method,
        status,
        paid_at: status === "paid" ? await instantAt(paymentDate, 12) : null,
      });
    }

    const classId = await insertRow(
      "classes",
      {
        name: `Clase reportes ${runId}`,
        instructor: "Verificación automática",
        duration_minutes: 45,
        is_active: true,
      },
      fixtures.classIds,
    );

    const sessionSpecs = [
      ["completed", -4, "10:00:00"],
      ["scheduled", -3, "11:00:00"],
      ["cancelled", -2, "12:00:00"],
      ["future", 2, "10:00:00"],
    ];
    const sessions = {};

    for (const [key, offset, time] of sessionSpecs) {
      sessions[key] = await insertRow(
        "class_sessions",
        {
          class_id: classId,
          session_date: addDaysISO(today, offset),
          start_time: time,
          capacity: 4,
          status: key === "future" ? "scheduled" : key,
        },
        fixtures.sessionIds,
      );
    }

    const bookingSpecs = [
      ["completed", "Vigente", "attended"],
      ["completed", "SinSub", "confirmed"],
      ["completed", "Inactivo", "cancelled"],
      ["scheduled", "PlanInactivo", "confirmed"],
      ["cancelled", "Vencida", "confirmed"],
      ["future", "Pendiente", "confirmed"],
    ];

    for (const [sessionKey, memberKey, status] of bookingSpecs) {
      await insertRow(
        "bookings",
        {
          member_id: members[memberKey].id,
          class_session_id: sessions[sessionKey],
          status,
        },
        fixtures.bookingIds,
      );
    }

    const accessSpecs = [
      ["Vigente", "allowed", "allowed", "manual", -2, 9],
      ["Vigente", "allowed", "allowed", "voice", -1, 9],
      ["SinSub", "allowed", "allowed", "manual", -1, 10],
      [null, "allowed", "allowed", "voice", -3, 11],
      ["Inactivo", "denied", "membership_expired", "manual", -2, 9],
      ["PlanInactivo", "denied", "no_membership", "voice", -1, 9],
      [null, "denied", "ci_not_found", "manual", -1, 10],
    ];

    for (const [
      memberKey,
      decision,
      reason,
      method,
      offset,
      hour,
    ] of accessSpecs) {
      await insertRow(
        "access_logs",
        {
          member_id: memberKey ? members[memberKey].id : null,
          decision,
          reason,
          method,
          checked_at: await instantAt(addDaysISO(today, offset), hour),
        },
        fixtures.accessLogIds,
      );
    }

    async function selectByIds(table, columns, ids) {
      if (ids.length === 0) {
        return [];
      }

      const { data, error } = await admin.from(table).select(columns).in("id", ids);

      if (error) {
        throw new Error(`No se pudo leer ${table}: ${error.message}`);
      }

      return data ?? [];
    }

    const memberRows = await selectByIds(
      "members",
      "id, name, ci, phone, email, status, created_at",
      fixtures.memberIds,
    );
    const membershipRows = await selectByIds(
      "member_memberships",
      "id, member_id, start_date, end_date, status, price_at_purchase, created_at, members ( name, ci, status ), memberships ( name, is_active )",
      fixtures.subscriptionIds,
    );
    const { data: paymentRows, error: paymentRowsError } = await admin
      .from("payments")
      .select(
        "id, concept, amount, payment_date, method, status, receipt_number, members ( name, ci ), gym_users ( full_name )",
      )
      .in("member_id", fixtures.memberIds);

    if (paymentRowsError) {
      throw new Error(`No se pudieron leer los pagos: ${paymentRowsError.message}`);
    }
    const sessionRows = await selectByIds(
      "class_sessions",
      "id, class_id, session_date, start_time, capacity, status, classes ( name, instructor ), bookings ( status )",
      fixtures.sessionIds,
    );
    const bookingRows = await selectByIds(
      "bookings",
      "id, status, members ( name, ci ), class_sessions!inner ( session_date, start_time, classes ( name, instructor ) )",
      fixtures.bookingIds,
    );
    const accessRows = await selectByIds(
      "access_logs",
      "id, member_id, decision, reason, method, checked_at, members ( name, ci ), gym_users ( full_name )",
      fixtures.accessLogIds,
    );

    const activeMemberRows = membershipRows.map((row) => {
      const member = firstEmbed(row.members);
      const plan = firstEmbed(row.memberships);

      return {
        member_id: row.member_id,
        member_name: member?.name ?? "Miembro eliminado",
        member_ci: member?.ci ?? "—",
        member_status: member?.status ?? "inactive",
        membership_name: plan?.name ?? null,
        plan_is_active: plan?.is_active ?? null,
        start_date: row.start_date,
        end_date: row.end_date,
      };
    });
    const expiredRows = membershipRows.map((row) => {
      const member = firstEmbed(row.members);
      const plan = firstEmbed(row.memberships);

      return {
        member_id: row.member_id,
        member_name: member?.name ?? "Miembro eliminado",
        member_ci: member?.ci ?? "—",
        membership_name: plan?.name ?? null,
        start_date: row.start_date,
        end_date: row.end_date,
        status: row.status,
      };
    });
    const renewalRows = membershipRows.map((row) => {
      const member = firstEmbed(row.members);
      const plan = firstEmbed(row.memberships);

      return {
        id: row.id,
        member_id: row.member_id,
        member_name: member?.name ?? "Miembro eliminado",
        member_ci: member?.ci ?? "—",
        membership_name: plan?.name ?? null,
        created_at: row.created_at,
        start_date: row.start_date,
        end_date: row.end_date,
        price_at_purchase: Number(row.price_at_purchase),
      };
    });
    const revenueRows = paymentRows.map((row) => {
      const member = firstEmbed(row.members);
      const user = firstEmbed(row.gym_users);

      return {
        id: row.id,
        member_name: member?.name ?? "Miembro eliminado",
        member_ci: member?.ci ?? "—",
        concept: row.concept,
        amount: Number(row.amount),
        payment_date: row.payment_date,
        method: row.method,
        status: row.status,
        receipt_number: row.receipt_number,
        user_name: user?.full_name ?? null,
      };
    });
    const methodRows = revenueRows.map((row) => ({
      amount: row.amount,
      payment_date: row.payment_date,
      method: row.method,
      status: row.status,
    }));
    const completedRows = sessionRows.map((row) => {
      const gymClass = firstEmbed(row.classes);

      return {
        id: row.id,
        session_date: row.session_date,
        start_time: row.start_time,
        capacity: row.capacity,
        status: row.status,
        class_name: gymClass?.name ?? null,
        instructor: gymClass?.instructor ?? null,
        bookings: row.bookings ?? [],
      };
    });
    const attendanceRows = sessionRows.map((row) => {
      const gymClass = firstEmbed(row.classes);

      return {
        session_id: row.id,
        class_id: row.class_id,
        class_name: gymClass?.name ?? null,
        instructor: gymClass?.instructor ?? null,
        session_date: row.session_date,
        status: row.status,
        bookings: row.bookings ?? [],
      };
    });
    const bookingReportRows = [];

    for (const row of bookingRows) {
      const session = firstEmbed(row.class_sessions);

      if (!session) {
        continue;
      }

      const member = firstEmbed(row.members);
      const gymClass = firstEmbed(session.classes);

      bookingReportRows.push({
        member_name: member?.name ?? "Miembro eliminado",
        member_ci: member?.ci ?? "—",
        class_name: gymClass?.name ?? null,
        instructor: gymClass?.instructor ?? null,
        session_date: session.session_date,
        start_time: session.start_time,
        status: row.status,
      });
    }

    const accessBase = accessRows.map((row) => {
      const member = firstEmbed(row.members);
      const user = firstEmbed(row.gym_users);

      return {
        member_id: row.member_id,
        member_name: member?.name ?? null,
        member_ci: member?.ci ?? null,
        decision: row.decision,
        reason: row.reason ?? "",
        method: row.method,
        checked_at: row.checked_at,
        user_name: user?.full_name ?? null,
      };
    });

    const registered = aggregateRegisteredMembers(memberRows, context);
    const activeMembers = aggregateActiveMembers(activeMemberRows, context);
    const expired = aggregateExpiredMemberships(expiredRows, context);
    const renewals = aggregateRenewals(renewalRows, context);
    const revenue = aggregateRevenue(revenueRows, context);
    const byMethod = aggregatePaymentsByMethod(methodRows, context);
    const completedClasses = aggregateCompletedClasses(completedRows, context);
    const bookingsReport = aggregateBookings(bookingReportRows, context);
    const attendance = aggregateClassAttendance(attendanceRows, context);
    const gymEntries = aggregateGymEntries(accessBase, context);
    const denied = aggregateDeniedAccess(accessBase, context);

    // Reporte 1: solo altas dentro del rango; serie diaria o mensual.
    check(
      "R01",
      "Altas del rango",
      rowsOf(registered).length === 9 &&
        metric(registered, "Altas del período") === "9" &&
        metric(registered, "Miembros activos") === "8" &&
        metric(registered, "Miembros inactivos") === "1",
      `${metric(registered, "Altas del período")} altas, ` +
        `${metric(registered, "Miembros activos")} activos`,
    );
    check(
      "R02",
      "Serie diaria con rango de 30 días",
      (registered.series ?? []).length === 30 &&
        (registered.series ?? []).every((point) =>
          /^\d{4}-\d{2}-\d{2}$/.test(point.bucket),
        ),
      `${(registered.series ?? []).length} buckets`,
    );
    const monthly = aggregateRegisteredMembers(memberRows, {
      ...context,
      from: addDaysISO(today, -60),
      rangeStart: (await bounds(addDaysISO(today, -60))).start_at,
    });
    check(
      "R03",
      "Serie mensual con rango de 61 días",
      (monthly.series ?? []).length === 3 &&
        (monthly.series ?? []).every((point) =>
          /^\d{4}-\d{2}$/.test(point.bucket),
        ),
      `${(monthly.series ?? []).length} buckets: ${(monthly.series ?? [])
        .map((point) => point.bucket)
        .join(", ")}`,
    );

    // Reporte 2: fotografía al final del rango.
    check(
      "R04",
      "Miembros activos al día final",
      rowsOf(activeMembers).length === 3,
      `${rowsOf(activeMembers).length} filas`,
    );
    const activeNames = rowsOf(activeMembers).map((row) => row.member);
    check(
      "R05",
      "Excluye plan desactivado y miembro sin suscripción",
      !activeNames.some((name) => name.includes("PlanInactivo")) &&
        !activeNames.some((name) => name.includes("SinSub")),
      activeNames.join(" | "),
    );
    check(
      "R06",
      "Distribución por plan del reporte 2",
      (activeMembers.distribution ?? []).reduce(
        (total, slice) => total + slice.value,
        0,
      ) === 3,
    );

    // Reporte 3: vencimientos por end_date, sin depender de expire_stale.
    check(
      "R07",
      "Vencimientos del rango (active + expired)",
      rowsOf(expired).length === 2 &&
        rowsOf(expired).some((row) => row.member.includes("Vencida")) &&
        rowsOf(expired).some((row) => row.member.includes("Renovacion")),
      `${rowsOf(expired).length} filas`,
    );
    check(
      "R08",
      "Excluye canceladas y pendientes",
      !rowsOf(expired).some(
        (row) =>
          row.member.includes("Cancelada") || row.member.includes("Pendiente"),
      ),
    );

    // Reporte 4: solo la segunda membresía cuenta como renovación.
    check(
      "R09",
      "Renovación con membresía anterior",
      rowsOf(renewals).length === 1 &&
        rowsOf(renewals)[0]?.member.includes("Renovacion") &&
        rowsOf(renewals)[0]?.amount === 120,
      `${rowsOf(renewals).length} renovación(es)`,
    );
    check(
      "R10",
      "El alta inicial no cuenta como renovación",
      !rowsOf(renewals).some((row) => row.member.includes("Inicial")),
    );

    // Reporte 5: solo pagos pagados.
    check(
      "R11",
      "Ingresos: total, cantidad y ticket de pagos pagados",
      metric(revenue, "Total cobrado") === "350,00 Bs" &&
        metric(revenue, "Cantidad de pagos") === "3" &&
        metric(revenue, "Ticket promedio") === "116,67 Bs",
      `${metric(revenue, "Total cobrado")} / ${metric(revenue, "Cantidad de pagos")}`,
    );
    check(
      "R12",
      "Un pago pendiente no suma ni aparece",
      rowsOf(revenue).length === 3 &&
        !rowsOf(revenue).some((row) => Number(row.amount) === 999),
    );
    check(
      "R13",
      "Serie de ingresos con formato de moneda",
      revenue.seriesFormat === "currency" &&
        (revenue.series ?? []).reduce(
          (total, point) => total + point.value,
          0,
        ) === 350,
    );

    // Reporte 6: distribución por método.
    const methodRowsReport = rowsOf(byMethod);
    const methodTotal = methodRowsReport.reduce(
      (total, row) => total + Number(row.total),
      0,
    );
    const shareTotal = methodRowsReport.reduce(
      (total, row) => total + Number(row.share),
      0,
    );
    check(
      "R14",
      "Pagos por método suman el total del reporte 5",
      methodTotal === 350 && metric(byMethod, "Total cobrado") === "350,00 Bs",
      `${methodTotal} Bs`,
    );
    const shares = methodRowsReport.map((row) => Number(row.share));
    check(
      "R15",
      "Porcentajes de método suman 100 %",
      Math.abs(shareTotal - 100) <= 0.1 && shares.length === 3,
      shares.map((share) => share.toFixed(1)).join(" + "),
    );

    // Reporte 7: solo sesiones completed.
    check(
      "R16",
      "Solo sesiones completadas",
      rowsOf(completedClasses).length === 1 &&
        rowsOf(completedClasses)[0]?.className.includes("Clase reportes"),
      `${rowsOf(completedClasses).length} sesión(es)`,
    );
    check(
      "R17",
      "Reservas y asistencia de la sesión completada",
      rowsOf(completedClasses)[0]?.bookings === 2 &&
        rowsOf(completedClasses)[0]?.attended === 1,
      `reservas=${rowsOf(completedClasses)[0]?.bookings}, asistieron=${rowsOf(completedClasses)[0]?.attended}`,
    );

    // Reporte 8: reservas de sesiones del rango en cualquier estado.
    check(
      "R18",
      "Reservas del rango por estado",
      rowsOf(bookingsReport).length === 5 &&
        metric(bookingsReport, "Confirmadas") === "3" &&
        metric(bookingsReport, "Canceladas") === "1" &&
        metric(bookingsReport, "Asistieron") === "1",
      `${rowsOf(bookingsReport).length} reservas`,
    );
    check(
      "R19",
      "La reserva cancelada aparece y la sesión futura no",
      rowsOf(bookingsReport).some((row) => row.status === "Cancelada") &&
        !rowsOf(bookingsReport).some(
          (row) => row.date === addDaysISO(today, 2),
        ),
    );

    // Reporte 9: sesiones no canceladas y ya ocurridas.
    const attendanceRow = rowsOf(attendance)[0];
    check(
      "R20",
      "Sesiones no canceladas y no futuras",
      rowsOf(attendance).length === 1 &&
        attendanceRow?.sessions === 2 &&
        attendanceRow?.bookings === 3 &&
        attendanceRow?.attended === 1,
      `${rowsOf(attendance).length} clase(s), ${attendanceRow?.sessions} sesiones`,
    );
    check(
      "R21",
      "Tasa de asistencia = attended / (attended + confirmed)",
      Math.abs(Number(attendanceRow?.rate) - 33.333333) < 0.01,
      `${attendanceRow?.rate} %`,
    );

    // Reporte 10: ingresos permitidos y ranking.
    check(
      "R22",
      "Total de ingresos permitidos del rango",
      metric(gymEntries, "Ingresos al gimnasio") === "4" &&
        rowsOf(gymEntries).length === 4,
      `${metric(gymEntries, "Ingresos al gimnasio")} ingresos`,
    );
    check(
      "R23",
      "Día con más ingresos y promedio diario",
      metric(gymEntries, "Día con más ingresos") ===
        addDaysISO(today, -1).split("-").reverse().join("/") &&
        metric(gymEntries, "Promedio diario") === "0,1",
      `${metric(gymEntries, "Día con más ingresos")} / ${metric(gymEntries, "Promedio diario")}`,
    );
    check(
      "R24",
      "Ranking top con un máximo de 10 miembros ordenado por ingresos",
      (gymEntries.ranking?.rows ?? []).length === 2 &&
        (gymEntries.ranking?.rows ?? [])[0]?.entries === 2 &&
        (gymEntries.ranking?.rows ?? [])[0]?.member.includes("Vigente"),
      (gymEntries.ranking?.rows ?? [])
        .map((row) => `${row.member}:${row.entries}`)
        .join(", "),
    );

    // Reporte 11: denegados por motivo.
    check(
      "R25",
      "Total de denegados y miembros afectados",
      metric(denied, "Intentos denegados") === "3" &&
        metric(denied, "Miembros afectados") === "2",
      `${metric(denied, "Intentos denegados")} intentos, ${metric(denied, "Miembros afectados")} miembros`,
    );
    check(
      "R26",
      "El desglose por motivo suma el total",
      (denied.distribution ?? []).reduce(
        (total, slice) => total + slice.value,
        0,
      ) === 3,
    );
    check(
      "R27",
      "already_checked_in no aparece",
      !rowsOf(denied).some((row) =>
        String(row.reason).includes("ya se registró"),
      ) &&
        !(denied.distribution ?? []).some((slice) =>
          slice.label.includes("ya se registró"),
        ),
    );

    // CI enmascarado en los reportes de accesos (10 y 11).
    const fullCis = Object.values(members).map((member) => member.ci);
    const accessTables = [...rowsOf(gymEntries), ...(gymEntries.ranking?.rows ?? []), ...rowsOf(denied)];
    const unmasked = accessTables.filter(
      (row) => row.ci !== "—" && fullCis.includes(String(row.ci)),
    );
    check(
      "R28",
      "Ningún reporte de accesos expone el CI completo",
      unmasked.length === 0,
      `${accessTables.length} celdas de CI revisadas`,
    );
    const maskedVigente = rowsOf(gymEntries).find((row) =>
      row.member.includes("Vigente"),
    );
    check(
      "R29",
      "El CI enmascarado conserva solo los últimos 3 dígitos",
      String(maskedVigente?.ci).endsWith(members.Vigente.ci.slice(-3)) &&
        String(maskedVigente?.ci).includes("•"),
      String(maskedVigente?.ci),
    );

    // CSV del reporte 5: BOM, separador, fechas y montos.
    const csv = serializeReportCsv(
      revenue.table.columns,
      revenue.table.rows,
      timeZone,
    );
    const csvLines = csv.replace(/^\uFEFF/, "").split("\r\n");
    check(
      "C01",
      "CSV con BOM UTF-8 y fin de línea CRLF",
      csv.charCodeAt(0) === 0xfeff && csv.endsWith("\r\n"),
    );
    check(
      "C02",
      "CSV con encabezados en español y separador ;",
      csvLines[0] ===
        "Fecha;Miembro;CI;Concepto;Método;Comprobante;Monto;Registrado por",
      csvLines[0] ?? "",
    );
    check(
      "C03",
      "CSV incluye todas las filas del reporte",
      csvLines.filter((line) => line.length > 0).length ===
        revenue.table.rows.length + 1,
      `${csvLines.length - 1} filas`,
    );
    check(
      "C04",
      "CSV con fecha dd/mm/aaaa y monto con coma decimal",
      csvLines.some((line) => line.includes("100,00")) &&
        csvLines.slice(1).every(
          (line) => line.length === 0 || /^\d{2}\/\d{2}\/\d{4};/.test(line),
        ),
    );

    const trickyCsv = serializeReportCsv(
      [
        { key: "name", label: "Nombre" },
        { key: "note", label: "Nota" },
        { key: "quote", label: "Comillas" },
        { key: "line", label: "Línea" },
        { key: "amount", label: "Monto", format: "currency" },
        { key: "date", label: "Fecha", format: "date" },
        { key: "pct", label: "Porcentaje", format: "percent" },
      ],
      [
        {
          name: "=SUM(A1:A2)",
          note: "a;b",
          quote: 'dijo "hola"',
          line: "linea1\nlinea2",
          amount: 1234.5,
          date: "2026-12-03",
          pct: 33.333,
        },
      ],
      timeZone,
    );
    check(
      "C05",
      "Celdas con ;, comillas o salto de línea entre comillas",
      trickyCsv.includes('"a;b"') &&
        trickyCsv.includes('"dijo ""hola"""') &&
        trickyCsv.includes('"linea1\nlinea2"'),
    );
    check(
      "C06",
      "Un valor que empieza con = se prefija con apóstrofo",
      trickyCsv.includes("'=SUM(A1:A2)") &&
        !trickyCsv.includes(";=SUM(A1:A2)"),
    );
    check(
      "C07",
      "Formato de fecha, monto y porcentaje en el CSV",
      trickyCsv.includes("1234,50") &&
        trickyCsv.includes("03/12/2026") &&
        trickyCsv.includes("33,3 %"),
    );
  } finally {
    if (args.keep === "true") {
      console.log("\nFixtures conservados (--keep):");
      console.log(`  Miembros:    ${fixtures.memberIds.join(", ") || "-"}`);
      console.log(`  Planes:      ${fixtures.membershipIds.join(", ") || "-"}`);
      console.log(`  Clases:      ${fixtures.classIds.join(", ") || "-"}`);
      console.log(`  Sesiones:    ${fixtures.sessionIds.join(", ") || "-"}`);
    } else {
      const errors = [];

      async function remove(table, column, ids, label) {
        if (ids.length === 0) {
          return;
        }

        const { error } = await admin
          .from(table)
          .delete()
          .in(column, ids);

        if (error) {
          errors.push(`${label}: ${error.message}`);
        }
      }

      await remove("access_logs", "id", fixtures.accessLogIds, "accesos");
      await remove("bookings", "id", fixtures.bookingIds, "reservas");
      await remove("class_sessions", "id", fixtures.sessionIds, "sesiones");
      await remove("classes", "id", fixtures.classIds, "clases");
      await remove("payments", "member_id", fixtures.memberIds, "pagos");
      await remove(
        "member_memberships",
        "member_id",
        fixtures.memberIds,
        "suscripciones",
      );
      await remove("members", "id", fixtures.memberIds, "miembros");
      await remove("memberships", "id", fixtures.membershipIds, "planes");

      const leftovers = [
        ["access_logs", "id", fixtures.accessLogIds, "accesos"],
        ["bookings", "id", fixtures.bookingIds, "reservas"],
        ["class_sessions", "id", fixtures.sessionIds, "sesiones"],
        ["classes", "id", fixtures.classIds, "clases"],
        ["payments", "member_id", fixtures.memberIds, "pagos"],
        [
          "member_memberships",
          "member_id",
          fixtures.memberIds,
          "suscripciones",
        ],
        ["members", "id", fixtures.memberIds, "miembros"],
        ["memberships", "id", fixtures.membershipIds, "planes"],
      ];

      for (const [table, column, ids, label] of leftovers) {
        if (ids.length === 0) {
          continue;
        }

        const { count, error } = await admin
          .from(table)
          .select("id", { count: "exact", head: true })
          .in(column, ids);

        if (error) {
          errors.push(`${label} (comprobación): ${error.message}`);
        } else if ((count ?? 0) > 0) {
          errors.push(`${label}: quedan ${count} fila(s)`);
        }
      }

      if (errors.length > 0) {
        console.error(`\n✖ No se pudieron eliminar todos los fixtures: ${errors.join("; ")}\n`);
        process.exitCode = 1;
      } else {
        console.log("\n✔ Fixtures eliminados.");
      }
    }
  }

  const failed = results.filter((entry) => entry.status === "FAIL").length;
  const passed = results.filter((entry) => entry.status === "PASS").length;

  console.log(
    `\nResultado: ${passed} PASS, ${failed} FAIL, ${results.length} comprobaciones.\n`,
  );

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(
    `\n✖ ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
