// Dialog state: keeps the search context and turns each user phrase into { say, view }.
import { parse, normalize } from './nlu.js';
import { FEATURES, COLORS, CATEGORIES, PRODUCTS, READ_ON, sizeOf } from './catalog.js';
import { STATIONS, findStation, findPoint } from './pickup.js';

const ORD = ['', 'первый', 'второй', 'третий', 'четвёртый', 'пятый', 'шестой', 'седьмой', 'восьмой', 'девятый', 'десятый', 'одиннадцатый', 'двенадцатый', 'тринадцатый', 'четырнадцатый', 'пятнадцатый'];
const ORD_GEN = ['', 'первого', 'второго', 'третьего', 'четвёртого', 'пятого', 'шестого', 'седьмого', 'восьмого', 'девятого', 'десятого', 'одиннадцатого', 'двенадцатого', 'тринадцатого', 'четырнадцатого', 'пятнадцатого'];
const COUNT = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать'];

export const plural = (n, one, few, many) => {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
};
export const rub = (n) => `${n} ${plural(n, 'рубль', 'рубля', 'рублей')}`;
const goods = (n) => `${n} ${plural(n, 'товар', 'товара', 'товаров')}`;
const num = (x) => String(x).replace('.', ',');
const rubGen = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'рубля' : 'рублей'}`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const low = (s) => s[0].toLowerCase() + s.slice(1);
const list = (a) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} и ${a.at(-1)}`;
const ASSORTMENT = 'мужские зимние куртки, наушники и рюкзаки';
const AREAS = list(STATIONS.map((s) => s.metro));

export const HELP = 'Скажите, что найти. Например: чёрная зимняя куртка до пяти тысяч рублей, размер сорок восемь. '
  + 'Когда товары найдены, говорите: следующий, опиши подробнее, какие отзывы, сравни, есть дешевле, добавь в корзину. '
  + 'Потом: что в корзине, пункт выдачи, оформить заказ. Ещё есть команды: повтори, верни как было, новый поиск и стоп.';
export const WELCOME = 'Это WB Access, голосовой помощник для покупок. Скажите, что найти. Например: чёрная зимняя куртка до пяти тысяч рублей.';

// These commands leave the open question and the comparison as they are.
const ASIDE = ['help', 'faster', 'slower', 'unknown', 'empty', 'stop', 'volume'];

export class Dialog {
  constructor(catalog) {
    this.catalog = catalog;
    this.last = WELCOME;
    this.announced = 0; // hints get shorter once the user has heard them
    this.cart = []; // { product, size: { label, nums } | null }
    this.noPlace = false; // the shopper chose to pick the point later
    this.pickup = null; // a point from pickup.js with its metro station
    this.clear();
  }

  // The cart and the pickup point live longer than one visit.
  save() {
    return { cart: this.cart.map((x) => [x.product.id, x.size?.label ?? null]), pickup: this.pickup && [this.pickup.metro, this.pickup.address] };
  }

  restore({ cart = [], pickup } = {}) {
    this.cart = cart.map(([id, label]) => ({ product: PRODUCTS.find((p) => p.id === id), label }))
      .filter((x) => x.product).map(({ product, label }) => ({ product, size: sizeOf(product, label) }));
    const station = pickup && STATIONS.find((s) => s.metro === pickup[0]);
    const point = station?.points.find((x) => x.address === pickup[1]);
    this.pickup = point ? { ...point, metro: station.metro } : null;
  }

  clear() {
    this.screen = 'product'; // 'product' | 'cart' | 'pickup'
    this.filters = {};
    this.history = [];
    this.results = [];
    this.index = 0;
    this.pending = null; // { type: 'confirm' | 'size' | 'relax' | 'area' | 'point' | 'clear', ... }
    this.comparison = null;
    this.misses = 0;
  }

  get current() { return this.results[this.index] || null; }

  get view() {
    return {
      filters: this.filters, results: this.results, index: this.index, current: this.current,
      comparison: this.comparison, pending: this.pending?.type || null,
      screen: this.screen, cart: this.cart, total: this.total, pickup: this.pickup,
      points: this.pending?.type === 'point' ? this.pending.station.points : null,
    };
  }

  // `alternatives`: recognition guesses, best first. The first one that makes sense wins.
  async handle(alternatives) {
    const guesses = (Array.isArray(alternatives) ? alternatives : [alternatives]).map(parse);
    const place = this.place(guesses);
    if (place) { this.last = place; this.misses = 0; return { say: place, view: this.view, intent: 'pickup', heard: guesses[0].raw }; }
    const p = guesses.find((g) => !['unknown', 'empty', 'absent', 'askWhat'].includes(g.intent)) || guesses[0];
    if (p.intent === 'repeat') return { say: this.last, view: this.view, intent: 'repeat', heard: p.raw };
    if (p.intent !== 'unknown' && p.intent !== 'empty') this.misses = 0;
    const out = await this.route(p);
    const say = typeof out === 'string' ? out : out.say;
    const { effect, focus } = typeof out === 'string' ? {} : out;
    if (!effect) this.last = say;
    return { say, effect, focus, view: this.view, intent: p.intent, heard: p.raw };
  }

