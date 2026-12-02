/**
 * Convierte un dictado en español a dígitos para el campo de CI.
 *
 * Reglas:
 * - Los dígitos dichos sueltos se concatenan: "siete cinco tres" -> "753".
 * - Una frase numérica completa se interpreta como número: "dos mil
 *   quinientos" -> "2500", "veintitrés" -> "23", "mil" -> "1000".
 * - Si un multiplicador ("mil", "millón", "millones") aparece detrás de un
 *   grupo que no forma una sola frase numérica, la agrupación es ambigua y
 *   no se rellena el campo.
 * - Cualquier palabra desconocida invalida el dictado completo.
 *
 * Solo usa sintaxis de TypeScript borrable (sin `enum` ni propiedades de
 * parámetro) para poder importarse con el type stripping nativo de Node.
 */

export type SpokenCiResult =
  | { ok: true; digits: string }
  | { ok: false; reason: "empty" | "unrecognized" | "ambiguous" };

const UNITS: Record<string, number> = {
  cero: 0,
  un: 1,
  uno: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
};

const TEENS: Record<string, number> = {
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
};

const TWENTIES: Record<string, number> = {
  veintiuno: 21,
  veintiun: 21,
  veintiuna: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  veintiseis: 26,
  veintisiete: 27,
  veintiocho: 28,
  veintinueve: 29,
};

const TENS: Record<string, number> = {
  veinte: 20,
  treinta: 30,
  cuarenta: 40,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
};

const HUNDREDS: Record<string, number> = {
  ciento: 100,
  doscientos: 200,
  trescientos: 300,
  cuatrocientos: 400,
  quinientos: 500,
  seiscientos: 600,
  setecientos: 700,
  ochocientos: 800,
  novecientos: 900,
};

const MULTIPLIERS = new Set(["mil", "millon", "millones"]);

const KNOWN_TOKENS = new Set([
  ...Object.keys(UNITS),
  ...Object.keys(TEENS),
  ...Object.keys(TWENTIES),
  ...Object.keys(TENS),
  ...Object.keys(HUNDREDS),
  "cien",
  "y",
  ...MULTIPLIERS,
]);

type Parsed = {
  value: number;
  end: number;
};

type Candidate = {
  digits: string;
  end: number;
};

