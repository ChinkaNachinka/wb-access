import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { Dialog } from '../js/dialog.js';
import { catalog, PRODUCTS, CATEGORIES, COLORS, FEATURES, linkTo, photoOf } from '../js/catalog.js';
import { STATIONS } from '../js/pickup.js';
import { art } from '../js/art.js';
import { isUnfinished } from '../js/nlu.js';
import { CASES } from './phrases.js';

const START = 'Найди мне чёрную зимнюю куртку до пяти тысяч рублей, размер сорок восемь';
async function talk(...phrases) {
  const d = new Dialog(catalog); let r;
  for (const p of phrases) r = await d.handle(p);
  return { d, r };
}

test('catalog: 15 real products in 3 categories, complete cards', () => {
  assert.equal(PRODUCTS.length, 15);
  for (const c of ['jacket', 'headphones', 'backpack']) assert.equal(PRODUCTS.filter((p) => p.category === c).length, 5);
  assert.equal(new Set(PRODUCTS.map((p) => p.id)).size, 15);
  for (const p of PRODUCTS) {
    for (const k of ['name', 'voice', 'price', 'colorName', 'material', 'fit', 'description', 'art', 'rating', 'votes', 'seller', 'sellerVoice', 'sellerRating', 'good', 'bad', 'minus']) assert.ok(p[k], `${p.id}.${k}`);
    assert.match(linkTo(p), /^https:\/\/www\.wildberries\.ru\/catalog\/\d+\/detail\.aspx$/);
    assert.ok(existsSync(new URL(`../${photoOf(p)}`, import.meta.url)), 'photo file');
    assert.ok(COLORS[p.color]); assert.ok(p.features.every((k) => FEATURES[k])); assert.ok(art(p.art));
    if (p.category === 'jacket') assert.ok(p.sizes && p.sizeTip);
  }
});

test('every product card and its reviews are spoken in full', async () => {
  for (const p of PRODUCTS) {
    const d = new Dialog(catalog);
    d.show({}, [p]);
    let { say } = await d.handle('опиши подробнее');
    for (const part of [p.description, p.colorName, p.material, p.fit, String(p.price)]) assert.ok(say.includes(part), `${p.id}: ${part}`);
    ({ say } = await d.handle('какие отзывы'));
    for (const part of [p.good, p.bad, p.sellerVoice, String(p.rating).replace('.', ',')]) assert.ok(say.includes(part), `${p.id}: ${part}`);
  }
});

test('Definition of Done scenario from the brief', async () => {
  const d = new Dialog(catalog);
  let r = await d.handle(START);
  assert.match(r.say, /^Я нашёл три подходящих варианта\. Первый — стёганая зимняя куртка Твоё за 2073 рубля\. Рейтинг 4,9, больше 5 тысяч оценок\. Размер 48 в наличии/);
  r = await d.handle('Опиши подробнее'); assert.match(r.say, /Капюшон на резинке/);
  r = await d.handle('Следующий'); assert.equal(r.view.current.id, 254026611);
  r = await d.handle('Сравни'); assert.match(r.say, /Рейтинг первого 4,9.*второго — 4,7/); assert.match(r.say, /Первый дешевле на 1776 рублей.*Оба доступны в вашем размере/);
  r = await d.handle('Только с капюшоном'); assert.equal(r.view.results.length, 3);
  r = await d.handle('Выбери второй'); assert.equal(r.view.pending, 'confirm'); assert.equal(r.view.cart.length, 0);
  for (const s of ['куртка Хоумис', '3849 рублей', 'на сайте L']) assert.ok(r.say.includes(s), s);
  r = await d.handle('Да'); assert.equal(r.view.cart[0].product.id, 254026611); assert.equal(r.view.cart[0].size.label, 'L');
  assert.match(r.say, /Где удобно забрать заказ\?/); assert.equal(r.view.screen, 'pickup');
  r = await d.handle('Сокол'); assert.match(r.say, /три пункта\. Первый: Ленинградский проспект, дом 78/);
  r = await d.handle('первый'); assert.equal(r.view.pickup.metro, 'Сокол'); assert.match(r.say, /Одна минута от метро/);
  r = await d.handle('оформить заказ'); assert.equal(r.focus, 'link'); assert.match(r.say, /проходят на самом Wildberries.*размер 46–48, на сайте L/);
});

