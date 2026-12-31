// node tools/shot.mjs <scenes.txt> <out-dir> [query]: runs JavaScript in the game and saves a screenshot after each scene.
// Scenes start with a line "=== name". The code runs in the page and can use `await`, `wait(ms)`, `g` (the game's ctx)
// `press(action)`, `go(metres, offset)` and `ride(kmh, seconds)`. It prints what each scene returns, plus page errors.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'vite';
import { openPage, sleep } from './chrome.mjs';

const [file, outDir, query = ''] = process.argv.slice(2);
if (!outDir) throw new Error('Usage: node tools/shot.mjs <scenes.txt> <out-dir> [query]');
const scenes = (await readFile(file, 'utf8')).split(/^=== /m).filter((s) => s.trim()).map((s) => {
  const end = s.indexOf('\n');
  return { name: s.slice(0, end).trim(), code: s.slice(end) };
});
await mkdir(outDir, { recursive: true });

const START_S = 40;
const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' });
let page;
try {
  await server.listen();
  page = await openPage(`http://127.0.0.1:${server.httpServer.address().port}/${query}`);
  const end = Date.now() + START_S * 1000;
  while (!(await page.evaluate('!!window.__game'))) {
    if (Date.now() > end) throw new Error(`The game did not start in ${START_S} s`);
    await sleep(300);
  }
  await page.evaluate(`{
    window.g = __game.ctx;
    window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
    g.input.poll = () => {}; // scenes set g.input fields themselves
    window.press = async (action) => {
      const { take } = g.input;
      let used = false;
      g.input.take = (a) => (a === action && !used ? (used = true) : take(a));
      await wait(80);
      g.input.take = take;
    };
    // Stand still at a place on the road, everything built.
    window.go = async (s, offset) => { g.bike.reset(s, offset); g.streamer.fill(s); await wait(400); };
    // Ride by itself from here on; ride(0) gives the controls back.
    window.ride = async (kmh, seconds = 0) => {
      const { createAutopilot } = await import('/src/core/autopilot.js');
      g.autopilot = kmh ? createAutopilot({ route: g.route, traffic: g.traffic, cruise: kmh / 3.6 }) : null;
      await wait(seconds * 1000);
    };
    g.game.play();
  }`);
  await sleep(1500);
  for (const { name, code } of scenes) {
    console.log(name, JSON.stringify(await page.evaluate(`(async () => {${code}\n})()`)));
    const { data } = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
    await writeFile(join(outDir, `${name}.jpg`), Buffer.from(data, 'base64'));
  }
} finally {
  await page?.close();
  await server.close();
}