  async route(p) {
    const pend = this.pending;
    if (pend) {
      if (pend.type === 'size' && p.filters.size && !p.filters.category) return this.pickSize(pend, p.filters.size);
      if (['area', 'point'].includes(pend.type) && ['yes', 'next', 'no', 'dislike'].includes(p.intent)) {
        if (p.intent === 'yes' || p.intent === 'next') return this.askPlace();
        return this.placeLater();
      }
      if (p.intent === 'yes' || (pend.type === 'confirm' && p.intent === 'select' && !p.ordinals.length)) return this.accept(pend);
      if (p.intent === 'no' || p.intent === 'dislike') return this.decline(pend);
    }
    if (!ASIDE.includes(p.intent) && p.intent !== 'where') this.pending = null;
    if (!ASIDE.includes(p.intent)) {
      if (p.intent !== 'compare') this.comparison = null;
      this.screen = 'product';
    }

    switch (p.intent) {
      case 'stop': return { say: 'Остановился. Чтобы продолжить, нажмите на микрофон.', effect: 'stop' };
      case 'faster': return { say: 'Говорю быстрее.', effect: 'faster' };
      case 'slower': return { say: 'Говорю медленнее.', effect: 'slower' };
      case 'help': return HELP;
      case 'volume': return 'Громкость меняется кнопками на вашем устройстве.';
      case 'thanks': return this.current ? 'Пожалуйста. Продолжим или скажите «стоп».' : 'Пожалуйста. Скажите, что найти, или скажите «стоп».';
      case 'catalog': return this.offer();
      case 'undo': return this.undo();
      case 'greet': return `Здравствуйте! ${this.current ? 'Продолжим? ' + this.where() : 'Что найти?'}`;
      case 'reset': this.clear(); return 'Начинаем новый поиск. Что найти?';
      case 'askWhat': return `Что именно найти? В каталоге есть ${ASSORTMENT}.`;
      case 'absent': return `Такого товара пока нет. Сейчас есть ${ASSORTMENT}. Что найти?`;
      case 'cartShow': return this.showCart();
      case 'cartRemove': return this.removeFromCart(p);
      case 'cartClear':
        if (!this.cart.length) return this.showCart();
        this.screen = 'cart'; this.pending = { type: 'clear' };
        return `Убрать из корзины ${this.cart.length === 1 ? 'этот товар' : `все товары, их ${this.cart.length}`}? Скажите «да» или «нет».`;
      case 'checkout': return this.checkout();
      case 'pickup': return this.askArea();
      case 'openSite': return this.openSite();
      case 'search': return this.search(p.filters, order(p), p.women);
      case 'searchOrRefine': return this.current && this.sameCategory(p.filters.category) ? this.refine(p) : this.search(p.filters, order(p), p.women);
      case 'refine': return this.results.length ? this.refine(p) : this.search(p.filters);
      case 'yes': return this.current ? this.describe() : 'Скажите, что найти.';
      case 'no': return this.current ? 'Хорошо. Скажите «следующий», «сравни» или уточните запрос.' : 'Хорошо. Скажите, что найти, когда будете готовы.';
      case 'empty': case 'unknown': return this.miss();
    }

    if (!this.current) return `Сначала найдём товар. ${WELCOME.split('. ').slice(1).join('. ')}`;
    const at = p.ordinals.length ? this.resolve(p.ordinals[0]) : this.index;
    if (at === -1) return this.noSuch();

    if (p.intent.startsWith('ask')) this.index = at; // "сколько стоит второй"
    switch (p.intent) {
      case 'next': case 'dislike':
        if (this.index + 1 >= this.results.length) {
          return this.results.length === 1
            ? 'Это единственный подходящий вариант. Можно описать его подробнее, выбрать или изменить запрос.'
            : 'Это последний вариант. Скажите «сравни», «выбери» с номером или измените запрос.';
        }
        this.index++; return this.announce();
      case 'prev':
        if (this.index === 0) return `Это первый вариант. ${this.announce()}`;
        this.index--; return this.announce();
      case 'goto': this.index = at; return this.announce();
      case 'describe': this.index = at; return this.describe();
      case 'where': return this.where();
      case 'compare': return this.compare(p);
      case 'cheaper': return this.shiftPrice(-1);
      case 'pricier': return this.shiftPrice(1);
      case 'sortCheap':
        this.results = sorted(this.results, 'cheap'); this.index = 0;
        return `Начинаю с самого доступного. ${this.announce()}`;
      case 'sort':
        this.results = sorted(this.results, p.sort); this.index = 0;
        return `${p.sort === 'popular' ? 'Начинаю с товара, у которого больше всего оценок.' : 'Начинаю с самого высокого рейтинга.'} ${this.announce()}`;
      case 'select':
        if (/ (?:оформ|заказ)/.test(` ${p.text}`) && this.cart.length && !p.ordinals.length && !p.thisOne) return this.checkout();
        return this.select(p, at);
      case 'cartAdd': return this.select(p, at, true);
      case 'askReviews': this.index = at; return this.reviews(p.side);
      case 'askSeller': this.index = at; return this.seller();
      case 'askPrice': return `${cap(this.current.voice)}. Цена ${rub(this.current.price)}.`;
      case 'askSizes': return this.sizes(this.current);
      case 'askColor': return `Цвет: ${this.current.colorName}.`;
      case 'askMaterial': return `Материал: ${this.current.material}.`;
      case 'askWeight': return this.current.weightG ? `Вес: ${weight(this.current.weightG)}.` : 'Вес продавец не указал.';
      case 'askFeature': {
        const ok = this.current.features.includes(p.feature);
        const noun = FEATURES[p.feature]?.noun;
        return ok ? `Да, ${low(noun)} есть.` : `Нет. ${noun}: у этого варианта не указано.`;
      }
    }
    return this.miss();
  }

