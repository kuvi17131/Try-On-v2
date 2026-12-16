# Photoroom Virtual Try-On Integration

## Endpoint & Mode

- **URL**: `https://image-api.photoroom.com/v2/edit` (`POST`, `multipart/form-data`)
- **Header**: `x-api-key: <PHOTOROOM_API_KEY>`
- **Sandbox Mode**: Keys prefixed with `sandbox_` enable Sandbox Mode:
  - 1,000 calls/month, 100 calls/day
  - Watermarked output images
  - All Image Editing features enabled for prototyping
  - Production requires a paid Photoroom plan that includes Virtual Try-On.

## Request Fields Sent by Backend (`PhotoroomProvider`)

- `imageFile`: Verified official garment image (`Buffer`, fetched server-side)
- `virtualModel.model.custom.imageFile`: Validated, EXIF-stripped shopper photo (`Buffer`)
- `removeBackground`: `false`
- `virtualModel.mode`: `ai.auto`
- `virtualModel.scene.preset.name`: `studio`
- `virtualModel.pose`: `standing`

We do **not** use `/v1/segment` and never fall back to background removal.

## Error & Response Handling

- Timeout: 90 seconds via `AbortController`.
- 2xx responses must have `content-type: image/*`, non-empty body, and be readable by `sharp`; otherwise `PROVIDER_INVALID_RESPONSE`.
- Non-2xx responses are mapped to safe user-facing errors (`PROVIDER_AUTH_ERROR`, `PROVIDER_RATE_LIMITED`, `PROVIDER_BAD_INPUT`, `PROVIDER_UNAVAILABLE`, `PROVIDER_TIMEOUT`, `PROVIDER_NETWORK_ERROR`). Raw status and truncated sanitized bodies are logged server-side only.
