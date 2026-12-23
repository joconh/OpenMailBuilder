# Countdown in email

Mail apps run no scripts, so numbers written into an email stay as they were when it was exported. Countdown blocks therefore export one of two things:

| Setting | What the email shows |
| --- | --- |
| No timer address (default) | The deadline, such as `Ends Dec 31, 2030, 23:59 UTC` |
| `countdownImageUrl` set | A live timer image, with the deadline as its alt text |

The date is written in the email's language, in UTC. Change the sentence with **Deadline text** (`{date}` marks where the date goes). If the deadline has already passed at export, the email shows the completed message.

## Set the timer address

```ts
new Editor({
  config: {
    countdownImageUrl:
      'https://timer.example.com/countdown.gif?target={target}&units={units}' +
      '&color={color}&labelColor={labelColor}&background={background}',
  },
});
```

The same option works in `renderEmailHtml`. Each placeholder is replaced with the block's value, URL-encoded. Include only the ones your server or timer service uses. The address must be `https` (`http` is accepted for `localhost` and `127.0.0.1`).

## Run the example server

The repository has a small server in [`examples/countdown-server`](https://github.com/joconh/OpenMailBuilder/tree/main/examples/countdown-server). It needs Node 20 or later.

```bash
pnpm install
pnpm --filter @openmailbuilder/example-countdown-server start
```

To try it with the demo, start the demo with the address set:

```bash
VITE_COUNTDOWN_IMAGE_URL='http://127.0.0.1:8788/countdown.gif?target={target}&units={units}&color={color}&labelColor={labelColor}&background={background}' pnpm dev
```

Each request returns a GIF with one frame per second for the next 60 seconds, played once, with caching turned off. Labels are in English, drawn with a built-in font; edit `src/font.mjs` and `src/handler.mjs` to change them.

## Deploy it

Recipients load the image from your server, so it needs a public `https` address.

- **Node host** (a VPS or container platform): run `node server.mjs` with `HOST=0.0.0.0` and `PORT`, behind HTTPS.
- **Serverless**: call `handleCountdown(pathAndQuery)` from `src/handler.mjs` and return its `status`, `headers` and `body`. The body is binary, so some platforms need it base64-encoded.

Every open is a request, so allow for a burst right after you send, and add rate limiting on a public server. Your server logs will see the recipient's IP address and open time, as with any remote image.

## Limits in mail apps

- Outlook for Windows may show only the first frame.
- Some providers fetch images through a proxy and may cache them, so the timer can lag.
- Apps that block remote images show the alt text, which is the deadline.

Send yourself a test in the apps your recipients use.