  miss() {
    this.misses++;
    if (this.pending?.type === 'area') return `Такой станции в списке нет. Есть пункты у метро ${AREAS}. Любой другой пункт, в том числе в другом городе, можно выбрать на самом Wildberries, тогда скажите «потом». Какая станция ближе?`;
    if (this.pending?.type === 'point') return 'Не понял, какой пункт. Скажите «первый», «второй» или название улицы.';
    if (this.pending?.type === 'clear') return 'Не понял ответ. Убрать всё из корзины? Скажите «да» или «нет».';
    if (this.pending?.type === 'confirm') return 'Не понял ответ. Скажите «да», чтобы подтвердить выбор, или «нет», чтобы вернуться к товарам.';
    if (this.pending?.type === 'size') return 'Не понял размер. Назовите число, например: сорок восемь.';
    if (this.misses > 1) return `Снова не понял. ${this.current ? 'Можно сказать: следующий, опиши подробнее, сравни, какие отзывы, добавь в корзину или новый поиск.' : HELP}`;
    return this.current ? 'Не понял команду. Повторите, пожалуйста, или скажите «помощь».' : 'Не понял запрос. Скажите, какой товар найти, или скажите «помощь».';
  }

  sameCategory(c) { return !this.filters.category || this.filters.category === c || this.current.group === c || this.current.category === c; }

  resolve(n) {
    const i = n === -1 ? this.results.length - 1 : n - 1;
    return i >= 0 && i < this.results.length ? i : -1;
  }

  noSuch() {
    const n = this.results.length;
    return `Такого номера нет. Сейчас ${n === 1 ? 'найден один вариант' : `в списке ${COUNT[n]} ${plural(n, 'вариант', 'варианта', 'вариантов')}`}.`;
  }

  // ---- search

  async search(filters, by = null, women = false) {
    let found = await this.catalog.search(filters);
    if (by) found = sorted(found, by);
    if (!found.length) return this.offerRelaxed(filters, 'Ничего не нашёл по такому запросу.');
    this.show(filters, found);
    const men = women && this.current.group === 'clothes' ? 'Пока есть только мужские куртки. ' : '';
    return `${men}${this.found()} ${this.announce()}`;
  }

  show(filters, found) {
    if (this.current) this.history.push({ filters: this.filters, results: this.results, index: this.index });
    this.filters = filters; this.results = found; this.index = 0;
  }

  undo() {
    const back = this.history.pop();
    if (!back) return this.current ? `Отменять нечего. ${this.where()}` : 'Отменять нечего. Скажите, что найти.';
    Object.assign(this, back);
    return `Вернул прошлый список. ${this.where()}`;
  }

  async offer() {
    const all = await this.catalog.all();
    const names = { clothes: 'одежда', headphones: 'наушники', backpack: 'рюкзаки' };
    const parts = Object.entries(names).map(([g, name]) => {
      const own = all.filter((x) => x.group === g);
      return `${name}, ${own.length} ${plural(own.length, 'товар', 'товара', 'товаров')}, от ${rubGen(Math.min(...own.map((x) => x.price)))}`;
    });
    return `В каталоге: ${parts.join('; ')}. Что найти?`;
  }

  found() {
    const n = this.results.length;
    return `Я нашёл ${COUNT[n]} ${plural(n, 'подходящий вариант', 'подходящих варианта', 'подходящих вариантов')}.`;
  }

