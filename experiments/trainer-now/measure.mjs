import { chromium } from 'playwright';
import { startServer } from './serve.mjs';

const ORIGIN = 'http://127.0.0.1:8899';
const server = startServer(8899);
const browser = await chromium.launch();

async function prepare(context) {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  return { page, cdp };
}

async function run(page, cdp, reload = false) {
  const urls = new Map();
  let total = 0;
  let js = 0;
  let catalogue = 0;
  const onResponse = (event) => urls.set(event.requestId, event.response.url);
  const onFinished = (event) => {
    const url = urls.get(event.requestId);
    if (!url) return;
    const path = new URL(url).pathname;
    total += event.encodedDataLength;
    if (path.endsWith('.js')) js += event.encodedDataLength;
    if (path.endsWith('.json')) catalogue += event.encodedDataLength;
  };
  cdp.on('Network.responseReceived', onResponse);
  cdp.on('Network.loadingFinished', onFinished);
  try {
    if (reload) await page.reload({ waitUntil: 'load' });
    else await page.goto(ORIGIN, { waitUntil: 'load' });
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1', undefined, {
      timeout: 30_000,
    });
    await page.waitForTimeout(100);
    const data = await page.evaluate(() => {
      const paint = performance.getEntriesByName('first-contentful-paint')[0];
      const ready = performance.getEntriesByName('tn:ready')[0];
      return {
        fcpMs: paint ? paint.startTime : performance.now(),
        readyMs: ready ? ready.startTime : performance.now(),
        marks: performance
          .getEntriesByType('mark')
          .filter((entry) => entry.name.startsWith('tn:'))
          .map((entry) => `${entry.name}=${Math.round(entry.startTime)}`),
      };
    });
    return { ...data, total, js, catalogue };
  } finally {
    cdp.off('Network.responseReceived', onResponse);
    cdp.off('Network.loadingFinished', onFinished);
  }
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

try {
const cold = [];
for (let i = 0; i < 3; i++) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const { page, cdp } = await prepare(context);
  cold.push(await run(page, cdp));
  if (i === 0) {
    await page.locator('#search').fill('pikachu');
    await page.waitForSelector('.result');
    console.log(`search check: ${await page.locator('.result').first().innerText()}`);
  }
  await context.close();
}

const repeat = [];
for (let i = 0; i < 3; i++) {
  const context = await browser.newContext();
  const { page, cdp } = await prepare(context);
  await page.goto(ORIGIN, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  await page.waitForFunction(async () => {
    if (!('serviceWorker' in navigator)) return false;
    await navigator.serviceWorker.ready;
    const keys = await caches.keys();
    if (keys.length === 0) return false;
    const cache = await caches.open(keys[0]);
    return (await cache.keys()).length >= 3;
  });
  repeat.push(await run(page, cdp, true));
  await context.close();
}

const fmt = (value) => value.toFixed(0);
console.log('\nTrainer Now — 1.6 Mbps, 150 ms RTT, 4× CPU\n');
console.log(`cold FCP      ${fmt(median(cold.map((r) => r.fcpMs)))} ms`);
console.log(`cold ready    ${fmt(median(cold.map((r) => r.readyMs)))} ms`);
console.log(`cold transfer ${(median(cold.map((r) => r.total)) / 1024).toFixed(1)} KiB (${(median(cold.map((r) => r.js)) / 1024).toFixed(1)} KiB JS, ${(median(cold.map((r) => r.catalogue)) / 1024).toFixed(1)} KiB catalogue)`);
console.log(`repeat FCP    ${fmt(median(repeat.map((r) => r.fcpMs)))} ms`);
console.log(`repeat ready  ${fmt(median(repeat.map((r) => r.readyMs)))} ms`);
console.log(`repeat JS     ${(median(repeat.map((r) => r.js)) / 1024).toFixed(1)} KiB`);
console.log(`marks         ${cold[0].marks.join(' ')}`);
} finally {
  await browser.close();
  server.stop();
}
