# Live battery — 2026-12-13 (2.0, Comfy)

The 2.0 move to Comfy's Stability-compatible host (`https://stability.comfy.org`,
DECISIONS #24), run against production with Alex's Comfy key, through the built SDK
(`dist/api.js`, branch `feat/comfy-migration` at `681ce8c`). One call per endpoint
*family*, not every endpoint as in the 1.0 battery: the paths, bodies and response
handling of the image endpoints did not change in 2.0, so the question was whether Comfy
serves them as Stability did, and whether the two new 3D endpoints work at all.

The Core teapot (1536×1536) fed remove-background and both 3D models; a 1024×1024 copy
fed the creative upscaler. The runner, logs and outputs lived in the session scratchpad
and are not committed. The images and a three.js render of both meshes were checked by
eye. Comfy bills in its own credits ($10 ≈ 2110), and it reports no balance through the
API, so the cost per call was not recorded.

| run | endpoint / model | result | wall s | output | notes |
|---|---|---|---|---|---|
| core | generate/core | OK | 12.4 | 1536×1536 PNG | `finish-reason: SUCCESS`, `seed: 42` headers present |
| sd3-flash | generate/sd3 `sd3.5-flash` | OK | 21.6 | PNG | Flash still accepted (the `KNOWN_DIVERGENCES` model) |
| remove-bg | edit/remove-background | OK | 13.2 | PNG | |
| upscale-creative | upscale/creative | **FAIL** | 7.8 | — | 1536² input is over the 1,048,576-pixel limit. **Comfy accepted the submit (task id) and failed the first poll** with `400 "The request was rejected as invalid for this model."`. See finding 1 |
| upscale-creative-1024 | upscale/creative | OK | 78.2 | 3152×3152 PNG | async submit, then 14 polls of `/v2beta/results/{id}` (202 each), then the image. **Async and results polling work on Comfy** |
| fast-3d | 3d/stable-fast-3d | OK | 44.6 | 951 KB `.glb` | `content-type: model/gltf-binary`; GLB v2, header length = body length; 1 mesh, 14,378 vertices, 22,900 triangles, 2 textures (trimesh). No `seed`/`finish-reason` headers |
| point-aware-3d | 3d/stable-point-aware-3d | OK | 36.9 | 991 KB `.glb` | as above; 15,084 vertices, 23,944 triangles; `seed: 7` sent, no `seed` header returned. Back of the object visibly better than Stable Fast 3D's |
| balance | GET /v1/user/balance | OK | 0.3 | `{ credits: 0 }` | the fixed answer Comfy documents |

Not run live: Ultra, SD 3.5 Large/Medium/Turbo, fast and conservative upscale, the other
five edits (replace-background-and-relight included), and the four control endpoints.
They share the request path, the auth header and the response handling with the runs
above, and `check:routes` shows Comfy routes each of them.

## Findings

1. **An oversized async input fails at the poll, not the submit.** Stability's validator
   ran before the job was queued and answered 400 at once. Comfy queued it and returned
   a task id, and the first poll got the 400. The SDK surfaces the 400 correctly
   (`StabilityHttpError`, permanent, so no retry), but its "Stopped polling … it may still
   complete" warning is misleading in this case: the task will not complete. Whether
   the failed task was billed is unknown, since Comfy reports no balance. The README's
   creative-upscale section now says to check the size first. A local pixel-count
   pre-check would need image decoding the package does not do. As in 1.x, pixel limits
   stay the server's job, so this is recorded and not fixed.
2. **The 3D endpoints accept `accept: model/gltf-binary`** and answer with exactly that
   content type. The default `image/*` was never tried, so whether it would also work is
   unknown.
3. **No `seed` / `finish-reason` headers on 3D results.** `ModelResult.seed` and
   `.finish_reason` are therefore `undefined` on Comfy. They stay in the type for a host
   that sends them.
4. **Comfy's migration guide, not its transition page, is right about async.** Creative
   upscale and results polling work. DECISIONS #24 recorded the two pages disagreeing.

## Post-publish check (2.0.0 from npm)

After `npm publish` (Alex, 2026-12-13; `latest` 2.0.0, gitHead `17e44bb`, tarball 200 about
300 s after publish), the global install was replaced (`npm i -g stability-ai-api@2.0.0`; it
had been 1.0.0), and the installed `sai` was run live with `COMFY_API_KEY` **and**
`STABILITY_API_KEY` both set in the shell:

| run | result | wall s | output |
|---|---|---|---|
| `sai generate sd3 --model sd3.5-flash` | OK, exit 0 | 25 | 1.06 MB PNG |
| `sai 3d fast --image <that PNG>` | OK, exit 0 | 38 | 1.16 MB `.glb` (GLB v2, header length = file length), metadata `content_type: model/gltf-binary` |

The second run's file name repeats the input's timestamp prefix
(`…_2026_12_1321_34_41_060asmallbrass….glb`). That is cosmetic and filed in the tracker
(`stability-ai-api`, issue 80f53c64).
