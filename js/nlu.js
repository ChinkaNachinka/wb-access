// Russian command understanding: text in, { intent, filters, ordinals, ... } out. No network.
// `\b` does not work with Cyrillic, so the text is padded with spaces and patterns start with one.

const UNITS = {
  0: 'ноль нуля', 1: 'один одна одно одного одной одну', 2: 'два две двух', 3: 'три трех', 4: 'четыре четырех',
  5: 'пять пяти', 6: 'шесть шести', 7: 'семь семи', 8: 'восемь восьми', 9: 'девять девяти',
  10: 'десять десяти', 11: 'одиннадцать одиннадцати', 12: 'двенадцать двенадцати', 13: 'тринадцать тринадцати',
  14: 'четырнадцать четырнадцати', 15: 'пятнадцать пятнадцати', 16: 'шестнадцать шестнадцати',
  17: 'семнадцать семнадцати', 18: 'восемнадцать восемнадцати', 19: 'девятнадцать девятнадцати',
};
const TENS = {
  20: 'двадцать двадцати', 30: 'тридцать тридцати', 40: 'сорок сорока сороковой', 50: 'пятьдесят пятидесяти пятидесятый',
  60: 'шестьдесят шестидесяти', 70: 'семьдесят семидесяти', 80: 'восемьдесят восьмидесяти', 90: 'девяносто девяноста',
};
const HUNDREDS = {
  100: 'сто ста', 200: 'двести двухсот', 300: 'триста трехсот', 400: 'четыреста четырехсот', 500: 'пятьсот пятисот',
  600: 'шестьсот шестисот', 700: 'семьсот семисот', 800: 'восемьсот восьмисот', 900: 'девятьсот девятисот',
};
const NUM = new Map();
for (const [table, rank] of [[UNITS, 1], [TENS, 2], [HUNDREDS, 3]]) {
  for (const [n, words] of Object.entries(table)) for (const w of words.split(' ')) NUM.set(w, [+n, rank]);
}
// "сорок восьмой размер": an ordinal unit counts only after a ten.
const ORD_UNIT = [[2, 'втор'], [4, 'четверт'], [6, 'шест'], [8, 'восьм']];

export function wordsToNumbers(text) {
  const out = [];
  let cur = null; // { total, group, rank }
  const flush = () => { if (cur) { out.push(String(cur.total + cur.group)); cur = null; } };
  for (const w of text.split(' ')) {
    if (w === 'полторы') { flush(); cur = { total: 0, group: 1.5, rank: 1 }; continue; }
    if (/^(тысяч[аиу]?|тыс|к)$/.test(w) && (cur || w !== 'к')) {
      if (cur && cur.total === 0) cur = { total: cur.group * 1000, group: 0, rank: 4 };
      else { flush(); cur = { total: 1000, group: 0, rank: 4 }; }
      continue;
    }
    if (/^\d+$/.test(w)) { 
      if (cur && cur.rank === 4 && +w < 1000 && +w >= 100) { cur.group = +w; cur.rank = 1; continue; }
      flush(); cur = { total: 0, group: +w, rank: 0 }; continue;
    }
    const hit = NUM.get(w);
    if (hit) {
      if (cur && cur.rank > hit[1] && !(hit[0] >= 10 && hit[0] < 20 && cur.rank === 2)) { cur.group += hit[0]; cur.rank = hit[1]; }
      else { flush(); cur = { total: 0, group: hit[0], rank: hit[1] }; }
      continue;
    }
    if (cur && cur.rank === 2) {
      const ord = ORD_UNIT.find(([, s]) => w.startsWith(s) && /(ой|ый|ого|ом|ым)$/.test(w));
      if (ord) { cur.group += ord[0]; cur.rank = 1; continue; }
    }
    flush();
    out.push(w);
  }
  flush();
  return out.join(' ');
}

