export type ActionFieldErrors = Record<string, string[] | undefined>;

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; message: string; fieldErrors?: ActionFieldErrors };

export function actionOk<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function actionError(
  message: string,
  fieldErrors?: ActionFieldErrors,
): ActionResult<never> {
  return { ok: false, message, fieldErrors };
}
