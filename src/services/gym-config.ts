import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type { GymConfig } from "@/types/domain";

/**
 * Configuración del gimnasio (fila única en gym_config).
 * `cache` evita repetir la consulta en el mismo render (layout + página).
 */
export const getGymConfig = cache(async (): Promise<GymConfig | null> => {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("gym_config")
    .select("*")
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(
      `No se pudo cargar la configuración del gimnasio: ${error.message}`,
    );
  }

  return data;
});
