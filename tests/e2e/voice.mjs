// Closed-eyes scenario in a real browser with the speech APIs replaced by a script:
// the only action is one tap on the microphone, everything else arrives as "speech".
// Run: npm start, then: node tests/e2e/voice.mjs [url]   (needs `playwright`)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(process.env.PLAYWRIGHT_FROM || import.meta.url);
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8080/';
const shots = process.env.SHOTS;

// Script items: a phrase, { error }, { partial } (never final), { silent } (engine opens and says nothing), { hang }.
function fake(script) {
  window.said = []; window.beeps = 0; window.sessions = 0; window.overlap = 0;
  let speaking = false;
  class U { constructor(t) { this.text = t; } }
  const synth = {
    speaking: false, pending: false, paused: false, getVoices: () => [{ lang: 'ru-RU', name: 'Milena', localService: true }], resume() {}, addEventListener() {},
    speak(u) { this.speaking = speaking = true; this.t = setTimeout(() => { u.onstart?.(); said.push(u.text); this.t = setTimeout(() => { this.speaking = speaking = false; u.onend?.(); }, window.slow || 5); }, 5); },
    cancel() { clearTimeout(this.t); this.speaking = speaking = false; },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth }); window.SpeechSynthesisUtterance = U;
  window.webkitSpeechRecognition = window.SpeechRecognition = class {
    start() {
      sessions++; if (speaking) overlap++;
      const s = script.shift(); this.live = true;
      const end = () => { if (this.live) { this.live = false; this.onend?.(); } };
      this.end = end;
      const res = (t, isFinal) => { const alt = [].concat(t).map((x) => ({ transcript: x })); alt.isFinal = isFinal; this.onresult?.({ results: [alt] }); };
      setTimeout(() => {
        if (s?.error) { this.onerror?.({ error: s.error }); return end(); }
        this.onstart?.();
        if (s === undefined || s.silent) return;
        if (s.partial) return res(s.partial, false);
        setTimeout(() => { res('…', false); res(s, true); end(); }, 20);
      }, 5);
    }
    stop() { setTimeout(() => this.end?.(), 5); }
    abort() { this.live = false; }
  };
}

const browser = await chromium.launch();
async function open(script, opts = {}, before) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'ru-RU', ...opts });
  const page = await ctx.newPage();
  page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && page.errors.push(m.text()));
  await page.addInitScript(fake, script); if (before) await page.addInitScript(before);
  await page.goto(url);
  return page;
}
const heard = (page, rx, ms = 9000) => page.waitForFunction((s) => new RegExp(s).test(said.join(' ')), rx, { timeout: ms });
const shot = (page, name, full = true) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage: full });
const jobs = []; // independent checks, run at the same time
let n = 0; const ok = (m) => { n++; console.log('ok', m); };

jobs.push(async () => { // the scenario from the brief: one tap, no keyboard
  const page = await open(['Найди мне чёрную зимнюю куртку до пяти тысяч рублей размер сорок восемь', 'опиши подробнее', 'следующий', 'сравни', 'только с капюшоном', 'какие отзывы', 'выбери второй', 'да', 'сокол', 'первый', 'что в корзине', 'оформить заказ']);
  await shot(page, 'home');
  await page.tap('#mic');
  await heard(page, 'Готово, добавил в корзину: свободная зимняя куртка Хоумис, 3849 рублей, размер 46–48.*Где удобно забрать.*Пункт выбран: Ленинградский проспект.*В корзине 1 товар на 3849 рублей.*проходят на самом Wildberries');
  const link = await page.evaluate(() => [document.activeElement.className, document.activeElement.href]); assert.deepEqual(link, ['wb', 'https://www.wildberries.ru/catalog/254026611/detail.aspx']);
  assert.match((await page.evaluate(() => said.join(' '))), /Оба доступны в вашем размере/);
  assert.equal(await page.evaluate(() => overlap), 0, 'microphone never opens while speaking');
  const ms = await page.evaluate(() => Math.max(...wbaMetrics.map((x) => x.ms))); assert.ok(ms < 1000);
  await shot(page, 'cart');
  await page.reload(); assert.equal(await page.textContent('#openCart'), 'Корзина: 1'); await page.tap('#openCart'); await page.waitForSelector('.cart li'); await page.tap('.cart button'); await page.waitForFunction(() => document.getElementById('openCart').hidden); assert.deepEqual(page.errors, []); ok(`full scenario by voice; app part of the delay at most ${ms} ms`);
});
jobs.push(async () => { const page = await open([{ partial: 'найди рюкзак' }]); await page.tap('#mic'); await heard(page, 'городской рюкзак'); ok('Safari: interim result that never becomes final'); });
jobs.push(async () => { const page = await open(['найди мне', 'чёрную куртку до', 'пяти тысяч', 'сравни']); await page.tap('#mic'); await heard(page, 'Первый вариант стоит'); assert.equal(await page.evaluate(() => wbaMetrics[0].heard), 'найди мне чёрную куртку до'); ok('a pause in the middle of a phrase'); });
for (const [error, rx] of [['not-allowed', 'Разрешите микрофон'], ['service-not-allowed', 'включите диктовку'], ['network', 'Проверьте интернет'], ['audio-capture', 'Микрофон не найден'], ['weird', 'Нажмите на микрофон и повторите']]) jobs.push(async () => {
  const page = await open([{ error }, 'найди рюкзак']); await page.tap('#mic'); await heard(page, rx); await page.waitForTimeout(100);
  await page.tap('#mic'); await heard(page, 'городской рюкзак'); ok(`error ${error}: spoken, then retry works`);
});
jobs.push(async () => { const page = await open([{ error: 'no-speech' }, { error: 'no-speech' }]); await page.tap('#mic'); await heard(page, 'Повторите, пожалуйста'); await heard(page, 'выключаю микрофон'); assert.equal(await page.evaluate(() => sessions), 2); ok('silence: one retry, then the microphone closes'); });
jobs.push(async () => { const page = await open([{ silent: 1 }, 'найди рюкзак']); await page.tap('#mic'); await heard(page, 'ничего не услышал.*городской рюкзак', 16000); ok('engine that opens and returns nothing: watchdog recovers'); });
jobs.push(async () => { const page = await open(['найди куртку', 'сравни']); await page.evaluate(() => { window.slow = 400; }); await page.tap('#mic'); await heard(page, 'пять подходящих'); 
  await page.tap('#stop'); const a = await page.evaluate(() => said.length); await page.waitForTimeout(900); assert.equal(await page.evaluate(() => said.length), a); assert.equal(await page.evaluate(() => sessions), 1); ok('Stop silences speech and does not reopen the microphone');
  await page.evaluate(() => { window.slow = 5; }); await page.tap('#mic'); await heard(page, 'Первый вариант стоит'); await shot(page, 'compare'); ok('context is kept after Stop'); });