function normalize(text: string): string {
  return (text ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

function isDigits(token: string): boolean {
  return /^\d+$/.test(token);
}

function parseBelow100(tokens: string[], start: number): Parsed | null {
  const token = tokens[start];

  if (token === undefined) {
    return null;
  }

  const teen = TEENS[token];
  if (teen !== undefined) {
    return { value: teen, end: start + 1 };
  }

  const twenty = TWENTIES[token];
  if (twenty !== undefined) {
    return { value: twenty, end: start + 1 };
  }

  const ten = TENS[token];
  if (ten !== undefined) {
    let end = start + 1;
    let value = ten;

    if (tokens[end] === "y") {
      const unit = UNITS[tokens[end + 1]];
      if (unit !== undefined && unit >= 1 && unit <= 9) {
        value += unit;
        end += 2;
      }
    } else {
      // Algunos reconocedores omiten la "y" ("treinta uno").
      const unit = UNITS[tokens[end]];
      if (unit !== undefined && unit >= 1 && unit <= 9) {
        value += unit;
        end += 1;
      }
    }

    return { value, end };
  }

  const unit = UNITS[token];
  if (unit !== undefined) {
    return { value: unit, end: start + 1 };
  }

  return null;
}

function parseBelow1000(tokens: string[], start: number): Parsed | null {
  const token = tokens[start];

  if (token === undefined) {
    return null;
  }

  // Un bloque de dígitos de hasta tres cifras puede actuar como cantidad.
  if (isDigits(token)) {
    const value = Number(token);
    return value <= 999 ? { value, end: start + 1 } : null;
  }

  if (token === "cien") {
    return { value: 100, end: start + 1 };
  }

  const hundred = HUNDREDS[token];
  if (hundred !== undefined) {
    const rest = parseBelow100(tokens, start + 1);
    if (rest) {
      return { value: hundred + rest.value, end: rest.end };
    }

    return { value: hundred, end: start + 1 };
  }

  return parseBelow100(tokens, start);
}

/**
 * Parsea una frase numérica completa desde el inicio del arreglo y devuelve
 * dónde termina. Devuelve `null` si no hay ninguna frase válida.
 */
function parseNumeral(tokens: string[]): Parsed | null {
  let pos = 0;
  let total = 0;
  let matched = false;

  const millions = parseBelow1000(tokens, pos);
  const millionsEnd = millions ? millions.end : pos;
  if (tokens[millionsEnd] === "millon" || tokens[millionsEnd] === "millones") {
    total += (millions ? millions.value : 1) * 1_000_000;
    pos = millionsEnd + 1;
    matched = true;
  }

  const thousands = parseBelow1000(tokens, pos);
  const thousandsEnd = thousands ? thousands.end : pos;
  if (tokens[thousandsEnd] === "mil") {
    total += (thousands ? thousands.value : 1) * 1000;
    pos = thousandsEnd + 1;
    matched = true;
  }

  const units = parseBelow1000(tokens, pos);
  if (units) {
    total += units.value;
    pos = units.end;
    matched = true;
  }

  return matched ? { value: total, end: pos } : null;
}

function parseExact(tokens: string[]): number | null {
  const parsed = parseNumeral(tokens);

  if (!parsed || parsed.end !== tokens.length) {
    return null;
  }

  return parsed.value;
}

/**
 * Un multiplicador solo es inequívoco si lo que lo precede forma una sola
 * frase numérica ("dos mil", "setecientos cincuenta mil"). Si delante hay una
 * secuencia de números sueltos ("siete cinco tres mil") la agrupación es
 * ambigua.
 */
function hasLooseMultiplier(tokens: string[]): boolean {
  let segmentStart = 0;

  for (let index = 0; index < tokens.length; index += 1) {
    if (!MULTIPLIERS.has(tokens[index])) {
      continue;
    }

    const segment = tokens.slice(segmentStart, index);
    if (segment.length > 0 && parseExact(segment) === null) {
      return true;
    }

    segmentStart = index + 1;
  }

  return false;
}

function candidatesAt(tokens: string[], start: number): Candidate[] {
  const token = tokens[start];
  const candidates: Candidate[] = [];

  if (isDigits(token)) {
    candidates.push({ digits: token, end: start + 1 });

    // Permite "753 mil" sin perder la lectura completa del número.
    if (start + 1 < tokens.length && MULTIPLIERS.has(tokens[start + 1])) {
      for (let end = start + 2; end <= tokens.length; end += 1) {
        const value = parseExact(tokens.slice(start, end));
        if (value !== null) {
          candidates.push({ digits: String(value), end });
        }
      }
    }

    return candidates;
  }

  // Un multiplicador suelto en medio del dictado no es una lectura natural.
  if (start > 0 && MULTIPLIERS.has(token)) {
    return candidates;
  }

  for (let end = start + 1; end <= tokens.length; end += 1) {
    const value = parseExact(tokens.slice(start, end));
    if (value !== null) {
      candidates.push({ digits: String(value), end });
    }
  }

  return candidates;
}

function reachableDigits(tokens: string[]): Set<string> {
  const memo = new Map<number, Set<string>>();

  const walk = (start: number): Set<string> => {
    if (start === tokens.length) {
      return new Set([""]);
    }

    const cached = memo.get(start);
    if (cached) {
      return cached;
    }

    const results = new Set<string>();

    for (const candidate of candidatesAt(tokens, start)) {
      for (const tail of walk(candidate.end)) {
        results.add(candidate.digits + tail);

        // Solo interesa distinguir 0, 1 o más interpretaciones.
        if (results.size > 1) {
          memo.set(start, results);
          return results;
        }
      }
    }

    memo.set(start, results);
    return results;
  };

  return walk(0);
}

export function parseSpokenCi(text: string): SpokenCiResult {
  const normalized = normalize(text);

  if (normalized === "") {
    return { ok: false, reason: "empty" };
  }

  const tokens = normalized.split(/\s+/).filter(Boolean);

  if (!tokens.every((token) => KNOWN_TOKENS.has(token) || isDigits(token))) {
    return { ok: false, reason: "unrecognized" };
  }

  if (hasLooseMultiplier(tokens)) {
    return { ok: false, reason: "ambiguous" };
  }

  if (tokens.length === 1 && isDigits(tokens[0])) {
    return { ok: true, digits: tokens[0] };
  }

  const whole = parseNumeral(tokens);
  if (whole && whole.end === tokens.length) {
    return { ok: true, digits: String(whole.value) };
  }

  const interpretations = reachableDigits(tokens);

  if (interpretations.size === 0) {
    return { ok: false, reason: "unrecognized" };
  }

  if (interpretations.size > 1) {
    return { ok: false, reason: "ambiguous" };
  }

  const digits = interpretations.values().next().value as string;

  return { ok: true, digits };
}