export function normalize(raw) {
  let t = ` ${String(raw).toLowerCase()} `.replace(/ё/g, 'е').replace(/₽/g, ' рублей ');
  t = t.replace(/(\d)[\s\u00a0.,](?=\d{3}(?!\d))/g, '$1');
  t = t.replace(/(\d)\s*-?\s*(й|ой|ый|го|ого|м)(?=\s)/g, '$1').replace(/(\d)([а-яa-z])/g, '$1 $2');
  t = t.replace(/[^а-яa-z0-9]+/g, ' ').trim();
  t = t.replace(/(\S+) с половиной (тысяч\S*|тыс)/g, '$1 $2 500');
  return wordsToNumbers(t);
}

const ADJ = '(?:ый|ий|ой|ая|яя|ую|юю|ое|ее|ые|ие|ых|их|ого|его|ому|ему|ым|им|ом|ем|ей|ою|енький|енькая|енькую)';
const COLOR_RX = {
  black: ` (?:черн|чорн)${ADJ} `, blue: ` (?:темно ?)?(?:син|голуб)${ADJ} `, grey: ` (?:светло ?)?сер${ADJ} `, white: ` бел${ADJ} `,
  green: ` (?:темно ?)?зелен${ADJ} | хаки `, red: ` (?:красн|бордов)${ADJ} `, brown: ` (?:коричнев|бежев)${ADJ} `, pink: ` розов${ADJ} `,
  yellow: ` желт${ADJ} `, purple: ` фиолетов${ADJ} `, orange: ` оранжев${ADJ} `,
};
const CATEGORY_RX = [
  ['jacket', ' (?:куртк\\S*|курток|курточк\\S*|курта|пуховик\\S*|парк[ауи]|парок)'],
  ['headphones', ' (?:наушник\\S*|гарнитур\\S*|науш)'],
  ['backpack', ' (?:рюкзак\\S*|рюгзак\\S*|ранец|ранц\\S*|портфел\\S*)'],
  ['clothes', ' (?:одежд\\S*)'],
];
// Order matters: "беспроводные" is tested before "проводные".
const FEATURE_RX = [
  ['hood', ' капюшон\\S*'],
  ['winter', ` (?:зимн${ADJ}|теплее|потеплее|тепл${ADJ}|на зиму|для зимы)`],
  ['long', ` (?:удлинен\\S*|длинн${ADJ}|длиннее|подлиннее)`],
  ['light', ` (?:легк${ADJ}|облегчен\\S*|полегче|легче)`],
  ['waterproof', ' (?:непромока\\S*|не промока\\S*|водонепрониц\\S*|водоотталк\\S*|водостойк\\S*|влагостойк\\S*|от дождя|защит\\S* от (?:дождя|воды|влаги))'],
  ['wireless', ' (?:беспровод\\S*|без провод\\S*|блютуз\\S*|bluetooth)'],
  ['wired', ' (?:проводн\\S*|с провод\\S*)'],
  ['anc', ' (?:шумоподав\\S*|шумодав\\S*|шумоизоляц\\S*)'],
  ['overEar', ' (?:накладн\\S*|полноразмерн\\S*|больши\\S* наушник\\S*)'],
  ['inEar', ' (?:вкладыш\\S*|вакуумн\\S*|внутриканальн\\S*|затычк\\S*)'],
  ['laptop', ' (?:ноутбук\\S*|ноут\\S*|компьютер\\S*)'],
  ['tactile', ' (?:выпукл\\S* кнопк\\S*|кнопк\\S* на ощупь|тактильн\\S*)'],
  ['travel', ' (?:поход\\S*|туристич\\S*|путешеств\\S*|поезд\\S*|дорожн\\S*|больш\\S* рюкзак\\S*|вместительн\\S*)'],
  ['city', ' (?:городск\\S*|для города|для школы|в школу|для работы|на работу)'],
  ['mic', ' (?:микрофон\\S*)'],
  ['usb', ' (?:usb|юсб|ю эс би)\\S*'],
  ['shoes', ' (?:для|под) (?:обув|кроссов)\\S*'],
  ['zipPockets', ' карман\\S* на молни\\S*'],
];
const FILLER = /^(найд\S*|наид\S*|найт\S*|ищ[уи]\S*|поищ\S*|искать|подбер\S*|подобр\S*|покаж\S*|хо(чу|чется|тел\S*)|нуж\S*|купить|куплю|мне|нам|я|ты|для|себя|мужа|жены|сына|дочки|мужск\S*|женск\S*|мужчин\S*|женщин\S*|пожалуйста|а|и|или|в|на|с|со|по|из|за|до|от|не|есть|ли|что|чтобы|был\S*|нибудь|то|какие|какую|какой|какая|как\S*|только|еще|вариант\S*|товар\S*|рубл\S*|руб|р|размер\S*|цен\S*|стоимост\S*|бюджет\S*|тысяч\S*|дешев\S*|дорог\S*|дороже|недорог\S*|максимум|минимум|более|больше|меньше|чем|около|примерно|районе|где|пределах|давай\S*|можно|можешь|ну|эй|привет|здравствуй\S*|хорош\S*|красив\S*|удобн\S*|качествен\S*|обычн\S*|электрическ\S*|вертикальн\S*|городск\S*|туристическ\S*|спортивн\S*|помоги\S*|сначала|самы\S*|цвет\S*|любо\S*|мо[йя]|отзыв\S*|рейтинг\S*|популярн\S*|все|этого|выб\S*|\d+)$/;

