// ВОСПОМИНАНИЯ: предмет в квартире -> снимки, связанные с ним.
//
// Как добавить своё:
// 1. Положите снимок в эту папку: WebP, длинная сторона до 640 px, около 30 КБ, БЕЗ метаданных
//    (телефон пишет в файл координаты дома). Имя латиницей, не IMG_1234.
// 2. Скопируйте любой блок ниже и поменяйте:
//      id      любое уникальное слово латиницей
//      title   название предмета, видно при наведении. Тексты на английском, русские оригиналы в review/memories.md
//      date    '2024-04' (год-месяц) или свободный текст: 'summer 2023'
//      box     коробка вокруг предмета в метрах: x вдоль дома, z поперёк (0 у балкона, 12.6 у улицы),
//              y вверх от пола квартиры. Подсветится всё, что внутри. Стены, пол и окна не попадут.
//              Где вы стоите, покажет консоль браузера: ctx.player.x, ctx.player.z
//      group   вместо box: предмет собран отдельно и лежит в ctx.<имя>.near ('mini')
//      cut     необязательно: коробки внутри box, которые НЕ брать (соседняя вещь залезла углом)
//      not     необязательно: не брать этот материал ('leaf', 'wood'), см. имена мешей в props-common.js
//      photos  один или несколько снимков; caption это подпись, можно пустую ''.
//              Если снимок другого времени, добавьте ему свой date.
// 3. Обновите страницу. Если в коробке пусто, в консоли будет предупреждение с этим id.
//    Посмотреть одно воспоминание сразу: /?cam=5.7,1.6,4.4,7.1,1.7,3.4&mem=picture&open
const box = (x0, x1, y0, y1, z0, z1) => ({ x0, x1, y0, y1, z0, z1 });

