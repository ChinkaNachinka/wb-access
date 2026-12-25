// Real products read by hand from wildberries.ru on READ_ON: links, prices, ratings and sizes as shown there.
// Everything the app knows about products comes through `catalog.search` and `catalog.all`,
// so a live Wildberries API client can replace this file later.
//
// Text rules:
// - `voice` is the name for speech: lower case, brand spelled the way a Russian voice reads it well.
// - `description` covers colour, silhouette, material, length/fit, placement of details and function,
//   because the listener cannot see the picture. It comes from the seller's specs and the photo.
// - `good`, `bad` and `sizeTip` retell the latest reviews in our own words. `minus` is the shortest complaint.
// - `stars`: how many of the latest reviews gave 1, 2, 3, 4 and 5 stars.
// - `sizes`: size on the site -> Russian sizes. Only sizes in stock.

export const READ_ON = '25 декабря 2026 года';
export const linkTo = (p) => `https://www.wildberries.ru/catalog/${p.id}/detail.aspx`;

export const photoOf = (p) => `photos/${p.id}.webp`; // the first photo of the product page

export const PRODUCTS = [
  {
    id: 516900884, category: 'jacket', group: 'clothes', art: 'jacketQuilted',
    name: 'Куртка зимняя стёганая ТВОЕ', voice: 'стёганая зимняя куртка Твоё', price: 2073,
    color: 'black', colorName: 'чёрный', sizes: { S: [46], M: [48], L: [50], XL: [52], XXL: [54] },
    material: 'гладкий полиэстер, утеплитель — синтепон', fit: 'прямой крой, короткая, чуть ниже пояса',
    features: ['winter', 'hood', 'light', 'zipPockets'],
    description: 'Короткая чёрная куртка прямого кроя, прострочена широкими горизонтальными полосами. Капюшон на резинке, под ним воротник-стойка. Спереди молния, по бокам два кармана на молнии, внутри потайной карман на липучке. Низ и манжеты на резинке. Продавец указывает температуру до минус 10 градусов, поэтому это вариант для мягкой зимы.',
    rating: 4.9, votes: 5809, seller: 'ТВОЕ', sellerVoice: 'Твоё', sellerRating: 4.9, fitPct: 80, stars: [1, 0, 0, 1, 28],
    good: 'лёгкая, тёплая и недорогая', bad: 'она короткая, а рукава высоким людям коротковаты', minus: 'короткая',
    sizeTip: 'Иногда маломерит, при сомнении берите на размер больше.',
  },
  {
    id: 1283570952, category: 'jacket', group: 'clothes', art: 'jacketLight',
    name: 'Куртка-пуховик O’STIN с капюшоном', voice: 'зимняя куртка-пуховик Остин с капюшоном', price: 5154,
    color: 'black', colorName: 'чёрный', sizes: { S: [44, 46], M: [48], L: [50, 52], XL: [54, 56] },
    material: 'полиэстер, утеплитель — синтепух, 290 граммов на квадратный метр', fit: 'прямой крой, длина до бедра',
    features: ['winter', 'hood'], fillG: 290,
    description: 'Чёрная стёганая куртка прямого кроя, длиной до бедра. Капюшон глубокий и не отстёгивается. Спереди молния во всю длину, под ней планка от ветра. По бокам два прорезных кармана. Ткань матовая, объёмные горизонтальные полосы хорошо чувствуются пальцами. Продавец указывает температуру до минус 10 градусов.',
    rating: 5, votes: 157, seller: 'O’STIN', sellerVoice: 'Остин', sellerRating: 4.9, fitPct: 100, stars: [0, 0, 0, 0, 30],
    good: 'хорошо сшита и греет даже в сильный мороз с ветром', bad: 'некоторым она оказалась великовата', minus: 'иногда великовата',
    sizeTip: 'Размер обычно совпадает, иногда чуть большемерит.',
  },
  {
    id: 254026611, category: 'jacket', group: 'clothes', art: 'jacketLight',
    name: 'Куртка зимняя оверсайз Homies', voice: 'свободная зимняя куртка Хоумис', price: 3849,
    color: 'black', colorName: 'чёрный', sizes: { XS: [40, 42], S: [42, 44], M: [44, 46], L: [46, 48], XL: [50], XXL: [52], '3XL': [54, 56], '4XL': [56, 58], '5XL': [58, 60], '6XL': [60, 62] },
    material: 'гладкий полиэстер, утеплитель — холлофайбер, 200 граммов на квадратный метр', fit: 'свободный крой, короткая',
    features: ['winter', 'hood', 'light'], fillG: 200,
    description: 'Чёрная стёганая куртка свободного кроя, короткая, подходит мужчинам и женщинам. Прострочена широкими полосами. Капюшон отстёгивается и затягивается шнурком, по низу тоже шнурок с фиксаторами. Спереди молния, по бокам два больших кармана. Продавец указывает температуру до минус 20 градусов.',
    rating: 4.7, votes: 6742, seller: 'HOMIES', sellerVoice: 'Хоумис', sellerRating: 4.9, fitPct: 78, stars: [0, 0, 1, 7, 22],
    good: 'лёгкая, удобная и хорошо сидит', bad: 'для зимы она тонковата, около минус 8 уже холодно, а у карманов ткань со временем протирается', minus: 'тонковата для мороза',
    sizeTip: 'Крой свободный, поэтому она просторная.',
  },
  {
    id: 1067648674, category: 'jacket', group: 'clothes', art: 'parka',
    name: 'Куртка-пуховик удлинённая Eberron', voice: 'удлинённая зимняя куртка Эберрон', price: 4525,
    color: 'black', colorName: 'чёрный', sizes: { 46: [46], 48: [48], 52: [52], 54: [54], 58: [58], 60: [60], 62: [62], 64: [64] },
    material: 'полиэстер с водоотталкивающей пропиткой, утеплитель — искусственный пух, 420 граммов на квадратный метр', fit: 'прямой крой, длина до середины бедра',
    features: ['winter', 'hood', 'long', 'waterproof'], fillG: 420,
    description: 'Удлинённая чёрная куртка, похожа на парку, без стёганых полос, длиной до середины бедра. Капюшон глубокий, на флисе, не отстёгивается. Молния закрыта планкой на пуговицах. Много карманов: два на груди, два больших накладных внизу и один внутри. На талии шнурок. Продавец указывает температуру до минус 35 градусов.',
    rating: 4.8, votes: 2251, seller: 'Eberron', sellerVoice: 'Эберрон', sellerRating: 4.8, fitPct: 61, stars: [1, 1, 1, 2, 25],
    good: 'тёплая, хорошо сшита, много карманов и глубокий капюшон', bad: 'она сильно большемерит, а у одного покупателя после стирки сбился наполнитель', minus: 'сильно большемерит',
    sizeTip: 'Сильно большемерит, советуют брать на 2 или 3 размера меньше.',
  },
  {
    id: 1283570391, category: 'jacket', group: 'clothes', art: 'jacketLight',
    name: 'Куртка-пуховик O’STIN с воротником-стойкой', voice: 'синяя зимняя куртка Остин без капюшона', price: 3092,
    color: 'blue', colorName: 'тёмно-синий', sizes: { S: [44, 46], M: [48], L: [50, 52], XL: [54, 56] },
    material: 'полиэстер с водоотталкивающей пропиткой, утеплитель — синтепух, 380 граммов на квадратный метр', fit: 'свободный крой, короткая',
    features: ['winter', 'waterproof'], fillG: 380,
    description: 'Короткая тёмно-синяя куртка свободного кроя, объёмная, прострочена широкими горизонтальными полосами. Капюшона нет, вместо него высокий мягкий воротник-стойка, который закрывает шею. Спереди молния с планкой, по бокам два прорезных кармана. Продавец указывает температуру до минус 10 градусов.',
    rating: 4.9, votes: 213, seller: 'O’STIN', sellerVoice: 'Остин', sellerRating: 4.9, fitPct: 86,
    good: 'плотная, тёплая, аккуратно сшита, молния не заедает', bad: 'она короткая, особенно для высоких, и многим не подошёл размер', minus: 'короткая',
    sizeTip: 'Часто оказывается великовата.',
  },
  {
    id: 198624829, category: 'headphones', group: 'headphones', art: 'overEar', plural: true,
    name: 'Беспроводные наушники hoco W35', voice: 'большие беспроводные наушники Хоко', price: 1546,
    color: 'white', colorName: 'белый с серебристым', material: 'пластик, мягкие накладки', fit: 'накладные, оголовье регулируется',
    features: ['wireless', 'overEar', 'mic', 'aux'],
    description: 'Большие наушники серебристо-белого цвета на широком мягком оголовье. Чаши овальные, с мягкими накладками, закрывают уши. Работают по блютуз на расстоянии до 10 метров, а если сядет батарея, их можно подключить обычным проводом. Есть микрофон и гнездо для карты памяти. Заряжаются около двух часов, разъём тайп-си.',
    rating: 4.8, votes: 135031, seller: 'ИП Благин М. И.', sellerVoice: 'индивидуальный предприниматель Благин', sellerRating: 4.8, stars: [4, 0, 3, 3, 20],
    good: 'хороший звук, а некоторые пользуются ими больше года', bad: 'они ломаются у чаши, звук слышно окружающим, а коробка бывает мятой', minus: 'могут сломаться у чаши',
  },
  {
    id: 197310190, category: 'headphones', group: 'headphones', art: 'overEar', plural: true,
    name: 'Беспроводные наушники STIMAXON', voice: 'большие беспроводные наушники Стимаксон', price: 1300,
    color: 'black', colorName: 'матовый чёрный', material: 'пластик, мягкие накладки', fit: 'накладные, оголовье регулируется',
    features: ['wireless', 'overEar', 'mic', 'aux'],
    description: 'Большие матовые чёрные наушники. Чаши гладкие, овальные, с мягкими накладками, оголовье с мягкой вставкой. Работают по блютуз на расстоянии до 20 метров или по обычному проводу. Есть микрофон и гнездо для карты памяти. Заряжаются около двух часов, разъём тайп-си. Гарантия два года.',
    rating: 4.6, votes: 99715, seller: 'STIMAXON', sellerVoice: 'Стимаксон', sellerRating: 4.9, stars: [3, 0, 1, 2, 24],
    good: 'лёгкие, с чистым звуком, большинству не давят', bad: 'слабая батарея, дешёвый пластик, а некоторым они всё же давят на уши', minus: 'слабая батарея',
  },
  {
    id: 932846434, category: 'headphones', group: 'headphones', art: 'earbuds', plural: true,
    name: 'Беспроводные наушники-вкладыши hoco', voice: 'маленькие беспроводные наушники-вкладыши Хоко', price: 1028,
    color: 'white', colorName: 'глянцевый белый', material: 'гладкий пластик, насадки из силикона', fit: 'вставляются в ухо, насадки трёх размеров в комплекте',
    features: ['wireless', 'inEar', 'mic', 'light'], batteryH: 4, weightG: 58,
    description: 'Маленькие белые наушники с короткой ножкой, вставляются в ухо и держатся на мягких силиконовых насадках. Хранятся и заряжаются в белом округлом футляре. Управление касанием, выпуклых кнопок нет. Работают до 4 часов, заряжаются около часа, разъём тайп-си. Гарантия два года.',
    rating: 4.8, votes: 9395, seller: 'ИНДИГО', sellerVoice: 'Индиго', sellerRating: 4.9, stars: [0, 0, 0, 1, 29],
    good: 'чистый звук, хорошие басы и удобная посадка', bad: 'один покупатель пишет, что собеседник плохо его слышит', minus: 'возможен слабый микрофон',
  },
  {
    id: 16109216, category: 'headphones', group: 'headphones', art: 'wired', plural: true,
    name: 'Проводные наушники RITMIX RH-501', voice: 'лёгкие проводные наушники Ритмикс', price: 315,
    color: 'black', colorName: 'чёрный', material: 'пластик, накладки из поролона', fit: 'накладные, тонкое регулируемое оголовье, кабель 2 метра',
    features: ['wired', 'overEar', 'light'], weightG: 90,
    description: 'Лёгкие чёрные наушники на тонкой дужке. Чаши маленькие, круглые, с поролоновыми накладками, просто лежат на ушах и не закрывают их полностью. Кабель длинный, два метра, с обычным штекером три с половиной миллиметра. Микрофона нет. Заряжать не нужно. Гарантия один год.',
    rating: 4.4, votes: 2088, seller: 'ЭлектроХаб', sellerVoice: 'ЭлектроХаб', sellerRating: 4.8, stars: [5, 0, 4, 4, 17],
    good: 'лёгкие, с длинным проводом, за свою цену подходят', bad: 'тихий звук, плохой контакт в штекере, шершавый пластик, встречается брак', minus: 'тихий звук, бывает брак',
  },
  {
    id: 262600982, category: 'headphones', group: 'headphones', art: 'overEar', plural: true,
    name: 'Беспроводные наушники SMART PRESENT P3', voice: 'большие беспроводные наушники Смарт Презент', price: 2018,
    color: 'blue', colorName: 'тёмно-синий с белым и ярким рисунком', material: 'пластик, мягкие накладки', fit: 'накладные, оголовье регулируется',
    features: ['wireless', 'overEar', 'mic', 'aux'], weightG: 173,
    description: 'Большие наушники. Внутри тёмно-синие, снаружи белые с ярким рисунком: синие динозавры в стиле комикса. На чашах разноцветная подсветка. Чаши круглые, с мягкими накладками. Работают по блютуз или по обычному проводу, есть микрофон и гнездо для карты памяти. Разъём для зарядки старого типа, микро-ю-эс-би. Гарантия один год.',
    rating: 4.2, votes: 38, seller: 'SMART PRESENT', sellerVoice: 'Смарт Презент', sellerRating: 4.7, stars: [1, 5, 0, 0, 12],
    good: 'красивые, хорошо упакованы, подходят для подарка', bad: 'быстро ломаются, одно ухо перестаёт играть, батареи хватает примерно на час', minus: 'быстро ломаются',
  },
  {
    id: 1541011503, category: 'backpack', group: 'backpack', art: 'backpackCity',
    name: 'Рюкзак городской slimberg', voice: 'серый городской рюкзак Слимберг', price: 1295,
    color: 'grey', colorName: 'серый', material: 'полиэстер', fit: 'объём 20 литров, мягкая спинка по форме спины, 44 на 31 на 14 сантиметров',
    features: ['laptop', 'waterproof', 'city'], volumeL: 20,
    description: 'Серый городской рюкзак прямоугольной формы со скруглённым верхом. Пять отделений, одно из них для ноутбука или планшета. Спереди большой карман на молнии, по бокам карманы, на спинке ещё один, потайной. Лямки широкие, сверху ручка. Продавец указывает нагрузку до 4 килограммов.',
    rating: 4.9, votes: 12039, seller: 'SLIMBERG', sellerVoice: 'Слимберг', sellerRating: 4.9, stars: [1, 0, 0, 3, 20],
    good: 'вместительный, лёгкий, с удобным карманом на спинке', bad: 'приходит с заломами, цвет отличается от фото, иногда торчат нитки', minus: 'цвет отличается от фото',
  },
  {
    id: 218853195, category: 'backpack', group: 'backpack', art: 'backpackCity',
    name: 'Рюкзак Berlingo Classic', voice: 'чёрный городской рюкзак Берлинго', price: 2217,
    color: 'black', colorName: 'чёрный', material: 'полиэстер с водоотталкивающей пропиткой', fit: 'объём 20 литров, мягкая спинка по форме спины, 42 на 29 на 16 сантиметров',
    features: ['laptop', 'waterproof', 'light', 'city'], volumeL: 20, weightG: 500,
    description: 'Чёрный рюкзак с округлым верхом, без рисунков, подходит для школы и города. Отделение для ноутбука, пять карманов снаружи и два внутри. Спереди два кармана на молниях: небольшой сверху и большой внизу. По бокам карманы для бутылки. Сверху короткая ручка.',
    rating: 5, votes: 1303, seller: 'Рельеф-Центр', sellerVoice: 'Рельеф-Центр', sellerRating: 4.9, stars: [0, 0, 0, 3, 27],
    good: 'качественный, много карманов, служит несколько лет', bad: 'некоторым он кажется маленьким', minus: 'кому-то маловат',
  },
  {
    id: 1141599739, category: 'backpack', group: 'backpack', art: 'backpackCity',
    name: 'Рюкзак для ноутбука FORPOST', voice: 'лёгкий чёрный рюкзак Форпост', price: 2309,
    color: 'black', colorName: 'чёрный с блеском', material: 'тонкий полиэстер с водоотталкивающей пропиткой', fit: 'объём до 20 литров, спинка с сеткой, 44 на 34 на 14 сантиметров',
    features: ['laptop', 'waterproof', 'light', 'city', 'usb'], volumeL: 20, weightG: 360,
    description: 'Чёрный блестящий рюкзак мягкой формы. Три отделения, ноутбук до 15,6 дюйма. Спинка с сеткой, чтобы спина не потела. Сбоку глубокий карман на кнопке и разъём, чтобы заряжать телефон от внешнего аккумулятора. По размеру подходит как ручная кладь.',
    rating: 4.7, votes: 110, seller: 'FORPOST', sellerVoice: 'Форпост', sellerRating: 4.8, stars: [2, 2, 2, 2, 22],
    good: 'удобный и стильный', bad: 'ткань тонкая, у одного покупателя молния порвалась через две недели, рюкзак меньше, чем кажется на фото', minus: 'тонкая ткань',
  },
  {
    id: 1385403175, category: 'backpack', group: 'backpack', art: 'backpackTravel',
    name: 'Рюкзак дорожный RUIF, 50 литров', voice: 'большой дорожный рюкзак Руиф', price: 2141,
    color: 'black', colorName: 'чёрный с блеском', material: 'плотный полиэстер с водоотталкивающей пропиткой', fit: 'объём 50 литров, 58 на 32 на 18 сантиметров',
    features: ['laptop', 'waterproof', 'travel', 'shoes', 'usb'], volumeL: 50, weightG: 1050,
    description: 'Высокий чёрный рюкзак прямоугольной формы для поездок. Внизу отдельное отделение для обуви, оно открывается своей молнией. Есть отделение для ноутбука до 17,3 дюйма. По бокам стяжки с пряжками, сетчатый карман и разъём, чтобы заряжать телефон от внешнего аккумулятора. Рюкзак можно носить и как сумку: в комплекте съёмный ремень на плечо.',
    rating: 4.8, votes: 93, seller: 'RUIF', sellerVoice: 'Руиф', sellerRating: 4.9, stars: [2, 0, 2, 1, 22],
    good: 'вместительный, удобный и качественный', bad: 'у некоторых сразу сломались молнии, а ткань не такая, как в описании', minus: 'могут сломаться молнии',
  },
  {
    id: 1536941121, category: 'backpack', group: 'backpack', art: 'backpackCity',
    name: 'Рюкзак для ноутбука DEFENDER', voice: 'серый рюкзак Дефендер', price: 552,
    color: 'grey', colorName: 'серый', material: 'полиэстер с защитой от влаги', fit: 'объём 16 литров, строгая прямоугольная форма',
    features: ['laptop', 'waterproof', 'light', 'city', 'usb'], volumeL: 16,
    description: 'Серый прямоугольный рюкзак строгого вида. Два отделения, ноутбук от 13 до 15,6 дюйма. Спереди один карман на молнии. Сбоку разъём, чтобы заряжать телефон от внешнего аккумулятора. Помещается в ручную кладь.',
    rating: 4.8, votes: 73, seller: 'Defender', sellerVoice: 'Дефендер', sellerRating: 4.9, stars: [0, 0, 2, 6, 22],
    good: 'очень лёгкий, дешёвый и вместительный', bad: 'короткие лямки, слабые швы, ноутбук защищён плохо', minus: 'короткие лямки и слабые швы',
  },
];

