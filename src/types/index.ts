/**
 * Stability AI API Type Definitions
 *
 * Comprehensive TypeScript types for the Stability AI API wrapper.
 */

// ==================== API CONFIGURATION TYPES ====================

/**
 * Options for initializing the StabilityAPI class.
 */
export interface StabilityApiOptions {
  /** Comfy API key. If not provided, reads the COMFY_API_KEY environment variable. */
  apiKey?: string;
  /** API base URL (default: https://stability.comfy.org) */
  baseUrl?: string;
  /** Logging level (debug, info, warn, error) */
  logLevel?: string;
}

// ==================== MODEL ENDPOINT TYPES ====================

/**
 * Model endpoint keys for generate operations.
 */
export type ModelEndpointKey =
  | 'stable-image-ultra'
  | 'stable-image-core'
  | 'sd3'
  | 'upscale-fast'
  | 'upscale-conservative'
  | 'upscale-creative'
  | 'results';

/**
 * Edit endpoint keys.
 */
export type EditEndpointKey =
  | 'erase'
  | 'inpaint'
  | 'outpaint'
  | 'search-and-replace'
  | 'search-and-recolor'
  | 'remove-background'
  | 'replace-background-and-relight';

/**
 * Control endpoint keys.
 */
export type ControlEndpointKey =
  | 'sketch'
  | 'structure'
  | 'style'
  | 'style-transfer';

/**
 * Image-to-3D endpoint keys.
 */
export type ThreeDEndpointKey =
  | 'stable-fast-3d'
  | 'stable-point-aware-3d';

/** 3D model key → API path (`THREED_ENDPOINTS`). */
export type ThreeDEndpoints = {
  [K in ThreeDEndpointKey]: string;
};

/** Generate/upscale model key (and `results`) → API path (`MODEL_ENDPOINTS`). */
export type ModelEndpoints = {
  [K in ModelEndpointKey]: string;
};

/** Edit operation → API path (`EDIT_ENDPOINTS`). */
export type EditEndpoints = {
  [K in EditEndpointKey]: string;
};

/** Control operation → API path (`CONTROL_ENDPOINTS`). */
export type ControlEndpoints = {
  [K in ControlEndpointKey]: string;
};

/**
 * The form fields one endpoint accepts, split by multipart part kind.
 * `text` parts are sent as strings; `files` parts as image Blobs.
 */
export interface EndpointFields {
  readonly text: readonly string[];
  readonly files: readonly string[];
}

// ==================== MODEL CONSTRAINT TYPES ====================

/**
 * Range constraint for numeric parameters.
 */
export interface RangeConstraint {
  min: number;
  max: number;
  default?: number;
}

/**
 * Pixel constraint for images.
 */
export interface PixelConstraint {
  min: number;
  max: number;
}

/**
 * Constraints for a specific model.
 */
export interface ModelConstraint {
  promptMaxLength?: number;
  aspectRatios?: string[];
  outputFormats?: string[];
  seed?: RangeConstraint;
  strength?: RangeConstraint;
  creativity?: RangeConstraint;
  cfg_scale?: RangeConstraint;
  models?: string[];
  stylePresets?: string[];
  /** SD3.5: `aspect_ratio` is rejected in image-to-image mode. */
  imageToImageForbidsAspectRatio?: boolean;
}

/**
 * Constraints for edit operations.
 */
export interface EditConstraint {
  promptMaxLength?: number;
  grow_mask?: RangeConstraint;
  direction?: RangeConstraint;
  creativity?: RangeConstraint;
  seed?: RangeConstraint;
  outputFormats?: string[];
  stylePresets?: string[];
  pixels?: PixelConstraint;
  requiresAspectRatio?: boolean;
  preserve_original_subject?: RangeConstraint;
  original_background_depth?: RangeConstraint;
  light_source_strength?: RangeConstraint;
  light_source_directions?: string[];
  keep_original_background?: string[];
  async?: boolean;
}

/**
 * Constraints for control operations.
 */
export interface ControlConstraint {
  promptMaxLength?: number;
  control_strength?: RangeConstraint;
  fidelity?: RangeConstraint;
  style_strength?: RangeConstraint;
  composition_fidelity?: RangeConstraint;
  change_strength?: RangeConstraint;
  seed?: RangeConstraint;
  outputFormats?: string[];
  stylePresets?: string[];
  aspectRatios?: string[];
  pixels?: PixelConstraint;
  requiresAspectRatio?: boolean;
}

/**
 * Constraints for the image-to-3D models.
 */