export default [
  // ---------- общая комната ----------
  { id: 'picture', title: 'Painting', date: '2023-04', box: box(7.04, 7.13, 1.15, 2.26, 2.86, 3.94), photos: [
    { src: 'people-table.webp', caption: 'Friends at the table under the painting', date: '2023-01' },
    { src: 'picture-room.webp', caption: 'Evening, the painting above the chess table' },
    { src: 'picture-desk.webp', caption: 'Late night at the laptop', date: '2022-10' },
    { src: 'lamp-beam.webp', caption: 'A lamp in a paper bag, one beam up to the painting', date: '2022-08' }] },
  { id: 'chess', title: 'Chess', date: '2023-01', box: box(6.53, 6.98, 0.756, 0.88, 2.98, 3.44), not: 'leaf', cut: [box(6.93, 7.2, 0.7, 1, 2.8, 3.11), box(6.6, 6.9, 0.7, 1, 3.385, 3.5), box(6.935, 7.2, 0.7, 1, 3.24, 3.5)], photos: [
    { src: 'chess.webp', caption: 'Chess and a clay candle holder' }] },
  { id: 'shelves', title: 'Bookshelves', date: '2024-06', box: box(4.24, 7.14, 0, 2.36, 5.70, 6.62), photos: [
    { src: 'people-doorway.webp', caption: 'Laughing in the doorway', date: '2023-12' },
    { src: 'shelves-banana.webp', caption: 'Books, a fish tank and a wooden banana' },
    { src: 'shelves-books.webp', caption: 'Same shelves, with the spider plant', date: '2022-11' }] },
  { id: 'frame-shelf', title: 'Framed photo', date: '', box: box(5.81, 6.05, 1.34, 1.53, 6.24, 6.312), photos: [
    { src: 'frame-shelf.webp', caption: 'The photo that stood on the shelf' }] },
  { id: 'sofa', title: 'Sofa', date: '2023-01', box: box(4.22, 5.26, 0, 1.12, 2.60, 4.80), photos: [
    { src: 'people-blanket.webp', caption: 'Three under one blanket', date: '2022-12' },
    { src: 'people-peace.webp', caption: 'Peace, and a box of food', date: '2023-04' },
    { src: 'sofa.webp', caption: 'Green bedspread and the letter “A” on the wall' }] },
  { id: 'armchair-plaid', title: 'Armchair by the door', date: '2023-02', box: box(5.70, 6.64, 0, 1.06, 1.64, 2.60), photos: [
    { src: 'armchair-plaid.webp', caption: 'The armchair under a checked blanket' }] },
  { id: 'armchair-throw', title: 'Armchair with a throw', date: '2023-02', box: box(5.74, 6.90, 0, 1.06, 4.12, 5.28), not: 'wood', cut: [box(6.57, 7.1, 0.38, 0.49, 3.9, 4.36), box(5, 6.32, -0.1, 0.02, 4, 4.3)], photos: [
    { src: 'people-tinsel.webp', caption: 'December 31, tinsel for a scarf', date: '2022-12' },
    { src: 'armchair-talk.webp', caption: 'Talking in the armchair' }] },
  { id: 'coffee-table', title: 'Coffee table', date: '2023-04', box: box(5.70, 6.26, 0.02, 0.76, 2.69, 3.76), photos: [
    { src: 'people-dinner.webp', caption: 'Dinner with friends', date: '2022-08' },
    { src: 'coffee-table.webp', caption: 'The table, all set' },
    { src: 'plates.webp', caption: 'Lunch for two in a patch of sun', date: '2022-08' }] },
  { id: 'rug', title: 'Rug', date: '2022-09', box: box(5.27, 6.29, 0, 0.02, 2.72, 4.28), photos: [
    { src: 'rug-candle.webp', caption: 'On the rug with a candle. Back then it was a black and white one' }] },
  { id: 'tv', title: 'TV', date: '2023-04', box: box(6.66, 7.13, 0.60, 1.45, 0.69, 1.06), photos: [
    { src: 'tv-game.webp', caption: 'Playing a game on the old TV' },
    { src: 'tv-plant.webp', caption: 'The TV and the shadow of the spider plant', date: '2022-09' }] },
  { id: 'window', title: 'Window with plants', date: '2022-09', box: box(4.70, 5.92, 0.85, 1.90, 0.30, 0.62), photos: [
    { src: 'people-window.webp', caption: 'Talking on the balcony, seen from the room', date: '2022-11' },
    { src: 'window-cat.webp', caption: 'Cat on the windowsill' },
    { src: 'window-elephant.webp', caption: 'Little elephant by the window frame', date: '2023-04' }] },
  { id: 'pink-lamp', title: 'Pink lamp', date: '2022-08', box: box(5.57, 5.73, 0.45, 0.68, 0.77, 0.95), photos: [
    { src: 'pink-window.webp', caption: 'The lamp and string lights under the window' },
    { src: 'pink-room.webp', caption: 'The whole room in pink' }] },

  // ---------- балкон, коридорчик, подъезд ----------
  { id: 'balcony', title: 'Balcony chair', date: '2023-05', box: box(4.20, 4.88, 0.02, 1.04, -0.86, -0.20), photos: [
    { src: 'people-balcony.webp', caption: 'Coffee and a laugh on the balcony', date: '2023-05' },
    { src: 'people-wave.webp', caption: 'Hello from the yard', date: '2023-05' },
    { src: 'balcony-coffee.webp', caption: 'With a cup by the open window', date: '2023-04' },
    { src: 'balcony-snow.webp', caption: 'The balcony, snow outside', date: '2022-11' }] },
  { id: 'cone', title: 'Traffic cone lamp', date: '2023-06', box: box(3.30, 3.70, 0, 0.56, 6.20, 6.60), cut: [box(3.56, 4.2, -0.1, 0.02, 6.53, 6.7)], photos: [
    { src: 'cone.webp', caption: 'The cone glowing on the balcony' }] },
  { id: 'stairs', title: 'Stairwell plants', date: '2022-09', box: box(-1.10, 1.10, -1.42, 0.30, 0.45, 0.98), photos: [
    { src: 'stairs.webp', caption: 'On the stairs, between the fourth and fifth floors' }] },

  // ---------- кухня ----------
  { id: 'mug', title: 'Mug', date: '2022-10', box: box(2.81, 2.99, 0.878, 0.99, 2.52, 2.70), photos: [
    { src: 'mug-kitchen.webp', caption: 'The mug in the kitchen' },
    { src: 'mug-sofa.webp', caption: 'Same mug, on the sofa' }] },
  { id: 'stove', title: 'Stove', date: '2022-10', box: box(1.46, 2.14, 0.09, 1.10, 1.16, 1.80), photos: [
    { src: 'people-salad.webp', caption: 'Making a salad by the stove', date: '2023-05' },
    { src: 'stove.webp', caption: 'A candle and the gas, lights out' }] },
  { id: 'sink', title: 'Kitchen sink', date: '2023-10', box: box(1.60, 2.62, 0.875, 1.36, 2.40, 3.00), photos: [
    { src: 'sink.webp', caption: 'Plants by the sink' }] },
  { id: 'kitchen-table', title: 'Kitchen table', date: '2023-02', box: box(3.38, 4.14, 0, 1.15, 0.57, 1.48), photos: [
    { src: 'kitchen-table.webp', caption: 'In the kitchen, at the turquoise table' }] },

  // ---------- прихожая ----------
  { id: 'mirror', title: 'Hallway mirror', date: '2022-12', box: box(3.66, 4.15, 1.08, 1.86, 6.575, 6.62), photos: [
    { src: 'mirror-winter.webp', caption: 'Yellow jacket and little lights' },
    { src: 'mirror-hat.webp', caption: 'Red hat', date: '2022-10' }] },
  { id: 'coats', title: 'Coat rack', date: '2022-10', box: box(1.65, 3.16, 0.62, 2.34, 6.10, 6.62), photos: [
    { src: 'people-jacket.webp', caption: 'Almost out the door', date: '2023-03' },
    { src: 'people-scarf.webp', caption: 'And five more minutes in the hallway', date: '2023-03' },
    { src: 'people-night.webp', caption: 'Out at night', date: '2022-10' },
    { src: 'coats.webp', caption: 'In the hallway, jacket on' }] },

  // ---------- комната Дениса ----------
  { id: 'bed', title: 'Bed', date: '2023-04', box: box(7.58, 9.41, 0.02, 1.0, 9.83, 11.94), cut: [box(7.2, 7.9, 0, 1, 9.7, 9.845)], photos: [
    { src: 'bed-sun.webp', caption: 'Sun on the blanket' },
    { src: 'bed-room.webp', caption: 'The room from the window', date: '2023-11' }] },
  { id: 'wall-map', title: 'Map on the wall', date: '2022-10', box: box(7.22, 7.29, 0.62, 1.85, 8.41, 9.29), cut: [box(7.256, 7.3, 0.4, 0.95, 9.15, 9.35)], photos: [
    { src: 'room-evening.webp', caption: 'The room in evening sun' }] },
  { id: 'work-desk', title: 'Work desk', date: '2024-03', box: box(9.165, 9.82, 0, 1.36, 7.745, 9.10), cut: [box(9, 9.21, -0.1, 0.12, 8.3, 8.6), box(9, 9.4, -0.1, 0.12, 9.0, 9.3)], photos: [
    { src: 'work-desk.webp', caption: 'The desk in the evening' }] },
  { id: 'green-lamp', title: 'Green lamp', date: '2024-03', box: box(8.30, 8.70, 2.15, 2.88, 9.40, 9.80), photos: [
    { src: 'green-lamp.webp', caption: 'The lampshade before it went up' }] },

  // ---------- комната Владоса ----------
  { id: 'window-desk', title: 'Standing desk', date: '2022-09', box: box(9.05, 9.80, 0, 1.95, 0.78, 2.22), photos: [
    { src: 'window-desk.webp', caption: 'At the old desk by the open window' }] },

  // ---------- двор ----------
  // чужие номера на снимках закрашены: новые кадры сюда тоже только без чужих номеров
  { id: 'mini', title: 'My Mini', date: '2023-11', group: 'mini', photos: [
    { src: 'mini-autumn.webp', caption: 'Parked in the autumn leaves' },
    { src: 'mini-snow.webp', caption: 'Under the snow', date: '2022-11' },
    { src: 'mini-tree.webp', caption: 'Christmas tree on the roof', date: '2023-12' }] },
];