// `has` completes "Первый ...", `cond` completes "Добавил условие: ...".
export const FEATURES = {
  winter: { has: 'подходит для зимы', cond: 'зимняя', chip: 'зимняя' },
  hood: { has: 'имеет капюшон', cond: 'с капюшоном', chip: 'капюшон', noun: 'Капюшон' },
  long: { has: 'имеет удлинённый крой', cond: 'удлинённая модель', chip: 'удлинённая' },
  light: { has: 'имеет облегчённую конструкцию', cond: 'лёгкая модель', chip: 'лёгкий вес' },
  zipPockets: { has: 'имеет карманы на молнии', cond: 'с карманами на молнии', chip: 'карманы на молнии', noun: 'Карманы на молнии' },
  waterproof: { has: 'защищён от дождя', cond: 'с защитой от дождя', chip: 'защита от дождя', noun: 'Защита от дождя' },
  wireless: { has: 'работает без провода', cond: 'без провода', chip: 'без провода' },
  wired: { has: 'подключается проводом', cond: 'с проводом', chip: 'проводные' },
  anc: { has: 'имеет шумоподавление', cond: 'с шумоподавлением', chip: 'шумоподавление', noun: 'Шумоподавление' },
  overEar: { has: 'надевается на голову', cond: 'накладные', chip: 'накладные' },
  inEar: { has: 'вставляется в ухо', cond: 'вкладыши', chip: 'вкладыши' },
  mic: { has: 'имеет микрофон', cond: 'с микрофоном', chip: 'микрофон', noun: 'Микрофон' },
  tactile: { has: 'имеет выпуклые кнопки', cond: 'с выпуклыми кнопками', chip: 'выпуклые кнопки', noun: 'Выпуклые кнопки' },
  laptop: { has: 'имеет отделение для ноутбука', cond: 'с отделением для ноутбука', chip: 'для ноутбука', noun: 'Отделение для ноутбука' },
  travel: { has: 'подходит для поездок', cond: 'для поездок', chip: 'для поездок' },
  city: { has: 'подходит для города', cond: 'городской', chip: 'для города' },
  usb: { has: 'имеет разъём для зарядки телефона', cond: 'с разъёмом для зарядки', chip: 'USB-разъём', noun: 'Разъём для зарядки' },
  shoes: { has: 'имеет отделение для обуви', cond: 'с отделением для обуви', chip: 'отделение для обуви', noun: 'Отделение для обуви' },
  aux: { has: 'можно подключить и проводом', cond: 'с запасным проводом', chip: 'можно по проводу' },
};

