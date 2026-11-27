#!/usr/bin/env node
/**
 * Prueba de concurrencia de reservas de Fit IA.
 *
 * Prepara una sesión con capacidad 1 y N miembros con membresía vigente, inicia
 * sesión con un usuario real (email/contraseña) y dispara N llamadas simultáneas
 * a `book_class_session`. El resultado esperado es exactamente 1 `booked` y
 * N-1 `capacity_full`; cualquier otro resultado (o más de una reserva viva)
 * hace que el script termine con código 1.
 *
 * Uso:
 *   CONCURRENCY_EMAIL=admin@fitia.bo CONCURRENCY_PASSWORD=... \
 *     npm run check-booking-concurrency -- --contenders 8
 *
 * También admite `--email` y `--password` (la contraseña en argumentos queda
 * visible en el historial del shell; se recomienda la variable de entorno).
 *
 * Requiere NEXT_PUBLIC_SUPABASE_URL, la clave pública
 * (NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY o NEXT_PUBLIC_SUPABASE_ANON_KEY) y
 * SUPABASE_SERVICE_ROLE_KEY. La clave de servicio solo se usa para crear y
 * limpiar los datos de prueba en este proceso de Node.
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

const DEFAULT_CONTENDERS = 8;
const MAX_CONTENDERS = 50;
const CLASS_DURATION_MINUTES = 45;
const PLAN_DURATION_DAYS = 30;

function parseArgs(argv) {
  const values = {};
  const positional = [];

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (
      arg === "--email" ||
      arg === "--password" ||
      arg === "--contenders"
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
      continue;
    }

    if (!arg.startsWith("--")) {
      positional.push(arg);
    }
  }

  if (!values.email && positional[0]) {
    values.email = positional[0];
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
          "No hay terminal interactiva para ocultar la contraseña. Define CONCURRENCY_PASSWORD y vuelve a ejecutar el script.",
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

function fail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exitCode = 1;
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

  return { hours, minutes, total: hours * 60 + minutes };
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
        `El horario del gimnasio (${config.opening_time}–${config.closing_time}) no deja espacio para una clase de ${CLASS_DURATION_MINUTES} minutos. Amplía el horario en Configuración y vuelve a intentarlo.`,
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

  return { url, publicKey, serviceKey };
}

/**
 * Llamada directa a PostgREST con el token del usuario autenticado. Se usa
 * `fetch` en lugar del cliente de Supabase para que cada contendiente sea una
 * petición HTTP independiente y realmente simultánea.
 */
