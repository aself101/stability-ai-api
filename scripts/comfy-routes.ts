/**
 * The logic of check-comfy-routes, split out so it can be unit-tested with a
 * stub fetcher (test/comfy-routes.test.ts); the runner script only does I/O.
 * See check-comfy-routes.ts and docs/DECISIONS.md #24 for what the check proves.
 */

import { ENDPOINT_FIELDS, MODEL_ENDPOINTS } from '../src/config.js';

export interface Probe { method: 'GET' | 'POST'; path: string; expect: number; why: string }
export interface ProbeResult extends Probe { status: number | string; ok: boolean }
/** Returns the HTTP status, or throws on a transport failure. */
export type Fetcher = (url: string, method: Probe['method']) => Promise<number>;

/**
 * Every wrapped path (401 expected: routed, then refused for want of a key),
 * results polling and balance, plus two decoys that must 404 — without them a
 * blanket 401 (auth moved in front of routing) would pass every route.
 */
export function buildProbes(): Probe[] {
  return [
    ...Object.keys(ENDPOINT_FIELDS).map((path): Probe => ({ method: 'POST', path, expect: 401, why: 'wrapped endpoint' })),
    { method: 'GET', path: `${MODEL_ENDPOINTS.results}/0000000000000000`, expect: 401, why: 'async results polling' },
    { method: 'GET', path: '/v1/user/balance', expect: 401, why: 'getBalance' },
    { method: 'POST', path: '/v2beta/stable-image/generate/nonexistent-control', expect: 404, why: 'CONTROL' },
    { method: 'POST', path: '/v2beta/3d/nonexistent-control', expect: 404, why: 'CONTROL' },
  ];
}

/** Run every probe; a thrown fetch counts as a FAIL, never a pass. */
export async function evaluateProbes(base: string, probes: Probe[], fetcher: Fetcher): Promise<ProbeResult[]> {
  const results: ProbeResult[] = [];
  for (const p of probes) {
    let status: number | string;
    try {
      status = await fetcher(`${base}${p.path}`, p.method);
    } catch (e) {
      status = `error: ${(e as Error).message}`;
    }
    results.push({ ...p, status, ok: status === p.expect });
  }
  return results;
}

/**
 * `--base <https://host>` or the default. A missing value, or a flag in its
 * place, is a usage error — it used to fetch `undefined/...` and report every
 * route as down (code-auditor, 2026-12-13).
 */
export function parseBase(args: string[], fallback: string): string {
  const i = args.indexOf('--base');
  if (i < 0) return fallback;
  const value = args[i + 1];
  if (!value || value.startsWith('--') || !/^https?:\/\//.test(value)) {
    throw new Error('--base needs a URL, e.g. --base https://stability.comfy.org');
  }
  return value.replace(/\/+$/, '');
}
