# Block behaviour

## Image crop

Image blocks accept an optional `crop` object with `aspectRatio` (0.1–10), `fit` (`'cover' | 'contain'`), `zoom` (1–4×), `focalX` and `focalY` (0–100%). Leaving it unset preserves legacy markup; setting any crop field emits an `.omb-image-crop` frame with `object-fit`/`object-position` and optional zoom transforms. Crop values are clamped when resolved for rendering and validated on import, and audit findings flag invalid fields. In the inspector, choose a preset or custom ratio, fit mode, zoom and focal point sliders, then reset to remove the crop.

Outlook ignores the CSS used for cropping. **Save cropped image** cuts a real copy at twice the display size and uploads it with your `imageUploader`; exports use that copy until the image or crop settings change, and `auditDesign` reports crops that are not saved. From code, call `editor.bakeImageCrop(blockId)`.

- The source must allow copying (same origin, or served with CORS headers).
- The uploader must return a public `https` address. Gmail does not show `data:` images.
- A cropped animated GIF becomes a still picture.
- Product card images with a shared ratio, and video thumbnails with a set ratio or height, still rely on CSS.

## Countdown

The canvas shows a ticking timer. An email cannot, so it shows the deadline as text or a static timer (`emailDisplay`), or a live image if you set `countdownImageUrl`; see [Countdown in email](./countdown.md). Call `editor.exportHtml({ now: '2030-01-01T00:00:00Z' })` (or `renderEmailHtml(design, { now })` / `renderEmailText(design, { now })`) to choose the time used to decide whether the countdown has expired; `now` accepts a `Date`, epoch milliseconds or an ISO string and defaults to the current clock. Expired countdowns render the completed message with `role="status"`. Date-only values such as `2030-01-01` and zone-less datetimes are read as UTC, and `auditDesign` flags invalid targets.
