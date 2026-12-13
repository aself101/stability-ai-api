/**
 * The route check's logic (scripts/comfy-routes.ts) against a stub fetcher.
 * The runner itself needs the network; this proves its verdicts can fail —
 * a check that cannot fail proves nothing (review, 2026-12-13).
 */

import { describe, it, expect } from 'vitest';
import { buildProbes, evaluateProbes, parseBase } from '../scripts/comfy-routes.js';
import { ENDPOINT_FIELDS } from '../src/config.js';

const healthy = async (url: string) => (url.includes('nonexistent-control') ? 404 : 401);

describe('buildProbes', () => {
  it('covers every wrapped endpoint, results polling, balance, and two 404 decoys', () => {
    const probes = buildProbes();
    for (const path of Object.keys(ENDPOINT_FIELDS)) {
      expect(probes.some((p) => p.path === path && p.expect === 401), path).toBe(true);
    }
    expect(probes.some((p) => p.path.startsWith('/v2beta/results/'))).toBe(true);
    expect(probes.some((p) => p.path === '/v1/user/balance')).toBe(true);
    expect(probes.filter((p) => p.expect === 404)).toHaveLength(2);
  });
});

describe('evaluateProbes', () => {
  it('passes a host that routes every path and 404s the decoys', async () => {
    const results = await evaluateProbes('https://h', buildProbes(), healthy);
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r) => r.ok)).toBe(true);
  });

  it('fails a blanket 401 (auth in front of routing): the decoys catch it', async () => {
    const results = await evaluateProbes('https://h', buildProbes(), async () => 401);
    expect(results.filter((r) => !r.ok).map((r) => r.why)).toEqual(['CONTROL', 'CONTROL']);
  });

  it('fails a route that went away (404)', async () => {
    const results = await evaluateProbes('https://h', buildProbes(), async (url) =>
      url.endsWith('/v2beta/3d/stable-fast-3d') ? 404 : await healthy(url));
    expect(results.filter((r) => !r.ok).map((r) => r.path)).toEqual(['/v2beta/3d/stable-fast-3d']);
  });

  it('counts a transport error as a FAIL, never a pass', async () => {
    const results = await evaluateProbes('https://h', buildProbes().slice(0, 1), async () => { throw new Error('ECONNREFUSED'); });
    expect(results[0]).toMatchObject({ ok: false, status: 'error: ECONNREFUSED' });
  });

  it('fails a retired host the way api.stability.ai answers (410)', async () => {
    const results = await evaluateProbes('https://h', buildProbes(), async (url) => (url.includes('nonexistent') ? 404 : 410));
    expect(results.filter((r) => !r.ok).length).toBe(buildProbes().length - 2);
  });
});

describe('parseBase', () => {
  it('defaults when --base is absent', () => {
    expect(parseBase([], 'https://default')).toBe('https://default');
  });
  it('takes a URL and drops a trailing slash', () => {
    expect(parseBase(['--base', 'https://x.example/'], 'https://d')).toBe('https://x.example');
  });
  it.each([[['--base']], [['--base', '--control']], [['--base', 'stability.comfy.org']]])('rejects %j as a usage error', (args) => {
    expect(() => parseBase(args, 'https://d')).toThrow('--base needs a URL');
  });
});
