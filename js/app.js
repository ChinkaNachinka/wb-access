import { catalog, FEATURES, READ_ON, linkTo, photoOf } from './catalog.js';
import { Dialog, conditionList, sizeRange, sizeText, HELP, WELCOME } from './dialog.js';
import { STATIONS, PICKUP_MAP } from './pickup.js';
import { isUnfinished } from './nlu.js';
import { Speaker, Cues, BrowserListener, needsSafari } from './speech.js';
import { art } from './art.js';

const $ = (id) => document.getElementById(id);
const EXAMPLES = [
  'Найди чёрную зимнюю куртку до пяти тысяч рублей, размер сорок восемь',
  'Беспроводные наушники с хорошими отзывами',
  'Нужен рюкзак для ноутбука',
];
const ERRORS = {
  'not-allowed': 'Нет доступа к микрофону. Разрешите микрофон для этого сайта в настройках браузера и нажмите на кнопку ещё раз.',
  'service-not-allowed': 'Распознавание речи выключено. На айфоне включите диктовку: Настройки, Основные, Клавиатура, Диктовка. Потом нажмите на микрофон ещё раз.',
  'audio-capture': 'Микрофон не найден или занят другой программой. Проверьте его и нажмите на кнопку ещё раз.',
  network: 'Нет связи с сервисом распознавания. Проверьте интернет и нажмите на микрофон ещё раз. Если интернет работает, откройте страницу в Хроме или Сафари.',
  'language-not-supported': 'Этот браузер не распознаёт русскую речь. Откройте страницу в Сафари или Хроме, или введите запрос текстом.',
  unsupported: 'Этот браузер не распознаёт речь. Откройте страницу в Сафари или Хроме, или введите запрос текстом.',
  'no-start': 'Микрофон не включился. Нажмите на кнопку ещё раз.',
  unknown: 'Не получилось распознать речь. Нажмите на микрофон и повторите.',
};
if (needsSafari) {
  ERRORS['service-not-allowed'] = ERRORS.unsupported = ERRORS['no-start'] = 'В этом приложении голосовой ввод не работает. Скопируйте адрес страницы и откройте его в Сафари. Или введите запрос текстом.';
}
const QUIET = ['no-speech', 'silent-engine'];
const STATUS = { idle: 'Нажмите на микрофон и говорите', listening: 'Слушаю', thinking: 'Ищу', speaking: 'Говорю. Нажмите, чтобы ответить' };

const dialog = new Dialog(catalog);
try { dialog.restore(JSON.parse(localStorage.getItem('wba-cart') || '{}')); } catch { /* private mode or an old format */ }
const speaker = new Speaker();
const cues = new Cues();
const listener = new BrowserListener();

// ---- settings
const settings = { rate: 1, size: '1', contrast: false, handsFree: true, cues: true, viaReader: false, voice: '' };
try { Object.assign(settings, JSON.parse(localStorage.getItem('wba-settings') || '{}')); } catch { /* private mode */ }

function applySettings() {
  speaker.rate = +settings.rate;
  if (speaker.wanted !== settings.voice) speaker.choose(settings.voice);
  cues.enabled = settings.cues;
  document.documentElement.style.setProperty('--zoom', settings.size);
  document.documentElement.dataset.contrast = settings.contrast ? 'high' : 'normal';
  for (const [k, v] of Object.entries(settings)) { const el = $(k); if (!el) continue; if (el.type === 'checkbox') el.checked = v; else el.value = v; }
  const rate = `${String(settings.rate).replace('.', ',')}`;
  $('rateOut').textContent = rate;
  $('rate').setAttribute('aria-valuetext', rate);
  try { localStorage.setItem('wba-settings', JSON.stringify(settings)); } catch { /* private mode */ }
}

// ---- state
let turn = 0;      // grows with every user action, so an older async step can see it is outdated
let silence = 0;   // consecutive listens without speech
let greeted = false;

function setState(state, text) {
  document.body.dataset.state = state;
  if (state !== 'listening') delete document.body.dataset.voice;
  $('status').textContent = text || STATUS[state];
}