export interface ThreeDConstraint {
  /** Texture edge length in pixels (sent as a string). */
  texture_resolution?: number[];
  foreground_ratio?: RangeConstraint;
  remesh?: string[];
  /** Stable Fast 3D only. */
  vertex_count?: RangeConstraint;
  /** Stable Point Aware 3D only. */
  target_type?: string[];
  /** Stable Point Aware 3D only. */
  target_count?: RangeConstraint;
  /** Stable Point Aware 3D only. */
  guidance_scale?: RangeConstraint;
  /** Stable Point Aware 3D only. */
  seed?: RangeConstraint;
  pixels?: PixelConstraint;
}

/**
 * All 3D constraints mapped by model key.
 */
export type ThreeDConstraints = {
  [key: string]: ThreeDConstraint;
};

/**
 * All model constraints mapped by model key.
 */
export type ModelConstraints = {
  [key: string]: ModelConstraint;
};

/**
 * All edit constraints mapped by operation key.
 */
export type EditConstraints = {
  [key: string]: EditConstraint;
};

/**
 * All control constraints mapped by operation key.
 */
export type ControlConstraints = {
  [key: string]: ControlConstraint;
};

// ==================== GENERATION PARAMETER TYPES ====================

/**
 * Base parameters common to generation methods.
 */
export interface BaseGenerationParams {
  /** Text description of desired image (required) */
  prompt: string;
  /** Negative prompt - what NOT to generate */
  negative_prompt?: string;
  /** Aspect ratio (e.g., '16:9', '1:1') */
  aspect_ratio?: string;
  /** Random seed (0-4294967294) */
  seed?: number;
  /** Output format: 'jpeg', 'png', or 'webp' */
  output_format?: string;
}

/**
 * Parameters for Stable Image Ultra generation.
 */
export interface UltraParams extends BaseGenerationParams {
  /** Input image for image-to-image (file path or URL). Requires `strength`. */
  image?: string;
  /** Image-to-image strength (0-1): 0 keeps the input, 1 ignores it. Requires `image`. */
  strength?: number;
  /** Style preset (photographic, anime, etc.) — not sent before 1.0 */
  style_preset?: string;
}

/**
 * Parameters for Stable Image Core generation.
 */
export interface CoreParams extends BaseGenerationParams {
  /** Style preset (photographic, anime, etc.) */
  style_preset?: string;
}

/**
 * Parameters for SD3 generation.
 */
export interface SD3Params extends BaseGenerationParams {
  /**
   * Model variant: sd3.5-large (server default), sd3.5-large-turbo,
   * sd3.5-medium, sd3.5-flash.
   */
  model?: string;
  /**
   * Input image. Setting it makes the request image-to-image: `mode` is sent
   * as `image-to-image`, `strength` is required and `aspect_ratio` must be
   * omitted (the output keeps the input's shape). There is no `mode`
   * parameter — it is derived from this field.
   */
  image?: string;
  /**
   * Image-to-image strength (0-1): 0 keeps the input, 1 ignores it. Requires
   * `image`. For sd3.5-flash the API suggests 0.94-0.97.
   */
  strength?: number;
  /** Prompt adherence (1-10). Server default 4 for Large/Medium, 1 for Turbo/Flash. */
  cfg_scale?: number;
  /** Style preset (photographic, anime, etc.) */
  style_preset?: string;
}

// ==================== UPSCALE PARAMETER TYPES ====================

/**
 * Parameters for upscale operations.
 */
export interface UpscaleParams {
  /**
   * Enhancement prompt — required by both endpoints (the server answers
   * `400 prompt: required`). Optional in the type until 1.0.
   */
  prompt: string;
  /** Negative prompt */
  negative_prompt?: string;
  /** Random seed */
  seed?: number;
  /** Output format */
  output_format?: string;
  /**
   * How much the upscaler may invent. Conservative: 0.2–0.5 (server default
   * 0.35; not sent before 1.0). Creative: 0.1–0.5 (server default 0.3).
   */
  creativity?: number;
  /** Style preset — creative upscale only (not sent before 1.0) */
  style_preset?: string;
  /** Creative upscale: polling options (timeout, interval, spinner, retries) when `wait` is not false */
  poll?: WaitResultOptions;
  /** Wait for async result */
  wait?: boolean;
}

// ==================== EDIT PARAMETER TYPES ====================

/**
 * Parameters for erase operation.
 */
export interface EraseParams {
  /** Mask image path (white=erase) */
  mask?: string;
  /** Pixels to grow mask edges (0-20) */
  grow_mask?: number;
  /** Random seed */
  seed?: number;
  /** Output format */
  output_format?: string;
}

/**
 * Parameters for inpaint operation.
 */
