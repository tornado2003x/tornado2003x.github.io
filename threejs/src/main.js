import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { GameState } from './game-state.js';

window.__LAST_HEIR_BOOTED__ = true;

const $ = (id) => document.getElementById(id);
const isMobile = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
const ui = {
  hud: $('hud'), title: $('title-screen'), pause: $('pause-screen'), document: $('document-screen'),
  keypad: $('keypad-screen'), ending: $('ending-screen'), chapter: $('chapter-name'),
  objective: $('objective-text'), inventory: $('inventory-text'), resolve: $('resolve-fill'),
  prompt: $('prompt'), promptText: $('prompt-text'), torch: $('torch-label'), toast: $('toast'),
  boss: $('boss-status'), bossFill: $('boss-fill'), vignette: $('vignette'), flash: $('screen-flash'),
  bootError: $('boot-error'),
};

const SAVE_KEY = 'the-last-heir-threejs-save-v1';
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x090b0f);
scene.fog = new THREE.FogExp2(0x090b0f, 0.026);

const camera = new THREE.PerspectiveCamera(73, window.innerWidth / window.innerHeight, 0.08, 90);
camera.rotation.order = 'YXZ';
camera.position.set(0, 1.65, 5.3);

let renderer;
let controls;
let flashlight;
let game = new GameState(readSave());
let runStarted = false;
let isModal = false;
let torchOn = true;
let sanity = 100;
let bossExposure = 0;
let charles = null;
let charlesLight = null;
let charlesStarted = false;
let charlesDefeatStarted = false;
let registerUnlocked = false;
let nearestInteractable = null;
let toastTimer = 0;
let footstepTimer = 0;
let blinkTimer = 0;
let lowSanityPulse = 0;
let gameTime = 0;

const colliders = [];
const interactions = [];
const flickeringLights = [];
const candles = [];
const movingDust = [];
const pressed = new Set();
const touchAxes = { forward: 0, right: 0 };
const tempForward = new THREE.Vector3();
const tempRight = new THREE.Vector3();
const tempMove = new THREE.Vector3();
const tempTarget = new THREE.Vector3();
const flatCamera = new THREE.Vector3();
const clock = new THREE.Clock();

const seeded = (seed) => () => {
  let t = seed += 0x6D2B79F5;
  t = Math.imul(t ^ t >>> 15, t | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

function readSave() {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null')?.story || {};
  } catch {
    return {};
  }
}

function saveGame() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ story: game.toJSON() }));
  } catch { /* Private browsing may disable storage; the current run still works. */ }
}

function makeStoneTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const random = seeded(23);
  ctx.fillStyle = '#41434a'; ctx.fillRect(0, 0, 512, 512);
  const rowH = 58;
  for (let row = 0; row < 9; row++) {
    const offset = row % 2 ? -46 : 0;
    for (let x = -100, col = 0; x < 560; x += 116, col++) {
      const shade = Math.floor(52 + random() * 32);
      const y = row * rowH - 2;
      ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 7})`;
      ctx.fillRect(x + offset + 2, y + 2, 111 + random() * 5, rowH - 5);
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x + offset, y, 117, 3);
      ctx.fillStyle = 'rgba(173,177,181,.10)'; ctx.fillRect(x + offset + 4, y + 4, 105, 2);
      for (let n = 0; n < 16; n++) {
        const px = x + offset + 7 + random() * 100;
        const py = y + 7 + random() * 40;
        const alpha = .025 + random() * .075;
        ctx.fillStyle = `rgba(${random() > .5 ? 210 : 5},${random() > .5 ? 215 : 10},${random() > .5 ? 222 : 18},${alpha})`;
        ctx.fillRect(px, py, 1 + random() * 6, 1 + random() * 3);
      }
      if (random() > .63) {
        ctx.strokeStyle = 'rgba(9,10,13,.44)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x + offset + 35, y + 9); ctx.lineTo(x + offset + 37, y + 22);
        ctx.lineTo(x + offset + 31, y + 31); ctx.stroke();
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 1.4);
  texture.anisotropy = 4;
  return texture;
}

function makeFloorTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const random = seeded(92);
  ctx.fillStyle = '#24262a'; ctx.fillRect(0, 0, 512, 512);
  const size = 128;
  for (let y = 0; y < 512; y += size) {
    for (let x = 0; x < 512; x += size) {
      const shade = 29 + Math.floor(random() * 16);
      const inset = 4 + random() * 3;
      ctx.fillStyle = `rgb(${shade},${shade + 1},${shade + 3})`;
      ctx.fillRect(x + inset, y + inset, size - inset * 2, size - inset * 2);
      ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(x, y, size, 4);
      ctx.fillRect(x, y, 4, size);
      ctx.fillStyle = 'rgba(155,146,127,.09)'; ctx.fillRect(x + inset + 2, y + inset + 2, size - 2 * inset - 4, 2);
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = `rgba(0,0,0,${.03 + random() * .1})`;
        ctx.fillRect(x + random() * size, y + random() * size, 2 + random() * 12, 1 + random() * 2);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 4);
  texture.anisotropy = 4;
  return texture;
}

const stoneTexture = makeStoneTexture();
const floorTexture = makeFloorTexture();
const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTexture, color: 0xb9b8b4, roughness: .96, bumpMap: stoneTexture, bumpScale: .055 });
const floorMat = new THREE.MeshStandardMaterial({ map: floorTexture, color: 0x92908c, roughness: .98, bumpMap: floorTexture, bumpScale: .075 });
const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x343238, roughness: .98 });
const trimMat = new THREE.MeshStandardMaterial({ color: 0x5c5142, roughness: .85, metalness: .18 });
const ironMat = new THREE.MeshStandardMaterial({ color: 0x24262a, metalness: .78, roughness: .42 });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x37291f, roughness: .88 });
const oldGoldMat = new THREE.MeshStandardMaterial({ color: 0x877044, metalness: .68, roughness: .42 });
const paperMat = new THREE.MeshStandardMaterial({ color: 0xc3b89e, roughness: .95 });
const candleMat = new THREE.MeshStandardMaterial({ color: 0xbcae91, roughness: .85 });
const flameMat = new THREE.MeshStandardMaterial({ color: 0xf3a04d, emissive: 0xff711c, emissiveIntensity: 3.1, roughness: .4 });

function addBox(parent, material, x, y, z, width, height, depth, collider = false) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (collider) colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, active: true });
  return mesh;
}

function addFloor(x, z, width, depth) {
  const floor = new THREE.Mesh(new THREE.BoxGeometry(width, .35, depth), floorMat);
  floor.position.set(x, -.2, z);
  floor.receiveShadow = true;
  scene.add(floor);
}

function addWall(x, y, z, width, height, depth) {
  return addBox(scene, stoneMat, x, y, z, width, height, depth, true);
}

function addRoomWalls() {
  const h = 5.2;
  const y = h / 2;
  // Great hall: broad, high and intentionally empty in the middle.
  addFloor(0, 1, 16, 14);
  addWall(-7.8, y, 1, .4, h, 14); addWall(7.8, y, 1, .4, h, 14);
  addWall(0, y, 7.8, 16, h, .4);
  addWall(-4.9, y, -5.8, 6.2, h, .4); addWall(4.9, y, -5.8, 6.2, h, .4);
  addBox(scene, darkStoneMat, 0, 5.24, 1, 16, .3, 14);

  // Narrow, ribbed passage between the hall and the library.
  addFloor(0, -9.5, 4.4, 7.8);
  addWall(-2.2, y, -9.5, .42, h, 7.8); addWall(2.2, y, -9.5, .42, h, 7.8);
  addBox(scene, darkStoneMat, 0, 5.24, -9.5, 4.4, .3, 7.8);
  for (const z of [-7.4, -9.6, -11.8]) addArch(z);

  // Library: side aisles around a clear route to the cipher door.
  addFloor(0, -17.5, 16, 9.5);
  addWall(-7.8, y, -17.5, .4, h, 9.5); addWall(7.8, y, -17.5, .4, h, 9.5);
  addWall(-5, y, -13.1, 6, h, .4); addWall(5, y, -13.1, 6, h, .4);
  addWall(-5, y, -21.9, 6, h, .4); addWall(5, y, -21.9, 6, h, .4);
  addBox(scene, darkStoneMat, 0, 5.24, -17.5, 16, .3, 9.5);

  // Alchemist's vault, connected through the second door.
  addFloor(0, -29, 16, 14);
  addWall(-7.8, y, -29, .4, h, 14); addWall(7.8, y, -29, .4, h, 14);
  addWall(0, y, -35.8, 16, h, .4);
  addBox(scene, darkStoneMat, 0, 5.24, -29, 16, .3, 14);
}

function addArch(z) {
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x59575a, map: stoneTexture, roughness: .95 });
  for (const x of [-1.75, 1.75]) {
    addBox(scene, pillarMat, x, 2.4, z, .44, 4.8, .48);
    addBox(scene, trimMat, x, .2, z, .67, .4, .72);
    addBox(scene, trimMat, x, 4.7, z, .66, .32, .68);
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(1.48, .17, 7, 24, Math.PI), pillarMat);
  arch.position.set(0, 3.85, z);
  scene.add(arch);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(1.18, .07, 6, 24, Math.PI), trimMat);
  inner.position.set(0, 3.86, z - .04);
  scene.add(inner);
}

function addWallLamp(x, z, side = 1, color = 0xd89556) {
  const holder = new THREE.Group();
  holder.position.set(x, 2.55, z);
  scene.add(holder);
  addBox(holder, ironMat, -side * .13, -.15, 0, .32, .08, .08);
  const flame = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), flameMat);
  flame.scale.set(.7, 1.6, .7); flame.position.set(-side * .28, .04, 0); holder.add(flame);
  const light = new THREE.PointLight(color, 1.45, 7.5, 2.2);
  light.position.set(-side * .3, .15, 0); holder.add(light);
  flickeringLights.push({ light, flame, phase: Math.random() * Math.PI * 2, base: 1.45 });
}

function addPillar(x, z, height = 4.2) {
  const group = new THREE.Group(); group.position.set(x, 0, z); scene.add(group);
  addBox(group, stoneMat, 0, height / 2, 0, .8, height, .8);
  addBox(group, trimMat, 0, .2, 0, 1.05, .4, 1.05);
  addBox(group, trimMat, 0, height - .1, 0, 1.0, .28, 1.0);
}

function createDoor(index, z, plaqueText) {
  const group = new THREE.Group();
  group.position.set(-1.43, 0, z);
  scene.add(group);
  const panel = new THREE.Group(); panel.position.x = 1.43; group.add(panel);
  addBox(panel, woodMat, 0, 1.82, 0, 2.82, 3.64, .18);
  addBox(panel, trimMat, 0, 1.82, .105, 2.58, 3.39, .07);
  for (let i = -1; i <= 1; i++) addBox(panel, woodMat, i * .76, 1.82, .15, .55, 3.16, .09);
  for (const y of [.48, 1.12, 2.48, 3.12]) addBox(panel, ironMat, 0, y, .21, 2.7, .07, .08);
  addBox(panel, oldGoldMat, .92, 1.8, .23, .07, .33, .07);
  const archMat = new THREE.MeshStandardMaterial({ color: 0x666168, map: stoneTexture, roughness: .95 });
  addBox(scene, archMat, -1.78, 1.9, z, .38, 4.15, .48);
  addBox(scene, archMat, 1.78, 1.9, z, .38, 4.15, .48);
  addBox(scene, archMat, 0, 4.02, z, 3.95, .4, .5);
  addBox(scene, trimMat, 0, .16, z, 4.0, .32, .7);
  const plaque = makePlaque(plaqueText);
  plaque.position.set(0, 4.45, z - .27); scene.add(plaque);
  const collider = { minX: -1.48, maxX: 1.48, minZ: z - .18, maxZ: z + .18, active: true };
  colliders.push(collider);
  return { group, panel, collider, open: false, angle: 0, index };
}

function makePlaque(text) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#201d1a'; ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = '#9b8256'; ctx.lineWidth = 2; ctx.strokeRect(4, 4, 504, 88);
  ctx.fillStyle = '#d1c3a5'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '600 30px Georgia'; ctx.fillText(text, 256, 49);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(2.9, .55), new THREE.MeshBasicMaterial({ map, transparent: false }));
}

const doors = {
  hall: createDoor(0, -6.05, 'БИБЛИОТЕКА'),
  vault: createDoor(1, -22.05, 'ЛАБОРАТОРИЯ'),
};

function openDoor(door, instant = false) {
  if (door.open) return;
  door.open = true;
  if (instant) {
    door.angle = -Math.PI * .48;
    door.panel.rotation.y = door.angle;
    door.collider.active = false;
    return;
  }
  door.animating = true;
  playSound('door');
}

function updateDoors(dt) {
  for (const door of Object.values(doors)) {
    if (!door.animating) continue;
    door.angle = THREE.MathUtils.damp(door.angle, -Math.PI * .48, 3.1, dt);
    door.panel.rotation.y = door.angle;
    if (Math.abs(door.angle) > 1.25) { door.collider.active = false; door.animating = false; }
  }
}

function addBookshelf(x, z, rotation = 0) {
  const shelf = new THREE.Group(); shelf.position.set(x, 0, z); shelf.rotation.y = rotation; scene.add(shelf);
  addBox(shelf, woodMat, 0, 1.48, 0, 2.7, 2.96, .44);
  for (const y of [.1, .83, 1.58, 2.33, 2.9]) addBox(shelf, trimMat, 0, y, .25, 2.85, .09, .58);
  const bookColors = [0x55403a, 0x343d3c, 0x5c5140, 0x373a43, 0x674c3d, 0x40382e];
  const random = seeded(33 + Math.floor((x + 10) * 7 + z * -3));
  for (const y of [.49, 1.23, 1.99, 2.62]) {
    let bx = -1.16;
    while (bx < 1.2) {
      const width = .12 + random() * .13;
      const book = new THREE.Mesh(new THREE.BoxGeometry(width, .44 + random() * .19, .29), new THREE.MeshStandardMaterial({ color: bookColors[Math.floor(random() * bookColors.length)], roughness: .91 }));
      book.position.set(bx, y, .27); book.rotation.z = (random() - .5) * .1; shelf.add(book);
      bx += width + .035;
    }
  }
}

function addTable(x, z, width = 2, depth = 1) {
  const group = new THREE.Group(); group.position.set(x, 0, z); scene.add(group);
  addBox(group, woodMat, 0, 1.04, 0, width, .16, depth);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addBox(group, woodMat, sx * (width / 2 - .12), .5, sz * (depth / 2 - .12), .17, 1, .17);
  return group;
}

function addCandlestick(x, z, height = .54, red = false) {
  const group = new THREE.Group(); group.position.set(x, .12, z); scene.add(group);
  const wax = new THREE.MeshStandardMaterial({ color: red ? 0x572a27 : 0xaaa18c, roughness: .9 });
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(.065, .08, height, 8), wax); stick.position.y = height / 2; group.add(stick);
  const flame = new THREE.Mesh(new THREE.SphereGeometry(.055, 8, 6), flameMat); flame.scale.y = 1.8; flame.position.y = height + .07; group.add(flame);
  const light = new THREE.PointLight(red ? 0xff3f27 : 0xffa45a, red ? .7 : .55, red ? 4.5 : 3.5, 2.2);
  light.position.y = height + .14; group.add(light);
  candles.push({ flame, light, phase: Math.random() * 6, base: light.intensity });
}

function addBookModel(x, y, z, color = 0x493631) {
  const group = new THREE.Group(); group.position.set(x, y, z); scene.add(group);
  const cover = new THREE.MeshStandardMaterial({ color, roughness: .88 });
  const book = new THREE.Mesh(new THREE.BoxGeometry(.52, .11, .38), cover); book.rotation.z = -.04; group.add(book);
  const pages = new THREE.Mesh(new THREE.BoxGeometry(.47, .07, .35), paperMat); pages.position.y = .03; pages.rotation.z = -.04; group.add(pages);
  const cross = addBox(group, oldGoldMat, 0, .063, 0, .035, .006, .22);
  return group;
}

function addInteractable({ label, position, mesh, action, enabled = () => true }) {
  const p = new THREE.Vector3(...position);
  interactions.push({ label, position: p, mesh, action, enabled });
}

function buildHall() {
  for (const x of [-6.4, 6.4]) for (const z of [-4, 1.2, 6.1]) addPillar(x, z, 4.35);
  for (const z of [-2.3, 4.7]) {
    addWallLamp(-7.52, z, -1, 0xd5a36d);
    addWallLamp(7.52, z, 1, 0xd5a36d);
  }
  for (const x of [-3.1, 3.1]) { addCandlestick(x, 2.1, .65); addCandlestick(x, -3.2, .65); }
  addBox(scene, darkStoneMat, 0, .18, -1.7, 2.6, .36, 1.25);
  addBox(scene, trimMat, 0, .38, -1.7, 2.35, .08, 1.03);
  const stand = new THREE.Group(); stand.position.set(0, .43, -1.72); scene.add(stand);
  addBox(stand, darkStoneMat, 0, .42, 0, .32, .85, .35);
  addBox(stand, trimMat, 0, .88, 0, 1.05, .1, .78);
  const book = addBookModel(0, 1.0, -1.72, 0x44332f); book.rotation.x = -.06;
  addInteractable({
    label: 'Прочитать дневник отца', position: [0, 1.15, -1.72], mesh: book,
    action: () => showDocument('ДНЕВНИК ОТЦА · 12 НОЯБРЯ 1891', '«Антуан уехал, думая, что проклятие — старое суеверие. Я позволил ему так думать.\n\nШарль де Шани пережил своего сына, своего внука и всех, кто искал правду. В подвале больше нет ответа. Ответ — в книгах алхимика.\n\nКлюч от нижней двери оставил там, где наши предки прятали то, что не могли уничтожить. Не пускай его в дом. Не называй его по имени.»', () => {
      game.readDocument('journal'); saveGame(); syncStoryUI(); openDoor(doors.hall);
      toast('Из библиотеки доносится глухой удар. Дверь открыта.');
    }, '12 / XI / 1891'),
  });
}

function buildLibrary() {
  for (const z of [-14.9, -18.4, -20.1]) {
    addBookshelf(-5.65, z, 0); addBookshelf(5.65, z, 0);
  }
  for (const z of [-15.5, -19.8]) { addWallLamp(-7.5, z, -1, 0xb98252); addWallLamp(7.5, z, 1, 0xb98252); }
  const table = addTable(3.35, -18.7, 2.2, 1.1);
  addBookModel(3.2, 1.17, -18.72, 0x513b30);
  const letter = new THREE.Group(); letter.position.set(3.6, 1.2, -18.7); scene.add(letter);
  const paper = new THREE.Mesh(new THREE.BoxGeometry(.58, .025, .4), paperMat); paper.rotation.y = -.2; letter.add(paper);
  addInteractable({
    label: 'Прочитать письмо алхимика', position: [3.6, 1.25, -18.7], mesh: letter,
    action: () => showDocument('ЛИСТ ИЗ ТРАКТАТА · БЕЗ ДАТЫ', '«Три кольца повторяют порядок нашего рода:\n\nСначала тот, кто основал дом. Затем — тот, кто предал его. И последним — тот, кто унаследовал вину.\n\n2 · 1 · 3\n\nСеребро удержит печать. Кровь укажет на дверь. Не открывай её, пока не будешь готов увидеть того, кто пережил время.»', () => {
      game.readDocument('letter'); saveGame(); syncStoryUI(); toast('На полях проступил знак: 2 · 1 · 3.');
    }, 'БЕЗ ДАТЫ'),
  });

  const keyGroup = new THREE.Group(); keyGroup.position.set(3.9, 1.18, -19.05); scene.add(keyGroup);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .52, 8), oldGoldMat); shaft.rotation.z = Math.PI / 2; keyGroup.add(shaft);
  const bow = new THREE.Mesh(new THREE.TorusGeometry(.11, .035, 8, 16), oldGoldMat); bow.position.x = -.3; keyGroup.add(bow);
  for (const x of [.2, .29]) addBox(keyGroup, oldGoldMat, x, -.07, 0, .07, .13, .07);
  addInteractable({
    label: 'Взять серебряный ключ', position: [3.9, 1.25, -19.05], mesh: keyGroup,
    enabled: () => !game.data.hasSilverKey,
    action: () => {
      game.collectSilverKey(); keyGroup.visible = false; saveGame(); syncStoryUI(); playSound('pickup');
      toast('Серебряный ключ холоден, будто только что из могилы.');
    },
  });

  addBox(scene, darkStoneMat, 0, .5, -20.45, 1.7, 1, .9);
  addBox(scene, trimMat, 0, 1.03, -20.45, 1.92, .1, 1.05);
  const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(.66, .54, .055), ironMat); lockPlate.position.set(0, 1.38, -20.91); scene.add(lockPlate);
  const rune = new THREE.Mesh(new THREE.TorusGeometry(.2, .018, 6, 20), new THREE.MeshStandardMaterial({ color: 0xb39660, emissive: 0x39290f, emissiveIntensity: .6, metalness: .55 }));
  rune.position.set(0, 1.39, -20.86); scene.add(rune);
  addInteractable({
    label: 'Осмотреть печать алхимика', position: [0, 1.4, -20.55], mesh: lockPlate,
    action: () => {
      if (!game.data.alchemistLetterRead) return toast('На печати вырезаны три пустых кольца. Нужно найти подсказку.');
      if (!game.data.hasSilverKey) return toast('Печать реагирует на серебро. Поищите ключ в библиотеке.');
      openKeypad();
    },
  });
}

function buildVault() {
  for (const z of [-26, -33.7]) { addWallLamp(-7.5, z, -1, 0xc55535); addWallLamp(7.5, z, 1, 0xc55535); }
  for (const x of [-5.2, 5.2]) for (const z of [-25.5, -31, -34]) addPillar(x, z, 4.4);
  for (const x of [-4.6, 0, 4.6]) { addCandlestick(x, -25.4, .78, true); addCandlestick(x, -34.1, .78, true); }
  const altar = new THREE.Group(); altar.position.set(0, 0, -34.45); scene.add(altar);
  addBox(altar, darkStoneMat, 0, .53, 0, 2.4, 1.06, 1.25);
  addBox(altar, trimMat, 0, 1.1, 0, 2.6, .13, 1.4);
  for (const x of [-.78, 0, .78]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.2, .022, 6, 20), oldGoldMat);
    ring.position.set(x, 1.19, -.03); altar.add(ring);
  }
  addBookModel(0, 1.21, -34.45, 0x3e2725);
  addInteractable({
    label: 'Открыть родовую книгу', position: [0, 1.47, -34.45], mesh: altar,
    enabled: () => game.data.charlesDefeated && game.data.confessionRead,
    action: () => {
      if (game.complete()) {
        saveGame(); syncStoryUI(); showEnding('complete');
      }
    },
  });

  const confession = new THREE.Group(); confession.position.set(4.35, 1.15, -32.2); scene.add(confession);
  const folded = new THREE.Mesh(new THREE.BoxGeometry(.55, .045, .42), paperMat); folded.rotation.y = .12; confession.add(folded);
  addInteractable({
    label: 'Прочитать признание Шарля', position: [4.35, 1.25, -32.2], mesh: confession,
    enabled: () => game.data.charlesDefeated && !game.data.confessionRead,
    action: () => showDocument('ИСПОВЕДЬ ШАРЛЯ ДЕ ШАНИ', '«Я думал, что смогу остановить смерть. Я лишь отдал ей своё имя.\n\nМой сын, мой внук, каждый наследник — плата за ещё один год. Я называл это любовью к семье, чтобы не произносить настоящее слово.\n\nЕсли ты дошёл сюда, Антуан, не продолжай род. Разорви книгу. Оставь дом пустым. Пусть наша фамилия умрёт вместе со мной.»', () => {
      game.readDocument('confession'); saveGame(); syncStoryUI(); toast('Под обложкой родовой книги что-то зашевелилось.');
    }, '17 / IX / 1521'),
  });

  const start = makeCharles(); start.visible = false; scene.add(start);
  charles = start;
  charlesLight = new THREE.PointLight(0xc73525, 1.4, 7, 2);
  charlesLight.visible = false; scene.add(charlesLight);
}

function makeCharles() {
  const group = new THREE.Group();
  const robe = new THREE.MeshStandardMaterial({ color: 0x100f12, roughness: .62, metalness: .12, emissive: 0x180707, emissiveIntensity: .35 });
  const black = new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: .48 });
  const eyes = new THREE.MeshStandardMaterial({ color: 0xff4130, emissive: 0xff190a, emissiveIntensity: 3.8, roughness: .3 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.3, .78, 2.55, 9, 1), robe); body.position.y = 1.3; group.add(body);
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(.57, 12, 8), robe); shoulders.scale.set(1.35, .67, .76); shoulders.position.y = 2.05; group.add(shoulders);
  const hood = new THREE.Mesh(new THREE.ConeGeometry(.52, .86, 9), black); hood.position.y = 2.72; group.add(hood);
  const face = new THREE.Mesh(new THREE.SphereGeometry(.28, 10, 8), black); face.scale.set(.84, .93, .6); face.position.set(0, 2.46, -.06); group.add(face);
  for (const x of [-.105, .105]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6), eyes); eye.position.set(x, 2.5, -.31); group.add(eye); }
  const sash = new THREE.Mesh(new THREE.TorusGeometry(.34, .045, 6, 12), oldGoldMat); sash.rotation.x = Math.PI / 2; sash.position.y = .68; group.add(sash);
  group.position.set(0, 0, -29.8);
  group.userData.bodyMaterial = robe;
  return group;
}

function buildDust() {
  const random = seeded(801);
  const points = [];
  for (let i = 0; i < 360; i++) {
    const room = Math.floor(random() * 3);
    const zMin = room === 0 ? -5.2 : room === 1 ? -21 : -35;
    const zMax = room === 0 ? 7.2 : room === 1 ? -13.3 : -23;
    points.push(-7 + random() * 14, .3 + random() * 4.3, zMin + random() * (zMax - zMin));
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const material = new THREE.PointsMaterial({ color: 0xd3c6a9, size: .024, transparent: true, opacity: .31, depthWrite: false });
  const dust = new THREE.Points(geometry, material); scene.add(dust); movingDust.push(dust);
}

function buildWorld() {
  addRoomWalls();
  buildHall();
  buildLibrary();
  buildVault();
  buildDust();
  scene.add(new THREE.HemisphereLight(0x6b7382, 0x171311, .34));
  scene.add(new THREE.AmbientLight(0x78808b, .17));
  const moon = new THREE.DirectionalLight(0x7d91a9, .24); moon.position.set(-5, 8, 3); scene.add(moon);
  const eyeLight = new THREE.PointLight(0xbdb9ad, .13, 3.3, 2); camera.add(eyeLight); scene.add(camera);
  flashlight = new THREE.SpotLight(0xffe6bd, 48, 22, Math.PI / 8.5, .52, 1.35);
  flashlight.position.set(0, 0, 0); flashlight.target.position.set(0, 0, -1);
  camera.add(flashlight); camera.add(flashlight.target);
  flashlight.castShadow = false;
  window.__LAST_HEIR_STATUS__ = () => ({
    booted: true,
    runStarted,
    controlsLocked: !!controls?.isLocked,
    player: { x: camera.position.x, z: camera.position.z },
    progress: game.toJSON(),
    charlesVisible: !!charles?.visible,
    canvas: !!renderer?.domElement?.isConnected,
  });
  if (game.data.journalRead) openDoor(doors.hall, true);
  if (game.data.vaultUnlocked) openDoor(doors.vault, true);
  if (game.data.hasSilverKey) {
    const key = interactions.find((item) => item.label === 'Взять серебряный ключ');
    if (key?.mesh) key.mesh.visible = false;
  }
  if (game.data.charlesDefeated) { charlesDefeatedStarted = true; }
  syncStoryUI();
}

function setupRenderer() {
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.35 : 1.65));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = .92;
    $('game-root').prepend(renderer.domElement);
    controls = new PointerLockControls(camera, document.body);
    controls.minPolarAngle = .18; controls.maxPolarAngle = Math.PI - .18;
    controls.pointerSpeed = .8;
    controls.addEventListener('lock', onPointerLock);
    controls.addEventListener('unlock', onPointerUnlock);
    return true;
  } catch (error) {
    console.error(error);
    ui.bootError.textContent = 'Не удалось создать WebGL-сцену. Обновите драйвер видеокарты или откройте игру в актуальном Edge/Chrome.';
    ui.bootError.classList.remove('hidden');
    return false;
  }
}

function syncStoryUI() {
  ui.objective.textContent = game.objective();
  ui.inventory.textContent = game.data.hasSilverKey ? 'СЕРЕБРЯНЫЙ КЛЮЧ' : game.data.journalRead ? 'ДНЕВНИК ОТЦА' : 'ПУСТО';
  const inVault = camera.position.z < -23.2;
  ui.chapter.textContent = inVault ? 'АЛХИМИЧЕСКИЙ ПОДВАЛ' : camera.position.z < -12.8 ? 'БИБЛИОТЕКА' : 'ПОМЕСТЬЕ';
}

function showToast(message, duration = 2700) {
  ui.toast.textContent = message;
  ui.toast.classList.add('show');
  toastTimer = duration;
}

function showDocument(title, text, onRead, date = '—') {
  if (isModal) return;
  isModal = true;
  $('document-title').textContent = title;
  $('document-body').textContent = text;
  $('document-date').textContent = date;
  ui.document.classList.remove('hidden');
  if (runStarted && controls?.isLocked) controls.unlock();
  playSound('paper');
  onRead?.();
}

function closeDocument() {
  ui.document.classList.add('hidden'); isModal = false;
  if (runStarted && !isMobile) controls.lock();
}

function openKeypad() {
  if (isModal) return;
  isModal = true;
  ui.keypad.classList.remove('hidden');
  $('code-feedback').textContent = '';
  $('code-feedback').classList.remove('error');
  $('code-input').value = '';
  if (runStarted && controls.isLocked) controls.unlock();
  window.setTimeout(() => $('code-input').focus(), 40);
}

function closeKeypad() {
  ui.keypad.classList.add('hidden'); isModal = false;
  if (runStarted && !isMobile) controls.lock();
}

function submitCode() {
  const result = game.tryUnlockVault($('code-input').value);
  const feedback = $('code-feedback');
  if (result === 'unlocked') {
    saveGame(); openDoor(doors.vault); syncStoryUI();
    feedback.textContent = 'Печать отозвалась. Дверь начала открываться.';
    window.setTimeout(closeKeypad, 900);
    return;
  }
  feedback.classList.add('error');
  feedback.textContent = result === 'wrong-code' ? 'Кольца не совпали. Посмотрите на письмо ещё раз.' : 'Печати чего-то не хватает.';
  playSound('wrong');
}

function updateInteractPrompt() {
  if (!hasGameFocus()) {
    ui.prompt.classList.add('hidden'); nearestInteractable = null; return;
  }
  camera.getWorldDirection(flatCamera); flatCamera.y = 0; flatCamera.normalize();
  let best = null;
  let bestDistance = Infinity;
  for (const item of interactions) {
    if (!item.enabled()) continue;
    const dx = item.position.x - camera.position.x;
    const dz = item.position.z - camera.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance > 2.75 || distance > bestDistance || distance < .001) continue;
    const dot = (flatCamera.x * dx + flatCamera.z * dz) / distance;
    if (dot < .42) continue;
    best = item; bestDistance = distance;
  }
  nearestInteractable = best;
  if (best) { ui.promptText.textContent = best.label; ui.prompt.classList.remove('hidden'); }
  else ui.prompt.classList.add('hidden');
}

function interact() {
  if (nearestInteractable && hasGameFocus()) nearestInteractable.action();
}

function hasGameFocus() {
  return runStarted && !isModal && (isMobile || !!controls?.isLocked);
}

function onPointerLock() {
  ui.title.classList.add('hidden'); ui.pause.classList.add('hidden');
  if (!isModal) ui.hud.classList.remove('hidden');
  runStarted = true;
  beginAudio();
  updateInteractPrompt();
}

function onPointerUnlock() {
  pressed.clear();
  if (runStarted && !isModal && ui.ending.classList.contains('hidden')) {
    ui.pause.classList.remove('hidden');
  }
  ui.prompt.classList.add('hidden');
}

function beginRun(continueStory = false) {
  if (!continueStory) {
    game = new GameState(); sanity = 100; bossExposure = 0;
    charlesStarted = false; charlesDefeatStarted = false; registerUnlocked = false;
    camera.position.set(0, 1.65, 5.3);
    doors.hall.open = false; doors.hall.angle = 0; doors.hall.panel.rotation.y = 0; doors.hall.collider.active = true; doors.hall.animating = false;
    doors.vault.open = false; doors.vault.angle = 0; doors.vault.panel.rotation.y = 0; doors.vault.collider.active = true; doors.vault.animating = false;
    charles.visible = false; charlesLight.visible = false; charles.scale.setScalar(1);
    const key = interactions.find((item) => item.label === 'Взять серебряный ключ');
    if (key?.mesh) key.mesh.visible = true;
    saveGame();
  } else {
    camera.position.set(0, 1.65, game.data.vaultUnlocked ? -24.4 : game.data.journalRead ? -12 : 5.3);
    if (game.data.charlesDefeated) camera.position.set(0, 1.65, -31.4);
    sanity = 100;
  }
  syncStoryUI(); runStarted = true;
  ui.title.classList.add('hidden'); ui.pause.classList.add('hidden'); ui.hud.classList.remove('hidden');
  if (isMobile) {
    $('game-root').classList.add('mobile-active');
    $('touch-controls').classList.remove('hidden');
    beginAudio();
  } else controls.lock();
}

function handleKey(event, down) {
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'].includes(event.code)) {
    if (down) pressed.add(event.code); else pressed.delete(event.code);
  }
  if (!down || event.repeat) return;
  if (event.code === 'KeyE') { event.preventDefault(); interact(); }
  if (event.code === 'KeyF' && hasGameFocus()) toggleFlashlight();
}

function toggleFlashlight() {
  torchOn = !torchOn; ui.torch.classList.toggle('off', !torchOn); playSound('switch');
  showToast(torchOn ? 'Фонарь снова горит.' : 'Темнота наваливается на вас.', 1200);
}

function canOccupy(x, z) {
  const r = .34;
  if (x < -7.25 || x > 7.25 || z < -35.1 || z > 7.15) return false;
  for (const c of colliders) {
    if (!c.active) continue;
    if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) return false;
  }
  return true;
}

function updateMovement(dt) {
  if (!hasGameFocus()) return;
  const forwardAxis = Number(pressed.has('KeyW')) - Number(pressed.has('KeyS')) + touchAxes.forward;
  const rightAxis = Number(pressed.has('KeyD')) - Number(pressed.has('KeyA')) + touchAxes.right;
  if (!forwardAxis && !rightAxis) { footstepTimer = 0; return; }
  controls.getDirection(tempForward); tempForward.y = 0; tempForward.normalize();
  tempRight.crossVectors(tempForward, camera.up).normalize();
  tempMove.copy(tempForward).multiplyScalar(forwardAxis).addScaledVector(tempRight, rightAxis);
  if (tempMove.lengthSq() > 1) tempMove.normalize();
  const sprint = pressed.has('ShiftLeft') || pressed.has('ShiftRight');
  const speed = sprint ? 4.5 : 2.7;
  const dx = tempMove.x * speed * dt;
  const dz = tempMove.z * speed * dt;
  if (canOccupy(camera.position.x + dx, camera.position.z)) camera.position.x += dx;
  if (canOccupy(camera.position.x, camera.position.z + dz)) camera.position.z += dz;
  footstepTimer += dt;
  if (footstepTimer > (sprint ? .34 : .49)) { footstepTimer = 0; playSound('step'); }
}

function beginCharles() {
  if (charlesStarted || game.data.charlesDefeated || !game.data.vaultUnlocked) return;
  charlesStarted = true; charles.visible = true; charlesLight.visible = true;
  charles.position.set(0, 0, -30.4); charles.rotation.y = 0;
  ui.boss.classList.remove('hidden'); ui.vignette.classList.add('terror');
  $('game-root').classList.add('ending-active');
  playSound('reveal');
  showToast('Антуан… Ты всё-таки вернулся.', 4200);
}

function updateCharles(dt) {
  if (!runStarted || isModal) return;
  if (!game.data.vaultUnlocked || game.data.charlesDefeated) return;
  if (camera.position.z < -23.4) beginCharles();
  if (!charlesStarted || !charles.visible) return;
  const dx = camera.position.x - charles.position.x;
  const dz = camera.position.z - charles.position.z;
  const distance = Math.hypot(dx, dz);
  const dirX = dx / Math.max(distance, .001);
  const dirZ = dz / Math.max(distance, .001);
  camera.getWorldDirection(tempTarget);
  const toCharles = new THREE.Vector3(-dirX, 0, -dirZ);
  const aimed = tempTarget.dot(toCharles) > .73;
  const exposed = torchOn && aimed && distance < 15;

  if (exposed) {
    bossExposure = Math.min(7.2, bossExposure + dt);
    charles.userData.bodyMaterial.emissiveIntensity = 1.3 + Math.sin(gameTime * 6) * .3;
    if (bossExposure > .18 && bossExposure < .35) showToast('Держите луч на нём. Не отводите взгляд.', 2300);
  } else {
    bossExposure = Math.max(0, bossExposure - dt * .12);
    charles.userData.bodyMaterial.emissiveIntensity = .35;
  }
  ui.bossFill.style.width = `${Math.max(0, bossExposure / 7.2 * 100)}%`;
  if (distance > 3.1 && !exposed) {
    const step = Math.min(distance - 2.55, .78 * dt);
    const nextX = charles.position.x + dirX * step;
    const nextZ = charles.position.z + dirZ * step;
    if (canOccupy(nextX, charles.position.z)) charles.position.x = nextX;
    if (canOccupy(charles.position.x, nextZ)) charles.position.z = nextZ;
  }
  charles.rotation.y = Math.atan2(-dirX, -dirZ);
  charlesLight.position.set(charles.position.x, 2.15 + Math.sin(gameTime * 2) * .15, charles.position.z);
  charlesLight.intensity = exposed ? 2.8 : 1.4 + Math.sin(gameTime * 7) * .5;
  const danger = distance < 5.3 && !exposed;
  if (danger) sanity = Math.max(0, sanity - dt * (distance < 2.3 ? 22 : 5.2));
  else sanity = Math.min(100, sanity + dt * 2.2);
  ui.resolve.style.width = `${sanity}%`;
  lowSanityPulse += dt;
  if (sanity < 62) {
    ui.vignette.style.opacity = String(.35 + (62 - sanity) / 145 + Math.sin(lowSanityPulse * 3.4) * .045);
    if (sanity < 28 && blinkTimer <= 0) { blinkTimer = 4 + Math.random() * 4; ui.flash.style.opacity = '.12'; }
  }
  if (blinkTimer > 0) { blinkTimer -= dt; if (blinkTimer <= 0) ui.flash.style.opacity = '0'; }
  if (sanity <= 0) faint();
  if (bossExposure >= 7.2 && !charlesDefeatStarted) defeatCharles();
}

function faint() {
  sanity = 48; camera.position.set(0, 1.65, -24.8);
  charles.position.set(0, 0, -29.8); bossExposure = Math.max(0, bossExposure - 2.2);
  ui.flash.style.opacity = '.75'; window.setTimeout(() => { ui.flash.style.opacity = '0'; }, 260);
  showToast('Вы приходите в себя у входа в лабораторию.', 3000);
}

function defeatCharles() {
  charlesDefeatStarted = true;
  game.defeatCharles(); saveGame(); syncStoryUI();
  ui.boss.classList.add('hidden');
  showToast('Его имя растворяется в огне. Впервые за четыре века.', 4400);
  playSound('burn');
  const startY = charles.position.y;
  const t0 = gameTime;
  const dissolve = () => {
    const elapsed = gameTime - t0;
    charles.scale.setScalar(Math.max(.01, 1 - elapsed * .26));
    charles.position.y = startY - elapsed * .25;
    charlesLight.intensity = Math.max(0, 1.4 - elapsed * .5);
    if (elapsed < 4) requestAnimationFrame(dissolve);
    else {
      charles.visible = false; charlesLight.visible = false;
      ui.vignette.classList.remove('terror'); $('game-root').classList.remove('ending-active');
      syncStoryUI();
    }
  };
  requestAnimationFrame(dissolve);
}

function showEnding(mode) {
  runStarted = false;
  $('game-root').classList.remove('mobile-active');
  $('touch-controls').classList.add('hidden');
  if (controls?.isLocked) controls.unlock();
  isModal = true;
  if (mode === 'complete') {
    $('ending-title').textContent = 'Имя, данное огню';
    $('ending-copy').textContent = 'Антуан закрыл книгу и поднёс к ней пламя.\n\nДом продолжал стоять. Род де Шани — нет.\n\nЗа окнами впервые за много столетий занялся рассвет.';
  } else {
    $('ending-title').textContent = 'Кровь помнит';
    $('ending-copy').textContent = 'Свет погас. На последней странице появилось новое имя.\n\nТвоё.';
  }
  ui.ending.classList.remove('hidden'); ui.hud.classList.add('hidden');
}

function restartFromEnding() {
  isModal = false; ui.ending.classList.add('hidden'); ui.hud.classList.remove('hidden');
  game = new GameState(); sanity = 100; bossExposure = 0; charlesStarted = false; charlesDefeatStarted = false;
  camera.position.set(0, 1.65, 5.3); charles.visible = false; charlesLight.visible = false;
  doors.hall.open = false; doors.hall.angle = 0; doors.hall.panel.rotation.y = 0; doors.hall.collider.active = true;
  doors.vault.open = false; doors.vault.angle = 0; doors.vault.panel.rotation.y = 0; doors.vault.collider.active = true;
  const key = interactions.find((item) => item.label === 'Взять серебряный ключ'); if (key?.mesh) key.mesh.visible = true;
  saveGame(); syncStoryUI(); runStarted = true;
  if (isMobile) { $('game-root').classList.add('mobile-active'); $('touch-controls').classList.remove('hidden'); beginAudio(); }
  else controls.lock();
}

function rotateTouchView(dx, dy) {
  const view = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
  view.y -= dx * .0045;
  view.x = THREE.MathUtils.clamp(view.x - dy * .0045, -(Math.PI / 2 - .18), Math.PI / 2 - .18);
  camera.quaternion.setFromEuler(view);
}

function setupTouchControls() {
  if (!isMobile) return;
  const look = $('touch-look');
  let lookId = null, lastX = 0, lastY = 0;
  look.addEventListener('touchstart', (event) => {
    if (!hasGameFocus() || lookId !== null) return;
    const touch = event.changedTouches[0];
    lookId = touch.identifier; lastX = touch.clientX; lastY = touch.clientY;
    event.preventDefault();
  }, { passive: false });
  look.addEventListener('touchmove', (event) => {
    if (lookId === null || !hasGameFocus()) return;
    const touch = Array.from(event.touches).find((item) => item.identifier === lookId);
    if (!touch) return;
    rotateTouchView(touch.clientX - lastX, touch.clientY - lastY);
    lastX = touch.clientX; lastY = touch.clientY;
    event.preventDefault();
  }, { passive: false });
  const releaseLook = (event) => {
    if (Array.from(event.changedTouches).some((touch) => touch.identifier === lookId)) lookId = null;
  };
  look.addEventListener('touchend', releaseLook, { passive: false });
  look.addEventListener('touchcancel', releaseLook, { passive: false });

  const stick = $('touch-stick'), knob = $('touch-stick-knob');
  let stickId = null;
  const updateStick = (touch) => {
    const rect = stick.getBoundingClientRect();
    const max = rect.width * .31;
    const dx = touch.clientX - (rect.left + rect.width / 2);
    const dy = touch.clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(dx, dy) || 1, scale = Math.min(1, max / length);
    const x = dx * scale, y = dy * scale;
    touchAxes.right = x / max; touchAxes.forward = -y / max;
    knob.style.transform = `translate(${x}px,${y}px)`;
  };
  const resetStick = () => { stickId = null; touchAxes.right = 0; touchAxes.forward = 0; knob.style.transform = ''; };
  stick.addEventListener('touchstart', (event) => {
    if (!hasGameFocus() || stickId !== null) return;
    const touch = event.changedTouches[0]; stickId = touch.identifier; updateStick(touch); event.preventDefault();
  }, { passive: false });
  stick.addEventListener('touchmove', (event) => {
    const touch = Array.from(event.touches).find((item) => item.identifier === stickId);
    if (touch) { updateStick(touch); event.preventDefault(); }
  }, { passive: false });
  const releaseStick = (event) => {
    if (Array.from(event.changedTouches).some((touch) => touch.identifier === stickId)) resetStick();
  };
  stick.addEventListener('touchend', releaseStick, { passive: false });
  stick.addEventListener('touchcancel', releaseStick, { passive: false });

  $('touch-interact').addEventListener('pointerdown', (event) => { event.preventDefault(); interact(); });
  $('touch-flashlight').addEventListener('pointerdown', (event) => { event.preventDefault(); if (hasGameFocus()) toggleFlashlight(); });
  const sprint = $('touch-sprint');
  const stopSprint = () => { pressed.delete('ShiftLeft'); sprint.classList.remove('pressed'); };
  sprint.addEventListener('pointerdown', (event) => { event.preventDefault(); if (!hasGameFocus()) return; pressed.add('ShiftLeft'); sprint.classList.add('pressed'); sprint.setPointerCapture(event.pointerId); });
  sprint.addEventListener('pointerup', stopSprint); sprint.addEventListener('pointercancel', stopSprint); sprint.addEventListener('lostpointercapture', stopSprint);
}

function pauseOrResume() {
  if (isMobile) {
    if (ui.pause.classList.contains('hidden')) {
      isModal = true; pressed.clear(); touchAxes.forward = 0; touchAxes.right = 0; ui.pause.classList.remove('hidden');
    } else { isModal = false; ui.pause.classList.add('hidden'); }
  } else if (controls?.isLocked) controls.unlock();
}

function updateWorld(dt) {
  gameTime += dt;
  for (const item of flickeringLights) {
    const f = .88 + Math.sin(gameTime * 8 + item.phase) * .08 + Math.sin(gameTime * 19 + item.phase * 2) * .035;
    item.light.intensity = item.base * f;
    item.flame.scale.y = 1.55 + f * .12;
  }
  for (const item of candles) {
    const f = .88 + Math.sin(gameTime * 11 + item.phase) * .1 + Math.sin(gameTime * 23 + item.phase) * .04;
    item.light.intensity = item.base * f;
    item.flame.scale.y = 1.65 + f * .18;
  }
  for (const dust of movingDust) dust.rotation.y = Math.sin(gameTime * .08) * .025;
  if (flashlight) flashlight.intensity = torchOn ? 48 : 0;
  updateDoors(dt);
  updateMovement(dt);
  updateCharles(dt);
  updateInteractPrompt();
  if (toastTimer > 0) { toastTimer -= dt * 1000; if (toastTimer <= 0) ui.toast.classList.remove('show'); }
  syncChapterOnly();
}

function syncChapterOnly() {
  const inVault = camera.position.z < -23.2;
  const next = inVault ? 'АЛХИМИЧЕСКИЙ ПОДВАЛ' : camera.position.z < -12.8 ? 'БИБЛИОТЕКА' : 'ПОМЕСТЬЕ';
  if (ui.chapter.textContent !== next) ui.chapter.textContent = next;
}

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), .05);
  updateWorld(dt);
  if (renderer) renderer.render(scene, camera);
}

// Small, generated soundscape: a low drone, filtered wind, and quiet action cues.
let audioContext = null;
let droneGain = null;
let windGain = null;

function beginAudio() {
  if (audioContext) { if (audioContext.state === 'suspended') audioContext.resume(); return; }
  try {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const master = audioContext.createGain(); master.gain.value = .46; master.connect(audioContext.destination);
    droneGain = audioContext.createGain(); droneGain.gain.value = .018; droneGain.connect(master);
    for (const [frequency, detune] of [[43, -5], [57, 4], [85, -11]]) {
      const oscillator = audioContext.createOscillator(); oscillator.type = 'sine'; oscillator.frequency.value = frequency; oscillator.detune.value = detune;
      oscillator.connect(droneGain); oscillator.start();
    }
    const bufferSize = audioContext.sampleRate * 2;
    const buffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
    const data = buffer.getChannelData(0); for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * .25;
    const noise = audioContext.createBufferSource(); noise.buffer = buffer; noise.loop = true;
    const filter = audioContext.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 230;
    windGain = audioContext.createGain(); windGain.gain.value = .08;
    noise.connect(filter); filter.connect(windGain); windGain.connect(master); noise.start();
  } catch { /* Sound is optional; gameplay remains playable when audio is unavailable. */ }
}

function playSound(kind) {
  if (!audioContext || audioContext.state !== 'running') return;
  const now = audioContext.currentTime;
  const tones = {
    step: [68 + Math.random() * 22, .075, 'triangle', .12],
    pickup: [520, .24, 'sine', .15],
    paper: [220, .13, 'triangle', .08],
    switch: [360, .055, 'square', .045],
    wrong: [92, .34, 'sawtooth', .12],
    door: [48, .8, 'triangle', .22],
    reveal: [37, 2.2, 'sine', .32],
    burn: [185, 1.5, 'triangle', .25],
  }[kind];
  if (!tones) return;
  const [frequency, duration, type, volume] = tones;
  const oscillator = audioContext.createOscillator(); const gain = audioContext.createGain();
  oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, now);
  if (kind === 'door' || kind === 'reveal') oscillator.frequency.exponentialRampToValueAtTime(Math.max(19, frequency * .47), now + duration);
  if (kind === 'pickup') oscillator.frequency.exponentialRampToValueAtTime(780, now + duration);
  gain.gain.setValueAtTime(volume, now); gain.gain.exponentialRampToValueAtTime(.001, now + duration);
  oscillator.connect(gain); gain.connect(audioContext.destination); oscillator.start(now); oscillator.stop(now + duration + .02);
}

function refreshContinueButton() {
  const hasSave = Object.values(game.toJSON()).some(Boolean);
  $('continue-button').classList.toggle('hidden', !hasSave);
}

if (setupRenderer()) {
  setupTouchControls();
  buildWorld();
  frame();
  refreshContinueButton();
  $('start-button').addEventListener('click', () => beginRun(false));
  $('continue-button').addEventListener('click', () => beginRun(true));
  $('resume-button').addEventListener('click', () => { if (isMobile) pauseOrResume(); else controls.lock(); });
  $('pause-button').addEventListener('click', pauseOrResume);
  $('restart-button').addEventListener('click', () => beginRun(false));
  $('close-document').addEventListener('click', closeDocument);
  $('cancel-code').addEventListener('click', closeKeypad);
  $('submit-code').addEventListener('click', submitCode);
  $('code-input').addEventListener('keydown', (event) => { if (event.key === 'Enter') submitCode(); });
  $('ending-restart').addEventListener('click', restartFromEnding);
  document.addEventListener('keydown', (event) => handleKey(event, true));
  document.addEventListener('keyup', (event) => handleKey(event, false));
  window.addEventListener('blur', () => pressed.clear());
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.35 : 1.65)); renderer.setSize(window.innerWidth, window.innerHeight);
  });
  window.addEventListener('error', (event) => console.error('Game error:', event.error || event.message));
} else {
  refreshContinueButton();
}
