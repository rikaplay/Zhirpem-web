// Сгенерировано из AvatarFrames.kt и ShopBanners.kt
export type Rarity = "COMMON" | "UNCOMMON" | "RARE" | "EPIC" | "LEGENDARY";
export const RARITY: Record<Rarity, { title: string; color: string }> = {
 "COMMON": {
  "title": "Обычный",
  "color": "#9E9E9E"
 },
 "UNCOMMON": {
  "title": "Необычный",
  "color": "#2196F3"
 },
 "RARE": {
  "title": "Редкий",
  "color": "#4CAF50"
 },
 "EPIC": {
  "title": "Эпический",
  "color": "#9C27B0"
 },
 "LEGENDARY": {
  "title": "Легендарный",
  "color": "#FF9800"
 }
};
export type FrameStyle =
  | { kind: "gradient"; colors: string[]; spin: boolean; glow: boolean; pulse: boolean; width: number }
  | { kind: "dashed"; color: string; dashes: number; glow: boolean; width: number }
  | { kind: "double"; outer: string; inner: string; pulse: boolean }
  | { kind: "pixel"; palette: string[] | null }
  | { kind: "gold" };
export interface AvatarFrame { id: string; name: string; description: string; rarity: Rarity; price: number; style: FrameStyle; orbit: { color: string; count: number; speed: number } | null }
export interface ShopBanner { id: string; name: string; description: string; rarity: Rarity; price: number }
export const FRAMES: AvatarFrame[] = [
 {
  "id": "plain",
  "name": "Простое кольцо",
  "description": "Тонкое белое кольцо. Скромно и со вкусом.",
  "rarity": "COMMON",
  "price": 100,
  "style": {
   "kind": "gradient",
   "colors": [
    "#FFFFFF",
    "#FFFFFF"
   ],
   "spin": false,
   "glow": false,
   "pulse": false,
   "width": 0.06
  },
  "orbit": null
 },
 {
  "id": "graphite",
  "name": "Графит",
  "description": "Два строгих серых кольца.",
  "rarity": "COMMON",
  "price": 150,
  "style": {
   "kind": "double",
   "outer": "#757575",
   "inner": "#BDBDBD",
   "pulse": false
  },
  "orbit": null
 },
 {
  "id": "dotted",
  "name": "Пунктир",
  "description": "Белый пунктир медленно кружится вокруг аватарки.",
  "rarity": "COMMON",
  "price": 200,
  "style": {
   "kind": "dashed",
   "color": "#FFFFFF",
   "dashes": 18,
   "glow": false,
   "width": 0.08
  },
  "orbit": null
 },
 {
  "id": "rgb",
  "name": "RGB-ободок",
  "description": "Переливается всеми цветами радуги, как игровая клавиатура.",
  "rarity": "UNCOMMON",
  "price": 400,
  "style": {
   "kind": "gradient",
   "colors": [
    "#FF0000",
    "#FFFF00",
    "#00FF00",
    "#00FFFF",
    "#0000FF",
    "#FF00FF"
   ],
   "spin": true,
   "glow": true,
   "pulse": false,
   "width": 0.09
  },
  "orbit": null
 },
 {
  "id": "ocean",
  "name": "Океан",
  "description": "Глубокая синева с бирюзовыми бликами.",
  "rarity": "UNCOMMON",
  "price": 450,
  "style": {
   "kind": "gradient",
   "colors": [
    "#0D47A1",
    "#00B0FF",
    "#80D8FF",
    "#00B0FF"
   ],
   "spin": true,
   "glow": true,
   "pulse": false,
   "width": 0.09
  },
  "orbit": null
 },
 {
  "id": "sunset",
  "name": "Закат",
  "description": "Оранжевый, розовый и фиолетовый, как небо после дождя.",
  "rarity": "UNCOMMON",
  "price": 500,
  "style": {
   "kind": "gradient",
   "colors": [
    "#FF9800",
    "#FF4081",
    "#7C4DFF",
    "#FF4081"
   ],
   "spin": true,
   "glow": true,
   "pulse": false,
   "width": 0.09
  },
  "orbit": null
 },
 {
  "id": "sakura",
  "name": "Сакура",
  "description": "Нежно-розовое кольцо, которое мягко пульсирует.",
  "rarity": "UNCOMMON",
  "price": 550,
  "style": {
   "kind": "gradient",
   "colors": [
    "#FFB7C5",
    "#FF80AB",
    "#FFB7C5"
   ],
   "spin": false,
   "glow": true,
   "pulse": true,
   "width": 0.09
  },
  "orbit": null
 },
 {
  "id": "neon_dash",
  "name": "Неоновый пунктир",
  "description": "Светящийся бирюзовый пунктир.",
  "rarity": "UNCOMMON",
  "price": 600,
  "style": {
   "kind": "dashed",
   "color": "#00E5FF",
   "dashes": 14,
   "glow": true,
   "width": 0.08
  },
  "orbit": null
 },
 {
  "id": "toxic",
  "name": "Токсик",
  "description": "Ядовито-зелёное сияние.",
  "rarity": "RARE",
  "price": 1100,
  "style": {
   "kind": "gradient",
   "colors": [
    "#76FF03",
    "#00C853",
    "#1B5E20",
    "#00C853"
   ],
   "spin": true,
   "glow": true,
   "pulse": false,
   "width": 0.09
  },
  "orbit": null
 },
 {
  "id": "pixel",
  "name": "Пиксельный ободок",
  "description": "Собран из пикселей и подстраивается под цвет вашего баннера.",
  "rarity": "RARE",
  "price": 1200,
  "style": {
   "kind": "pixel",
   "palette": null
  },
  "orbit": null
 },
 {
  "id": "pixel_neon",
  "name": "Пиксельный неон",
  "description": "Яркие разноцветные пиксели в стиле аркады.",
  "rarity": "RARE",
  "price": 1400,
  "style": {
   "kind": "pixel",
   "palette": [
    "#FF1744",
    "#FFEA00",
    "#00E676",
    "#00B0FF",
    "#D500F9"
   ]
  },
  "orbit": null
 },
 {
  "id": "fire",
  "name": "Огненное кольцо",
  "description": "Пламя бежит по кругу.",
  "rarity": "RARE",
  "price": 1500,
  "style": {
   "kind": "gradient",
   "colors": [
    "#FFEB3B",
    "#FF9800",
    "#F44336",
    "#B71C1C",
    "#F44336",
    "#FF9800"
   ],
   "spin": true,
   "glow": true,
   "pulse": false,
   "width": 0.09
  },
  "orbit": null
 },
 {
  "id": "ice",
  "name": "Ледяное кольцо",
  "description": "Холодное сияние и кружащиеся снежинки.",
  "rarity": "RARE",
  "price": 1600,
  "style": {
   "kind": "gradient",
   "colors": [
    "#FFFFFF",
    "#B3E5FC",
    "#4FC3F7",
    "#B3E5FC"
   ],
   "spin": true,
   "glow": true,
   "pulse": false,
   "width": 0.09
  },
  "orbit": {
   "color": "#FFFFFF",
   "count": 6,
   "speed": -1
  }
 },
 {
  "id": "dark_matter",
  "name": "Тёмная материя",
  "description": "Фиолетовая аура вокруг тёмного кольца.",
  "rarity": "EPIC",
  "price": 2200,
  "style": {
   "kind": "double",
   "outer": "#4A148C",
   "inner": "#B388FF",
   "pulse": true
  },
  "orbit": null
 },
 {
  "id": "galaxy",
  "name": "Галактика",
  "description": "Туманность со звёздами, которые вращаются вокруг тебя.",
  "rarity": "EPIC",
  "price": 2400,
  "style": {
   "kind": "gradient",
   "colors": [
    "#311B92",
    "#7C4DFF",
    "#E040FB",
    "#7C4DFF"
   ],
   "spin": true,
   "glow": true,
   "pulse": false,
   "width": 0.09
  },
  "orbit": {
   "color": "#FFFFFF",
   "count": 8,
   "speed": 1
  }
 },
 {
  "id": "electro",
  "name": "Электро",
  "description": "Пульсирующий разряд с летающими искрами.",
  "rarity": "EPIC",
  "price": 2600,
  "style": {
   "kind": "gradient",
   "colors": [
    "#00E5FF",
    "#2979FF",
    "#00E5FF"
   ],
   "spin": false,
   "glow": true,
   "pulse": true,
   "width": 0.09
  },
  "orbit": {
   "color": "#E0F7FA",
   "count": 4,
   "speed": 2
  }
 },
 {
  "id": "rainbow_pulse",
  "name": "Радужный пульс",
  "description": "Радуга, которая бьётся как сердце.",
  "rarity": "EPIC",
  "price": 2800,
  "style": {
   "kind": "gradient",
   "colors": [
    "#FF0000",
    "#FFFF00",
    "#00FF00",
    "#00FFFF",
    "#0000FF",
    "#FF00FF"
   ],
   "spin": true,
   "glow": true,
   "pulse": true,
   "width": 0.09
  },
  "orbit": null
 },
 {
  "id": "gold",
  "name": "Золотое кольцо",
  "description": "Благородный золотой блеск для тех, кто на вершине.",
  "rarity": "LEGENDARY",
  "price": 3500,
  "style": {
   "kind": "gold"
  },
  "orbit": null
 },
 {
  "id": "diamond",
  "name": "Алмазное кольцо",
  "description": "Сверкающие грани и искры вокруг аватарки.",
  "rarity": "LEGENDARY",
  "price": 4500,
  "style": {
   "kind": "gradient",
   "colors": [
    "#FFFFFF",
    "#80DEEA",
    "#B2EBF2",
    "#FFFFFF",
    "#4DD0E1"
   ],
   "spin": true,
   "glow": true,
   "pulse": true,
   "width": 0.09
  },
  "orbit": {
   "color": "#FFFFFF",
   "count": 8,
   "speed": 2
  }
 },
 {
  "id": "royal",
  "name": "Королевская аура",
  "description": "Золото и пурпур, достойные короны.",
  "rarity": "LEGENDARY",
  "price": 6000,
  "style": {
   "kind": "gradient",
   "colors": [
    "#FFD700",
    "#7B1FA2",
    "#FFD700",
    "#7B1FA2"
   ],
   "spin": true,
   "glow": true,
   "pulse": true,
   "width": 0.09
  },
  "orbit": {
   "color": "#FFD700",
   "count": 6,
   "speed": -1
  }
 }
];
export const BANNERS: ShopBanner[] = [
 {
  "id": "fog",
  "name": "Туман",
  "description": "Спокойный серо-голубой градиент.",
  "rarity": "COMMON",
  "price": 150
 },
 {
  "id": "stripes",
  "name": "Полоски",
  "description": "Диагональные полосы цвета морской волны.",
  "rarity": "COMMON",
  "price": 200
 },
 {
  "id": "sunset_sea",
  "name": "Закат над морем",
  "description": "Солнце садится за горизонт.",
  "rarity": "UNCOMMON",
  "price": 600
 },
 {
  "id": "synth_grid",
  "name": "Синтвейв",
  "description": "Неоновая сетка уходит за горизонт.",
  "rarity": "UNCOMMON",
  "price": 700
 },
 {
  "id": "waves",
  "name": "Волны",
  "description": "Несколько слоёв плавно качающихся волн.",
  "rarity": "UNCOMMON",
  "price": 800
 },
 {
  "id": "aurora",
  "name": "Северное сияние",
  "description": "Зелёные и бирюзовые ленты на ночном небе.",
  "rarity": "RARE",
  "price": 1500
 },
 {
  "id": "stars",
  "name": "Звёздное небо",
  "description": "Мерцающие звёзды над тёмной синевой.",
  "rarity": "RARE",
  "price": 1700
 },
 {
  "id": "cyber_city",
  "name": "Киберпанк-город",
  "description": "Ночной город в розово-голубом свете.",
  "rarity": "EPIC",
  "price": 2800
 },
 {
  "id": "lava",
  "name": "Лава",
  "description": "Раскалённые потоки в темноте.",
  "rarity": "EPIC",
  "price": 3200
 },
 {
  "id": "gold_empire",
  "name": "Золотая империя",
  "description": "Вращающиеся золотые лучи на тёмном фоне.",
  "rarity": "LEGENDARY",
  "price": 5000
 }
];
export const frameById = (id?: string | null) => FRAMES.find((f) => f.id === id) ?? null;
export const bannerById = (id?: string | null) => BANNERS.find((b) => b.id === id) ?? null;
