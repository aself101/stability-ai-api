/**
 * CLI option → SDK parameter mapping and result saving (src/cli-helpers.ts).
 *
 * Until 1.0 this logic lived inside cli.ts, which parses process.argv on
 * import, so none of it was testable or counted by coverage; the ship
 * pipeline's test-architect flagged it (STR-OMI/H). The helpers are pure
 * except saveImageResult, which writes into a temp directory here.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, readFileSync, readdirSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import {
  buildGenerateParams,
  buildUpscaleParams,
  buildEditParams,
  buildControlParams,
  requiredString,
  parseIntOption,
  parseFloatOption,
  parseLogLevel,
  displayInput,
  recordSafeParams,
  saveImageResult,
  build3DParams,
  saveModelResult,
  cliPollOptions,
} from '../src/cli-helpers.js';
import { Command } from 'commander';
import ts from 'typescript';
import { PNG_BYTES, GLB_BYTES } from './helpers/fetch-mock.js';

describe('buildGenerateParams', () => {
  const opts = {
    prompt: ['ignored'], negativePrompt: 'blur', aspectRatio: '16:9', seed: 7, outputFormat: 'webp',
    image: 'in.png', strength: 0.6, stylePreset: 'anime', model: 'sd3.5-flash', cfgScale: 2,
  };

  it('sd3 carries every SD 3.5 field', () => {
    expect(buildGenerateParams('sd3', 'p', opts)).toEqual({
      prompt: 'p', negative_prompt: 'blur', aspect_ratio: '16:9', seed: 7, output_format: 'webp',
      style_preset: 'anime', image: 'in.png', strength: 0.6, model: 'sd3.5-flash', cfg_scale: 2,
    });
  });

  it('ultra carries image and strength but not the SD3-only model and cfg_scale', () => {
    const p = buildGenerateParams('stable-image-ultra', 'p', opts);
    expect(p).toMatchObject({ image: 'in.png', strength: 0.6, style_preset: 'anime' });
    expect(p).not.toHaveProperty('model');
    expect(p).not.toHaveProperty('cfg_scale');
  });

  it('core carries neither image nor strength', () => {
    const p = buildGenerateParams('stable-image-core', 'p', opts);
    expect(p).not.toHaveProperty('image');
    expect(p).not.toHaveProperty('strength');
    expect(p.style_preset).toBe('anime');
  });

  it('keeps --strength without --image so validation can reject it (0.4.0 dropped it silently)', () => {
    const p = buildGenerateParams('stable-image-ultra', 'p', { prompt: [], outputFormat: 'png', strength: 0.5 });
    expect(p.strength).toBe(0.5);
    expect(p.image).toBeUndefined();
  });
});

describe('buildUpscaleParams', () => {
  const opts = { image: 'x.png', prompt: 'sharp', negativePrompt: 'blur', seed: 1, outputFormat: 'webp', creativity: 0.3, stylePreset: 'photographic' };

  it('conservative carries creativity but not style_preset', () => {
    const p = buildUpscaleParams('upscale-conservative', opts);
    expect(p).toMatchObject({ prompt: 'sharp', creativity: 0.3, output_format: 'webp' });
    expect(p).not.toHaveProperty('style_preset');
  });

  it('creative carries creativity and style_preset', () => {
    expect(buildUpscaleParams('upscale-creative', opts)).toMatchObject({ creativity: 0.3, style_preset: 'photographic' });
  });

  it('fast carries neither creativity nor style_preset, and forces no output_format', () => {
    // The CLI sets only what the user passed; the server's own default (png)
    // applies otherwise. (0.4.0 and early 1.0 hard-coded CLI defaults.)
    const p = buildUpscaleParams('upscale-fast', { image: 'x.png' });
    expect(p).not.toHaveProperty('creativity');
    expect(p.output_format).toBeUndefined();
  });
});

describe('buildEditParams', () => {
  it('outpaint sends only positive directions, plus creativity and prompt', () => {
    expect(buildEditParams('outpaint', { image: 'x', outputFormat: 'png', left: 100, right: 0, up: undefined, down: 50, creativity: 0.4, prompt: 'more wall' })).toEqual({
      output_format: 'png', left: 100, down: 50, creativity: 0.4, prompt: 'more wall',
    });
  });

  it('inpaint always sends the prompt, plus mask and grow_mask when given', () => {
    expect(buildEditParams('inpaint', { image: 'x', outputFormat: 'png', prompt: 'a fern', mask: 'm.png', growMask: 10 })).toEqual({
      output_format: 'png', prompt: 'a fern', mask: 'm.png', grow_mask: 10,
    });
    expect(buildEditParams('inpaint', { image: 'x', outputFormat: 'png', prompt: 'a fern' })).toEqual({ output_format: 'png', prompt: 'a fern' });
  });

  it('outpaint drops zero directions (0 means "do not extend") and keeps 1', () => {
    expect(buildEditParams('outpaint', { image: 'x', left: 0, right: 1, up: 0, down: 0 })).toEqual({ right: 1 });
  });

  it('search-and-replace maps --search to search_prompt', () => {
    expect(buildEditParams('search-and-replace', { image: 'x', outputFormat: 'png', prompt: 'dog', search: 'cat', growMask: 3 })).toEqual({
      output_format: 'png', prompt: 'dog', search_prompt: 'cat', grow_mask: 3,
    });
  });

  it('search-and-recolor maps --select to select_prompt', () => {
    expect(buildEditParams('search-and-recolor', { image: 'x', outputFormat: 'png', prompt: 'blue', select: 'car' })).toMatchObject({
      prompt: 'blue', select_prompt: 'car',
    });
  });

  it('replace-background maps every relight flag to its API name', () => {
    expect(buildEditParams('replace-background-and-relight', {
      image: 'x', outputFormat: 'png', backgroundPrompt: 'beach', backgroundReference: 'bg.png', foregroundPrompt: 'person',
      preserveSubject: 0.6, backgroundDepth: 0.5, keepOriginalBg: true, lightDirection: 'left', lightReference: 'l.png', lightStrength: 0.3,
    })).toEqual({
      output_format: 'png', background_prompt: 'beach', background_reference: 'bg.png', foreground_prompt: 'person',
      preserve_original_subject: 0.6, original_background_depth: 0.5, keep_original_background: true,
      light_source_direction: 'left', light_reference: 'l.png', light_source_strength: 0.3,
    });
  });

  it('remove-background with jpeg is left to the validator and the API (one copy of the rule)', () => {
    expect(buildEditParams('remove-background', { image: 'x', outputFormat: 'jpeg' })).toEqual({ output_format: 'jpeg' });
  });

  it('common options apply to every operation; zero seed is kept', () => {
    expect(buildEditParams('erase', { image: 'x', outputFormat: 'png', seed: 0, negativePrompt: 'n', stylePreset: 's', mask: 'm.png', growMask: 0 })).toEqual({
      output_format: 'png', seed: 0, negative_prompt: 'n', style_preset: 's', mask: 'm.png', grow_mask: 0,
    });
  });
});

describe('buildControlParams', () => {
  it.each(['sketch', 'structure'])('%s maps --control-strength', (op) => {
    expect(buildControlParams(op, { outputFormat: 'png', prompt: 'p', controlStrength: 0.7 })).toEqual({
      output_format: 'png', prompt: 'p', control_strength: 0.7,
    });
  });

  it('style maps fidelity and aspect ratio', () => {
    expect(buildControlParams('style', { outputFormat: 'png', prompt: 'p', fidelity: 0.5, aspectRatio: '16:9' })).toEqual({
      output_format: 'png', prompt: 'p', fidelity: 0.5, aspect_ratio: '16:9',
    });
  });

  it('style-transfer maps its three strengths and an optional prompt', () => {
    expect(buildControlParams('style-transfer', { outputFormat: 'png', styleStrength: 1, compositionFidelity: 0.9, changeStrength: 0.5 })).toEqual({
      output_format: 'png', style_strength: 1, composition_fidelity: 0.9, change_strength: 0.5,
    });
  });
});

describe('requiredString', () => {
  it('returns a present value', () => {
    expect(requiredString('x.png', '--image')).toBe('x.png');
  });

  it.each([undefined, ''])('throws naming the flag for %o', (value) => {
    expect(() => requiredString(value, '--image')).toThrow('--image is required');
  });
});

describe('cliPollOptions (STABILITY_POLL_INTERVAL / STABILITY_TIMEOUT)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('defaults to 10 s / 300 s with the spinner on', () => {
    vi.stubEnv('STABILITY_POLL_INTERVAL', undefined);
    vi.stubEnv('STABILITY_TIMEOUT', undefined);
    expect(cliPollOptions()).toEqual({ showSpinner: true, pollInterval: 10, timeout: 300 });
  });

  it('applies the env overrides .env.example offers (they were read by nothing before 2.0)', () => {
    vi.stubEnv('STABILITY_POLL_INTERVAL', '3');
    vi.stubEnv('STABILITY_TIMEOUT', '900');
    expect(cliPollOptions()).toEqual({ showSpinner: true, pollInterval: 3, timeout: 900 });
  });

  it('a --timeout flag wins over STABILITY_TIMEOUT', () => {
    vi.stubEnv('STABILITY_TIMEOUT', '900');
    expect(cliPollOptions(60).timeout).toBe(60);
  });
});

describe('build3DParams', () => {
  const all = {
    image: 'x.png', textureResolution: 2048, foregroundRatio: 0.5, remesh: 'quad', vertexCount: 5000,
    targetType: 'face', targetCount: 3000, guidanceScale: 4, seed: 9,
  };

  it('Stable Fast 3D takes only its own fields', () => {
    expect(build3DParams('stable-fast-3d', all)).toStrictEqual({
      texture_resolution: 2048, foreground_ratio: 0.5, remesh: 'quad', vertex_count: 5000,
    });
  });

  it('SPAR3D takes only its own fields (no vertex_count)', () => {
    expect(build3DParams('stable-point-aware-3d', all)).toStrictEqual({
      texture_resolution: 2048, foreground_ratio: 0.5, remesh: 'quad',
      target_type: 'face', target_count: 3000, guidance_scale: 4, seed: 9,
    });
  });

  it('sends nothing that was not set (server defaults apply), but keeps 0', () => {
    // Keys, not toEqual: toEqual ignores undefined-valued keys (test-architect).
    expect(Object.keys(build3DParams('stable-fast-3d', { image: 'x.png' }))).toEqual([]);
    expect(build3DParams('stable-point-aware-3d', { image: 'x.png', seed: 0 })).toStrictEqual({ seed: 0 });
  });
});

describe('saveModelResult', () => {
  let dir;

  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'sai-save-3d-')); });
  afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

  it('writes the .glb and metadata under <dir>/<model>/, named after the input image', async () => {
    const { modelPath, metadataPath } = await saveModelResult(
      { model: GLB_BYTES, content_type: 'model/gltf-binary' }, '/photos/Red Chair.png', 'stable-fast-3d', { remesh: 'quad' }, dir
    );

    expect(modelPath.startsWith(join(dir, 'stable-fast-3d'))).toBe(true);
    expect(modelPath).toMatch(/_red_chair\.glb$/);
    expect(readFileSync(modelPath).equals(GLB_BYTES)).toBe(true);
    expect(metadataPath).toBe(modelPath.replace(/\.glb$/, '_metadata.json'));
    const meta = JSON.parse(readFileSync(metadataPath, 'utf8'));
    expect(meta).toMatchObject({
      model: 'stable-fast-3d',
      input: '/photos/Red Chair.png',
      parameters: { remesh: 'quad' },
      result: { content_type: 'model/gltf-binary', bytes: GLB_BYTES.length, model_path: modelPath },
    });
  });

  it('keeps a signed input URL\'s query out of the file name and the metadata', async () => {
    const signed = 'https://cdn.example/u/chair.png?X-Signature=SECRET-TOKEN';
    const { modelPath, metadataPath } = await saveModelResult({ model: GLB_BYTES }, signed, 'stable-point-aware-3d', {}, dir);
    expect(modelPath).not.toContain('SECRET');
    expect(modelPath).toMatch(/_chair\.glb$/);
    expect(readFileSync(metadataPath, 'utf8')).not.toContain('SECRET-TOKEN');
  });
});

describe('saveImageResult', () => {
  let dir;

  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'sai-save-')); });
  afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

  it('keeps a signed input URL\'s query out of the metadata file', async () => {
    const signed = 'https://cdn.example/user/x.png?X-Signature=SECRET-TOKEN&Expires=9';
    const { metadataPath } = await saveImageResult(
      { image: PNG_BYTES, finish_reason: 'SUCCESS' }, 'p', 'sd3',
      { prompt: 'p', image: signed, strength: 0.5, output_format: 'png' }, dir
    );
    const text = readFileSync(metadataPath, 'utf8');
    expect(text).not.toContain('SECRET-TOKEN');
    const meta = JSON.parse(text);
    expect(meta.parameters.image).toBe('https://cdn.example/user/x.png?[redacted]');
    expect(meta.parameters.strength).toBe(0.5);
    expect(meta.parameters.prompt).toBe('p');
  });

  it('writes the image and metadata under <dir>/<model>/, named from the prompt, with the requested extension', async () => {
    const { imagePath, metadataPath } = await saveImageResult(
      { image: PNG_BYTES, finish_reason: 'SUCCESS', seed: '42' },
      'A Red Bicycle!',
      'sd3',
      { prompt: 'A Red Bicycle!', output_format: 'webp', seed: 0 },
      dir
    );

    expect(imagePath.startsWith(join(dir, 'sd3'))).toBe(true);
    expect(imagePath).toMatch(/_a_red_bicycle\.webp$/);
    expect(readFileSync(imagePath).equals(PNG_BYTES)).toBe(true);
    expect(metadataPath).toBe(imagePath.replace(/\.webp$/, '_metadata.json'));

    const meta = JSON.parse(readFileSync(metadataPath, 'utf8'));
    expect(meta).toMatchObject({
      model: 'sd3',
      parameters: { prompt: 'A Red Bicycle!', output_format: 'webp', seed: 0 },
      result: { finish_reason: 'SUCCESS', seed: '42', image_path: imagePath },
    });
    expect(readdirSync(join(dir, 'sd3'))).toHaveLength(2);
  });

  it('saves a CONTENT_FILTERED result but flags it: warning and exit code 3', async () => {
    const saved = process.exitCode;
    try {
      const out = await saveImageResult({ image: PNG_BYTES, finish_reason: 'CONTENT_FILTERED' }, 'p', 'sd3', {}, dir);
      expect(out.contentFiltered).toBe(true);
      expect(readFileSync(out.imagePath).equals(PNG_BYTES)).toBe(true);
      expect(process.exitCode).toBe(3);
    } finally {
      process.exitCode = saved;
    }
  });

  it('a SUCCESS result leaves the exit code alone', async () => {
    const saved = process.exitCode;
    try {
      const out = await saveImageResult({ image: PNG_BYTES, finish_reason: 'SUCCESS' }, 'p', 'sd3', {}, dir);
      expect(out.contentFiltered).toBe(false);
      expect(process.exitCode).toBe(saved);
    } finally {
      process.exitCode = saved;
    }
  });

  it('names the file from the image bytes when no format was requested (sai result saved WEBP as .png)', async () => {
    const webp = Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8 ', 'latin1');
    const { imagePath } = await saveImageResult({ image: webp }, 'task-x', 'results', { task_id: 'x' }, dir);
    expect(imagePath).toMatch(/\.webp$/);
  });

  it('uses .png when no output_format was requested (the server default)', async () => {
    const { imagePath } = await saveImageResult({ image: PNG_BYTES }, 'p', 'stable-image-core', { prompt: 'p' }, dir);
    expect(imagePath).toMatch(/\.png$/);
  });
});

// Through commander itself: it calls a parser as parser(value, previousOrDefault),
// which is how bare parseInt with a default of 5 parsed "--grow-mask 10" as 5
// and "7" as NaN in 0.4.0 (found by the ship pipeline's code-auditor). The
// earlier tests passed numbers straight to the builders and never saw it.
describe('numeric option parsers under commander', () => {
  const parse = (parser, dflt, argv) => {
    const program = new Command().exitOverride().configureOutput({ writeErr: () => {} });
    program.option('--n <value>', '', parser, dflt);
    program.parse(['node', 'sai', ...argv]);
    return program.opts().n;
  };

  it.each([['10', 10], ['7', 7], ['12', 12], ['0', 0], ['20', 20]])('parseIntOption with a default of 5: %s → %s', (input, expected) => {
    expect(parse(parseIntOption, 5, ['--n', input])).toBe(expected);
  });

  it('keeps the default when the flag is absent', () => {
    expect(parse(parseIntOption, 5, [])).toBe(5);
  });

  it.each(['abc', '1.5', '12px', ''])('parseIntOption rejects %o', (input) => {
    expect(() => parse(parseIntOption, 5, ['--n', input])).toThrow();
  });

  it.each([['0.35', 0.35], ['1', 1], ['1e-1', 0.1]])('parseFloatOption: %s → %s', (input, expected) => {
    expect(parse(parseFloatOption, 0.5, ['--n', input])).toBe(expected);
  });

  it.each(['x', '0.5x', 'Infinity', 'NaN'])('parseFloatOption rejects %o', (input) => {
    expect(() => parse(parseFloatOption, 0.5, ['--n', input])).toThrow();
  });

  it('the 0.4.0 bug, for the record: bare parseInt takes the default as its radix', () => {
    expect(parse(parseInt, 5, ['--n', '10'])).toBe(5);
    expect(Number.isNaN(parse(parseInt, 5, ['--n', '7']))).toBe(true);
  });
});

// The CLI forwards only what the user typed (DECISIONS #2). Every commander
// default used to duplicate a server default, and would have silently gone
// stale if Stability changed one (found by the ship pipeline's anxiety-reader).
describe('the CLI declares no option defaults', () => {
  it('no option in src/cli.ts has a default value except --log-level and the variadic --prompt', async () => {
    const { readFileSync } = await import('fs');
    const src = readFileSync(new URL('../src/cli.ts', import.meta.url), 'utf8');
    // Each .option(...) call on one line: flag, description, then optional
    // parser and optional default. Strip the two quoted strings and look at
    // what is left: only a *Option parser identifier is allowed.
    const calls = [...src.matchAll(/\.(?:option|requiredOption)\((.*)\)\s*$/gm)].map(m => m[1]);
    expect(calls.length).toBeGreaterThan(50);
    const withDefaults = calls
      .map(args => {
        const flag = args.match(/^'([^']+)'/)?.[1] ?? args;
        const rest = args.replace(/^'[^']*',\s*(?:'[^']*'|`[^`]*`)/, '');
        const extras = rest.split(',').map(x => x.trim()).filter(x => x && !/^[A-Za-z]+Option$/.test(x));
        return extras.length ? `${flag} = ${extras.join(', ')}` : null;
      })
      .filter(Boolean)
      .filter(entry => !entry.startsWith('--log-level') && !entry.startsWith('-p, --prompt <text...>'));
    expect(withDefaults).toEqual([]);
  });
});

describe('parseLogLevel under commander', () => {
  const parse = (argv) => {
    const program = new Command().exitOverride().configureOutput({ writeErr: () => {} });
    program.option('--log-level <level>', '', parseLogLevel, 'info');
    program.parse(['node', 'sai', ...argv]);
    return program.opts().logLevel;
  };
  it.each([['DEBUG', 'debug'], ['Warn', 'warn'], ['error', 'error']])('%s → %s', (input, expected) => {
    expect(parse(['--log-level', input])).toBe(expected);
  });
  it('rejects an unknown level', () => {
    expect(() => parse(['--log-level', 'loud'])).toThrow();
  });
  it.each(['verbose', 'http', 'silly'])('rejects winston-only level %s (undocumented on the CLI)', (level) => {
    expect(() => parse(['--log-level', level])).toThrow(/error, warn, info, debug/);
  });
});

describe('displayInput (log-safe echo of image inputs)', () => {
  it('redacts the query of a URL input', () => {
    expect(displayInput('https://cdn.example/a.png?sig=SECRET')).toBe('https://cdn.example/a.png?[redacted]');
    expect(displayInput('HTTP://cdn.example/a.png?sig=SECRET')).not.toContain('SECRET');
  });
  it('leaves a local path as given', () => {
    expect(displayInput('./photos/cat?.png')).toBe('./photos/cat?.png');
  });
  it('renders undefined as empty', () => {
    expect(displayInput(undefined)).toBe('');
  });
});

describe('cli.ts echoes image inputs only through displayInput', () => {
  // Static guard. Round 4 of the security review defeated a per-line regex;
  // round 5 defeated a hand-written quote tracker (a nested template literal
  // containing ')' ended the call early). This version parses cli.ts with the
  // TypeScript compiler: every image/mask/reference/url option reference in a
  // logger.*() argument must be the direct argument of displayInput().
  const IMAGE_OBJ = /^(options|params|opts|globalOptions)$/;
  const IMAGE_PROP = /(image|mask|reference|url)/i;

  function analyse(code) {
    const sf = ts.createSourceFile('cli.ts', code, ts.ScriptTarget.Latest, true);
    const calls = [];
    const offenders = [];
    const isLoggerCall = (n) =>
      ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) &&
      ts.isIdentifier(n.expression.expression) && n.expression.expression.text === 'logger' &&
      /^(debug|info|warn|error)$/.test(n.expression.name.text);
    const isImageRef = (n) =>
      ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression) &&
      IMAGE_OBJ.test(n.expression.text) && IMAGE_PROP.test(n.name.text);
    const isWrapped = (n) =>
      ts.isCallExpression(n.parent) && ts.isIdentifier(n.parent.expression) &&
      n.parent.expression.text === 'displayInput';
    const scan = (node, line) => {
      if (isImageRef(node) && !isWrapped(node)) offenders.push({ line, ref: node.getText(sf) });
      ts.forEachChild(node, child => scan(child, line));
    };
    const walk = (node) => {
      if (isLoggerCall(node)) {
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        calls.push(line);
        node.arguments.forEach(arg => scan(arg, line));
      }
      ts.forEachChild(node, walk);
    };
    walk(sf);
    return { calls, offenders };
  }

  it('has no raw image option inside any logger call in cli.ts', async () => {
    const { readFileSync } = await import('node:fs');
    const source = readFileSync(new URL('../src/cli.ts', import.meta.url), 'utf8');
    const { calls, offenders } = analyse(source);
    expect(calls.length).toBeGreaterThan(20);
    expect(offenders).toEqual([]);
  });

  it.each([
    ["logger.info('Image-to-image: using input image ' + params.image);", 'prefix concatenation'],
    ['logger.info(`Input: ${options.image}`);', 'template literal'],
    ["logger.error(options.image + ' not found');", 'value-first concatenation'],
    ['logger.info(\n  `Input: ${options.image}`\n);', 'multi-line call'],
    ["logger.info('Input: ' +\n  options.initImage);", 'multi-line concatenation'],
    ['logger.info(`Input:\n${options.styleImage}\ndone`);', 'multi-line template literal'],
    ['logger.info(`Ref: ${options.backgroundReference}`);', 'a field outside the old fixed list'],
    ['logger.info(`prefix ${`)`} mid ${options.image} suffix`);', 'nested template literal containing )'],
    ["logger.info(String(options.image));", 'wrapped in the wrong function'],
  ])('control: flags %s (%s)', (code) => {
    expect(analyse(code).offenders).toHaveLength(1);
  });

  it.each([
    'logger.info(`Input: ${displayInput(options.image)}`);',
    "logger.info('Input: ' + displayInput(\n  options.image));",
    "logger.info('Image-to-image: using input image ' + displayInput(params.image));",
  ])('control: accepts the wrapped form %s', (code) => {
    expect(analyse(code).offenders).toEqual([]);
  });
});



describe('recordSafeParams', () => {
  // Dormant today (every params builder is flat) but the next shape change
  // would have leaked silently: round-5 review.
  it('recurses into nested objects and arrays of objects, and unwraps URL instances', () => {
    const out = recordSafeParams({
      nested: { image: 'https://cdn.example/a.png?sig=S' },
      list: [{ image: 'https://cdn.example/b.png?sig=S' }],
      url: new URL('https://cdn.example/c.png?sig=S'),
      buffer: Buffer.from('x'),
    });
    expect(JSON.stringify(out)).not.toContain('sig=S');
    expect(out.nested.image).toBe('https://cdn.example/a.png?[redacted]');
    expect(out.list[0].image).toBe('https://cdn.example/b.png?[redacted]');
    expect(out.url).toBe('https://cdn.example/c.png?[redacted]');
    expect(Buffer.isBuffer(out.buffer)).toBe(true);
  });

  it('redacts URL strings, element-wise in arrays, and leaves other values alone', () => {
    const out = recordSafeParams({
      image: 'https://cdn.example/a.png?sig=S',
      refs: ['https://cdn.example/b.png?sig=S', './local.png'],
      path: './photos/x?.png',
      n: 3,
      flag: true,
    });
    expect(out).toEqual({
      image: 'https://cdn.example/a.png?[redacted]',
      refs: ['https://cdn.example/b.png?[redacted]', './local.png'],
      path: './photos/x?.png',
      n: 3,
      flag: true,
    });
  });
});