function announce(text) {
  const live = $('live');
  live.textContent = '';
  setTimeout(() => { live.textContent = text; }, 60);
}

// Speaks through the built-in voice, or hands the text to the screen reader.
async function speak(text, { onStart } = {}) {
  if (settings.viaReader) { setState('idle'); announce(text); onStart?.(); return 'reader'; }
  setState('speaking');
  const result = await speaker.say(text, { onStart });
  if (result === 'failed') { announce(text); onStart?.(); }
  if (result !== 'interrupted') setState('idle');
  return result;
}

function showAnswer(text, heard) {
  $('talk').hidden = false;
  if (heard !== undefined) { $('heard').textContent = heard ? `Вы: ${heard}` : ''; $('heard').hidden = !heard; }
  $('answer').textContent = text;
}

function interrupt() {
  turn++;
  speaker.cancel();
  listener.cancel();
  setState('idle');
  return turn;
}

// ---- voice loop
// `begun`: words said before a pause in the middle of the phrase.
async function listen(my, begun = '') {
  if (my !== turn) return;
  setState('listening', 'Включаю микрофон');
  const heard = await listener.listen({
    onStart: () => { if (my === turn) { setState('listening'); cues.start(); } },
    onSpeech: () => { document.body.dataset.voice = ''; },
    onPartial: (t) => { document.body.dataset.voice = ''; $('status').textContent = `${begun} ${t}`.trim(); },
    onEnd: () => { if (my === turn) cues.stop(); },
  });
  if (my !== turn) return;
  if (heard.ok && begun) heard.alternatives = heard.alternatives.map((t) => `${begun} ${t}`);
  if (heard.ok && !begun && isUnfinished(heard.alternatives[0])) {
    if (listener.needsPrimer && await speak('Продолжайте.') === 'interrupted') return;
    await listen(my, heard.alternatives[0]);
    return;
  }
  if (!heard.ok && begun && QUIET.includes(heard.error)) { heard.ok = true; heard.alternatives = [begun]; }
  if (heard.ok) { silence = 0; await respond(heard.alternatives, my, { voice: true, endedAt: heard.endedAt }); return; }
  await recover(navigator.onLine === false ? 'network' : heard.error, my);
}

async function recover(error, my) {
  if (error === 'aborted') { setState('idle'); return; }
  if (QUIET.includes(error)) {
    silence++;
    if (silence === 1 && !settings.viaReader) {
      const text = 'Я ничего не услышал. Повторите, пожалуйста.';
      showAnswer(text, '');
      if (await speak(text) === 'done' && my === turn) await listen(my);
      return;
    }
    silence = 0;
    const text = 'Не слышу вас, поэтому выключаю микрофон. Когда будете готовы, нажмите на него ещё раз.';
    showAnswer(text, '');
    await speak(text);
    return;
  }
  cues.error();
  const text = ERRORS[error] || ERRORS.unknown;
  showAnswer(text, '');
  await speak(text);
}

async function respond(input, my, { voice = false, endedAt = performance.now() } = {}) {
  setState('thinking');
  let out;
  try { out = await dialog.handle(input); } catch (e) {
    console.error(e);
    out = { say: 'Каталог сейчас не отвечает. Повторите запрос.', view: dialog.view, heard: [input].flat()[0] };
  }
  if (my !== turn) return;
  if (out.effect === 'faster') settings.rate = Math.min(2, +(+settings.rate + 0.2).toFixed(1));
  if (out.effect === 'slower') settings.rate = Math.max(0.6, +(+settings.rate - 0.2).toFixed(1));
  if (out.effect) applySettings();
  showAnswer(out.say, out.heard);
  render(out.view);
  try { localStorage.setItem('wba-cart', JSON.stringify(dialog.save())); } catch { /* private mode */ }
  if (out.focus === 'link') $('results').querySelector('a.wb')?.focus();
  const result = await speak(out.say, { onStart: () => metric(out, performance.now() - endedAt) });
  if (voice && settings.handsFree && out.effect !== 'stop' && result === 'done' && my === turn) await listen(my);
}

