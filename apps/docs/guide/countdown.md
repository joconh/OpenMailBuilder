# Countdown in email

Mail apps run no scripts, so numbers written into an email stay as they were when it was exported. A countdown block can export:

| Setting | What the email shows | After sending |
| --- | --- | --- |
| **Text line** (default) | A sentence with the deadline, such as `Ends Dec 31, 2030, 23:59 GMT-5` | Stays correct; does not change |
| **Static timer** (`emailDisplay: 'timer'`) | Your boxes with the time left at export | Numbers are frozen, so they become wrong |
| **Live timer** (`countdownImageUrl` set) | An image drawn by your server in the block's style | Updates on each open, then shows the completed message |

Choose between the first two under **Email shows** in the block settings. With a timer address set, the live image is used.

**Deadline text** is the sentence for the text line: `Offer ends {date}` reads `Offer ends Dec 31, 2030, 23:59 UTC`, in the email's language. With a live timer it is the image's alt text, seen when images are blocked.

The **completed message** replaces the countdown if the deadline has passed at export. Only a live timer can show it later, in an email that has already been sent.

## Set the deadline

The block settings have a calendar, hour and minute lists and a time zone list. `targetDate` stores the instant in ISO 8601, and `timeZone` (such as `America/Lima`) sets the zone the deadline is written in; without it, UTC is used. Changing the zone keeps the clock time you picked.

With `createBrowserEditor`, new countdowns start in the computer's time zone. To choose another, set `config.defaults.blocks.countdown.timeZone`.

## Set the timer address

```ts
new Editor({
  config: {
    countdownImageUrl:
      'https://timer.example.com/countdown.gif?target={target}&units={units}&style={style}',
  },
});
```

The same option works in `renderEmailHtml`. Each placeholder is replaced with the block's value, URL-encoded. `{style}` is JSON with the fonts, sizes, colors, box styling, unit labels, completed message and image width, which the example server needs to match the editor. For a timer service with its own parameters, `{color}`, `{labelColor}` and `{background}` (the box color) are also available. The address must be `https` (`http` is accepted for `localhost` and `127.0.0.1`).

## Run the example server

The repository has a small server in [`examples/countdown-server`](https://github.com/joconh/OpenMailBuilder/tree/main/examples/countdown-server). It needs Node 20 or later.

```bash
pnpm install
pnpm --filter @openmailbuilder/example-countdown-server start
```

To try it with the demo, start the demo with the address set:

```bash
VITE_COUNTDOWN_IMAGE_URL='http://127.0.0.1:8788/countdown.gif?target={target}&units={units}&style={style}' pnpm dev
```

Each request returns a GIF with one frame per second for the next 60 seconds, played once, with caching turned off. It is drawn at twice the block width, with the same boxes as the editor.

Text is drawn with the fonts installed where the server runs. Hosts often lack Arial or Georgia, so put your `.ttf` or `.otf` files in a folder and set `FONTS_DIR` to it. Background images and gradients behind the block are not reproduced inside the image, which uses the solid background color.

## Deploy it

Recipients load the image from your server, so it needs a public `https` address.

- **Node host** (a VPS or container platform): run `node server.mjs` with `HOST=0.0.0.0` and `PORT`, behind HTTPS.
- **Serverless**: call `handleCountdown(pathAndQuery)` from `src/handler.mjs` and return its `status`, `headers` and `body`. The body is binary, so some platforms need it base64-encoded. `@napi-rs/canvas` is a native module, so check that your platform supports it; edge runtimes generally do not.

Every open is a request, so allow for a burst right after you send, and add rate limiting on a public server. Your server logs will see the recipient's IP address and open time, as with any remote image.

## Limits in mail apps

- Outlook for Windows may show only the first frame.
- Some providers fetch images through a proxy and may cache them, so the timer can lag.
- Apps that block remote images show the alt text, which is the deadline.

Send yourself a test in the apps your recipients use.
