// End-to-end check of the native bridge: runs the real index.html in headless Chrome
// with mocked Capacitor plugins (see test/mocks.js). Run after building test/out.
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import { writeFileSync } from 'node:fs';

// a small rolling 3.6 km test route
const pts = Array.from({ length: 400 }, (_, i) =>
  `<trkpt lat="${(2.95 + i * 0.00009).toFixed(6)}" lon="${(101.75 + 0.0004 * Math.sin(i / 30)).toFixed(6)}"><ele>${(50 + 30 * Math.sin(i / 60)).toFixed(1)}</ele></trkpt>`);
writeFileSync('test/out/test.gpx', `<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>${pts.join('')}</trkseg></trk></gpx>`);

const dir = path.resolve('test/out');
const srv = spawn('python3', ['-m', 'http.server', '8765', '-d', dir], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 700));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const fail = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', e => fail.push('pageerror: ' + e.message));
  await page.setRequestInterception(true);
  page.on('request', r => (r.url().startsWith('http://localhost') ? r.continue() : r.abort()));
  await page.goto('http://localhost:8765/index.html', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 300));
  assert.equal(await page.evaluate(() => window.gpxRideNative), true, 'bridge installed');
  const toast = () => page.$eval('#toast', t => t.textContent);
  const calls = () => page.evaluate(() => window.__mock.calls);

  // load route
  const input = await page.$('#file');
  await input.uploadFile(path.join(dir, 'test.gpx'));
  await page.waitForFunction(() => !document.getElementById('rideApp').hidden, { timeout: 3000 });

  // connect trainer
  await page.click('.qa[data-act=trainer]');
  await page.waitForFunction(() => /connected/.test(document.getElementById('toast').textContent), { timeout: 3000 });
  console.log('toast:', await toast());
  let c = await calls();
  const writes = c.filter(x => x[0] === 'write').map(x => x[4]);
  assert.deepEqual(writes.slice(0, 2), [[0x00], [0x07]], 'FTMS request control + start');
  assert.ok(c.some(x => x[0] === 'startNotifications' && x[3].startsWith('00002ad2')), 'indoor bike data notifications');
  assert.equal(await page.$eval('[data-connlbl=trainer]', e => e.textContent), 'ThinkRider X2MAX');

  // start riding and feed indoor bike data: flags 0x0044 = speed + cadence + power
  await page.evaluate(() => document.querySelector('.nav a[data-goto=ride]').click());
  await page.click('#btGo');
  const feed = () => page.evaluate(() => {
    const dv = new DataView(new ArrayBuffer(8));
    dv.setUint16(0, 0x0044, true); dv.setUint16(2, 3000, true); dv.setUint16(4, 180, true); dv.setInt16(6, 250, true);
    window.__mock.notify['00002ad2-0000-1000-8000-00805f9b34fb'](dv);
  });
  for (let i = 0; i < 10; i++) { await feed(); await new Promise(r => setTimeout(r, 250)); }
  const pow = await page.$eval('#vPow', e => e.textContent), cad = await page.$eval('#vCad', e => e.textContent);
  console.log('power tile:', pow, '| cadence tile:', cad);
  assert.match(pow, /^250W/); assert.match(cad, /^90rpm/);
  c = await calls();
  const control = c.filter(x => x[0] === 'write').map(x => x[4][0]);
  console.log('control point opcodes sent:', [...new Set(control)].map(n => '0x' + n.toString(16)).join(', '));
  assert.ok(control.includes(0x11) || control.includes(0x05), 'sim or ERG command sent');
  assert.ok(c.some(x => x[0] === 'keepAwake'), 'screen kept awake while riding');

  // finish -> share + download both route through the share sheet
  for (let i = 0; i < 4; i++) { await feed(); await new Promise(r => setTimeout(r, 300)); }
  await page.click('#btFinish');
  await page.waitForFunction(() => document.getElementById('done').classList.contains('open'));
  assert.equal(await page.$eval('#btShare', b => b.hidden), false, 'Share button shown');
  await page.click('#btShare');
  await page.click('#btExport');
  await new Promise(r => setTimeout(r, 800));
  c = await calls();
  const wf = c.filter(x => x[0] === 'writeFile'), sh = c.filter(x => x[0] === 'share');
  console.log('files written:', wf.map(x => x[1]).join(', '));
  assert.equal(wf.length, 2); assert.equal(sh.length, 2); assert.ok(wf.every(x => x[1].endsWith('.tcx') && x[2] > 100));
  assert.ok(sh[0][1].files[0].startsWith('file:///cache/ride-'));
  assert.ok(c.some(x => x[0] === 'allowSleep'), 'screen allowed to sleep after finish');

  // disconnect from the trainer side
  await page.evaluate(() => window.__mock.onDisconnect['X2MAX-1']('X2MAX-1'));
  await new Promise(r => setTimeout(r, 100));
  console.log('after drop:', await toast());
  assert.match(await toast(), /Trainer disconnected/);

  // cancelling the chooser is quiet, like in Chrome
  await page.evaluate(() => { window.__mockCancel = true; document.getElementById('toast').textContent = ''; });
  await page.evaluate(() => document.querySelector('.qa[data-act=hr]').click());
  await new Promise(r => setTimeout(r, 300));
  assert.equal(await toast(), '', 'no error toast on cancel');
  console.log('ALL CHECKS PASSED');
} catch (e) { fail.push(e.message); }
await browser.close(); srv.kill();
if (fail.length) { console.error('FAILED:\n' + fail.join('\n')); process.exit(1); }
