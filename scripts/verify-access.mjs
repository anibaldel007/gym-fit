#!/usr/bin/env node
/**
 * Verificación end-to-end del control de acceso por CI (specs 03 y 04).
 *
 * Ejercita contra la base real los criterios que la verificación estática no
 * puede demostrar: el contrato de `verify_access`, la precedencia de motivos,
 * el registro en `access_logs`, el enmascarado del CI, la concurrencia, el
 * límite de un ingreso permitido por miembro y día, la inmutabilidad de
 * membresías/pagos, las escrituras directas rechazadas y los permisos de admin,
 * recepcionista, anon y una cuenta sin perfil.
 *
 * Uso:
 *   VERIFY_ADMIN_EMAIL=admin@fitia.bo VERIFY_ADMIN_PASSWORD=... \
 *     npm run verify:access
 *
 * Opcional (criterios del rol recepcionista):
 *   VERIFY_RECEPTIONIST_EMAIL=recepcion@fitia.bo VERIFY_RECEPTIONIST_PASSWORD=...
 *
 * Requiere NEXT_PUBLIC_SUPABASE_URL, la clave pública
 * (NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY o NEXT_PUBLIC_SUPABASE_ANON_KEY) y
 * SUPABASE_SERVICE_ROLE_KEY. La clave de servicio solo se usa en este proceso
 * de Node para preparar y limpiar los fixtures y para comprobar restricciones
 * de tabla; las RPC se ejecutan con el token del usuario que inicia sesión.
 *
 * Los criterios que dependen de la interfaz (micrófono, resultado a pantalla
 * completa, historial, sidebar) se listan como MANUAL: este script no abre un
 * navegador.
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

const PLAN_DURATION_DAYS = 30;
const DEFAULT_BASE_URL = "http://localhost:3000";
const RPC_TIMEOUT_MS = 30_000;
const INVALID_CI_DIGITS = ["", "12", "abc"];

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

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    String(value ?? ""),
  );
}

function maskCi(ci) {
  const digits = String(ci ?? "").replace(/\D/g, "");

  if (digits.length <= 3) {
    return "•".repeat(digits.length);
  }

  return `${"•".repeat(digits.length - 3)}${digits.slice(-3)}`;
}

function isRecent(value) {
  const parsed = Date.parse(String(value ?? ""));
  return Number.isFinite(parsed) && Math.abs(Date.now() - parsed) < 5 * 60_000;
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

async function expectDenied(id, label, builder, expectedCode = "42501") {
  const { error } = await builder;

  if (!error) {
    report(id, label, "FAIL", "la escritura directa fue aceptada");
    return;
  }

  const code = error.code ?? "sin código";
  report(
    id,
    label,
    code === expectedCode ? "PASS" : "FAIL",
    `rechazado con ${code}`,
  );
}

async function cleanup(admin, fixtures) {
  const errors = [];

  if (fixtures.logIds.length > 0) {
    const { error } = await admin
      .from("access_logs")
      .delete()
      .in("id", fixtures.logIds);

    if (error) {
      errors.push(`logs: ${error.message}`);
    }
  }

  if (fixtures.memberIds.length > 0) {
    const { error: logsError } = await admin
      .from("access_logs")
      .delete()
      .in("member_id", fixtures.memberIds);

    if (logsError) {
      errors.push(`logs por miembro: ${logsError.message}`);
    }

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

  if (fixtures.membershipIds.length > 0) {
    const { error } = await admin
      .from("memberships")
      .delete()
      .in("id", fixtures.membershipIds);

    if (error) {
      errors.push(`planes: ${error.message}`);
    }
  }

  for (const userId of fixtures.authUserIds) {
    const { error } = await admin.auth.admin.deleteUser(userId);

    if (error) {
      errors.push(`usuario auth: ${error.message}`);
    }
  }

  return errors;
}

async function createPlan(admin, fixtures, name, isActive) {
  const { data, error } = await admin
    .from("memberships")
    .insert({
      name,
      price: 180,
      duration_days: PLAN_DURATION_DAYS,
      benefits: [],
      is_active: isActive,
    })
    .select("id, name")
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
      price_at_purchase: 180,
      status,
    })
    .select("id")
    .single();

  if (error) {
    throw new Error(`No se pudo crear la suscripción: ${error.message}`);
  }

  return data.id;
}

async function verify(context) {
  const {
    url,
    publicKey,
    admin,
    adminClient,
    accessToken,
    adminUserId,
    fixtures,
    today,
    args,
  } = context;

  const runId = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)
    .toString(36)
    .padStart(3, "0")}`;
  const ciSeed = Date.now().toString().slice(-6);

  const makeCi = (index) => `7${ciSeed}${String(index).padStart(2, "0")}`;
  const missingCi = `9${ciSeed}99`;

  const planActive = await createPlan(
    admin,
    fixtures,
    `Plan acceso ${runId}`,
    true,
  );
  const planInactive = await createPlan(
    admin,
    fixtures,
    `Plan inactivo acceso ${runId}`,
    false,
  );

  const memberAllowed = await createMember(
    admin,
    fixtures,
    `Permitido ${runId}`,
    makeCi(1),
  );
  const memberInactive = await createMember(
    admin,
    fixtures,
    `Inactivo ${runId}`,
    makeCi(2),
    "inactive",
  );
  const memberDisabled = await createMember(
    admin,
    fixtures,
    `Plan off ${runId}`,
    makeCi(3),
  );
  const memberPending = await createMember(
    admin,
    fixtures,
    `Pendiente ${runId}`,
    makeCi(4),
  );
  const memberNotStarted = await createMember(
    admin,
    fixtures,
    `Futuro ${runId}`,
    makeCi(5),
  );
  const memberExpired = await createMember(
    admin,
    fixtures,
    `Vencido ${runId}`,
    makeCi(6),
  );
  const memberNoMembership = await createMember(
    admin,
    fixtures,
    `Sin plan ${runId}`,
    makeCi(7),
  );
  const memberCancelled = await createMember(
    admin,
    fixtures,
    `Cancelada ${runId}`,
    makeCi(8),
  );
  const memberPendingExpired = await createMember(
    admin,
    fixtures,
    `Pendiente vencida ${runId}`,
    makeCi(9),
  );
  const memberInactiveExpired = await createMember(
    admin,
    fixtures,
    `Inactivo vencido ${runId}`,
    makeCi(10),
    "inactive",
  );
  const memberPendingAndExpired = await createMember(
    admin,
    fixtures,
    `Pendiente y vencida ${runId}`,
    makeCi(11),
  );
  // Fixtures de la spec 04: cada miembro nuevo solo puede consumir un ingreso.
  const memberManual = await createMember(
    admin,
    fixtures,
    `Manual ${runId}`,
    makeCi(12),
  );
  const memberDuplicate = await createMember(
    admin,
    fixtures,
    `Duplicado ${runId}`,
    makeCi(13),
  );
  const memberConcurrent = await createMember(
    admin,
    fixtures,
    `Concurrente ${runId}`,
    makeCi(14),
  );
  const memberDeniedNoConsume = await createMember(
    admin,
    fixtures,
    `Denegado sin cupo ${runId}`,
    makeCi(15),
  );
  const memberPrecedence = await createMember(
    admin,
    fixtures,
    `Precedencia ${runId}`,
    makeCi(16),
  );
  const memberYesterday = await createMember(
    admin,
    fixtures,
    `Ayer ${runId}`,
    makeCi(17),
  );
  const memberDayStart = await createMember(
    admin,
    fixtures,
    `Inicio de día ${runId}`,
    makeCi(18),
  );
  const memberNextDayStart = await createMember(
    admin,
    fixtures,
    `Siguiente día ${runId}`,
    makeCi(19),
  );
  const memberReceptionist = await createMember(
    admin,
    fixtures,
    `Recepción ${runId}`,
    makeCi(20),
  );

  const DUPLICATE_PHOTO_URL = "https://example.invalid/spec04-duplicado.png";
  const photoUpdate = await admin
    .from("members")
    .update({ profile_image: DUPLICATE_PHOTO_URL })
    .eq("id", memberDuplicate.id);

  if (photoUpdate.error) {
    throw new Error(
      `No se pudo asignar la foto del fixture: ${photoUpdate.error.message}`,
    );
  }

  const allowedStart = addDaysISO(today, -5);
  const allowedEnd = addDaysISO(today, 20);

  await createSubscription(
    admin,
    fixtures,
    memberAllowed.id,
    planActive.id,
    allowedStart,
    allowedEnd,
  );
  await createSubscription(
    admin,
    fixtures,
    memberInactive.id,
    planActive.id,
    allowedStart,
    allowedEnd,
  );
  await createSubscription(
    admin,
    fixtures,
    memberDisabled.id,
    planInactive.id,
    allowedStart,
    allowedEnd,
  );
  await createSubscription(
    admin,
    fixtures,
    memberPending.id,
    planActive.id,
    allowedStart,
    allowedEnd,
    "pending",
  );
  await createSubscription(
    admin,
    fixtures,
    memberNotStarted.id,
    planActive.id,
    addDaysISO(today, 1),
    addDaysISO(today, PLAN_DURATION_DAYS + 1),
  );
  await createSubscription(
    admin,
    fixtures,
    memberExpired.id,
    planActive.id,
    addDaysISO(today, -30),
    addDaysISO(today, -1),
  );
  await createSubscription(
    admin,
    fixtures,
    memberCancelled.id,
    planActive.id,
    addDaysISO(today, -10),
    addDaysISO(today, 10),
    "cancelled",
  );
  await createSubscription(
    admin,
    fixtures,
    memberPendingExpired.id,
    planActive.id,
    addDaysISO(today, -20),
    addDaysISO(today, -5),
    "pending",
  );
  await createSubscription(
    admin,
    fixtures,
    memberInactiveExpired.id,
    planActive.id,
    addDaysISO(today, -30),
    addDaysISO(today, -5),
  );
  await createSubscription(
    admin,
    fixtures,
    memberPendingAndExpired.id,
    planActive.id,
    addDaysISO(today, -30),
    addDaysISO(today, -5),
  );
  await createSubscription(
    admin,
    fixtures,
    memberPendingAndExpired.id,
    planActive.id,
    addDaysISO(today, -5),
    addDaysISO(today, 20),
    "pending",
  );
  for (const member of [
    memberManual,
    memberDuplicate,
    memberConcurrent,
    memberYesterday,
    memberDayStart,
    memberNextDayStart,
    memberReceptionist,
  ]) {
    await createSubscription(
      admin,
      fixtures,
      member.id,
      planActive.id,
      allowedStart,
      allowedEnd,
    );
  }
  // Suscripción vencida: el intento se deniega y no debe consumir el cupo.
  await createSubscription(
    admin,
    fixtures,
    memberDeniedNoConsume.id,
    planActive.id,
    addDaysISO(today, -30),
    addDaysISO(today, -1),
  );
  // Suscripción vencida con un ingreso permitido ya registrado hoy: la
  // membresía siempre gana sobre el duplicado.
  await createSubscription(
    admin,
    fixtures,
    memberPrecedence.id,
    planActive.id,
    addDaysISO(today, -30),
    addDaysISO(today, -1),
  );

  const subscriptionsBefore = await admin
    .from("member_memberships")
    .select("id, member_id, status, start_date, end_date")
    .in("member_id", fixtures.memberIds)
    .order("id");
  const paymentsBefore = await admin
    .from("payments")
    .select("id", { count: "exact", head: true })
    .in("member_id", fixtures.memberIds);

  const rpc = (body, token = accessToken) =>
    callRpc({ url, publicKey, accessToken: token, fn: "verify_access", body });

  const calls = [];
  const logIds = [];

  async function verifyOnce(
    id,
    label,
    ci,
    expectedReason,
    method = "manual",
  ) {
    const response = await rpc({ p_ci: ci, p_method: method });
    const row = response.row;
    const expectedDecision =
      expectedReason === "allowed" ? "allowed" : "denied";
    const passed =
      response.ok &&
      row?.decision === expectedDecision &&
      row?.reason === expectedReason;

    report(
      id,
      label,
      passed ? "PASS" : "FAIL",
      passed
        ? `${row.decision}/${row.reason}`
        : `esperado ${expectedDecision}/${expectedReason}, obtenido ${
            row?.decision ?? "—"
          }/${row?.reason ?? response.error ?? "sin respuesta"}`,
    );

    if (response.ok && row?.log_id) {
      logIds.push(row.log_id);
      fixtures.logIds.push(row.log_id);
      calls.push({ id, method, response, logId: row.log_id });
    }

    return response;
  }

  const allowedResponse = await verifyOnce(
    "A1",
    "CI vigente devuelve allowed con datos mínimos",
    memberAllowed.ci,
    "allowed",
    "voice",
  );

  if (allowedResponse.ok) {
    const row = allowedResponse.row;

    report(
      "A2",
      "allowed devuelve nombre, CI enmascarado, plan y vencimiento",
      row.member_name === memberAllowed.name &&
        row.member_ci_masked === maskCi(memberAllowed.ci) &&
        row.membership_name === planActive.name &&
        (row.membership_end_date ?? "").slice(0, 10) === allowedEnd
        ? "PASS"
        : "FAIL",
      `nombre=${row.member_name ?? "—"}, ci=${row.member_ci_masked ?? "—"}, plan=${
        row.membership_name ?? "—"
      }, vence=${row.membership_end_date ?? "—"}`,
    );

    report(
      "A3",
      "La respuesta no incluye el CI completo",
      !JSON.stringify(row).includes(memberAllowed.ci)
        ? "PASS"
        : "FAIL",
      "member_ci_masked y sin CI completo",
    );

    report(
      "A4",
      "log_id, checked_at y decisión del contrato",
      isUuid(row.log_id) && isRecent(row.checked_at)
        ? "PASS"
        : "FAIL",
      `log=${row.log_id ?? "—"}, checked_at=${row.checked_at ?? "—"}`,
    );
  } else {
    report("A2", "allowed devuelve datos mínimos", "FAIL", "sin respuesta");
    report("A3", "La respuesta no incluye el CI completo", "FAIL", "sin respuesta");
    report("A4", "log_id y checked_at del contrato", "FAIL", "sin respuesta");
  }

  const invalidResponses = [];
  let invalidId = 5;

  for (const [index, ci] of INVALID_CI_DIGITS.entries()) {
    const response = await verifyOnce(
      `A${invalidId + index}`,
      `CI inválido ${JSON.stringify(ci)} devuelve invalid_ci`,
      ci,
      "invalid_ci",
      index === 1 ? "voice" : "manual",
    );
    invalidResponses.push(response);
  }

  invalidId += INVALID_CI_DIGITS.length;

  await verifyOnce(
    `A${invalidId++}`,
    "CI inexistente devuelve ci_not_found",
    missingCi,
    "ci_not_found",
  );
  await verifyOnce(
    `A${invalidId++}`,
    "Miembro inactivo devuelve member_inactive",
    memberInactive.ci,
    "member_inactive",
  );
  await verifyOnce(
    `A${invalidId++}`,
    "Plan desactivado devuelve membership_disabled",
    memberDisabled.ci,
    "membership_disabled",
  );
  await verifyOnce(
    `A${invalidId++}`,
    "Suscripción pendiente devuelve membership_pending",
    memberPending.ci,
    "membership_pending",
  );
  await verifyOnce(
    `A${invalidId++}`,
    "Suscripción futura devuelve membership_not_started",
    memberNotStarted.ci,
    "membership_not_started",
  );
  await verifyOnce(
    `A${invalidId++}`,
    "Suscripción vencida devuelve membership_expired",
    memberExpired.ci,
    "membership_expired",
  );
  await verifyOnce(
    `A${invalidId++}`,
    "Miembro sin suscripciones devuelve no_membership",
    memberNoMembership.ci,
    "no_membership",
  );
  await verifyOnce(
    `A${invalidId++}`,
    "Solo suscripciones canceladas devuelve no_membership",
    memberCancelled.ci,
    "no_membership",
  );
  await verifyOnce(
    `A${invalidId++}`,
    "Solo una pendiente vencida devuelve no_membership",
    memberPendingExpired.ci,
    "no_membership",
  );
  await verifyOnce(
    `A${invalidId++}`,
    "Inactivo con suscripción vencida devuelve member_inactive",
    memberInactiveExpired.ci,
    "member_inactive",
  );
  await verifyOnce(
    `A${invalidId++}`,
    "Pendiente con otra vencida devuelve membership_pending",
    memberPendingAndExpired.ci,
    "membership_pending",
  );
  await verifyOnce(
    `A${invalidId++}`,
    "El método manual también autoriza un CI vigente",
    memberManual.ci,
    "allowed",
    "manual",
  );

  // ---------------------------------------------------------------------------
  // Contrato de parámetros
  // ---------------------------------------------------------------------------
  const invalidMethod = await rpc({
    p_ci: memberAllowed.ci,
    p_method: "otro",
  });
  report(
    "A20",
    "Un método inválido se rechaza con 22023 sin registrar",
    !invalidMethod.ok &&
      /invalid_parameter_value|22023/i.test(invalidMethod.raw) &&
      !invalidMethod.row?.log_id
      ? "PASS"
      : "FAIL",
    invalidMethod.ok
      ? "la RPC aceptó el método"
      : `HTTP ${invalidMethod.status} ${invalidMethod.error ?? ""}`.trim(),
  );

  const extraParam = await rpc({
    p_ci: memberAllowed.ci,
    p_method: "manual",
    p_decision: "allowed",
  });
  report(
    "A21",
    "La RPC solo acepta p_ci y p_method",
    !extraParam.ok &&
      (extraParam.status === 404 ||
        /could not find the function|PGRST202/i.test(extraParam.raw))
      ? "PASS"
      : "FAIL",
    extraParam.ok
      ? "la RPC aceptó un parámetro extra"
      : `HTTP ${extraParam.status}`,
  );

  // ---------------------------------------------------------------------------
  // Concurrencia: dos verificaciones simultáneas, un solo ingreso permitido
  // ---------------------------------------------------------------------------
  const [concurrentA, concurrentB] = await Promise.all([
    rpc({ p_ci: memberConcurrent.ci, p_method: "manual" }),
    rpc({ p_ci: memberConcurrent.ci, p_method: "manual" }),
  ]);
  const concurrentRows = [concurrentA, concurrentB];
  const concurrentLogIds = concurrentRows
    .map((response) => response.row?.log_id)
    .filter(Boolean);
  const concurrentAllowed = concurrentRows.filter(
    (response) =>
      response.ok &&
      response.row?.decision === "allowed" &&
      response.row?.reason === "allowed",
  );
  const concurrentDuplicates = concurrentRows.filter(
    (response) => response.ok && response.row?.reason === "already_checked_in",
  );

  for (const response of concurrentRows) {
    if (response.ok && response.row?.log_id) {
      logIds.push(response.row.log_id);
      fixtures.logIds.push(response.row.log_id);
      calls.push({
        id: "A22",
        method: "manual",
        response,
        logId: response.row.log_id,
      });
    }
  }

  const concurrentRowsCount = await admin
    .from("access_logs")
    .select("id", { count: "exact", head: true })
    .eq("member_id", memberConcurrent.id);

  report(
    "A22",
    "Dos verificaciones simultáneas generan un allowed, un already_checked_in y una fila",
    concurrentRows.every((response) => response.ok) &&
      concurrentAllowed.length === 1 &&
      concurrentDuplicates.length === 1 &&
      concurrentLogIds.length === 1 &&
      (concurrentRowsCount.count ?? 0) === 1
      ? "PASS"
      : "FAIL",
    `allowed=${concurrentAllowed.length}, duplicados=${
      concurrentDuplicates.length
    }, filas=${concurrentRowsCount.count ?? 0}`,
  );

  // ---------------------------------------------------------------------------
  // Registro, inmutabilidad y enmascarado
  // ---------------------------------------------------------------------------
  const subscriptionsAfter = await admin
    .from("member_memberships")
    .select("id, member_id, status, start_date, end_date")
    .in("member_id", fixtures.memberIds)
    .order("id");
  const paymentsAfter = await admin
    .from("payments")
    .select("id", { count: "exact", head: true })
    .in("member_id", fixtures.memberIds);

  const expiredStillActive = (subscriptionsAfter.data ?? []).some(
    (row) =>
      row.member_id === memberExpired.id &&
      row.status === "active" &&
      row.end_date === addDaysISO(today, -1),
  );

  report(
    "A23",
    "verify_access no modifica membresías ni pagos",
    JSON.stringify(subscriptionsBefore.data ?? []) ===
      JSON.stringify(subscriptionsAfter.data ?? []) &&
      (paymentsBefore.count ?? 0) === (paymentsAfter.count ?? 0) &&
      expiredStillActive
      ? "PASS"
      : "FAIL",
    `suscripciones=${subscriptionsAfter.data?.length ?? 0}, pagos=${
      paymentsAfter.count ?? 0
    }, vencida intacta=${expiredStillActive ? "sí" : "no"}`,
  );

  const uniqueLogIds = [...new Set(logIds)];
  const { data: logRows, error: logRowsError } = await admin
    .from("access_logs")
    .select("id, member_id, decision, reason, method, user_id, checked_at")
    .in("id", uniqueLogIds);

  if (logRowsError) {
    report("A24", "Cada verificación deja una fila en access_logs", "FAIL", logRowsError.message);
    report("A25", "invalid_ci deja member_id nulo", "SKIP", "sin filas");
  } else {
    const rows = logRows ?? [];
    const everyCallLogged = calls.every((call) =>
      rows.some(
        (row) =>
          row.id === call.logId &&
          row.decision === call.response.row.decision &&
          row.reason === call.response.row.reason &&
          row.method === call.method &&
          row.user_id === adminUserId &&
          isRecent(row.checked_at),
      ),
    );

    report(
      "A24",
      "Cada verificación deja una fila con decisión, motivo, método y usuario",
      rows.length === uniqueLogIds.length &&
        uniqueLogIds.length === calls.length &&
        everyCallLogged
        ? "PASS"
        : "FAIL",
      `llamadas=${calls.length}, filas=${rows.length}, únicos=${uniqueLogIds.length}`,
    );

    const invalidLogIds = invalidResponses
      .map((response) => response.row?.log_id)
      .filter(Boolean);
    const invalidRows = rows.filter((row) => invalidLogIds.includes(row.id));
    const invalidWithoutMember =
      invalidRows.length === INVALID_CI_DIGITS.length &&
      invalidRows.every((row) => row.member_id === null);

    report(
      "A25",
      "invalid_ci deja member_id nulo y no guarda el CI",
      invalidWithoutMember
        ? "PASS"
        : "FAIL",
      `filas=${invalidRows.length}, sin miembro=${
        invalidRows.filter((row) => row.member_id === null).length
      }`,
    );
  }

  const { data: rawLogRows, error: rawLogError } = await admin
    .from("access_logs")
    .select("*")
    .in("id", uniqueLogIds.slice(0, 1));

  if (rawLogError || !rawLogRows?.[0]) {
    report(
      "A26",
      "access_logs no tiene columna de CI",
      "FAIL",
      rawLogError?.message ?? "sin fila",
    );
  } else {
    const keys = Object.keys(rawLogRows[0]);
    report(
      "A26",
      "access_logs no tiene columna de CI",
      keys.every((key) => !/^ci$/i.test(key)) ? "PASS" : "FAIL",
      `columnas=${keys.join(", ")}`,
    );
  }

  // ---------------------------------------------------------------------------
  // Escrituras directas y restricciones de tabla
  // ---------------------------------------------------------------------------
  const firstLogId = uniqueLogIds[0];

  await expectDenied(
    "A27",
    "INSERT directo en access_logs rechazado",
    adminClient.from("access_logs").insert({
      member_id: memberAllowed.id,
      decision: "denied",
      reason: "ci_not_found",
      method: "manual",
      user_id: adminUserId,
    }),
  );

  if (firstLogId) {
    await expectDenied(
      "A28",
      "UPDATE directo en access_logs rechazado",
      adminClient
        .from("access_logs")
        .update({ reason: "no_membership" })
        .eq("id", firstLogId),
    );

    await expectDenied(
      "A29",
      "DELETE directo en access_logs rechazado",
      adminClient.from("access_logs").delete().eq("id", firstLogId),
    );
  } else {
    report("A28", "UPDATE directo en access_logs rechazado", "SKIP", "sin log");
    report("A29", "DELETE directo en access_logs rechazado", "SKIP", "sin log");
  }

  const unknownReason = await admin.from("access_logs").insert({
    member_id: memberAllowed.id,
    decision: "denied",
    reason: "hacked",
    method: "manual",
    user_id: adminUserId,
  });
  report(
    "A30",
    "El CHECK rechaza un motivo fuera del catálogo",
    unknownReason.error?.code === "23514" ? "PASS" : "FAIL",
    unknownReason.error
      ? `código ${unknownReason.error.code ?? "—"}`
      : "la fila fue aceptada",
  );

  const inconsistentReason = await admin.from("access_logs").insert({
    member_id: memberAllowed.id,
    decision: "denied",
    reason: "allowed",
    method: "manual",
    user_id: adminUserId,
  });
  report(
    "A31",
    "El CHECK exige coherencia entre decisión y motivo",
    inconsistentReason.error?.code === "23514" ? "PASS" : "FAIL",
    inconsistentReason.error
      ? `código ${inconsistentReason.error.code ?? "—"}`
      : "la fila fue aceptada",
  );

  // ---------------------------------------------------------------------------
  // Un ingreso permitido por miembro y día (spec 04)
  // ---------------------------------------------------------------------------
  const todayBounds = await callRpc({
    url,
    publicKey,
    accessToken,
    fn: "gym_day_bounds",
    body: { p_date: today },
  });
  const todayStartAt = todayBounds.row?.start_at;
  const todayEndAt = todayBounds.row?.end_at;

  if (!todayBounds.ok || !todayStartAt || !todayEndAt) {
    throw new Error(
      `No se pudo leer el rango del día: ${todayBounds.error ?? "sin respuesta"}`,
    );
  }

  async function countTodayLogs() {
    const { count, error } = await admin
      .from("access_logs")
      .select("id", { count: "exact", head: true })
      .gte("checked_at", todayStartAt)
      .lt("checked_at", todayEndAt);

    if (error) {
      throw new Error(`No se pudo contar access_logs: ${error.message}`);
    }

    return count ?? 0;
  }

  async function insertAllowedLog(memberId, checkedAt) {
    const { error } = await admin.from("access_logs").insert({
      member_id: memberId,
      decision: "allowed",
      reason: "allowed",
      method: "manual",
      user_id: adminUserId,
      checked_at: checkedAt,
    });

    if (error) {
      throw new Error(
        `No se pudo preparar el ingreso previo: ${error.message}`,
      );
    }
  }

  const duplicateFirst = await verifyOnce(
    "A43",
    "El primer intento del día devuelve allowed y registra la fila",
    memberDuplicate.ci,
    "allowed",
    "voice",
  );

  const logsTodayBeforeDuplicate = await countTodayLogs();

  const duplicateSecond = await verifyOnce(
    "A44",
    "El segundo intento del día devuelve already_checked_in",
    memberDuplicate.ci,
    "already_checked_in",
    "manual",
  );

  const duplicateFirstRow = duplicateFirst.row ?? {};
  const duplicateRow = duplicateSecond.row ?? {};

  report(
    "A45",
    "El duplicado no crea log_id y devuelve la hora del primer ingreso",
    duplicateRow.log_id === null &&
      isRecent(duplicateRow.checked_at) &&
      Number.isFinite(Date.parse(duplicateRow.first_checked_at ?? "")) &&
      Date.parse(duplicateRow.first_checked_at) ===
        Date.parse(duplicateFirstRow.checked_at ?? "")
      ? "PASS"
      : "FAIL",
    `log_id=${duplicateRow.log_id ?? "—"}, primero=${
      duplicateRow.first_checked_at ?? "—"
    }, verificación=${duplicateRow.checked_at ?? "—"}`,
  );

  report(
    "A46",
    "El duplicado conserva nombre, CI enmascarado, foto, plan y vencimiento",
    duplicateRow.member_name === memberDuplicate.name &&
      duplicateRow.member_ci_masked === maskCi(memberDuplicate.ci) &&
      duplicateRow.member_photo_url === DUPLICATE_PHOTO_URL &&
      duplicateRow.membership_name === planActive.name &&
      (duplicateRow.membership_end_date ?? "").slice(0, 10) === allowedEnd
      ? "PASS"
      : "FAIL",
    `nombre=${duplicateRow.member_name ?? "—"}, ci=${
      duplicateRow.member_ci_masked ?? "—"
    }, plan=${duplicateRow.membership_name ?? "—"}, vence=${
      duplicateRow.membership_end_date ?? "—"
    }`,
  );

  const duplicateRowsCount = await admin
    .from("access_logs")
    .select("id", { count: "exact", head: true })
    .eq("member_id", memberDuplicate.id);

  report(
    "A47",
    "El duplicado no inserta ninguna fila en access_logs",
    (duplicateRowsCount.count ?? 0) === 1 ? "PASS" : "FAIL",
    `filas del miembro=${duplicateRowsCount.count ?? 0}`,
  );

  const logsTodayAfterDuplicate = await countTodayLogs();

  report(
    "A48",
    "Los contadores de hoy no cambian tras un duplicado",
    logsTodayAfterDuplicate === logsTodayBeforeDuplicate ? "PASS" : "FAIL",
    `antes=${logsTodayBeforeDuplicate}, después=${logsTodayAfterDuplicate}`,
  );

  await verifyOnce(
    "A49",
    "Una membresía vencida se deniega y no consume el cupo",
    memberDeniedNoConsume.ci,
    "membership_expired",
  );

  const fixSubscription = await admin
    .from("member_memberships")
    .update({ end_date: addDaysISO(today, 20), status: "active" })
    .eq("member_id", memberDeniedNoConsume.id);

  if (fixSubscription.error) {
    throw new Error(
      `No se pudo corregir la suscripción del fixture: ${fixSubscription.error.message}`,
    );
  }

  await verifyOnce(
    "A50",
    "Tras corregir la membresía el mismo día puede ingresar",
    memberDeniedNoConsume.ci,
    "allowed",
  );

  // Ingreso permitido ya existente hoy, insertado fuera de la RPC.
  await insertAllowedLog(
    memberPrecedence.id,
    new Date(Date.parse(todayStartAt) + 60_000).toISOString(),
  );

  await verifyOnce(
    "A51",
    "La membresía vencida gana sobre already_checked_in",
    memberPrecedence.ci,
    "membership_expired",
  );

  await insertAllowedLog(
    memberYesterday.id,
    new Date(Date.parse(todayStartAt) - 60_000).toISOString(),
  );

  await verifyOnce(
    "A52",
    "Un ingreso allowed de ayer no bloquea el ingreso de hoy",
    memberYesterday.ci,
    "allowed",
  );

  await insertAllowedLog(memberDayStart.id, todayStartAt);

  await verifyOnce(
    "A53",
    "Un allowed ya existente hoy bloquea, incluso en el inicio exacto del día",
    memberDayStart.ci,
    "already_checked_in",
  );

  await insertAllowedLog(memberNextDayStart.id, todayEndAt);

  await verifyOnce(
    "A54",
    "Un allowed al inicio del día siguiente no cuenta para hoy",
    memberNextDayStart.ci,
    "allowed",
  );

  const catalogReason = await admin.from("access_logs").insert({
    member_id: memberDuplicate.id,
    decision: "denied",
    reason: "already_checked_in",
    method: "manual",
    user_id: adminUserId,
  });

  report(
    "A55",
    "access_logs_reason_check acepta already_checked_in",
    !catalogReason.error ? "PASS" : "FAIL",
    catalogReason.error
      ? `código ${catalogReason.error.code ?? "—"}`
      : "fila aceptada y eliminada con el fixture",
  );

  // ---------------------------------------------------------------------------
  // Permisos: anon, recepcionista y cuenta sin perfil
  // ---------------------------------------------------------------------------
  const anonResponse = await callRpc({
    url,
    publicKey,
    accessToken: null,
    fn: "verify_access",
    body: { p_ci: memberAllowed.ci, p_method: "manual" },
  });
  report(
    "A32",
    "anon no puede ejecutar verify_access",
    !anonResponse.ok &&
      /permission denied|insufficient_privilege|42501/i.test(anonResponse.raw)
      ? "PASS"
      : "FAIL",
    anonResponse.ok
      ? "anon obtuvo una fila"
      : `HTTP ${anonResponse.status} ${anonResponse.error ?? ""}`.trim(),
  );

  const receptionistEmail = (
    args["receptionist-email"] ??
    process.env.VERIFY_RECEPTIONIST_EMAIL ??
    ""
  ).trim();
  const receptionistPassword =
    args["receptionist-password"] ??
    process.env.VERIFY_RECEPTIONIST_PASSWORD;

  if (!receptionistEmail || !receptionistPassword) {
    for (const id of ["A33", "A34", "A35", "A56", "A57"]) {
      report(
        id,
        "Rol recepcionista",
        "SKIP",
        "define VERIFY_RECEPTIONIST_EMAIL/PASSWORD",
      );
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
      for (const id of ["A33", "A34", "A35", "A56", "A57"]) {
        report(
          id,
          "Rol recepcionista",
          "SKIP",
          `el usuario tiene rol ${role ?? "desconocido"}`,
        );
      }
    } else {
      const receptionistResponse = await callRpc({
        url,
        publicKey,
        accessToken: receptionist.accessToken,
        fn: "verify_access",
        body: { p_ci: memberReceptionist.ci, p_method: "manual" },
      });

      report(
        "A33",
        "El recepcionista puede verificar un CI vigente",
        receptionistResponse.ok &&
          receptionistResponse.row?.decision === "allowed"
          ? "PASS"
          : "FAIL",
        receptionistResponse.ok
          ? `${receptionistResponse.row.decision}/${receptionistResponse.row.reason}`
          : `HTTP ${receptionistResponse.status} ${receptionistResponse.error ?? ""}`.trim(),
      );

      const receptionistLogId = receptionistResponse.row?.log_id ?? null;

      if (receptionistLogId) {
        logIds.push(receptionistLogId);
        fixtures.logIds.push(receptionistLogId);
        const { data: receptionistLog } = await admin
          .from("access_logs")
          .select("user_id, decision, reason, method")
          .eq("id", receptionistLogId)
          .maybeSingle();

        report(
          "A34",
          "El log del recepcionista guarda su user_id",
          receptionistLog?.user_id === receptionist.userId
            ? "PASS"
            : "FAIL",
          `user_id=${receptionistLog?.user_id ?? "—"}`,
        );
      } else {
        report("A34", "El log del recepcionista guarda su user_id", "FAIL", "sin log");
      }

      await expectDenied(
        "A35",
        "El recepcionista no puede escribir access_logs directamente",
        receptionist.client.from("access_logs").insert({
          member_id: memberAllowed.id,
          decision: "denied",
          reason: "ci_not_found",
          method: "manual",
          user_id: receptionist.userId,
        }),
      );

      // Ni el admin ni el recepcionista pueden forzar un segundo ingreso.
      const adminAfterReceptionist = await callRpc({
        url,
        publicKey,
        accessToken,
        fn: "verify_access",
        body: { p_ci: memberReceptionist.ci, p_method: "manual" },
      });
      report(
        "A56",
        "El admin no puede forzar el segundo ingreso del día",
        adminAfterReceptionist.ok &&
          adminAfterReceptionist.row?.decision === "denied" &&
          adminAfterReceptionist.row?.reason === "already_checked_in" &&
          adminAfterReceptionist.row?.log_id === null
          ? "PASS"
          : "FAIL",
        adminAfterReceptionist.ok
          ? `${adminAfterReceptionist.row.decision}/${adminAfterReceptionist.row.reason}`
          : `HTTP ${adminAfterReceptionist.status} ${adminAfterReceptionist.error ?? ""}`.trim(),
      );

      const receptionistDuplicate = await callRpc({
        url,
        publicKey,
        accessToken: receptionist.accessToken,
        fn: "verify_access",
        body: { p_ci: memberAllowed.ci, p_method: "manual" },
      });
      report(
        "A57",
        "El recepcionista tampoco puede forzar un segundo ingreso del día",
        receptionistDuplicate.ok &&
          receptionistDuplicate.row?.decision === "denied" &&
          receptionistDuplicate.row?.reason === "already_checked_in" &&
          receptionistDuplicate.row?.log_id === null
          ? "PASS"
          : "FAIL",
        receptionistDuplicate.ok
          ? `${receptionistDuplicate.row.decision}/${receptionistDuplicate.row.reason}`
          : `HTTP ${receptionistDuplicate.status} ${receptionistDuplicate.error ?? ""}`.trim(),
      );
    }
  }

  const noProfileEmail = `verify-access-${runId}@example.invalid`;
  const noProfilePassword = `Tmp-${runId}-Aa1!`;

  try {
    const { data: createdUser, error: createUserError } =
      await admin.auth.admin.createUser({
        email: noProfileEmail,
        password: noProfilePassword,
        email_confirm: true,
      });

    if (createUserError || !createdUser.user) {
      report(
        "A36",
        "Un usuario sin perfil recibe 42501",
        "SKIP",
        createUserError?.message ?? "no se pudo crear la cuenta temporal",
      );
    } else {
      fixtures.authUserIds.push(createdUser.user.id);

      const noProfileSession = await login(
        url,
        publicKey,
        noProfileEmail,
        noProfilePassword,
      );
      const noProfileResponse = await callRpc({
        url,
        publicKey,
        accessToken: noProfileSession.accessToken,
        fn: "verify_access",
        body: { p_ci: memberAllowed.ci, p_method: "manual" },
      });

      report(
        "A36",
        "Un usuario sin perfil recibe 42501",
        !noProfileResponse.ok &&
          /insufficient_privilege|42501/i.test(noProfileResponse.raw)
          ? "PASS"
          : "FAIL",
        noProfileResponse.ok
          ? "obtuvo una fila"
          : `HTTP ${noProfileResponse.status} ${noProfileResponse.error ?? ""}`.trim(),
      );
    }
  } catch (error) {
    report(
      "A36",
      "Un usuario sin perfil recibe 42501",
      "SKIP",
      error instanceof Error ? error.message.slice(0, 120) : "error al crear la cuenta",
    );
  }

  // ---------------------------------------------------------------------------
  // Lectura del historial: día, filtros y contadores
  // ---------------------------------------------------------------------------
  const boundsResponse = await callRpc({
    url,
    publicKey,
    accessToken,
    fn: "gym_day_bounds",
    body: { p_date: today },
  });
  const bounds = boundsResponse.row;
  const startAt = bounds?.start_at;
  const endAt = bounds?.end_at;
  const validBounds =
    boundsResponse.ok &&
    (bounds?.day ?? "").slice(0, 10) === today &&
    Number.isFinite(Date.parse(startAt ?? "")) &&
    Number.isFinite(Date.parse(endAt ?? "")) &&
    Date.parse(startAt) < Date.parse(endAt);

  report(
    "A37",
    "gym_day_bounds devuelve el rango del día del gimnasio",
    validBounds ? "PASS" : "FAIL",
    validBounds
      ? `${bounds.day} · ${bounds.start_at} → ${bounds.end_at}`
      : `HTTP ${boundsResponse.status} ${boundsResponse.error ?? ""}`.trim(),
  );

  const allLogIds = [...new Set(logIds)];
  const { data: historyRows, error: historyError } = await adminClient
    .from("access_logs")
    .select(
      "id, member_id, decision, reason, method, checked_at, members ( name, ci ), gym_users ( full_name )",
    )
    .gte("checked_at", startAt)
    .lt("checked_at", endAt)
    .in("id", allLogIds);

  if (historyError) {
    report("A38", "El historial filtra por día y une miembro/usuario", "FAIL", historyError.message);
  } else {
    const rows = historyRows ?? [];
    const allInside =
      rows.length === allLogIds.length &&
      rows.every(
        (row) =>
          Date.parse(row.checked_at) >= Date.parse(startAt) &&
          Date.parse(row.checked_at) < Date.parse(endAt),
      );

    report(
      "A38",
      "El historial filtra por día y une miembro/usuario",
      allInside ? "PASS" : "FAIL",
      `filas=${rows.length}, esperadas=${allLogIds.length}`,
    );

    const allowedCount = rows.filter((row) => row.decision === "allowed").length;
    const deniedCount = rows.filter((row) => row.decision === "denied").length;

    report(
      "A39",
      "Los contadores de hoy coinciden con los intentos registrados",
      allowedCount + deniedCount === allLogIds.length
        ? "PASS"
        : "FAIL",
      `total=${rows.length}, permitidos=${allowedCount}, denegados=${deniedCount}`,
    );
  }

  const searchQuery = await adminClient
    .from("access_logs")
    .select("id, members!inner ( name, ci )")
    .or(`name.ilike.%${runId}%,ci.ilike.%${runId}%`, {
      referencedTable: "members",
    })
    .in("id", allLogIds);

  if (searchQuery.error) {
    report("A40", "La búsqueda del historial por nombre o CI funciona", "FAIL", searchQuery.error.message);
  } else {
    const rows = searchQuery.data ?? [];
    const everyRowMatches = rows.every((row) => {
      const member = Array.isArray(row.members) ? row.members[0] : row.members;
      return (
        (member?.name ?? "").includes(runId) ||
        (member?.ci ?? "").includes(runId)
      );
    });

    report(
      "A40",
      "La búsqueda del historial por nombre o CI funciona",
      rows.length > 0 && everyRowMatches ? "PASS" : "FAIL",
      `coincidencias=${rows.length}`,
    );
  }

  // ---------------------------------------------------------------------------
  // Rutas protegidas sin sesión
  // ---------------------------------------------------------------------------
  const baseUrl = (args["base-url"] ?? DEFAULT_BASE_URL).replace(/\/$/, "");

  for (const [id, path] of [
    ["A41", "/dashboard/access-control"],
    ["A42", "/dashboard/access-history"],
  ]) {
    try {
      const response = await fetch(`${baseUrl}${path}`, {
        redirect: "manual",
        signal: AbortSignal.timeout(5_000),
      });
      const location = response.headers.get("location") ?? "";

      report(
        id,
        `${path} redirige a /login sin sesión`,
        response.status >= 300 &&
          response.status < 400 &&
          location.includes("/login")
          ? "PASS"
          : "FAIL",
        `HTTP ${response.status} → ${location || "sin Location"}`,
      );
    } catch {
      report(
        id,
        `${path} redirige a /login sin sesión`,
        "SKIP",
        `servidor no disponible en ${baseUrl}`,
      );
    }
  }

  // Criterios que requieren navegador.
  report(
    "U1",
    "UI: recepción muestra reloj del gimnasio, micrófono, campo CI y teclado",
    "MANUAL",
    "abrir /dashboard/access-control",
  );
  report(
    "U2",
    "UI: el dictado llena el campo editable y no verifica automáticamente",
    "MANUAL",
    "dictar un CI y revisar que no se envía solo",
  );
  report(
    "U3",
    "UI: sin Web Speech el flujo manual sigue completo",
    "MANUAL",
    "probar en un navegador sin reconocimiento de voz",
  );
  report(
    "U4",
    "UI: resultado permitido con verde, nombre, foto o iniciales, CI parcial, plan, vencimiento y hora",
    "MANUAL",
    "verificar un miembro vigente",
  );
  report(
    "U5",
    "UI: resultado denegado con rojo y el mensaje exacto del motivo",
    "MANUAL",
    "verificar un CI inexistente y uno vencido",
  );
  report(
    "U6",
    "UI: resultado con cuenta atrás de 8 s, «Nuevo ingreso», Esc y foco en el campo",
    "MANUAL",
    "esperar el cierre automático y probar Esc",
  );
  report(
    "U7",
    "UI: historial paginado de 20 con filtros y estado vacío",
    "MANUAL",
    "abrir /dashboard/access-history",
  );
  report(
    "U8",
    "UI: tarjetas de intentos, permitidos y denegados de hoy en la zona del gimnasio",
    "MANUAL",
    "comparar con los registros recientes",
  );
  report(
    "U9",
    "UI: el sidebar muestra Control de acceso e Historial de accesos para ambos roles",
    "MANUAL",
    "entrar como admin y como recepcionista",
  );
  report(
    "U10",
    "Parser de dictado validado",
    "MANUAL",
    "npm run check:spoken-ci",
  );
  report(
    "U11",
    "lint, typecheck y build sin errores",
    "MANUAL",
    "npm run lint && npm run typecheck && npm run build",
  );
  report(
    "U12",
    "UI: el duplicado muestra rojo, «ACCESO DENEGADO», «El miembro ya se registró hoy», nombre, CI enmascarado y hora del primer ingreso",
    "MANUAL",
    "verificar dos veces el mismo CI en /dashboard/access-control",
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help === "true") {
    console.log(`
Fit IA — Verificación del control de acceso por CI (specs 03 y 04)

  npm run verify:access
  npm run verify:access -- --base-url http://localhost:3000

Variables:
  VERIFY_ADMIN_EMAIL            Correo de una cuenta admin real.
  VERIFY_ADMIN_PASSWORD         Contraseña de esa cuenta.
  VERIFY_RECEPTIONIST_EMAIL     Correo de una cuenta recepcionista (opcional).
  VERIFY_RECEPTIONIST_PASSWORD  Contraseña de esa cuenta (opcional).

Argumentos:
  --email / --password                      Alternativa a las variables del admin.
  --receptionist-email / --receptionist-password
  --base-url <url>                          Servidor para probar las rutas sin sesión.
  --keep                                    No borra los datos de prueba.

El script crea dos planes, los miembros necesarios con sus suscripciones y una
cuenta temporal sin perfil, y al terminar elimina todo salvo con --keep. Las RPC
se ejecutan con el token del usuario real; service_role solo prepara y limpia
los fixtures y comprueba las restricciones de tabla.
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
    logIds: [],
    authUserIds: [],
  };

  console.log("\nFit IA — Verificación del control de acceso (specs 03 y 04)\n");
  console.log(`Proyecto:  ${url}`);
  console.log(`Zona:      ${timeZone}`);
  console.log(`Hoy:       ${today}`);
  console.log(`Usuario:   ${email} (admin)\n`);

  try {
    await verify({
      url,
      publicKey,
      admin,
      adminClient: adminSession.client,
      accessToken: adminSession.accessToken,
      adminUserId: adminSession.userId,
      fixtures,
      today,
      args,
    });
  } finally {
    if (args.keep === "true") {
      console.log("\nDatos de prueba conservados (--keep):");
      console.log(`  Miembros:    ${fixtures.memberIds.join(", ") || "—"}`);
      console.log(`  Planes:      ${fixtures.membershipIds.join(", ") || "—"}`);
      console.log(`  Logs:        ${fixtures.logIds.join(", ") || "—"}`);
      console.log(`  Cuentas:     ${fixtures.authUserIds.join(", ") || "—"}`);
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

  const counts = results.reduce(
    (accumulator, result) => {
      accumulator[result.status] = (accumulator[result.status] ?? 0) + 1;
      return accumulator;
    },
    {},
  );

  console.log(
    `\nResumen: ${counts.PASS ?? 0} PASS · ${counts.FAIL ?? 0} FAIL · ${
      counts.SKIP ?? 0
    } SKIP · ${counts.MANUAL ?? 0} MANUAL\n`,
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