  async refine(p) {
    const f = { ...this.filters, ...p.filters, features: { ...this.filters.features, ...p.filters.features } };
    // A new limit replaces the old one unless both ends were given.
    if (p.filters.maxPrice != null && p.filters.minPrice == null) delete f.minPrice;
    if (p.filters.minPrice != null && p.filters.maxPrice == null) delete f.maxPrice;
    if (p.filters.color) delete f.notColor;
    if (p.filters.notColor) delete f.color;
    if (p.filters.features?.wireless) delete f.features.wired;
    if (p.filters.features?.wired) delete f.features.wireless;
    for (const k of p.remove) {
      if (k === 'price') { delete f.minPrice; delete f.maxPrice; } else if (k === 'color') { delete f.color; delete f.notColor; } else if (k === 'rating') delete f.minRating; else if (k === 'features') f.features = {}; else delete f[k];
    }
    for (const k of p.dropFeatures) delete f.features[k];
    const what = (p.remove.length || p.dropFeatures.length) && !Object.keys(p.filters).length ? 'Условие снято.' : `Учёл: ${conditions(p.filters)}.`;
    const found = await this.catalog.search(f);
    if (!found.length) return this.offerRelaxed(f, `Вариантов с условием «${conditions(p.filters)}» нет.`);
    this.show(f, found);
    return `${what} ${this.found()} ${this.announce()}`;
  }

  // Nothing matched: find the condition whose removal helps and offer that. The old list stays.
  async offerRelaxed(filters, lead) {
    const tries = [];
    for (const key of Object.keys(filters.features || {})) {
      const features = { ...filters.features }; delete features[key];
      tries.push([`без условия «${featureCond(key, filters.features[key])}»`, { ...filters, features }]);
    }
    if (filters.maxPrice != null || filters.minPrice != null) {
      const { maxPrice, minPrice, ...rest } = filters; tries.push(['с другой ценой', rest]);
    }
    if (filters.minRating) { const { minRating, ...rest } = filters; tries.push(['с рейтингом пониже', rest]); }
    if (filters.color) { const { color, ...rest } = filters; tries.push(['другого цвета', rest]); }
    if (filters.notColor) { const { notColor, ...rest } = filters; tries.push(['любого цвета', rest]); }
    if (filters.size) { const { size, ...rest } = filters; tries.push(['с другим размером', rest]); }
    if (filters.category) tries.push(['без остальных условий', { category: filters.category }]);
    for (const [label, f] of tries) {
      let found = await this.catalog.search(f);
      if (!found.length) continue;
      if (label === 'с другой ценой') {
        const goal = filters.maxPrice ?? filters.minPrice;
        found = [...found].sort((a, b) => Math.abs(a.price - goal) - Math.abs(b.price - goal));
      }
      this.pending = { type: 'relax', filters: f, found };
      const c = found[0];
      return `${lead} Есть похожее ${label}: ${c.voice} за ${rub(c.price)}, рейтинг ${num(c.rating)}. Показать?`;
    }
    return `${lead} В каталоге есть ${ASSORTMENT}. Измените запрос.`;
  }

  async shiftPrice(dir) {
    const base = this.current;
    const { maxPrice, minPrice, ...rest } = this.filters;
    const f = dir < 0 ? { ...rest, maxPrice: base.price - 1 } : { ...rest, minPrice: base.price + 1 };
    const found = (await this.catalog.search(f)).sort((a, b) => (a.price - b.price));
    if (!found.length) return dir < 0 ? `Дешевле нет. Это самый доступный вариант: ${rub(base.price)}.` : `Дороже нет. Цена этого варианта ${rub(base.price)}.`;
    this.show(f, found);
    const n = found.length;
    return `Да, есть ${COUNT[n]} ${plural(n, 'вариант', 'варианта', 'вариантов')} ${dir < 0 ? 'дешевле' : 'дороже'}. ${this.announce()}`;
  }

  // ---- speaking about one product

  stock(p) {
    const s = this.filters.size;
    if (!p.sizes) return '';
    return s ? ` Размер ${s} в наличии.` : ` ${sizeRange(p)}.`;
  }

  announce() {
    const p = this.current, n = this.index + 1, total = this.results.length;
    const head = total === 1 ? cap(p.voice) : `${cap(ORD[n])} — ${p.voice}`;
    const short = ++this.announced > 3;
    const ask = total === 1 ? (short ? 'Описать, прочитать отзывы или добавить в корзину?' : 'Описать подробнее, рассказать об отзывах или добавить в корзину?')
      : n < total ? (short ? 'Подробнее или дальше?' : 'Хотите узнать подробнее или перейти к следующему варианту?')
        : (short ? 'Это последний.' : 'Это последний вариант. Описать его, сравнить варианты или добавить в корзину?');
    return `${head} за ${rub(p.price)}. ${rated(p)}.${this.stock(p)} ${ask}`;
  }

  where() {
    const n = this.results.length;
    const c = conditions(this.filters);
    return `Сейчас ${n === 1 ? 'единственный вариант' : `${ORD[this.index + 1]} вариант из ${n}`}: ${this.current.voice} за ${rub(this.current.price)}.${c ? ` Условия поиска: ${c}.` : ''}`;
  }

