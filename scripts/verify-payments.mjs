#!/usr/bin/env node
/**
 * Verificación end-to-end del módulo de pagos manuales y renovaciones (spec 02).
 *
 * Ejercita contra la base real los criterios que la verificación estática no
 * puede demostrar: contrato de las RPC, transaccionalidad, idempotencia bajo
 * concurrencia, encadenado de períodos, rechazos de rol y escrituras directas.
 *
 * Uso:
 *   VERIFY_ADMIN_EMAIL=admin@fitia.bo VERIFY_ADMIN_PASSWORD=... \
 *     npm run verify:payments
 *
 * Opcional (criterio del rol recepcionista):
 *   VERIFY_RECEPTIONIST_EMAIL=recepcion@fitia.bo VERIFY_RECEPTIONIST_PASSWORD=...
 *
 * Requiere NEXT_PUBLIC_SUPABASE_URL, la clave pública
 * (NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY o NEXT_PUBLIC_SUPABASE_ANON_KEY) y
 * SUPABASE_SERVICE_ROLE_KEY. La clave de servicio solo se usa en este proceso
 * de Node para preparar y limpiar los datos de prueba; las RPC se ejecutan con
 * el token del usuario que inicia sesión.
 *
 * Los criterios que dependen de la interfaz (tarjetas, diálogo, comprobante
 * impreso) se listan como MANUAL: este script no abre un navegador.
 */
import { existsSync } from "node:fs";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";

import { createClient } from "@supabase/supabase-js";

for (const file of [".env", ".env.local"]) {
  if (existsSync(file)) {
    process.loadEnvFile(file);
  }
}

const PLAN_PRICE = 150;
const PLAN_DURATION_DAYS = 30;
const CONCURRENT_CONFIRMATIONS = 5;
const DEFAULT_BASE_URL = "http://localhost:3000";
const RPC_TIMEOUT_MS = 30_000;

const results = [];

function parseArgs(argv) {
  const values = {};

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (
      arg === "--email" ||
      arg === "--password" ||
      arg === "--receptionist-email" ||
      arg === "--receptionist-password" ||
      arg === "--base-url"
    ) {
      values[arg.slice(2)] = argv[index + 1];
      index += 1;
      continue;
    }

    if (arg === "--keep") {
      values.keep = "true";
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      values.help = "true";
    }
  }

  return values;
}

async function askText(question) {
  const rl = createInterface({ input: stdin, output: stdout });

  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

function askHidden(question) {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY) {
      reject(
        new Error(
          "No hay terminal interactiva para ocultar la contraseña. Define VERIFY_ADMIN_PASSWORD y vuelve a ejecutar el script.",
        ),
      );
      return;
    }

    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    let value = "";

    function cleanup() {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener("data", onData);
      stdout.write("\n");
    }

    function onData(chunk) {
      for (const char of chunk) {
        if (char === "\u0003") {
          cleanup();
          process.exit(130);
        }

        if (char === "\r" || char === "\n") {
          cleanup();
          resolve(value);
          return;
        }

        if (char === "\u007f" || char === "\b") {
          value = value.slice(0, -1);
          continue;
        }

        value += char;
      }
    }

    stdin.on("data", onData);
  });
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
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

function getPublicKey() {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

function requireEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = getPublicKey();
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;

  if (!url) {
    throw new Error(
      "Falta NEXT_PUBLIC_SUPABASE_URL. Configúrala en .env o .env.local.",
    );
  }

  if (!publicKey) {
    throw new Error(
      "Falta NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (o NEXT_PUBLIC_SUPABASE_ANON_KEY).",
    );
  }

  if (!serviceKey) {
    throw new Error(
      "Falta SUPABASE_SERVICE_ROLE_KEY. Es necesaria para crear y limpiar los datos de prueba.",
    );
  }

  return { url: url.replace(/\/$/, ""), publicKey, serviceKey };
}

function report(id, label, status, detail = "") {
  results.push({ id, label, status, detail });

  const icon =
    status === "PASS"
      ? "✔"
      : status === "FAIL"
        ? "✖"
        : status === "SKIP"
          ? "○"
          : "·";

  console.log(
    `${icon} ${id.padEnd(5)} ${label}${detail ? ` — ${detail}` : ""}`,
  );

  if (status === "FAIL") {
    process.exitCode = 1;
  }
}

function expectOutcome(id, label, result, expected) {
  const got = result.row?.outcome ?? result.error ?? "sin_respuesta";

  if (result.ok && got === expected) {
    report(id, label, "PASS", `outcome=${got}`);
    return;
  }

  const suffix = result.status ? ` (HTTP ${result.status})` : "";
  const error = result.error ? ` ${result.error}` : "";
  report(
    id,
    label,
    "FAIL",
    `esperado ${expected}, obtenido ${got}${suffix}${error}`,
  );
}

function expectPrivilegeDenied(id, label, result) {
  const denied =
    !result.ok && /insufficient_privilege|permission denied/i.test(result.raw);

  report(
    id,
    label,
    denied ? "PASS" : "FAIL",
    denied
      ? "rechazado"
      : `HTTP ${result.status} ${result.error ?? "sin error"}`.trim(),
  );
}

async function expectDenied(id, label, builder) {
  const { error } = await builder;

  if (error) {
    report(
      id,
      label,
      "PASS",
      `rechazado (${error.code ?? "sin código"})`,
    );
    return;
  }

  report(id, label, "FAIL", "la escritura directa fue aceptada");
}

async function callRpc({ url, publicKey, accessToken, fn, body }) {
  const response = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: publicKey,
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
  });

  const text = await response.text();
  let payload = null;

  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  const row = Array.isArray(payload) ? payload[0] : payload;

  return {
    ok: response.ok,
    status: response.status,
    row,
    raw: text,
    error: response.ok ? null : (payload?.message ?? text.slice(0, 300)),
  };
}

async function login(url, publicKey, email, password) {
  const client = createClient(url, publicKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.session) {
    throw new Error(
      `No se pudo iniciar sesión como ${email}: ${error?.message ?? "sin sesión"}`,
    );
  }

  return {
    client,
    accessToken: data.session.access_token,
    userId: data.user.id,
  };
}

async function readRole(admin, userId) {
  const { data, error } = await admin
    .from("gym_users")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`No se pudo leer el rol del usuario: ${error.message}`);
  }

  return data?.role ?? null;
}

