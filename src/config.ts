/**
 * Stability AI API Configuration
 *
 * Handles authentication and API configuration settings.
 *
 * Since 2.0 the API is served by Comfy (`https://stability.comfy.org`), which
 * took over Stability AI's image and 3D API with the same paths and request
 * bodies; `api.stability.ai` answers those routes with `410 endpoint_sunset`.
 * The key is a **Comfy** API key — a Stability key does not authenticate there.
 * See docs/DECISIONS.md #24.
 *
 * API key can be provided via (in priority order):
 * 1. Command line flag: --api-key (CLI)
 * 2. Environment variable: COMFY_API_KEY
 * 3. Local .env file in current directory (CLI, or after `loadEnvFiles()`)
 * 4. Global config: ~/.stability/.env (CLI, or after `loadEnvFiles()`)
 *
 * `STABILITY_API_KEY` is never read as a fallback: it holds a Stability
 * credential, and sending it to Comfy would disclose it to a third party
 * without authenticating anything.
 *
 * The library itself never reads files on import (see `loadEnvFiles`).
 *
 * To obtain an API key: https://platform.comfy.org/profile/api-keys, then add
 * credits to the same workspace (Settings → Billing).
 */

import dotenv from 'dotenv';
import { existsSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import type {
  ModelEndpoints,
  EditEndpoints,
  ControlEndpoints,
  EndpointFields,
  ModelConstraints,
  EditConstraints,
  ControlConstraints,
  ThreeDEndpoints,
  ThreeDConstraints,
  ValidationResult,
} from './types/index.js';

/**
 * Load `.env` from the current directory, then `~/.stability/.env`, into
 * `process.env` (existing variables win; dotenv never overwrites). The `sai`
 * CLI calls this at startup. Library code does not: until 1.0 it ran on
 * import, so any program importing the SDK silently read the working
 * directory's `.env` and the user's home-directory key, and a
 * `new StabilityAPI()` could bill whatever key was left there.
 * Call it yourself if you want the CLI's behaviour.
 */
export function loadEnvFiles(): void {
  dotenv.config();
  const globalConfigPath = join(homedir(), '.stability', '.env');
  if (existsSync(globalConfigPath)) {
    dotenv.config({ path: globalConfigPath });
  }
}

/**
 * API origin: Comfy's Stability-compatible endpoint. Override per client with
 * `new StabilityAPI({ baseUrl })` (HTTPS only). Until 2.0 this was
 * `https://api.stability.ai`, which now answers the image and 3D routes with
 * `410 endpoint_sunset` (observed 2026-12-13).
 */
export const BASE_URL = 'https://stability.comfy.org';

/** Environment variable the key is read from. */
export const API_KEY_ENV = 'COMFY_API_KEY';

/** Where a key is created (shown in key errors). */
export const API_KEY_URL = 'https://platform.comfy.org/profile/api-keys';

/** Seconds between `waitForResult` polls of an async task (Stability recommends 10). */
export const DEFAULT_POLL_INTERVAL = 10;
/** Seconds `waitForResult` waits for an async task before giving up (5 minutes). */
export const DEFAULT_TIMEOUT = 300;
/**
 * Consecutive transient failures `waitForResult` tolerates before throwing
 * (override per call with `maxRetries`). Submissions are never retried.
 */
export const MAX_RETRIES = 3;

/**
 * Paths for the generate and upscale endpoints, plus `results` (async polling),
 * keyed by the names the CLI and validators use. `sd3` serves every SD 3.5
 * variant; the variant is the `model` field.
 */
export const MODEL_ENDPOINTS: ModelEndpoints = {
  // Generate endpoints (all synchronous)
  'stable-image-ultra': '/v2beta/stable-image/generate/ultra',
  'stable-image-core': '/v2beta/stable-image/generate/core',
  // One endpoint serves every SD3.5 variant; the variant is the `model` field.
  // Until 1.0 this map carried 'sd3-large' / 'sd3-medium' / 'sd3-large-turbo'
  // keys, all pointing here — which read as retired SD3.0 model IDs.
  'sd3': '/v2beta/stable-image/generate/sd3',

  // Upscale endpoints
  'upscale-fast': '/v2beta/stable-image/upscale/fast', // synchronous
  'upscale-conservative': '/v2beta/stable-image/upscale/conservative', // synchronous
  'upscale-creative': '/v2beta/stable-image/upscale/creative', // asynchronous!

  // Results endpoint for async operations
  'results': '/v2beta/results'
};

/**
 * Every form field each endpoint accepts, keyed by path — the single source for
 * what the wrapper can send.
 *
 * Payload builders go through `StabilityAPI._submit`, which reads ONLY the
 * fields listed here (undefined values are skipped: the server's default applies).
 * `scripts/check-spec-drift.ts` requires each entry to equal Stability's published OpenAPI
 * request schema's property set exactly, so a field the API adds or drops fails
 * CI rather than going unnoticed. Mirrors bfl-api's MODEL_FIELDS (its DECISIONS
 * #2 and #6).
 *
 * Order is the order parts are written into the multipart body.
 */
export const ENDPOINT_FIELDS: Readonly<Record<string, EndpointFields>> = {
  '/v2beta/stable-image/generate/ultra': {
    text: ['prompt', 'negative_prompt', 'aspect_ratio', 'seed', 'output_format', 'style_preset', 'strength'],
    files: ['image'],
  },
  '/v2beta/stable-image/generate/core': {
    text: ['prompt', 'negative_prompt', 'aspect_ratio', 'seed', 'output_format', 'style_preset'],
    files: [],
  },
  // `mode` is derived by generateSD3 from whether `image` is set — never a
  // caller parameter (see docs/DECISIONS.md).
  '/v2beta/stable-image/generate/sd3': {
    text: [
      'prompt', 'mode', 'strength', 'aspect_ratio', 'model', 'seed', 'output_format',
      'style_preset', 'negative_prompt', 'cfg_scale',
    ],
    files: ['image'],
  },
  '/v2beta/stable-image/upscale/fast': {
    text: ['output_format'],
    files: ['image'],
  },
  '/v2beta/stable-image/upscale/conservative': {
    text: ['prompt', 'negative_prompt', 'creativity', 'seed', 'output_format'],
    files: ['image'],
  },
  '/v2beta/stable-image/upscale/creative': {
    text: ['prompt', 'negative_prompt', 'creativity', 'seed', 'output_format', 'style_preset'],
    files: ['image'],
  },
  '/v2beta/stable-image/edit/erase': {
    text: ['grow_mask', 'seed', 'output_format'],
    files: ['image', 'mask'],
  },
  '/v2beta/stable-image/edit/inpaint': {
    text: ['prompt', 'negative_prompt', 'grow_mask', 'seed', 'output_format', 'style_preset'],
    files: ['image', 'mask'],
  },
  '/v2beta/stable-image/edit/outpaint': {
    text: ['left', 'right', 'up', 'down', 'creativity', 'prompt', 'seed', 'output_format', 'style_preset'],
    files: ['image'],
  },
  '/v2beta/stable-image/edit/search-and-replace': {
    text: ['prompt', 'search_prompt', 'negative_prompt', 'grow_mask', 'seed', 'output_format', 'style_preset'],
    files: ['image'],
  },
  '/v2beta/stable-image/edit/search-and-recolor': {
    text: ['prompt', 'select_prompt', 'negative_prompt', 'grow_mask', 'seed', 'output_format', 'style_preset'],
    files: ['image'],
  },
  '/v2beta/stable-image/edit/remove-background': {
    text: ['output_format'],
    files: ['image'],
  },
  '/v2beta/stable-image/edit/replace-background-and-relight': {
    text: [
      'background_prompt', 'foreground_prompt', 'negative_prompt', 'preserve_original_subject',
      'original_background_depth', 'keep_original_background', 'light_source_direction',
      'light_source_strength', 'seed', 'output_format',
    ],
    files: ['subject_image', 'background_reference', 'light_reference'],
  },
  '/v2beta/stable-image/control/sketch': {
    text: ['prompt', 'control_strength', 'negative_prompt', 'seed', 'output_format', 'style_preset'],
    files: ['image'],
  },
  '/v2beta/stable-image/control/structure': {
    text: ['prompt', 'control_strength', 'negative_prompt', 'seed', 'output_format', 'style_preset'],
    files: ['image'],
  },
  '/v2beta/stable-image/control/style': {
    text: ['prompt', 'negative_prompt', 'aspect_ratio', 'fidelity', 'seed', 'output_format', 'style_preset'],
    files: ['image'],
  },
  '/v2beta/stable-image/control/style-transfer': {
    text: ['prompt', 'negative_prompt', 'seed', 'style_strength', 'composition_fidelity', 'change_strength', 'output_format'],
    files: ['init_image', 'style_image'],
  },
  // 3D (2.0): image in, binary glTF (.glb) out.
  '/v2beta/3d/stable-fast-3d': {
    text: ['texture_resolution', 'foreground_ratio', 'remesh', 'vertex_count'],
    files: ['image'],
  },
  '/v2beta/3d/stable-point-aware-3d': {
    text: ['texture_resolution', 'foreground_ratio', 'remesh', 'target_type', 'target_count', 'guidance_scale', 'seed'],
    files: ['image'],
  },
};

/** Aspect ratios the generate and control/style endpoints accept. */
export const ASPECT_RATIOS = ['21:9', '16:9', '3:2', '5:4', '1:1', '4:5', '2:3', '9:16', '9:21'];

/** Output formats (`remove-background` accepts only png and webp). */
export const OUTPUT_FORMATS = ['jpeg', 'png', 'webp'];

/** The 17 style presets the API accepts wherever an endpoint takes `style_preset`. */
export const STYLE_PRESETS = [
  'enhance', 'anime', 'photographic', 'digital-art', 'comic-book',
  'fantasy-art', 'line-art', 'analog-film', 'neon-punk', 'isometric',
  'low-poly', 'origami', 'modeling-compound', 'cinematic', '3d-model',
  'pixel-art', 'tile-texture'
];

/** Paths for the 7 edit endpoints. `replace-background-and-relight` is asynchronous. */
export const EDIT_ENDPOINTS: EditEndpoints = {
  'erase': '/v2beta/stable-image/edit/erase',
  'inpaint': '/v2beta/stable-image/edit/inpaint',
  'outpaint': '/v2beta/stable-image/edit/outpaint',
  'search-and-replace': '/v2beta/stable-image/edit/search-and-replace',
  'search-and-recolor': '/v2beta/stable-image/edit/search-and-recolor',
  'remove-background': '/v2beta/stable-image/edit/remove-background',
  'replace-background-and-relight': '/v2beta/stable-image/edit/replace-background-and-relight' // async!
};

/**
 * Value constraints per edit operation, enforced by `validateEditParams`.
 * Ranges and enums are checked against Stability's published spec by `npm run check:spec`
 * (Comfy publishes none and says it keeps Stability's request bodies; DECISIONS #3, #24).
 */
export const EDIT_CONSTRAINTS: EditConstraints = {
  'erase': {
    grow_mask: { min: 0, max: 20, default: 5 },
    seed: { min: 0, max: 4294967294 },
    outputFormats: OUTPUT_FORMATS,
    pixels: { min: 4096, max: 9437184 }
  },
  'inpaint': {
    promptMaxLength: 10000,
    grow_mask: { min: 0, max: 100, default: 5 },
    seed: { min: 0, max: 4294967294 },
    outputFormats: OUTPUT_FORMATS,
    stylePresets: STYLE_PRESETS,
    pixels: { min: 4096, max: 9437184 }
  },
  'outpaint': {
    promptMaxLength: 10000,
    direction: { min: 0, max: 2000 }, // left, right, up, down
    creativity: { min: 0, max: 1, default: 0.5 },
    seed: { min: 0, max: 4294967294 },
    outputFormats: OUTPUT_FORMATS,
    stylePresets: STYLE_PRESETS,
    pixels: { min: 4096, max: 9437184 },
    requiresAspectRatio: true // 1:2.5 to 2.5:1
  },
  'search-and-replace': {
    promptMaxLength: 10000,
    grow_mask: { min: 0, max: 20, default: 3 },
    seed: { min: 0, max: 4294967294 },
    outputFormats: OUTPUT_FORMATS,
    stylePresets: STYLE_PRESETS,
    pixels: { min: 4096, max: 9437184 },
    requiresAspectRatio: true
  },
  'search-and-recolor': {
    promptMaxLength: 10000,
    grow_mask: { min: 0, max: 20, default: 3 },
    seed: { min: 0, max: 4294967294 },
    outputFormats: OUTPUT_FORMATS,
    stylePresets: STYLE_PRESETS,
    pixels: { min: 4096, max: 9437184 },
    requiresAspectRatio: true
  },
  'remove-background': {
    outputFormats: ['png', 'webp'], // NO jpeg - transparency required
    pixels: { min: 4096, max: 4194304 } // stricter limit than other edit endpoints
  },
  'replace-background-and-relight': {
    promptMaxLength: 10000,
    preserve_original_subject: { min: 0, max: 1, default: 0.6 },
    original_background_depth: { min: 0, max: 1, default: 0.5 },
    light_source_strength: { min: 0, max: 1, default: 0.3 },
    light_source_directions: ['left', 'right', 'above', 'below'],
    // The API takes the strings 'true'/'false'; the wrapper's boolean
    // parameter stringifies to exactly those (buildFormData).
    keep_original_background: ['true', 'false'],
    seed: { min: 0, max: 4294967294 },
    outputFormats: OUTPUT_FORMATS,
    pixels: { min: 4096, max: 9437184 },
    requiresAspectRatio: true,
    async: true // returns task ID, requires polling
  }
};

/** Paths for the 4 control endpoints (all synchronous). */
export const CONTROL_ENDPOINTS: ControlEndpoints = {
  'sketch': '/v2beta/stable-image/control/sketch',
  'structure': '/v2beta/stable-image/control/structure',
  'style': '/v2beta/stable-image/control/style',
  'style-transfer': '/v2beta/stable-image/control/style-transfer'
};

/**
 * Value constraints per control operation, enforced by `validateControlParams`.
 * Checked against the live spec by `npm run check:spec`.
 */
export const CONTROL_CONSTRAINTS: ControlConstraints = {
  'sketch': {
    promptMaxLength: 10000,
    control_strength: { min: 0, max: 1, default: 0.7 },
    seed: { min: 0, max: 4294967294 },
    outputFormats: OUTPUT_FORMATS,
    stylePresets: STYLE_PRESETS,
    pixels: { min: 4096, max: 9437184 },
    requiresAspectRatio: true // 1:2.5 to 2.5:1
  },
  'structure': {
    promptMaxLength: 10000,
    control_strength: { min: 0, max: 1, default: 0.7 },
    seed: { min: 0, max: 4294967294 },
    outputFormats: OUTPUT_FORMATS,
    stylePresets: STYLE_PRESETS,
    pixels: { min: 4096, max: 9437184 },
    requiresAspectRatio: true // 1:2.5 to 2.5:1
  },
  'style': {
    promptMaxLength: 10000,
    fidelity: { min: 0, max: 1, default: 0.5 },
    aspectRatios: ASPECT_RATIOS,
    seed: { min: 0, max: 4294967294 },
    outputFormats: OUTPUT_FORMATS,
    stylePresets: STYLE_PRESETS,
    pixels: { min: 4096, max: 9437184 },
    requiresAspectRatio: true // 1:2.5 to 2.5:1
  },
  'style-transfer': {
    promptMaxLength: 10000,
    style_strength: { min: 0, max: 1, default: 1 },
    composition_fidelity: { min: 0, max: 1, default: 0.9 },
    change_strength: { min: 0.1, max: 1, default: 0.9 },
    seed: { min: 0, max: 4294967294 },
    outputFormats: OUTPUT_FORMATS,
    pixels: { min: 4096, max: 9437184 },
    requiresAspectRatio: true // 1:2.5 to 2.5:1
  }
};

/** Paths for the 2 image-to-3D endpoints (both synchronous; the response is a .glb). */
export const THREED_ENDPOINTS: ThreeDEndpoints = {
  'stable-fast-3d': '/v2beta/3d/stable-fast-3d',
  'stable-point-aware-3d': '/v2beta/3d/stable-point-aware-3d'
};

/**
 * Value constraints per 3D model, enforced by `validate3DParams`. Checked
 * against the spec by `npm run check:spec`. The spec types `texture_resolution`
 * as a string enum; the wrapper takes the number and it is sent as its string.
 * `foreground_ratio` has a different range on each model.
 */
export const THREED_CONSTRAINTS: ThreeDConstraints = {
  'stable-fast-3d': {
    texture_resolution: [512, 1024, 2048],
    foreground_ratio: { min: 0.1, max: 1, default: 0.85 },
    remesh: ['none', 'triangle', 'quad'],
    vertex_count: { min: -1, max: 20000, default: -1 }, // -1: no limit
    pixels: { min: 4096, max: 4194304 }
  },
  'stable-point-aware-3d': {
    texture_resolution: [512, 1024, 2048],
    foreground_ratio: { min: 1, max: 2, default: 1.3 },
    remesh: ['none', 'triangle', 'quad'],
    target_type: ['none', 'vertex', 'face'],
    target_count: { min: 100, max: 20000, default: 1000 },
    guidance_scale: { min: 1, max: 10, default: 3 },
    seed: { min: 0, max: 4294967294 },
    pixels: { min: 4096, max: 4194304 }
  }
};

/**
 * Value constraints per generate/upscale model, enforced by `validateModelParams`.
 * Checked against the live spec by `npm run check:spec`.
 */
export const MODEL_CONSTRAINTS: ModelConstraints = {
  'stable-image-ultra': {
    promptMaxLength: 10000,
    aspectRatios: ASPECT_RATIOS,
    outputFormats: OUTPUT_FORMATS,
    seed: { min: 0, max: 4294967294 },
    strength: { min: 0, max: 1 }, // for image-to-image
    stylePresets: STYLE_PRESETS
  },
  'stable-image-core': {
    promptMaxLength: 10000,
    aspectRatios: ASPECT_RATIOS,
    outputFormats: OUTPUT_FORMATS,
    seed: { min: 0, max: 4294967294 },
    stylePresets: STYLE_PRESETS
  },
  'sd3': {
    promptMaxLength: 10000,
    aspectRatios: ASPECT_RATIOS,
    outputFormats: OUTPUT_FORMATS,
    seed: { min: 0, max: 4294967294 },
    strength: { min: 0, max: 1 }, // for image-to-image
    // Server default 4 for Large/Medium, 1 for Turbo/Flash.
    cfg_scale: { min: 1, max: 10 },
    // sd3.5-flash is absent from the published OpenAPI `model` enum, but the
    // server's own validator lists it and accepts it (probed 2026-09-22), and
    // the spec's prose and pricing name it. See docs/DECISIONS.md.
    models: ['sd3.5-large', 'sd3.5-large-turbo', 'sd3.5-medium', 'sd3.5-flash'],
    stylePresets: STYLE_PRESETS,
    imageToImageForbidsAspectRatio: true
  },
  'upscale-fast': {
    outputFormats: OUTPUT_FORMATS
  },
  'upscale-conservative': {
    promptMaxLength: 10000,
    outputFormats: OUTPUT_FORMATS,
    seed: { min: 0, max: 4294967294 },
    creativity: { min: 0.2, max: 0.5 }
  },
  'upscale-creative': {
    promptMaxLength: 10000,
    outputFormats: OUTPUT_FORMATS,
    seed: { min: 0, max: 4294967294 },
    creativity: { min: 0.1, max: 0.5 },
    stylePresets: STYLE_PRESETS
  }
};

/**
 * Retrieve the API key (a Comfy key) from the CLI flag or `COMFY_API_KEY`.
 *
 * The name is kept from 1.x for compatibility; it no longer reads
 * `STABILITY_API_KEY`. When that variable is set and `COMFY_API_KEY` is not,
 * the error says so, because the likely cause is an un-migrated environment.
 *
 * @param cliApiKey - Optional API key passed via CLI flag (highest priority)
 * @returns The API key
 * @throws Error if no key is found
 *
 * @example
 * const apiKey = getStabilityApiKey();
 * const apiKey = getStabilityApiKey('xxxxx'); // From CLI flag
 */
export function getStabilityApiKey(cliApiKey: string | null = null): string {
  // Priority order:
  // 1. CLI flag (if provided)
  // 2. Environment variable
  const apiKey = cliApiKey || process.env[API_KEY_ENV];

  if (!apiKey) {
    throw new Error(missingKeyMessage());
  }

  return apiKey;
}

/**
 * The message for a missing key, shared by the CLI and the client. Names the
 * 1.x variable when it is the only one set.
 */
export function missingKeyMessage(): string {
  const lines = [
    `${API_KEY_ENV} not found. Please provide a Comfy API key via one of these methods:`,
    '',
    '  1. CLI flag:           sai --api-key YOUR_KEY generate ultra --prompt "..."',
    `  2. Environment var:    export ${API_KEY_ENV}=YOUR_KEY`,
    `  3. Local .env file:    Create .env in current directory with ${API_KEY_ENV}=YOUR_KEY`,
    `  4. Global config:      Create ~/.stability/.env with ${API_KEY_ENV}=YOUR_KEY`,
    '',
    `Get a key at ${API_KEY_URL} and add credits to the same workspace.`,
  ];
  if (process.env.STABILITY_API_KEY) {
    lines.push(
      '',
      'STABILITY_API_KEY is set but is not used: Stability AI\'s image and 3D API moved to Comfy',
      '(stability.comfy.org) and a Stability key does not authenticate there.'
    );
  }
  return lines.join('\n');
}

/**
 * Validate that the API key appears to be in correct format.
 *
 * @param apiKey - The API key string to validate
 * @returns True if API key format appears valid, false otherwise
 */
export function validateApiKeyFormat(apiKey: string): boolean {
  if (!apiKey) {
    return false;
  }

  // Basic validation - API key should be non-empty string
  if (apiKey.length < 10) {
    return false;
  }

  return true;
}

/**
 * Get the output directory for generated images.
 *
 * @returns Output directory path
 */
export function getOutputDir(): string {
  return process.env.STABILITY_OUTPUT_DIR || 'datasets/stability';
}

/**
 * Get the polling interval from environment or default.
 *
 * @returns Polling interval in seconds
 */
export function getPollInterval(): number {
  const interval = parseInt(process.env.STABILITY_POLL_INTERVAL || '');
  return isNaN(interval) ? DEFAULT_POLL_INTERVAL : interval;
}

/**
 * Get the timeout from environment or default.
 *
 * @returns Timeout in seconds
 */
export function getTimeout(): number {
  const timeout = parseInt(process.env.STABILITY_TIMEOUT || '');
  return isNaN(timeout) ? DEFAULT_TIMEOUT : timeout;
}

// ============================================================================
// Validation Helper Functions (Internal)
// These reduce duplication across validateModelParams, validateEditParams,
// and validateControlParams functions.
// ============================================================================

interface ValidationParams {
  prompt?: string;
  negative_prompt?: string;
  aspect_ratio?: string;
  output_format?: string;
  seed?: number;
  strength?: number;
  creativity?: number;
  cfg_scale?: number;
  image?: unknown;
  model?: string;
  style_preset?: string;
  grow_mask?: number;
  left?: number;
  right?: number;
  up?: number;
  down?: number;
  search_prompt?: string;
  select_prompt?: string;
  background_prompt?: string;
  foreground_prompt?: string;
  preserve_original_subject?: number;
  original_background_depth?: number;
  light_source_strength?: number;
  light_source_direction?: string;
  light_reference?: string;
  background_reference?: string;
  control_strength?: number;
  fidelity?: number;
  style_strength?: number;
  composition_fidelity?: number;
  change_strength?: number;
  [key: string]: unknown;
}

/**
 * Validate model parameters against constraints.
 * Pre-flight validation to catch errors before making API calls and wasting credits.
 *
 * @param model - Model name (stable-image-ultra, stable-image-core, sd3, upscale-fast, etc.)
 * @param params - Parameters to validate
 * @returns Validation result { valid: boolean, errors: string[] }
 *
 * @example
 * const validation = validateModelParams('stable-image-ultra', { prompt: 'a cat', aspect_ratio: '1:1' });
 * if (!validation.valid) {
 *   console.error('Validation errors:', validation.errors);
 * }
 */
export function validateModelParams(model: string, params: ValidationParams): ValidationResult {
  const errors: string[] = [];
  const constraints = MODEL_CONSTRAINTS[model];

  if (!constraints) {
    errors.push(`Unknown model: ${model}`);
    return { valid: false, errors };
  }

  // Validate prompt length
  if (params.prompt && constraints.promptMaxLength) {
    if (params.prompt.length > constraints.promptMaxLength) {
      errors.push(
        `Prompt exceeds maximum length of ${constraints.promptMaxLength} characters for ${model}`
      );
    }
  }

  // Validate negative_prompt length
  if (params.negative_prompt && constraints.promptMaxLength) {
    if (params.negative_prompt.length > constraints.promptMaxLength) {
      errors.push(
        `Negative prompt exceeds maximum length of ${constraints.promptMaxLength} characters for ${model}`
      );
    }
  }

  // Validate aspect_ratio
  if (params.aspect_ratio && constraints.aspectRatios) {
    if (!constraints.aspectRatios.includes(params.aspect_ratio)) {
      errors.push(
        `Invalid aspect_ratio "${params.aspect_ratio}" for ${model}. Valid ratios: ${constraints.aspectRatios.join(', ')}`
      );
    }
  }

  // Validate output_format
  if (params.output_format && constraints.outputFormats) {
    if (!constraints.outputFormats.includes(params.output_format)) {
      errors.push(
        `Invalid output_format "${params.output_format}" for ${model}. Valid formats: ${constraints.outputFormats.join(', ')}`
      );
    }
  }

  // Validate seed
  if (params.seed !== undefined && constraints.seed) {
    const { min, max } = constraints.seed;
    if (!Number.isFinite(params.seed) || params.seed < min || params.seed > max) {
      errors.push(`Seed must be between ${min} and ${max} for ${model}`);
    }
  }

  // Validate strength (for image-to-image)
  if (params.strength !== undefined && constraints.strength) {
    const { min, max } = constraints.strength;
    if (!Number.isFinite(params.strength) || params.strength < min || params.strength > max) {
      errors.push(`Strength must be between ${min} and ${max} for ${model}`);
    }
  }

  // Validate cfg_scale (SD3.5)
  if (params.cfg_scale !== undefined && constraints.cfg_scale) {
    const { min, max } = constraints.cfg_scale;
    if (!Number.isFinite(params.cfg_scale) || params.cfg_scale < min || params.cfg_scale > max) {
      errors.push(`cfg_scale must be between ${min} and ${max} for ${model}`);
    }
  }

  errors.push(...imageToImageErrors(model, params));

  // Validate creativity (for creative upscale)
  if (params.creativity !== undefined && constraints.creativity) {
    const { min, max } = constraints.creativity;
    if (!Number.isFinite(params.creativity) || params.creativity < min || params.creativity > max) {
      errors.push(`Creativity must be between ${min} and ${max} for ${model}`);
    }
  }

  // Validate model (for SD3)
  if (params.model && constraints.models) {
    if (!constraints.models.includes(params.model)) {
      errors.push(
        `Invalid model "${params.model}" for ${model}. Valid models: ${constraints.models.join(', ')}`
      );
    }
  }

  // Validate style_preset
  if (params.style_preset && constraints.stylePresets) {
    if (!constraints.stylePresets.includes(params.style_preset)) {
      errors.push(
        `Invalid style_preset "${params.style_preset}" for ${model}. Valid presets: ${constraints.stylePresets.join(', ')}`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Image-to-image rules for the generate endpoints that accept an input image
 * (Ultra, SD3.5): `image` and `strength` go together — the server requires
 * strength with an image, and a strength without one does nothing — and on
 * SD3.5 `aspect_ratio` is text-to-image only (the output takes the input's
 * shape). Shared by `validateModelParams` (CLI) and the API methods, which
 * enforce it before any request so programmatic callers get the same message.
 *
 * @returns error messages; empty when the combination is valid
 */
export function imageToImageErrors(
  model: string,
  params: { image?: unknown; strength?: number | null; aspect_ratio?: string }
): string[] {
  const constraints = MODEL_CONSTRAINTS[model];
  if (!constraints?.strength) return [];

  const errors: string[] = [];
  const hasImage = params.image !== undefined && params.image !== null && params.image !== '';
  const hasStrength = params.strength !== undefined && params.strength !== null;
  if (hasImage && !hasStrength) {
    errors.push(`strength is required with an input image for ${model} (0-1; 0 keeps the input, 1 ignores it)`);
  }
  if (hasStrength && !hasImage) {
    errors.push(`strength applies only to image-to-image for ${model}; provide an input image or drop strength`);
  }
  if (hasImage && params.aspect_ratio !== undefined && constraints.imageToImageForbidsAspectRatio) {
    errors.push(`aspect_ratio is text-to-image only for ${model}; image-to-image keeps the input's aspect ratio`);
  }
  return errors;
}

/**
 * Get model constraints for a specific model.
 *
 * @param model - Model name
 * @returns Model constraints or null if model not found
 */
export function getModelConstraints(model: string): ModelConstraints[string] | null {
  return MODEL_CONSTRAINTS[model] || null;
}

/**
 * Get edit constraints for a specific operation.
 *
 * @param operation - Edit operation name
 * @returns Edit constraints or null if operation not found
 */
export function getEditConstraints(operation: string): EditConstraints[string] | null {
  return EDIT_CONSTRAINTS[operation] || null;
}

/**
 * Validate edit operation parameters against constraints.
 * Pre-flight validation to catch errors before making API calls and wasting credits.
 *
 * @param operation - Edit operation (erase, inpaint, outpaint, etc.)
 * @param params - Parameters to validate
 * @returns Validation result { valid: boolean, errors: string[] }
 *
 * @example
 * const validation = validateEditParams('inpaint', { prompt: 'blue sky', grow_mask: 10 });
 * if (!validation.valid) {
 *   console.error('Validation errors:', validation.errors);
 * }
 */
export function validateEditParams(operation: string, params: ValidationParams): ValidationResult {
  const errors: string[] = [];
  const constraints = EDIT_CONSTRAINTS[operation];

  if (!constraints) {
    errors.push(`Unknown edit operation: ${operation}`);
    return { valid: false, errors };
  }

  // Validate prompt length
  if (params.prompt && constraints.promptMaxLength) {
    if (params.prompt.length > constraints.promptMaxLength) {
      errors.push(
        `Prompt exceeds maximum length of ${constraints.promptMaxLength} characters for ${operation}`
      );
    }
  }

  // Validate negative_prompt length
  if (params.negative_prompt && constraints.promptMaxLength) {
    if (params.negative_prompt.length > constraints.promptMaxLength) {
      errors.push(
        `Negative prompt exceeds maximum length of ${constraints.promptMaxLength} characters for ${operation}`
      );
    }
  }

  // Validate search_prompt length (for search-and-replace)
  if (params.search_prompt && constraints.promptMaxLength) {
    if (params.search_prompt.length > constraints.promptMaxLength) {
      errors.push(
        `Search prompt exceeds maximum length of ${constraints.promptMaxLength} characters for ${operation}`
      );
    }
  }

  // Validate select_prompt length (for search-and-recolor)
  if (params.select_prompt && constraints.promptMaxLength) {
    if (params.select_prompt.length > constraints.promptMaxLength) {
      errors.push(
        `Select prompt exceeds maximum length of ${constraints.promptMaxLength} characters for ${operation}`
      );
    }
  }

  // Validate background_prompt length (for replace-background-and-relight)
  if (params.background_prompt && constraints.promptMaxLength) {
    if (params.background_prompt.length > constraints.promptMaxLength) {
      errors.push(
        `Background prompt exceeds maximum length of ${constraints.promptMaxLength} characters for ${operation}`
      );
    }
  }

  // Validate foreground_prompt length (for replace-background-and-relight)
  if (params.foreground_prompt && constraints.promptMaxLength) {
    if (params.foreground_prompt.length > constraints.promptMaxLength) {
      errors.push(
        `Foreground prompt exceeds maximum length of ${constraints.promptMaxLength} characters for ${operation}`
      );
    }
  }

  // Validate output_format
  if (params.output_format && constraints.outputFormats) {
    if (!constraints.outputFormats.includes(params.output_format)) {
      errors.push(
        `Invalid output_format "${params.output_format}" for ${operation}. Valid formats: ${constraints.outputFormats.join(', ')}`
      );
    }
  }

  // Validate seed
  if (params.seed !== undefined && constraints.seed) {
    const { min, max } = constraints.seed;
    if (!Number.isFinite(params.seed) || params.seed < min || params.seed > max) {
      errors.push(`Seed must be between ${min} and ${max} for ${operation}`);
    }
  }

  // Validate grow_mask
  if (params.grow_mask !== undefined && constraints.grow_mask) {
    const { min, max } = constraints.grow_mask;
    if (!Number.isFinite(params.grow_mask) || params.grow_mask < min || params.grow_mask > max) {
      errors.push(`grow_mask must be between ${min} and ${max} for ${operation}`);
    }
  }

  // Validate creativity (for outpaint)
  if (params.creativity !== undefined && constraints.creativity) {
    const { min, max } = constraints.creativity;
    if (!Number.isFinite(params.creativity) || params.creativity < min || params.creativity > max) {
      errors.push(`Creativity must be between ${min} and ${max} for ${operation}`);
    }
  }

  // Validate direction values (for outpaint)
  if (constraints.direction) {
    const { min, max } = constraints.direction;
    const directions = ['left', 'right', 'up', 'down'] as const;
    for (const dir of directions) {
      const value = params[dir];
      if (value !== undefined && typeof value === 'number') {
        if (!Number.isFinite(value) || value < min || value > max) {
          errors.push(`${dir} must be between ${min} and ${max} for ${operation}`);
        }
      }
    }
  }

  // Validate at least one direction for outpaint
  if (operation === 'outpaint') {
    const hasDirection = (['left', 'right', 'up', 'down'] as const).some(
      dir => {
        const value = params[dir];
        return value !== undefined && typeof value === 'number' && value > 0;
      }
    );
    if (!hasDirection) {
      errors.push('At least one direction (left, right, up, down) must be greater than 0 for outpaint');
    }
  }

  // Validate style_preset
  if (params.style_preset && constraints.stylePresets) {
    if (!constraints.stylePresets.includes(params.style_preset)) {
      errors.push(
        `Invalid style_preset "${params.style_preset}" for ${operation}. Valid presets: ${constraints.stylePresets.join(', ')}`
      );
    }
  }

  // Validate preserve_original_subject (for replace-background-and-relight)
  if (params.preserve_original_subject !== undefined && constraints.preserve_original_subject) {
    const { min, max } = constraints.preserve_original_subject;
    if (!Number.isFinite(params.preserve_original_subject) || params.preserve_original_subject < min || params.preserve_original_subject > max) {
      errors.push(`preserve_original_subject must be between ${min} and ${max} for ${operation}`);
    }
  }

  // Validate original_background_depth (for replace-background-and-relight)
  if (params.original_background_depth !== undefined && constraints.original_background_depth) {
    const { min, max } = constraints.original_background_depth;
    if (!Number.isFinite(params.original_background_depth) || params.original_background_depth < min || params.original_background_depth > max) {
      errors.push(`original_background_depth must be between ${min} and ${max} for ${operation}`);
    }
  }

  // Validate light_source_strength (for replace-background-and-relight)
  if (params.light_source_strength !== undefined && constraints.light_source_strength) {
    const { min, max } = constraints.light_source_strength;
    if (!Number.isFinite(params.light_source_strength) || params.light_source_strength < min || params.light_source_strength > max) {
      errors.push(`light_source_strength must be between ${min} and ${max} for ${operation}`);
    }
  }

  // Validate light_source_direction (for replace-background-and-relight)
  if (params.light_source_direction && constraints.light_source_directions) {
    if (!constraints.light_source_directions.includes(params.light_source_direction)) {
      errors.push(
        `Invalid light_source_direction "${params.light_source_direction}" for ${operation}. Valid directions: ${constraints.light_source_directions.join(', ')}`
      );
    }
  }

  // Validate light_source_strength requires light_reference or light_source_direction
  if (params.light_source_strength !== undefined && operation === 'replace-background-and-relight') {
    if (!params.light_reference && !params.light_source_direction) {
      errors.push('light_source_strength requires either light_reference or light_source_direction');
    }
  }

  // Validate replace-background-and-relight requires background_prompt or background_reference
  if (operation === 'replace-background-and-relight') {
    if (!params.background_prompt && !params.background_reference) {
      errors.push('Either background_prompt or background_reference is required for replace-background-and-relight');
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Get control constraints for a specific operation.
 *
 * @param operation - Control operation name
 * @returns Control constraints or null if operation not found
 */
export function getControlConstraints(operation: string): ControlConstraints[string] | null {
  return CONTROL_CONSTRAINTS[operation] || null;
}

/**
 * Validate control operation parameters against constraints.
 * Pre-flight validation to catch errors before making API calls and wasting credits.
 *
 * @param operation - Control operation (sketch, structure, style, style-transfer)
 * @param params - Parameters to validate
 * @returns Validation result { valid: boolean, errors: string[] }
 *
 * @example
 * const validation = validateControlParams('sketch', { prompt: 'castle', control_strength: 0.7 });
 * if (!validation.valid) {
 *   console.error('Validation errors:', validation.errors);
 * }
 */
export function validateControlParams(operation: string, params: ValidationParams): ValidationResult {
  const errors: string[] = [];
  const constraints = CONTROL_CONSTRAINTS[operation];

  if (!constraints) {
    errors.push(`Unknown control operation: ${operation}`);
    return { valid: false, errors };
  }

  // Validate prompt length
  if (params.prompt && constraints.promptMaxLength) {
    if (params.prompt.length > constraints.promptMaxLength) {
      errors.push(
        `Prompt exceeds maximum length of ${constraints.promptMaxLength} characters for ${operation}`
      );
    }
  }

  // Validate negative_prompt length
  if (params.negative_prompt && constraints.promptMaxLength) {
    if (params.negative_prompt.length > constraints.promptMaxLength) {
      errors.push(
        `Negative prompt exceeds maximum length of ${constraints.promptMaxLength} characters for ${operation}`
      );
    }
  }

  // Validate output_format
  if (params.output_format && constraints.outputFormats) {
    if (!constraints.outputFormats.includes(params.output_format)) {
      errors.push(
        `Invalid output_format "${params.output_format}" for ${operation}. Valid formats: ${constraints.outputFormats.join(', ')}`
      );
    }
  }

  // Validate seed
  if (params.seed !== undefined && constraints.seed) {
    const { min, max } = constraints.seed;
    if (!Number.isFinite(params.seed) || params.seed < min || params.seed > max) {
      errors.push(`Seed must be between ${min} and ${max} for ${operation}`);
    }
  }

  // Validate control_strength (for sketch and structure)
  if (params.control_strength !== undefined && constraints.control_strength) {
    const { min, max } = constraints.control_strength;
    if (!Number.isFinite(params.control_strength) || params.control_strength < min || params.control_strength > max) {
      errors.push(`control_strength must be between ${min} and ${max} for ${operation}`);
    }
  }

  // Validate fidelity (for style)
  if (params.fidelity !== undefined && constraints.fidelity) {
    const { min, max } = constraints.fidelity;
    if (!Number.isFinite(params.fidelity) || params.fidelity < min || params.fidelity > max) {
      errors.push(`fidelity must be between ${min} and ${max} for ${operation}`);
    }
  }

  // Validate aspect_ratio (for style)
  if (params.aspect_ratio && constraints.aspectRatios) {
    if (!constraints.aspectRatios.includes(params.aspect_ratio)) {
      errors.push(
        `Invalid aspect_ratio "${params.aspect_ratio}" for ${operation}. Valid ratios: ${constraints.aspectRatios.join(', ')}`
      );
    }
  }

  // Validate style_strength (for style-transfer)
  if (params.style_strength !== undefined && constraints.style_strength) {
    const { min, max } = constraints.style_strength;
    if (!Number.isFinite(params.style_strength) || params.style_strength < min || params.style_strength > max) {
      errors.push(`style_strength must be between ${min} and ${max} for ${operation}`);
    }
  }

  // Validate composition_fidelity (for style-transfer)
  if (params.composition_fidelity !== undefined && constraints.composition_fidelity) {
    const { min, max } = constraints.composition_fidelity;
    if (!Number.isFinite(params.composition_fidelity) || params.composition_fidelity < min || params.composition_fidelity > max) {
      errors.push(`composition_fidelity must be between ${min} and ${max} for ${operation}`);
    }
  }

  // Validate change_strength (for style-transfer)
  if (params.change_strength !== undefined && constraints.change_strength) {
    const { min, max } = constraints.change_strength;
    if (!Number.isFinite(params.change_strength) || params.change_strength < min || params.change_strength > max) {
      errors.push(`change_strength must be between ${min} and ${max} for ${operation}`);
    }
  }

  // Validate style_preset
  if (params.style_preset && constraints.stylePresets) {
    if (!constraints.stylePresets.includes(params.style_preset)) {
      errors.push(
        `Invalid style_preset "${params.style_preset}" for ${operation}. Valid presets: ${constraints.stylePresets.join(', ')}`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Get 3D constraints for a specific model.
 *
 * @param model - 3D model key (stable-fast-3d, stable-point-aware-3d)
 * @returns Constraints or null if the model is unknown
 */
export function get3DConstraints(model: string): ThreeDConstraints[string] | null {
  return THREED_CONSTRAINTS[model] || null;
}

/**
 * Validate 3D generation parameters against constraints.
 * Pre-flight validation to catch errors before making API calls and spending credits.
 *
 * @param model - 3D model key (stable-fast-3d, stable-point-aware-3d)
 * @param params - Parameters to validate
 * @returns Validation result { valid: boolean, errors: string[] }
 *
 * @example
 * const validation = validate3DParams('stable-fast-3d', { texture_resolution: 2048 });
 */
export function validate3DParams(model: string, params: Record<string, unknown>): ValidationResult {
  const errors: string[] = [];
  const constraints = THREED_CONSTRAINTS[model];

  if (!constraints) {
    errors.push(`Unknown 3D model: ${model}`);
    return { valid: false, errors };
  }

  const ranges = ['foreground_ratio', 'vertex_count', 'target_count', 'guidance_scale', 'seed'] as const;
  // Counts and seeds are whole numbers; the server rejects 100.5 vertices.
  const integers = new Set<string>(['vertex_count', 'target_count', 'seed']);
  for (const field of ranges) {
    const range = constraints[field];
    const value = params[field];
    if (value === undefined || value === null || !range) continue;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < range.min || value > range.max) {
      errors.push(`${field} must be between ${range.min} and ${range.max} for ${model}`);
    } else if (integers.has(field) && !Number.isInteger(value)) {
      errors.push(`${field} must be a whole number for ${model}`);
    }
  }

  const enums = ['texture_resolution', 'remesh', 'target_type'] as const;
  for (const field of enums) {
    const allowed = constraints[field] as readonly (string | number)[] | undefined;
    const value = params[field];
    if (value === undefined || value === null || !allowed) continue;
    // Compared as strings: the API takes texture_resolution as "1024".
    if (!allowed.map(String).includes(String(value))) {
      errors.push(`Invalid ${field} "${String(value)}" for ${model}. Valid values: ${allowed.join(', ')}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}