test('context survives refinements and an empty refinement', async () => {
  const { d, r } = await talk(START, 'а до четырёх тысяч', 'только красные');
  assert.match(r.say, /нет/); assert.equal(d.results.length, 2); assert.equal(d.filters.maxPrice, 4000);
  await d.handle('да'); assert.ok(d.results.length > 0); assert.equal(d.filters.color, undefined);
});

test('size is asked when it was not given; a number or a letter answers', async () => {
  const { d, r } = await talk('найди синюю куртку', 'беру её'); assert.equal(r.view.pending, 'size'); assert.match(r.say, /Размеры с 44 по 56/);
  let x = await d.handle('шестьдесят'); assert.match(x.say, /Размера 60 нет/);
  x = await d.handle('эмка'); assert.equal(x.view.pending, 'confirm'); assert.match(x.say, /Размер 48, на сайте M/);
  x = await d.handle('да'); assert.equal(x.view.cart[0].size.label, 'M');
});

test('a chosen product can be declined and is never added without a yes', async () => {
  const { r } = await talk(START, 'выбери первый', 'нет'); assert.equal(r.view.cart.length, 0); assert.equal(r.view.results.length, 3);
});

test('low rating and few reviews are pointed out before the choice', async () => {
  const { r } = await talk('найди синие наушники', 'выбираю'); assert.equal(r.view.pending, 'confirm');
  assert.match(r.say, /рейтинг 4,2, всего 38 оценок, есть заметные жалобы, жалуются, что быстро ломаются/);
});

test('search by rating and sorting by it', async () => {
  let { d } = await talk('наушники с рейтингом выше 4,7'); assert.ok(d.results.length && d.results.every((p) => p.rating >= 4.7));
  ({ d } = await talk('найди рюкзак', 'сначала с лучшим рейтингом')); assert.equal(d.results[0].rating, 5);
  ({ d } = await talk('найди самые популярные наушники')); assert.equal(d.results[0].votes, 135031);
  ({ d } = await talk('найди рюкзак', 'только с хорошими отзывами', 'любой рейтинг')); assert.equal(d.filters.minRating, undefined);
});

test('cart: direct add, several items, total, removing, clearing', async () => {
  const { d, r } = await talk('найди рюкзак', 'добавь второй в корзину', 'потом', 'найди наушники', 'добавь в корзину', 'потом');
  assert.equal(r.view.cart.length, 2); assert.equal(r.view.total, 2217 + 1546);
  let x = await d.handle('что в корзине'); assert.match(x.say, /2 товара на 3763 рубля/); assert.equal(x.view.screen, 'cart');
  x = await d.handle('убери рюкзак'); assert.equal(x.view.cart.length, 1); assert.equal(x.view.cart[0].product.category, 'headphones');
  x = await d.handle('убери пятый из корзины'); assert.equal(x.view.cart.length, 1);
  x = await d.handle('очисти корзину'); assert.equal(x.view.cart.length, 1); x = await d.handle('да'); assert.equal(x.view.cart.length, 0);
  x = await d.handle('оформить заказ'); assert.match(x.say, /Корзина пуста/);
});

test('with something in the cart "заказать" means checkout', async () => {
  const { r } = await talk('найди рюкзак', 'добавь в корзину', 'сокол', 'первый', 'как заказать'); assert.equal(r.focus, 'link');
});

test('the cart and the pickup point survive a new search and a reload', async () => {
  const { d } = await talk('найди рюкзак', 'добавь в корзину', 'люблино', 'второй', 'новый поиск');
  assert.equal(d.cart.length, 1);
  const again = new Dialog(catalog); again.restore(JSON.parse(JSON.stringify(d.save())));
  assert.deepEqual(again.view.cart, d.view.cart); assert.equal(again.pickup.address, 'Совхозная улица, дом 10А');
  again.restore({ cart: [[1, null]], pickup: ['Нет', 'такого'] }); assert.equal(again.cart.length, 0); assert.equal(again.pickup, null);
});