export const COLORS = {
  black: 'чёрный', blue: 'синий', grey: 'серый', white: 'белый', green: 'зелёный',
  red: 'красный', brown: 'коричневый', pink: 'розовый', yellow: 'жёлтый',
  purple: 'фиолетовый', orange: 'оранжевый',
};

export const CATEGORIES = { jacket: 'куртки', headphones: 'наушники', backpack: 'рюкзаки', clothes: 'одежда' };

// A size is a Russian number (48) or the letter on the label ('M'). Returns { label, nums } or null.
export function sizeOf(p, want) {
  const hit = Object.entries(p.sizes || {}).find(([label, nums]) => label === String(want) || nums.includes(want));
  return hit ? { label: hit[0], nums: hit[1] } : null;
}

export function matches(p, f) {
  if (f.category && p.category !== f.category && p.group !== f.category) return false;
  if (f.color && p.color !== f.color) return false;
  if (f.notColor && p.color === f.notColor) return false;
  if (f.size && p.sizes && !sizeOf(p, f.size)) return false;
  if (f.minRating && p.rating < f.minRating) return false;
  if (f.maxPrice != null && p.price > f.maxPrice) return false;
  if (f.minPrice != null && p.price < f.minPrice) return false;
  for (const [key, wanted] of Object.entries(f.features || {})) {
    if (p.features.includes(key) !== wanted) return false;
  }
  return true;
}

export const catalog = {
  async search(filters) { return PRODUCTS.filter((p) => matches(p, filters)); },
  async all() { return PRODUCTS; },
};
