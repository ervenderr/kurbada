// Starts a separate headless Chrome on a page and returns a small remote control for it.
// Needs Google Chrome. Set CHROME to use another Chromium.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// One Chrome at a time across every worktree: two would slow each other down and spoil the frame times.
const LOCK = join(tmpdir(), 'marilaque-chrome.lock');
async function takeTurn() {
  for (;;) {
    try {
      await writeFile(LOCK, String(process.pid), { flag: 'wx' });
      return;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
    const owner = Number(await readFile(LOCK, 'utf8').catch(() => 0));
    if (owner) {
      try {
        process.kill(owner, 0); // only asks whether it is still running
      } catch {
        await rm(LOCK, { force: true });
        continue;
      }
    }
    await sleep(500);
  }
}

export async function openPage(page) {
  await takeTurn();
  const profile = await mkdtemp(join(tmpdir(), 'marilaque-chrome-'));
  const chrome = spawn(CHROME, [
    '--headless=new', '--use-angle=metal', '--window-size=1920,1080', '--remote-debugging-port=0', '--no-first-run', '--enable-precise-memory-info', `--user-data-dir=${profile}`, 'about:blank',
  ]);
  async function close() {
    const closed = new Promise((resolve) => chrome.once('close', resolve));
    chrome.kill();
    await Promise.race([closed, sleep(3000)]);
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    await rm(LOCK, { force: true });
  }
  try {
    const browserUrl = await new Promise((resolve, reject) => {
      let log = '';
      chrome.on('error', reject);
      chrome.stderr.on('data', (d) => {
        log += d;
        const match = log.match(/ws:\/\/\S+/);
        if (match) resolve(new URL(match[0]));
      });
      setTimeout(() => reject(new Error(`Chrome did not start:\n${log}`)), 15000).unref();
    });
    const tab = await (await fetch(`http://${browserUrl.host}/json/new?${encodeURIComponent(page)}`, { method: 'PUT' })).json();
    const socket = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    let id = 0;
    const waiting = new Map();
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      waiting.get(message.id)?.(message.result);
      const { method, params } = message;
      if (method === 'Runtime.exceptionThrown') console.error('Page error:', params.exceptionDetails.exception?.description);
      if (method === 'Runtime.consoleAPICalled' && params.type === 'error') console.error('Console error:', params.args.map((a) => a.value ?? a.description).join(' '));
    };
    const send = (method, params = {}) => new Promise((resolve) => {
      waiting.set(++id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });
    await send('Runtime.enable');
    const evaluate = async (expression) => {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    return { send, evaluate, close };
  } catch (err) {
    await close();
    throw err;
  }
}
