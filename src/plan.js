// ПЛАН КВАРТИРЫ. Все размеры в метрах, 1 единица сцены = 1 м. Правим размеры здесь.
// x — вдоль дома, z — поперёк (z=0 фасад во двор, z=12.62 фасад на улицу), y — вверх.
export const FLOOR = 5;            // последний этаж (со слов Дениса)
export const H = 2.90;             // высота потолка у средней стены (по фото у двери Дениса, решение Дениса; в карточке дома 2.60)
export const DROP = 0.20;          // потолок скошен: ниже к окнам. ВЕЛИЧИНА НА ГЛАЗ
export const ceilH = z => z >= 6.99 ? H - DROP * (z - 6.99) / 5.12 : z <= 6.61 ? H - DROP * (6.61 - z) / 6.10 : H;
export const STOREY = 2.85;        // шаг этажа
export const PLINTH = 0.90;        // отметка пола 1 этажа
export const FLOORS = 5;
export const floorY = n => PLINTH + (n - 1) * STOREY;
export const YF = floorY(FLOOR);
export const BLD = { x0: -24.12, x1: 44.10, z0: 0, z1: 12.62, ext: 0.51 }; // 68.22 x 12.62
export const TOP = floorY(FLOORS) + STOREY + 0.25;
export const DOOR_H = 2.05, SILL = 0.75, HEAD = 2.05; // окна по IMG_2075, IMG_0182, IMG_6965

// Видимые помещения (по внутренним граням стен)
export const ROOMS = [
  { id: 'kitchen', name: 'Kitchen', x0: 1.48, x1: 4.14, z0: 0.51, z1: 3.01, wall: '#f3ecd9', floor: 'tile' },
  { id: 'kitchen2', part: 'kitchen', x0: 3.25, x1: 4.14, z0: 3.01, z1: 3.61, wall: '#f3ecd9', floor: 'tile' }, // ниша холодильника (Денис, IMG_5012)
  { id: 'bath', name: 'Bathroom', x0: 1.48, x1: 3.30, z0: 3.71, z1: 5.25, wall: '#e3ebe8', floor: 'tile' },
  { id: 'bath2', part: 'bath', x0: 1.48, x1: 3.15, z0: 3.11, z1: 3.71, wall: '#e3ebe8', floor: 'tile' },
  { id: 'bath3', part: 'bath', x0: 3.30, x1: 4.14, z0: 3.71, z1: 4.62, wall: '#e3ebe8', floor: 'tile' }, // ниша стиральной машины (со слов Дениса)
  { id: 'hall', name: 'Hallway', x0: 1.48, x1: 4.14, z0: 5.35, z1: 6.61, wall: '#eadfc8', floor: 'wood' },
  { id: 'common', name: 'Living room', x0: 4.26, x1: 7.12, z0: 0.51, z1: 6.61, wall: '#efe3cb', floor: 'wood' },
  { id: 'corr', name: 'Passage', x0: 7.24, x1: 8.63, z0: 5.13, z1: 6.61, wall: '#eadfc8', floor: 'wood' },
  { id: 'closet', name: 'Closet', x0: 8.73, x1: 9.80, z0: 5.13, z1: 6.61, wall: '#ddd2bd', floor: 'wood' },
  { id: 'vlad', name: "Vlad's room", x0: 7.24, x1: 9.80, z0: 0.51, z1: 5.01, wall: '#e6e6da', floor: 'wood' },
  { id: 'denis', name: 'My room', x0: 7.24, x1: 9.80, z0: 6.99, z1: 12.11, wall: '#f0e0c6', floor: 'wood' },
];
export const BALCONY = { name: 'Balcony', x0: 4.20, x1: 7.18, z0: -1.05, z1: 0 };