  sizes(p) { return p.sizes ? `${sizeRange(p)}. ${p.sizeTip || ''}`.trim() : 'У этого товара нет размеров.'; }

  describe() {
    const p = this.current;
    return `${cap(p.voice)}. ${p.description} Цвет: ${p.colorName}. Материал: ${p.material}. ${p.sizes ? 'Посадка' : 'Особенности'}: ${p.fit}. `
      + `${p.weightG ? `Вес: ${weight(p.weightG)}. ` : ''}`
      + `Цена ${rub(p.price)}. ${rated(p)}.${this.stock(p)} Рассказать об отзывах, добавить в корзину или идти дальше?`;
  }

  // ---- ratings and reviews

  reviews(side) {
    const p = this.current;
    const bad = `Жалуются, что ${p.bad}.`;
    const n = p.stars?.reduce((a, b) => a + b, 0);
    const low2 = p.stars ? p.stars[0] + p.stars[1] : 0;
    const last = !n ? '' : p.stars[4] === n ? ` Последние ${n} отзывов — все на пять звёзд.`
      : ` Из последних ${n} отзывов на пять звёзд ${p.stars[4]}, на одну или две — ${low2 || 'ни одного'}.`;
    const few = p.votes < 100 ? ' Оценок мало, судить по ним рано.' : '';
    const tip = p.sizeTip ? ` Размер: ${low(p.sizeTip)}` : '';
    if (side === 'bad') return `${cap(p.voice)}. ${bad}${last}${tip} Идти дальше или рассказать подробнее?`;
    return `${cap(p.voice)}. ${rated(p)}.${few}${last} Хвалят: ${p.good}. ${bad}${tip} Продавец ${p.sellerVoice}, его рейтинг ${num(p.sellerRating)}. Добавить в корзину или идти дальше?`;
  }

  seller() {
    const p = this.current;
    return `Продавец: ${p.sellerVoice}, рейтинг продавца ${num(p.sellerRating)}. Рейтинг самого товара ${num(p.rating)}, ${votes(p.votes)}.`;
  }

  openSite() {
    if (this.cart.length && !this.current) return this.checkout();
    if (!this.current) return 'Сначала найдём товар. Скажите, что найти.';
    return { say: `${cap(this.current.voice)}. Нажмите кнопку «Открыть на Wildberries», она сейчас выбрана на экране.`, focus: 'link' };
  }

  // ---- comparison

  compare(p) {
    const n = this.results.length;
    if (n < 2) return 'Сравнивать не с чем: найден один вариант. Измените запрос, чтобы получить больше.';
    let ids = p.ordinals.map((o) => this.resolve(o));
    if (ids.includes(-1)) return this.noSuch();
    if (p.all) ids = this.results.map((_, i) => i);
    else if (ids.length === 1) ids = ids[0] === this.index ? [] : [this.index, ids[0]];
    if (ids.length < 2) ids = this.index === 0 ? [0, 1] : [this.index - 1, this.index];
    ids = [...new Set(ids)].sort((a, b) => a - b);
    this.comparison = ids;
    const more = !p.all && n > ids.length ? 'Можно сказать: сравни все. ' : '';
    return `${ids.length === 2 ? this.comparePair(...ids) : this.compareMany(ids)} ${more}Какой вариант выбрать?`;
  }

  comparePair(i, j) {
    const a = this.results[i], b = this.results[j];
    const diff = Math.abs(a.price - b.price);
    const [A, B] = [cap(ORD[i + 1]), cap(ORD[j + 1])];
    const plus = (x, y) => {
      const s = [];
      if (x.features.includes('long') && !y.features.includes('long')) s.push('длиннее');
      if (x.fillG && y.fillG && x.fillG - y.fillG >= 50) s.push('с более плотным утеплителем');
      if (x.volumeL && y.volumeL && x.volumeL > y.volumeL) s.push('вместительнее');
      if (x.batteryH && y.batteryH && x.batteryH > y.batteryH) s.push('дольше работает без зарядки');
      if (x.weightG && y.weightG && y.weightG - x.weightG >= 50) s.push('легче');
      if (x.price < y.price) s.push(`дешевле на ${rub(diff)}`);
      const own = x.features.filter((k) => !y.features.includes(k) && !['long', 'light', 'mic'].includes(k)).slice(0, 3);
      return list([...s, ...own.map((k) => FEATURES[k].has)]);
    };
    const pa = plus(a, b), pb = plus(b, a);
    return `${A} вариант стоит ${rub(a.price)}, ${low(B)} — ${rub(b.price)}. `
      + `Рейтинг ${ORD_GEN[i + 1]} ${num(a.rating)}, ${votes(a.votes)}, ${ORD_GEN[j + 1]} — ${num(b.rating)}, ${votes(b.votes)}. `
      + (pa ? `${A} ${pa}. ` : '') + (pb ? `${B} ${pb}. ` : '')
      + (a.color !== b.color ? `Цвет ${ORD_GEN[i + 1]} — ${a.colorName}, ${ORD_GEN[j + 1]} — ${b.colorName}. ` : '')
      + `Жалобы: на ${ORD[i + 1]} — ${a.minus}, на ${ORD[j + 1]} — ${b.minus}. `
      + this.compareSizes([i, j]);
  }

