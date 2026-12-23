# Block behaviour

## Image crop

Image blocks accept an optional `crop` object with `aspectRatio` (0.1–10), `fit` (`'cover' | 'contain'`), `zoom` (1–4×), `focalX` and `focalY` (0–100%). Leaving it unset preserves legacy markup; setting any crop field emits an `.omb-image-crop` frame with `object-fit`/`object-position` and optional zoom transforms. Crop values are clamped when resolved for rendering and validated on import, and audit findings flag invalid fields. In the inspector, choose a preset or custom ratio, fit mode, zoom and focal point sliders, then reset to remove the crop.

## Countdown

Countdown blocks render deterministic HTML and plain text against a reference time. Call `editor.exportHtml({ now: '2030-01-01T00:00:00Z' })` (or `renderEmailHtml(design, { now })` / `renderEmailText(design, { now })`) to pin the remaining days/hours/minutes/seconds for tests, previews or scheduled exports; `now` accepts a `Date`, epoch milliseconds or an ISO string and defaults to the current clock. Expired countdowns render the configured completed message with `role="status"`. Date-only values such as `2030-01-01` and zone-less datetimes are interpreted as UTC, and invalid targets are flagged by `auditDesign`.

