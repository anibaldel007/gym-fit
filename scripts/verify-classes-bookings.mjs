#!/usr/bin/env node
/**
 * Verificación end-to-end del módulo de clases y reservas (spec 01).
 *
 * Ejercita contra la base real los criterios que la verificación estática no
 * puede demostrar: contrato de las RPC, cupos, membresías, asistencia,
 * cancelaciones, filtros del listado y rechazo de escrituras directas.
 *
 * Uso:
 *   VERIFY_ADMIN_EMAIL=admin@fitia.bo VERIFY_ADMIN_PASSWORD=... \
 *     npm run verify:classes-bookings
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
 * Los criterios que dependen de la interfaz (pestañas, calendario, clic en un
 * evento) se listan como MANUAL: este script no abre un navegador.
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

const CLASS_DURATION_MINUTES = 45;
const PLAN_DURATION_DAYS = 30;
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

function parseTime(value) {
  if (typeof value !== "string") {
    return null;
  }

  const match = /^(\d{1,2}):(\d{2})/.exec(value);

  if (!match) {
    return null;
  }

  const hours = Number.parseInt(match[1], 10);
  const minutes = Number.parseInt(match[2], 10);

  if (hours > 23 || minutes > 59) {
    return null;
  }

  return { total: hours * 60 + minutes };
}

function formatTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60)
    .toString()
    .padStart(2, "0");
  const minutes = (totalMinutes % 60).toString().padStart(2, "0");
  return `${hours}:${minutes}:00`;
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

function pickStartTime(config) {
  const opening = parseTime(config?.opening_time);
  const closing = parseTime(config?.closing_time);

  if (opening && closing && closing.total > opening.total) {
    if (opening.total + CLASS_DURATION_MINUTES > closing.total) {
      throw new Error(
        `El horario del gimnasio (${config.opening_time}–${config.closing_time}) no deja espacio para una clase de ${CLASS_DURATION_MINUTES} minutos.`,
      );
    }

    return formatTime(opening.total);
  }

  return "10:00:00";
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
  report(id, label, "FAIL", `esperado ${expected}, obtenido ${got}${suffix}${error}`);
}

async function expectDenied(id, label, builder) {
  const { error } = await builder;

  if (error) {
    report(id, label, "PASS", `rechazado (${error.code ?? "sin código"})`);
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

async function countLiveBookings(admin, sessionId) {
  const { count, error } = await admin
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("class_session_id", sessionId)
    .neq("status", "cancelled");

  if (error) {
    throw new Error(`No se pudieron contar las reservas: ${error.message}`);
  }

  return count ?? 0;
}

async function bookingStatus(admin, bookingId) {
  const { data, error } = await admin
    .from("bookings")
    .select("status")
    .eq("id", bookingId)
    .maybeSingle();

  if (error) {
    throw new Error(`No se pudo leer la reserva: ${error.message}`);
  }

  return data?.status ?? null;
}

async function sessionDate(admin, sessionId) {
  const { data, error } = await admin
    .from("class_sessions")
    .select("session_date")
    .eq("id", sessionId)
    .maybeSingle();

  if (error) {
    throw new Error(`No se pudo leer la sesión: ${error.message}`);
  }

  return data?.session_date ?? null;
}

async function cleanup(admin, fixtures) {
  const errors = [];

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

  if (fixtures.memberIds.length > 0) {
    const { error } = await admin
      .from("members")
      .delete()
      .in("id", fixtures.memberIds);

    if (error) {
      errors.push(`miembros: ${error.message}`);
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

async function verify(context) {
  const {
    url,
    publicKey,
    admin,
    adminClient,
    accessToken,
    fixtures,
    today,
    baseTime,
    closing,
    args,
  } = context;

  const runId = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)
    .toString(36)
    .padStart(3, "0")}`;

  const planOn = await createPlan(admin, fixtures, `Plan verificación ${runId}`, true);
  const planOff = await createPlan(admin, fixtures, `Plan inactivo ${runId}`, false);
  const gymClass = await createClass(admin, fixtures, `Verificación ${runId}`);

  const members = await admin
    .from("members")
    .insert([
      { name: `Activo ${runId}`, ci: `V${runId}1`, status: "active" },
      { name: `Segundo ${runId}`, ci: `V${runId}2`, status: "active" },
      { name: `Inactivo ${runId}`, ci: `V${runId}3`, status: "inactive" },
      { name: `Sin plan ${runId}`, ci: `V${runId}4`, status: "active" },
      { name: `Plan off ${runId}`, ci: `V${runId}5`, status: "active" },
      { name: `Futuro ${runId}`, ci: `V${runId}6`, status: "active" },
      { name: `Vencido ${runId}`, ci: `V${runId}7`, status: "active" },
    ])
    .select("id, name, ci");

  if (members.error || !members.data) {
    throw new Error(`No se pudieron crear los miembros: ${members.error?.message}`);
  }

  fixtures.memberIds.push(...members.data.map((member) => member.id));

  const membersByCi = new Map(
    members.data.map((member) => [member.ci, member]),
  );
  const memberOk = membersByCi.get(`V${runId}1`);
  const memberB = membersByCi.get(`V${runId}2`);
  const memberInactive = membersByCi.get(`V${runId}3`);
  const memberNoSub = membersByCi.get(`V${runId}4`);
  const memberPlanOff = membersByCi.get(`V${runId}5`);
  const memberFuture = membersByCi.get(`V${runId}6`);
  const memberExpired = membersByCi.get(`V${runId}7`);

  if (
    !memberOk ||
    !memberB ||
    !memberInactive ||
    !memberNoSub ||
    !memberPlanOff ||
    !memberFuture ||
    !memberExpired
  ) {
    throw new Error("No se pudieron identificar todos los miembros de prueba.");
  }

  await createSubscription(admin, memberOk.id, planOn.id, today, addDaysISO(today, PLAN_DURATION_DAYS));
  await createSubscription(admin, memberB.id, planOn.id, today, addDaysISO(today, PLAN_DURATION_DAYS));
  await createSubscription(admin, memberInactive.id, planOn.id, today, addDaysISO(today, PLAN_DURATION_DAYS));
  await createSubscription(admin, memberPlanOff.id, planOff.id, today, addDaysISO(today, PLAN_DURATION_DAYS));
  await createSubscription(admin, memberFuture.id, planOn.id, addDaysISO(today, 10), addDaysISO(today, 40));
  await createSubscription(admin, memberExpired.id, planOn.id, addDaysISO(today, -40), addDaysISO(today, -1));

  const rpc = (fn, body, token = accessToken) =>
    callRpc({ url, publicKey, accessToken: token, fn, body });

  // ---------------------------------------------------------------------------
  // C4 · Sesión programada visible en calendario y próximas sesiones
  // ---------------------------------------------------------------------------
  const futureSave = await rpc("save_class_session", {
    p_id: null,
    p_class_id: gymClass,
    p_session_date: addDaysISO(today, 3),
    p_start_time: baseTime,
    p_capacity: 3,
  });
  expectOutcome("C4a", "Programar sesión devuelve saved", futureSave, "saved");

  const sFuture = futureSave.row?.session_id ?? null;

  if (sFuture) {
    fixtures.sessionIds.push(sFuture);

    const { data: calendarRows, error: calendarError } = await adminClient
      .from("class_sessions")
      .select("id, session_date, start_time, capacity, status")
      .gte("session_date", today)
      .lte("session_date", addDaysISO(today, 7))
      .order("session_date", { ascending: true })
      .order("start_time", { ascending: true });

    if (calendarError) {
      report("C4b", "Sesión visible en el rango del calendario", "FAIL", calendarError.message);
    } else {
      const found = (calendarRows ?? []).some((row) => row.id === sFuture);
      report(
        "C4b",
        "Sesión visible en el rango del calendario",
        found ? "PASS" : "FAIL",
        found ? "presente en el rango de 7 días" : "no aparece en el rango",
      );
    }

    const { data: upcomingRows, error: upcomingError } = await adminClient
      .from("class_sessions")
      .select("id")
      .gte("session_date", today)
      .eq("status", "scheduled")
      .order("session_date", { ascending: true })
      .order("start_time", { ascending: true })
      .limit(20);

    if (upcomingError) {
      report("C4c", "Sesión visible en «Próximas sesiones»", "FAIL", upcomingError.message);
    } else {
      const found = (upcomingRows ?? []).some((row) => row.id === sFuture);
      report(
        "C4c",
        "Sesión visible en «Próximas sesiones»",
        found ? "PASS" : "FAIL",
        found ? "presente entre las programadas" : "no aparece entre las programadas",
      );
    }
  } else {
    report("C4b", "Sesión visible en el rango del calendario", "SKIP", "sin id de sesión");
    report("C4c", "Sesión visible en «Próximas sesiones»", "SKIP", "sin id de sesión");
  }

  if (!sFuture) {
    throw new Error("No se pudo crear la sesión base; se detiene la verificación.");
  }

  // ---------------------------------------------------------------------------
  // C13 · Reserva con membresía vigente descuenta cupo
  // ---------------------------------------------------------------------------
  const bookOk = await rpc("book_class_session", {
    p_member_id: memberOk.id,
    p_class_session_id: sFuture,
  });
  expectOutcome("C13", "Reserva con membresía vigente", bookOk, "booked");

  const memberOkBookingId = bookOk.row?.booking_id ?? null;
  const liveAfterFirst = await countLiveBookings(admin, sFuture);
  report(
    "C13b",
    "La reserva descuenta un cupo de inmediato",
    liveAfterFirst === 1 ? "PASS" : "FAIL",
    `reservas vivas=${liveAfterFirst}, disponibles=${3 - liveAfterFirst}`,
  );

  // ---------------------------------------------------------------------------
  // C12 · Ocupación = capacity − reservas no canceladas
  // ---------------------------------------------------------------------------
  const bookSecond = await rpc("book_class_session", {
    p_member_id: memberB.id,
    p_class_session_id: sFuture,
  });
  expectOutcome("C12a", "Segunda reserva ocupa otro cupo", bookSecond, "booked");

  const liveTwo = await countLiveBookings(admin, sFuture);
  report(
    "C12b",
    "Ocupación coincide con capacity − no canceladas",
    liveTwo === 2 ? "PASS" : "FAIL",
    `capacity=3, vivas=${liveTwo}, disponibles=${3 - liveTwo}`,
  );

  // ---------------------------------------------------------------------------
  // C15 · Reserva duplicada
  // ---------------------------------------------------------------------------
  const duplicate = await rpc("book_class_session", {
    p_member_id: memberOk.id,
    p_class_session_id: sFuture,
  });
  expectOutcome("C15", "Reservar dos veces devuelve already_booked", duplicate, "already_booked");

  // ---------------------------------------------------------------------------
  // C17a · Asistencia en sesión futura
  // ---------------------------------------------------------------------------
  const attendanceFuture = await rpc("set_booking_attendance", {
    p_booking_id: memberOkBookingId,
    p_attended: true,
  });
  expectOutcome("C17a", "Asistencia en sesión futura rechazada", attendanceFuture, "session_in_future");

  // ---------------------------------------------------------------------------
  // C16 · Cancelar reserva libera cupo y reactiva la misma fila
  // ---------------------------------------------------------------------------
  const cancelSecond = await rpc("cancel_booking", { p_booking_id: bookSecond.row?.booking_id });
  expectOutcome("C16a", "Cancelar reserva devuelve cancelled", cancelSecond, "cancelled");

  const liveAfterCancel = await countLiveBookings(admin, sFuture);
  report(
    "C16b",
    "Cancelar libera el cupo",
    liveAfterCancel === 1 ? "PASS" : "FAIL",
    `vivas=${liveAfterCancel}, disponibles=${3 - liveAfterCancel}`,
  );

  const cancelOk = await rpc("cancel_booking", { p_booking_id: memberOkBookingId });
  expectOutcome("C16c", "Cancelar la reserva propia", cancelOk, "cancelled");

  const rebook = await rpc("book_class_session", {
    p_member_id: memberOk.id,
    p_class_session_id: sFuture,
  });
  expectOutcome("C16d", "Volver a reservar devuelve booked", rebook, "booked");
  report(
    "C16e",
    "La reserva cancelada se reactiva en la misma fila",
    rebook.row?.booking_id === memberOkBookingId ? "PASS" : "FAIL",
    `booking_id ${rebook.row?.booking_id ?? "—"}`,
  );

  // ---------------------------------------------------------------------------
  // C14 · Membresía inválida
  // ---------------------------------------------------------------------------
  const inactiveBook = await rpc("book_class_session", {
    p_member_id: memberInactive.id,
    p_class_session_id: sFuture,
  });
  expectOutcome("C14a", "Miembro inactivo rechazado", inactiveBook, "member_inactive");

  const noSubBook = await rpc("book_class_session", {
    p_member_id: memberNoSub.id,
    p_class_session_id: sFuture,
  });
  expectOutcome("C14b", "Miembro sin suscripción rechazado", noSubBook, "membership_invalid");

  const planOffBook = await rpc("book_class_session", {
    p_member_id: memberPlanOff.id,
    p_class_session_id: sFuture,
  });
  expectOutcome("C14c", "Plan desactivado rechazado", planOffBook, "membership_invalid");

  const futureSubBook = await rpc("book_class_session", {
    p_member_id: memberFuture.id,
    p_class_session_id: sFuture,
  });
  expectOutcome("C14d", "Suscripción que aún no empieza rechazada", futureSubBook, "membership_invalid");

  const expiredBook = await rpc("book_class_session", {
    p_member_id: memberExpired.id,
    p_class_session_id: sFuture,
  });
  expectOutcome("C14e", "Suscripción vencida rechazada", expiredBook, "membership_invalid");

  // ---------------------------------------------------------------------------
  // C5 / C6 / C7 · Validaciones de programación
  // ---------------------------------------------------------------------------
  const pastSave = await rpc("save_class_session", {
    p_id: null,
    p_class_id: gymClass,
    p_session_date: addDaysISO(today, -1),
    p_start_time: baseTime,
    p_capacity: 2,
  });
  expectOutcome("C5", "Sesión en el pasado rechazada", pastSave, "session_in_past");

  if (closing) {
    const outsideSave = await rpc("save_class_session", {
      p_id: null,
      p_class_id: gymClass,
      p_session_date: addDaysISO(today, 10),
      p_start_time: formatTime(closing.total),
      p_capacity: 2,
    });
    expectOutcome("C6", "Sesión fuera del horario rechazada", outsideSave, "outside_opening_hours");
  } else {
    report("C6", "Sesión fuera del horario rechazada", "SKIP", "gym_config sin horario definido");
  }

  const dupFirst = await rpc("save_class_session", {
    p_id: null,
    p_class_id: gymClass,
    p_session_date: addDaysISO(today, 4),
    p_start_time: baseTime,
    p_capacity: 2,
  });
  expectOutcome("C7a", "Primera sesión en la franja", dupFirst, "saved");

  if (dupFirst.row?.session_id) {
    fixtures.sessionIds.push(dupFirst.row.session_id);
  }

  const dupSecond = await rpc("save_class_session", {
    p_id: null,
    p_class_id: gymClass,
    p_session_date: addDaysISO(today, 4),
    p_start_time: baseTime,
    p_capacity: 2,
  });
  expectOutcome("C7b", "Franja duplicada rechazada", dupSecond, "slot_taken");

  // ---------------------------------------------------------------------------
  // C8 · Edición de sesiones
  // ---------------------------------------------------------------------------
  const editSave = await rpc("save_class_session", {
    p_id: null,
    p_class_id: gymClass,
    p_session_date: addDaysISO(today, 5),
    p_start_time: baseTime,
    p_capacity: 2,
  });
  expectOutcome("C8a", "Crear sesión editable", editSave, "saved");

  const sEdit = editSave.row?.session_id ?? null;

  if (sEdit) {
    fixtures.sessionIds.push(sEdit);

    const newDate = addDaysISO(today, 6);
    const editUpdate = await rpc("save_class_session", {
      p_id: sEdit,
      p_class_id: gymClass,
      p_session_date: newDate,
      p_start_time: baseTime,
      p_capacity: 2,
    });
    expectOutcome("C8b", "Editar sesión scheduled", editUpdate, "saved");

    const persisted = await sessionDate(admin, sEdit);
    report(
      "C8c",
      "La edición persiste la nueva fecha",
      persisted === newDate ? "PASS" : "FAIL",
      `session_date=${persisted ?? "—"}`,
    );

    const cancelEdit = await rpc("set_class_session_status", {
      p_id: sEdit,
      p_status: "cancelled",
    });
    expectOutcome("C8d", "Cancelar la sesión editable", cancelEdit, "updated");

    const editCancelled = await rpc("save_class_session", {
      p_id: sEdit,
      p_class_id: gymClass,
      p_session_date: newDate,
      p_start_time: baseTime,
      p_capacity: 2,
    });
    expectOutcome("C8e", "Editar sesión cancelled rechazado", editCancelled, "session_not_editable");
  } else {
    report("C8b", "Editar sesión scheduled", "SKIP", "sin id de sesión");
    report("C8c", "La edición persiste la nueva fecha", "SKIP", "sin id de sesión");
    report("C8d", "Cancelar la sesión editable", "SKIP", "sin id de sesión");
    report("C8e", "Editar sesión cancelled rechazado", "SKIP", "sin id de sesión");
  }

  const sCancelledDirect = await createSessionDirect(
    admin,
    fixtures,
    gymClass,
    addDaysISO(today, 7),
    baseTime,
    2,
    "cancelled",
  );

  const editDirectCancelled = await rpc("save_class_session", {
    p_id: sCancelledDirect,
    p_class_id: gymClass,
    p_session_date: addDaysISO(today, 7),
    p_start_time: baseTime,
    p_capacity: 2,
  });
  expectOutcome("C8f", "Editar sesión cancelled (directa) rechazado", editDirectCancelled, "session_not_editable");

  // ---------------------------------------------------------------------------
  // C9 · Capacidad por debajo de las reservas
  // ---------------------------------------------------------------------------
  const capSave = await rpc("save_class_session", {
    p_id: null,
    p_class_id: gymClass,
    p_session_date: addDaysISO(today, 8),
    p_start_time: baseTime,
    p_capacity: 3,
  });
  expectOutcome("C9a", "Sesión para probar capacidad", capSave, "saved");

  const sCapacity = capSave.row?.session_id ?? null;

  if (sCapacity) {
    fixtures.sessionIds.push(sCapacity);

    await rpc("book_class_session", { p_member_id: memberOk.id, p_class_session_id: sCapacity });
    await rpc("book_class_session", { p_member_id: memberB.id, p_class_session_id: sCapacity });

    const lowerCapacity = await rpc("save_class_session", {
      p_id: sCapacity,
      p_class_id: gymClass,
      p_session_date: addDaysISO(today, 8),
      p_start_time: baseTime,
      p_capacity: 1,
    });
    expectOutcome("C9b", "Bajar capacidad por debajo de reservas rechazado", lowerCapacity, "capacity_below_bookings");
  } else {
    report("C9b", "Bajar capacidad por debajo de reservas rechazado", "SKIP", "sin id de sesión");
  }

  // ---------------------------------------------------------------------------
  // C18 · Cancelar sesión cancela sus reservas
  // ---------------------------------------------------------------------------
  const cancelSave = await rpc("save_class_session", {
    p_id: null,
    p_class_id: gymClass,
    p_session_date: addDaysISO(today, 9),
    p_start_time: baseTime,
    p_capacity: 3,
  });
  expectOutcome("C18a", "Sesión para cancelar en bloque", cancelSave, "saved");

  const sCancel = cancelSave.row?.session_id ?? null;

  if (sCancel) {
    fixtures.sessionIds.push(sCancel);

    const bookA = await rpc("book_class_session", { p_member_id: memberOk.id, p_class_session_id: sCancel });
    const bookB = await rpc("book_class_session", { p_member_id: memberB.id, p_class_session_id: sCancel });
    expectOutcome("C18b", "Reserva A antes de cancelar", bookA, "booked");
    expectOutcome("C18c", "Reserva B antes de cancelar", bookB, "booked");

    const cancelSession = await rpc("set_class_session_status", {
      p_id: sCancel,
      p_status: "cancelled",
    });
    expectOutcome("C18d", "Cancelar sesión devuelve updated", cancelSession, "updated");
    report(
      "C18e",
      "El RPC informa cuántas reservas canceló",
      cancelSession.row?.cancelled_bookings === 2 ? "PASS" : "FAIL",
      `cancelled_bookings=${cancelSession.row?.cancelled_bookings ?? "—"}`,
    );

    const statusA = await bookingStatus(admin, bookA.row?.booking_id);
    const statusB = await bookingStatus(admin, bookB.row?.booking_id);
    report(
      "C18f",
      "Las reservas de la sesión quedan canceladas",
      statusA === "cancelled" && statusB === "cancelled" ? "PASS" : "FAIL",
      `${statusA ?? "—"} / ${statusB ?? "—"}`,
    );
  } else {
    for (const id of ["C18b", "C18c", "C18d", "C18e", "C18f"]) {
      report(id, "Cancelación de sesión", "SKIP", "sin id de sesión");
    }
  }

  // ---------------------------------------------------------------------------
  // C19 · Completar sesión
  // ---------------------------------------------------------------------------
  const completeFutureSave = await rpc("save_class_session", {
    p_id: null,
    p_class_id: gymClass,
    p_session_date: addDaysISO(today, 11),
    p_start_time: baseTime,
    p_capacity: 2,
  });
  expectOutcome("C19a", "Sesión futura para completar", completeFutureSave, "saved");

  const sCompleteFuture = completeFutureSave.row?.session_id ?? null;

  if (sCompleteFuture) {
    fixtures.sessionIds.push(sCompleteFuture);

    const completeFuture = await rpc("set_class_session_status", {
      p_id: sCompleteFuture,
      p_status: "completed",
    });
    expectOutcome("C19b", "Completar una sesión futura rechazado", completeFuture, "session_in_future");
  } else {
    report("C19b", "Completar una sesión futura rechazado", "SKIP", "sin id de sesión");
  }

  const sCompletePast = await createSessionDirect(
    admin,
    fixtures,
    gymClass,
    addDaysISO(today, -1),
    baseTime,
    2,
    "scheduled",
  );

  const completePast = await rpc("set_class_session_status", {
    p_id: sCompletePast,
    p_status: "completed",
  });
  expectOutcome("C19c", "Completar una sesión pasada", completePast, "updated");

  const editCompleted = await rpc("save_class_session", {
    p_id: sCompletePast,
    p_class_id: gymClass,
    p_session_date: addDaysISO(today, -1),
    p_start_time: baseTime,
    p_capacity: 2,
  });
  expectOutcome("C8g", "Editar sesión completed rechazado", editCompleted, "session_not_editable");

  // ---------------------------------------------------------------------------
  // C17b/c/d · Asistencia en sesiones de hoy y pasadas
  // ---------------------------------------------------------------------------
  const sToday = await createSessionDirect(admin, fixtures, gymClass, today, baseTime, 2, "scheduled");
  const bToday = await createBookingDirect(admin, memberOk.id, sToday);

  const markToday = await rpc("set_booking_attendance", { p_booking_id: bToday, p_attended: true });
  expectOutcome("C17b", "Marcar asistencia en sesión de hoy", markToday, "updated");

  const revertToday = await rpc("set_booking_attendance", { p_booking_id: bToday, p_attended: false });
  expectOutcome("C17c", "Revertir asistencia el mismo día", revertToday, "updated");

  const sYesterday = await createSessionDirect(
    admin,
    fixtures,
    gymClass,
    addDaysISO(today, -1),
    baseTime,
    2,
    "scheduled",
  );
  const bYesterday = await createBookingDirect(admin, memberOk.id, sYesterday);

  const markPast = await rpc("set_booking_attendance", { p_booking_id: bYesterday, p_attended: true });
  expectOutcome("C17d", "Marcar asistencia en sesión pasada", markPast, "updated");

  const revertPast = await rpc("set_booking_attendance", { p_booking_id: bYesterday, p_attended: false });
  expectOutcome("C17e", "Revertir asistencia fuera del día", revertPast, "revert_window_closed");

  // ---------------------------------------------------------------------------
  // C3 · Eliminar clase
  // ---------------------------------------------------------------------------
  const emptyClass = await createClass(admin, fixtures, `Clase vacía ${runId}`);

  const deleteEmpty = await adminClient.from("classes").delete().eq("id", emptyClass);

  if (deleteEmpty.error) {
    report("C3a", "Eliminar clase sin sesiones", "FAIL", deleteEmpty.error.message);
  } else {
    fixtures.classIds = fixtures.classIds.filter((id) => id !== emptyClass);
    report("C3a", "Eliminar clase sin sesiones", "PASS", "eliminada");
  }

  const busyClass = await createClass(admin, fixtures, `Clase con sesiones ${runId}`);
  await createSessionDirect(admin, fixtures, busyClass, addDaysISO(today, 12), baseTime, 2, "scheduled");

  const deleteBusy = await adminClient.from("classes").delete().eq("id", busyClass);

  report(
    "C3b",
    "Eliminar clase con sesiones rechazado",
    deleteBusy.error?.code === "23503" ? "PASS" : "FAIL",
    deleteBusy.error
      ? `código ${deleteBusy.error.code ?? "—"}`
      : "la clase se eliminó (se esperaba 23503)",
  );

  // ---------------------------------------------------------------------------
  // C22 · Escrituras directas rechazadas
  // ---------------------------------------------------------------------------
  const sWrites = await createSessionDirect(
    admin,
    fixtures,
    gymClass,
    addDaysISO(today, 13),
    baseTime,
    2,
    "scheduled",
  );

  await expectDenied(
    "C22a",
    "INSERT directo en bookings rechazado",
    adminClient.from("bookings").insert({ member_id: memberOk.id, class_session_id: sWrites }),
  );
  if (memberOkBookingId) {
    await expectDenied(
      "C22b",
      "UPDATE directo en bookings rechazado",
      adminClient.from("bookings").update({ status: "cancelled" }).eq("id", memberOkBookingId),
    );
  } else {
    report("C22b", "UPDATE directo en bookings rechazado", "SKIP", "sin reserva de referencia");
  }
  await expectDenied(
    "C22c",
    "DELETE directo en bookings rechazado",
    adminClient.from("bookings").delete().eq("class_session_id", sWrites),
  );
  await expectDenied(
    "C22d",
    "INSERT directo en class_sessions rechazado",
    adminClient.from("class_sessions").insert({
      class_id: gymClass,
      session_date: addDaysISO(today, 14),
      start_time: baseTime,
      capacity: 1,
    }),
  );
  await expectDenied(
    "C22e",
    "UPDATE directo en class_sessions rechazado",
    adminClient.from("class_sessions").update({ capacity: 9 }).eq("id", sFuture),
  );
  await expectDenied(
    "C22f",
    "DELETE directo en class_sessions rechazado",
    adminClient.from("class_sessions").delete().eq("id", sWrites),
  );

  // ---------------------------------------------------------------------------
  // C20 · Filtros y paginación del listado (capa de datos)
  // ---------------------------------------------------------------------------
  const term = `Activo ${runId}`;
  const page = await adminClient
    .from("bookings")
    .select(
      `id, status, member_id, class_session_id, created_at,
       members!inner ( name, ci ),
       class_sessions!inner ( session_date, start_time, class_id )`,
      { count: "exact" },
    )
    .eq("status", "confirmed")
    .eq("class_sessions.class_id", gymClass)
    .gte("class_sessions.session_date", today)
    .lte("class_sessions.session_date", addDaysISO(today, 30))
    .or(`name.ilike.%${term}%,ci.ilike.%${term}%`, { referencedTable: "members" })
    .order("session_date", { referencedTable: "class_sessions", ascending: true })
    .order("start_time", { referencedTable: "class_sessions", ascending: true })
    .range(0, 14);

  if (page.error) {
    report("C20a", "Filtros del listado de reservas", "FAIL", page.error.message);
  } else {
    const rows = page.data ?? [];
    const onlyConfirmed = rows.every((row) => row.status === "confirmed");
    const withinPage = rows.length <= 15;
    const matchesTerm = rows.every((row) => {
      const member = Array.isArray(row.members) ? row.members[0] : row.members;
      return (
        (member?.name ?? "").includes(term) || (member?.ci ?? "").includes(term)
      );
    });

    report(
      "C20a",
      "Filtros del listado de reservas",
      (page.count ?? 0) > 0 && onlyConfirmed && matchesTerm ? "PASS" : "FAIL",
      `count=${page.count ?? 0}, filas=${rows.length}`,
    );
    report(
      "C20b",
      "Página de 15 en el listado",
      withinPage ? "PASS" : "FAIL",
      `filas devueltas=${rows.length}`,
    );
  }

  // ---------------------------------------------------------------------------
  // C21 · Route Handler sin autenticación
  // ---------------------------------------------------------------------------
  const baseUrl = (args["base-url"] ?? DEFAULT_BASE_URL).replace(/\/$/, "");

  try {
    const response = await fetch(
      `${baseUrl}/api/class-sessions?from=${today}&to=${addDaysISO(today, 7)}`,
      { signal: AbortSignal.timeout(5_000) },
    );

    report(
      "C21",
      "/api/class-sessions responde 401 sin sesión",
      response.status === 401 ? "PASS" : "FAIL",
      `HTTP ${response.status}`,
    );
  } catch {
    report(
      "C21",
      "/api/class-sessions responde 401 sin sesión",
      "SKIP",
      `servidor no disponible en ${baseUrl}`,
    );
  }

  // ---------------------------------------------------------------------------
  // C23 · Rol recepcionista
  // ---------------------------------------------------------------------------
  const receptionistEmail = (
    args["receptionist-email"] ??
    process.env.VERIFY_RECEPTIONIST_EMAIL ??
    ""
  ).trim();
  const receptionistPassword =
    args["receptionist-password"] ?? process.env.VERIFY_RECEPTIONIST_PASSWORD;

  if (!receptionistEmail || !receptionistPassword) {
    for (const id of ["C23a", "C23b", "C23c"]) {
      report(id, "Rol recepcionista", "SKIP", "define VERIFY_RECEPTIONIST_EMAIL/PASSWORD");
    }
  } else {
    const receptionist = await login(url, publicKey, receptionistEmail, receptionistPassword);
    const role = await readRole(admin, receptionist.userId);

    if (role !== "receptionist") {
      for (const id of ["C23a", "C23b", "C23c"]) {
        report(id, "Rol recepcionista", "SKIP", `el usuario tiene rol ${role ?? "desconocido"}`);
      }
    } else {
      const forbiddenSave = await callRpc({
        url,
        publicKey,
        accessToken: receptionist.accessToken,
        fn: "save_class_session",
        body: {
          p_id: null,
          p_class_id: gymClass,
          p_session_date: addDaysISO(today, 15),
          p_start_time: baseTime,
          p_capacity: 2,
        },
      });

      if (forbiddenSave.row?.session_id) {
        fixtures.sessionIds.push(forbiddenSave.row.session_id);
      }

      report(
        "C23a",
        "Recepcionista no puede programar sesiones",
        !forbiddenSave.ok && /insufficient_privilege/i.test(forbiddenSave.raw) ? "PASS" : "FAIL",
        `HTTP ${forbiddenSave.status} ${forbiddenSave.error ?? ""}`.trim(),
      );

      const forbiddenCancel = await callRpc({
        url,
        publicKey,
        accessToken: receptionist.accessToken,
        fn: "set_class_session_status",
        body: { p_id: sFuture, p_status: "cancelled" },
      });

      report(
        "C23b",
        "Recepcionista no puede cancelar sesiones",
        !forbiddenCancel.ok && /insufficient_privilege/i.test(forbiddenCancel.raw) ? "PASS" : "FAIL",
        `HTTP ${forbiddenCancel.status} ${forbiddenCancel.error ?? ""}`.trim(),
      );

      const recSessionSave = await rpc("save_class_session", {
        p_id: null,
        p_class_id: gymClass,
        p_session_date: addDaysISO(today, 16),
        p_start_time: baseTime,
        p_capacity: 2,
      });

      if (recSessionSave.row?.session_id) {
        fixtures.sessionIds.push(recSessionSave.row.session_id);
      }

      const recBook = await callRpc({
        url,
        publicKey,
        accessToken: receptionist.accessToken,
        fn: "book_class_session",
        body: {
          p_member_id: memberOk.id,
          p_class_session_id: recSessionSave.row?.session_id,
        },
      });

      if (recSessionSave.row?.session_id) {
        expectOutcome("C23c", "Recepcionista sí puede registrar reservas", recBook, "booked");
      } else {
        report("C23c", "Recepcionista sí puede registrar reservas", "SKIP", "sin sesión de referencia");
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Hardening · anon sin EXECUTE sobre las RPC
  // ---------------------------------------------------------------------------
  const anonRpc = await callRpc({
    url,
    publicKey,
    accessToken: null,
    fn: "save_class_session",
    body: {
      p_id: null,
      p_class_id: gymClass,
      p_session_date: addDaysISO(today, 17),
      p_start_time: baseTime,
      p_capacity: 1,
    },
  });

  if (anonRpc.row?.session_id) {
    fixtures.sessionIds.push(anonRpc.row.session_id);
  }

  report(
    "H1",
    "anon sin EXECUTE sobre las RPC",
    /permission denied/i.test(anonRpc.raw) ? "PASS" : "FAIL",
    /permission denied/i.test(anonRpc.raw)
      ? "permission denied"
      : `todavía ejecuta la RPC (${anonRpc.error ?? "sin error"}). Aplica la migración 20261127103000.`,
  );
}

async function createClass(admin, fixtures, name) {
  const { data, error } = await admin
    .from("classes")
    .insert({
      name,
      instructor: "Verificación automática",
      duration_minutes: CLASS_DURATION_MINUTES,
      is_active: true,
    })
    .select("id")
    .single();

  if (error) {
    throw new Error(`No se pudo crear la clase: ${error.message}`);
  }

  fixtures.classIds.push(data.id);
  return data.id;
}

async function createPlan(admin, fixtures, name, isActive) {
  const { data, error } = await admin
    .from("memberships")
    .insert({
      name,
      price: 100,
      duration_days: PLAN_DURATION_DAYS,
      benefits: [],
      is_active: isActive,
    })
    .select("id")
    .single();

  if (error) {
    throw new Error(`No se pudo crear el plan: ${error.message}`);
  }

  fixtures.membershipIds.push(data.id);
  return data;
}

async function createSubscription(admin, memberId, membershipId, startDate, endDate) {
  const { error } = await admin.from("member_memberships").insert({
    member_id: memberId,
    membership_id: membershipId,
    start_date: startDate,
    end_date: endDate,
    price_at_purchase: 100,
    status: "active",
  });

  if (error) {
    throw new Error(`No se pudo crear la suscripción: ${error.message}`);
  }

  return true;
}

async function createSessionDirect(admin, fixtures, classId, sessionDateValue, startTime, capacity, status) {
  const { data, error } = await admin
    .from("class_sessions")
    .insert({
      class_id: classId,
      session_date: sessionDateValue,
      start_time: startTime,
      capacity,
      status,
    })
    .select("id")
    .single();

  if (error) {
    throw new Error(`No se pudo crear la sesión directa: ${error.message}`);
  }

  fixtures.sessionIds.push(data.id);
  return data.id;
}

async function createBookingDirect(admin, memberId, sessionId) {
  const { data, error } = await admin
    .from("bookings")
    .insert({ member_id: memberId, class_session_id: sessionId, status: "confirmed" })
    .select("id")
    .single();

  if (error) {
    throw new Error(`No se pudo crear la reserva directa: ${error.message}`);
  }

  return data.id;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help === "true") {
    console.log(`
Fit IA — Verificación de clases y reservas (spec 01)

  npm run verify:classes-bookings
  npm run verify:classes-bookings -- --base-url http://localhost:3000

Variables:
  VERIFY_ADMIN_EMAIL            Correo de una cuenta admin real.
  VERIFY_ADMIN_PASSWORD         Contraseña de esa cuenta.
  VERIFY_RECEPTIONIST_EMAIL     Correo de una cuenta recepcionista (opcional).
  VERIFY_RECEPTIONIST_PASSWORD  Contraseña de esa cuenta (opcional).

Argumentos:
  --email / --password                      Alternativa a las variables del admin.
  --receptionist-email / --receptionist-password
  --base-url <url>                          Servidor para probar /api/class-sessions.
  --keep                                    No borra los datos de prueba.

El script crea una clase, dos planes, siete miembros, varias sesiones y reservas
de prueba, y al terminar elimina todo salvo con --keep. Las RPC se ejecutan con
el token del usuario real; service_role solo prepara y limpia los fixtures.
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
    .select("timezone, opening_time, closing_time")
    .limit(1)
    .maybeSingle();

  if (configError) {
    throw new Error(`No se pudo leer gym_config: ${configError.message}`);
  }

  const timeZone = config?.timezone ?? "America/La_Paz";
  const today = todayInZone(timeZone);
  const baseTime = pickStartTime(config);
  const closing = parseTime(config?.closing_time);

  const fixtures = {
    classIds: [],
    sessionIds: [],
    membershipIds: [],
    memberIds: [],
  };

  console.log("\nFit IA — Verificación de clases y reservas (spec 01)\n");
  console.log(`Proyecto:  ${url}`);
  console.log(`Zona:      ${timeZone}`);
  console.log(`Hoy:       ${today}`);
  console.log(`Usuario:   ${email} (admin)`);
  console.log(`Hora base: ${baseTime}\n`);

  try {
    await verify({
      url,
      publicKey,
      admin,
      adminClient: adminSession.client,
      accessToken: adminSession.accessToken,
      fixtures,
      today,
      baseTime,
      closing,
      args,
    });
  } finally {
    if (args.keep === "true") {
      console.log("\nDatos de prueba conservados (--keep):");
      console.log(`  Clases:      ${fixtures.classIds.join(", ") || "—"}`);
      console.log(`  Sesiones:    ${fixtures.sessionIds.join(", ") || "—"}`);
      console.log(`  Planes:      ${fixtures.membershipIds.join(", ") || "—"}`);
      console.log(`  Miembros:    ${fixtures.memberIds.join(", ") || "—"}`);
      console.log("\nRecuerda eliminarlos para no dejar datos ficticios.\n");
    } else {
      const errors = await cleanup(admin, fixtures);

      if (errors.length > 0) {
        console.error(`\n✖ No se pudieron eliminar todos los datos: ${errors.join("; ")}\n`);
        process.exitCode = 1;
      } else {
        console.log("\n✔ Datos de prueba eliminados.");
      }
    }
  }

  // Criterios que requieren navegador.
  report("C1", "UI: pestañas Calendario/Clases con datos reales", "MANUAL", "abrir /dashboard/classes");
  report("C2", "UI: crear/editar/activar/desactivar sin recargar", "MANUAL", "probar en el navegador");
  report("C10", "UI: vistas mes/semana/día, locale es y colores", "MANUAL", "revisar el calendario");
  report("C11", "UI: clic en evento abre el detalle", "MANUAL", "revisar el calendario");
  report("C24", "Concurrencia: 1 booked y N-1 capacity_full", "MANUAL", "npm run check-booking-concurrency -- --contenders 10");
  report("C25", "lint, typecheck y build sin errores", "MANUAL", "npm run lint && npm run typecheck && npm run build");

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
    console.error("Revisa los criterios marcados con ✖ antes de aprobar la spec.\n");
  }
}

main().catch((error) => {
  console.error(`\n✖ ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