export interface InpaintParams {
  /** Mask image path (white=inpaint) */
  mask?: string;
  /** Negative prompt */
  negative_prompt?: string;
  /** Pixels to grow mask edges (0-100) */
  grow_mask?: number;
  /** Random seed */
  seed?: number;
  /** Output format */
  output_format?: string;
  /** Style preset */
  style_preset?: string;
}

/**
 * Parameters for outpaint operation.
 */
export interface OutpaintParams {
  /** Pixels to extend left (0-2000) */
  left?: number;
  /** Pixels to extend right (0-2000) */
  right?: number;
  /** Pixels to extend up (0-2000) */
  up?: number;
  /** Pixels to extend down (0-2000) */
  down?: number;
  /** Creativity level (0-1) */
  creativity?: number;
  /** Prompt for extended areas */
  prompt?: string;
  /** Random seed */
  seed?: number;
  /** Output format */
  output_format?: string;
  /** Style preset */
  style_preset?: string;
}

/**
 * Parameters for search and replace operation.
 */
export interface SearchAndReplaceParams {
  /** Negative prompt */
  negative_prompt?: string;
  /** Pixels to grow auto-detected mask (0-20) */
  grow_mask?: number;
  /** Random seed */
  seed?: number;
  /** Output format */
  output_format?: string;
  /** Style preset */
  style_preset?: string;
}

/**
 * Parameters for search and recolor operation.
 */
export interface SearchAndRecolorParams {
  /** Negative prompt */
  negative_prompt?: string;
  /** Pixels to grow auto-detected mask (0-20) */
  grow_mask?: number;
  /** Random seed */
  seed?: number;
  /** Output format */
  output_format?: string;
  /** Style preset */
  style_preset?: string;
}

/**
 * Parameters for remove background operation.
 */
export interface RemoveBackgroundParams {
  /** Output format (png or webp only) */
  output_format?: string;
}

/**
 * Parameters for replace background and relight operation.
 */
export interface ReplaceBackgroundParams {
  /** Description of desired background */
  background_prompt?: string;
  /** Reference image for background style */
  background_reference?: string;
  /** Description of subject */
  foreground_prompt?: string;
  /** Negative prompt */
  negative_prompt?: string;
  /** Subject overlay strength (0-1) */
  preserve_original_subject?: number;
  /** Background depth matching (0-1) */
  original_background_depth?: number;
  /** Keep original background with new lighting */
  keep_original_background?: boolean;
  /** Direction of light */
  light_source_direction?: 'left' | 'right' | 'above' | 'below';
  /** Reference image for lighting */
  light_reference?: string;
  /** Light intensity (0-1) */
  light_source_strength?: number;
  /** Random seed */
  seed?: number;
  /** Output format */
  output_format?: string;
  /** Wait for async result */
  wait?: boolean;
  /** Polling options (timeout, interval, spinner, retries) when `wait` is not false */
  poll?: WaitResultOptions;
}

// ==================== CONTROL PARAMETER TYPES ====================

/**
 * Parameters for control sketch operation.
 */
export interface ControlSketchParams {
  /** Control strength (0-1) */
  control_strength?: number;
  /** Negative prompt */
  negative_prompt?: string;
  /** Random seed */
  seed?: number;
  /** Output format */
  output_format?: string;
  /** Style preset */
  style_preset?: string;
}

/**
 * Parameters for control structure operation.
 */
export interface ControlStructureParams {
  /** Control strength (0-1) */
  control_strength?: number;
  /** Negative prompt */
  negative_prompt?: string;
  /** Random seed */
  seed?: number;
  /** Output format */
  output_format?: string;
  /** Style preset */
  style_preset?: string;
}

/**
 * Parameters for control style operation.
 */
export interface ControlStyleParams {
  /** Fidelity to input style (0-1) */
  fidelity?: number;
  /** Output aspect ratio */
  aspect_ratio?: string;
  /** Negative prompt */
  negative_prompt?: string;
  /** Random seed */
  seed?: number;
  /** Output format */
  output_format?: string;
  /** Style preset */
  style_preset?: string;
}

/**
 * Parameters for control style transfer operation.
 */
export interface ControlStyleTransferParams {
  /** Optional prompt to guide transfer */
  prompt?: string;
  /** Negative prompt */
  negative_prompt?: string;
  /** Style influence (0-1) */
  style_strength?: number;
  /** Composition preservation (0-1) */
  composition_fidelity?: number;
  /** How much to change (0.1-1) */
  change_strength?: number;
  /** Random seed */
  seed?: number;
  /** Output format */
  output_format?: string;
}

// ==================== 3D PARAMETER TYPES ====================

/** Mesh remeshing algorithm for the 3D models. */
export type RemeshMode = 'none' | 'triangle' | 'quad';