test('pickup: every station and street is understood, unknown ones are explained', async () => {
  const said = { 'китай-город': 'Китай-город', 'метро вднх': 'ВДНХ', 'на соколе': 'Сокол', 'юго-западная': 'Юго-Западная', 'щёлковская': 'Щёлковская', 'возле люблино': 'Люблино' };
  for (const [phrase, metro] of Object.entries(said)) { const { d } = await talk('пункт выдачи', phrase); assert.equal(d.pending?.station?.metro, metro, phrase); }
  for (const s of STATIONS) for (const [i, x] of s.points.entries()) {
    const { r } = await talk(`пункт выдачи метро ${s.metro}`, `номер ${i + 1}`); assert.equal(r.view.pickup.address, x.address);
    const byStreet = (await talk('пункт выдачи', s.metro, x.address)).r; assert.equal(byStreet.view.pickup?.address, x.address);
  }
  let { d, r } = await talk('пункт выдачи', 'таганская'); assert.match(r.say, /Такой станции в списке нет/); assert.equal(r.view.pending, 'area');
  ({ r } = await talk('найди рюкзак', 'добавь в корзину', 'я в другом городе', 'потом', 'оформить заказ')); assert.match(r.say, /При оформлении выберите пункт выдачи/);
  r = await d.handle('найди рюкзак'); assert.equal(r.view.pending, null); assert.equal(r.view.results.length, 5);
});

test('repeat, reset, stop', async () => {
  let { d, r } = await talk(START); const said = r.say;
  assert.equal((await d.handle('стоп')).effect, 'stop');
  assert.equal((await d.handle('повтори')).say, said);
  r = await d.handle('новый поиск'); assert.equal(r.view.results.length, 0); assert.deepEqual(r.view.filters, {});
});

test('second recognition guess is used when the first makes no sense', async () => {
  const { r } = await talk(['найди гулку', 'найди куртку']); assert.equal(r.view.results.length, 5);
});

test('comparison names the right colours', async () => {
  const { r } = await talk('найди куртку', 'сравни второй и пятый');
  assert.match(r.say, /Цвет второго — чёрный, пятого — тёмно-синий/);
});

test('no command crashes or answers with nothing, with or without results', async () => {
  for (const start of [[], ...Object.values(CATEGORIES).map((c) => [`покажи ${c}`])]) for (const [text] of CASES) {
    const { r } = await talk(...start, text);
    assert.ok(r.say && !/undefined|null|NaN/.test(r.say), `${start} > ${text}: ${r.say}`);
  }
});

test('undo returns the previous list and position', async () => {
  const { d, r } = await talk(START, 'следующий', 'только с капюшоном', 'верни как было');
  assert.equal(d.results.length, 3); assert.equal(d.index, 1); assert.match(r.say, /^Вернул прошлый список/);
});

test('"убери капюшон" drops the condition, "капюшон не нужен" excludes it', async () => {
  let { d } = await talk(START, 'только с капюшоном', 'убери капюшон'); assert.equal(d.results.length, 3);
  ({ d } = await talk('найди куртку', 'капюшон не нужен')); assert.deepEqual(d.results.map((x) => x.id), [1283570391]);
});

test('disliking a product moves on and never selects it', async () => {
  const { r } = await talk(START, 'не нравится'); assert.equal(r.view.index, 1); assert.equal(r.view.pending, null);
});

test('prompts get shorter with use', async () => {
  const { r } = await talk('найди куртку', 'следующий', 'следующий', 'назад'); assert.match(r.say, /Подробнее или дальше\?$/);
});

test('catalog overview', async () => {
  const { r } = await talk('что у вас есть'); assert.match(r.say, /одежда, 5 товаров, от 2073 рублей; наушники, 5 товаров, от 315 рублей; рюкзаки, 5 товаров, от 552 рублей/);
});

test('unfinished phrases are detected', () => {
  for (const s of ['найди мне', 'куртку до', 'мне нужна', 'я хочу купить', 'чёрную куртку размер']) assert.ok(isUnfinished(s), s);
  for (const s of ['найди куртку', 'сравни', 'выбери второй', 'до четырёх тысяч', 'да', 'есть дешевле']) assert.ok(!isUnfinished(s), s);
});

test('a question about another product answers about that product', async () => {
  const { r } = await talk(START, 'сколько стоит второй'); assert.match(r.say, /3849 рублей/);
});

test('excluded colour and cheap-first search', async () => {
  let { d } = await talk('найди куртку', 'не чёрную'); assert.deepEqual(d.results.map((x) => x.id), [1283570391]);
  ({ d } = await talk('найди наушники подешевле')); assert.equal(d.results[0].id, 16109216);
});