async function activate() {
  cues.unlock();
  if (document.body.dataset.state === 'listening' && listener.finish) { listener.finish(); return; }
  const my = interrupt();
  silence = 0;
  if (!BrowserListener.supported) { await recover('unsupported', my); return; }
  // The first tap explains what to say. On iOS a spoken phrase before start() also keeps recognition alive.
  if (!settings.viaReader && (!greeted || listener.needsPrimer)) {
    const text = greeted ? 'Слушаю.' : 'Слушаю. Скажите, что найти.';
    greeted = true;
    if (await speak(text) === 'interrupted' || my !== turn) return;
  }
  await listen(my);
}

function run(text) {
  cues.unlock();
  greeted = true;
  return respond(text, interrupt());
}

// ---- screen
const rubles = (n) => `${n.toLocaleString('ru-RU')} ₽`;
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter((k) => k != null && k !== false));
  return n;
};

const wbLink = (p) => {
  const a = el('a', { className: 'wb', href: linkTo(p), target: '_blank', rel: 'noopener', textContent: 'Открыть на Wildberries' });
  a.setAttribute('aria-label', `Открыть на Wildberries: ${p.name}`);
  return a;
};
const button = (label, cmd, className = '', disabled = false) => {
  const b = el('button', { type: 'button', textContent: label, className, disabled });
  b.dataset.cmd = cmd;
  return b;
};
const decimal = (x) => x.toLocaleString('ru-RU');

function render(view) {
  const box = $('results');
  const p = view.current;
  const shown = view.screen !== 'product' || !!p;
  document.body.dataset.view = shown ? 'results' : 'home';
  $('openCart').hidden = !view.cart.length;
  $('openCart').textContent = `Корзина: ${view.cart.length}`;
  box.hidden = !shown;
  const focusKey = box.contains(document.activeElement) ? document.activeElement.dataset.cmd : null;
  box.replaceChildren();
  if (!shown) return;
  box.append(...({ cart: cartScreen, pickup: pickupScreen }[view.screen] || productScreen)(view).filter(Boolean));
  if (!focusKey) window.scrollTo(0, 0);
  else box.querySelector(`[data-cmd="${focusKey}"]:not(:disabled)`)?.focus({ preventScroll: true });
}

// The product photo; our own drawing if it does not load.
function picture(p) {
  const img = el('img', { src: photoOf(p), alt: '', width: 516, height: 688 });
  const pic = el('div', { className: 'pic' }, img);
  img.addEventListener('error', () => { pic.classList.add('drawn'); img.outerHTML = art(p.art); });
  pic.setAttribute('role', 'img');
  pic.setAttribute('aria-label', `Изображение: ${p.name}`);
  return pic;
}

function productScreen(view) {
  const p = view.current;
  const chips = conditionList(view.filters);
  const ul = chips.length && el('ul', { className: 'chips' }, ...chips.map((c) => el('li', { textContent: c })));
  if (ul) ul.setAttribute('aria-label', 'Условия поиска');
  const pic = picture(p);
  pic.append(el('span', { className: 'pos', textContent: `${view.index + 1} из ${view.results.length}` }));
  const size = view.filters.size;
  const info = el('div', { className: 'info' },
    el('p', { className: 'price', textContent: rubles(p.price) }),
    el('h2', { textContent: p.name }),
    el('p', { className: 'rating', textContent: `Рейтинг ${decimal(p.rating)}, оценок: ${decimal(p.votes)}` }),
    el('p', { textContent: `Продавец ${p.seller}, рейтинг ${decimal(p.sellerRating)}` }),
    p.sizes && el('p', { textContent: size ? `Размер ${size} в наличии` : sizeRange(p) }),
    el('p', { textContent: `Хвалят: ${p.good}` }),
    el('p', { textContent: `Жалуются, что ${p.bad}` }),
    actions(view), wbLink(p));
  return [ul, view.comparison && compareTable(view), el('article', { className: 'card' }, pic, info)];
}

