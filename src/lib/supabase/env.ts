type SupabaseEnv = {
  url: string;
  key: string;
};

const MISSING_URL_MESSAGE =
  "Falta NEXT_PUBLIC_SUPABASE_URL. Configura las variables de entorno de Supabase en .env.local.";

const MISSING_KEY_MESSAGE =
  "Falta NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (o NEXT_PUBLIC_SUPABASE_ANON_KEY). Configura las variables de entorno de Supabase en .env.local.";

export function getSupabaseEnv(): SupabaseEnv {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url) {
    throw new Error(MISSING_URL_MESSAGE);
  }

  if (!key) {
    throw new Error(MISSING_KEY_MESSAGE);
  }

  return { url, key };
}

/**
 * Clave de servicio. Solo debe usarse en scripts administrativos del servidor
 * (por ejemplo, la creación del primer administrador).
 */
export function getServiceRoleKey(): string {
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;

  if (!key) {
    throw new Error(
      "Falta SUPABASE_SERVICE_ROLE_KEY. Es necesaria únicamente para tareas administrativas del servidor.",
    );
  }

  return key;
}