async function paymentRow(admin, paymentId) {
  const { data, error } = await admin
    .from("payments")
    .select(
      "id, status, amount, concept, payment_date, method, notes, paid_at, receipt_number, member_membership_id",
    )
    .eq("id", paymentId)
    .maybeSingle();

  if (error) {
    throw new Error(`No se pudo leer el pago: ${error.message}`);
  }

  return data;
}

async function subscriptionsOf(admin, memberId) {
  const { data, error } = await admin
    .from("member_memberships")
    .select("id, status, start_date, end_date, membership_id, price_at_purchase")
    .eq("member_id", memberId)
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(`No se pudieron leer las suscripciones: ${error.message}`);
  }

  return data ?? [];
}

function sameDate(value, expected) {
  return (value ?? "").slice(0, 10) === expected;
}

async function cleanup(admin, fixtures) {
  const errors = [];

  if (fixtures.memberIds.length > 0) {
    const { error: paymentsError } = await admin
      .from("payments")
      .delete()
      .in("member_id", fixtures.memberIds);

    if (paymentsError) {
      errors.push(`pagos: ${paymentsError.message}`);
    }

    const { error: subscriptionsError } = await admin
      .from("member_memberships")
      .delete()
      .in("member_id", fixtures.memberIds);

    if (subscriptionsError) {
      errors.push(`suscripciones: ${subscriptionsError.message}`);
    }

    const { error: membersError } = await admin
      .from("members")
      .delete()
      .in("id", fixtures.memberIds);

    if (membersError) {
      errors.push(`miembros: ${membersError.message}`);
    }
  }

  if (fixtures.sessionIds.length > 0) {
    const { error: bookingsError } = await admin
      .from("bookings")
      .delete()
      .in("class_session_id", fixtures.sessionIds);

    if (bookingsError) {
      errors.push(`reservas: ${bookingsError.message}`);
    }

    const { error: sessionsError } = await admin
      .from("class_sessions")
      .delete()
      .in("id", fixtures.sessionIds);

    if (sessionsError) {
      errors.push(`sesiones: ${sessionsError.message}`);
    }
  }

  if (fixtures.classIds.length > 0) {
    const { error } = await admin
      .from("classes")
      .delete()
      .in("id", fixtures.classIds);

    if (error) {
      errors.push(`clases: ${error.message}`);
    }
  }

  if (fixtures.membershipIds.length > 0) {
    const { error } = await admin
      .from("memberships")
      .delete()
      .in("id", fixtures.membershipIds);

    if (error) {
      errors.push(`planes: ${error.message}`);
    }
  }

  return errors;
}

async function createPlan(admin, fixtures, name, isActive) {
  const { data, error } = await admin
    .from("memberships")
    .insert({
      name,
      price: PLAN_PRICE,
      duration_days: PLAN_DURATION_DAYS,
      benefits: [],
      is_active: isActive,
    })
    .select("id, name, price, duration_days")
    .single();

  if (error) {
    throw new Error(`No se pudo crear el plan: ${error.message}`);
  }

  fixtures.membershipIds.push(data.id);
  return data;
}

async function createMember(admin, fixtures, name, ci, status = "active") {
  const { data, error } = await admin
    .from("members")
    .insert({ name, ci, status })
    .select("id, name, ci")
    .single();

  if (error) {
    throw new Error(`No se pudo crear el miembro: ${error.message}`);
  }

  fixtures.memberIds.push(data.id);
  return data;
}

async function createSubscription(
  admin,
  fixtures,
  memberId,
  membershipId,
  startDate,
  endDate,
  status = "active",
) {
  const { data, error } = await admin
    .from("member_memberships")
    .insert({
      member_id: memberId,
      membership_id: membershipId,
      start_date: startDate,
      end_date: endDate,
      price_at_purchase: PLAN_PRICE,
      status,
    })
    .select("id")
    .single();

  if (error) {
    throw new Error(`No se pudo crear la suscripción: ${error.message}`);
  }

  return data.id;
}

async function createClassAndSession(admin, fixtures, runId, sessionDate) {
  const { data: gymClass, error: classError } = await admin
    .from("classes")
    .insert({
      name: `Clase pagos ${runId}`,
      instructor: "Verificación automática",
      duration_minutes: 45,
      is_active: true,
    })
    .select("id")
    .single();

  if (classError) {
    throw new Error(`No se pudo crear la clase: ${classError.message}`);
  }

  fixtures.classIds.push(gymClass.id);

  const { data: session, error: sessionError } = await admin
    .from("class_sessions")
    .insert({
      class_id: gymClass.id,
      session_date: sessionDate,
      start_time: "10:00:00",
      capacity: 4,
      status: "scheduled",
    })
    .select("id")
    .single();

  if (sessionError) {
    throw new Error(`No se pudo crear la sesión: ${sessionError.message}`);
  }

  fixtures.sessionIds.push(session.id);
  return session.id;
}