async function bookOnce({ url, publicKey, accessToken, memberId, sessionId }) {
  const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/rpc/book_class_session`, {
    method: "POST",
    headers: {
      apikey: publicKey,
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      p_member_id: memberId,
      p_class_session_id: sessionId,
    }),
    signal: AbortSignal.timeout(30_000),
  });

  const text = await response.text();

  if (!response.ok) {
    return {
      outcome: `http_${response.status}`,
      error: text.slice(0, 300),
    };
  }

  let payload;

  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    return { outcome: "invalid_response", error: text.slice(0, 300) };
  }

  const row = Array.isArray(payload) ? payload[0] : payload;
  return { outcome: row?.outcome ?? "empty_response", row };
}

async function cleanup(admin, fixtures) {
  const errors = [];

  if (fixtures.sessionId) {
    // Borra en cascada las reservas de la sesión de prueba.
    const { error } = await admin
      .from("class_sessions")
      .delete()
      .eq("id", fixtures.sessionId);

    if (error) {
      errors.push(`sesión: ${error.message}`);
    }
  }

  if (fixtures.classId) {
    const { error } = await admin
      .from("classes")
      .delete()
      .eq("id", fixtures.classId);

    if (error) {
      errors.push(`clase: ${error.message}`);
    }
  }

  if (fixtures.memberIds.length > 0) {
    // Borra en cascada sus member_memberships.
    const { error } = await admin
      .from("members")
      .delete()
      .in("id", fixtures.memberIds);

    if (error) {
      errors.push(`miembros: ${error.message}`);
    }
  }

  if (fixtures.membershipId) {
    const { error } = await admin
      .from("memberships")
      .delete()
      .eq("id", fixtures.membershipId);

    if (error) {
      errors.push(`plan: ${error.message}`);
    }
  }

  return errors;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help === "true") {
    console.log(`
Fit IA — Prueba de concurrencia de reservas

  npm run check-booking-concurrency
  npm run check-booking-concurrency -- --contenders 12

Variables:
  CONCURRENCY_EMAIL      Correo de un admin o recepcionista real.
  CONCURRENCY_PASSWORD   Contraseña de esa cuenta.

Argumentos:
  --email <correo>       Alternativa a CONCURRENCY_EMAIL.
  --password <clave>     Alternativa a CONCURRENCY_PASSWORD (queda en el historial).
  --contenders <n>       Peticiones simultáneas (2–${MAX_CONTENDERS}, por defecto ${DEFAULT_CONTENDERS}).
  --keep                 No borra los datos de prueba al terminar.

El script crea una clase, una sesión de capacidad 1, un plan y N miembros con
membresía vigente. Al terminar elimina todo, salvo con --keep.
`);
    return;
  }

  const { url, publicKey, serviceKey } = requireEnv();
  const contenders = Number.parseInt(
    args.contenders ?? String(DEFAULT_CONTENDERS),
    10,
  );

  if (!Number.isFinite(contenders) || contenders < 2 || contenders > MAX_CONTENDERS) {
    throw new Error(
      `--contenders debe ser un número entre 2 y ${MAX_CONTENDERS}.`,
    );
  }

  const email = (
    args.email ??
    process.env.CONCURRENCY_EMAIL ??
    (stdin.isTTY
      ? await askText("Correo del usuario de prueba: ")
      : "")
  ).trim();

  if (!email) {
    throw new Error("Indica el correo con CONCURRENCY_EMAIL o --email.");
  }

  let password = args.password ?? process.env.CONCURRENCY_PASSWORD;

  if (!password && stdin.isTTY) {
    password = await askHidden("Contraseña: ");
  }

  if (!password) {
    throw new Error(
      "Define CONCURRENCY_PASSWORD (o pasa --password) con la contraseña de la cuenta.",
    );
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const fixtures = { classId: null, sessionId: null, membershipId: null, memberIds: [] };
  const keep = args.keep === "true";

  try {
    console.log("\nFit IA — Prueba de concurrencia de reservas\n");

    const runId = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)
      .toString(36)
      .padStart(3, "0")}`;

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
    const sessionDate = addDaysISO(today, 3);
    const startTime = pickStartTime(config);

    const { data: gymClass, error: classError } = await admin
      .from("classes")
      .insert({
        name: `Prueba concurrencia ${runId}`,
        instructor: "Prueba automática",
        duration_minutes: CLASS_DURATION_MINUTES,
        is_active: true,
      })
      .select("id")
      .single();

    if (classError) {
      throw new Error(`No se pudo crear la clase de prueba: ${classError.message}`);
    }

    fixtures.classId = gymClass.id;

    const { data: session, error: sessionError } = await admin
      .from("class_sessions")
      .insert({
        class_id: gymClass.id,
        session_date: sessionDate,
        start_time: startTime,
        capacity: 1,
        status: "scheduled",
      })
      .select("id")
      .single();

    if (sessionError) {
      throw new Error(
        `No se pudo crear la sesión de prueba: ${sessionError.message}`,
      );
    }

    fixtures.sessionId = session.id;

    const { data: plan, error: planError } = await admin
      .from("memberships")
      .insert({
        name: `Plan concurrencia ${runId}`,
        price: 100,
        duration_days: PLAN_DURATION_DAYS,
        benefits: [],
        is_active: true,
      })
      .select("id")
      .single();

    if (planError) {
      throw new Error(`No se pudo crear el plan de prueba: ${planError.message}`);
    }

    fixtures.membershipId = plan.id;

    const membersPayload = Array.from({ length: contenders }, (_, index) => ({
      name: `Concurrencia ${index + 1} ${runId}`,
      ci: `C${runId}${index + 1}`.slice(0, 20),
      status: "active",
    }));

    const { data: members, error: membersError } = await admin
      .from("members")
      .insert(membersPayload)
      .select("id, ci");

    if (membersError) {
      throw new Error(`No se pudieron crear los miembros: ${membersError.message}`);
    }

    if (!members || members.length !== contenders) {
      throw new Error(
        `Se esperaban ${contenders} miembros y se crearon ${members?.length ?? 0}.`,
      );
    }

    fixtures.memberIds = members.map((member) => member.id);

    const { error: subscriptionError } = await admin
      .from("member_memberships")
      .insert(
        members.map((member) => ({
          member_id: member.id,
          membership_id: plan.id,
          start_date: today,
          end_date: addDaysISO(today, PLAN_DURATION_DAYS),
          price_at_purchase: 100,
          status: "active",
        })),
      );

    if (subscriptionError) {
      throw new Error(
        `No se pudieron crear las suscripciones de prueba: ${subscriptionError.message}`,
      );
    }

    console.log(`Proyecto:      ${url}`);
    console.log(`Zona horaria:  ${timeZone}`);
    console.log(`Sesión:        ${session.id}`);
    console.log(`Fecha y hora:  ${sessionDate} ${startTime}`);
    console.log(`Capacidad:     1`);
    console.log(`Contendientes: ${contenders}\n`);

    const anon = createClient(url, publicKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: authData, error: authError } =
      await anon.auth.signInWithPassword({ email, password });

    if (authError || !authData.session) {
      throw new Error(
        `No se pudo iniciar sesión como ${email}: ${
          authError?.message ?? "sin sesión"
        }`,
      );
    }

    const accessToken = authData.session.access_token;

    const { data: profile, error: profileError } = await admin
      .from("gym_users")
      .select("role")
      .eq("id", authData.user.id)
      .maybeSingle();

    if (profileError) {
      throw new Error(`No se pudo leer el perfil del usuario: ${profileError.message}`);
    }

    if (!profile || (profile.role !== "admin" && profile.role !== "receptionist")) {
      throw new Error(
        `${email} no tiene rol admin ni receptionist en gym_users; el RPC rechazaría las reservas con insufficient_privilege.`,
      );
    }

    console.log(`Usuario:       ${email} (${profile.role})`);
    console.log("Disparando peticiones simultáneas...\n");

    const started = Date.now();
    const results = await Promise.all(
      members.map((member, index) =>
        bookOnce({
          url,
          publicKey,
          accessToken,
          memberId: member.id,
          sessionId: session.id,
        }).then((result) => ({
          index: index + 1,
          memberId: member.id,
          ...result,
        })),
      ),
    );
    const elapsed = Date.now() - started;

    for (const result of results) {
      const detail = result.error ? ` (${result.error})` : "";
      console.log(
        `  ${String(result.index).padStart(2, " ")}. ${result.outcome}${detail}`,
      );
    }

    const booked = results.filter((result) => result.outcome === "booked").length;
    const capacityFull = results.filter(
      (result) => result.outcome === "capacity_full",
    ).length;

    const { count: liveBookings, error: countError } = await admin
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("class_session_id", session.id)
      .neq("status", "cancelled");

    if (countError) {
      throw new Error(`No se pudo contar las reservas: ${countError.message}`);
    }

    console.log(`\nDuración:      ${elapsed} ms`);
    console.log(`Reservas vivas en la sesión: ${liveBookings ?? 0}\n`);

    const failures = [];

    if (booked !== 1) {
      failures.push(`se esperaba 1 "booked" y hubo ${booked}`);
    }

    if (capacityFull !== contenders - 1) {
      failures.push(
        `se esperaban ${contenders - 1} "capacity_full" y hubo ${capacityFull}`,
      );
    }

    if (liveBookings !== 1) {
      failures.push(`la base de datos tiene ${liveBookings ?? 0} reservas vivas`);
    }

    if (failures.length > 0) {
      fail(`La prueba falló: ${failures.join("; ")}.`);
    } else {
      console.log(
        `✔ Correcto: 1 reserva confirmada y ${contenders - 1} rechazos por cupo lleno.`,
      );
      console.log("  El bloqueo FOR UPDATE evita el sobrecupo.\n");
    }
  } finally {
    if (keep) {
      console.log("\nDatos de prueba conservados (--keep):");
      console.log(`  Clase:          ${fixtures.classId ?? "—"}`);
      console.log(`  Sesión:         ${fixtures.sessionId ?? "—"}`);
      console.log(`  Plan:           ${fixtures.membershipId ?? "—"}`);
      console.log(`  Miembros:       ${fixtures.memberIds.join(", ") || "—"}`);
      console.log(
        "\nRecuerda eliminarlos para no dejar datos ficticios en la base.\n",
      );
    } else if (
      fixtures.classId ||
      fixtures.sessionId ||
      fixtures.membershipId ||
      fixtures.memberIds.length > 0
    ) {
      console.log("Limpiando datos de prueba...");
      const errors = await cleanup(admin, fixtures);

      if (errors.length > 0) {
        console.error(
          `\n✖ No se pudieron eliminar todos los datos de prueba:\n  ${errors.join("\n  ")}\n`,
        );
        process.exitCode = 1;
      } else {
        console.log("✔ Datos de prueba eliminados.\n");
      }
    }
  }
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : String(error));
});