  compareMany(ids) {
    const rows = ids.map((i) => [i, this.results[i]]);
    const min = (k) => rows.reduce((m, r) => (r[1][k] < m[1][k] ? r : m));
    const top = Math.max(...rows.map(([, p]) => p.rating));
    const best = rows.filter(([, p]) => p.rating === top).map(([i]) => ORD_GEN[i + 1]);
    const prices = rows.map(([i, p]) => `${ORD[i + 1]} — ${rub(p.price)}`).join(', ');
    let s = `Цены: ${prices}. Самый доступный — ${ORD[min('price')[0] + 1]}. `;
    s += `Самый высокий рейтинг, ${num(top)}, у ${list(best)}. `;
    const keys = new Set(rows.flatMap(([, p]) => p.features));
    let told = 0;
    for (const k of keys) {
      const own = rows.filter(([, p]) => p.features.includes(k));
      if (own.length === rows.length || !FEATURES[k].noun || told === 3) continue;
      told++;
      const rest = rows.filter((x) => !own.includes(x));
      s += `${FEATURES[k].noun}: ${rest.length < own.length ? 'у всех, кроме' : 'только у'} ${list((rest.length < own.length ? rest : own).map(([i]) => ORD_GEN[i + 1]))}. `;
    }
    return s + this.compareSizes(ids);
  }

  compareSizes(ids) {
    const all = ids.map((i) => this.results[i]);
    if (!all.every((p) => p.sizes)) return '';
    if (this.filters.size) return ids.length === 2 ? 'Оба доступны в вашем размере.' : 'Все доступны в вашем размере.';
    return ids.map((i) => `У ${ORD_GEN[i + 1]} ${low(sizeRange(this.results[i]))}.`).join(' ');
  }

  // ---- choosing and the cart

  // `direct`: "добавь в корзину" is already an instruction, so it needs no extra "да".
  select(p, at, direct = false) {
    if (!p.ordinals.length && Object.keys(p.filters).length && !p.thisOne) {
      const { size, category, ...f } = p.filters;
      const fit = this.results.map((x, i) => [x, i]).filter(([x]) => (!f.color || x.color === f.color)
        && (f.maxPrice == null || x.price <= f.maxPrice)
        && Object.entries(f.features || {}).every(([k, v]) => x.features.includes(k) === v));
      if (fit.length > 1 && !fit.some(([, i]) => i === at)) return `Подходят несколько вариантов: ${list(fit.map(([, i]) => ORD[i + 1]))}. Назовите номер.`;
      if (!fit.length) return 'В списке нет варианта с таким условием. Назовите номер варианта.';
      if (fit.length === 1) at = fit[0][1];
    }
    this.index = at;
    const x = this.current;
    const want = p.filters.size || this.filters.size;
    if (x.sizes && !want) {
      this.pending = { type: 'size', direct };
      return `Вы выбираете: ${x.voice}. Какой размер нужен? ${this.sizes(x)}`;
    }
    return this.pickSize({ type: 'size', direct }, want);
  }

  pickSize(pend, want) {
    const x = this.current;
    const size = x.sizes ? sizeOf(x, want) : null;
    if (x.sizes && !size) {
      this.pending = pend;
      return `Размера ${want} нет. ${this.sizes(x)} Какой размер выбрать?`;
    }
    if (pend.direct) return this.addToCart(size);
    this.pending = { type: 'confirm', size };
    const again = x.votes < 100 || x.rating < 4.5 ? ` Обратите внимание: ${low(rated(x))}, жалуются, что ${x.bad}.` : '';
    return `Проверьте выбор: ${summary(x, size)}${size ? ` ${x.sizeTip}` : ''}${again} Добавить в корзину? Скажите «да» или «нет».`;
  }

  addToCart(size) {
    const x = this.current;
    this.pending = null;
    const same = this.cart.some((c) => c.product === x && c.size?.label === size?.label);
    if (!same) this.cart.push({ product: x, size });
    const done = `${same ? 'Этот товар уже в корзине' : 'Готово, добавил в корзину'}: ${x.voice}, ${rub(x.price)}${size ? `, размер ${sizeText(size)}` : ''}. `;
    if (!this.pickup && !this.noPlace) return done + this.askArea();
    this.screen = 'cart';
    return `${done}${this.sum()}${this.pickup ? ` Забрать можно здесь: ${this.pickup.address}.` : ''} Найти что-то ещё или оформить заказ?`;
  }

  get total() { return this.cart.reduce((a, c) => a + c.product.price, 0); }

  sum() { return `В корзине ${goods(this.cart.length)} на ${rub(this.total)}.`; }