const ORDINALS = [
  [1, ' перв(?:ый|ого|ому|ым|ом|ая|ую|ой|ое)'], [2, ' втор(?:ой|ого|ому|ым|ом|ая|ую|ое)'],
  [3, ' трет(?:ий|ьего|ьему|ьим|ьем|ья|ью|ьей|ье)'], [4, ' четверт(?:ый|ого|ому|ым|ом|ая|ую|ой|ое)'],
  [5, ' пят(?:ый|ого|ому|ым|ом|ая|ую|ой|ое)'],
];

const has = (t, rx) => new RegExp(rx).test(t);

function readOrdinals(t) {
  const found = [];
  for (const [n, rx] of ORDINALS) {
    const i = t.search(new RegExp(rx + ' '));
    if (i >= 0) found.push([i, n]);
  }
  for (const m of t.matchAll(/ (?:номер|вариант|товар)(?:а|ы)? (\d)(?: и (\d))?(?= )/g)) {
    found.push([m.index, +m[1]]);
    if (m[2]) found.push([m.index + 1, +m[2]]);
  }
  if (has(t, ' последн')) found.push([t.indexOf(' последн'), -1]);
  return [...new Set(found.sort((a, b) => a[0] - b[0]).map((x) => x[1]))];
}

// "до четырёх" in a shopping dialog means thousands.
const money = (n) => (n > 0 && n <= 20 ? n * 1000 : n);
const isMoney = (n) => n <= 20 || n >= 100;

function readPrice(t, f) {
  let m = t.match(/ (?:от|между) (\d+)(?: рублей| рубля)? (?:до|и) (\d{3,}(?!\d)|\d+(?!\d| (?:литр|дюйм|размер|час)))/);
  if (m && isMoney(+m[2]) && +m[2] !== 0) {
    f.maxPrice = money(+m[2]);
    f.minPrice = +m[1] <= 20 && f.maxPrice >= 1000 ? +m[1] * 1000 : +m[1];
    return t.replace(m[0], ' ');
  }
  m = t.match(/ (?:около|примерно|в районе|где то|приблизительно)(?: за)? (\d{3,}(?!\d)|\d+(?!\d| (?:литр|дюйм|размер|час)))/);
  if (m && isMoney(+m[1])) {
    f.minPrice = Math.round(money(+m[1]) * 0.8); f.maxPrice = Math.round(money(+m[1]) * 1.2);
    return t.replace(m[0], ' ');
  }
  m = t.match(/ (?:до|не дороже|дешевле|не больше|не более|максимум|в пределах|меньше|ниже|бюджет|уложиться(?: бы)? в|за|недороже|хватает только на)(?: чем)?(?: за)?(?: цены| суммы| в)? (\d{3,}(?!\d)|\d+(?!\d| (?:литр|дюйм|размер|час)))/);
  if (m && isMoney(+m[1])) { f.maxPrice = money(+m[1]); t = t.replace(m[0], ' '); }
  m = t.match(/ (?:от|дороже|не дешевле|больше|выше|минимум|свыше)(?: чем)?(?: за)? (\d{3,}(?!\d)|\d+(?!\d| (?:литр|дюйм|размер|час)))/);
  if (m && isMoney(+m[1])) { f.minPrice = money(+m[1]); t = t.replace(m[0], ' '); }
  if (f.maxPrice == null && f.minPrice == null) {
    // An amount without a preposition is a budget: "четыре тысячи максимум", "у меня три тысячи".
    m = t.match(/ (\d{3,6})(?= )/);
    if (m) { f.maxPrice = +m[1]; t = t.replace(m[0], ' '); }
  }
  return t;
}

