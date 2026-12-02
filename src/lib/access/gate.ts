/**
 * Punto de extensión para un futuro control físico de acceso.
 *
 * Hoy no existe hardware conectado: la pantalla de recepción nunca afirma que
 * una puerta se abrió. La acción de verificación notifica al adaptador solo
 * cuando la decisión es `allowed`, y el adaptador por defecto no hace nada.
 *
 * No se incluye ningún dato personal en el evento: el `logId` permite que un
 * adaptador futuro consulte el registro de acceso del lado del servidor.
 */

export type AccessGateEvent = {
  /** Registro de `access_logs` que autorizó el ingreso. */
  logId: string;
  /** Instante del servidor en que se autorizó (`checked_at`). */
  checkedAt: string;
};

export type AccessGate = {
  readonly name: string;
  /**
   * Se invoca únicamente tras una decisión `allowed`. Un adaptador real debe
   * ser tolerante a fallos: la autorización ya quedó registrada antes.
   */
  notify: (event: AccessGateEvent) => void | Promise<void>;
};

/** Adaptador por defecto: no abre nada ni simula una apertura. */
export const noopAccessGate: AccessGate = {
  name: "noop",
  notify: () => {
    // Sin hardware conectado no hay ninguna acción que ejecutar.
  },
};

let activeGate: AccessGate = noopAccessGate;

export function getAccessGate(): AccessGate {
  return activeGate;
}

/**
 * Reemplaza el adaptador activo. Reservado para una futura integración con
 * torniquetes o cerraduras; hoy solo existe el adaptador no-op.
 */
export function setAccessGate(gate: AccessGate): void {
  activeGate = gate;
}