jobs.push(async () => { const page = await open([], {}, () => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; Object.defineProperty(window, 'SpeechRecognition', { value: undefined }); Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined }); });
  await page.tap('#mic'); await heard(page, 'не распознаёт речь'); await page.fill('#query', 'серый рюкзак'); await page.press('#query', 'Enter'); await heard(page, 'городской рюкзак'); ok('no recognition in the browser: said aloud, typed search works'); });
jobs.push(async () => { // iPhone: a phrase is spoken before every recognition start
  const page = await open(['найди наушники'], { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 Version/27.0 Mobile/15E148 Safari/604.1' });
  await page.tap('#mic'); await heard(page, 'Слушаю.*наушники Хоко'); await shot(page, 'results'); ok('iPhone path'); });
jobs.push(async () => { // the whole purchase by touch
  const page = await open([]);
  await page.fill('#query', 'наушники'); await page.press('#query', 'Enter'); await page.waitForSelector('.card');
  await page.waitForFunction(() => document.querySelector('.pic img')?.naturalWidth === 516); await shot(page, 'card');
  await page.tap('.acts .primary'); await page.tap('button[data-cmd="ВДНХ"]'); await shot(page, 'points'); await page.tap('.acts.long button:nth-child(2)');
  await page.waitForFunction(() => /улица Космонавтов/.test(document.querySelector('.place')?.textContent)); assert.equal(await page.locator('.cart li').count(), 1); assert.deepEqual(page.errors, []); ok('cart and pickup point by touch'); });
jobs.push(async () => { // screen reader mode
  const page = await open(['найди рюкзак'], {}, () => localStorage.setItem('wba-settings', JSON.stringify({ viaReader: true })));
  await page.tap('#mic'); await page.waitForFunction(() => /городской рюкзак/.test(document.getElementById('live').textContent)); assert.equal(await page.evaluate(() => said.length), 0); await page.waitForTimeout(200); assert.equal(await page.evaluate(() => sessions), 1); ok('VoiceOver mode: live region instead of the built-in voice'); });
jobs.push(async () => { // settings, contrast, 150% text, small screen: nothing overflows
  for (const width of [320, 390, 820, 1280]) {
    const page = await open([], { viewport: { width, height: 800 }, isMobile: width < 800 }, `localStorage.setItem('wba-settings', JSON.stringify({ size: '1.5', contrast: ${width === 390} }))`);
    for (const cmd of [null, 'найди куртку', 'сравни', 'добавь первый в корзину', 'размер M', 'вднх', 'первый']) {
      if (cmd) { await page.fill('#query', cmd); await page.press('#query', 'Enter'); await page.waitForTimeout(80); }
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); assert.ok(over <= 0, `${width} ${cmd}: ${over}px`);
      const cut = await page.evaluate(() => [...document.querySelectorAll('button, a')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent)); assert.deepEqual(cut, [], `${width} button text is cut`);
    }
    await shot(page, `big-${width}`, false);
    await page.tap('#openSettings'); await shot(page, `settings-${width}`, false); assert.deepEqual(page.errors, []);
  }
  ok('no horizontal overflow at 320 to 1280 px with 150% text'); });
const results = await Promise.allSettled(jobs.map((j) => j()));
for (const r of results) if (r.status === 'rejected') { console.error('FAIL', r.reason); process.exitCode = 1; }
console.log(`${n} checks passed`);
await browser.close();