// "рейтинг выше 4,7", "с хорошими отзывами". Returns the text without the phrase, so 4 is not read as a price.
function readRating(t, f) {
  const m = t.match(/ (?:с )?(?:рейтинг\S*|оценк\S*) (?:от|выше|не ниже|не меньше|больше|минимум)? ?([345])(?: и)?(?: (\d|с половиной)(?= ))?/)
    || t.match(/ (?:от|выше|не ниже|не меньше|больше|минимум) ([345])(?: и)?(?: (\d|с половиной))? (?:звезд|балл)\S*/);
  if (m) { f.minRating = +m[1] + (m[2] === 'с половиной' ? 0.5 : +(m[2] || 0) / 10); return t.replace(m[0], ' '); }
  const good = t.match(/ (?:с (?:хорош|высок|отличн)\S* (?:отзыв|рейтинг|оценк)\S*|без плох\S* отзыв\S*|(?:хорош|высок)\S* (?:отзыв|рейтинг|оценк)\S*)/);
  if (good) { f.minRating = 4.7; return t.replace(good[0], ' '); }
  return t;
}

const LETTER_SIZES = [['3XL', '3 xl|3 икс эль'], ['XXL', 'xxl|2 икс эль|икс икс эль|2 xl'], ['XL', 'xl|икс эль|икс л'], ['S', 's|эс|эска|эски|эску'], ['M', 'm|эм|эмка|эмку|м'], ['L', 'l|эль|элька|эльку|л']];

function readSize(t) {
  let m = t.match(/ размер(?:а|ом|е)? (?:на )?(\d{2})(?= )/) || t.match(/ (\d{2}) размер/);
  if (m) return +m[1];
  m = t.match(/ (4[0-9]|5[0-9]|6[0-2])(?= )(?! (?:литр|дюйм|час|руб|грамм))/);
  if (m) return +m[1];
  m = t.match(/ размер (?:(\d) )?(x{0,2}[sl]|m)(?= )/);
  if (m) return (m[1] ? `${m[1]}X` : '') + m[2].toUpperCase().replace(m[1] ? /^X/ : /^$/, '');
  for (const [n, rx] of LETTER_SIZES) if (has(t, ` размер(?:а)? (?:${rx}) | (?:${rx}) размер|^ (?:${rx}) $`)) return n;
  return null;
}

