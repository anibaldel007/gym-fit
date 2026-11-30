#!/usr/bin/env node
/**
 * Crea (o promueve) un usuario del staff de Fit IA: administrador o recepcionista.
 *
 * Uso interactivo:
 *   npm run create-admin
 *   npm run create-user -- --role receptionist
 *
 * Uso con argumentos:
 *   npm run create-admin -- --email admin@fitia.bo --name "Admin Fit IA"
 *   npm run create-user -- --role receptionist --email recepcion@fitia.bo --name "Recepción"
 *
 * La contraseña se solicita de forma oculta. En entornos no interactivos se
 * puede pasar con la variable de entorno STAFF_PASSWORD (o ADMIN_PASSWORD).
 *
 * Requiere SUPABASE_SERVICE_ROLE_KEY (o SUPABASE_SECRET_KEY) en .env / .env.local.
 * Esta clave nunca debe exponerse en el cliente ni en variables NEXT_PUBLIC_*.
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

function parseArgs(argv) {
  const values = {};
  const positional = [];

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (
      arg === "--email" ||
      arg === "--name" ||
      arg === "--password" ||
      arg === "--role"
    ) {
      values[arg.slice(2)] = argv[index + 1];
      index += 1;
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

  if (!values.name && positional[1]) {
    values.name = positional[1];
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
          "No hay una terminal interactiva para ocultar la contraseña. Define ADMIN_PASSWORD y vuelve a ejecutar el script.",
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
  process.exit(1);
}

async function findUserByEmail(supabase, email) {
  const perPage = 200;

  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage,
    });

    if (error) {
      throw new Error(`No se pudo listar los usuarios: ${error.message}`);
    }

    const found = data.users.find(
      (user) => user.email?.toLowerCase() === email,
    );

    if (found) {
      return found;
    }

    if (data.users.length < perPage) {
      return null;
    }
  }

  return null;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help === "true") {
    console.log(`
Fit IA — Crear usuario del staff

  npm run create-admin
  npm run create-user -- --role receptionist
  npm run create-user -- --role receptionist --email recepcion@fitia.bo --name "Recepción"

Roles válidos: admin (por defecto) y receptionist.
La contraseña se solicita de forma oculta (mínimo 8 caracteres).
También puedes definirla con STAFF_PASSWORD (o ADMIN_PASSWORD) para automatización.

Variables opcionales: STAFF_EMAIL, STAFF_NAME, STAFF_PASSWORD.
Alias heredados: ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD.
`);
    return;
  }

  const role = (args.role ?? process.env.STAFF_ROLE ?? "admin").trim();

  if (role !== "admin" && role !== "receptionist") {
    fail(`Rol no válido: ${role}. Usa "admin" o "receptionist".`);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;

  if (!url) {
    fail(
      "Falta NEXT_PUBLIC_SUPABASE_URL. Configúrala en .env o .env.local antes de ejecutar el script.",
    );
  }

  if (!serviceKey) {
    fail(
      "Falta SUPABASE_SERVICE_ROLE_KEY (o SUPABASE_SECRET_KEY). Es necesaria para crear usuarios desde el servidor. Agrégala en .env o .env.local y no la compartas ni la expongas en el cliente.",
    );
  }

  const email = (
    args.email ??
    process.env.STAFF_EMAIL ??
    process.env.ADMIN_EMAIL ??
    (await askText(`Correo del ${role === "admin" ? "administrador" : "recepcionista"}: `))
  )
    .trim()
    .toLowerCase();
  const fullName = (
    args.name ??
    process.env.STAFF_NAME ??
    process.env.ADMIN_NAME ??
    (await askText("Nombre completo: "))
  ).trim();

  let password =
    args.password ??
    process.env.STAFF_PASSWORD ??
    process.env.ADMIN_PASSWORD;

  if (!password) {
    password = await askHidden("Contraseña (mínimo 8 caracteres): ");
    const confirmation = await askHidden("Repite la contraseña: ");

    if (password !== confirmation) {
      fail("Las contraseñas no coinciden. No se creó ningún usuario.");
    }
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fail("El correo electrónico no es válido.");
  }

  if (fullName.length < 3) {
    fail("El nombre completo debe tener al menos 3 caracteres.");
  }

  if (password.length < 8) {
    fail("La contraseña debe tener al menos 8 caracteres.");
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  let userId;
  const existing = await findUserByEmail(supabase, email);

  if (existing) {
    console.log(
      `\nEl usuario ${email} ya existe. Se actualizará su acceso y su rol a ${role}…`,
    );

    const { data, error } = await supabase.auth.admin.updateUserById(
      existing.id,
      {
        password,
        email_confirm: true,
        app_metadata: { ...existing.app_metadata, role },
        user_metadata: { ...existing.user_metadata, full_name: fullName },
      },
    );

    if (error) {
      fail(`No se pudo actualizar el usuario: ${error.message}`);
    }

    userId = data.user.id;
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role },
      user_metadata: { full_name: fullName },
    });

    if (error) {
      fail(`No se pudo crear el usuario: ${error.message}`);
    }

    userId = data.user.id;
  }

  // El alta por Admin API no incluye `app_metadata` en el INSERT que dispara
  // `handle_new_user`, así que el perfil se asegura aquí, de forma idempotente.
  const { error: profileError } = await supabase.from("gym_users").upsert(
    {
      id: userId,
      full_name: fullName,
      role,
    },
    { onConflict: "id" },
  );

  if (profileError) {
    fail(
      `El usuario existe en Auth (${userId}) pero no se pudo guardar su perfil: ${profileError.message}. Vuelve a ejecutar el script para reintentar.`,
    );
  }

  console.log(`
✔ Usuario listo

  Correo: ${email}
  Nombre: ${fullName}
  Rol:    ${role}

Ya puedes iniciar sesión en /login. Por seguridad, no se muestra la contraseña.
`);
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : String(error));
});
