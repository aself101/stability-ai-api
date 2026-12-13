/**
 * Smoke tests for the `sai` CLI paths 2.0 added or changed, run as a real
 * subprocess. cli.ts parses argv on import and is excluded from coverage, so
 * until this file nothing guarded its handlers (test-architect, 2026-12-13).
 *
 * Every case exits before any request: the child runs with no API key, an
 * empty HOME and an empty working directory (so no .env is loaded). A handler
 * that skipped its pre-flight check would reach the key lookup instead and
 * fail with a different message, so each test asserts the message, not only
 * the exit code — and no case can reach the network.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'child_process';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { createRequire } from 'module';
import { pathToFileURL } from 'url';
import { PNG_BYTES } from './helpers/fetch-mock.js';

const CLI = resolve('src/cli.ts');
// The child runs in an empty temp dir, where a bare `--import tsx` cannot
// resolve; hand it the loader by absolute URL.
const TSX = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;
let dir;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'sai-cli-'));
  writeFileSync(join(dir, 'in.png'), PNG_BYTES);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function sai(...args) {
  const env = { ...process.env, HOME: dir, NO_COLOR: '1' };
  delete env.COMFY_API_KEY;
  delete env.STABILITY_API_KEY;
  const r = spawnSync(process.execPath, ['--import', TSX, CLI, ...args], { cwd: dir, env, encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

describe('sai CLI (2.0 paths)', () => {
  it('--help lists the 3d command', () => {
    const r = sai('--help');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/\b3d\b/);
  });

  it('credits prints where to look, on stdout even at --log-level error, without calling the API', () => {
    const r = sai('--log-level', 'error', 'credits');
    expect(r.code).toBe(0);
    expect(r.out).toContain('Comfy does not report credits');
    expect(r.out).toContain('platform.comfy.org');
    // No key is set: a handler that called the API would fail on the key instead.
    expect(r.out).not.toContain('COMFY_API_KEY not found');
  });

  it('3d fast refuses a missing input file before anything else', () => {
    const r = sai('3d', 'fast', '-i', 'missing.png');
    expect(r.code).toBe(1);
    expect(r.out).toContain('Image file not found');
  });

  it('3d fast validates options before looking for a key', () => {
    const r = sai('3d', 'fast', '-i', 'in.png', '--foreground-ratio', '5');
    expect(r.code).toBe(1);
    expect(r.out).toContain('foreground_ratio must be between 0.1 and 1 for stable-fast-3d');
  });

  it('3d point-aware validates against its own ranges (not Stable Fast 3D\'s)', () => {
    const r = sai('3d', 'point-aware', '-i', 'in.png', '--foreground-ratio', '0.5');
    expect(r.code).toBe(1);
    expect(r.out).toContain('foreground_ratio must be between 1 and 2 for stable-point-aware-3d');
  });

  it('with valid options and no key, says COMFY_API_KEY is missing', () => {
    const r = sai('3d', 'fast', '-i', 'in.png');
    expect(r.code).toBe(1);
    expect(r.out).toContain('COMFY_API_KEY not found');
  });
});

describe('cli.ts polls with cliPollOptions (STABILITY_POLL_INTERVAL / STABILITY_TIMEOUT)', () => {
  // Polling needs the network, so the smoke tests cannot reach it; this pins
  // the wiring instead. Each async command must take its poll options from the
  // helper, or the env overrides go back to doing nothing.
  const src = readFileSync(CLI, 'utf8');
  it('every async call site uses the helper', () => {
    expect(src.match(/cliPollOptions\(/g) ?? []).toHaveLength(3);
    expect(src).not.toMatch(/poll:\s*\{\s*showSpinner/);
    expect(src).not.toMatch(/waitForResult\([^)]*\{\s*showSpinner/);
  });
});