// Стены квартиры. axis — ось нормали; a — толщина; u — протяжённость
export const WALLS = [
  { axis: 'z', a: [6.61, 6.99], u: [1.48, 9.80] },
  { axis: 'x', a: [9.80, 10.18], u: [0.51, 12.11] },
  { axis: 'x', a: [7.12, 7.24], u: [6.99, 12.11] },
  { axis: 'x', a: [4.14, 4.26], u: [0.51, 6.61] },
  { axis: 'x', a: [7.12, 7.24], u: [0.51, 6.61] },
  { axis: 'z', a: [5.01, 5.13], u: [7.24, 9.80] },
  { axis: 'x', a: [8.63, 8.73], u: [5.13, 6.61] },
  { axis: 'z', a: [3.01, 3.11], u: [1.48, 3.25] },
  { axis: 'x', a: [3.15, 3.25], u: [3.01, 3.71] },
  { axis: 'z', a: [3.61, 3.71], u: [3.25, 4.14] },
  { axis: 'x', a: [3.30, 4.14], u: [4.62, 5.25] }, // короб со стояками, справа от двери санузла
  { axis: 'z', a: [5.25, 5.35], u: [1.48, 4.14] } // прямая стена прихожей (Денис, IMG_0044),
];
// Проёмы. name подставляется после Open/Close, поэтому с артиклем. door — полотно двери; hinge: 0 петли у u0, 1 у u1; swing — сторона открывания
export const OPENINGS = [
  { id: 'entry', name: 'the front door', axis: 'x', a: [1.10, 1.48], u: [5.52, 6.40], v: [0, DOOR_H], door: 1, hinge: 1, swing: 1, color: '#6b4630' },
  // из общей: кухня и комната Владоса у окна, прихожая и коридорчик у стенки (по фото)
  { id: 'dKitchen', name: 'the kitchen door', axis: 'x', a: [4.14, 4.26], u: [1.50, 2.28], v: [0, DOOR_H], door: 1, hinge: 0, swing: 1, open: 1 },
  { id: 'dHall', name: 'the hallway door', axis: 'x', a: [4.14, 4.26], u: [5.36, 6.08], v: [0, DOOR_H], door: 1, hinge: 0, swing: -1, open: 1 },
  { id: 'dVlad', name: "Vlad's door", axis: 'x', a: [7.12, 7.24], u: [1.40, 2.18], v: [0, DOOR_H], door: 1, hinge: 0, swing: 1, open: 1 },
  { id: 'dBath', name: 'the bathroom door', axis: 'z', a: [5.25, 5.35], u: [2.20, 2.85], v: [0, DOOR_H], door: 1, hinge: 0, swing: 1 },
  { id: 'oCorr', axis: 'x', a: [7.12, 7.24], u: [5.20, 6.61], v: [0, H] },
  { id: 'dDenis', name: 'the door to my room', axis: 'z', a: [6.61, 6.99], u: [7.40, 8.20], v: [0, DOOR_H], door: 1, hinge: 0, swing: 1, open: 1 },
  { id: 'dCloset', name: 'the closet', axis: 'x', a: [8.63, 8.73], u: [5.52, 6.22], v: [0, DOOR_H], door: 1, hinge: 0, swing: -1 },
  // соединения частей одной комнаты: ниша холодильника, угол санузла
  { id: 'jK', join: 1, axis: 'z', a: [3.01, 3.01], u: [3.25, 4.14], v: [0, H] },
  { id: 'jB', join: 1, axis: 'z', a: [3.71, 3.71], u: [1.48, 3.15], v: [0, H] },
  { id: 'jW', join: 1, axis: 'x', a: [3.30, 3.30], u: [3.71, 4.62], v: [0, H] },
  // окна
  { id: 'wKitchen', win: 'kitchen', axis: 'z', a: [0, 0.51], u: [2.20, 3.38], v: [SILL, HEAD] },
  { id: 'wCommon', win: 'common', axis: 'z', a: [0, 0.51], u: [4.72, 5.89], v: [SILL, HEAD] },
  { id: 'dBalcony', win: 'common', name: 'the balcony door', axis: 'z', a: [0, 0.51], u: [5.89, 6.66], v: [0.06, HEAD], door: 1, glass: 1, hinge: 1, swing: 1 },
  { id: 'wVlad', win: 'vlad', axis: 'z', a: [0, 0.51], u: [7.86, 9.06], v: [SILL, HEAD] },
  { id: 'wDenis', win: 'denis', axis: 'z', a: [12.11, 12.62], u: [7.86, 9.06], v: [SILL, HEAD] },
];
// Светильники: помещение, точка, цвет, сила
export const LAMPS = [
  { room: 'kitchen', x: 2.8, z: 1.75, c: '#ffd9a0', p: 1.5 }, { room: 'bath', x: 2.8, z: 4.2, c: '#ffe6c2', p: 1.1 },
  { room: 'hall', x: 3.3, z: 5.9, c: '#ffcf94', p: 1.1 }, { room: 'common', x: 5.7, z: 3.5, c: '#ffc98a', p: 2.2 },
  { room: 'closet', x: 9.25, z: 5.9, c: '#ffc27a', p: 0.6 },
  { room: 'vlad', x: 8.5, z: 2.7, c: '#ffcd92', p: 1.7 }, { room: 'denis', x: 8.5, z: 9.6, c: '#ffc585', p: 1.8 },
];
export const area = id => ROOMS.filter(r => r.id === id || r.part === id).reduce((s, r) => s + (r.x1 - r.x0) * (r.z1 - r.z0), 0);
export const totalArea = () => ROOMS.reduce((s, r) => s + (r.x1 - r.x0) * (r.z1 - r.z0), 0);
// Секции дома: ox — ось лестницы, m — зеркальность
// Наш подъезд (ox 0) второй от края: так сказал Денис 27.12, это окончательно
export const SECTIONS = [{ ox: -17.055, m: 1 }, { ox: 0, m: 1 }, { ox: 19.98, m: -1 }, { ox: 37.035, m: -1 }];
// Супермаркет: пристройка и зал за ней; y пола, z0 задняя стена, top верх проёмов в стене дома, gaps проёмы
export const SHOP = { x0: 11.2, x1: 22.4, z0: 6.4, y: -.25, ceil: 2.6, top: 2.15, gaps: [[11.55, 14.35], [14.95, 18.65], [19.25, 22.05]] };
// Начало пути: угол дома со стороны улицы, look: куда смотрит герой
export const START = { x: -34, z: 20, look: [-19, 5, 5] };
export const STAIR = { x0: -1.10, x1: 1.10, z0: 0.51, zm: 1.74, zl: 4.96, z1: 6.61 };