  showCart() {
    this.screen = this.cart.length ? 'cart' : 'product';
    if (!this.cart.length) return `Корзина пуста. ${this.current ? 'Скажите «добавь в корзину», когда выберете товар.' : 'Скажите, что найти.'}`;
    const items = this.cart.map((c, i) => `${cap(ORD[i + 1])} — ${c.product.voice}${c.size ? `, размер ${sizeText(c.size)}` : ''}, ${rub(c.product.price)}.`).join(' ');
    return `${this.sum()} ${items} ${this.pickup ? `Пункт выдачи: ${this.pickup.address}.` : 'Пункт выдачи не выбран.'} Можно сказать: убери первый, ${this.pickup ? 'другой пункт' : 'выбери пункт выдачи'} или оформить заказ.`;
  }

  removeFromCart(p) {
    if (!this.cart.length) return this.showCart();
    this.screen = 'cart';
    const n = p.ordinals[0];
    let i = n ? (n === -1 ? this.cart.length : n) - 1 : -1;
    if (!n) {
      const fits = this.cart.map((c, k) => [c.product, k]).filter(([x]) => (p.filters.category ? x.category === p.filters.category : true));
      const now = fits.find(([x]) => !p.filters.category && x === this.current);
      if (fits.length === 1 || now) i = (now || fits[0])[1];
      else if (fits.length > 1) return `Какой товар убрать? ${fits.map(([x, k]) => `${cap(ORD[k + 1])} — ${x.voice}`).join('. ')}. Скажите, например: убери первый из корзины.`;
    }
    const [gone] = i >= 0 && i < this.cart.length ? this.cart.splice(i, 1) : [];
    if (!gone) return `Такого товара в корзине нет. ${this.sum()}`;
    if (!this.cart.length) this.screen = 'product';
    return `Убрал из корзины: ${gone.product.voice}. ${this.cart.length ? this.sum() : 'Корзина пуста.'}`;
  }

  // An outside site can neither fill the shopper's Wildberries cart nor pay, so the last step is theirs.
  checkout() {
    if (!this.cart.length) return this.showCart();
    if (!this.pickup && !this.noPlace) return `Сначала выберем пункт выдачи. ${this.askArea()}`;
    this.screen = 'cart';
    const one = this.cart.length === 1;
    const size = one && this.cart[0].size ? `выберите размер ${sizeText(this.cart[0].size)} и ` : '';
    return {
      say: `${this.sum()} Заказ и оплата проходят на самом Wildberries, за вас я их сделать не могу. `
        + `${one ? 'Нажмите кнопку «Открыть на Wildberries», она сейчас выбрана на экране. Там' : 'У каждого товара на экране есть кнопка «Открыть на Wildberries», первая сейчас выбрана. На странице товара'} ${size}нажмите «Добавить в корзину». `
        + `При оформлении ${this.pickup ? `укажите пункт: ${this.pickup.address}` : 'выберите пункт выдачи'}. Цены я записал ${READ_ON}, перед оплатой проверьте их.`,
      focus: 'link',
    };
  }

  // ---- pickup point

  askArea() {
    this.noPlace = false;
    this.pending = { type: 'area' }; this.screen = 'pickup';
    return `${this.pickup ? `Сейчас выбран пункт: ${this.pickup.address}. ` : ''}Где удобно забрать заказ? Назовите ближайшую станцию метро в Москве: ${AREAS}.`;
  }

  placeLater() {
    this.pending = null; this.screen = this.cart.length ? 'cart' : 'product';
    this.noPlace = true;
    return `Хорошо, пункт можно выбрать и на Wildberries.${this.cart.length ? ' Скажите «оформить заказ» или найдите что-то ещё.' : ''}`;
  }

  askPlace() {
    return this.pending.type === 'area' ? `Назовите станцию: ${AREAS}.` : this.readPoints(this.pending.station);
  }

  readPoints(station) {
    this.pending = { type: 'point', station }; this.screen = 'pickup';
    const n = station.points.length;
    return `У метро ${station.metro} ${COUNT[n]} ${plural(n, 'пункт', 'пункта', 'пунктов')}. `
      + station.points.map((x, i) => `${cap(ORD[i + 1])}: ${x.address}, рейтинг ${num(x.rating)}, ${hours(x)}.`).join(' ') + ' Какой выбрать?';
  }

  // Answers to "which station" and "which point". Returns null when the phrase is about something else.
  place(guesses) {
    const type = this.pending?.type;
    const open = type === 'area' || type === 'point';
    for (const g of guesses) {
      if (!open && g.intent !== 'pickup' || open && (g.filters.category || ['stop', 'repeat', 'cartShow', 'cartRemove', 'help'].includes(g.intent))) continue;
      const text = normalize(g.raw);
      if (open && / (?:потом|позже|позднее|не знаю|не сейчас|без пункта)/.test(` ${text}`)) return this.placeLater();
      if (type === 'point') {
        const { station } = this.pending;
        const n = g.ordinals[0];
        const x = findPoint(station, text) || (n ? station.points.at(n === -1 ? -1 : n - 1) : / (?:любо|ближ)/.test(` ${text}`) ? station.points[0] : null);
        if (x) return this.setPoint(station, x);
        if (n) return `Такого номера нет. ${this.readPoints(station)}`;
      }
      const station = findStation(text);
      if (station) return this.readPoints(station);
    }
    return null;
  }