function actions(view) {
  const n = view.results.length;
  if (view.pending === 'confirm') return el('div', { className: 'acts' }, button('Да, в корзину', 'да', 'primary'), button('Нет, вернуться', 'нет'));
  if (view.pending === 'size') {
    return el('div', { className: 'acts' }, ...Object.entries(view.current.sizes).map(([label, nums]) => button(sizeText({ label, nums }).replace(', на сайте', ' ·'), `размер ${label}`)));
  }
  return el('div', { className: 'acts' },
    button('Назад', 'назад', '', view.index === 0), button('Следующий', 'следующий', '', view.index >= n - 1),
    button('Подробнее', 'опиши подробнее'), button('Отзывы', 'какие отзывы'), n > 1 && button('Сравнить', 'сравни'),
    button('Добавить в корзину', 'добавь этот в корзину', 'primary'));
}

function cartScreen(view) {
  const items = view.cart.map(({ product: p, size }, i) => el('li', {},
    el('h3', { textContent: p.name }),
    el('p', { textContent: `${rubles(p.price)}${size ? `, размер ${sizeText(size)}` : ''}` }),
    wbLink(p), button('Убрать', `убери номер ${i + 1} из корзины`)));
  items.forEach((li, i) => li.querySelector('button').setAttribute('aria-label', `Убрать: ${view.cart[i].product.name}`));
  return [
    el('h2', { className: 'title', textContent: 'Корзина' }),
    el('ul', { className: 'cart' }, ...items),
    el('p', { className: 'price', textContent: `Итого ${rubles(view.total)}` }),
    place(view),
    view.pending === 'clear'
      ? el('div', { className: 'acts' }, button('Да, убрать всё', 'да', 'primary'), button('Нет, оставить', 'нет'))
      : el('div', { className: 'acts' }, button(view.pickup ? 'Другой пункт' : 'Выбрать пункт выдачи', 'пункт выдачи'),
        view.current && button('К товарам', 'где я'), button('Оформить заказ', 'оформить заказ', 'primary')),
    el('p', { className: 'note', textContent: `Заказ и оплата проходят на Wildberries. Цены записаны ${READ_ON} и могли измениться.` }),
  ];
}

const place = ({ pickup: x }) => el('p', { className: 'place', textContent: x
  ? `Пункт выдачи: ${x.address}, метро ${x.metro}. Ежедневно с ${x.hours[0]} до ${x.hours[1]}. ${x.way}` : 'Пункт выдачи не выбран' });

function pickupScreen(view) {
  const options = view.points
    ? view.points.map((x, i) => button(`${i + 1}. ${x.address}. Рейтинг ${decimal(x.rating)}, с ${x.hours[0]} до ${x.hours[1]}`, `номер ${i + 1}`))
    : view.pending === 'area' ? STATIONS.map((s) => button(s.metro, s.metro)) : [button('Другой пункт', 'пункт выдачи')];
  const map = el('a', { className: 'wb', href: PICKUP_MAP, target: '_blank', rel: 'noopener', textContent: 'Все пункты на карте Wildberries' });
  return [
    el('h2', { className: 'title', textContent: view.points ? 'Какой пункт выбрать?' : view.pending === 'area' ? 'Где забрать заказ?' : 'Пункт выдачи' }),
    !view.pending && place(view),
    el('div', { className: view.points ? 'acts long' : 'acts' }, ...options),
    view.pending && button('Выбрать позже', 'потом', 'ghost'), map];
}