async function verify(context) {
  const {
    url,
    publicKey,
    admin,
    adminClient,
    accessToken,
    fixtures,
    today,
    args,
  } = context;

  const runId = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)
    .toString(36)
    .padStart(3, "0")}`;

  const planActive = await createPlan(admin, fixtures, `Plan pagos ${runId}`, true);
  const planInactive = await createPlan(
    admin,
    fixtures,
    `Plan inactivo pagos ${runId}`,
    false,
  );
  const planToDeactivate = await createPlan(
    admin,
    fixtures,
    `Plan a desactivar ${runId}`,
    true,
  );

  const sessionId = await createClassAndSession(
    admin,
    fixtures,
    runId,
    addDaysISO(today, 1),
  );

  const memberPaid = await createMember(admin, fixtures, `Pagado ${runId}`, `P${runId}1`);
  const memberPending = await createMember(
    admin,
    fixtures,
    `Pendiente ${runId}`,
    `P${runId}2`,
  );
  const memberChained = await createMember(
    admin,
    fixtures,
    `Vigente ${runId}`,
    `P${runId}3`,
  );
  const memberExpired = await createMember(
    admin,
    fixtures,
    `Vencido ${runId}`,
    `P${runId}4`,
  );
  const memberInactive = await createMember(
    admin,
    fixtures,
    `Inactivo ${runId}`,
    `P${runId}5`,
    "inactive",
  );
  const memberConcurrent = await createMember(
    admin,
    fixtures,
    `Concurrente ${runId}`,
    `P${runId}6`,
  );
  const memberDeactivatedPlan = await createMember(
    admin,
    fixtures,
    `Plan off ${runId}`,
    `P${runId}7`,
  );
  const memberReception = await createMember(
    admin,
    fixtures,
    `Recepción ${runId}`,
    `P${runId}8`,
  );

  const chainedOldStart = addDaysISO(today, -10);
  const chainedOldEnd = addDaysISO(today, 20);
  const chainedOldSub = await createSubscription(
    admin,
    fixtures,
    memberChained.id,
    planActive.id,
    chainedOldStart,
    chainedOldEnd,
  );

  const expiredOldStart = addDaysISO(today, -40);
  const expiredOldEnd = addDaysISO(today, -5);
  const expiredOldSub = await createSubscription(
    admin,
    fixtures,
    memberExpired.id,
    planActive.id,
    expiredOldStart,
    expiredOldEnd,
  );

  const rpc = (fn, body, token = accessToken) =>
    callRpc({ url, publicKey, accessToken: token, fn, body });

  const concept = `Mensualidad ${runId}`;
  const confirmedAmounts = [];

  // ---------------------------------------------------------------------------
  // C1 · Alta de un pago pagado
  // ---------------------------------------------------------------------------
  const paidRegister = await rpc("register_payment", {
    p_member_id: memberPaid.id,
    p_membership_id: planActive.id,
    p_amount: PLAN_PRICE,
    p_concept: concept,
    p_payment_date: today,
    p_method: "cash",
    p_status: "paid",
    p_notes: null,
  });
  expectOutcome("C1a", "Registrar un pago pagado devuelve registered", paidRegister, "registered");

  const paidPaymentId = paidRegister.row?.payment_id ?? null;
  const paidSubscriptionId = paidRegister.row?.member_membership_id ?? null;

  if (!paidPaymentId || !paidSubscriptionId) {
    report("C1b", "El pago pagado crea pago y suscripción", "FAIL", "sin ids en la respuesta");
  } else {
    const row = await paymentRow(admin, paidPaymentId);
    const subscriptions = await subscriptionsOf(admin, memberPaid.id);
    const subscription = subscriptions.find((item) => item.id === paidSubscriptionId);

    report(
      "C1b",
      "El pago queda paid con paid_at y receipt_number",
      row?.status === "paid" && row?.paid_at && Number(row?.receipt_number) > 0
        ? "PASS"
        : "FAIL",
      `status=${row?.status ?? "—"}, paid_at=${row?.paid_at ? "sí" : "no"}, receipt=${row?.receipt_number ?? "—"}`,
    );

    report(
      "C1c",
      "La suscripción queda active con el precio del plan",
      subscription?.status === "active" &&
        Number(subscription?.price_at_purchase) === PLAN_PRICE
        ? "PASS"
        : "FAIL",
      `status=${subscription?.status ?? "—"}, precio=${subscription?.price_at_purchase ?? "—"}`,
    );

    report(
      "C1d",
      "end_date = start_date + duration_days",
      sameDate(subscription?.start_date, today) &&
        sameDate(subscription?.end_date, addDaysISO(today, PLAN_DURATION_DAYS))
        ? "PASS"
        : "FAIL",
      `${subscription?.start_date ?? "—"} → ${subscription?.end_date ?? "—"}`,
    );

    confirmedAmounts.push(Number(row?.amount));
  }

  // ---------------------------------------------------------------------------
  // C2 · Alta de un pago pendiente
  // ---------------------------------------------------------------------------
  const pendingRegister = await rpc("register_payment", {
    p_member_id: memberPending.id,
    p_membership_id: planActive.id,
    p_amount: PLAN_PRICE,
    p_concept: concept,
    p_payment_date: today,
    p_method: "transfer",
    p_status: "pending",
    p_notes: "Pendiente de confirmación",
  });
  expectOutcome("C2a", "Registrar un pago pendiente devuelve registered", pendingRegister, "registered");

  const pendingPaymentId = pendingRegister.row?.payment_id ?? null;

  if (!pendingPaymentId) {
    report("C2b", "El pendiente no deja suscripciones activas", "FAIL", "sin id de pago");
  } else {
    const row = await paymentRow(admin, pendingPaymentId);
    const subscriptions = await subscriptionsOf(admin, memberPending.id);
    const pendingSub = subscriptions.find(
      (item) => item.id === row?.member_membership_id,
    );
    const activeCount = subscriptions.filter((item) => item.status === "active").length;

    report(
      "C2b",
      "El pago y la suscripción quedan pending",
      row?.status === "pending" &&
        row?.paid_at === null &&
        pendingSub?.status === "pending"
        ? "PASS"
        : "FAIL",
      `pago=${row?.status ?? "—"}, suscripción=${pendingSub?.status ?? "—"}`,
    );

    report(
      "C2c",
      "El miembro no tiene ninguna suscripción active",
      activeCount === 0 ? "PASS" : "FAIL",
      `activas=${activeCount}`,
    );
  }

  // ---------------------------------------------------------------------------
  // C3 · Un pendiente no habilita reservas
  // ---------------------------------------------------------------------------
  const pendingBooking = await rpc("book_class_session", {
    p_member_id: memberPending.id,
    p_class_session_id: sessionId,
  });
  expectOutcome(
    "C3",
    "book_class_session rechaza un pendiente con membership_invalid",
    pendingBooking,
    "membership_invalid",
  );

  // ---------------------------------------------------------------------------
  // C4 · Confirmación
  // ---------------------------------------------------------------------------
  const confirmPending = await rpc("confirm_payment_and_renew", {
    p_payment_id: pendingPaymentId,
  });
  expectOutcome("C4a", "Confirmar un pendiente devuelve confirmed", confirmPending, "confirmed");

  if (pendingPaymentId) {
    const row = await paymentRow(admin, pendingPaymentId);
    const subscriptions = await subscriptionsOf(admin, memberPending.id);
    const subscription = subscriptions.find(
      (item) => item.id === row?.member_membership_id,
    );

    report(
      "C4b",
      "Confirmar activa la membresía y completa paid_at",
      row?.status === "paid" &&
        row?.paid_at !== null &&
        subscription?.status === "active"
        ? "PASS"
        : "FAIL",
      `pago=${row?.status ?? "—"}, suscripción=${subscription?.status ?? "—"}`,
    );

    confirmedAmounts.push(Number(row?.amount));
  }

  // ---------------------------------------------------------------------------
  // C5 · Segunda confirmación
  // ---------------------------------------------------------------------------
  const beforeRepeat = await subscriptionsOf(admin, memberPending.id);
  const confirmAgain = await rpc("confirm_payment_and_renew", {
    p_payment_id: pendingPaymentId,
  });
  expectOutcome(
    "C5a",
    "Confirmar por segunda vez devuelve already_paid",
    confirmAgain,
    "already_paid",
  );

  const afterRepeat = await subscriptionsOf(admin, memberPending.id);
  report(
    "C5b",
    "La segunda confirmación no crea ni modifica suscripciones",
    beforeRepeat.length === afterRepeat.length &&
      beforeRepeat.every(
        (item, index) =>
          item.id === afterRepeat[index]?.id &&
          item.status === afterRepeat[index]?.status &&
          item.end_date === afterRepeat[index]?.end_date,
      )
      ? "PASS"
      : "FAIL",
    `antes=${beforeRepeat.length}, después=${afterRepeat.length}`,
  );

  // ---------------------------------------------------------------------------
  // C6 · Confirmaciones simultáneas
  // ---------------------------------------------------------------------------
  const concurrentRegister = await rpc("register_payment", {
    p_member_id: memberConcurrent.id,
    p_membership_id: planActive.id,
    p_amount: PLAN_PRICE,
    p_concept: concept,
    p_payment_date: today,
    p_method: "pos",
    p_status: "pending",
    p_notes: null,
  });

  const concurrentPaymentId = concurrentRegister.row?.payment_id ?? null;

  if (!concurrentPaymentId) {
    report("C6a", "Concurrencia: registro previo del pendiente", "FAIL", "sin id de pago");
    report("C6b", "Concurrencia: 1 confirmed y N-1 already_paid", "SKIP", "sin pago");
    report("C6c", "Concurrencia: una sola suscripción activa", "SKIP", "sin pago");
  } else {
    const responses = await Promise.all(
      Array.from({ length: CONCURRENT_CONFIRMATIONS }, () =>
        rpc("confirm_payment_and_renew", { p_payment_id: concurrentPaymentId }),
      ),
    );

    const confirmed = responses.filter(
      (response) => response.ok && response.row?.outcome === "confirmed",
    ).length;
    const alreadyPaid = responses.filter(
      (response) => response.ok && response.row?.outcome === "already_paid",
    ).length;
    const unexpected = responses.filter(
      (response) =>
        !response.ok ||
        !["confirmed", "already_paid"].includes(response.row?.outcome),
    );

    report(
      "C6a",
      `Concurrencia: ${CONCURRENT_CONFIRMATIONS} confirmaciones simultáneas`,
      confirmed === 1 && alreadyPaid === CONCURRENT_CONFIRMATIONS - 1
        ? "PASS"
        : "FAIL",
      `confirmed=${confirmed}, already_paid=${alreadyPaid}, inesperadas=${unexpected.length}`,
    );

    const concurrentSubscriptions = await subscriptionsOf(admin, memberConcurrent.id);
    const concurrentActive = concurrentSubscriptions.filter(
      (item) => item.status === "active",
    );

    report(
      "C6b",
      "Concurrencia: una sola suscripción activa y sin duplicados",
      concurrentSubscriptions.length === 1 && concurrentActive.length === 1
        ? "PASS"
        : "FAIL",
      `suscripciones=${concurrentSubscriptions.length}, activas=${concurrentActive.length}`,
    );

    const concurrentRow = await paymentRow(admin, concurrentPaymentId);

    if (concurrentRow?.status === "paid") {
      confirmedAmounts.push(Number(concurrentRow.amount));
    }
  }

  // ---------------------------------------------------------------------------
  // C7 · Encadenado con membresía vigente
  // ---------------------------------------------------------------------------
  const chainedRegister = await rpc("register_payment", {
    p_member_id: memberChained.id,
    p_membership_id: planActive.id,
    p_amount: PLAN_PRICE,
    p_concept: concept,
    p_payment_date: today,
    p_method: "cash",
    p_status: "pending",
    p_notes: null,
  });
  expectOutcome("C7a", "Alta de renovación con membresía vigente", chainedRegister, "registered");

  const expectedChainedStart = addDaysISO(chainedOldEnd, 1);

  report(
    "C7b",
    "La nueva empieza un día después del vencimiento vigente",
    sameDate(chainedRegister.row?.start_date, expectedChainedStart)
      ? "PASS"
      : "FAIL",
    `esperado=${expectedChainedStart}, obtenido=${chainedRegister.row?.start_date ?? "—"}`,
  );

  const chainedConfirm = await rpc("confirm_payment_and_renew", {
    p_payment_id: chainedRegister.row?.payment_id,
  });
  expectOutcome("C7c", "Confirmar la renovación encadenada", chainedConfirm, "confirmed");

  const chainedSubs = await subscriptionsOf(admin, memberChained.id);
  const chainedNew = chainedSubs.find(
    (item) => item.id === chainedRegister.row?.member_membership_id,
  );
  const chainedOld = chainedSubs.find((item) => item.id === chainedOldSub);

  report(
    "C7d",
    "La renovación conserva el historial previo",
    chainedOld?.status === "active" && chainedSubs.length === 2 ? "PASS" : "FAIL",
    `suscripciones=${chainedSubs.length}, anterior=${chainedOld?.status ?? "—"}`,
  );

  report(
    "C7e",
    "La renovación confirmada respeta el inicio encadenado",
    sameDate(chainedNew?.start_date, expectedChainedStart) &&
      sameDate(
        chainedNew?.end_date,
        addDaysISO(expectedChainedStart, PLAN_DURATION_DAYS),
      )
      ? "PASS"
      : "FAIL",
    `${chainedNew?.start_date ?? "—"} → ${chainedNew?.end_date ?? "—"}`,
  );

  const chainedRow = await paymentRow(admin, chainedRegister.row?.payment_id);

  if (chainedRow?.status === "paid") {
    confirmedAmounts.push(Number(chainedRow.amount));
  }

  // ---------------------------------------------------------------------------
  // C8 · Renovación de una membresía vencida
  // ---------------------------------------------------------------------------
  const expiredRegister = await rpc("register_payment", {
    p_member_id: memberExpired.id,
    p_membership_id: planActive.id,
    p_amount: PLAN_PRICE,
    p_concept: concept,
    p_payment_date: today,
    p_method: "cash",
    p_status: "pending",
    p_notes: null,
  });
  expectOutcome("C8a", "Alta de renovación con membresía vencida", expiredRegister, "registered");

  report(
    "C8b",
    "Si venció, la nueva empieza hoy",
    sameDate(expiredRegister.row?.start_date, today) ? "PASS" : "FAIL",
    `esperado=${today}, obtenido=${expiredRegister.row?.start_date ?? "—"}`,
  );

  const expiredSubsBeforeConfirm = await subscriptionsOf(admin, memberExpired.id);
  const expiredOld = expiredSubsBeforeConfirm.find(
    (item) => item.id === expiredOldSub,
  );

  report(
    "C8c",
    "La suscripción vencida pasa a expired sin borrarse",
    expiredOld?.status === "expired" ? "PASS" : "FAIL",
    `anterior=${expiredOld?.status ?? "—"}`,
  );

  const expiredConfirm = await rpc("confirm_payment_and_renew", {
    p_payment_id: expiredRegister.row?.payment_id,
  });
  expectOutcome("C8d", "Confirmar la renovación vencida", expiredConfirm, "confirmed");

  const expiredNew = (await subscriptionsOf(admin, memberExpired.id)).find(
    (item) => item.id === expiredRegister.row?.member_membership_id,
  );

  report(
    "C8e",
    "La renovación vencida termina en start + duration_days",
    sameDate(expiredNew?.start_date, today) &&
      sameDate(expiredNew?.end_date, addDaysISO(today, PLAN_DURATION_DAYS))
      ? "PASS"
      : "FAIL",
    `${expiredNew?.start_date ?? "—"} → ${expiredNew?.end_date ?? "—"}`,
  );

  const expiredRow = await paymentRow(admin, expiredRegister.row?.payment_id);

  if (expiredRow?.status === "paid") {
    confirmedAmounts.push(Number(expiredRow.amount));
  }

  // ---------------------------------------------------------------------------
  // C9 · Rechazos de negocio en el alta
  // ---------------------------------------------------------------------------
  const futureRegister = await rpc("register_payment", {
    p_member_id: memberPaid.id,
    p_membership_id: planActive.id,
    p_amount: PLAN_PRICE,
    p_concept: concept,
    p_payment_date: addDaysISO(today, 1),
    p_method: "cash",
    p_status: "paid",
    p_notes: null,
  });
  expectOutcome(
    "C9a",
    "Fecha futura devuelve payment_date_in_future",
    futureRegister,
    "payment_date_in_future",
  );

  const inactivePlanRegister = await rpc("register_payment", {
    p_member_id: memberPending.id,
    p_membership_id: planInactive.id,
    p_amount: PLAN_PRICE,
    p_concept: concept,
    p_payment_date: today,
    p_method: "cash",
    p_status: "paid",
    p_notes: null,
  });
  expectOutcome(
    "C9b",
    "Plan desactivado devuelve membership_inactive",
    inactivePlanRegister,
    "membership_inactive",
  );

  const inactiveMemberRegister = await rpc("register_payment", {
    p_member_id: memberInactive.id,
    p_membership_id: planActive.id,
    p_amount: PLAN_PRICE,
    p_concept: concept,
    p_payment_date: today,
    p_method: "cash",
    p_status: "paid",
    p_notes: null,
  });
  expectOutcome(
    "C9c",
    "Miembro inactivo devuelve member_inactive",
    inactiveMemberRegister,
    "member_inactive",
  );

  // ---------------------------------------------------------------------------
  // C10 · Confirmación con plan desactivado
  // ---------------------------------------------------------------------------
  const planOffRegister = await rpc("register_payment", {
    p_member_id: memberDeactivatedPlan.id,
    p_membership_id: planToDeactivate.id,
    p_amount: PLAN_PRICE,
    p_concept: concept,
    p_payment_date: today,
    p_method: "cash",
    p_status: "pending",
    p_notes: null,
  });
  expectOutcome("C10a", "Alta pendiente con plan activo", planOffRegister, "registered");

  const { error: deactivateError } = await admin
    .from("memberships")
    .update({ is_active: false })
    .eq("id", planToDeactivate.id);

  if (deactivateError) {
    throw new Error(`No se pudo desactivar el plan: ${deactivateError.message}`);
  }

  const planOffConfirm = await rpc("confirm_payment_and_renew", {
    p_payment_id: planOffRegister.row?.payment_id,
  });
  expectOutcome(
    "C10b",
    "Confirmar con plan desactivado devuelve membership_inactive",
    planOffConfirm,
    "membership_inactive",
  );

  const planOffRow = await paymentRow(admin, planOffRegister.row?.payment_id);
  const planOffSub = (await subscriptionsOf(admin, memberDeactivatedPlan.id)).find(
    (item) => item.id === planOffRegister.row?.member_membership_id,
  );

  report(
    "C10c",
    "El rechazo deja el pago y la suscripción pending",
    planOffRow?.status === "pending" && planOffSub?.status === "pending"
      ? "PASS"
      : "FAIL",
    `pago=${planOffRow?.status ?? "—"}, suscripción=${planOffSub?.status ?? "—"}`,
  );

  // ---------------------------------------------------------------------------
  // C11 · Un pago pagado es inmutable
  // ---------------------------------------------------------------------------
  if (paidPaymentId) {
    const updatePaid = await rpc("update_pending_payment", {
      p_payment_id: paidPaymentId,
      p_amount: 1,
      p_concept: "Intento de cambio",
      p_payment_date: today,
      p_method: "cash",
      p_notes: null,
    });
    expectOutcome(
      "C11a",
      "Editar un pago pagado devuelve not_pending",
      updatePaid,
      "not_pending",
    );

    const notesPaid = await rpc("set_paid_payment_notes", {
      p_payment_id: paidPaymentId,
      p_notes: `Nota verificada ${runId}`,
    });
    expectOutcome("C11b", "El admin sí puede editar las notas", notesPaid, "updated");

    const paidRow = await paymentRow(admin, paidPaymentId);
    report(
      "C11c",
      "Las notas del pago pagado persisten",
      paidRow?.notes === `Nota verificada ${runId}` ? "PASS" : "FAIL",
      `notes=${paidRow?.notes ?? "—"}`,
    );
  }

  // ---------------------------------------------------------------------------
  // C12 · Borrado de un pendiente (admin)
  // ---------------------------------------------------------------------------
  const deleteRegister = await rpc("register_payment", {
    p_member_id: memberPending.id,
    p_membership_id: planActive.id,
    p_amount: PLAN_PRICE,
    p_concept: concept,
    p_payment_date: today,
    p_method: "cash",
    p_status: "pending",
    p_notes: null,
  });
  expectOutcome("C12a", "Alta de un pendiente para eliminar", deleteRegister, "registered");

  const deletePaymentId = deleteRegister.row?.payment_id ?? null;
  const deleteSubId = deleteRegister.row?.member_membership_id ?? null;

  if (deletePaymentId) {
    const deleteResult = await rpc("delete_pending_payment", {
      p_payment_id: deletePaymentId,
    });
    expectOutcome("C12b", "El admin elimina un pendiente", deleteResult, "deleted");

    const deletedRow = await paymentRow(admin, deletePaymentId);
    const remainingSubs = await subscriptionsOf(admin, memberPending.id);

    report(
      "C12c",
      "Se eliminan el pago y su suscripción pendiente",
      deletedRow === null && !remainingSubs.some((item) => item.id === deleteSubId)
        ? "PASS"
        : "FAIL",
      `pago=${deletedRow ? "presente" : "eliminado"}, suscripciones=${remainingSubs.length}`,
    );

    report(
      "C12d",
      "La membresía activa previa no se ve afectada",
      remainingSubs.filter((item) => item.status === "active").length === 1
        ? "PASS"
        : "FAIL",
      `activas=${remainingSubs.filter((item) => item.status === "active").length}`,
    );
  }

  // ---------------------------------------------------------------------------
  // C13 · Escrituras directas rechazadas
  // ---------------------------------------------------------------------------
  await expectDenied(
    "C13a",
    "INSERT directo en payments rechazado",
    adminClient.from("payments").insert({
      member_id: memberPaid.id,
      amount: 10,
      concept: "Escritura directa",
      payment_date: today,
      method: "cash",
      status: "paid",
    }),
  );

  if (paidPaymentId) {
    await expectDenied(
      "C13b",
      "UPDATE directo en payments rechazado",
      adminClient.from("payments").update({ amount: 1 }).eq("id", paidPaymentId),
    );

    await expectDenied(
      "C13c",
      "DELETE directo en payments rechazado",
      adminClient.from("payments").delete().eq("id", paidPaymentId),
    );
  }

  await expectDenied(
    "C13d",
    "INSERT directo en member_memberships rechazado",
    adminClient.from("member_memberships").insert({
      member_id: memberPaid.id,
      membership_id: planActive.id,
      start_date: today,
      end_date: addDaysISO(today, PLAN_DURATION_DAYS),
      price_at_purchase: PLAN_PRICE,
      status: "active",
    }),
  );

  if (paidSubscriptionId) {
    await expectDenied(
      "C13e",
      "UPDATE directo en member_memberships rechazado",
      adminClient
        .from("member_memberships")
        .update({ status: "expired" })
        .eq("id", paidSubscriptionId),
    );

    await expectDenied(
      "C13f",
      "DELETE directo en member_memberships rechazado",
      adminClient.from("member_memberships").delete().eq("id", paidSubscriptionId),
    );
  }

  // ---------------------------------------------------------------------------
  // C14 · Rol recepcionista
  // ---------------------------------------------------------------------------
  const receptionistEmail = (
    args["receptionist-email"] ??
    process.env.VERIFY_RECEPTIONIST_EMAIL ??
    ""
  ).trim();
  const receptionistPassword =
    args["receptionist-password"] ?? process.env.VERIFY_RECEPTIONIST_PASSWORD;

  if (!receptionistEmail || !receptionistPassword) {
    for (const id of ["C14a", "C14b", "C14c", "C14d", "C14e", "C14f"]) {
      report(id, "Rol recepcionista", "SKIP", "define VERIFY_RECEPTIONIST_EMAIL/PASSWORD");
    }
  } else {
    const receptionist = await login(
      url,
      publicKey,
      receptionistEmail,
      receptionistPassword,
    );
    const role = await readRole(admin, receptionist.userId);

    if (role !== "receptionist") {
      for (const id of ["C14a", "C14b", "C14c", "C14d", "C14e", "C14f"]) {
        report(id, "Rol recepcionista", "SKIP", `el usuario tiene rol ${role ?? "desconocido"}`);
      }
    } else {
      const recRegister = await callRpc({
        url,
        publicKey,
        accessToken: receptionist.accessToken,
        fn: "register_payment",
        body: {
          p_member_id: memberReception.id,
          p_membership_id: planActive.id,
          p_amount: PLAN_PRICE,
          p_concept: concept,
          p_payment_date: today,
          p_method: "transfer",
          p_status: "pending",
          p_notes: "Alta de recepción",
        },
      });
      expectOutcome(
        "C14a",
        "Recepcionista puede registrar un pago",
        recRegister,
        "registered",
      );

      const recPaymentId = recRegister.row?.payment_id ?? null;

      const recUpdate = await callRpc({
        url,
        publicKey,
        accessToken: receptionist.accessToken,
        fn: "update_pending_payment",
        body: {
          p_payment_id: recPaymentId,
          p_amount: 140,
          p_concept: concept,
          p_payment_date: today,
          p_method: "transfer",
          p_notes: "Corregido por recepción",
        },
      });
      expectOutcome(
        "C14b",
        "Recepcionista puede editar un pendiente",
        recUpdate,
        "updated",
      );

      const recConfirm = await callRpc({
        url,
        publicKey,
        accessToken: receptionist.accessToken,
        fn: "confirm_payment_and_renew",
        body: { p_payment_id: recPaymentId },
      });
      expectOutcome(
        "C14c",
        "Recepcionista puede confirmar un pendiente",
        recConfirm,
        "confirmed",
      );

      const recRow = await paymentRow(admin, recPaymentId);
      report(
        "C14d",
        "La edición del recepcionista persiste monto y método",
        recRow?.status === "paid" &&
          Number(recRow?.amount) === 140 &&
          recRow?.method === "transfer"
          ? "PASS"
          : "FAIL",
        `status=${recRow?.status ?? "—"}, monto=${recRow?.amount ?? "—"}, método=${recRow?.method ?? "—"}`,
      );

      if (recRow?.status === "paid") {
        confirmedAmounts.push(Number(recRow.amount));
      }

      const recDeletePending = await rpc("register_payment", {
        p_member_id: memberReception.id,
        p_membership_id: planActive.id,
        p_amount: PLAN_PRICE,
        p_concept: concept,
        p_payment_date: today,
        p_method: "cash",
        p_status: "pending",
        p_notes: null,
      });

      const recForbiddenDelete = await callRpc({
        url,
        publicKey,
        accessToken: receptionist.accessToken,
        fn: "delete_pending_payment",
        body: { p_payment_id: recDeletePending.row?.payment_id },
      });
      expectPrivilegeDenied(
        "C14e",
        "Recepcionista no puede eliminar pendientes",
        recForbiddenDelete,
      );

      const recForbiddenNotes = await callRpc({
        url,
        publicKey,
        accessToken: receptionist.accessToken,
        fn: "set_paid_payment_notes",
        body: { p_payment_id: recPaymentId, p_notes: "Intento" },
      });
      expectPrivilegeDenied(
        "C14f",
        "Recepcionista no puede editar notas de pagados",
        recForbiddenNotes,
      );

      if (recDeletePending.row?.payment_id) {
        await rpc("delete_pending_payment", {
          p_payment_id: recDeletePending.row.payment_id,
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // C15 · Datos del comprobante
  // ---------------------------------------------------------------------------
  if (paidPaymentId) {
    const { data: receiptRow, error: receiptError } = await admin
      .from("payments")
      .select(
        `id, receipt_number, status, concept, amount, payment_date, paid_at, method, notes,
         members ( name, ci ),
         member_memberships ( start_date, end_date, memberships ( name ) ),
         gym_users ( full_name )`,
      )
      .eq("id", paidPaymentId)
      .maybeSingle();

    const { data: config } = await admin
      .from("gym_config")
      .select("gym_name")
      .limit(1)
      .maybeSingle();

    if (receiptError) {
      report("C15a", "El comprobante carga sus relaciones", "FAIL", receiptError.message);
    } else {
      const member = Array.isArray(receiptRow?.members)
        ? receiptRow.members[0]
        : receiptRow?.members;
      const subscription = Array.isArray(receiptRow?.member_memberships)
        ? receiptRow.member_memberships[0]
        : receiptRow?.member_memberships;
      const plan = subscription
        ? Array.isArray(subscription.memberships)
          ? subscription.memberships[0]
          : subscription.memberships
        : null;

      report(
        "C15a",
        "El comprobante tiene número, miembro, plan y período",
        receiptRow?.receipt_number > 0 &&
          member?.name === memberPaid.name &&
          member?.ci === memberPaid.ci &&
          plan?.name === planActive.name &&
          Boolean(subscription?.start_date && subscription?.end_date)
          ? "PASS"
          : "FAIL",
        `comprobante=#${receiptRow?.receipt_number ?? "—"}, miembro=${member?.name ?? "—"}, plan=${plan?.name ?? "—"}`,
      );

      report(
        "C15b",
        "El comprobante incluye los datos del gimnasio",
        Boolean(config?.gym_name) ? "PASS" : "FAIL",
        `gym=${config?.gym_name ?? "—"}`,
      );
    }
  }

  // ---------------------------------------------------------------------------
  // C16 · Listado filtrado y suma de pagados
  // ---------------------------------------------------------------------------
  const term = runId;
  const pageQuery = await adminClient
    .from("payments")
    .select(
      `id, status, amount, concept, members!inner ( name, ci )`,
      { count: "exact" },
    )
    .eq("status", "paid")
    .or(`name.ilike.%${term}%,ci.ilike.%${term}%`, {
      referencedTable: "members",
    })
    .order("payment_date", { ascending: false })
    .range(0, 14);

  if (pageQuery.error) {
    report("C16a", "Filtros del listado de pagos", "FAIL", pageQuery.error.message);
    report("C16b", "Suma de pagados del filtro", "SKIP", "sin datos");
  } else {
    const rows = pageQuery.data ?? [];
    const onlyPaid = rows.every((row) => row.status === "paid");
    const matchesTerm = rows.every((row) => {
      const member = Array.isArray(row.members) ? row.members[0] : row.members;
      return (
        (member?.name ?? "").includes(term) || (member?.ci ?? "").includes(term)
      );
    });

    report(
      "C16a",
      "Filtros del listado de pagos (texto, estado y página de 15)",
      (pageQuery.count ?? 0) > 0 && onlyPaid && matchesTerm && rows.length <= 15
        ? "PASS"
        : "FAIL",
      `count=${pageQuery.count ?? 0}, filas=${rows.length}`,
    );

    const { data: allPaid, error: sumError } = await adminClient
      .from("payments")
      .select(`amount, members!inner ( name, ci )`)
      .eq("status", "paid")
      .or(`name.ilike.%${term}%,ci.ilike.%${term}%`, {
        referencedTable: "members",
      });

    if (sumError) {
      report("C16b", "Suma de pagados del filtro", "FAIL", sumError.message);
    } else {
      const pageSum = rows.reduce((sum, row) => sum + Number(row.amount), 0);
      const totalSum = (allPaid ?? []).reduce(
        (sum, row) => sum + Number(row.amount),
        0,
      );
      const expected = confirmedAmounts.reduce((sum, amount) => sum + amount, 0);

      report(
        "C16b",
        "La suma de pagados coincide con lo confirmado y excluye pendientes",
        pageSum === totalSum && totalSum === expected ? "PASS" : "FAIL",
        `página=${pageSum}, total=${totalSum}, esperado=${expected}`,
      );
    }
  }

  // ---------------------------------------------------------------------------
  // C17 · Comprobante protegido sin sesión
  // ---------------------------------------------------------------------------
  const baseUrl = (args["base-url"] ?? DEFAULT_BASE_URL).replace(/\/$/, "");
  const receiptId = paidPaymentId ?? deletePaymentId ?? pendingPaymentId;

  if (!receiptId) {
    report("C17", "/print/payments/[id] redirige sin sesión", "SKIP", "sin id de pago");
  } else {
    try {
      const response = await fetch(`${baseUrl}/print/payments/${receiptId}`, {
        redirect: "manual",
        signal: AbortSignal.timeout(5_000),
      });
      const location = response.headers.get("location") ?? "";

      report(
        "C17",
        "/print/payments/[id] redirige a /login sin sesión",
        response.status >= 300 &&
          response.status < 400 &&
          location.includes("/login")
          ? "PASS"
          : "FAIL",
        `HTTP ${response.status} → ${location || "sin Location"}`,
      );
    } catch {
      report(
        "C17",
        "/print/payments/[id] redirige a /login sin sesión",
        "SKIP",
        `servidor no disponible en ${baseUrl}`,
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Hardening · anon sin EXECUTE sobre las RPC nuevas
  // ---------------------------------------------------------------------------
  const anonRpc = await callRpc({
    url,
    publicKey,
    accessToken: null,
    fn: "register_payment",
    body: {
      p_member_id: memberPaid.id,
      p_membership_id: planActive.id,
      p_amount: 1,
      p_concept: "anon",
      p_payment_date: today,
      p_method: "cash",
      p_status: "paid",
      p_notes: null,
    },
  });

  report(
    "H1",
    "anon sin EXECUTE sobre register_payment",
    /permission denied|insufficient_privilege/i.test(anonRpc.raw)
      ? "PASS"
      : "FAIL",
    /permission denied|insufficient_privilege/i.test(anonRpc.raw)
      ? "permission denied"
      : `todavía ejecuta la RPC (${anonRpc.error ?? "sin error"})`,
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help === "true") {
    console.log(`
Fit IA — Verificación de pagos manuales y renovaciones (spec 02)

  npm run verify:payments
  npm run verify:payments -- --base-url http://localhost:3000

Variables:
  VERIFY_ADMIN_EMAIL            Correo de una cuenta admin real.
  VERIFY_ADMIN_PASSWORD         Contraseña de esa cuenta.
  VERIFY_RECEPTIONIST_EMAIL     Correo de una cuenta recepcionista (opcional).
  VERIFY_RECEPTIONIST_PASSWORD  Contraseña de esa cuenta (opcional).

Argumentos:
  --email / --password                      Alternativa a las variables del admin.
  --receptionist-email / --receptionist-password
  --base-url <url>                          Servidor para probar /print/payments/[id].
  --keep                                    No borra los datos de prueba.

El script crea tres planes, ocho miembros, una sesión y varios pagos de prueba,
y al terminar elimina todo salvo con --keep. Las RPC se ejecutan con el token
del usuario real; service_role solo prepara y limpia los fixtures.
`);
    return;
  }

  const { url, publicKey, serviceKey } = requireEnv();

  const email = (
    args.email ??
    process.env.VERIFY_ADMIN_EMAIL ??
    (stdin.isTTY ? await askText("Correo del admin: ") : "")
  ).trim();

  if (!email) {
    throw new Error("Indica el correo con VERIFY_ADMIN_EMAIL o --email.");
  }

  let password = args.password ?? process.env.VERIFY_ADMIN_PASSWORD;

  if (!password && stdin.isTTY) {
    password = await askHidden("Contraseña del admin: ");
  }

  if (!password) {
    throw new Error(
      "Define VERIFY_ADMIN_PASSWORD (o pasa --password) con la contraseña del admin.",
    );
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const adminSession = await login(url, publicKey, email, password);
  const role = await readRole(admin, adminSession.userId);

  if (role !== "admin") {
    throw new Error(
      `${email} tiene rol ${role ?? "desconocido"}; la verificación necesita una cuenta admin.`,
    );
  }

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

  const fixtures = {
    memberIds: [],
    membershipIds: [],
    classIds: [],
    sessionIds: [],
  };

  console.log("\nFit IA — Verificación de pagos manuales (spec 02)\n");
  console.log(`Proyecto:  ${url}`);
  console.log(`Zona:      ${timeZone}`);
  console.log(`Hoy:       ${today}`);
  console.log(`Usuario:   ${email} (admin)`);
  console.log(`Concurrencia: ${CONCURRENT_CONFIRMATIONS} confirmaciones\n`);

  try {
    await verify({
      url,
      publicKey,
      admin,
      adminClient: adminSession.client,
      accessToken: adminSession.accessToken,
      fixtures,
      today,
      args,
    });
  } finally {
    if (args.keep === "true") {
      console.log("\nDatos de prueba conservados (--keep):");
      console.log(`  Planes:      ${fixtures.membershipIds.join(", ") || "—"}`);
      console.log(`  Miembros:    ${fixtures.memberIds.join(", ") || "—"}`);
      console.log(`  Clases:      ${fixtures.classIds.join(", ") || "—"}`);
      console.log(`  Sesiones:    ${fixtures.sessionIds.join(", ") || "—"}`);
      console.log("\nRecuerda eliminarlos para no dejar datos ficticios.\n");
    } else {
      const errors = await cleanup(admin, fixtures);

      if (errors.length > 0) {
        console.error(
          `\n✖ No se pudieron eliminar todos los datos: ${errors.join("; ")}\n`,
        );
        process.exitCode = 1;
      } else {
        console.log("\n✔ Datos de prueba eliminados.");
      }
    }
  }

  // Criterios que requieren navegador.
  report(
    "C18",
    "UI: /dashboard/payments lista pagos reales y filtra",
    "MANUAL",
    "abrir /dashboard/payments",
  );
  report(
    "C19",
    "UI: tarjetas de hoy, mes y pendiente por cobrar",
    "MANUAL",
    "comparar con los totales reales",
  );
  report(
    "C20",
    "UI: el diálogo de alta valida miembro, plan, monto, concepto y fecha",
    "MANUAL",
    "probar el formulario sin datos y con fecha futura",
  );
  report(
    "C21",
    "UI: el perfil abre el diálogo con el miembro preseleccionado",
    "MANUAL",
    "abrir /dashboard/members/[id] y registrar un pago",
  );
  report(
    "C22",
    "UI: el comprobante se imprime sin sidebar y con marca de agua si está pendiente",
    "MANUAL",
    "abrir /print/payments/[id] e imprimir",
  );
  report(
    "C23",
    "lint, typecheck y build sin errores",
    "MANUAL",
    "npm run lint && npm run typecheck && npm run build",
  );

  const counts = results.reduce(
    (accumulator, result) => {
      accumulator[result.status] = (accumulator[result.status] ?? 0) + 1;
      return accumulator;
    },
    {},
  );

  console.log(
    `\nResumen: ${counts.PASS ?? 0} PASS · ${counts.FAIL ?? 0} FAIL · ${counts.SKIP ?? 0} SKIP · ${counts.MANUAL ?? 0} MANUAL\n`,
  );

  if (counts.FAIL > 0) {
    console.error(
      "Revisa los criterios marcados con ✖ antes de aprobar la spec.\n",
    );
  }
}

main().catch((error) => {
  console.error(
    `\n✖ ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
