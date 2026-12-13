# Stability AI API — Image Generation, Upscaling, Editing, Control & 3D

[![npm version](https://img.shields.io/npm/v/stability-ai-api.svg)](https://www.npmjs.com/package/stability-ai-api)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node.js Version](https://img.shields.io/node/v/stability-ai-api)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-blue.svg)](https://www.typescriptlang.org/)
[![Tests](https://img.shields.io/badge/tests-643%20passing-brightgreen)](test/)
[![Coverage](https://img.shields.io/badge/coverage-94.9%25-brightgreen)](test/)

A TypeScript/Node.js wrapper for Stability AI's image and 3D models — Stable Diffusion 3.5, Stable Image Ultra and Core, upscaling, editing, control, Stable Fast 3D and Stable Point Aware 3D — with a command-line interface.

> **2.0: the API is now served by Comfy.** Stability AI handed its image and 3D API to
> Comfy. The wrapper calls Comfy's Stability-compatible endpoint,
> `https://stability.comfy.org`, which keeps Stability's paths and request bodies, and
> authenticates with a **Comfy API key** (`COMFY_API_KEY`). A Stability key does not work
> there, and `api.stability.ai` now answers these routes with `410 endpoint_sunset`, so
> 1.x no longer generates anything. To migrate: create a key at
> [platform.comfy.org](https://platform.comfy.org/profile/api-keys), add credits to the same
> workspace, and set `COMFY_API_KEY`. See [Comfy's migration guide](https://docs.comfy.org/development/comfy-router/stability-migration)
> and the [CHANGELOG](CHANGELOG.md).

## Quick Start

Requires **Node.js 22 or later** (native `fetch`, `FormData` and `Blob`).

### CLI
```bash
# Install globally, and check
npm install -g stability-ai-api
sai --version

# Set your Comfy API key (https://platform.comfy.org/profile/api-keys)
export COMFY_API_KEY="your-api-key"

# Generate an image
sai generate ultra --prompt "a serene mountain landscape"

# Upscale an image
sai upscale fast --image ./photo.jpg

# Turn an image into a 3D model (.glb)
sai 3d fast --image ./chair.png
```

### Demo

[![asciicast](https://asciinema.org/a/03JPG9PhL5GGopR6yhaMCpmmu.svg)](https://asciinema.org/a/03JPG9PhL5GGopR6yhaMCpmmu)

### Library
```typescript
import { StabilityAPI } from 'stability-ai-api';

const api = new StabilityAPI();   // key from COMFY_API_KEY

// Generate an image with Stable Image Ultra
const result = await api.generateUltra({
  prompt: 'a serene mountain landscape',
  aspect_ratio: '16:9'
});

// result.image is a Buffer; save it however you like
import { writeFile } from 'fs/promises';
await writeFile('landscape.png', result.image);
```

### Before your first paid call

- **Credits live in a Comfy workspace.** Add them to the workspace that owns the key, or
  calls fail with `402`. Comfy does not report the balance through this API; check it at
  [platform.comfy.org](https://platform.comfy.org) (Settings → Billing).
- **`STABILITY_API_KEY` is never read.** Set `COMFY_API_KEY`; a Stability key gets `401`.
- **Submissions are never retried,** because each is billed. A call that times out after
  180 s with no data may still have completed, and been billed, on the server.
- **Creative and fast upscale take at most 1,048,576 pixels.** On Comfy an oversized
  creative upscale is accepted, then fails at the first poll.
- **A content-filtered output is still billed.** It comes back with
  `finish_reason: 'CONTENT_FILTERED'`; the CLI saves it and exits with code 3.

## Table of Contents

- [Quick Start](#quick-start)
- [Overview](#overview)
- [Models](#models)
- [Edit Operations](#edit-operations)
- [Control Operations](#control-operations)
- [3D Models](#3d-models)
- [Authentication Setup](#authentication-setup)
- [TypeScript Support](#typescript-support)
- [Programmatic Usage](#programmatic-usage)
- [CLI Usage](#cli-usage)
- [Data Organization](#data-organization)
- [Security Features](#security-features)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [Related Packages](#related-packages)
- [License](#license)

## Overview

Since 2.0 the requests go to Comfy's Stability-compatible endpoint (`https://stability.comfy.org`).

- **19 endpoints:** 3 generate, 3 upscale, 7 edit, 4 control, 2 image-to-3D (table below).
- **Validation:** the CLI runs the exported validators (`validateModelParams`,
  `validateEditParams`, `validateControlParams`, `validate3DParams`) before every request.
  The library enforces only cross-field rules (image with strength, SD 3.5's text-only
  `aspect_ratio`, required prompts and backgrounds) and leaves ranges and enums to the
  server, which answers `400` with its own list. Call a validator yourself to check first.
- **Async:** creative upscale and replace-background are polled to the finished image.
  Transient poll failures are retried; submissions never are.
- **Limits:** 180 s without data for API calls, 256 MB per response; image downloads 60 s
  idle, 50 MB, 5 redirects.
- **Security:** keys redacted in logs, HTTPS only, SSRF checks on every image URL
  ([Security Features](#security-features)).
- **Tests:** 643 tests (94.9% line coverage, 2026-12-13) with no network access. CI also checks request shapes against
  Stability's published spec and that Comfy still serves every route.

### Endpoint Summary

| Operation | CLI Command | API Method | Sync/Async | Notes |
|-----------|-------------|------------|------------|-------|
| **Generate** |
| Stable Image Ultra | `sai generate ultra` | `generateUltra(options)` | Sync | Photorealistic 1MP, optional image-to-image |
| Stable Image Core | `sai generate core` | `generateCore(options)` | Sync | Fast SDXL successor, style presets |
| Stable Diffusion 3.5 | `sai generate sd3` | `generateSD3(options)` | Sync | Large, Large Turbo, Medium, Flash; optional image-to-image |
| **Upscale** |
| Fast Upscale | `sai upscale fast` | `upscaleFast(image, options)` | Sync | 4x in ~1 second (input ≤1MP) |
| Conservative Upscale | `sai upscale conservative` | `upscaleConservative(image, options)` | Sync | 20-40x to 4MP, minimal alteration |
| Creative Upscale | `sai upscale creative` | `upscaleCreative(image, options)` | Async | 20-40x with reimagining (input ≤1MP) |
| **Edit** |
| Erase | `sai edit erase` | `erase(image, options)` | Sync | Remove objects using mask |
| Inpaint | `sai edit inpaint` | `inpaint(image, prompt, options)` | Sync | Fill masked area with prompt |
| Outpaint | `sai edit outpaint` | `outpaint(image, options)` | Sync | Extend image boundaries |
| Search & Replace | `sai edit search-replace` | `searchAndReplace(image, prompt, search, options)` | Sync | Replace objects by description |
| Search & Recolor | `sai edit search-recolor` | `searchAndRecolor(image, prompt, select, options)` | Sync | Recolor selected objects |
| Remove Background | `sai edit remove-bg` | `removeBackground(image, options)` | Sync | Extract subject from background |
| Replace Background | `sai edit replace-bg` | `replaceBackgroundAndRelight(image, options)` | Async | New background with relighting (polling) |
| **Control** |
| Control: Sketch | `sai control sketch` | `controlSketch(image, prompt, options)` | Sync | Convert sketches to refined images |
| Control: Structure | `sai control structure` | `controlStructure(image, prompt, options)` | Sync | Preserve structure while transforming |
| Control: Style | `sai control style` | `controlStyle(image, prompt, options)` | Sync | Match reference image style |
| Control: Style Transfer | `sai control style-transfer` | `controlStyleTransfer(initImage, styleImage, options)` | Sync | Transfer style between images |
| **3D** |
| Stable Fast 3D | `sai 3d fast` | `generateFast3D(image, options)` | Sync | Image to textured mesh (.glb) in seconds |
| Stable Point Aware 3D | `sai 3d point-aware` | `generatePointAware3D(image, options)` | Sync | SPAR3D: better unseen-side detail, mesh-size targets |

**Arguments.** The input image and any required prompts are **positional arguments**, in
the order the signatures above show; everything else goes in the options object, under
the API's `snake_case` names (`aspect_ratio`, `output_format`, `style_preset`). The
parameter lists below mark positional ones *(arg 1)*, *(arg 2)*, and so on. Generate
methods are the exception: their image goes in the options object. An image input is a
local file path or an `https://` URL (downloaded with the SSRF checks under Security).

## Models

### Stable Image Ultra
Photorealistic 1MP image generation with image-to-image support.

**Best for:** Photorealistic renders, product photos, portraits

**Parameters:**
- `prompt` - Text description of desired image (required)
- `aspect_ratio` - Image proportions (1:1, 16:9, 21:9, 2:3, 3:2, 4:5, 5:4, 9:16, 9:21)
- `seed` - Random seed (0 to 4,294,967,294)
- `image` - Optional input image for image-to-image generation (requires `strength`)
- `strength` - Image-to-image strength (0-1: 0 keeps the input, 1 ignores it; requires `image`)
- `style_preset` - Style preset (same 17 presets as Core)

### Stable Image Core
Fast and affordable SDXL successor with style presets.

**Best for:** Fast generation, stylized images, production workflows

**Parameters:**
- `prompt` - Text description of desired image (required)
- `aspect_ratio` - Image proportions (1:1, 16:9, 21:9, 2:3, 3:2, 4:5, 5:4, 9:16, 9:21)
- `seed` - Random seed (0 to 4,294,967,294)
- `style_preset` - Style preset (photographic, anime, cinematic, digital-art, fantasy-art, etc.)

### Stable Diffusion 3.5
SD3.5 models, text-to-image and image-to-image, on one endpoint.

| Model | Notes |
|---|---|
| `sd3.5-large` | Server default |
| `sd3.5-large-turbo` | Distilled Large, fewer steps |
| `sd3.5-medium` | |
| `sd3.5-flash` | Distilled Medium, 4 steps; cheapest and fastest |

**Best for:** General-purpose generation; Flash and Turbo for speed and cost

**Parameters:**
- `prompt` - Text description of desired image (required)
- `model` - Model variant (table above; default `sd3.5-large`)
- `negative_prompt` - What to avoid
- `aspect_ratio` - Image proportions (1:1, 16:9, 21:9, 2:3, 3:2, 4:5, 5:4, 9:16, 9:21) — **text-to-image only**
- `image` - Input image. Setting it makes the request image-to-image; requires `strength`
- `strength` - Image-to-image strength (0-1: 0 keeps the input, 1 ignores it). For Flash the API suggests 0.94-0.97; in the 1.0 live battery that range discarded the input's composition, while 0.6 kept it. Use the high range for restyling with a descriptive prompt, not for edits
- `cfg_scale` - Prompt adherence (1-10; server default 4 for Large/Medium, 1 for Turbo/Flash)
- `style_preset` - Style preset (same 17 presets as Core)
- `seed` - Random seed (0 to 4,294,967,294)

There is no `mode` parameter: the wrapper sends `mode=image-to-image` when `image` is
set, and otherwise lets the server default (text-to-image) apply. An image-to-image
request with `aspect_ratio`, or `image`/`strength` without the other, is rejected
before it is sent.

### Upscale Fast
4x upscaling in approximately 1 second (synchronous).

**Best for:** Quick upscales, batch processing

**Parameters:**
- `image` *(arg 1)* - Input image to upscale (required; at most 1,048,576 pixels; use Conservative for larger)
- `output_format` - Output format (jpeg, png, webp)

### Upscale Conservative
20-40x upscaling to 4MP with minimal alteration (synchronous).

**Best for:** Preserving original details, minimal changes

**Parameters:**
- `image` *(arg 1)* - Input image to upscale (required)
- `prompt` - Guidance for upscaling (**required** by the API)
- `negative_prompt` - What to avoid
- `creativity` - How much detail may be invented (0.2-0.5, server default 0.35)
- `seed` - Random seed (0 to 4,294,967,294)
- `output_format` - Output format (jpeg, png, webp)

### Upscale Creative
20-40x upscaling with creative reimagining (asynchronous with polling).

**Best for:** Enhancing and reimagining images, artistic upscales

**Parameters:**
- `image` *(arg 1)* - Input image to upscale (required; at most 1,048,576 pixels). On Comfy an
  oversized image is **accepted at submit and fails at the first poll** with `400 "The
  request was rejected as invalid for this model."`; Stability rejected it up front
  (observed 2026-12-13). Check the size before submitting.
- `prompt` - Guidance for creative upscaling (**required** by the API)
- `negative_prompt` - What to avoid
- `creativity` - Creative freedom level (0.1-0.5, server default 0.3, higher = more creative)
- `style_preset` - Style preset (same 17 presets as Core)
- `seed` - Random seed (0 to 4,294,967,294)
- `output_format` - Output format (jpeg, png, webp)

## Edit Operations

```bash
sai edit search-replace --image ./street.png --prompt "a vintage motorcycle" --search "bicycle"
sai edit replace-bg --image ./portrait.png --background-prompt "sunset beach" --light-direction right
```

```typescript
const swapped = await api.searchAndReplace('./street.png', 'a vintage motorcycle', 'bicycle');
const relit = await api.replaceBackgroundAndRelight('./portrait.png', {   // async: polls to the image
  background_prompt: 'sunset beach',
  light_source_direction: 'right',
});
```

Most CLI flags are the API name in kebab case (`grow_mask` → `--grow-mask`). These are not:

| API parameter | CLI flag |
|---|---|
| `search_prompt` | `--search` |
| `select_prompt` | `--select` |
| `subject_image` (replace-bg) | `--image` |
| `preserve_original_subject` | `--preserve-subject` |
| `original_background_depth` | `--background-depth` |
| `keep_original_background` | `--keep-original-bg` |
| `light_source_direction` | `--light-direction` |
| `light_source_strength` | `--light-strength` |

### Erase
Remove unwanted objects from images using masks.

**Best for:** Removing blemishes, items, or unwanted elements

**Parameters:**
- `image` *(arg 1)* - Input image (required)
- `mask` - Mask image where white = erase (optional, uses alpha channel if omitted)
- `grow_mask` - Pixels to expand mask (0-20, default: 5)
- `seed` - Random seed (0 to 4,294,967,294)
- `output_format` - Output format (jpeg, png, webp)

### Inpaint
Fill or replace masked areas with prompt-guided content.

**Best for:** Replacing objects, filling gaps, adding elements

**Parameters:**
- `image` *(arg 1)* - Input image (required)
- `prompt` *(arg 2)* - What to generate in masked area (required)
- `mask` - Mask image where white = inpaint (optional)
- `negative_prompt` - What NOT to generate
- `grow_mask` - Pixels to expand mask (0-100, default: 5)
- `style_preset` - Style preset (photographic, anime, cinematic, etc.)
- `seed` - Random seed (0 to 4,294,967,294)
- `output_format` - Output format (jpeg, png, webp)

### Outpaint
Extend image boundaries in any direction.

**Best for:** Expanding compositions, adding context

**Parameters:**
- `image` *(arg 1)* - Input image (required)
- `left`, `right`, `up`, `down` - Pixels to extend (0-2000 each)
- `creativity` - How creative the outpainting (0-1, default: 0.5)
- `prompt` - What to generate in extended areas
- `style_preset` - Style preset
- `seed` - Random seed (0 to 4,294,967,294)
- `output_format` - Output format (jpeg, png, webp)

### Search and Replace
Automatically detect and replace objects using text prompts (no manual masking).

**Best for:** Object replacement without manual mask creation

**Parameters:**
- `image` *(arg 1)* - Input image (required)
- `prompt` *(arg 2)* - What to replace with (required)
- `search_prompt` *(arg 3)* - What to find/replace (required; CLI `--search`)
- `negative_prompt` - What NOT to generate
- `grow_mask` - Pixels to expand auto-detected mask (0-20, default: 3)
- `style_preset` - Style preset
- `seed` - Random seed (0 to 4,294,967,294)
- `output_format` - Output format (jpeg, png, webp)

### Search and Recolor
Automatically detect and recolor objects using text prompts (no manual masking).

**Best for:** Color changes without manual mask creation

**Parameters:**
- `image` *(arg 1)* - Input image (required)
- `prompt` *(arg 2)* - Desired color/appearance (required)
- `select_prompt` *(arg 3)* - What to find/recolor (required; CLI `--select`)
- `negative_prompt` - What NOT to generate
- `grow_mask` - Pixels to expand auto-detected mask (0-20, default: 3)
- `style_preset` - Style preset
- `seed` - Random seed (0 to 4,294,967,294)
- `output_format` - Output format (jpeg, png, webp)

### Remove Background
Automatically segment and remove background, returning transparent image.

**Best for:** Product photos, portraits, creating cutouts

**Parameters:**
- `image` *(arg 1)* - Input image (required)
- `output_format` - Output format (**png or webp only** - no jpeg due to transparency)

**Note:** Maximum 4,194,304 pixels (stricter than other operations)

### Replace Background and Relight
Replace background with AI-generated imagery and adjust lighting (asynchronous).

**Best for:** Studio-quality background replacement, lighting adjustments

**Parameters:**
- `subject_image` *(arg 1)* - Input image with subject to keep (required; CLI `--image`)
- `background_prompt` - Description of desired background (required if no reference)
- `background_reference` - Reference image for background style
- `foreground_prompt` - Description of subject (prevents background bleeding)
- `negative_prompt` - What NOT to generate
- `preserve_original_subject` - Subject overlay strength (0-1, default: 0.6)
- `original_background_depth` - Background depth matching (0-1, default: 0.5)
- `keep_original_background` - Keep original background, change lighting only
- `light_source_direction` - Light direction (left, right, above, below)
- `light_reference` - Reference image for lighting
- `light_source_strength` - Light intensity (0-1, requires direction or reference)
- `seed` - Random seed (0 to 4,294,967,294)
- `output_format` - Output format (jpeg, png, webp)

**Note:** This is the only edit operation that runs asynchronously with polling.

### Style Presets (for applicable operations)
Available presets: enhance, anime, photographic, digital-art, comic-book, fantasy-art, line-art, analog-film, neon-punk, isometric, low-poly, origami, modeling-compound, cinematic, 3d-model, pixel-art, tile-texture

## Control Operations

```bash
sai control sketch --image ./sketch.png --prompt "a medieval castle on a hill"
sai control style-transfer --init-image ./photo.png --style-image ./oil-painting.jpg
```

```typescript
const castle = await api.controlSketch('./sketch.png', 'a medieval castle on a hill', { control_strength: 0.8 });
const restyled = await api.controlStyleTransfer('./photo.png', './oil-painting.jpg', { style_strength: 0.8 });
```

### Control: Sketch
Convert rough sketches into refined images with precise control over the generation process.

**Best for:** Creating detailed images from simple sketches or line art

**Parameters:**
- `image` *(arg 1)* - Input sketch image (required)
- `prompt` *(arg 2)* - What to generate from the sketch (required)
- `control_strength` - Influence of sketch on generation (0-1, default: 0.7)
- `negative_prompt` - What NOT to generate
- `seed` - Random seed (0 to 4,294,967,294)
- `output_format` - Output format (jpeg, png, webp)
- `style_preset` - Style preset (photographic, anime, cinematic, etc.)

### Control: Structure
Generate images while preserving the structure and composition of an input image.

**Best for:** Transforming images while maintaining layout and composition

**Parameters:**
- `image` *(arg 1)* - Input structure reference image (required)
- `prompt` *(arg 2)* - What to generate (required)
- `control_strength` - Influence of structure on generation (0-1, default: 0.7)
- `negative_prompt` - What NOT to generate
- `seed` - Random seed (0 to 4,294,967,294)
- `output_format` - Output format (jpeg, png, webp)
- `style_preset` - Style preset

### Control: Style
Generate content guided by the style of a reference image.

**Best for:** Creating images that match the artistic style of a reference

**Parameters:**
- `image` *(arg 1)* - Style reference image (required)
- `prompt` *(arg 2)* - What to generate with that style (required)
- `fidelity` - How closely output resembles input style (0-1, default: 0.5)
- `negative_prompt` - What NOT to generate
- `seed` - Random seed (0 to 4,294,967,294)
- `output_format` - Output format (jpeg, png, webp)
- `aspect_ratio` - Image proportions (1:1, 16:9, 21:9, 2:3, 3:2, 4:5, 5:4, 9:16, 9:21)

### Control: Style Transfer
Transfer the artistic style from one image to another image.

**Best for:** Applying artistic styles to existing photos or images

**Parameters:**
- `init_image` *(arg 1)* - Image to apply style to (required; CLI `--init-image`)
- `style_image` *(arg 2)* - Style reference image (required; CLI `--style-image`)
- `prompt` - Optional guidance for the transfer
- `negative_prompt` - What NOT to generate
- `style_strength` - Intensity of style transfer (0-1)
- `composition_fidelity` - How much to preserve original composition (0-1)
- `change_strength` - How much to modify the original (0.1-1)
- `seed` - Random seed (0 to 4,294,967,294)
- `output_format` - Output format (jpeg, png, webp)

## 3D Models

Two image-to-3D models. Each takes one image (jpeg, png or webp; 4,096 to 4,194,304
pixels, every side at least 64) and returns a binary glTF (`.glb`): mesh, textures and
materials in one file, which opens in Blender, three.js, `<model-viewer>` and most
engines. Both are synchronous. The result's bytes are in `result.model`; Comfy sends no
`seed` or `finish-reason` header with them (observed 2026-12-13), so those fields are
absent. The CLI saves `<output-dir>/<model>/<timestamp>_<input-name>.glb` with a metadata
JSON beside it.

Every option is optional; an unset one is not sent, so the server default (in brackets)
applies.

### Stable Fast 3D

A textured mesh in seconds.

```bash
sai 3d fast --image ./chair.png
sai 3d fast --image ./chair.png --texture-resolution 2048 --remesh quad --vertex-count 8000
```

```typescript
import { writeFile } from 'fs/promises';
const result = await api.generateFast3D('./chair.png', { texture_resolution: 2048, remesh: 'quad' });
await writeFile('chair.glb', result.model);
```

- `texture_resolution` - 512, 1024 or 2048 [1024]
- `foreground_ratio` - How much of the frame the object fills, 0.1-1 [0.85]
- `remesh` - none, triangle or quad [none]
- `vertex_count` - Simplify the mesh to this many vertices, -1 (no limit) to 20000 [-1]

### Stable Point Aware 3D (SPAR3D)

Adds a point-cloud diffusion stage, which predicts the parts of the object the image
does not show (its back) better than Stable Fast 3D, and can size the mesh by vertex or
face count.

```bash
sai 3d point-aware --image ./statue.png --target-type face --target-count 5000 --seed 7
```

```typescript
const result = await api.generatePointAware3D('./statue.png', { target_type: 'face', target_count: 5000 });
```

- `texture_resolution` - 512, 1024 or 2048 [1024]
- `foreground_ratio` - Padding around the object, 1-2 [1.3] (**not** Stable Fast 3D's range)
- `remesh` - none, triangle or quad [none]
- `target_type` - What `target_count` counts: none, vertex or face [none]
- `target_count` - Target vertex or face count, 100-20000 [1000]
- `guidance_scale` - Point-cloud guidance, 1-10 [3]
- `seed` - 0 to 4,294,967,294 (0 or unset: random)

`validate3DParams(model, params)` from `stability-ai-api/config` checks these before a
request; the CLI runs it on every call. See [Comfy's pricing](https://router.comfy.org/pricing/)
for what each costs.

## Authentication Setup

### 1. Get Your API Key

The key is a **Comfy** API key. A Stability AI key (`sk-…`) does not authenticate on Comfy.

1. Sign in at [platform.comfy.org](https://platform.comfy.org/profile/api-keys) and open **API Keys**
2. Click **+ New**, name the key, and click **Generate** (it is shown once; copy it)
3. Add credits to the **same workspace** under Settings → Billing (minimum $5). Credits
   are per workspace, and a key in an empty workspace gets `402`. Per-model prices:
   [router.comfy.org/pricing](https://router.comfy.org/pricing/).

### 2. Configure Your API Key

The **CLI** finds your API key in any of these places (listed in priority order). The
**library** reads only the `COMFY_API_KEY` environment variable or a key you pass in —
it never reads `.env` files on its own; call `loadEnvFiles()` from
`stability-ai-api/config` if you want the CLI's behaviour:

```typescript
import { StabilityAPI } from 'stability-ai-api';
import { loadEnvFiles } from 'stability-ai-api/config';

loadEnvFiles();                       // ./.env, then ~/.stability/.env (existing env wins)
const api = new StabilityAPI();       // now sees COMFY_API_KEY from those files
```

`STABILITY_API_KEY` is **never** read, even as a fallback. It holds a Stability
credential, and sending it to Comfy would disclose it to a third party without
authenticating anything. If it is the only key set, the "key not found" error says so.

For the CLI, in priority order:

```bash
sai --api-key "your-api-key" generate ultra --prompt "test"      # 1. flag
export COMFY_API_KEY="your-api-key"                              # 2. environment
echo "COMFY_API_KEY=your-api-key" > .env                         # 3. ./.env
mkdir -p ~/.stability && echo "COMFY_API_KEY=your-api-key" > ~/.stability/.env   # 4. global
```

## TypeScript Support

This package is written in TypeScript and includes full type definitions. All API methods, parameters, and responses are fully typed.

### Exported Types

```typescript
import {
  StabilityAPI,
  // Errors and runtime checks
  StabilityHttpError,       // non-2xx response: status, retryAfter, body
  StabilityNetworkError,    // no response: code, retryable
  StabilityTimeoutError,    // no data within the timeout
  StabilityResponseError,   // 2xx with the wrong shape: body
  StabilityTaskTimeoutError, // waitForResult ran out of time: taskId (resume it)
  isTransientError,         // the retry classifier waitForResult uses
  isImageResult,            // type guard: { image: Buffer, ... }
  isModelResult,            // type guard: { model: Buffer, ... } (3D)
  isTaskResult,             // type guard: { id: string }
} from 'stability-ai-api';

import type {
  StabilityApiOptions,
  // Generate and upscale parameters
  UltraParams, CoreParams, SD3Params, UpscaleParams,
  // Edit parameters
  EraseParams, InpaintParams, OutpaintParams, SearchAndReplaceParams,
  SearchAndRecolorParams, RemoveBackgroundParams, ReplaceBackgroundParams,
  // Control parameters
  ControlSketchParams, ControlStructureParams, ControlStyleParams, ControlStyleTransferParams,
  // 3D parameters
  Fast3DParams, PointAware3DParams,
  // Results and options
  ImageResult, ModelResult, TaskResult, CreditsResult, WaitResultOptions, ValidationResult,
} from 'stability-ai-api';
```

Parameter types check field names and value types at compile time. Enumerated
values (`aspect_ratio`, `output_format`, `style_preset`, `model`) are typed as
`string` and checked at runtime by `validateModelParams` / `validateEditParams` /
`validateControlParams` / `validate3DParams` (below), which the CLI runs before every
request and the library does not.

```typescript
const result = await api.generateUltra({
  prompt: 'a landscape',
  aspect_ratio: '16:9',    // one of ASPECT_RATIOS
  seed: 42,                // 0-4294967294
  output_format: 'png'     // 'jpeg' | 'png' | 'webp'
});
```

### Subpath Exports: `stability-ai-api/config` and `stability-ai-api/utils`

Two more entry points expose the tables and helpers the client and CLI are built on.

**`stability-ai-api/config`** — endpoint registry, constraints and validators:

| Export | What it is |
|---|---|
| `ENDPOINT_FIELDS` | Every text and file field each of the 19 endpoints accepts, keyed by path. The single source of what the client sends; checked against Stability's published spec by `npm run check:spec` (Comfy publishes none, and says it keeps Stability's request bodies) |
| `MODEL_ENDPOINTS`, `EDIT_ENDPOINTS`, `CONTROL_ENDPOINTS`, `THREED_ENDPOINTS` | Endpoint paths by name |
| `MODEL_CONSTRAINTS`, `EDIT_CONSTRAINTS`, `CONTROL_CONSTRAINTS`, `THREED_CONSTRAINTS` | Ranges and enums per operation (`getModelConstraints` / `getEditConstraints` / `getControlConstraints` / `get3DConstraints` look one up) |
| `ASPECT_RATIOS`, `OUTPUT_FORMATS`, `STYLE_PRESETS` | Accepted enum values |
| `validateModelParams`, `validateEditParams`, `validateControlParams`, `validate3DParams` | Validate a parameter object before sending; return `{ valid, errors }` |
| `imageToImageErrors` | The Ultra/SD 3.5 image + strength + aspect-ratio rules |
| `getStabilityApiKey`, `validateApiKeyFormat`, `missingKeyMessage` | Key lookup (flag → `COMFY_API_KEY`; the 1.x name is kept), a format check, and the "key not found" text |
| `loadEnvFiles` | Load `./.env` then `~/.stability/.env` into `process.env` (what the CLI does at startup; the library never does it on its own) |
| `BASE_URL` (`https://stability.comfy.org`), `API_KEY_ENV`, `API_KEY_URL`, `DEFAULT_POLL_INTERVAL`, `DEFAULT_TIMEOUT`, `MAX_RETRIES` | Defaults |
| `getOutputDir`, `getPollInterval`, `getTimeout` | The CLI's settings from `STABILITY_OUTPUT_DIR`, `STABILITY_POLL_INTERVAL`, `STABILITY_TIMEOUT` (see [Environment variables](#environment-variables)) |

```typescript
import { validateModelParams, STYLE_PRESETS } from 'stability-ai-api/config';

const { valid, errors } = validateModelParams('sd3', { model: 'sd3.5-flash', cfg_scale: 12 });
// valid === false; errors: ['cfg_scale must be between 1 and 10 for sd3']
```

**`stability-ai-api/utils`** — I/O and security helpers:

| Export | What it is |
|---|---|
| `validateImageUrl` | SSRF check: HTTPS only, every DNS answer checked against private/loopback/metadata ranges |
| `createGuardedLookup`, `AllAddressResolver` (type) | Connect-time SSRF guard: a `lookup` for an undici 7 `Agent` that refuses blocked addresses; the downloads above already use it |
| `imageToBuffer`, `fileToBuffer`, `urlToBuffer` | Load an input image from a path or a validated URL (redirect hops re-validated, 50 MB cap) |
| `imageToBase64`, `fileToBase64`, `urlToBase64`, `downloadImage` | The same, as base64 or to disk |
| `buildFormData`, `detectImageMime` | Build a multipart body with typed image parts |
| `writeToFile`, `readFromFile`, `ensureDirectory` | File I/O; Buffers are always written as binary |
| `validateImagePath`, `validateImageFile` | Local input checks: existence, magic bytes, byte size, extension (pixel dimensions are checked by the server, not locally) |
| `promptToFilename`, `generateTimestampedFilename`, `createSpinner`, `pause`, `randomNumber` | Small helpers the CLI uses |
| `toError`, `errorCode` | Narrow a caught `unknown` to an `Error` / its Node error code |
| `logger`, `setLogLevel` | The shared winston logger |
| `MAX_DOWNLOAD_SIZE`, `DOWNLOAD_TIMEOUT_MS`, `MAX_REDIRECTS` | Download limits |

## Programmatic Usage

### Basic Setup

```typescript
import { StabilityAPI } from 'stability-ai-api';

const api = new StabilityAPI();   // key from COMFY_API_KEY
```

The constructor also takes the key positionally, or an options object:

```typescript
new StabilityAPI('your-comfy-key');
new StabilityAPI({ apiKey: 'your-comfy-key', logLevel: 'warn' });
new StabilityAPI({ baseUrl: 'https://proxy.example' });   // any HTTPS host; default https://stability.comfy.org
```

The snippets below assume the `api` from this section.

### Methods

Every method, with its signature, is in the [Endpoint Summary](#endpoint-summary); its
parameters are in that operation's section above ([Models](#models),
[Edit Operations](#edit-operations), [Control Operations](#control-operations),
[3D Models](#3d-models)). Parameters use the API's `snake_case` names. Synchronous image
methods return `ImageResult` (`result.image` is a Buffer), the 3D methods `ModelResult`
(`result.model`), and the two async methods poll to an `ImageResult` unless called with
`wait: false`.

### Utility Methods

#### Check Account Credits

`getBalance()` is deprecated. On Comfy it **always returns `{ credits: 0 }`**: Comfy answers
`/v1/user/balance` with fixed JSON so that SDKs which call it at startup keep working, and
the response does not reflect the workspace's credits. Check those at
[platform.comfy.org](https://platform.comfy.org) (Settings → Billing). The method is kept
for 1.x compatibility.

#### Get Result for Async Operations

```javascript
// For Creative Upscale or if you want to poll manually
const taskId = 'abc123-task-id';

// Poll once: the ImageResult when finished, the { id, status } handle while in progress
const polled = await api.getResult(taskId);

// Or wait for completion with auto-polling
const result = await api.waitForResult(taskId, {
  timeout: 300,      // Max 5 minutes (throws StabilityTaskTimeoutError with .taskId)
  pollInterval: 2,   // Check every 2 seconds
  maxRetries: 3,     // Consecutive transient failures tolerated
  showSpinner: true  // Progress spinner on stdout (default false for library use)
});

// The async methods take the same options as `poll`
const upscaled = await api.upscaleCreative('./photo.png', {
  prompt: 'detailed photograph',
  poll: { timeout: 600, pollInterval: 5 }
});
```

**Library defaults are quiet.** The shared logger defaults to `warn` (set
`logLevel` or call `setLogLevel('info')` to see progress lines, which include your
prompts), and no spinner is drawn unless `showSpinner: true` is passed. The CLI turns
both on.

### Complete Example: Batch Generation

```javascript
import { StabilityAPI } from 'stability-ai-api';
import { writeToFile } from 'stability-ai-api/utils';
import path from 'path';

const api = new StabilityAPI();

const prompts = [
  'a red sports car on a mountain road',
  'a blue vintage car in the city',
  'a green electric car at a charging station'
];

for (const prompt of prompts) {
  console.log(`Generating: ${prompt}`);

  const result = await api.generateCore({
    prompt,
    aspect_ratio: '16:9',
    style_preset: 'photographic',
    output_format: 'png'
  });

  // Save to file
  const filename = `${Date.now()}_${prompt.slice(0, 30)}.png`;
  await writeToFile(result.image, path.join('./outputs', filename));

  console.log(`✓ Saved: ${filename}`);
  console.log(`  Seed: ${result.seed}`);
}
```

### Error Handling

Failed API responses throw a `StabilityHttpError` carrying the HTTP `status`,
any `Retry-After` value (seconds) and the parsed response `body`. Branch on
`status`, not on message text:

```javascript
import { StabilityAPI, StabilityHttpError, StabilityNetworkError, StabilityTimeoutError, StabilityResponseError } from 'stability-ai-api';

const api = new StabilityAPI();

try {
  const result = await api.generateUltra({ prompt: 'test image', aspect_ratio: '16:9' });
  console.log('Success!');
} catch (error) {
  if (error instanceof StabilityHttpError) {
    switch (error.status) {
      case 400: console.error(error.message); break;          // "Invalid parameters: <server errors>"
      case 401: console.error('Check your API key'); break;
      case 402: console.error('Payment required (likely insufficient credits)'); break;
      case 403: console.error('Rejected by content moderation'); break;
      case 429: console.error(`Rate limited; retry after ${error.retryAfter ?? '?'}s`); break;
      default:  console.error('API error', error.status, error.body);
    }
  } else if (error instanceof StabilityNetworkError) {
    console.error('No response from the API:', error.code, error.retryable ? '(retryable)' : '');
  } else if (error instanceof StabilityTimeoutError) {
    console.error(`No data for ${error.timeoutMs}ms`);
  } else if (error instanceof StabilityResponseError) {
    console.error('Unexpected response shape', error.body);  // e.g. JSON where an image was expected
  } else {
    throw error;
  }
}
```

With `NODE_ENV=production`, statuses without a mapped message (5xx, 402, …) get
a generic message so upstream detail is not echoed to end users; the detail
stays available on `error.body`.

### Retry Behavior

Generation, edit, control and upscale requests are **not** retried — each is a
single paid submission, and retrying one could bill twice. Retries apply only
while `waitForResult` polls an async task (creative upscale,
replace-background-and-relight):

| | |
|---|---|
| Retried | `429`, `502`, `503`, `504`, retryable network errors (`ECONNRESET`, `UND_ERR_SOCKET`, …), idle timeouts |
| Not retried | every other status, including `400`, `401`, `402`, `403`, `500` |
| Budget | `maxRetries` **consecutive** transient failures (default 3); resets after any successful poll; `0` disables |
| Wait | `pollInterval`, doubling with each consecutive failure; never less than `Retry-After`, never past `timeout` |

```javascript
const result = await api.waitForResult(taskId, {
  maxRetries: 5,       // tolerate up to 5 transient failures in a row
  pollInterval: 3,     // seconds between polls
  timeout: 600         // overall limit, seconds
});
```

## CLI Usage

### Show Help
```bash
sai --help
```

### Show Examples
```bash
sai --examples
```

### Commands

```bash
sai generate ultra|core|sd3   --prompt "…" [options]
sai upscale  fast|conservative|creative --image <path> [options]
sai edit     erase|inpaint|outpaint|search-replace|search-recolor|remove-bg|replace-bg --image <path> [options]
sai control  sketch|structure|style --image <path> --prompt "…" [options]
sai control  style-transfer --init-image <path> --style-image <path> [options]
sai 3d       fast|point-aware --image <path> [options]
sai result   <taskId> [--timeout <seconds>]
sai credits
```

Global options go before the command: `--api-key <key>`, `--output-dir <dir>` (default
`STABILITY_OUTPUT_DIR`, else `datasets/stability`) and `--log-level`. Each subcommand's
`--help` lists its options. Most are the API name in kebab case (`--aspect-ratio` for
`aspect_ratio`); the exceptions are in the table under [Edit Operations](#edit-operations).
`sai --examples`, `sai edit examples` and `sai control examples` print worked examples.

### Environment variables

| Variable | Read by | Effect |
|---|---|---|
| `COMFY_API_KEY` | library and CLI | The API key |
| `STABILITY_OUTPUT_DIR` | CLI | Where results are saved (default `datasets/stability`) |
| `STABILITY_POLL_INTERVAL` | CLI | Seconds between polls of an async task (default 10) |
| `STABILITY_TIMEOUT` | CLI | Seconds to poll before giving up (default 300; `--timeout` wins) |

The `STABILITY_` prefix is this package's namespace. `STABILITY_API_KEY`, the one variable
that held a Stability credential, is not read.

### Resume an Async Task

```bash
sai result <taskId> [--timeout 600]
```

Polls a creative-upscale or replace-background task whose polling timed out or failed
(the id is printed with the error) and saves the image under `<output-dir>/results/`.

### Output

Progress goes to stdout; warnings and errors go to **stderr**. `--log-level` takes
`error`, `warn`, `info` (default) or `debug`, in any case.

### Exit Codes

| Code | Meaning |
|---|---|
| 0 | Success |
| 1 | Error (validation, API or network failure) |
| 3 | Completed, but at least one output was blurred by the content filter (`CONTENT_FILTERED`) |

### Check Credits

`sai credits` says where to look; see [Check Account Credits](#check-account-credits).

### 3D Commands

```bash
sai 3d fast --image ./chair.png [--texture-resolution 512|1024|2048] [--foreground-ratio 0.1-1] [--remesh none|triangle|quad] [--vertex-count -1..20000]
sai 3d point-aware --image ./statue.png [--texture-resolution …] [--foreground-ratio 1-2] [--remesh …] [--target-type none|vertex|face] [--target-count 100-20000] [--guidance-scale 1-10] [--seed N]
```

### Batch Processing

Process multiple prompts in a single command:
```bash
sai generate core \
  --prompt "a red sports car" \
  --prompt "a blue vintage car" \
  --prompt "a green electric car" \
  --aspect-ratio "16:9"
```

## Data Organization

Generated images and metadata are saved in organized directories:

```text
datasets/
└── stability/
    ├── stable-image-ultra/
    │   ├── 2025-11-17_01-20-50-180_mountain_landscape.png
    │   └── 2025-11-17_01-20-50-180_mountain_landscape_metadata.json
    ├── stable-image-core/
    ├── sd3/
    ├── upscale-fast/
    ├── upscale-conservative/
    ├── upscale-creative/
    ├── edit-erase/, edit-inpaint/, …    # one folder per edit operation
    ├── control-sketch/, control-style/, …  # one folder per control operation
    ├── stable-fast-3d/, stable-point-aware-3d/  # <timestamp>_<input-name>.glb + metadata
    └── results/                          # tasks resumed with `sai result <taskId>`
```

**Metadata includes:**
- `model`: the output folder's name (`sd3`, `edit-erase`, `results`, …). The SD 3.5 variant
  that ran is `parameters.model`
- Generation timestamp
- All parameters (prompt, aspect_ratio, seed, etc.); an input image URL is recorded with its query string redacted
- Result information (finish_reason, seed)
- File paths

## Security Features

- **Keys** are never logged in full; debug lines show the last 4 characters.
- **Errors** under `NODE_ENV=production` get generic messages for unmapped statuses; the
  detail stays on `error.body`.
- **HTTPS only:** the constructor refuses an `http://` base URL.
- **Limits:** see [Overview](#overview).
- **Local input files** are checked for existence, size, and PNG/JPEG/WebP/GIF magic bytes.

### SSRF Protection
- All image URLs validated before download; HTTPS only
- Blocks loopback, private (`10/8`, `172.16/12`, `192.168/16`), link-local and metadata (`169.254/16`, `metadata.google.internal`), carrier-grade NAT (`100.64/10`), benchmarking (`198.18/15`), `0/8`, `192.0.0/24`, multicast/reserved (`224/3`); IPv6 loopback, link-local (`fe80::/10`), unique-local (`fc00::/7`) and multicast (`ff00::/8`)
- IPv6 addresses that embed an IPv4 address — mapped (`::ffff:…`, dotted or hex), translated, NAT64 (`64:ff9b::/96`), IPv4-compatible, 6to4 (`2002::/16`), Teredo (`2001::/32`), ISATAP — are judged by the IPv4 they route to; deprecated site-local `fec0::/10` is blocked
- Domain names are resolved and **every** returned address is checked (a name with one public and one private record is refused)
- Every redirect hop is re-validated before it is followed
- Download log lines and error messages show origin and path only; a signed URL's query string is replaced by `?[redacted]`
- API requests follow no redirects, and any redirect that changes origin drops credential headers
- **DNS rebinding is closed (1.0.1):** downloads connect through an undici dispatcher whose lookup checks the addresses the socket is actually given, so a name that resolves public at validation and private at connect time is refused before any connection is made (docs/DECISIONS.md #10, #23)

## Troubleshooting

### Common Issues

**Authentication Failed:**
```bash
# Verify a Comfy key is set (a Stability sk-… key gets 401 on Comfy)
[ -n "$COMFY_API_KEY" ] && echo "COMFY_API_KEY is set"
```

**Invalid Parameters:**
- Check that aspect_ratio is from valid set (1:1, 16:9, 21:9, 2:3, 3:2, 4:5, 5:4, 9:16, 9:21)
- Ensure seed is between 0 and 4,294,967,294
- Verify strength (image-to-image) is between 0.0 and 1.0
- Check creativity is between 0.1 and 0.5 (Creative Upscale) or 0.2 and 0.5 (Conservative Upscale)
- Conservative and Creative Upscale require `--prompt`

**Rate Limit Exceeded (429):**
- Generation, edit, control and upscale **submissions are not retried** (each is a paid call); wait and run again
- Only polling of async tasks retries a 429 automatically (see Retry Behavior)
- Check your usage on the Comfy dashboard (platform.comfy.org)

**Timed out ("Request timed out after 180000ms without data"):**
- The request was abandoned client-side after 180 s with no response. The server may
  still have completed it — **and billed it** — but a synchronous call leaves no task
  id to recover it. Check the account dashboard before re-running a paid request.

**Image File Not Found:**
```bash
# Verify file exists
ls -lh ./photo.jpg

# Use absolute path if needed
sai upscale fast --image /full/path/to/photo.jpg
```

**Debug Mode:**
```bash
# Enable debug logging for detailed information
sai generate ultra --prompt "test" --log-level debug
```

### Async tasks and filtered results

- Creative upscale and replace-background return a task id and are polled to the image.
  If polling times out or a transient failure persists, the task may still complete, and
  be billed, on the server: `StabilityTaskTimeoutError` carries `taskId`, and
  `sai result <taskId>` resumes it. A `4xx` while polling means the task failed and will
  not complete.
- When the content filter blurs an output, the request still succeeds, and is billed, with
  `finish_reason: 'CONTENT_FILTERED'`. The library returns it like any image; the CLI saves
  it, warns, and exits with code **3**.

## Development

Requires Node.js 22+.

```bash
npm install
npm test                      # unit tests; no network (test/setup.js fails any test that leaves localhost)
npm run build                 # TypeScript → dist/
npm run verify                # what CI runs: build, spec-drift control + check, route check, tests

npm run check:spec            # request shapes vs Stability's published spec (live)
npm run check:spec:snapshot   # the same, offline, against docs/openapi-snapshot-2026-09-22.json
npm run check:routes          # Comfy still serves every wrapped path (no key: 401 = served, 404 = gone)
npm run test:coverage
```

Pull requests are welcome; `npm run verify` must pass. Design decisions and their reasons
are in [docs/DECISIONS.md](docs/DECISIONS.md).

## Related Packages

This package is part of the img-gen ecosystem. Check out these other AI generation services:

- [`bfl-api`](https://github.com/aself101/bfl-api) - Black Forest Labs API wrapper for FLUX and Kontext models
- [`ideogram-api`](https://github.com/aself101/ideogram-api) - Ideogram API wrapper for image generation, editing, remixing, and manipulation
- [`google-genai-api`](https://github.com/aself101/google-genai-api) - Google Generative AI (Imagen) wrapper
- [`openai-image-api`](https://github.com/aself101/openai-image-api) - OpenAI API wrapper for DALL-E and GPT Image generation

---

**Disclaimer:** This project is an independent community wrapper and is not affiliated with Stability AI or Comfy.

## License

MIT

---

Thankee-sai.
