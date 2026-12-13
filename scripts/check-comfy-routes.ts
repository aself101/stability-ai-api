#!/usr/bin/env tsx
/**
 * check-comfy-routes — does the API host still serve every path the wrapper calls?
 *
 * Since 2.0 the wrapper calls Comfy's Stability-compatible host
 * (stability.comfy.org). Comfy publishes no OpenAPI spec for it, so
 * check-spec-drift.ts can only check request shapes against Stability's spec;
 * it cannot see a route Comfy stops serving. This closes that half.
 *
 * Each path is requested with NO credentials. Comfy routes before it
 * authenticates, so a served path answers 401 and an unserved one 404
 * (observed 2026-12-13: every wrapped path 401, `/v2beta/nonexistent/...` 404).
 * Nothing is billed: no key is sent.
 *
 * The probe cannot check fields: Comfy authenticates before it validates, so
 * the zero-spend validator oracle of DECISIONS #4 does not work here.
 *
 * The control is built in: decoy paths must answer 404, or a blanket 401
 * (auth moved in front of routing) would make every route look served — then
 * the run FAILs instead of passing vacuously. The logic lives in
 * comfy-routes.ts and is unit-tested (test/comfy-routes.test.ts).
 *
 * Usage:
 *   npx tsx scripts/check-comfy-routes.ts                  # default host
 *   npx tsx scripts/check-comfy-routes.ts --base https://… # another host
 *
 * Exit 1 on any route not answering 401, a decoy not answering 404, or a usage error.
 */

import { BASE_URL } from '../src/config.js';
import { buildProbes, evaluateProbes, parseBase } from './comfy-routes.js';

let base: string;
try {
  base = parseBase(process.argv.slice(2), BASE_URL);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}

const results = await evaluateProbes(base, buildProbes(), async (url, method) => {
  // Bounded: a slow upstream must fail the run, not hang it. No redirects:
  // a redirect is a change worth seeing, not following.
  const res = await fetch(url, { method, redirect: 'manual', signal: AbortSignal.timeout(20_000) });
  await res.body?.cancel();
  return res.status;
});

for (const r of results) {
  console.log(`${r.ok ? 'ok  ' : 'FAIL'}  ${r.method} ${r.path} → ${r.status} (expected ${r.expect}; ${r.why})`);
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length} probes against ${base}: ${failed} FAIL`);
process.exit(failed ? 1 : 0);