  setPoint(station, x) {
    this.pickup = { ...x, metro: station.metro };
    this.pending = null;
    this.screen = this.cart.length ? 'cart' : 'pickup';
    return `Пункт выбран: ${x.address}, метро ${station.metro}. Работает ежедневно ${hours(x)}, ${x.rooms} ${plural(x.rooms, 'примерочная', 'примерочные', 'примерочных')}. Как пройти. ${x.way} `
      + (this.cart.length ? `${this.sum()} Скажите «оформить заказ» или найдите что-то ещё.` : 'Что найти?');
  }

  // ---- answers to yes / no

  accept(pend) {
    this.pending = null;
    if (pend.type === 'relax') { this.show(pend.filters, pend.found); return `${this.found()} ${this.announce()}`; }
    if (pend.type === 'size') { this.pending = pend; return `Назовите размер. ${this.sizes(this.current)}`; }
    if (pend.type === 'clear') { this.cart = []; this.screen = 'product'; return 'Корзина пуста. Что найти?'; }
    return this.addToCart(pend.size);
  }

  decline(pend) {
    this.pending = null;
    if (pend.type === 'relax') return this.current ? `Хорошо, остаёмся на прежнем списке. ${this.where()}` : 'Хорошо. Скажите новый запрос.';
    if (pend.type === 'clear') return `Хорошо, ничего не убираю. ${this.sum()}`;
    return `Хорошо, не добавляю. ${this.where()} Что сделать дальше?`;
  }
}

// ---- wording

export const votes = (n) => (n >= 1000 ? `больше ${rubless(Math.floor(n / 1000))} оценок` : `${n} ${plural(n, 'оценка', 'оценки', 'оценок')}`);
const rubless = (k) => (k === 1 ? 'тысячи' : `${k} тысяч`);
const rated = (p) => `Рейтинг ${num(p.rating)}, ${p.votes < 100 ? 'всего ' : ''}${votes(p.votes)}${p.rating < 4.5 ? ', есть заметные жалобы' : ''}`;
const hours = (x) => `с ${x.hours[0]} до ${x.hours[1]}`;
export const sizeText = ({ label, nums }) => (String(nums[0]) === label ? label : `${nums.join('–')}, на сайте ${label}`);
const summary = (x, size) => `${x.voice}. Цена ${rub(x.price)}. ${rated(x)}.${size ? ` Размер ${sizeText(size)}.` : ''}`;
export function sizeRange(p) {
  const n = [...new Set(Object.values(p.sizes).flat())].sort((a, b) => a - b);
  const solid = n.length > 3 && n.every((x, i) => !i || x - n[i - 1] === 2);
  return `Размеры ${solid ? `с ${n[0]} по ${n.at(-1)}` : list(n.map(String))}`;
}
const sorted = (items, by) => [...items].sort({
  cheap: (a, b) => a.price - b.price, popular: (a, b) => b.votes - a.votes, rating: (a, b) => b.rating - a.rating || b.votes - a.votes,
}[by]);
const order = (p) => (p.cheapFirst ? 'cheap' : p.sort || null);

export function featureCond(k, wanted = true) {
  const f = FEATURES[k];
  return wanted ? f.cond : `без функции «${f.chip}»`.replace('без функции «капюшон»', 'без капюшона').replace('без функции «карманы на молнии»', 'без карманов на молнии');
}

export function conditionList(f) {
  const a = [];
  if (f.category) a.push(CATEGORIES[f.category]);
  if (f.color) a.push(`цвет ${COLORS[f.color]}`);
  if (f.notColor) a.push(`любой цвет, кроме цвета «${COLORS[f.notColor]}»`);
  for (const [k, v] of Object.entries(f.features || {})) a.push(featureCond(k, v));
  if (f.minPrice != null && f.maxPrice != null) a.push(`цена от ${rubGen(f.minPrice)} до ${rubGen(f.maxPrice)}`);
  else if (f.maxPrice != null) a.push(`цена до ${rubGen(f.maxPrice)}`);
  else if (f.minPrice != null) a.push(`цена от ${rubGen(f.minPrice)}`);
  if (f.size) a.push(`размер ${f.size}`);
  if (f.minRating) a.push(`рейтинг от ${num(f.minRating)}`);
  return a;
}
const conditions = (f) => conditionList(f).join(', ');
const weight = (g) => g >= 1000 ? `${String(g / 1000).replace('.', ',')} килограмма` : `${g} ${plural(g, 'грамм', 'грамма', 'граммов')}`;
