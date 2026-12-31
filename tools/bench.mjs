// npm run bench -- [query]: rides the built game's ?bench in a separate Chrome and prints the result.
// Examples: npm run bench -- 'bench&from=6000'   npm run bench -- 'bench=full' (the whole road, 15 minutes or more in traffic)
// Close every other copy of the game first: a second one drawing at the same time makes this one drop frames.
import { preview } from 'vite';
import { openPage, sleep } from './chrome.mjs';

const query = process.argv[2] ?? 'bench';
const TIMEOUT_S = query.includes('full') ? 1800 : 90;
const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
let result;
let page;
try {
  page = await openPage(`http://127.0.0.1:${server.httpServer.address().port}/?${query}`);
  // starts counting here, after waiting for a turn
  for (const end = Date.now() + TIMEOUT_S * 1000; !result && Date.now() < end; await sleep(1000)) {
    result = await page.evaluate('window.__bench');
  }
} finally {
  await page?.close();
  await server.close();
}
console.log(result ?? `No result after ${TIMEOUT_S} s`);
process.exit(result?.pass ? 0 : 1);
