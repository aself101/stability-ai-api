/**
 * Configuration Tests
 * Tests for API configuration, endpoints, and constants
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  BASE_URL,
  MODEL_ENDPOINTS,
  ENDPOINT_FIELDS,
  EDIT_ENDPOINTS,
  EDIT_CONSTRAINTS,
  CONTROL_ENDPOINTS,
  CONTROL_CONSTRAINTS,
  STYLE_PRESETS,
  DEFAULT_POLL_INTERVAL,
  DEFAULT_TIMEOUT,
  MAX_RETRIES,
  ASPECT_RATIOS,
  OUTPUT_FORMATS,
  getOutputDir,
  getPollInterval,
  getTimeout,
  getStabilityApiKey,
  validateModelParams,
  getModelConstraints,
  validateEditParams,
  getEditConstraints,
  validateControlParams,
  getControlConstraints,
  validateApiKeyFormat,
  imageToImageErrors,
  MODEL_CONSTRAINTS,
  THREED_ENDPOINTS,
  THREED_CONSTRAINTS,
  validate3DParams,
  get3DConstraints,
  API_KEY_ENV,
} from '../src/config.js';

describe('Configuration Constants', () => {
  describe('Base URL', () => {
    it('should have valid BASE_URL', () => {
      expect(BASE_URL).toBeDefined();
      // Comfy's Stability-compatible host since 2.0; api.stability.ai answers 410.
      expect(BASE_URL).toBe('https://stability.comfy.org');
      expect(BASE_URL.startsWith('https://')).toBe(true);
    });
  });

  describe('Default Values', () => {
    it('should have DEFAULT_POLL_INTERVAL of 10 seconds', () => {
      expect(DEFAULT_POLL_INTERVAL).toBe(10);
    });

    it('should have DEFAULT_TIMEOUT of 300 seconds', () => {
      expect(DEFAULT_TIMEOUT).toBe(300);
    });

    it('should have MAX_RETRIES of 3', () => {
      expect(MAX_RETRIES).toBe(3);
    });
  });

  describe('ENDPOINT_FIELDS registry', () => {
    const submitPaths = [
      ...Object.entries(MODEL_ENDPOINTS).filter(([k]) => k !== 'results').map(([, p]) => p),
      ...Object.values(EDIT_ENDPOINTS),
      ...Object.values(CONTROL_ENDPOINTS),
      ...Object.values(THREED_ENDPOINTS),
    ];

    it('has an entry for every submit endpoint, and nothing else', () => {
      expect(submitPaths).toHaveLength(19);
      expect(Object.keys(ENDPOINT_FIELDS).sort()).toEqual([...submitPaths].sort());
    });

    it('declares every field once, never as both text and file', () => {
      for (const [path, { text, files }] of Object.entries(ENDPOINT_FIELDS)) {
        const all = [...text, ...files];
        expect(new Set(all).size, path).toBe(all.length);
      }
    });
  });

  describe('Model Endpoints', () => {
    it('should have exactly the model endpoint keys', () => {
      // One 'sd3' key since 1.0 — the variant is the `model` form field.
      expect(Object.keys(MODEL_ENDPOINTS).sort()).toEqual([
        'results', 'sd3', 'stable-image-core', 'stable-image-ultra',
        'upscale-conservative', 'upscale-creative', 'upscale-fast',
      ]);
    });

    it('should have generate endpoints', () => {
      expect(MODEL_ENDPOINTS['stable-image-ultra']).toBe('/v2beta/stable-image/generate/ultra');
      expect(MODEL_ENDPOINTS['stable-image-core']).toBe('/v2beta/stable-image/generate/core');
      expect(MODEL_ENDPOINTS['sd3']).toBe('/v2beta/stable-image/generate/sd3');
    });

    it('should have upscale endpoints', () => {
      expect(MODEL_ENDPOINTS['upscale-fast']).toBe('/v2beta/stable-image/upscale/fast');
      expect(MODEL_ENDPOINTS['upscale-conservative']).toBe('/v2beta/stable-image/upscale/conservative');
      expect(MODEL_ENDPOINTS['upscale-creative']).toBe('/v2beta/stable-image/upscale/creative');
    });

    it('should have results endpoint', () => {
      expect(MODEL_ENDPOINTS.results).toBe('/v2beta/results');
    });

    it('should have valid endpoint paths', () => {
      Object.values(MODEL_ENDPOINTS).forEach(endpoint => {
        expect(endpoint).toMatch(/^\/v2beta\//);
      });
    });
  });

  describe('Aspect Ratios', () => {
    it('should have valid aspect ratios', () => {
      expect(ASPECT_RATIOS).toBeDefined();
      expect(ASPECT_RATIOS).toContain('1:1');
      expect(ASPECT_RATIOS).toContain('16:9');
      expect(ASPECT_RATIOS).toContain('21:9');
      expect(ASPECT_RATIOS.length).toBeGreaterThanOrEqual(7);
    });
  });

  describe('Output Formats', () => {
    it('should have valid output formats', () => {
      expect(OUTPUT_FORMATS).toBeDefined();
      expect(OUTPUT_FORMATS).toContain('png');
      expect(OUTPUT_FORMATS).toContain('jpeg');
      expect(OUTPUT_FORMATS).toContain('webp');
    });
  });
});

describe('Configuration Functions', () => {
  describe('getOutputDir', () => {
    it('should return default output directory', () => {
      const dir = getOutputDir();
      expect(dir).toBeDefined();
      expect(dir).toBe('datasets/stability');
    });
  });

  describe('getPollInterval', () => {
    it('should return poll interval', () => {
      const interval = getPollInterval();
      expect(interval).toBeDefined();
      expect(typeof interval).toBe('number');
      expect(interval).toBeGreaterThan(0);
    });

    it('should return DEFAULT_POLL_INTERVAL when env not set', () => {
      const interval = getPollInterval();
      expect(interval).toBe(DEFAULT_POLL_INTERVAL);
    });
  });

  describe('getTimeout', () => {
    it('should return timeout value', () => {
      const timeout = getTimeout();
      expect(timeout).toBeDefined();
      expect(typeof timeout).toBe('number');
      expect(timeout).toBeGreaterThan(0);
    });

    it('should return DEFAULT_TIMEOUT when env not set', () => {
      const timeout = getTimeout();
      expect(timeout).toBe(DEFAULT_TIMEOUT);
    });
  });

  describe('validateApiKeyFormat', () => {
    it('should reject empty string', () => {
      expect(validateApiKeyFormat('')).toBe(false);
    });

    it('should reject null', () => {
      expect(validateApiKeyFormat(null)).toBe(false);
    });

    it('should reject undefined', () => {
      expect(validateApiKeyFormat(undefined)).toBe(false);
    });

    it('should reject short keys', () => {
      expect(validateApiKeyFormat('short')).toBe(false);
      expect(validateApiKeyFormat('abc123')).toBe(false);
    });

    it('should accept valid-looking keys', () => {
      expect(validateApiKeyFormat('this-is-a-valid-looking-api-key')).toBe(true);
      expect(validateApiKeyFormat('sk_test_1234567890abcdef')).toBe(true);
    });

    it('should require minimum length of 10', () => {
      expect(validateApiKeyFormat('a'.repeat(9))).toBe(false);
      expect(validateApiKeyFormat('a'.repeat(10))).toBe(true);
      expect(validateApiKeyFormat('a'.repeat(11))).toBe(true);
    });
  });

  describe('validateModelParams', () => {
    describe('stable-image-ultra validation', () => {
      it('should accept valid parameters', () => {
        const result = validateModelParams('stable-image-ultra', {
          prompt: 'a cat',
          aspect_ratio: '1:1',
          seed: 42,
          output_format: 'png'
        });
        expect(result.valid).toBe(true);
        expect(result.errors).toHaveLength(0);
      });

      it('should reject invalid aspect ratio', () => {
        const result = validateModelParams('stable-image-ultra', {
          aspect_ratio: '32:9'
        });
        expect(result.valid).toBe(false);
        expect(result.errors.some(e => e.includes('Invalid aspect_ratio'))).toBe(true);
      });

      it('should validate seed range', () => {
        const result = validateModelParams('stable-image-ultra', {
          seed: 5000000000 // Too large
        });
        expect(result.valid).toBe(false);
        expect(result.errors.some(e => e.includes('Seed must be between'))).toBe(true);
      });

      it('should validate strength range', () => {
        const result = validateModelParams('stable-image-ultra', {
          strength: 2 // Out of range
        });
        expect(result.valid).toBe(false);
        expect(result.errors.some(e => e.includes('Strength must be between'))).toBe(true);
      });

      it('should reject prompt exceeding max length', () => {
        const longPrompt = 'a'.repeat(10001);
        const result = validateModelParams('stable-image-ultra', {
          prompt: longPrompt
        });
        expect(result.valid).toBe(false);
        expect(result.errors.some(e => e.includes('exceeds maximum length'))).toBe(true);
      });
    });

    describe('stable-image-core validation', () => {
      it('should accept valid parameters', () => {
        const result = validateModelParams('stable-image-core', {
          prompt: 'a dog',
          aspect_ratio: '16:9',
          style_preset: 'photographic'
        });
        expect(result.valid).toBe(true);
      });

      it('should validate style preset', () => {
        const result = validateModelParams('stable-image-core', {
          style_preset: 'invalid-style'
        });
        expect(result.valid).toBe(false);
        expect(result.errors.some(e => e.includes('Invalid style_preset'))).toBe(true);
      });
    });

    describe('sd3 validation', () => {
      it('should accept valid SD3 models', () => {
        const models = ['sd3.5-large', 'sd3.5-medium', 'sd3.5-large-turbo', 'sd3.5-flash'];
        models.forEach(model => {
          const result = validateModelParams('sd3', { model });
          expect(result.valid).toBe(true);
        });
      });

      it('should reject invalid model', () => {
        const result = validateModelParams('sd3', { model: 'invalid-model' });
        expect(result.valid).toBe(false);
        expect(result.errors.some(e => e.includes('Invalid model'))).toBe(true);
      });

      it('should accept exactly the four SD3.5 models', () => {
        expect(MODEL_CONSTRAINTS.sd3.models).toEqual(['sd3.5-large', 'sd3.5-large-turbo', 'sd3.5-medium', 'sd3.5-flash']);
      });

      it.each([[1, true], [10, true], [4.5, true], [0.5, false], [11, false]])('cfg_scale %s valid=%s', (cfg_scale, valid) => {
        expect(validateModelParams('sd3', { cfg_scale }).valid).toBe(valid);
      });

      it('should accept text-to-image and a complete image-to-image request', () => {
        expect(validateModelParams('sd3', { prompt: 'p', aspect_ratio: '16:9' }).valid).toBe(true);
        expect(validateModelParams('sd3', { prompt: 'p', image: 'x.png', strength: 0.5 }).valid).toBe(true);
      });

      it.each([
        [{ image: 'x.png' }, 'strength is required'],
        [{ strength: 0.5 }, 'strength applies only to image-to-image'],
        [{ image: 'x.png', strength: 0.5, aspect_ratio: '1:1' }, 'aspect_ratio is text-to-image only'],
        [{ image: 'x.png', strength: 1.5 }, 'Strength must be between 0 and 1'],
      ])('should reject %o', (params, message) => {
        const result = validateModelParams('sd3', params);
        expect(result.valid).toBe(false);
        expect(result.errors.join('\n')).toContain(message);
      });

      it('should not apply the aspect_ratio rule to Ultra', () => {
        expect(validateModelParams('stable-image-ultra', { image: 'x.png', strength: 0.5, aspect_ratio: '1:1' }).valid).toBe(true);
        expect(validateModelParams('stable-image-ultra', { strength: 0.5 }).valid).toBe(false);
      });

      it('should not apply image-to-image rules to models without strength', () => {
        expect(imageToImageErrors('stable-image-core', { image: 'x.png' })).toEqual([]);
      });
    });

    describe('upscale validation', () => {
      it('should accept valid upscale-fast parameters', () => {
        const result = validateModelParams('upscale-fast', {
          output_format: 'png'
        });
        expect(result.valid).toBe(true);
      });

      it('should validate creativity range for creative upscale', () => {
        const validResult = validateModelParams('upscale-creative', {
          creativity: 0.3
        });
        expect(validResult.valid).toBe(true);

        const invalidResult = validateModelParams('upscale-creative', {
          creativity: 0.6 // Too high
        });
        expect(invalidResult.valid).toBe(false);
        expect(invalidResult.errors.some(e => e.includes('Creativity must be between'))).toBe(true);
      });
    });

    describe('unknown model', () => {
      it('should reject unknown model', () => {
        const result = validateModelParams('invalid-model', {});
        expect(result.valid).toBe(false);
        expect(result.errors.some(e => e.includes('Unknown model'))).toBe(true);
      });
    });
  });

  describe('getModelConstraints', () => {
    it('should return constraints for valid model', () => {
      const constraints = getModelConstraints('stable-image-ultra');
      expect(constraints).toBeDefined();
      expect(constraints.aspectRatios).toBeDefined();
      expect(constraints.seed).toBeDefined();
    });

    it('should return null for invalid model', () => {
      const constraints = getModelConstraints('invalid-model');
      expect(constraints).toBeNull();
    });
  });
});

// ==================== Edit Features Tests ====================

describe('Edit Configuration', () => {
  describe('EDIT_ENDPOINTS', () => {
    it('should have all 7 edit endpoints defined', () => {
      expect(EDIT_ENDPOINTS).toBeDefined();
      expect(Object.keys(EDIT_ENDPOINTS).length).toBe(7);
    });

    it('should have correct endpoint paths', () => {
      expect(EDIT_ENDPOINTS['erase']).toBe('/v2beta/stable-image/edit/erase');
      expect(EDIT_ENDPOINTS['inpaint']).toBe('/v2beta/stable-image/edit/inpaint');
      expect(EDIT_ENDPOINTS['outpaint']).toBe('/v2beta/stable-image/edit/outpaint');
      expect(EDIT_ENDPOINTS['search-and-replace']).toBe('/v2beta/stable-image/edit/search-and-replace');
      expect(EDIT_ENDPOINTS['search-and-recolor']).toBe('/v2beta/stable-image/edit/search-and-recolor');
      expect(EDIT_ENDPOINTS['remove-background']).toBe('/v2beta/stable-image/edit/remove-background');
      expect(EDIT_ENDPOINTS['replace-background-and-relight']).toBe('/v2beta/stable-image/edit/replace-background-and-relight');
    });

    it('should have valid v2beta paths for all endpoints', () => {
      Object.values(EDIT_ENDPOINTS).forEach(endpoint => {
        expect(endpoint).toMatch(/^\/v2beta\/stable-image\/edit\//);
      });
    });
  });

  describe('EDIT_CONSTRAINTS', () => {
    it('should have constraints for all 7 edit operations', () => {
      expect(EDIT_CONSTRAINTS).toBeDefined();
      expect(Object.keys(EDIT_CONSTRAINTS).length).toBe(7);
    });

    it('should have correct erase constraints', () => {
      const erase = EDIT_CONSTRAINTS['erase'];
      expect(erase.grow_mask).toEqual({ min: 0, max: 20, default: 5 });
      expect(erase.seed).toBeDefined();
      expect(erase.outputFormats).toContain('png');
    });

    it('should have correct inpaint constraints', () => {
      const inpaint = EDIT_CONSTRAINTS['inpaint'];
      expect(inpaint.promptMaxLength).toBe(10000);
      expect(inpaint.grow_mask).toEqual({ min: 0, max: 100, default: 5 });
      expect(inpaint.stylePresets).toBeDefined();
    });

    it('should have correct outpaint constraints', () => {
      const outpaint = EDIT_CONSTRAINTS['outpaint'];
      expect(outpaint.direction).toEqual({ min: 0, max: 2000 });
      expect(outpaint.creativity).toEqual({ min: 0, max: 1, default: 0.5 });
      expect(outpaint.requiresAspectRatio).toBe(true);
    });

    it('should have stricter remove-background constraints', () => {
      const removeBg = EDIT_CONSTRAINTS['remove-background'];
      expect(removeBg.pixels.max).toBe(4194304); // 4MP max (stricter)
      expect(removeBg.outputFormats).not.toContain('jpeg'); // No JPEG
      expect(removeBg.outputFormats).toContain('png');
      expect(removeBg.outputFormats).toContain('webp');
    });

    it('should have async flag for replace-background-and-relight', () => {
      const replaceBg = EDIT_CONSTRAINTS['replace-background-and-relight'];
      expect(replaceBg.async).toBe(true);
      expect(replaceBg.light_source_directions).toContain('left');
      expect(replaceBg.light_source_directions).toContain('right');
      expect(replaceBg.light_source_directions).toContain('above');
      expect(replaceBg.light_source_directions).toContain('below');
    });
  });

  describe('STYLE_PRESETS', () => {
    it('should have all 17 style presets', () => {
      expect(STYLE_PRESETS).toBeDefined();
      expect(STYLE_PRESETS.length).toBe(17);
    });

    it('should include common style presets', () => {
      expect(STYLE_PRESETS).toContain('photographic');
      expect(STYLE_PRESETS).toContain('anime');
      expect(STYLE_PRESETS).toContain('cinematic');
      expect(STYLE_PRESETS).toContain('digital-art');
      expect(STYLE_PRESETS).toContain('pixel-art');
      expect(STYLE_PRESETS).toContain('tile-texture');
    });
  });
});

describe('validateEditParams', () => {
  describe('erase validation', () => {
    it('should accept valid erase parameters', () => {
      const result = validateEditParams('erase', {
        grow_mask: 5,
        output_format: 'png'
      });
      expect(result.valid).toBe(true);
    });

    it('should reject invalid grow_mask for erase', () => {
      const result = validateEditParams('erase', { grow_mask: 25 }); // Max is 20
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('grow_mask'))).toBe(true);
    });
  });

  describe('inpaint validation', () => {
    it('should accept valid inpaint parameters', () => {
      const result = validateEditParams('inpaint', {
        prompt: 'blue sky',
        grow_mask: 50,
        style_preset: 'photographic'
      });
      expect(result.valid).toBe(true);
    });

    it('should reject prompt exceeding max length', () => {
      const longPrompt = 'a'.repeat(10001);
      const result = validateEditParams('inpaint', { prompt: longPrompt });
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('exceeds maximum length'))).toBe(true);
    });

    it('should reject invalid style preset', () => {
      const result = validateEditParams('inpaint', { style_preset: 'invalid-style' });
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('Invalid style_preset'))).toBe(true);
    });
  });

  describe('outpaint validation', () => {
    it('should accept valid outpaint parameters', () => {
      const result = validateEditParams('outpaint', {
        left: 200,
        right: 200,
        creativity: 0.5
      });
      expect(result.valid).toBe(true);
    });

    it('should require at least one direction', () => {
      const result = validateEditParams('outpaint', { creativity: 0.5 });
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('At least one direction'))).toBe(true);
    });

    it('should reject direction values exceeding 2000', () => {
      const result = validateEditParams('outpaint', { left: 2500 });
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('left must be between'))).toBe(true);
    });

    it('should reject creativity out of range', () => {
      const result = validateEditParams('outpaint', { left: 100, creativity: 1.5 });
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('Creativity must be between'))).toBe(true);
    });
  });

  describe('search-and-replace validation', () => {
    it('should accept valid search-and-replace parameters', () => {
      const result = validateEditParams('search-and-replace', {
        prompt: 'golden retriever',
        search_prompt: 'cat',
        grow_mask: 3
      });
      expect(result.valid).toBe(true);
    });

    it('should reject invalid grow_mask', () => {
      const result = validateEditParams('search-and-replace', { grow_mask: 25 });
      expect(result.valid).toBe(false);
    });
  });

  describe('search-and-recolor validation', () => {
    it('should accept valid search-and-recolor parameters', () => {
      const result = validateEditParams('search-and-recolor', {
        prompt: 'bright red',
        select_prompt: 'car',
        grow_mask: 3
      });
      expect(result.valid).toBe(true);
    });
  });

  describe('remove-background validation', () => {
    it('should accept valid remove-background parameters', () => {
      const result = validateEditParams('remove-background', { output_format: 'png' });
      expect(result.valid).toBe(true);
    });

    it('should accept webp output format', () => {
      const result = validateEditParams('remove-background', { output_format: 'webp' });
      expect(result.valid).toBe(true);
    });

    it('should reject jpeg output format', () => {
      const result = validateEditParams('remove-background', { output_format: 'jpeg' });
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('output_format'))).toBe(true);
    });
  });

  describe('replace-background-and-relight validation', () => {
    it('should accept valid parameters with background_prompt', () => {
      const result = validateEditParams('replace-background-and-relight', {
        background_prompt: 'sunset beach',
        light_source_direction: 'right'
      });
      expect(result.valid).toBe(true);
    });

    it('should accept valid parameters with background_reference', () => {
      const result = validateEditParams('replace-background-and-relight', {
        background_reference: '/path/to/image.jpg'
      });
      expect(result.valid).toBe(true);
    });

    it('should require background_prompt or background_reference', () => {
      const result = validateEditParams('replace-background-and-relight', {
        light_source_direction: 'right'
      });
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('background_prompt or background_reference'))).toBe(true);
    });

    it('should validate light_source_direction values', () => {
      const result = validateEditParams('replace-background-and-relight', {
        background_prompt: 'test',
        light_source_direction: 'invalid'
      });
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('light_source_direction'))).toBe(true);
    });

    it('should require light_reference or light_source_direction for light_source_strength', () => {
      const result = validateEditParams('replace-background-and-relight', {
        background_prompt: 'test',
        light_source_strength: 0.5
      });
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('light_source_strength requires'))).toBe(true);
    });

    it('should accept light_source_strength with light_source_direction', () => {
      const result = validateEditParams('replace-background-and-relight', {
        background_prompt: 'test',
        light_source_direction: 'above',
        light_source_strength: 0.5
      });
      expect(result.valid).toBe(true);
    });

    it('should accept light_source_strength with light_reference', () => {
      const result = validateEditParams('replace-background-and-relight', {
        background_prompt: 'test',
        light_reference: '/path/to/light.jpg',
        light_source_strength: 0.5
      });
      expect(result.valid).toBe(true);
    });

    it('should validate preserve_original_subject range', () => {
      const result = validateEditParams('replace-background-and-relight', {
        background_prompt: 'test',
        preserve_original_subject: 1.5
      });
      expect(result.valid).toBe(false);
    });

    it('should validate original_background_depth range', () => {
      const result = validateEditParams('replace-background-and-relight', {
        background_prompt: 'test',
        original_background_depth: -0.5
      });
      expect(result.valid).toBe(false);
    });
  });

  describe('unknown operation', () => {
    it('should reject unknown edit operation', () => {
      const result = validateEditParams('invalid-operation', {});
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('Unknown edit operation'))).toBe(true);
    });
  });
});

describe('getEditConstraints', () => {
  it('should return constraints for valid edit operation', () => {
    const constraints = getEditConstraints('inpaint');
    expect(constraints).toBeDefined();
    expect(constraints.promptMaxLength).toBe(10000);
    expect(constraints.grow_mask).toBeDefined();
  });

  it('should return null for invalid edit operation', () => {
    const constraints = getEditConstraints('invalid-operation');
    expect(constraints).toBeNull();
  });
});

describe('getStabilityApiKey', () => {
  beforeEach(() => {
    // Both cleared: a developer's own COMFY_API_KEY or STABILITY_API_KEY must not leak in.
    vi.stubEnv('COMFY_API_KEY', undefined);
    vi.stubEnv('STABILITY_API_KEY', undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('reads COMFY_API_KEY', () => {
    expect(API_KEY_ENV).toBe('COMFY_API_KEY');
  });

  describe('CLI flag priority', () => {
    it('should return CLI-provided key when passed', () => {
      const cliKey = 'cli-provided-api-key-12345';
      const result = getStabilityApiKey(cliKey);
      expect(result).toBe(cliKey);
    });

    it('should prioritize CLI key over environment variable', () => {
      vi.stubEnv('COMFY_API_KEY', 'env-api-key-12345');
      const cliKey = 'cli-api-key-overrides';
      const result = getStabilityApiKey(cliKey);
      expect(result).toBe(cliKey);
    });
  });

  describe('Environment variable fallback', () => {
    it('should return env key when no CLI key provided', () => {
      vi.stubEnv('COMFY_API_KEY', 'env-comfy-api-key-98765');
      expect(getStabilityApiKey()).toBe('env-comfy-api-key-98765');
    });

    it('should return env key when CLI key is null', () => {
      vi.stubEnv('COMFY_API_KEY', 'fallback-env-key-54321');
      expect(getStabilityApiKey(null)).toBe('fallback-env-key-54321');
    });

    it('should return env key when CLI key is undefined', () => {
      vi.stubEnv('COMFY_API_KEY', 'undefined-fallback-key-11111');
      expect(getStabilityApiKey(undefined)).toBe('undefined-fallback-key-11111');
    });

    // Negative control for 2.0: 1.x returned this key, which would now be sent
    // to Comfy — disclosing a Stability credential without authenticating.
    it('never falls back to STABILITY_API_KEY, and says why', () => {
      vi.stubEnv('STABILITY_API_KEY', 'sk-stability-key-000000');
      expect(() => getStabilityApiKey()).toThrow('COMFY_API_KEY not found');
      expect(() => getStabilityApiKey()).toThrow('STABILITY_API_KEY is set but is not used');
    });

    it('prefers COMFY_API_KEY when both are set', () => {
      vi.stubEnv('STABILITY_API_KEY', 'sk-stability-key-000000');
      vi.stubEnv('COMFY_API_KEY', 'comfy-key-000000');
      expect(getStabilityApiKey()).toBe('comfy-key-000000');
    });
  });

  describe('Error handling', () => {
    it('should throw error when no API key available', () => {
      expect(() => getStabilityApiKey()).toThrow('COMFY_API_KEY not found');
    });

    it('should throw error with instructions when key missing', () => {
      expect(() => getStabilityApiKey()).toThrow('CLI flag');
      expect(() => getStabilityApiKey()).toThrow('Environment var');
      expect(() => getStabilityApiKey()).toThrow('Local .env file');
      expect(() => getStabilityApiKey()).toThrow('Global config');
      expect(() => getStabilityApiKey()).toThrow('platform.comfy.org');
    });

    it('does not mention STABILITY_API_KEY when it is not set', () => {
      expect(() => getStabilityApiKey()).not.toThrow('STABILITY_API_KEY');
    });

    it('should throw error when CLI key is empty string', () => {
      expect(() => getStabilityApiKey('')).toThrow('COMFY_API_KEY not found');
    });

    it('should throw error when env key is empty string', () => {
      vi.stubEnv('COMFY_API_KEY', '');
      expect(() => getStabilityApiKey()).toThrow('COMFY_API_KEY not found');
    });
  });
});

// ==================== 3D Tests ====================

describe('3D configuration', () => {
  it('maps both 3D models to their paths', () => {
    expect(THREED_ENDPOINTS).toEqual({
      'stable-fast-3d': '/v2beta/3d/stable-fast-3d',
      'stable-point-aware-3d': '/v2beta/3d/stable-point-aware-3d',
    });
  });

  it('keeps the two foreground_ratio ranges apart (they differ by model)', () => {
    expect(THREED_CONSTRAINTS['stable-fast-3d'].foreground_ratio).toMatchObject({ min: 0.1, max: 1 });
    expect(THREED_CONSTRAINTS['stable-point-aware-3d'].foreground_ratio).toMatchObject({ min: 1, max: 2 });
  });

  it('get3DConstraints returns null for an unknown model', () => {
    expect(get3DConstraints('stable-zero123')).toBeNull();
    expect(get3DConstraints('stable-fast-3d')).toBe(THREED_CONSTRAINTS['stable-fast-3d']);
  });
});

describe('validate3DParams', () => {
  it('accepts an empty parameter set (server defaults apply)', () => {
    expect(validate3DParams('stable-fast-3d', {})).toEqual({ valid: true, errors: [] });
    expect(validate3DParams('stable-point-aware-3d', {})).toEqual({ valid: true, errors: [] });
  });

  it('accepts the boundaries', () => {
    expect(validate3DParams('stable-fast-3d', { foreground_ratio: 0.1, vertex_count: -1, texture_resolution: 2048, remesh: 'quad' }).valid).toBe(true);
    expect(validate3DParams('stable-fast-3d', { foreground_ratio: 1, vertex_count: 20000 }).valid).toBe(true);
    expect(validate3DParams('stable-point-aware-3d', {
      foreground_ratio: 2, target_count: 100, guidance_scale: 10, seed: 4294967294, target_type: 'face', texture_resolution: 512,
    }).valid).toBe(true);
  });

  it.each([
    ['stable-fast-3d', { foreground_ratio: 1.3 }, 'foreground_ratio must be between 0.1 and 1'],
    ['stable-point-aware-3d', { foreground_ratio: 0.85 }, 'foreground_ratio must be between 1 and 2'],
    ['stable-fast-3d', { vertex_count: -2 }, 'vertex_count must be between -1 and 20000'],
    ['stable-point-aware-3d', { target_count: 99 }, 'target_count must be between 100 and 20000'],
    ['stable-point-aware-3d', { guidance_scale: 11 }, 'guidance_scale must be between 1 and 10'],
    ['stable-point-aware-3d', { seed: 4294967295 }, 'seed must be between 0 and 4294967294'],
    ['stable-fast-3d', { texture_resolution: 4096 }, 'Invalid texture_resolution "4096"'],
    ['stable-fast-3d', { remesh: 'voxel' }, 'Invalid remesh "voxel"'],
    ['stable-point-aware-3d', { target_type: 'edge' }, 'Invalid target_type "edge"'],
    ['stable-fast-3d', { foreground_ratio: Number.NaN }, 'foreground_ratio must be between'],
  ])('%s rejects %j', (model, params, message) => {
    const result = validate3DParams(model, params);
    expect(result.valid).toBe(false);
    expect(result.errors.join('; ')).toContain(message);
  });

  it.each([
    ['stable-fast-3d', { vertex_count: 1.5 }, 'vertex_count must be a whole number'],
    ['stable-point-aware-3d', { target_count: 100.5 }, 'target_count must be a whole number'],
    ['stable-point-aware-3d', { seed: 7.2 }, 'seed must be a whole number'],
  ])('%s rejects fractional %j', (model, params, message) => {
    expect(validate3DParams(model, params).errors).toEqual([`${message} for ${model}`]);
  });

  it('accepts texture_resolution as the string the API takes', () => {
    expect(validate3DParams('stable-fast-3d', { texture_resolution: '1024' }).valid).toBe(true);
  });

  it('rejects an unknown model', () => {
    expect(validate3DParams('stable-zero123', {})).toEqual({ valid: false, errors: ['Unknown 3D model: stable-zero123'] });
  });
});

// ==================== Control Endpoints Tests ====================

describe('Control Endpoints', () => {
  it('should have sketch endpoint', () => {
    expect(CONTROL_ENDPOINTS['sketch']).toBe('/v2beta/stable-image/control/sketch');
  });

  it('should have structure endpoint', () => {
    expect(CONTROL_ENDPOINTS['structure']).toBe('/v2beta/stable-image/control/structure');
  });

  it('should have style endpoint', () => {
    expect(CONTROL_ENDPOINTS['style']).toBe('/v2beta/stable-image/control/style');
  });

  it('should have style-transfer endpoint', () => {
    expect(CONTROL_ENDPOINTS['style-transfer']).toBe('/v2beta/stable-image/control/style-transfer');
  });
});

describe('Control Constraints', () => {
  it('should have sketch constraints', () => {
    expect(CONTROL_CONSTRAINTS['sketch']).toBeDefined();
    expect(CONTROL_CONSTRAINTS['sketch'].control_strength).toEqual({ min: 0, max: 1, default: 0.7 });
    expect(CONTROL_CONSTRAINTS['sketch'].stylePresets).toEqual(STYLE_PRESETS);
  });

  it('should have structure constraints', () => {
    expect(CONTROL_CONSTRAINTS['structure']).toBeDefined();
    expect(CONTROL_CONSTRAINTS['structure'].control_strength).toEqual({ min: 0, max: 1, default: 0.7 });
    expect(CONTROL_CONSTRAINTS['structure'].outputFormats).toEqual(OUTPUT_FORMATS);
  });

  it('should have style constraints with fidelity', () => {
    expect(CONTROL_CONSTRAINTS['style']).toBeDefined();
    expect(CONTROL_CONSTRAINTS['style'].fidelity).toEqual({ min: 0, max: 1, default: 0.5 });
    expect(CONTROL_CONSTRAINTS['style'].aspectRatios).toEqual(ASPECT_RATIOS);
  });

  it('should have style-transfer constraints', () => {
    expect(CONTROL_CONSTRAINTS['style-transfer']).toBeDefined();
    expect(CONTROL_CONSTRAINTS['style-transfer'].style_strength).toEqual({ min: 0, max: 1, default: 1 });
    expect(CONTROL_CONSTRAINTS['style-transfer'].composition_fidelity).toEqual({ min: 0, max: 1, default: 0.9 });
    expect(CONTROL_CONSTRAINTS['style-transfer'].change_strength).toEqual({ min: 0.1, max: 1, default: 0.9 });
  });
});

describe('getControlConstraints', () => {
  it('should return constraints for sketch', () => {
    const constraints = getControlConstraints('sketch');
    expect(constraints).toBeDefined();
    expect(constraints.control_strength).toBeDefined();
  });

  it('should return constraints for structure', () => {
    const constraints = getControlConstraints('structure');
    expect(constraints).toBeDefined();
    expect(constraints.control_strength).toBeDefined();
  });

  it('should return constraints for style', () => {
    const constraints = getControlConstraints('style');
    expect(constraints).toBeDefined();
    expect(constraints.fidelity).toBeDefined();
  });

  it('should return constraints for style-transfer', () => {
    const constraints = getControlConstraints('style-transfer');
    expect(constraints).toBeDefined();
    expect(constraints.style_strength).toBeDefined();
  });

  it('should return null for unknown operation', () => {
    const constraints = getControlConstraints('unknown');
    expect(constraints).toBeNull();
  });
});

describe('validateControlParams', () => {
  describe('Sketch Operation', () => {
    it('should validate valid sketch parameters', () => {
      const result = validateControlParams('sketch', {
        prompt: 'medieval castle',
        control_strength: 0.7,
        output_format: 'png'
      });
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject control_strength out of range (too high)', () => {
      const result = validateControlParams('sketch', { control_strength: 1.5 });
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('control_strength');
    });

    it('should reject control_strength out of range (negative)', () => {
      const result = validateControlParams('sketch', { control_strength: -0.1 });
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('control_strength');
    });

    it('should reject invalid style_preset', () => {
      const result = validateControlParams('sketch', { style_preset: 'invalid-style' });
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('style_preset');
    });
  });

  describe('Structure Operation', () => {
    it('should validate valid structure parameters', () => {
      const result = validateControlParams('structure', {
        prompt: 'garden shrub',
        control_strength: 0.6,
        seed: 42
      });
      expect(result.valid).toBe(true);
    });

    it('should reject prompt exceeding max length', () => {
      const longPrompt = 'a'.repeat(10001);
      const result = validateControlParams('structure', { prompt: longPrompt });
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('Prompt exceeds');
    });

    it('should reject invalid output_format', () => {
      const result = validateControlParams('structure', { output_format: 'bmp' });
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('output_format');
    });
  });

  describe('Style Operation', () => {
    it('should validate valid style parameters', () => {
      const result = validateControlParams('style', {
        prompt: 'portrait of a chicken',
        fidelity: 0.8,
        aspect_ratio: '16:9'
      });
      expect(result.valid).toBe(true);
    });

    it('should reject fidelity out of range (too high)', () => {
      const result = validateControlParams('style', { fidelity: 1.5 });
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('fidelity');
    });

    it('should reject fidelity out of range (negative)', () => {
      const result = validateControlParams('style', { fidelity: -0.1 });
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('fidelity');
    });

    it('should reject invalid aspect_ratio', () => {
      const result = validateControlParams('style', { aspect_ratio: '5:3' });
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('aspect_ratio');
    });

    it('should accept valid aspect_ratio', () => {
      const result = validateControlParams('style', { aspect_ratio: '16:9' });
      expect(result.valid).toBe(true);
    });
  });

  describe('Style Transfer Operation', () => {
    it('should validate valid style-transfer parameters', () => {
      const result = validateControlParams('style-transfer', {
        style_strength: 0.8,
        composition_fidelity: 0.95,
        change_strength: 0.7
      });
      expect(result.valid).toBe(true);
    });

    it('should validate minimal style-transfer parameters', () => {
      const result = validateControlParams('style-transfer', {});
      expect(result.valid).toBe(true);
    });

    it('should reject style_strength out of range', () => {
      const result = validateControlParams('style-transfer', { style_strength: 1.5 });
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('style_strength');
    });

    it('should reject composition_fidelity out of range', () => {
      const result = validateControlParams('style-transfer', { composition_fidelity: -0.1 });
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('composition_fidelity');
    });

    it('should reject change_strength below minimum', () => {
      const result = validateControlParams('style-transfer', { change_strength: 0.05 });
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('change_strength');
    });

    it('should reject change_strength above maximum', () => {
      const result = validateControlParams('style-transfer', { change_strength: 1.5 });
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('change_strength');
    });

    it('should accept optional prompt', () => {
      const result = validateControlParams('style-transfer', {
        prompt: 'watercolor style'
      });
      expect(result.valid).toBe(true);
    });
  });

  describe('Common Validations', () => {
    it('should reject unknown control operation', () => {
      const result = validateControlParams('unknown-control', {});
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('Unknown control operation');
    });

    it('should validate seed range for all operations', () => {
      const operations = ['sketch', 'structure', 'style', 'style-transfer'];
      for (const op of operations) {
        const result = validateControlParams(op, { seed: 4294967295 });
        expect(result.valid).toBe(false);
        expect(result.errors[0]).toContain('Seed');
      }
    });

    it('should accept valid seed for all operations', () => {
      const operations = ['sketch', 'structure', 'style', 'style-transfer'];
      for (const op of operations) {
        const result = validateControlParams(op, { seed: 42 });
        expect(result.valid).toBe(true);
      }
    });

    it('should validate negative_prompt length', () => {
      const longPrompt = 'b'.repeat(10001);
      const result = validateControlParams('sketch', { negative_prompt: longPrompt });
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('Negative prompt exceeds');
    });
  });
});

// ==================== Exact seed boundaries (1.0) ====================
// The API's seed range is 0..4294967294. Earlier tests used 5000000000, which
// cannot tell `seed > max` from `seed >= max`; the ship pipeline's
// test-architect mutated exactly that and it survived. Every validator and
// every operation is pinned at the edges.
describe('seed boundaries: 0 and 4294967294 accepted, -1 and 4294967295 rejected', () => {
  const MAX_SEED = 4294967294;
  const cases = [
    ...Object.keys(MODEL_CONSTRAINTS).filter(k => MODEL_CONSTRAINTS[k].seed)
      .map(k => [`model ${k}`, (seed) => validateModelParams(k, { seed })]),
    ...Object.keys(EDIT_CONSTRAINTS).filter(k => EDIT_CONSTRAINTS[k].seed)
      .map(k => [`edit ${k}`, (seed) => validateEditParams(k, { seed, prompt: 'p', search_prompt: 's', select_prompt: 's', left: 10, background_prompt: 'b' })]),
    ...Object.keys(CONTROL_CONSTRAINTS).filter(k => CONTROL_CONSTRAINTS[k].seed)
      .map(k => [`control ${k}`, (seed) => validateControlParams(k, { seed, prompt: 'p' })]),
  ];
  const seedErrors = (r) => r.errors.filter(e => /seed/i.test(e));

  it('covers every validator that constrains seed', () => {
    expect(cases).toHaveLength(15); // 5 model + 6 edit (remove-background has no seed) + 4 control
  });

  it.each(cases)('%s', (_name, validate) => {
    expect(seedErrors(validate(0))).toEqual([]);
    expect(seedErrors(validate(MAX_SEED))).toEqual([]);
    expect(seedErrors(validate(MAX_SEED + 1))).toHaveLength(1);
    expect(seedErrors(validate(-1))).toHaveLength(1);
  });
});

// NaN and Infinity used to pass every range check (`v < min || v > max` is
// false for NaN), so a bad number reached the server as the string "NaN".
describe('range checks reject non-finite numbers', () => {
  it.each([
    ['model seed', () => validateModelParams('stable-image-core', { seed: NaN })],
    ['model cfg_scale', () => validateModelParams('sd3', { cfg_scale: Infinity })],
    ['model strength', () => validateModelParams('sd3', { image: 'x.png', strength: NaN })],
    ['edit grow_mask', () => validateEditParams('erase', { grow_mask: NaN })],
    ['edit outpaint direction', () => validateEditParams('outpaint', { left: NaN })],
    ['control strength', () => validateControlParams('sketch', { prompt: 'p', control_strength: NaN })],
  ])('%s', (_name, run) => {
    expect(run().valid).toBe(false);
  });
});

// Importing the library must not read .env files (it did on import until 1.0,
// so a server importing the SDK picked up the working directory's and the
// user's ~/.stability key). Run in a child process from a directory holding a
// .env, with HOME pointed at an empty directory.
describe('importing the library has no .env side effect', () => {
  it('does not load ./.env on import; loadEnvFiles() does', async () => {
    const { mkdtempSync, writeFileSync, rmSync } = await import('fs');
    const { tmpdir } = await import('os');
    const { join } = await import('path');
    const { spawnSync } = await import('child_process');
    const { pathToFileURL } = await import('url');
    const cwd = mkdtempSync(join(tmpdir(), 'sai-env-'));
    const home = mkdtempSync(join(tmpdir(), 'sai-home-'));
    try {
      writeFileSync(join(cwd, '.env'), 'STABILITY_API_KEY=sk-from-dotenv-file\n');
      const config = pathToFileURL(join(process.cwd(), 'src/config.ts')).href;
      // The child runs in a temp dir with no node_modules, so load tsx by path.
      const tsx = pathToFileURL(join(process.cwd(), 'node_modules/tsx/dist/loader.mjs')).href;
      const run = (code) => spawnSync(process.execPath, ['--import', tsx, '--input-type=module', '-e', code], {
        cwd,
        env: { PATH: process.env.PATH, HOME: home },
        encoding: 'utf8',
      });

      const onImport = run(`await import(${JSON.stringify(config)}); console.log(process.env.STABILITY_API_KEY ?? 'unset');`);
      expect(onImport.stderr).toBe('');
      expect(onImport.stdout.trim()).toBe('unset');

      const explicit = run(`const c = await import(${JSON.stringify(config)}); c.loadEnvFiles(); console.log(process.env.STABILITY_API_KEY ?? 'unset');`);
      expect(explicit.stdout.trim()).toBe('sk-from-dotenv-file');
    } finally {
      rmSync(cwd, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
    }
  }, 20000);
});

describe('replace-background range and length edges', () => {
  const base = { background_prompt: 'b' };
  it.each([[0, true], [1, true], [-0.01, false], [1.01, false]])('light_source_strength %s valid=%s (with a direction)', (v, valid) => {
    expect(validateEditParams('replace-background-and-relight', { ...base, light_source_direction: 'left', light_source_strength: v }).valid).toBe(valid);
  });
  it.each([[10000, true], [10001, false]])('background_prompt of %s characters valid=%s', (n, valid) => {
    expect(validateEditParams('replace-background-and-relight', { background_prompt: 'a'.repeat(n) }).valid).toBe(valid);
  });
});
