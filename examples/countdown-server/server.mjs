import { createServer } from 'node:http';
import { handleCountdown } from './src/handler.mjs';

const port = Number(process.env.PORT) || 8788;
// Set HOST=0.0.0.0 to accept connections from other machines.
const host = process.env.HOST || '127.0.0.1';

createServer((request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const { status, headers, body } = handleCountdown(request.url ?? '/');
  response.writeHead(status, headers).end(request.method === 'HEAD' ? undefined : body);
}).listen(port, host, () => {
  console.log(`Countdown images: http://${host}:${port}/countdown.gif?target=2030-12-31T23:59:00Z`);
});