export function parse(raw) {
  const text = normalize(raw);
  const t = ` ${text} `;
  const words = text ? text.split(' ') : [];
  const r = { raw, text, intent: 'unknown', filters: {}, remove: [], dropFeatures: [], ordinals: readOrdinals(t), findVerb: false };
  if (!text) return { ...r, intent: 'empty' };

  // --- parameters
  const f = {};
  const features = {};
  const rest = readPrice(readRating(t, f), f);
  const size = readSize(rest);
  if (size) f.size = size;
  for (const [id, rx] of Object.entries(COLOR_RX)) if (has(t, rx)) { f.color = id; break; }
  for (const [id, rx] of CATEGORY_RX) if (has(t, rx)) { f.category = id; break; }
  // "не чёрную" excludes the colour
  if (f.color && has(t, ` (?:не|кроме)${COLOR_RX[f.color].split(' | ')[0].replace(/ $/, '')} `)) { f.notColor = f.color; delete f.color; }
  r.cheapFirst = has(t, ' (?:подешевле|недорог\\S*|дешев(?:ый|ая|ую|ые|ое)|бюджетн\\S*) ');
  let ft = t;
  for (const [id, rx] of FEATURE_RX) {
    if (id === 'long' && has(t, ' длинн\\S* провод')) continue;
    const re = new RegExp(rx);
    if (!re.test(ft)) continue;
    features[id] = !has(ft, ` (?:без|кроме|не) ?${rx}`) || id === 'waterproof' && !has(ft, ' без');
    if (id === 'wireless') features[id] = true;
    // "капюшон не нужен" excludes it, "убери капюшон" or "капюшон не важен" drops the condition.
    if (has(ft, `${rx} (?:мне )?не (?:нуж|надо|хоч)`) || has(ft, ` не (?:нуж\\S*|надо|хочу)${rx}`)) features[id] = false;
    if (has(ft, ` (?:убери|сними|отмени)(?: условие| фильтр)?(?: про| с| по)?${rx}`) || has(ft, `${rx} не ?(?:важ|обязат)`)) {
      delete features[id]; r.dropFeatures.push(id);
    }
    ft = ft.replace(re, ' ');
  }
  if (has(t, ' (?:любо\\S* цвет|цвет\\S* (?:любо|не важ|неваж)|(?:не важ|неваж)\\S* (?:какой )?цвет|убери цвет)')) { r.remove.push('color'); delete f.color; }
  if (has(t, ' (?:любо\\S* цен|цена (?:любая|не важ|неваж)|(?:не важ|неваж)\\S* (?:какая )?цена|(?:без|убери|сними) ограничени\\S*(?: по)? цен|убери (?:цену|бюджет))')) r.remove.push('price');
  if (has(t, ' (?:любо\\S* размер|размер\\S* (?:любо|не важ|неваж)|(?:не важ|неваж)\\S* (?:какой )?размер|убери размер)')) r.remove.push('size');
  if (has(t, ' (?:убери|сними|сбрось) (?:все )?фильтр')) r.remove.push('color', 'price', 'size', 'rating', 'features');
  if (has(t, ' (?:люб\\S* рейтинг|рейтинг (?:любой|не важ|неваж)|(?:убери|сними)(?: условие)?(?: про| по)? рейтинг)')) { r.remove.push('rating'); delete f.minRating; }
  if (has(t, ' (?:сам\\S* популярн\\S*|популярн\\S*|больше (?:всего )?(?:отзыв|оцен)\\S*)')) r.sort = 'popular';
  else if (has(t, ' (?:(?:сам\\S*|с) (?:лучш|высок)\\S* (?:рейтинг|отзыв|оценк)\\S*|лучш\\S* (?:по )?(?:рейтинг|отзыв|оценк)\\S*|(?:рейтинг|отзыв\\S*) (?:самый )?(?:лучше|выше) все)')) { r.sort = 'rating'; delete f.minRating; }
  r.women = has(t, ' (?:женск\\S*|для жены|для мамы|детск\\S*|для (?:сына|дочки|дочери|ребенка))');
  if (Object.keys(features).length) f.features = features;
  r.filters = f;

  const dropping = r.remove.length > 0 || r.dropFeatures.length > 0;
  const hasFilters = Object.keys(f).length > 0;
  r.findVerb = has(t, ' (?:найд|наид|найт|ищу|ищи|поищ|искать|подбер|подобр|хочу купить|хочу найти|нуж(?:ен|на|но|ны) )') && !has(t, ' не нуж');
  const short = words.length <= 4;
  const set = (intent) => ({ ...r, intent });

  // --- cart, pickup point, checkout
  const cart = has(t, ' корзин\\S*');
  const point = r.ordinals.length || f.category || has(t, ' (?:этот|эту|эти|это|его|ее|их) ');
  if (has(t, ' (?:очист\\S*|опустош\\S*|(?:убер|удал)\\S* все) ') && cart) return set('cartClear');
  if (has(t, ' (?:убер\\S*|удал\\S*|выкин\\S*|выложи\\S*|исключи)') && !dropping && (cart || point)) return { ...r, intent: 'cartRemove', inCart: cart };
  if (has(t, ' (?:в|на) корзин[ау]? ') && !has(t, ' (?:перей\\S*|зайди|загляни|открой|иди) в корзин') || has(t, ' (?:добав\\S*|полож\\S*) ') && point && !hasFilters) return { ...r, intent: 'cartAdd' };
  if (has(t, ' (?:оформ\\S* (?:заказ|корзин|покупк|все)\\S*|(?:к|перей\\S* к) (?:оплат|оформлен)\\S*|оплат\\S*|заказать все)')) return set('checkout');
  if (cart || /^(?:итого|сколько (?:всего|итого|все вместе)(?: стоит)?|общая сумма|что я (?:уже )?выбрал\S*|сколько с меня)$/.test(text)) return set('cartShow');
  if (has(t, ' (?:пункт\\S*|пвз|п в з|забрать|забирать|самовывоз\\S*|доставк\\S*|доставят|постамат\\S*|адрес\\S*)')) return set('pickup');
  if (has(t, ' (?:ссылк\\S*|(?:откр\\S*|перей\\S*|покажи|посмотреть|зайти) .*(?:вайлдбер\\S*|валдбер\\S*|вилдбер\\S*|wildberries|wb|вб|сайт\\S*)) ')) return set('openSite');

  // --- commands
  if (short && has(t, ' (?:стоп|хватит|замолчи|остановись|остановить|остановка|стой|тихо|достаточно|молчи|помолчи|закончить|выключись) ')) return set('stop');
  if (has(t, ' (?:отмени\\S* (?:последн|фильтр|услови)|верни\\S* (?:все )?как было|верни\\S* (?:к )?(?:прошл|предыдущ)\\S* (?:спис|поиск|запрос|результат))')) return set('undo');
  if (has(t, ' (?:что (?:у (?:вас|тебя) )?(?:вообще )?есть(?: у (?:вас|тебя))?|какие (?:у вас |есть )?(?:есть )?(?:товары|категории)|что (?:можно )?(?:купить|найти)|что ты продаешь|что в каталоге|каталог) ') && !f.category && !hasFilters) return set('catalog');
  if (has(t, ' (?:новый поиск|новы\\S* запрос|начать заново|начни заново|начнем заново|заново|с нуля|сброс\\S*|начать сначала|очисти\\S*|давай сначала|начн\\S* сначала|найди что\\S*(?: то| нибудь)? другое|ищем другое|другой поиск) ') && !dropping) {
    return f.category ? { ...r, intent: 'search', findVerb: true } : set('reset');
  }
  if (has(t, ' (?:повтор\\S*|еще раз|не расслышал\\S*|не услышал\\S*|не понял\\S*|что ты сказал\\S*|скажи снова|прочти снова) ') && !hasFilters && !has(t, ' цен')) return set('repeat');
  if (/^(что|а|как|чего|что что)$/.test(text)) return set('repeat');
  if (has(t, ' слишком медленн')) return set('faster');
  if (has(t, ' (?:слишком|очень) (?:быстр|скор)')) return set('slower');
  if (has(t, ' (?:по)?(?:громче|тише) ')) return set('volume');
  if (has(t, ' (?:говори|читай|озвучивай|рассказывай|речь|голос)\\S* .*(?:быстр|скор)|^ (?:по)?быстрее (?:пожалуйста )?$')) return set('faster');
  if (has(t, ' (?:говори|читай|озвучивай|рассказывай|речь|голос)\\S* .*(?:медлен)|^ (?:по)?медленн\\S* (?:пожалуйста )?$')) return set('slower');
  if (has(t, ' (?:помощь|справк\\S*|что ты умеешь|что умеешь|какие команды|список команд|что я могу|команды|как пользоваться|что (?:мне )?(?:можно )?(?:сказать|говорить)|помоги) ') && !f.category) return set('help');
  if (has(t, ' (?:сравни\\S*|сравнен\\S*|в чем разниц\\S*|чем (?:они )?отлича\\S*|какая разниц\\S*|разница между|чем отлич\\S*|что лучше|как(?:ой|ая|ие) (?:из них |вариант )?(?:лучше|теплее|легче|длиннее|дешевле|удобнее|вместительнее)|что (?:мне )?(?:лучше )?выбрать|что посовет\\S*|какие отличия|чем \\S+ (?:отлич|лучше)\\S*)')) {
    return { ...r, intent: 'compare', all: has(t, ' (?:все|всех|всё|их всех|три|3) '), withCurrent: has(t, ' (?:сравни\\S*|разниц\\S*) (?:его |ее |этот |это )?с ') };
  }
  if (has(t, ' не (?:нравится|подходит|то|эт(?:от|у|о)|устраива\\S*) ') && !hasFilters && !has(t, ' (?:цена|дорог)')) return set('dislike');
  if (r.sort && !hasFilters) return set('sort');
  if (!f.minRating && !dropping && has(t, ' (?:отзыв\\S*|что (?:\\S+ ){0,2}(?:пишут|говорят)|рейтинг\\S*|оцен(?:к|ок)\\S*|оценил\\S*|звезд\\S*|минус\\S*|недостат\\S*|плюсы|достоинств\\S*|жалоб\\S*|жалу\\S*|хвал\\S*|руга\\S*)')) {
    return { ...r, intent: 'askReviews', side: has(t, ' (?:плох\\S*|отрицательн\\S*|негативн\\S*|минус\\S*|недостат\\S*|жалоб\\S*|жалу\\S*|руга\\S*)') ? 'bad' : null };
  }
  if (has(t, ' (?:продав(?:ец|ц)\\S*|кто (?:его |ее |их |это )?продает|(?:какой|что за) (?:это )?(?:магазин|бренд)|какая (?:это )?(?:марка|фирма)|производител\\S*)')) return set('askSeller');
  const thisOne = has(t, ' (?:этот|эту|эти|это|его|ее|их|данн\\S*|текущ\\S*) ');
  if (has(t, ' (?:выбери\\S*|выбира\\S*|выбрал\\S*|выбрать|выбор|беру|берем|возьм\\S*|бери|оформи\\S*|оформля\\S*|остановлюсь на|остановимся на)')
    && (!f.category || r.ordinals.length || thisOne)) return { ...r, intent: 'select', thisOne };
  if (has(t, ' (?:купить|куплю|покупаю|закажи|заказать|заказыва\\S*|хочу|подходит|нравится|давай) ')
    && !f.category && (r.ordinals.length && !has(t, ' давай ') || thisOne || !hasFilters && short && !has(t, ' (?:хочу|давай) '))) return { ...r, intent: 'select', thisOne };

  // --- questions about the current item
  if (has(t, ' (?:сколько (?:он |она |они |это )?(?:стоит|стоят)|какая (?:у \\S+ )?цена|цена какая|почем|(?:повтори|назови|скажи) цену)') || /^(а )?(цена|сколько)$/.test(text)) return set('askPrice');
  if (!dropping && has(t, ' (?:какие (?:есть |у \\S+ (?:есть )?)?размеры|какой (?:это )?размер|размеры (?:какие|есть)|(?:есть ли )?мой размер)') || text === 'размеры') return set('askSizes');
  if (has(t, ' как(?:ой|ого|ие) (?:это |он |она |у \\S+ |есть )?цвет')) return set('askColor');
  if (has(t, ' (?:из чего|из какого|какой (?:это |у \\S+ )?материал|материал|какая (?:это )?ткань|состав) ')) return set('askMaterial');
  if (has(t, ' (?:сколько (?:он |она |они |это )?вес\\S*|какой (?:у \\S+ )?вес)')) return set('askWeight');
  if (has(t, ' (?:сколько (?:всего )?(?:вариант|товар|нашел|нашл)\\S*|какой (?:сейчас|это) (?:вариант|товар)|что (?:сейчас )?на экране|где я|какие фильтры)')) return set('where');
  const q = t.match(/ (?:есть ли|у \S+ есть|есть) (?:у \S+ )?(капюшон|карманы на молнии|микрофон|шумоподавление|отделение для (?:ноутбука|обуви)|выпуклые кнопки) /);
  if (q && !r.findVerb) return { ...r, intent: 'askFeature', feature: Object.keys(features)[0] };
  if (has(t, ' (?:опиш\\S*|описани\\S*|подробн\\S*|поподробн\\S*|что это за|фасон\\S*|какая длина|какой длины|какая она|какой он|какие они|расскаж\\S*|детал\\S*|как (?:он |она |они |это )?выгляд\\S*|характеристик\\S*|узнать больше|карман\\S*|застежк\\S*|озвуч\\S*)') && !features.zipPockets && !r.findVerb) return set('describe');

  // --- moving through results
  if (!f.category && !hasFilters && !dropping) {
    if (has(t, ' (?:сам\\S* дешев\\S*|сначала дешев\\S*|сам\\S* недорог\\S*|по цене)')) return set('sortCheap');
    if (has(t, ' (?:дешевле|подешевле|дешев\\S*|недорог\\S*|дорого|дороговато|бюджетн\\S*|слишком дорог\\S*|скидк\\S*)')) return set('cheaper');
    if (has(t, ' (?:дороже|подороже)')) return set('pricier');
  }
  if (has(t, ' (?:назад|предыдущ\\S*|прошл\\S*|вернись|вернуться|верни) ') && !r.ordinals.length) return set('prev');
  if (has(t, ' (?:следующ\\S*|дальше|далее|друг(?:ой|ие|ую|ая)|вперед|листай|еще вариант\\S*|еще что нибудь|что еще|пропусти\\S*|покажи еще|еще) ') && !hasFilters) return set('next');
  if (r.ordinals.length && !f.category && !hasFilters) return set('goto');

  // --- search and refinement
  if (dropping) return set('refine');
  if (!f.category) {
    const left = words.filter((w) => !FILLER.test(w) && !isKnown(w));
    if (r.findVerb && left.length) return { ...r, intent: 'absent', what: left.join(' ') };
    if (has(t, ' (?:плать|худи|худак|толстовк|кофт|свит|чайник|пылесос|бытов|юбк|брюк|джинс|штан|обув|ботин|кроссовк|сапог|туфл|шапк|шарф|перчат|футболк|рубашк|телефон|смартфон|телевизор|холодильник|утюг|микроволнов|сумк|часы|книг|игрушк|косметик|духи|миксер|блендер|фен )')) return { ...r, intent: 'absent' };
  }
  if (hasFilters) return set(r.findVerb ? 'search' : f.category ? 'searchOrRefine' : 'refine');
  if (r.findVerb) return set('askWhat');

  // --- yes / no
  if (has(t, '^ (?:да|ага|угу|все верно|все правильно|все так|конечно|подтвержда\\S*|верно|хорошо|ок|окей|давай|правильно|точно|хочу|можно|именно)(?: |$)')) return set('yes');
  if (has(t, '^ (?:нет|неа|не надо|не хочу|отмена|отмени|отменить|не нужно|не подходит|не нравится|передумал\\S*)(?: |$)')) return set('no');
  if (has(t, ' (?:спасибо|благодарю) ')) return set('thanks');
  if (has(t, ' (?:привет|здравствуй\\S*|добр\\S* (?:день|утро|вечер)) ')) return set('greet');
  return r;
}

function isKnown(w) {
  const p = ` ${w} `;
  return Object.values(COLOR_RX).some((rx) => has(p, rx)) || FEATURE_RX.some(([, rx]) => has(p, rx))
    || /^(провод\S*|защит\S*|дожд\S*|отделени\S*|карман\S*|молни\S*|звук\S*|сигнал\S*|кнопк\S*|темно|светло|литр\S*|зим\S*)$/.test(w);
}

// The speaker paused in the middle of a phrase: "найди мне…", "куртку до…".
export function isUnfinished(raw) {
  const t = normalize(raw);
  return / (?:до|от|с|со|без|и|или|на|для|не|за|в|размер|цвет|цвета|дороже|примерно|около|чтобы)$/.test(` ${t}`)
    || /^(?:а |ну |так )?(?:найди|найти|ищу|покажи|подбери|хочу|хотел\S*|мне|нужн\S*|нужен|я)(?: (?:бы|мне|нужн\S*|нужен|хочу|хотел\S*|ищу|купить|найти|пожалуйста))*$/.test(t);
}
