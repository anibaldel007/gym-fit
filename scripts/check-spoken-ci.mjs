#!/usr/bin/env node
/**
 * Comprueba el parser de CI dictado (spec 03) con la tabla de casos acordada.
 *
 * El parser está escrito en TypeScript borrable y se importa directamente con
 * el type stripping nativo de Node. No requiere compilar ni un runner de tests.
 *
 * Uso:
 *   npm run check:spoken-ci
 */
import { parseSpokenCi } from "../src/lib/access/parse-spoken-ci.ts";

const cases = [
  { input: "siete cinco tres", expected: { ok: true, digits: "753" } },
  { input: "7 5 3", expected: { ok: true, digits: "753" } },
  { input: "dos mil quinientos", expected: { ok: true, digits: "2500" } },
  { input: "veintitrés", expected: { ok: true, digits: "23" } },
  { input: "cero", expected: { ok: true, digits: "0" } },
  { input: "mil", expected: { ok: true, digits: "1000" } },
  {
    input: "siete cinco tres mil",
    expected: { ok: false, reason: "ambiguous" },
  },
  { input: "hola", expected: { ok: false, reason: "unrecognized" } },
  // Casos adicionales que fijan reglas del parser.
  { input: "", expected: { ok: false, reason: "empty" } },
  { input: "   ", expected: { ok: false, reason: "empty" } },
  { input: "7537650", expected: { ok: true, digits: "7537650" } },
  { input: "7.5.3", expected: { ok: true, digits: "753" } },
  { input: "siete 5 3", expected: { ok: true, digits: "753" } },
  { input: "veinte y tres", expected: { ok: true, digits: "23" } },
  { input: "treinta y uno", expected: { ok: true, digits: "31" } },
  { input: "setecientos cincuenta mil", expected: { ok: true, digits: "750000" } },
  { input: "cero cero cinco", expected: { ok: true, digits: "005" } },
  { input: "siete mil", expected: { ok: true, digits: "7000" } },
  { input: "7 5 3 mil", expected: { ok: false, reason: "ambiguous" } },
  { input: "hola siete", expected: { ok: false, reason: "unrecognized" } },
];

function format(result) {
  return result.ok ? `digits=${result.digits}` : `reason=${result.reason}`;
}

function sameResult(actual, expected) {
  if (actual.ok !== expected.ok) {
    return false;
  }

  return actual.ok
    ? actual.digits === expected.digits
    : actual.reason === expected.reason;
}

let failures = 0;

for (const testCase of cases) {
  const actual = parseSpokenCi(testCase.input);
  const ok = sameResult(actual, testCase.expected);

  if (!ok) {
    failures += 1;
  }

  const label = JSON.stringify(testCase.input);
  console.log(
    `${ok ? "ok  " : "FAIL"} ${label.padEnd(32)} -> ${format(actual)}${
      ok ? "" : ` (esperado ${format(testCase.expected)})`
    }`,
  );
}

if (failures > 0) {
  console.error(`\n${failures} caso(s) fallaron.`);
  process.exit(1);
}

console.log(`\n${cases.length} casos correctos.`);