/**
 * Stable Fast 3D options. The input image is a separate argument. Unset fields
 * are not sent, so the server default (in brackets) applies.
 */
export interface Fast3DParams {
  /** Texture resolution in pixels: 512, 1024 or 2048 [1024] */
  texture_resolution?: number;
  /** How much of the frame the object fills, 0.1-1 [0.85] */
  foreground_ratio?: number;
  /** Remeshing algorithm [none] */
  remesh?: RemeshMode;
  /** Simplify the mesh to this many vertices, -1 (no limit) to 20000 [-1] */
  vertex_count?: number;
}

/**
 * Stable Point Aware 3D (SPAR3D) options. The input image is a separate
 * argument. Unset fields are not sent, so the server default applies.
 */
export interface PointAware3DParams {
  /** Texture resolution in pixels: 512, 1024 or 2048 [1024] */
  texture_resolution?: number;
  /** Padding around the object, 1-2 [1.3] (a different range from Stable Fast 3D) */
  foreground_ratio?: number;
  /** Remeshing algorithm [none] */
  remesh?: RemeshMode;
  /** What `target_count` counts: none, vertex or face [none] */
  target_type?: 'none' | 'vertex' | 'face';
  /** Target vertex or face count, 100-20000 [1000]; used when target_type is not none */
  target_count?: number;
  /** Guidance scale for the point-cloud diffusion, 1-10 [3] */
  guidance_scale?: number;
  /** Random seed, 0-4294967294 (0 or unset: random) */
  seed?: number;
}

// ==================== RESPONSE TYPES ====================

/**
 * Result from synchronous generation (image buffer response).
 */
export interface ImageResult {
  /** Generated image data */
  image: Buffer;
  /** Finish reason */
  finish_reason?: string;
  /** Seed used */
  seed?: string;
}

/**
 * Result from a 3D endpoint: a binary glTF (.glb) asset.
 */
export interface ModelResult {
  /** The .glb bytes (glTF JSON, buffers and textures in one file) */
  model: Buffer;
  /** Response content-type (expected `model/gltf-binary`) */
  content_type?: string;
  /** Finish reason, when the server sends the header */
  finish_reason?: string;
  /** Seed used, when the server sends the header */
  seed?: string;
}

/**
 * Task result from async operation.
 */
export interface TaskResult {
  /** Task ID */
  id: string;
}

/**
 * User credits information.
 */
export interface CreditsResult {
  /** The `credits` field of the balance response. On Comfy it is always 0, not a balance. */
  credits: number;
}

/**
 * Validation result from parameter validation.
 */
export interface ValidationResult {
  /** Whether validation passed */
  valid: boolean;
  /** Array of error messages */
  errors: string[];
}

// ==================== POLLING OPTIONS ====================

/**
 * Options for waitForResult polling.
 */
export interface WaitResultOptions {
  /**
   * Seconds between polls (default 10). Transient failures back off from this
   * value (doubling per consecutive failure), so 0 retries without any delay
   * unless the server sends Retry-After — use 0 only against a local stub.
   */
  pollInterval?: number;
  /** Maximum wait time in seconds */
  timeout?: number;
  /** Show animated spinner */
  showSpinner?: boolean;
  /**
   * Consecutive transient failures (429, 502–504, retryable network errors,
   * timeouts) tolerated before giving up. Defaults to MAX_RETRIES (3). The
   * count resets after any successful poll. 0 disables retrying.
   */
  maxRetries?: number;
}

// ==================== UTILITY TYPES ====================

/**
 * Spinner object for long-running operations.
 */
export interface SpinnerObject {
  /** Start the spinner animation */
  start(): void;
  /** Stop the spinner and optionally show final message */
  stop(finalMessage?: string | null): void;
  /** Update the spinner message */
  update(newMessage: string): void;
}

/**
 * Constraints for image file validation.
 */
export interface ImageValidationConstraints {
  /** Maximum file size in bytes */
  maxSize?: number;
  /** Allowed file formats (e.g., ['png', 'jpg', 'jpeg']) */
  formats?: string[];
}

/**
 * Result from image file validation.
 */
export interface ImageFileValidationResult {
  /** Whether validation passed */
  valid: boolean;
  /** Array of error messages */
  errors: string[];
}

/**
 * File format for read/write operations.
 */
export type FileFormat = 'json' | 'txt' | 'binary' | 'auto';

// ==================== HTTP TYPES ====================

/**
 * HTTP method types.
 */
export type HttpMethod = 'GET' | 'POST';

/**
 * Axios error response data shape.
 */
export interface ErrorResponseData {
  errors?: string[];
  error?: string;
  message?: string;
}