function compareTable(view) {
  const items = view.comparison.map((i) => [i, view.results[i]]);
  const rows = [
    ['Цена', (p) => rubles(p.price)],
    ['Рейтинг', (p) => `${decimal(p.rating)}, оценок: ${decimal(p.votes)}`],
    ['Модель', (p) => p.name],
    ['Цвет', (p) => p.colorName],
    items.every(([, p]) => p.weightG) && ['Вес', (p) => (p.weightG >= 1000 ? `${decimal(p.weightG / 1000)} кг` : `${p.weightG} г`)],
    ['Жалобы', (p) => p.minus],
    ['Особенности', (p) => p.features.map((k) => FEATURES[k].chip).join(', ')],
    items.every(([, p]) => p.sizes) && ['Размеры', (p) => sizeRange(p).replace('Размеры ', '')],
  ].filter(Boolean);
  const th = (text, scope) => el('th', { textContent: text, scope });
  return el('table', {}, el('caption', { textContent: 'Сравнение' }),
    el('thead', {}, el('tr', {}, el('td', { style: 'border:0' }), ...items.map(([i]) => th(`${i + 1}-й`, 'col')))),
    el('tbody', {}, ...rows.map(([name, get]) => el('tr', {}, th(name, 'row'), ...items.map(([, p]) => el('td', { textContent: get(p) }))))));
}

// ---- acceptance measurements: open the page with ?metrics=1
const log = [];
window.wbaMetrics = log;
function metric(out, ms) {
  log.push({ heard: out.heard, intent: out.intent, ms: Math.round(ms) });
  if (!/[?&]metrics=1/.test(location.search)) return;
  const ok = log.filter((x) => x.intent !== 'unknown').length;
  $('metrics').hidden = false;
  $('metrics').textContent = `Понято: ${ok} из ${log.length}. До ответа: ${(ms / 1000).toFixed(1)} с. Команда: ${out.intent}`;
}

// ---- wiring
document.querySelector('.wave').append(...Array.from({ length: 9 }, (_, i) => {
  const b = document.createElement('i'); b.style.animationDelay = `${-((i * 37) % 90) / 100}s`; return b;
}));
$('examples').append(...EXAMPLES.map((t) => el('li', {}, el('button', { type: 'button', textContent: t, onclick: () => run(t) }))));
$('mic').addEventListener('click', activate);
$('stop').addEventListener('click', () => { interrupt(); setState('idle', 'Остановлено. Нажмите на микрофон'); });
$('speak').addEventListener('click', () => {
  cues.unlock();
  interrupt();
  greeted = true;
  const text = dialog.current ? dialog.last : `${WELCOME} ${HELP.split('. ').slice(2).join('. ')}`;
  showAnswer(text);
  speak(text);
});
$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('query').value.trim();
  if (!text) { $('query').focus(); return; }
  $('query').value = '';
  $('query').blur();
  run(text);
});
$('results').addEventListener('click', (e) => { const b = e.target.closest('[data-cmd]'); if (b) run(b.dataset.cmd); });
// The name at the top left: back to the first screen. The cart and the pickup point stay.
$('goHome').addEventListener('click', () => {
  cues.unlock();
  interrupt();
  dialog.clear();
  dialog.last = 'Главный экран. Что найти?';
  $('query').value = '';
  $('talk').hidden = true;
  render(dialog.view);
  window.scrollTo(0, 0);
  speak(dialog.last);
});
$('openCart').addEventListener('click', () => run('что в корзине'));
$('openSettings').addEventListener('click', () => { interrupt(); $('settings').showModal(); });
$('settings').addEventListener('click', (e) => { if (e.target === $('settings')) $('settings').close(); });
$('settings').addEventListener('close', () => speaker.cancel());
$('settings').addEventListener('input', (e) => {
  if (!(e.target.id in settings)) return;
  settings[e.target.id] = e.target.type === 'checkbox' ? e.target.checked : e.target.id === 'rate' ? +e.target.value : e.target.value;
  applySettings();
});
$('tryVoice').addEventListener('click', () => speaker.say('Так я буду рассказывать о товарах.'));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('settings').open) $('stop').click(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });
speaker.onVoices = (voices) => {
  $('voiceRow').hidden = voices.length < 2;
  $('voice').replaceChildren(...voices.map((v) => new Option(v.name, v.voiceURI)));
  if (speaker.voice) $('voice').value = speaker.voice.voiceURI;
};
speaker.loadVoices();
applySettings();
render(dialog.view);
if (speaker.voice) $('voice').value = speaker.voice.voiceURI;
setState('idle');
