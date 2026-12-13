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
 * The control is built in: a path that cannot exist must answer 404, or a
 * blanket 401 (auth moved in front of routing) would make every route look
 * served — then the run FAILs instead of passing vacuously.
 *
 * Usage:
 *   npx tsx scripts/check-comfy-routes.ts                 # default host
 *   npx tsx scripts/check-comfy-routes.ts --base https://… # another host
 *
 * Exit 1 on any route not answering 401, or a control not answering 404.
 */

import { BASE_URL, ENDPOINT_FIELDS, MODEL_ENDPOINTS } from '../src/config.js';

const args = process.argv.slice(2);
const baseIdx = args.indexOf('--base');
const base = baseIdx >= 0 ? args[baseIdx + 1] : BASE_URL;

interface Probe { method: 'GET' | 'POST'; path: string; expect: number; why: string }

const probes: Probe[] = [
  ...Object.keys(ENDPOINT_FIELDS).map((path): Probe => ({ method: 'POST', path, expect: 401, why: 'wrapped endpoint' })),
  { method: 'GET', path: `${MODEL_ENDPOINTS.results}/0000000000000000`, expect: 401, why: 'async results polling' },
  { method: 'GET', path: '/v1/user/balance', expect: 401, why: 'getBalance' },
  // Controls: must be unserved, or a blanket 401 would pass everything above.
  { method: 'POST', path: '/v2beta/stable-image/generate/nonexistent-control', expect: 404, why: 'CONTROL' },
  { method: 'POST', path: '/v2beta/3d/nonexistent-control', expect: 404, why: 'CONTROL' },
];

let failed = 0;
for (const p of probes) {
  let status: number | string;
  try {
    // Bounded: a slow upstream must fail the run, not hang it. No redirects:
    // a redirect is a change worth seeing, not following.
    const res = await fetch(`${base}${p.path}`, { method: p.method, redirect: 'manual', signal: AbortSignal.timeout(20_000) });
    status = res.status;
    await res.body?.cancel();
  } catch (e) {
    status = `error: ${(e as Error).message}`;
  }
  const ok = status === p.expect;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${p.method} ${p.path} → ${status} (expected ${p.expect}; ${p.why})`);
}

console.log(`\n${probes.length} probes against ${base}: ${failed} FAIL`);
process.exit(failed ? 1 : 0);
