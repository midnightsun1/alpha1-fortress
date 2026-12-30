import {campaign, corridor, bosses, bossModel} from './campaign.js'
import { flight } from './flight.js'
import { instruments } from './instruments.js'
// Alpha1 Fortress 3D — original isometric 3D fortress shooter (personal build)
import { createEffects } from './effects.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

function __startGame() {

const params = new URLSearchParams(location.search);
// running as the Android app (Capacitor): hide the status bar for a full-screen game
try { window.Capacitor?.Plugins?.StatusBar?.hide?.(); } catch (e) {}
const SHOT = import.meta.env.DEV && params.has('shot');
const GOD = import.meta.env.DEV && params.has('god');           // test only: player cannot die          // auto-play for screenshots
let camMode = params.get('cam') === 'chase' ? 'chase' : 'iso';

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: SHOT });
const TOUCH = matchMedia('(pointer: coarse)').matches;
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, TOUCH ? 1.25 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
{
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#070a24'); gr.addColorStop(0.55, '#120a2e'); gr.addColorStop(1, '#04030c');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  for (const [x, y, r, col] of [[120, 140, 220, 'rgba(90,40,160,0.35)'], [400, 90, 180, 'rgba(30,90,200,0.30)'], [330, 330, 240, 'rgba(160,30,110,0.22)'], [60, 420, 160, 'rgba(20,120,170,0.20)']]) {
    const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, 512, 512);
  }
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.8})`; g.fillRect(Math.random() * 512, Math.random() * 512, Math.random() < 0.1 ? 2 : 1, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; scene.background = t;
}
scene.fog = new THREE.Fog(0x0b0820, 95, 175);
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.35; }

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.5, 400);
// Off-axis perspective keeps the foreground left and both rails converging upward.
const deckCam = new THREE.PerspectiveCamera(46,1,.5,400);
let yaw=0, pitch=0, distance=0;
function fitDeck(){
  const w=innerWidth,h=innerHeight,a=w/h,portrait=a<1;
  const aspect=portrait?Math.min(.78,Math.max(.43,a)):a;
  const anchor=portrait?.30:.39;
  pitch=portrait?.57:.61;
  yaw=Math.atan((.80-anchor)*Math.sin(pitch)*aspect/.63);
  distance=portrait?24.5/aspect:32;
  deckCam.setViewOffset(w,h,w*(.5-anchor),h*(.5-.63),w,h);
}
fitDeck();
let view = camera;

const composer = new EffectComposer(renderer);
const rp = new RenderPass(scene, camera); composer.addPass(rp);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.75, 0.45, 0.8);
composer.addPass(bloom);
composer.addPass(new OutputPass());

addEventListener('resize', () => { fitDeck();
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  if (paused) composer.render();
});

// ---------------------------------------------------------------- lights
scene.add(new THREE.HemisphereLight(0x8fb4ff, 0x1a1030, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);      // straight down => altitude shadow cue
sun.castShadow = true;

sun.shadow.mapSize.setScalar(TOUCH ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 70 });
sun.shadow.bias = -0.0015;
scene.add(sun, sun.target);
const key = new THREE.DirectionalLight(0xbfd8ff, 1.3);
key.position.set(-12, 10, 14);
scene.add(key);

// stars
{
  const g = new THREE.BufferGeometry(), n = 1500, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = 160 + Math.random() * 60, t = Math.random() * Math.PI * 2, u = Math.random() * 0.9 + 0.05;
    p[i * 3] = Math.cos(t) * r * Math.sin(u * Math.PI); p[i * 3 + 1] = -20 + Math.cos(u * Math.PI) * r * 0.6; p[i * 3 + 2] = Math.sin(t) * r * Math.sin(u * Math.PI);
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  var stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.9, sizeAttenuation: true, fog: false }));
  scene.add(stars);
}

// ---------------------------------------------------------------- shared geometry (reused, never disposed)
const GEO = {
  flame: new THREE.ConeGeometry(0.11, 0.9, 10, 1, true), core: new THREE.SphereGeometry(0.05, 8, 6), nav: new THREE.SphereGeometry(0.05, 6, 5),
  shot: new THREE.BoxGeometry(0.09, 0.09, 1.4), ebul: new THREE.SphereGeometry(1, 10, 8), flash: new THREE.SphereGeometry(1, 12, 8),
  mslBody: new THREE.CylinderGeometry(0.07, 0.07, 0.7, 8), mslTip: new THREE.ConeGeometry(0.07, 0.22, 8), mslFlame: new THREE.ConeGeometry(0.06, 0.5, 8, 1, true),
  capsule: new THREE.CylinderGeometry(0.42, 0.42, 0.9, 16), capRing: new THREE.TorusGeometry(0.62, 0.05, 6, 24), shield: new THREE.SphereGeometry(2.3, 24, 16),
};
// ---------------------------------------------------------------- ship models (original designs)
function modelFaces(model = 'viper') {
  if (model === 'talon') return talonFaces();
  if (model === 'bastion') return bastionFaces();
  const F = [];
  const m = pts => pts.map(([x, y, z]) => [-x, y, z]);
  const N = [0, -2.1, 0.06];
  const T1 = [0, -0.95, 0.30], T2 = [0, 0.55, 0.36], T3 = [0, 1.2, 0.24];
  const S1 = [-0.24, -0.95, 0.06], S2 = [-0.34, 0.55, 0.06], S3 = [-0.30, 1.2, 0.06];
  const B1 = [0, -0.95, -0.13], B2 = [0, 0.55, -0.17], B3 = [0, 1.2, -0.11];
  for (const side of [q => q, m]) {
    F.push([side([N, T1, S1]), 'hull'], [side([T1, T2, S2, S1]), 'hull'], [side([T2, T3, S3, S2]), 'hull'],
      [side([N, S1, B1]), 'belly'], [side([S1, S2, B2, B1]), 'belly'], [side([S2, S3, B3, B2]), 'belly'],
      [side([[-0.30, -0.55, 0.07], [-0.85, 0.05, 0.05], [-1.70, 0.75, 0.02], [-1.72, 1.02, 0.02], [-0.32, 1.0, 0.07]]), 'wing'],
      [side([[-0.30, -0.55, 0.077], [-0.85, 0.05, 0.057], [-0.92, 0.20, 0.057], [-0.36, -0.30, 0.077]]), 'stripe'],
      [side([[-1.70, 0.75, 0.027], [-1.72, 1.02, 0.027], [-1.62, 1.02, 0.027], [-1.58, 0.82, 0.027]]), 'tip'],
      [side([[-0.20, -1.35, 0.10], [-0.62, -1.02, 0.08], [-0.58, -0.92, 0.08], [-0.22, -1.02, 0.10]]), 'wing'],
      [side([[-0.30, 0.45, 0.20], [-0.30, 1.18, 0.20], [-0.66, 1.30, 0.85], [-0.58, 0.95, 0.85]]), 'fin'],
      [side([[-0.58, 0.95, 0.86], [-0.66, 1.30, 0.86], [-0.63, 1.28, 0.78], [-0.56, 0.98, 0.78]]), 'stripe'],
      [side([[-0.34, 0.05, 0.06], [-0.46, 0.20, 0.04], [-0.46, 0.55, 0.04], [-0.34, 0.55, 0.06]]), 'intake']);
  }
  const C0 = [0, -1.45, 0.22], C1 = [0, -0.85, 0.44], C2 = [0, -0.25, 0.38], CL = [-0.15, -0.85, 0.28], CR = [0.15, -0.85, 0.28];
  F.push([[C0, C1, CL], 'glass'], [[C0, C1, CR], 'glass'], [[C1, C2, CL], 'glass'], [[C1, C2, CR], 'glass']);
  F.push([[T3, [0.30, 1.2, 0.06], B3, S3], 'engine']);
  return F;
}
// Talon: needle-nosed interceptor, swept rear wings, single tall fin
function talonFaces() {
  const F = [], m = pts => pts.map(([x, y, z]) => [-x, y, z]);
  const N = [0, -2.7, 0.05], T1 = [0, -1.1, 0.24], T2 = [0, 0.7, 0.28], T3 = [0, 1.35, 0.2];
  const S1 = [-0.18, -1.1, 0.05], S2 = [-0.27, 0.7, 0.05], S3 = [-0.24, 1.35, 0.05];
  const B1 = [0, -1.1, -0.11], B2 = [0, 0.7, -0.14], B3 = [0, 1.35, -0.1];
  for (const side of [q => q, m]) {
    F.push([side([N, T1, S1]), 'hull'], [side([T1, T2, S2, S1]), 'hull'], [side([T2, T3, S3, S2]), 'hull'],
      [side([N, S1, B1]), 'belly'], [side([S1, S2, B2, B1]), 'belly'], [side([S2, S3, B3, B2]), 'belly'],
      [side([[-0.25, -0.1, 0.06], [-1.45, 1.05, 0.0], [-1.47, 1.3, 0.0], [-0.27, 1.2, 0.06]]), 'wing'],
      [side([[-0.25, -0.1, 0.067], [-1.45, 1.05, 0.007], [-1.36, 1.08, 0.007], [-0.25, 0.08, 0.067]]), 'stripe'],
      [side([[-1.45, 1.05, 0.008], [-1.47, 1.3, 0.008], [-1.38, 1.3, 0.008], [-1.36, 1.12, 0.008]]), 'tip'],
      [side([[-0.15, -1.7, 0.08], [-0.58, -1.3, 0.06], [-0.55, -1.2, 0.06], [-0.16, -1.3, 0.08]]), 'wing'],
      [side([[-0.27, 0.2, 0.06], [-0.36, 0.35, 0.04], [-0.36, 0.7, 0.04], [-0.27, 0.7, 0.06]]), 'intake']);
  }
  F.push([[[0, 0.45, 0.27], [0, 1.32, 0.21], [0, 1.5, 1.05], [0, 1.0, 1.05]], 'fin'], [[[0, 1.02, 1.06], [0, 1.5, 1.06], [0, 1.48, 0.95], [0, 1.05, 0.95]], 'stripe']);
  const C0 = [0, -1.75, 0.18], C1 = [0, -1.05, 0.4], C2 = [0, -0.35, 0.34], CL = [-0.12, -1.05, 0.25], CR = [0.12, -1.05, 0.25];
  F.push([[C0, C1, CL], 'glass'], [[C0, C1, CR], 'glass'], [[C1, C2, CL], 'glass'], [[C1, C2, CR], 'glass']);
  F.push([[T3, [0.24, 1.35, 0.05], B3, S3], 'engine']);
  return F;
}
// Bastion: wide heavy gunship, straight wings, twin wing-mounted engines
function bastionFaces() {
  const F = [], m = pts => pts.map(([x, y, z]) => [-x, y, z]);
  const N = [0, -1.8, 0.1], T1 = [0, -0.8, 0.44], T2 = [0, 0.6, 0.48], T3 = [0, 1.25, 0.34];
  const S1 = [-0.44, -0.8, 0.08], S2 = [-0.56, 0.6, 0.08], S3 = [-0.5, 1.25, 0.08];
  const B1 = [0, -0.8, -0.24], B2 = [0, 0.6, -0.28], B3 = [0, 1.25, -0.2];
  for (const side of [q => q, m]) {
    F.push([side([N, T1, S1]), 'hull'], [side([T1, T2, S2, S1]), 'hull'], [side([T2, T3, S3, S2]), 'hull'],
      [side([N, S1, B1]), 'belly'], [side([S1, S2, B2, B1]), 'belly'], [side([S2, S3, B3, B2]), 'belly'],
      [side([[-0.52, -0.35, 0.1], [-2.05, 0.15, 0.06], [-2.1, 0.85, 0.06], [-0.54, 1.0, 0.1]]), 'wing'],
      [side([[-0.52, -0.35, 0.107], [-2.05, 0.15, 0.067], [-2.05, 0.3, 0.067], [-0.52, -0.18, 0.107]]), 'stripe'],
      [side([[-2.05, 0.15, 0.068], [-2.1, 0.85, 0.068], [-1.95, 0.85, 0.068], [-1.92, 0.2, 0.068]]), 'tip'],
      // engine nacelle (top, outer side, front)
      [side([[-0.95, -0.35, 0.36], [-1.3, -0.35, 0.36], [-1.3, 1.2, 0.36], [-0.95, 1.2, 0.36]]), 'hull'],
      [side([[-1.3, -0.35, 0.06], [-1.3, 1.2, 0.06], [-1.3, 1.2, 0.36], [-1.3, -0.35, 0.36]]), 'belly'],
      [side([[-0.95, -0.35, 0.06], [-1.3, -0.35, 0.06], [-1.3, -0.35, 0.36], [-0.95, -0.35, 0.36]]), 'intake'],
      [side([[-0.95, 1.2, 0.06], [-1.3, 1.2, 0.06], [-1.3, 1.2, 0.36], [-0.95, 1.2, 0.36]]), 'engine'],
      [side([[-1.12, 0.55, 0.36], [-1.12, 1.2, 0.36], [-1.2, 1.38, 1.0], [-1.18, 1.0, 1.0]]), 'fin'],
      [side([[-0.56, 0.0, 0.08], [-0.72, 0.15, 0.06], [-0.72, 0.6, 0.06], [-0.56, 0.6, 0.08]]), 'intake']);
  }
  const C0 = [0, -1.3, 0.3], C1 = [0, -0.7, 0.62], C2 = [0, -0.05, 0.56], CL = [-0.24, -0.7, 0.42], CR = [0.24, -0.7, 0.42];
  F.push([[C0, C1, CL], 'glass'], [[C0, C1, CR], 'glass'], [[C1, C2, CL], 'glass'], [[C1, C2, CR], 'glass']);
  F.push([[T3, [0.5, 1.25, 0.08], B3, S3], 'engine']);
  return F;
}
const MODEL_FX = {            // flame nozzles [x, y(up), z(back)] and wing-tip lights
  viper: { flames: [[-0.14, 0.07, 1.22], [0.14, 0.07, 1.22]], tips: 1.71, tipZ: 0.9 },
  talon: { flames: [[0, 0.1, 1.36]], tips: 1.46, tipZ: 1.2 },
  bastion: { flames: [[-1.12, 0.21, 1.21], [1.12, 0.21, 1.21], [0, 0.13, 1.26]], tips: 2.08, tipZ: 0.5 },
};

const PAL = {
  talon: { hull: 0xe9eef2, belly: 0x5b6270, wing: 0xffc21a, stripe: 0xff3b3b, tip: 0xffffff, fin: 0xff9a1a, intake: 0x1a1d26, glass: 0x4fd8ff, engine: 0x30343e, flame: 0x6fd8ff, glow: 0xffd23a },
  bastion: { hull: 0x9aa89f, belly: 0x4a5650, wing: 0x55b866, stripe: 0xffd23a, tip: 0xffffff, fin: 0x3f8f4a, intake: 0x1a2019, glass: 0xff9a3a, engine: 0x2c332e, flame: 0xffb03a, glow: 0x6dff8a },
  player: { hull: 0xdfe9f5, belly: 0x5d6b80, wing: 0x2fd8ff, stripe: 0xff9a1f, tip: 0xffffff, fin: 0x24b6e6, intake: 0x1a2233, glass: 0xffc23a, engine: 0x30384a, flame: 0xff8a1f, glow: 0x38e8ff },
  enemy: { hull: 0x3a2140, belly: 0x1d1020, wing: 0xff3bb0, stripe: 0xffe23a, tip: 0xffffff, fin: 0xd92a92, intake: 0x0e0810, glass: 0x7dff6b, engine: 0x221828, flame: 0xc46bff, glow: 0xff3bb0 },
};

function buildShip(palName, model = 'viper') {
  const pal = PAL[palName], fx = MODEL_FX[model];
  const groups = {};
  for (const [pts, role] of modelFaces(model)) {
    const cat = role === 'glass' ? 'glass' : role === 'stripe' ? 'accent' : 'body';
    (groups[cat] ||= { pos: [], col: [] });
    const c = new THREE.Color(pal[role]);
    // model (x right, y back, z up) -> three (x, y=z, z=y)
    const v = pts.map(([x, y, z]) => [x, z, y]);
    for (let i = 1; i < v.length - 1; i++) for (const p of [v[0], v[i], v[i + 1]]) { groups[cat].pos.push(...p); groups[cat].col.push(c.r, c.g, c.b); }
  }
  const mats = {
    body: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, metalness: 0.35, roughness: 0.45 }),
    accent: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, emissive: pal.stripe, emissiveIntensity: 0.35 }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, metalness: 0.9, roughness: 0.1, emissive: pal.glass, emissiveIntensity: 0.45 }),
  };
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  for (const k in groups) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(groups[k].pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(groups[k].col, 3));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, mats[k]); mesh.castShadow = true; body.add(mesh);
  }
  // engine flames
  const flames = [];
  const flameMat = new THREE.MeshBasicMaterial({ color: pal.flame, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const [x, y, z] of fx.flames) {
    const f = new THREE.Mesh(GEO.flame, flameMat);
    f.rotation.x = Math.PI / 2; f.position.set(x, y, z + 0.43); body.add(f); flames.push(f);
    const core = new THREE.Mesh(GEO.core, M.engineCore); core.position.set(x, y, z); body.add(core);
  }
  for (const [x, c] of [[-fx.tips, M.navL], [fx.tips, M.navR]]) {
    const l = new THREE.Mesh(GEO.nav, c); l.position.set(x, 0.04, fx.tipZ); body.add(l);
  }
  root.userData = { body, flames };
  return root;
}

// ---------------------------------------------------------------- textures & shared materials
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function deckDraw(g, glow) {
  g.fillStyle = glow ? '#000' : '#172340'; g.fillRect(0, 0, 256, 256);
  if (!glow) {
    for (const [x, y, w, h, c] of [[8, 8, 116, 116, '#1d2b4e'], [132, 8, 116, 116, '#1a2747'], [8, 132, 116, 116, '#1a2747'], [132, 132, 116, 116, '#1f2e52']]) {
      g.fillStyle = c; g.fillRect(x, y, w, h);
      const lg = g.createLinearGradient(x, y, x + w, y + h); lg.addColorStop(0, 'rgba(255,255,255,0.06)'); lg.addColorStop(1, 'rgba(0,0,0,0.18)'); g.fillStyle = lg; g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(160,190,255,0.35)'; for (const [rx, ry] of [[x + 6, y + 6], [x + w - 9, y + 6], [x + 6, y + h - 9], [x + w - 9, y + h - 9]]) g.fillRect(rx, ry, 3, 3);
    }
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(40, 176, 48, 6); g.fillRect(170, 50, 6, 48);
  }
  g.strokeStyle = glow ? 'rgba(70,170,255,0.9)' : 'rgba(80,140,255,0.55)'; g.lineWidth = glow ? 2 : 3;
  g.strokeRect(1, 1, 254, 254); g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
}
const gridTex = canvasTex(256, 256, g => deckDraw(g, false));
const gridGlow = canvasTex(256, 256, g => deckDraw(g, true));
for (const t of [gridTex, gridGlow]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5.5, 7.5); }
// platform hull side: dark plating with lit windows
function hullDraw(g, glow) {
  g.fillStyle = glow ? '#000' : '#151b2c'; g.fillRect(0, 0, 256, 128);
  if (!glow) { g.fillStyle = '#1c2438'; for (let y = 8; y < 128; y += 30) g.fillRect(0, y, 256, 14); }
  for (let x = 10; x < 256; x += 24) for (let y = 14; y < 128; y += 30) {
    if (Math.random() < 0.55) { g.fillStyle = glow ? (Math.random() < 0.5 ? '#ffd27a' : '#7ffcff') : '#2b3550'; g.fillRect(x, y, 10, 4); }
  }
  if (glow) { g.fillStyle = '#38e8ff'; g.fillRect(0, 0, 256, 2); }
}
const hullTex = canvasTex(256, 128, g => hullDraw(g, false)), hullGlow = canvasTex(256, 128, g => hullDraw(g, true));
for (const t of [hullTex, hullGlow]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 1); }
// wall panels with neon trim
function wallDraw(g, glow) {
  g.fillStyle = glow ? '#000' : '#56688e'; g.fillRect(0, 0, 128, 128);
  if (!glow) {
    g.fillStyle = '#62759e'; g.fillRect(4, 4, 58, 58); g.fillRect(66, 66, 58, 58); g.fillStyle = '#4c5d82'; g.fillRect(66, 4, 58, 58); g.fillRect(4, 66, 58, 58);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 62, 128, 4); g.fillRect(62, 0, 4, 128);
  }
  g.fillStyle = glow ? '#38e8ff' : '#7ffcff'; g.fillRect(0, 0, 128, 2); g.fillRect(0, 126, 128, 2);
}
const wallTex = canvasTex(128, 128, g => wallDraw(g, false)), wallGlow = canvasTex(128, 128, g => wallDraw(g, true));
const hazardTex = canvasTex(128, 32, g => { for (let i = -2; i < 10; i++) { g.fillStyle = i % 2 ? '#ffc21a' : '#1a1a1a'; g.beginPath(); g.moveTo(i * 16, 32); g.lineTo(i * 16 + 16, 32); g.lineTo(i * 16 + 32, 0); g.lineTo(i * 16 + 16, 0); g.fill(); } });
hazardTex.wrapS = THREE.RepeatWrapping; hazardTex.repeat.set(8, 1);
const fuelTex = canvasTex(256, 64, g => {
  const gr = g.createLinearGradient(0, 0, 256, 0);
  for (let i = 0; i <= 4; i++) gr.addColorStop(i / 4, i % 2 ? '#ffb341' : '#9a5200');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#1a0a00'; g.font = 'bold 44px monospace'; g.textAlign = 'center';
  g.fillText('F', 64, 48); g.fillText('F', 192, 48);
});

const spaceGridTex = canvasTex(128, 128, g => {
  g.clearRect(0, 0, 128, 128); g.strokeStyle = 'rgba(80,150,255,0.75)'; g.lineWidth = 2; g.strokeRect(0, 0, 128, 128);
});
spaceGridTex.wrapS = spaceGridTex.wrapT = THREE.RepeatWrapping; spaceGridTex.repeat.set(13.5, 15);
const M = {
  engineCore: new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), navL: new THREE.MeshBasicMaterial({ color: 0xff3040 }), navR: new THREE.MeshBasicMaterial({ color: 0x3bff6b }),
  deck: new THREE.MeshStandardMaterial({ map: gridTex, emissiveMap: gridGlow, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.7, metalness: 0.35 }),
  hull: new THREE.MeshStandardMaterial({ map: hullTex, emissiveMap: hullGlow, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.6, metalness: 0.5 }),
  hazard: new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.6, emissive: 0x332200 }),
  railLamp: new THREE.MeshBasicMaterial({ color: 0xffd23a }),
  edge: new THREE.MeshStandardMaterial({ color: 0x0d1428, roughness: 0.8 }),
  neon: new THREE.MeshBasicMaterial({ color: 0x38e8ff }),
  wall: new THREE.MeshStandardMaterial({ map: wallTex, emissiveMap: wallGlow, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.5, metalness: 0.35 }),
  wallEdge: new THREE.LineBasicMaterial({ color: 0x7ffcff, transparent: true, opacity: 0.45 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x5b6473, roughness: 0.5, metalness: 0.5 }),
  red: new THREE.MeshStandardMaterial({ color: 0xc23b3b, roughness: 0.5, emissive: 0x400000 }),
  barrel: new THREE.MeshStandardMaterial({ color: 0xd9d9d9, metalness: 0.8, roughness: 0.3 }),
  fuel: new THREE.MeshStandardMaterial({ map: fuelTex, roughness: 0.4, metalness: 0.3 }),
  fuelTop: new THREE.MeshStandardMaterial({ color: 0xd9a52a, emissive: 0x1a0d00, roughness: 0.6 }),
  dish: new THREE.MeshStandardMaterial({ color: 0xdfe6ef, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.3 }),
  beam: new THREE.MeshBasicMaterial({ color: 0xc58bff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
  zap: new THREE.LineBasicMaterial({ color: 0xf1dcff }),
  shot: new THREE.MeshBasicMaterial({ color: 0x9ffcff }),
  capNeon: new THREE.MeshBasicMaterial({ color: 0xffd23a }),
  silo: new THREE.MeshStandardMaterial({ color: 0x3a4152, roughness: 0.6, metalness: 0.4 }),
  missile: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4, metalness: 0.3 }),
  mslFlame: new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
  warhead: new THREE.MeshStandardMaterial({ color: 0xe02a2a, emissive: 0x400000 }),
  core: new THREE.MeshBasicMaterial({ color: 0x5cff9d }),
  ring: new THREE.MeshStandardMaterial({ color: 0x9aa5b8, metalness: 0.8, roughness: 0.25, emissive: 0x0a3a20 }),
  dome: new THREE.MeshStandardMaterial({ color: 0x77808f, roughness: 0.5, metalness: 0.4 }),
  slit: new THREE.MeshBasicMaterial({ color: 0xff8a1f }),
  lattice: new THREE.MeshStandardMaterial({ color: 0xb8c0cc, metalness: 0.7, roughness: 0.35 }),
  blink: new THREE.MeshBasicMaterial({ color: 0xff2040 }),
  spaceShadow: new THREE.MeshStandardMaterial({ color: 0x24407a, roughness: 0.9, metalness: 0.0, transparent: true, opacity: 0.4, depthWrite: false }),
  spaceGrid: null,
  armor: new THREE.MeshStandardMaterial({ color: 0x3a3f52, metalness: 0.75, roughness: 0.32 }),
  armorEdge: new THREE.LineBasicMaterial({ color: 0xff3bb0, transparent: true, opacity: 0.8 }),
  shutter: new THREE.MeshStandardMaterial({ color: 0x5a2448, metalness: 0.6, roughness: 0.35, emissive: 0x2a0018 }),
  bossCore: new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff1a1a, emissiveIntensity: 0.6, roughness: 0.3 }),
  pod: new THREE.MeshStandardMaterial({ color: 0x2a2e3a, metalness: 0.7, roughness: 0.4 }),
  podTip: new THREE.MeshBasicMaterial({ color: 0xff8a1f }),
  strip: new THREE.MeshBasicMaterial({ color: 0xff3bb0 }),
  laser: new THREE.MeshBasicMaterial({ color: 0xff2a4a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
  laserWarn: new THREE.MeshBasicMaterial({ color: 0xff2a4a, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  tankBody: new THREE.MeshStandardMaterial({ color: 0x4f6b3a, roughness: 0.7, metalness: 0.3 }),
  mine: new THREE.MeshStandardMaterial({ color: 0x2b2f3a, metalness: 0.8, roughness: 0.3, emissive: 0x200008 }),
  crate: new THREE.MeshStandardMaterial({ color: 0x9a6a32, roughness: 0.8 }),
  ebul: new THREE.MeshBasicMaterial({ color: 0xff4060 }),
};

// ---------------------------------------------------------------- world
M.spaceGrid = new THREE.MeshBasicMaterial({ map: spaceGridTex, color: 0x9fd0ff, transparent: true, opacity: 0.6, depthWrite: false });
const SEG = 30, HALF = 10.5, SPACE_Y = -6;   // space floor sits far below the fortress deck
// stage difficulty: stage 1 = very easy, 7 walls, very little enemy fire
const ops=campaign(cp=>start(false,cp));
const factor=()=>[.75,1,1.2,1.45][ops.rank];
function D(st) {
  const f=factor(),d=baseDifficulty(Math.min(st,9));
  d.fire/=f;d.bspd*=f;d.bossHP=Math.round(d.bossHP*f);
  d.bossFire/=f;d.laserEvery/=f;d.laserSpd*=f;
  d.enemyReload/=f;d.formReload/=f;d.formEvery/=f;
  d.gw/=Math.sqrt(f);
  return d;
}
function baseDifficulty(st) {
  const e = st === 1;
  return { walls: e ? 7 : 7 + (st - 1) * 2, fire: e ? 3.2 : Math.max(1, 1.8 - (st - 2) * 0.25), bspd: e ? 8 : Math.min(18, 12 + st),
    burst: e ? 1 : 3, enemyEvery: e ? [15, 22] : [7, 11], enemyMax: e ? 1 : 3, enemyReload: e ? 3.5 : 1.2, gw: e ? 5.8 : 4.8,
    lowH: e ? [2.0, 2.7] : [2.4, 3.4], barrier: !e, silo: e ? 0.55 : 1,
    spaceTime: e ? 30 : 34, formEvery: e ? 5.5 : 3.6, formReload: e ? 4 : 1.6, bossHP: e ? 45 : 45 + (st - 1) * 15,
    bossOpen: e ? 4.2 : 2.6, bossShut: e ? 2.6 : 3.2, bossFire: e ? 3.2 : 1.6, bossSpread: e ? 3 : 5, laserEvery: e ? 12 : 8, laserSpd: e ? 8 : 12, bossSway: e ? 2.5 : 4 };
}
let stage = 1, wallsPassed = 0, bannerT = 0, phase = 'intro', spaceT = 0, formT = 0, boss = null;
const lasers = [];
const world = { segs: [], walls: [], barriers: [], targets: [], nextZ: 75, lastObs: false, genStage: stage, obsMade: 0, pad: 0, genMode: 'space', toSpace: false, spaceZ: null, intro: 3, entry: false, fortZ: null, fortSegs: 0 };

function box(w, h, d, mat, x, y, z, edges = false) {
  const g = new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  if (edges) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), M.wallEdge));
  return m;
}
// Seed simulation only. Audio and decorative particles use their own entropy.
let seed = Math.random()*4294967296 >>> 0;
function random() {
  seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const rnd = (a, b) => a + random() * (b - a);
const pick = a => a[(random() * a.length) | 0];

function addSpaceSegment() {
  const z0 = world.nextZ, zc = z0 - SEG / 2;
  const seg = new THREE.Group(); seg.userData.z0 = z0; seg.userData.space = true;
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 6, SEG), M.spaceShadow);
  sh.rotation.x = -Math.PI / 2; sh.position.set(0, SPACE_Y - 0.06, zc); sh.receiveShadow = true; seg.add(sh);
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 6, SEG), M.spaceGrid);
  gr.rotation.x = -Math.PI / 2; gr.position.set(0, SPACE_Y - 0.05, zc); seg.add(gr);
  scene.add(seg); world.segs.push(seg); world.nextZ -= SEG;
  // empty sky first, then the fortress rises ahead
  if (world.intro > 0 && --world.intro === 0) { world.genMode = 'fort'; world.entry = true; world.fortSegs = 0; world.fortZ = world.nextZ; }
}
function addSegment() {
  if (world.pad === 0 && world.toSpace) {
    world.toSpace = false; world.genMode = 'space'; world.spaceZ = world.nextZ;
    const last = world.segs[world.segs.length - 1];            // back cliff where the fortress ends
    if (last) last.add(box(HALF * 2 + 3.4, -SPACE_Y, 1, M.hull, 0, SPACE_Y / 2, world.nextZ + 0.5));
  }
  if (world.genMode === 'space') return addSpaceSegment();
  const z0 = world.nextZ, zc = z0 - SEG / 2;
  const seg = new THREE.Group(); seg.userData.z0 = z0;
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 1, SEG), M.deck);
  deck.rotation.x = -Math.PI / 2; deck.position.set(0, 0, zc); deck.receiveShadow = true; seg.add(deck);
  for (const s of [-1, 1]) {
    const hull = box(1.2, -SPACE_Y, SEG, M.hull, s * (HALF + 1.1), SPACE_Y / 2, zc); hull.castShadow = false; seg.add(hull);
    seg.add(box(1.4, 0.35, SEG, M.steel, s * (HALF + 1.1), 0.17, zc));                 // raised rim
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, SEG), M.neon); strip.position.set(s * (HALF + 0.5), 0.36, zc); seg.add(strip);
    for (let k = 0; k < 5; k++) {                                                        // rail posts with lamps
      const pz = z0 - 3 - k * 6;
      seg.add(box(0.18, 0.9, 0.18, M.steel, s * (HALF + 1.1), 0.75, pz));
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), M.railLamp); lamp.position.set(s * (HALF + 1.1), 1.25, pz); seg.add(lamp);
    }
  }
  // entry: front cliff + rampart you must climb over to get onto the platform
  if (world.entry) {
    world.entry = false;
    seg.add(box(HALF * 2 + 3.4, -SPACE_Y, 1, M.hull, 0, SPACE_Y / 2, z0 - 0.5));
    const EH = world.genStage === 1 ? 2.6 : 3.4, ez = z0 - 1.6;
    seg.add(box(HALF * 2 + 2.4, EH, 1.0, M.wall, 0, EH / 2, ez, true));
    const hz = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 2.4, 0.3, 1.05), M.hazard); hz.position.set(0, EH - 0.15, ez); seg.add(hz);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 2.4, 0.08, 0.08), M.capNeon); cap.position.set(0, EH + 0.05, ez + 0.55); seg.add(cap);
    for (const s of [-1, 1]) {                                                           // gate towers
      seg.add(box(1.8, EH + 2.6, 1.8, M.armor, s * (HALF + 1.1), (EH + 2.6) / 2, ez, true));
      const bcn = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), M.blink); bcn.position.set(s * (HALF + 1.1), EH + 2.85, ez); seg.add(bcn);
    }
    world.walls.push({ z: ez, gx: 0, gy: 0, gw: 0, gh: 0, top: EH, seg, st: -1 });
  }
  world.fortSegs++;
  const n = world.fortSegs;
  const GD = D(world.genStage);
  let kind = 'open';
  if (world.pad > 0 || world.toSpace) { if (world.pad > 0) world.pad--; }
  else if (n >= 3 && !world.lastObs) kind = pick(GD.barrier ? ['wall', 'wall', 'lowwall', 'lowwall', 'barrier'] : ['wall', 'wall', 'lowwall', 'lowwall']);
  world.lastObs = kind !== 'open';
  const obsStage = world.genStage;
  if (kind !== 'open' && ++world.obsMade >= GD.walls) { world.obsMade = 0; world.pad = 2; world.toSpace = true; }
  const zMid = z0 - SEG * 0.55;
  if (kind === 'wall') {
    const H = obsStage === 1 ? rnd(4.4, 5.0) : rnd(5.0, 5.9), gy = H > 5.3 ? pick([0, 1.0]) : 0, gx = rnd(-5.5, 5.5), gw = GD.gw, gh = obsStage === 1 ? 3.3 : 3.0, T = 0.8;
    const L = gx - gw / 2 + HALF, R = HALF - (gx + gw / 2);
    seg.add(box(L, H, T, M.wall, -HALF + L / 2, H / 2, zMid, true));
    seg.add(box(R, H, T, M.wall, HALF - R / 2, H / 2, zMid, true));
    if (gy > 0) seg.add(box(gw, gy, T, M.wall, gx, gy / 2, zMid, true));
    seg.add(box(gw, H - gy - gh, T, M.wall, gx, gy + gh + (H - gy - gh) / 2, zMid, true));
    const cap = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.08, 0.08), M.capNeon); cap.position.set(0, H + 0.04, zMid + T / 2); seg.add(cap);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.1, 0.1), M.neon); lamp.position.set(gx, gy + gh - 0.05, zMid + T / 2); seg.add(lamp);
    world.walls.push({ z: zMid, gx, gy, gw, gh, top: H, seg, st: obsStage });
  } else if (kind === 'lowwall') {
    // low wall: fly OVER it, or (sometimes) through a tunnel at the bottom
    const H = rnd(...GD.lowH), T = 0.9, hole = random() < 0.55;
    const gx = rnd(-5.5, 5.5), gw = hole ? GD.gw : 0, gh = hole ? H - 0.9 : 0;
    if (hole) {
      const L = gx - gw / 2 + HALF, R = HALF - (gx + gw / 2);
      seg.add(box(L, H, T, M.wall, -HALF + L / 2, H / 2, zMid, true));
      seg.add(box(R, H, T, M.wall, HALF - R / 2, H / 2, zMid, true));
      seg.add(box(gw, H - gh, T, M.wall, gx, gh + (H - gh) / 2, zMid, true));
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.1, 0.1), M.neon); lamp.position.set(gx, gh - 0.05, zMid + T / 2); seg.add(lamp);
    } else seg.add(box(HALF * 2, H, T, M.wall, 0, H / 2, zMid, true));
    const cap = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.08, 0.08), M.capNeon); cap.position.set(0, H + 0.04, zMid + T / 2); seg.add(cap);
    world.walls.push({ z: zMid, gx, gy: 0, gw, gh, top: H, seg, st: obsStage });
  } else if (kind === 'barrier') {
    const by = pick([1.7, 5.3]);
    for (const s of [-1, 1]) seg.add(box(0.6, 8, 0.6, M.steel, s * HALF, 4, zMid, true));
    const beam = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.5, 0.12), M.beam); beam.position.set(0, by, zMid); seg.add(beam);
    const zg = new THREE.BufferGeometry(); zg.setAttribute('position', new THREE.Float32BufferAttribute(new Array(40 * 3).fill(0), 3));
    const zap = new THREE.Line(zg, M.zap); seg.add(zap);
    world.barriers.push({ z: zMid, by, beam, zap, seg, st: obsStage });
  }
  corridor(seg,n,obsStage,zc,box,M);
  // ground targets
  const count = kind === 'open' ? 6 + ((random() * 3) | 0) : 4 + ((random() * 2) | 0);
  const placed = [];
  for (let i = 0, tries = 0; i < count && tries < 60; tries++) {
    const x = rnd(-8.5, 8.5), z = z0 - rnd(2, SEG - 2);
    if (kind !== 'open' && Math.abs(z - zMid) < 4) continue;
    if(seg.userData.tunnel && Math.abs(x-seg.userData.tunnel.x)<3.5)continue;
    const rescue=seg.userData.pod;
    if(rescue && Math.abs(z-zc)<4 && Math.abs(rescue.position.x-x)<3)continue;
    if (placed.some(q => Math.hypot(q[0] - x, q[1] - z) < 3.2)) continue;
    placed.push([x, z]); i++;
    addTarget(seg, pick(['turret', 'turret', 'fuel', 'fuel', 'fuel', 'radar', 'silo', 'generator', 'jet', 'bunker', 'antenna', 'tank', 'tank', 'mine', 'mine', 'crates']), x, z);
  }
  scene.add(seg); world.segs.push(seg); world.nextZ -= SEG;
}

function addTarget(seg, type, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  let h, r, score;
  if (type === 'turret') {
    g.add(box(1.2, 0.5, 1.2, M.steel, 0, 0.25, 0));
    const head = new THREE.Group(); head.position.y = 0.5; g.add(head);
    head.add(box(0.75, 0.45, 0.75, M.red, 0, 0.22, 0));
    const b = box(0.14, 0.14, 1.3, M.barrel, 0, 0.3, 0.6); head.add(b);
    g.userData.head = head; h = 1.0; r = 0.8; score = 200;
  } else if (type === 'fuel') {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.4, 20), [M.fuel, M.fuelTop, M.fuel]);
    c.position.y = 0.7; c.castShadow = c.receiveShadow = true; g.add(c); h = 1.4; r = 0.85; score = 150;
  } else if (type === 'silo') {
    g.add(box(1.4, 0.5, 1.4, M.silo, 0, 0.25, 0));
    const ms = new THREE.Group(); ms.position.y = 0.5; g.add(ms);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.6, 12), M.missile); body.position.y = 0.8; body.castShadow = true; ms.add(body);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 12), M.warhead); tip.position.y = 1.85; ms.add(tip);
    for (let i = 0; i < 4; i++) { const f = box(0.04, 0.4, 0.35, M.warhead, 0, 0.2, 0); f.rotation.y = i * Math.PI / 2; f.position.set(Math.sin(i * Math.PI / 2) * 0.22, 0.2, Math.cos(i * Math.PI / 2) * 0.22); ms.add(f); }
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.8, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xff8a1f, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    fl.rotation.x = Math.PI; fl.position.y = -0.4; fl.visible = false; ms.add(fl);
    g.userData.missile = ms; g.userData.flame = fl; h = 2.6; r = 0.8; score = 200;
  } else if (type === 'generator') {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.7, 16), M.steel); c.position.y = 0.35; c.castShadow = true; g.add(c);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), M.core); core.position.y = 1.3; g.add(core);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.09, 8, 28), M.ring); ring.position.y = 1.3; ring.castShadow = true; g.add(ring);
    const ring2 = ring.clone(); ring2.rotation.x = Math.PI / 2; g.add(ring2);
    g.userData.rings = [ring, ring2]; g.userData.core = core; h = 2.2; r = 1.0; score = 800;
  } else if (type === 'jet') {
    g.add(box(3.4, 0.08, 4.2, M.edge, 0, 0.04, 0));
    const j = buildShip('enemy'); j.scale.setScalar(0.95); j.position.y = 0.35; j.rotation.y = Math.PI * 0.85; j.userData.flames.forEach(f => f.visible = false); g.add(j);
    h = 1.1; r = 1.5; score = 400;
  } else if (type === 'bunker') {
    const d = new THREE.Mesh(new THREE.SphereGeometry(1.0, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.dome); d.castShadow = d.receiveShadow = true; g.add(d);
    const sl = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.1), M.slit); sl.position.set(0, 0.55, 0.86); sl.rotation.x = -0.5;
    const turn = new THREE.Group(); turn.add(sl); g.add(turn); g.userData.head = turn;
    h = 1.0; r = 1.0; score = 300;
  } else if (type === 'tank') {
    g.add(box(1.5, 0.45, 2.0, M.tankBody, 0, 0.35, 0));
    for (const sx of [-0.8, 0.8]) g.add(box(0.35, 0.5, 2.2, M.edge, sx, 0.25, 0));
    const head = new THREE.Group(); head.position.y = 0.6; g.add(head);
    head.add(box(0.9, 0.35, 0.9, M.tankBody, 0, 0.17, 0));
    head.add(box(0.12, 0.12, 1.2, M.barrel, 0, 0.2, 0.6));
    g.userData.head = head; h = 1.0; r = 1.1; score = 350;
  } else if (type === 'mine') {
    const y = rnd(1.6, 5.4);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), M.mine); core.castShadow = true;
    for (const d of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 6), M.warhead); sp.position.set(d[0]*0.6, d[1]*0.6, d[2]*0.6); sp.lookAt(d[0]*2, d[1]*2, d[2]*2); sp.rotateX(Math.PI / 2); core.add(sp); }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), M.blink); core.add(lamp);
    const fl = new THREE.Group(); fl.position.y = y; fl.add(core); g.add(fl);
    g.userData.mine = fl; g.userData.spin = core; g.userData.baseY = y;
    h = y + 0.75; r = 0.75; score = 250;
  } else if (type === 'crates') {
    g.add(box(1.0, 0.8, 1.0, M.crate, -0.4, 0.4, 0));
    g.add(box(1.0, 0.8, 1.0, M.crate, 0.65, 0.4, 0.2));
    g.add(box(1.0, 0.8, 1.0, M.crate, 0.1, 1.2, 0.1));
    h = 1.6; r = 1.1; score = 100;
  } else if (type === 'antenna') {
    for (const [ax, az] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) { const leg = box(0.08, 4.6, 0.08, M.lattice, ax * (1 - 0), 2.3, az); leg.rotation.z = -ax * 0.08; leg.rotation.x = az * 0.08; g.add(leg); }
    for (let y = 0.6; y < 4.6; y += 0.8) g.add(box(0.62, 0.05, 0.62, M.lattice, 0, y, 0));
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), M.blink); lamp.position.y = 4.75; g.add(lamp); g.userData.lamp = lamp;
    h = 4.8; r = 0.6; score = 250;
  } else {
    g.add(box(0.3, 2.0, 0.3, M.steel, 0, 1.0, 0));
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3), M.dish);
    dish.rotation.x = Math.PI * 0.6; dish.position.y = 2.1; dish.castShadow = true;
    const piv = new THREE.Group(); piv.position.y = 0; piv.add(dish); g.add(piv);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3b6b })); lamp.position.y = 2.35; g.add(lamp);
    g.userData.piv = piv; h = 2.4; r = 0.8; score = 500;
  }
  seg.add(g);
  world.targets.push({ type, obj: g, x, z, x0: x, h, r, y0: type === 'mine' ? h - 1.5 : 0, score, alive: true, cool: rnd(0.8, 2.5), seg, ms: 'idle', ph: rnd(0, 6) });
}

// Release only resources owned by the retired model, never reusable assets.
const sharedGeometry = new Set(Object.values(GEO));
const sharedMaterial = new Set(Object.values(M));
function retire(root) {
  root.removeFromParent();
  const owned = new Set();
  root.traverse(o => {
    if (o.geometry && !sharedGeometry.has(o.geometry)) owned.add(o.geometry);
    if (Array.isArray(o.material)) {
      for (const m of o.material) if (!sharedMaterial.has(m)) owned.add(m);
    } else if (o.material && !sharedMaterial.has(o.material)) owned.add(o.material);
  });
  for (const asset of owned) asset.dispose();
}
function recycle(shipZ) {
  while (world.nextZ > shipZ - 190) addSegment();
  while (world.segs.length && world.segs[0].userData.z0 - SEG > shipZ + 80) {
    const s = world.segs.shift(); retire(s);
    world.walls = world.walls.filter(w => w.seg !== s);
    world.barriers = world.barriers.filter(b => b.seg !== s);
    world.targets = world.targets.filter(t => t.seg !== s);
  }
}

// ---------------------------------------------------------------- entities
const SHIPS = {
  viper:   { name: 'VIPER MK2', desc: 'Balanced fighter', pal: 'player', speed: 1.0, steer: 1.0, power: 1.0, armor: 0, cd: 0.16, bars: [60, 60, 60, 30] },
  talon:   { name: 'TALON', desc: 'Fast interceptor · light guns', pal: 'talon', speed: 1.25, steer: 1.35, power: 0.7, armor: 0, cd: 0.13, bars: [90, 90, 40, 20] },
  bastion: { name: 'BASTION', desc: 'Heavy gunship · shield every life', pal: 'bastion', speed: 0.85, steer: 0.8, power: 1.4, armor: 1, cd: 0.19, bars: [40, 40, 90, 90] },
};
const SHIP_KEYS = Object.keys(SHIPS);
let shipKey = 'viper';
try { if (SHIPS[localStorage.getItem('a1f3d_ship')]) shipKey = localStorage.getItem('a1f3d_ship'); } catch (e) {}
let SHIP = SHIPS[shipKey];
let ship = buildShip(SHIP.pal, shipKey); scene.add(ship);
function setShip(k) {
  shipKey = k; SHIP = SHIPS[k]; try { localStorage.setItem('a1f3d_ship', k); } catch (e) {}
  const vis = ship.visible; shieldMesh.removeFromParent(); retire(ship); ship = buildShip(SHIP.pal, k); ship.visible = vis; scene.add(ship);
  ship.add(shieldMesh);
  updateHangar();
}
const shieldMesh = new THREE.Mesh(GEO.shield, new THREE.MeshBasicMaterial({ color: 0x38c8ff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
shieldMesh.visible = false; ship.add(shieldMesh);
const marker = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 32), new THREE.MeshBasicMaterial({ color: 0x7ffcff, transparent: true, opacity: 0.55, depthWrite: false }));
marker.rotation.x = -Math.PI / 2; marker.visible = false; scene.add(marker);
const P = { x: 0, y: 3, z: 0, vx: 0, vy: 0, roll: 0, pitch: 0, speed: 6, fuel: 100, alive: true, inv: 0, cd: 0, wlv: 1, missiles: 0, mcd: 0, shield: false };
const missiles = [], pickups = [];
const shots = [], ebullets = [], enemies = [], parts = [];
let score = 0, lives = 3, hi = 0, state = 'title', deadT = 0, enemyT = 12, t0 = performance.now(), time = 0;
try { hi = +localStorage.getItem('a1f3d_hi') || 0; } catch (e) {}

function ebulMesh(r) { const m = new THREE.Mesh(GEO.ebul, M.ebul); m.scale.setScalar(r); return m; }
const bombs=[];
const pulseMaterial=new THREE.MeshBasicMaterial({color:0x66ffff});
const bombGeo=new THREE.SphereGeometry(.34,8,6);
const bombMat=new THREE.MeshBasicMaterial({color:0xffa634});
function award(n){
  if(state==='play'&&!replaying)ops.reward(n);
}
function savePoint(){
  if(replaying||state!=='play'||lives<1)return;
  ops.checkpoint({stage,phase,score,lives,ammo:P.missiles,gun:P.wlv,bombs:ops.bombs});
}
function dropBomb(){
  const mesh=new THREE.Mesh(bombGeo,bombMat);
  mesh.position.copy(ship.position);scene.add(mesh);
  bombs.push({mesh,v:P.speed+4,age:0});ops.bombs--;sfx('missile');
}
function updateBombs(dt){
  for(let i=bombs.length-1;i>=0;i--){
    const b=bombs[i],p=b.mesh.position;
    b.age+=dt;p.z-=b.v*dt;p.y-=dt*(1+15*b.age);
    if(p.y>.2)continue;
    for(const t of world.targets)if(t.alive&&Math.hypot(t.x-p.x,t.z-p.z)<5.5)destroyTarget(t);
    boom(p.clone(),0xffa441,68,7,'bomb');
    scene.remove(b.mesh);bombs.splice(i,1);
  }
}
let surgeTime=0, recharge=0, surgePending=false;
function requestSurge(){
  if(state==='play'&&!paused&&!replaying&&P.alive&&!surgeTime&&!recharge)surgePending=true;
}
function fire() {
  if (P.cd > 0 || !P.alive) return;
  const mode=state==='play'&&!surgeTime?ops.weapon:0;
  const rate=(1+ops.mods[2]*.15)*(surgeTime?1.65:1);
  if(mode===2||mode===3){
    if(mode===2&&P.missiles>0){P.missiles--;launchMissile();P.cd=.62/rate;return}
    if(mode===3&&ops.bombs>0){dropBomb();P.cd=.95/rate;return}
    ops.weapon=0;toast('EMPTY · GUN');
  }
  if(mode===1){
    const m=new THREE.Mesh(GEO.shot,pulseMaterial);
    m.scale.set(1.8,1.8,2.6);m.position.set(P.x,P.y,P.z-1.9);scene.add(m);
    shots.push({m,life:.9,vx:0,laser:true});P.cd=.28/rate;sfx('laser');return;
  }
  P.cd = SHIP.cd * (P.wlv >= 3 ? 0.8 : 1)/rate;
  // [x offset, sideways speed]: Lv1 twin, Lv2 3-way spread, Lv3 5-way
  const pat = surgeTime ? [[-.5,0],[.5,0],[0,-8],[0,8],[0,-17],[0,17]] : P.wlv === 1 ? [[-0.5, 0], [0.5, 0]] : P.wlv === 2 ? [[-0.5, 0], [0.5, 0], [0, -9], [0, 9]].slice(0, 4) : [[-0.5, 0], [0.5, 0], [0, -7], [0, 7], [0, -15], [0, 15]];
  for (const [ox, vx] of pat) {
    const m = new THREE.Mesh(GEO.shot, M.shot); m.rotation.y = -Math.atan2(vx, 62);
    m.position.set(P.x + ox, P.y, P.z - 1.8); scene.add(m); shots.push({ m, life: 1.1, vx });
  }
  sfx('laser');
}
function missileTarget(from) {
  let best = null, bd = 1e9;
  const consider = (pos, ref) => { const d = pos.distanceTo(from); if (d < bd && pos.z < P.z - 3 && pos.z > P.z - 70) { bd = d; best = ref; } };
  if (boss && boss.dying <= 0) consider(boss.root.position, { boss: true });
  for (const e of enemies) if (!e.dead) consider(e.m.position, { e });
  for (const t of world.targets) if (t.alive) consider(tmp.set(t.x, (t.h + t.y0) / 2, t.z), { t });
  return best;
}
function targetPos(ref, out) {
  if (!ref) return null;
  if (ref.boss) return boss && boss.dying <= 0 ? out.copy(boss.root.position) : null;
  if (ref.e) return ref.e.dead ? null : out.copy(ref.e.m.position);
  return ref.t.alive ? out.set(ref.t.x, (ref.t.h + ref.t.y0) / 2, ref.t.z) : null;
}
function launchMissile() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(GEO.mslBody, M.missile); b.rotation.x = Math.PI / 2; g.add(b);
  const tp = new THREE.Mesh(GEO.mslTip, M.warhead); tp.rotation.x = -Math.PI / 2; tp.position.z = -0.45; g.add(tp);
  const fl = new THREE.Mesh(GEO.mslFlame, M.mslFlame); fl.rotation.x = -Math.PI / 2; fl.position.z = 0.6; g.add(fl);
  const side = missiles.length % 2 ? 1 : -1; sfx('missile');
  g.position.set(P.x + side * 0.9, P.y - 0.2, P.z - 0.5); scene.add(g);
  missiles.push({ g, vel: new THREE.Vector3(side * 6, 2, -14), ref: missileTarget(ship.position), life: 3.2 });
}
const _mv = new THREE.Vector3(), _mt = new THREE.Vector3();
function updateMissiles(dt) {
  for (let i = missiles.length - 1; i >= 0; i--) {
    const m = missiles[i]; m.life -= dt;
    let tp = targetPos(m.ref, _mt);
    if (!tp) { m.ref = missileTarget(m.g.position); tp = targetPos(m.ref, _mt); }
    if (tp) { _mv.copy(tp).sub(m.g.position).normalize().multiplyScalar(34); m.vel.lerp(_mv, 1 - Math.exp(-dt * 5)); }
    m.vel.setLength(Math.min(34, m.vel.length() + dt * 40));
    m.g.position.addScaledVector(m.vel, dt); m.g.lookAt(_mv.copy(m.g.position).sub(m.vel));
    let done = m.life <= 0;
    if (tp && m.g.position.distanceTo(tp) < 1.3) {
      done = true; const r = m.ref;
      if (r.boss) { if (boss.open && boss.dist < 28) damageBoss(3 * SHIP.power, m.g.position); else boom(m.g.position.clone(), 0x7ffcff, 20, 4); }
      else if (r.e) { r.e.dead = true; if (state === 'play') {score += 300;award(7)} maybeDrop(r.e.m.position, 0.06); }
      else destroyTarget(r.t);
    }
    if (done) { if (m.life <= 0) boom(m.g.position.clone(), 0xffe08a, 16, 3); scene.remove(m.g); missiles.splice(i, 1); }
  }
}
function damageBoss(n, at) {
  if(!boss||boss.dying>0)return;
  boss.hp -= n*(1+.15*ops.mods[2]); boss.flash = 1; boom(at.clone(), 0xff4040, 18, 4); if (state === 'play') score += 100;
  sfx('bossHit');
  if (boss.hp <= 0) { boss.hp = 0; boss.dying = 2.2; shake = 1.0; sfx('bomb'); if (state === 'play') score += 2000; }
}
function destroyTarget(t) {
  if(!t.alive)return;
  if(state==='play'){
    award(4);
    if(ops.objective?.type===1 && phase==='fort')ops.objective.count++;
    if(t.type==='crates')ops.bombs=Math.min(8,ops.bombs+1);
  }
  t.alive = false; t.obj.visible = false; boom(new THREE.Vector3(t.x, (t.h + t.y0) / 2, t.z), t.type === 'fuel' ? 0xffb341 : 0xff7040, 70, 7, SND_BY_TYPE[t.type] || 'bomb');
  if (state === 'play') score += t.score;
  if (t.type === 'fuel') P.fuel = Math.min(100, P.fuel + 22);
  maybeDrop(new THREE.Vector3(t.x, Math.max(1.6, (t.h + t.y0) / 2), t.z), stage === 1 ? 0.13 : 0.09);
}
// ---------------------------------------------------------------- pickups: P = gun power, M = missiles, S = shield
function letterTex(ch, bg) { return canvasTex(128, 64, g => { g.fillStyle = bg; g.fillRect(0, 0, 128, 64); g.fillStyle = '#fff'; g.font = 'bold 46px monospace'; g.textAlign = 'center'; g.fillText(ch, 32, 48); g.fillText(ch, 96, 48); }); }
const PICK = {
  P: { mat: new THREE.MeshStandardMaterial({ map: letterTex('P', '#e07a10'), emissive: 0x552200, metalness: 0.4, roughness: 0.3 }), ring: 0xffa030, label: 'POWER UP' },
  M: { mat: new THREE.MeshStandardMaterial({ map: letterTex('M', '#c81e3a'), emissive: 0x440010, metalness: 0.4, roughness: 0.3 }), ring: 0xff4060, label: 'MISSILES +8' },
  S: { mat: new THREE.MeshStandardMaterial({ map: letterTex('S', '#1a8fd0'), emissive: 0x002244, metalness: 0.4, roughness: 0.3 }), ring: 0x38e8ff, label: 'SHIELD' },
};
for (const k in PICK) PICK[k].ringMat = new THREE.MeshBasicMaterial({ color: PICK[k].ring, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
function spawnPickup(pos, kind) {
  const g = new THREE.Group(); g.position.copy(pos);
  const c = new THREE.Mesh(GEO.capsule, PICK[kind].mat); c.rotation.z = Math.PI / 2; c.castShadow = true; g.add(c);
  const r = new THREE.Mesh(GEO.capRing, PICK[kind].ringMat); g.add(r);
  scene.add(g); pickups.push({ g, c, r, kind, y0: pos.y, ph: random() * 6 });
}
function maybeDrop(pos, chance) {
  if (random() > chance) return;
  const roll = random(), kind = roll < 0.45 ? 'P' : roll < 0.8 ? 'M' : 'S';
  spawnPickup(pos.clone(), kind === 'P' && P.wlv >= 3 ? 'M' : kind);
}
function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const k = pickups[i]; k.ph += dt;
    k.g.position.y = k.y0 + Math.sin(k.ph * 2.5) * 0.25; k.g.rotation.y += dt * 2.2; k.r.rotation.x = k.ph * 3;
    if (P.alive && k.g.position.distanceTo(ship.position) < 1.9) { collect(k.kind); scene.remove(k.g); pickups.splice(i, 1); continue; }
    if (k.g.position.z > P.z + 12) { scene.remove(k.g); pickups.splice(i, 1); }
  }
}
function collect(kind) {
  if (kind === 'P') P.wlv = Math.min(3, P.wlv + 1);
  if (kind === 'M') P.missiles = Math.min(24, P.missiles + 8);
  if (kind === 'S') P.shield = true;
  if (state === 'play') score += 250;
  toast(kind === 'P' ? 'GUN LV' + P.wlv : PICK[kind].label);
  sfx('pick');
}
let toastT = 0, overT = 0, paused = false;
// Delays advance in simulation time and cannot cross game sessions.
const pending = [];
function later(run, ms) { pending.push({run, remaining:ms / 1000}); }
function advanceTimers(dt) {
  for (let i = 0; i < pending.length;) {
    const job = pending[i];
    job.remaining -= dt;
    if (job.remaining > 0) { i++; continue; }
    pending.splice(i, 1);
    job.run();
  }
}
function toTitle() {
  replaying=false;
  ops.screen('title',false);
  controls.screenState('title',false,!!tape?.frames.length);
  if (restoreShip) { setShip(restoreShip); restoreShip=null; }
  pending.length = 0;
  hud.banner.style.visibility = '';
                         // back to the hangar: pick a plane, tap to start a new game
  state = 'title'; paused = false; hud.pause.style.display = 'none';
  hud.over.style.display = 'none'; hud.banner.style.display = 'none'; hud.title.style.display = 'flex';
  document.body.classList.add('titleon'); updateHangar(); sizePrev();
}
function setPaused(v) {
  if (state !== 'play') return;
  ops.screen(state,v);
  controls.screenState(state,v,!!tape?.frames.length);
  surgePending=false;paused = v; hud.pause.style.display = v ? 'flex' : 'none'; clock.getDelta();
  if (ac) { if (v) ac.suspend(); else ac.resume(); }
  hud.banner.style.visibility = v ? 'hidden' : '';
  input.fire = false; fireId = null;
  if (joy.id !== null) endPtr({pointerId:joy.id});
  for (const code in keys) keys[code] = false;
}
function toast(t) { hud.toast.textContent = t; hud.toast.style.opacity = 1; toastT = 1.4; }

const effects = createEffects(scene, key, M, TOUCH);
function boom(pos, color = 0xffa040, n = 70, power = 7, snd = 'bomb') {
  effects.burst(pos, color, n);
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), v = [];
  for (let i = 0; i < n; i++) {
    p.set([pos.x, pos.y, pos.z], i * 3);
    const d = new THREE.Vector3(rnd(-1, 1), rnd(-0.3, 1.2), rnd(-1, 1)).normalize().multiplyScalar(rnd(0.3, 1) * power);
    v.push(d);
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const mat = new THREE.PointsMaterial({ color, size: 0.45, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const pts = new THREE.Points(g, mat); scene.add(pts);
  const flash = new THREE.Mesh(GEO.flash, new THREE.MeshBasicMaterial({ color: 0xfff2a8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  flash.position.copy(pos); flash.visible = n >= 30; scene.add(flash);
  parts.push({ pts, v, life: 1, flash });
  if (n >= 30 && snd) sfx(snd, pos);   // small sparks (shots hitting walls / closed boss shield) stay silent
}

function spawnEnemy() {
  const m = buildShip('enemy'); m.rotation.y = Math.PI; scene.add(m);
  enemies.push({ tactic:pick(['sweep','pursuit','intercept']), m, x: rnd(-6, 6), y: rnd(2.5, 6.5), z: P.z - 95, ph: rnd(0, 6), cd: rnd(1, 2) * D(stage).enemyReload });
}

// ---------------------------------------------------------------- space squadrons
function ambush(){
  if(!P.alive||phase!=='fort')return;
  toast('AMBUSH · FLANKS');
  for(const side of [-1,1]){
    spawnEnemy();
    Object.assign(enemies.at(-1),{tactic:'flank',side,x:side*9,y:P.y,z:P.z-40,cd:.95,amp:0});
  }
}
function spawnFormation() {
  const kind = pick(['V', 'line', 'zig']), cx = rnd(-4, 4), cy = rnd(2.4, 5.6), z0 = P.z - 95;
  const add = (ox, oy, oz, amp, ph) => {
    const m = buildShip('enemy'); m.rotation.y = Math.PI; scene.add(m);
    enemies.push({ tactic:pick(['sweep','pursuit','intercept']), m, x: cx + ox, y: THREE.MathUtils.clamp(cy + oy, 1.2, 6.8), z: z0 + oz, ph, amp, cd: rnd(1.5, 3) * D(stage).formReload, form: true });
  };
  const n = stage === 1 ? 4 : 5;
  if (kind === 'V') for (let i = 0; i < n; i++) { const k = i - (n - 1) / 2; add(k * 2.2, 0, -Math.abs(k) * 2.5, 0, 0); }
  else if (kind === 'line') for (let i = 0; i < n; i++) add((i - (n - 1) / 2) * 2.4, (i % 2) * 0.8, 0, 0.8, i * 0.6);
  else for (let i = 0; i < n; i++) add(0, 0, -i * 3.2, 3.5, i * 0.9);
}

// ---------------------------------------------------------------- HEX-CORE dreadnought (original boss)
function buildBoss() {
  const root = new THREE.Group();
  const ring = new THREE.Group(); root.add(ring);
  for (let i = 0; i < 6; i++) {                       // six armour plates forming a hexagonal ring
    const a = i * Math.PI / 3 + Math.PI / 6, pg = new THREE.BoxGeometry(2.6, 0.55, 2.4);
    const pl = new THREE.Mesh(pg, M.armor); pl.position.set(Math.cos(a) * 2.35, Math.sin(a) * 2.35, 0); pl.rotation.z = a + Math.PI / 2;
    pl.castShadow = true; pl.add(new THREE.LineSegments(new THREE.EdgesGeometry(pg), M.armorEdge)); ring.add(pl);
    const st = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.08), M.strip); st.position.set(0, 0.3, 1.22); pl.add(st);
  }
  const back = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.4, 6), M.armor); back.rotation.x = Math.PI / 2; back.position.z = -1.0; root.add(back);
  const core = new THREE.Mesh(new THREE.SphereGeometry(1.25, 24, 16), M.bossCore.clone()); root.add(core);
  const shut = [];
  for (const sd of [-1, 1]) {                         // two half-hex shutters guard the core
    const h = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 0.35, 6, 1, false, sd < 0 ? Math.PI : 0, Math.PI), M.shutter);
    h.rotation.x = Math.PI / 2; h.rotation.y = Math.PI / 2; h.position.z = 1.05; h.castShadow = true;
    const g = new THREE.Group(); g.add(h); root.add(g); shut.push({ g, sd });
  }
  const pods = [];
  for (const sd of [-1, 1]) {
    const pod = new THREE.Group(); pod.position.set(sd * 3.9, -0.4, 0.2); root.add(pod);
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 2.0), M.pod); b.castShadow = true; pod.add(b);
    pod.add(new THREE.LineSegments(new THREE.EdgesGeometry(b.geometry), M.armorEdge));
    for (const by of [-0.25, 0.25]) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.0, 8), M.barrel); br.rotation.x = Math.PI / 2; br.position.set(0, by, 1.4); pod.add(br);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), M.podTip); tip.position.set(0, by, 1.92); pod.add(tip);
    }
    pods.push(pod);
  }
  for (const sy of [-1, 1]) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.4, 2.0), M.armor); fin.position.set(0, sy * 3.2, -0.2); fin.castShadow = true; root.add(fin);
    const ln = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.2, 0.06), M.strip); ln.position.set(0, sy * 3.2, 0.82); root.add(ln); }
  return { root, ring, core, shut, pods };
}
function spawnBoss() {
  const dd = D(stage), b = buildBoss();
  const variant=bossModel(b,stage);
  hud.bossbar.querySelector('span').textContent=bosses[variant];
  scene.add(b.root);
  boss = { ...b,variant, hp: dd.bossHP, max: dd.bossHP, dist: 80, x: 0, y: 4.2, t: 0, open: false, cyc: dd.bossShut, fireT: 3, laserT: 6, dying: 0, flash: 0 };
  hud.bossbar.style.display = 'block';
}
function fireLaser() {
  sfx('charge');
  const y = THREE.MathUtils.clamp(P.y + rnd(-0.4, 0.4), 1.0, 6.6);
  const warn = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 2, 1.4), M.laserWarn);
  warn.position.set(0, y, boss.root.position.z + 2); scene.add(warn);
  lasers.push({ y, z: boss.root.position.z + 2, warn, beam: null, t: 1.1 });
}
function updateBoss(dt) {
  const dd = D(stage), b = boss; b.t += dt;
  b.dist = THREE.MathUtils.lerp(b.dist, 23, 1 - Math.exp(-dt * 0.9));
  b.x = Math.sin(b.t*[.45,.78,.32,.25,.62][b.variant])*dd.bossSway;
  const by=b.y+Math.sin(b.t*1.3)*(b.variant===2?1.65:.35);
  b.root.position.set(b.x, by, P.z - b.dist);
  b.ring.rotation.z += dt * 0.5;
  if (b.dying > 0) {
    b.dying -= dt; b.root.rotation.z += dt * 2; b.root.position.y -= dt * 1.5;
    if (random() < dt * 9) boom(b.root.position.clone().add(new THREE.Vector3(rnd(-3, 3), rnd(-2, 2), rnd(-1, 1))), pick([0xff5bd0, 0xffa040, 0xff3040]), 60, 6, 'bomb');
    if (b.dying <= 0) { boom(b.root.position.clone(), 0xffffff, 200, 14, 'bossBig'); retire(b.root); boss = null; hud.bossbar.style.display = 'none'; stageClear(); }
    return;
  }
  // shield cycle
  b.cyc -= dt;
  if (b.cyc <= 0) { b.open = !b.open; b.cyc = b.open ? dd.bossOpen : dd.bossShut; }
  for (const s of b.shut) s.g.position.x = THREE.MathUtils.lerp(s.g.position.x, b.open ? s.sd * 2.2 : 0, 1 - Math.exp(-dt * 6));
  const pulse = b.open ? 0.9 + Math.sin(time * 14) * 0.3 : 0.25;
  b.core.material.emissiveIntensity = THREE.MathUtils.lerp(b.core.material.emissiveIntensity, pulse + b.flash * 1.2, 0.3);
  b.flash = Math.max(0, b.flash - dt * 4); b.hitCd = Math.max(0, (b.hitCd || 0) - dt);
  // spread shot from the side cannons
  b.fireT -= dt;
  if (b.fireT <= 0 && P.alive) {
    b.fireT = dd.bossFire * rnd(0.85, 1.2)*[1,.62,1.12,1.3,.9][b.variant];
    if(b.variant===3 && enemies.length<4){
      for(const side of [-1,1]){
        spawnEnemy();Object.assign(enemies.at(-1),{x:b.x+side*4,z:P.z-28,tactic:'pursuit',cd:.9});
      }
    }
    for (const pod of b.pods) {
      const o = pod.getWorldPosition(new THREE.Vector3()); o.z += 2;
      const base = new THREE.Vector3(P.x, P.y, P.z - P.speed * 0.8).sub(o).normalize();
      const count=[dd.bossSpread,1,5,2,6][b.variant];
      for(let k=0;k<count;k++){
        const ang=(k-(count-1)/2)*.13;
        const v=base.clone();
        if(b.variant===1)v.set(P.x+P.vx*.5-o.x,P.y+P.vy*.5-o.y,P.z-o.z-4).normalize();
        else if(b.variant===4){
          const a=b.t*2+k*Math.PI/3;
          v.x+=Math.sin(a)*.21;v.y+=Math.cos(a)*.21;v.normalize();
        }else v.applyAxisAngle(b.variant===2?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0),ang);
        v.multiplyScalar(dd.bspd*(b.variant===1?1.4:1));
        const m = ebulMesh(0.2); m.position.copy(o); scene.add(m);
        ebullets.push({ m, v, life: 4 });
      }
    }
  }
  // altitude laser wall
  b.laserT -= dt;
  if (b.laserT <= 0 && P.alive) { b.laserT = dd.laserEvery * rnd(0.9, 1.15); fireLaser(); }
  hud.bossfill.style.width = (b.hp / b.max * 100) + '%';
}
function updateLasers(dt) {
  const dd = D(stage);
  for (let i = lasers.length - 1; i >= 0; i--) {
    const L = lasers[i];
    if (!L.beam) {                                    // warning phase: flashing band shows the danger height
      L.t -= dt; L.z = boss ? boss.root.position.z + 2 : L.z; L.warn.position.z = L.z;
      L.warn.material.opacity = 0.15 + (Math.floor(time * 10) % 2) * 0.3;
      if (L.t <= 0) {
        retire(L.warn);
        L.beam = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 2, 0.5, 0.5), M.laser); L.beam.position.set(0, L.y, L.z); scene.add(L.beam);
        L.rel = L.z - P.z;
      }
      continue;
    }
    L.z += dd.laserSpd * dt; L.beam.position.z = L.z; L.beam.scale.y = 0.8 + random() * 0.5;
    const rel = L.z - P.z;
    if (P.alive && L.rel < 0 && rel >= 0 && Math.abs(P.y - L.y) < 0.85) killPlayer();
    L.rel = rel;
    if (rel > 25) { retire(L.beam); lasers.splice(i, 1); }
  }
}
function clearLasers() { for (const L of lasers) { if (L.beam) retire(L.beam); else retire(L.warn); } lasers.length = 0; }
function stageClear() {
  sfx('clear');
  const bonus = 5000 * stage; if (state === 'play') score += bonus;
  banner('STAGE ' + stage + ' CLEAR', 'BOSS DESTROYED · BONUS ' + bonus, 3);
  award(80);
  stage++; wallsPassed = 0; phase = 'intro'; P.fuel = 100; clearLasers();
  ops.bombs=Math.min(8,ops.bombs+2);
  P.missiles=Math.min(24,P.missiles+4);
  const brief=ops.mission(stage,lives,D(stage).walls);
  ambushIn=15;
  savePoint();
  later(() => { if(state==='play')banner('STAGE '+stage,brief,2.4); },3200);
  // drop the unvisited space ahead and build the next fortress there
  const cut = P.z - 55;
  for (let i = world.segs.length - 1; i >= 0; i--) { const sg = world.segs[i]; if (sg.userData.space && sg.userData.z0 < cut) { retire(sg); world.segs.splice(i, 1); } }
  Object.assign(world, { nextZ: cut, genMode: 'fort', toSpace: false, spaceZ: null, genStage: stage, obsMade: 0, lastObs: false, pad: 1, entry: true, fortZ: cut, fortSegs: 0, intro: 0 });
  recycle(P.z);
}

function killPlayer() {
  if (!P.alive || P.inv > 0 || GOD) return;
  if (state==='play') { instruments8.hit(); if(!replaying)controls.buzz(P.shield?40:95); }
  if (P.shield && P.fuel>0) { effects.hit(); P.shield = false; P.inv = 1.3; shake = 0.35; boom(ship.position.clone(), 0x38c8ff, 40, 5, null); toast('SHIELD LOST'); sfx('damage'); return; }
  if(ops.armor>0 && state==='play' && P.fuel>0){
    ops.armor--;P.inv=1.2;effects.hit();toast('ARMOR HIT');sfx('damage');return;
  }
  P.alive = false; ship.visible = false; boom(ship.position.clone(), 0x7ffcff, 110, 9, null); sfx('death');
  lives--; deadT = 1.8; shake = 0.6; P.wlv = Math.max(1, P.wlv - 1); P.missiles = Math.floor(P.missiles / 2);
}

// ---------------------------------------------------------------- input
const input = { x: 0, alt: 0, spd: 0, fire: false };
const SPD_SLOW = 1.5, SPD_NORM = 6, SPD_FAST = 12;
const spdLbl = document.getElementById('spd');
const keys = {};
addEventListener('keydown', e => { if (e.repeat) return; keys[e.code] = true; if (e.code === 'KeyC') toggleCam(); if (state === 'title' && (e.code === 'Space' || e.code === 'Enter')) start(); if (e.code === 'Escape' || e.code === 'KeyP') setPaused(!paused); });
addEventListener('keyup', e => { keys[e.code] = false; });
const stickInput={x:0,alt:0,spd:0};
const joy = { id: null, ox: 0, oy: 0 }, stick = document.getElementById('stick'), knob = document.getElementById('knob');
const fireBtn = document.getElementById('fire'), camBtn = document.getElementById('cam');
let fireId = null;

camBtn.textContent = camMode === 'iso' ? 'CAM: ISO' : 'CAM: 3D';
function toggleCam() {
  camMode = {iso:'chase',chase:'pilot',pilot:'iso'}[camMode];
  
  camBtn.textContent='CAM: '+{iso:'ISO',chase:'3D',pilot:'FPV'}[camMode];
}
camBtn.addEventListener('pointerdown', e => { e.stopPropagation(); toggleCam(); });
fireBtn.addEventListener('pointerdown', e => { e.stopPropagation(); if (state === 'title') { start(); return; } if (paused) return; fireId = e.pointerId; input.fire = true; });
addEventListener('pointerdown', e => {
  ensureAudio();
  if (controls.blocked()||ops.blocked())return;
  if (state === 'title') { start(); return; }
  if (state !== 'play' || paused || replaying) return;
  if ((e.target.closest?.('#stick') || e.clientX < innerWidth * 0.55) && joy.id === null) {
    stickInput.x=stickInput.alt=stickInput.spd=0;
    joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY;
    stick.classList.add('on');
    if(e.target.closest?.('#stick')){
      const rect=stick.getBoundingClientRect();
      joy.ox=rect.left+rect.width/2;joy.oy=rect.top+rect.height/2;
      moveStick(e);
    }
  }
});
function moveStick(e){
  if (e.pointerId !== joy.id) return;
  let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy; const d = Math.hypot(dx, dy), R = stick.clientWidth*.34;
  if (d > R) { dx *= R / d; dy *= R / d; }
  Object.assign(stickInput,{x:dx/R,alt:-dy/R,spd:0}); knob.style.transform = `translate(${dx}px,${dy}px)`;
}
addEventListener('pointermove',moveStick);
const endPtr = e => {
  if (e.pointerId === joy.id) { joy.id = null; input.x = input.alt = input.spd = 0; knob.style.transform = ''; stick.classList.remove('on'); stick.style.left = ''; stick.style.top = ''; }
  if (e.pointerId === fireId) { fireId = null; input.fire = false; }

};
addEventListener('pointerup', endPtr); addEventListener('pointercancel', endPtr);

// ---------------------------------------------------------------- audio: everything synthesized live (original procedural music, no samples)
let ac = null, master, musicBus, sfxBus, blastBus, noiseBuf, engine = null, soundOn = true, verb = null, brownBuf = null, activeBus = null;
const outBus = () => activeBus || sfxBus;
try { soundOn = localStorage.getItem('a1f3d_snd') !== '0'; } catch (e) {}
function ensureAudio() {
  if (ac) { if (ac.state === 'suspended' && !paused) ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ac.destination);
  master = ac.createGain(); master.gain.value = soundOn ? 0.85 : 0; master.connect(comp);
  musicBus = ac.createGain(); musicBus.gain.value = 0.26; musicBus.connect(master);
  sfxBus = ac.createGain(); sfxBus.gain.value = 0.7; sfxBus.connect(master);
  // Keep the dry impact and reverb on the same protected path.
  blastBus = ac.createGain(); blastBus.gain.value = 0.7;
  const bassCut = ac.createBiquadFilter();
  bassCut.type = 'highpass'; bassCut.frequency.value = 165; bassCut.Q.value = -3;
  const blastComp = ac.createDynamicsCompressor();
  blastComp.threshold.value = -16; blastComp.knee.value = 6; blastComp.ratio.value = 8;
  blastComp.attack.value = 0.001; blastComp.release.value = 0.16;
  // Linear up to 0.55. Only round off transient peaks above the knee.
  const limiter = ac.createWaveShaper();
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = i / 1024 - 1, a = Math.abs(x);
    curve[i] = a <= 0.55 ? x : Math.sign(x) * (0.55 + 0.25 * Math.tanh((a - 0.55) / 0.25));
  }
  limiter.curve = curve;
  blastBus.connect(bassCut).connect(blastComp).connect(limiter).connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // convolution reverb: gives explosions real space and scale
  verb = ac.createConvolver(); verb.buffer = makeImpulse(0.45, 3.2); verb.connect(blastBus);
  // brown-noise buffer: deep natural rumble body for blasts
  brownBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  { const bd = brownBuf.getChannelData(0); let last = 0; for (let i = 0; i < bd.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; bd[i] = last * 3.5; } }
  // engine hum: two detuned saws through a lowpass, pitch follows speed
  const eg = ac.createGain(); eg.gain.value = 0; const ef = ac.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 380; ef.connect(eg); eg.connect(sfxBus);
  const o1 = ac.createOscillator(), o2 = ac.createOscillator(); o1.type = o2.type = 'sawtooth'; o1.frequency.value = 52; o2.frequency.value = 52.8;
  o1.connect(ef); o2.connect(ef); o1.start(); o2.start();
  engine = { eg, ef, o1, o2 };
  setInterval(musicTick, 25);
}
function setSound(on) {
  soundOn = on; try { localStorage.setItem('a1f3d_snd', on ? '1' : '0'); } catch (e) {}
  if (master) master.gain.setTargetAtTime(on ? 0.85 : 0, ac.currentTime, 0.05);
  const b = document.getElementById('soundBtn'); if (b) b.textContent = on ? '🔊 SOUND ON' : '🔇 SOUND OFF';
}
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
function tone(type, f0, f1, t, dur, peak, bus = outBus(), filt = 0) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type;
  o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, 0.004, peak, dur);
  if (filt) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filt; o.connect(f); f.connect(g); } else o.connect(g);
  g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
function noise(t, dur, peak, type, freq, q = 1, bus = outBus(), sweepTo = 0) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  env(g, t, 0.003, peak, dur); s.connect(f); f.connect(g); g.connect(bus);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}
let lastLaser = 0;
const SND_BY_TYPE = { fuel: 'bombFuel', generator: 'bomb', silo: 'bomb', bunker: 'bomb', turret: 'metal', tank: 'metal', radar: 'metal', antenna: 'metal', jet: 'jetDown', mine: 'mine', crates: 'wood' };
const lastSnd = {};
// building blocks (all noise/tones synthesized live)
const crack = (t, pk) => noise(t, 0.045, pk, 'highpass', 1200, 0.7, outBus());                                   // sharp front of a blast
const lowBoom = (t, d, pk, f0, f1) => noise(t, d, pk, 'lowpass', f0, 0.7, outBus(), f1);                  // the "dhaarr" body
const whoosh = (t, d, f0, f1, pk) => noise(t, d, pk, 'bandpass', f0, 1.2, outBus(), f1);
function clang(t, base, pk) {                                                                           // inharmonic metal partials
  [1, 2.76, 5.4, 8.93].forEach((r, i) => tone('triangle', base * r, base * r * 0.995, t, 0.7 - i * 0.12, pk / (i + 1), outBus()));
}
// --- realistic destruction layers (all synthesized live, no samples) ---
function makeImpulse(dur = 1.9, decay = 2.6) {  // stereo exponential-decay impulse for the convolver
  const rate = ac.sampleRate, len = Math.floor(rate * dur);
  const buf = ac.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}
function rumble(t, dur, peak, f0, f1) {  // brown-noise body: the deep "dhaarr" of a real blast
  if (!brownBuf) return;
  const s = ac.createBufferSource(); s.buffer = brownBuf; s.loop = true;
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ac.createGain(); env(g, t, 0.006, peak * 0.65, dur * 0.65);
  s.connect(f); f.connect(g); g.connect(outBus());
  s.start(t, Math.random() * 2); s.stop(t + dur + 0.1);
}
function fireball(t, dur, peak) {  // expanding fireball: bandpass noise sweeping up, then settling
  const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.8;
  f.frequency.setValueAtTime(180, t);
  f.frequency.exponentialRampToValueAtTime(900, t + dur * 0.35);
  f.frequency.exponentialRampToValueAtTime(240, t + dur);
  const g = ac.createGain(); env(g, t, 0.01, peak, dur);
  s.connect(f); f.connect(g); g.connect(outBus());
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.1);
}
function thump(t, peak, f = 185) {  // air-displacement thump
  tone('sine', f, f * 0.70, t, 0.14, peak * 0.55);
  noise(t, 0.12, peak * 0.5, 'lowpass', 300, 0.8);
}
function makeSpatialBus(pos, big) {  // 3D position -> stereo pan, distance gain + air absorption
  const bus = ac.createGain();
  const dist = pos ? Math.max(0, pos.distanceTo(ship.position)) : 0;
  const atten = Math.max(0.3, Math.min(1.12, 1.08 - dist / 52));
  bus.gain.value = atten;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass';
  lp.frequency.value = Math.max(1600, Math.min(18000, 17500 - dist * 260));
  const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
  if (pan) pan.pan.value = pos ? Math.max(-0.88, Math.min(0.88, (pos.x - P.x) / 9)) : 0;
  bus.connect(lp);
  if (pan) { lp.connect(pan); pan.connect(blastBus); } else lp.connect(blastBus);
  // Only this filtered send feeds the room, so the tail follows distance.
  const send = ac.createGain(); send.gain.value = (big ? 0.22 : 0.11) * atten;
  const rvLp = ac.createBiquadFilter(); rvLp.type = 'lowpass'; rvLp.frequency.value = 2200;
  (pan || lp).connect(send); send.connect(rvLp); rvLp.connect(verb);
  if (big && dist < 26) {
    musicBus.gain.setTargetAtTime(0.14, ac.currentTime, 0.02);
    setTimeout(() => musicBus.gain.setTargetAtTime(0.26, ac.currentTime, 0.35), 190);
  }
  return bus;
}
function shockwave(t, peak) {  // expanding pressure front: short falling pulse + air rush
  tone('sine', 205, 130, t, 0.15, peak * 0.55);
  noise(t, 0.2, peak * 0.36, 'bandpass', 2600, 0.6, outBus(), 320);
}
function blast(kind, t) {
  const v = 0.9 + Math.random() * 0.2;  // slight variation so repeated blasts never sound identical
  switch (kind) {
    case 'bomb':
      crack(t, 0.4 * v);
      fireball(t + 0.01, 0.55, 0.3 * v);
      rumble(t, 1.25, 0.85 * v, 340, 42);
      thump(t + 0.02, 0.3 * v);
      shockwave(t, 0.22 * v);
      break;
    case 'bombFuel':
      crack(t, 0.38 * v);
      fireball(t + 0.01, 0.9, 0.42 * v);
      rumble(t, 1.5, 0.9 * v, 360, 40);
      thump(t + 0.02, 0.34 * v);
      shockwave(t, 0.26 * v);
      whoosh(t + 0.04, 0.6, 250, 1300, 0.22);
      rumble(t + 0.28, 0.7, 0.4 * v, 500, 80);
      break;
    case 'metal':
      crack(t, 0.34 * v);
      clang(t + 0.01, 240 + Math.random() * 140, 0.11 * v);
      rumble(t, 0.6, 0.45 * v, 1100, 130);
      shockwave(t, 0.14 * v);
      break;
    case 'rocket':
      whoosh(t, 0.14, 500, 2600, 0.22);
      crack(t + 0.11, 0.44 * v);
      fireball(t + 0.12, 0.4, 0.26 * v);
      rumble(t + 0.11, 0.6, 0.5 * v, 1700, 150);
      thump(t + 0.13, 0.22 * v);
      break;
    case 'jetDown':
      crack(t, 0.36 * v);
      fireball(t + 0.01, 0.5, 0.28 * v);
      rumble(t, 0.9, 0.6 * v, 1400, 90);
      tone('sine', 1500, 320, t + 0.05, 0.7, 0.04);  // falling whistle tail
      break;
    case 'mine':
      crack(t, 0.52 * v);
      tone('sine', 1900, 1880, t, 0.55, 0.05);  // shrapnel ping
      tone('triangle', 2600 + Math.random() * 800, 2400, t + 0.02, 0.3, 0.04);
      rumble(t, 0.5, 0.45 * v, 950, 110);
      thump(t + 0.01, 0.2 * v);
      shockwave(t, 0.2 * v);
      break;
    case 'wood':
      crack(t, 0.24 * v);
      for (let i = 0; i < 4; i++) noise(t + i * 0.045, 0.11, 0.2 * v, 'bandpass', 400 + i * 130 + Math.random() * 80, 2.2);
      rumble(t, 0.32, 0.28 * v, 750, 160);
      break;
    case 'bossBig':
      for (let i = 0; i < 5; i++) {
        const dt = i * 0.2, s = 0.7 + i * 0.18;
        crack(t + dt, 0.4 * s);
        fireball(t + dt + 0.01, 0.6, 0.3 * s);
        rumble(t + dt, 1.3, 0.65 * s, 380, 38);
        thump(t + dt + 0.02, 0.26 * s);
      }
      shockwave(t, 0.34);
      break;
  }
}
const DESTRUCT_KINDS = { bomb: 1, bombFuel: 1, metal: 1, rocket: 1, jetDown: 1, mine: 1, wood: 1, bossBig: 1 };
function sfx(kind, pos) {
  if (!ac || !soundOn) return;
  if (state !== 'play' && kind !== 'clear') return;
  const t = ac.currentTime;
  if (DESTRUCT_KINDS[kind]) {
    if (t - (lastSnd[kind] ?? -1) < 0.055) return;
    lastSnd[kind] = t;
    const prev = activeBus;
    activeBus = pos ? makeSpatialBus(pos, kind === 'bossBig' || kind === 'bombFuel' || kind === 'bomb') : blastBus;
    try { blast(kind, t); } finally { activeBus = prev; }
    return;
  }
  switch (kind) {
    case 'laser': if (t - lastLaser < 0.09) return; lastLaser = t; tone('square', 1300 + Math.random() * 200, 300, t, 0.09, 0.035, sfxBus, 3200); break;
    case 'death': tone('sawtooth', 600, 60, t, 0.9, 0.1, sfxBus, 1800); {
      const prev = activeBus;
      activeBus = blastBus;
      try { blast('bomb', t); } finally { activeBus = prev; }
      break;
    }
    case 'damage': clang(t, 520, 0.14); tone('sawtooth', 1400, 180, t, 0.16, 0.05, sfxBus, 3000); crack(t, 0.25); break;   // plane hit: metal impact + electric zap
    case 'pick': [0, 0.07, 0.14].forEach((dt, i) => tone('triangle', mtof(76 + i * 4), mtof(76 + i * 4), t + dt, 0.16, 0.09)); break;
    case 'missile': noise(t, 0.35, 0.16, 'bandpass', 900, 1.5, sfxBus, 3500); tone('sawtooth', 220, 440, t, 0.25, 0.03, sfxBus, 1200); break;
    case 'shield': tone('sine', 1760, 880, t, 0.5, 0.12); tone('triangle', 2640, 1320, t, 0.35, 0.05); break;
    case 'warn': for (let i = 0; i < 4; i++) { tone('square', 660, 660, t + i * 0.5, 0.22, 0.06, sfxBus, 2000); tone('square', 495, 495, t + i * 0.5 + 0.25, 0.22, 0.06, sfxBus, 2000); } break;
    case 'charge': tone('sawtooth', 110, 880, t, 1.05, 0.05, sfxBus, 2500); break;
    case 'clear': [69, 72, 76, 81, 84].forEach((m, i) => tone('square', mtof(m), mtof(m), t + i * 0.11, 0.25, 0.07, sfxBus, 4000)); tone('triangle', mtof(57), mtof(57), t, 1.0, 0.1); break;
    case 'bossHit': tone('square', 220, 160, t, 0.08, 0.05, sfxBus, 1500); break;
  }
}
// ---- procedural soundtrack: chords + bass + arpeggio + drums, mood follows the game phase
const MOODS = {
  title: { bpm: 92, prog: [57, 53, 48, 55], kick: 'half', hat: 8, arp: true, lead: false, bassStep: 4 },
  fort: { bpm: 118, prog: [57, 53, 48, 55], kick: 'four', hat: 16, arp: true, lead: true, bassStep: 2 },
  space: { bpm: 104, prog: [52, 48, 55, 50], kick: 'none', hat: 8, arp: true, lead: false, bassStep: 8 },
  boss: { bpm: 134, prog: [50, 46, 43, 45], kick: 'four', hat: 16, arp: true, lead: true, bassStep: 1 },
};
const mus = { mood: 'title', want: 'title', step: 0, next: 0, leadSeed: 1 };
function moodNow() { return state !== 'play' ? 'title' : phase === 'boss' ? 'boss' : phase === 'space' ? 'space' : 'fort'; }
function musicTick() {
  if (!ac || paused || ac.state !== 'running') return;
  mus.want = moodNow();
  if (mus.next < ac.currentTime) mus.next = ac.currentTime + 0.05;
  while (mus.next < ac.currentTime + 0.12) { playStep(mus.next); mus.next += 60 / MOODS[mus.mood].bpm / 4; }
  // engine hum follows speed while flying
  const on = state === 'play' && P.alive;
  engine.eg.gain.setTargetAtTime(on ? 0.05 : 0, ac.currentTime, 0.15);
  engine.o1.frequency.setTargetAtTime(38 + P.speed * 4.5, ac.currentTime, 0.2); engine.o2.frequency.setTargetAtTime(38.6 + P.speed * 4.5, ac.currentTime, 0.2);
  engine.ef.frequency.setTargetAtTime(220 + P.speed * 45, ac.currentTime, 0.2);
}
function playStep(t) {
  if (mus.step % 16 === 0 && mus.want !== mus.mood) { mus.mood = mus.want; mus.step = 0; mus.leadSeed = (Math.random() * 1e6) | 0; }   // switch mood on the next bar
  const s = mus.step % 64;
  const M = MOODS[mus.mood], bar = (s / 16) | 0, root = M.prog[bar], b16 = s % 16;
  const minor = mus.mood === 'space' ? [0, 3, 7, 10] : [0, 4, 7, 12];
  const chord = (root === 53 || root === 48 || root === 46) ? [0, 4, 7, 12] : [0, 3, 7, 12];
  // pad: one soft chord per bar
  if (b16 === 0) for (const iv of chord.slice(0, 3)) tone('triangle', mtof(root + iv), mtof(root + iv), t, 60 / M.bpm * 4 * 0.95, 0.05, musicBus, 1400);
  // bass
  if (b16 % M.bassStep === 0) tone('sawtooth', mtof(root - 12), mtof(root - 12), t, 60 / M.bpm / 4 * Math.min(M.bassStep, 2) * 0.9, 0.11, musicBus, 600);
  // arpeggio
  if (M.arp && (mus.mood !== 'space' || b16 % 2 === 0)) { const iv = chord[b16 % 4]; tone('square', mtof(root + 12 + iv), mtof(root + 12 + iv), t, 0.09, 0.022, musicBus, 2400); }
  // lead: original seeded phrase from the chord's pentatonic notes
  if (M.lead && b16 % 4 === 2 && ((mus.leadSeed >> (s % 24)) & 1)) {
    const pent = [0, 3, 5, 7, 10], n = pent[(mus.leadSeed + s * 7) % 5];
    tone('square', mtof(root + 24 + n), mtof(root + 24 + n), t, 0.2, 0.025, musicBus, 3000);
  }
  // drums
  const kick = M.kick === 'four' ? b16 % 4 === 0 : M.kick === 'half' ? b16 % 8 === 0 : false;
  if (kick) tone('sine', 140, 42, t, 0.18, 0.32, musicBus);
  if (M.kick !== 'none' && (b16 === 4 || b16 === 12)) noise(t, 0.14, 0.12, 'bandpass', 1800, 0.8, musicBus);
  if ((M.hat === 16) || b16 % 2 === 0) noise(t, 0.03, b16 % 4 === 2 ? 0.05 : 0.025, 'highpass', 7000, 1, musicBus);
  mus.step++;
}

// ---------------------------------------------------------------- HUD
const $ = id => document.getElementById(id);
const hud = { score: $('score'), hi: $('hi'), lives: $('lives'), fuel: $('fuelfill'), title: $('title'), over: $('over'), stage: $('stage'), banner: $('banner'), bossbar: $('bossbar'), bossfill: $('bossfill'), hint: document.querySelector('.hint'), weap: $('weap'), toast: $('toast'), pause: $('pause') };
function banner(txt, sub, secs) { hud.banner.innerHTML = txt + (sub ? '<small>' + sub + '</small>' : ''); hud.banner.style.display = 'flex'; bannerT = secs; }
function resetWorld(resumePhase) {
  for (const sg of world.segs) retire(sg);
  Object.assign(world, { segs: [], walls: [], barriers: [], targets: [], nextZ: P.z + 75, lastObs: false, genStage: stage, obsMade: 0, pad: 0, genMode: 'space', toSpace: false, spaceZ: null, intro: 5, entry: false, fortZ: null, fortSegs: 0 });
  if(resumePhase==='space'||resumePhase==='boss')world.intro=0;
  // Three approach segments leave 15 units to clear the entrance on resume.
  if(resumePhase==='fort')world.intro=3;
  if (boss) { retire(boss.root); boss = null; } hud.bossbar.style.display = 'none'; clearLasers(); phase = 'intro';
  enemies.splice(0).forEach(e => retire(e.m)); ebullets.splice(0).forEach(b => scene.remove(b.m));
  recycle(P.z);
}
let tape=null, replaying=false, restoreShip=null, cursor=0, carry=0;
let energy=100, cool=0, spin=0, dodge=0, direction=1, exhausted=false, threatActive=false;
const trackPoint = new THREE.Vector3();
function paint(){
  const color={Arctic:0x69dfff, Ember:0xff813b, Jade:0x40f6a3}[controls.cfg.color];
  for(const model of [ship,pship]){
    if(!model)continue;
    for(const mesh of model.userData.body.children){
      const mat=mesh.material;
      if(!mat?.vertexColors||mat.metalness>.8)continue;
      mat.color.set(color??0xffffff);
      if(mat.emissiveIntensity===.35)mat.emissive.set(color??PAL[SHIP.pal].stripe);
    }
  }
  if(paused)composer.render();
}
function replay(){
  if(!tape?.frames.length)return;
  if(paused){setPaused(false);toTitle()}
  restoreShip=shipKey;
  setShip(tape.ship);
  start(true);
}
const controls=flight({playing:()=>state==='play'&&!paused&&!replaying,paint,replay});
const surgeButton=document.getElementById('surge');
surgeButton.addEventListener('pointerdown',e=>{e.stopPropagation();requestSurge()});
surgeButton.addEventListener('click',e=>{if(!e.detail)requestSurge();surgeButton.blur()});
addEventListener('keydown',e=>{if(!e.repeat&&e.code==='KeyF')requestSurge()});
function drawSurge(){
  const label=surgeTime?'GO '+Math.ceil(surgeTime)+'s':recharge?Math.ceil(recharge)+'s':'SURGE';
  if(surgeButton.textContent!==label)surgeButton.textContent=label;
  surgeButton.disabled=!!(surgeTime||recharge||!P.alive||replaying);
  surgeButton.dataset.active=String(!!surgeTime);
}

const instruments8=instruments(scene,sun,controls.cfg);
let ambushIn=15;
function start(watch=false,cp=null) {
  ensureAudio();
  if (state === 'play') return;
  if(joy.id!==null)endPtr({pointerId:joy.id});
  fireId=null;
  replaying=watch===true;
  if(!replaying)tape={campaign:ops.config(cp),ship:shipKey,seed:Math.random()*4294967296>>>0,frames:[]};
  ops.begin(tape.campaign);ops.screen('play',false);
  cp=tape.campaign.cp;
  for(const b of bombs)scene.remove(b.mesh);
  bombs.length=0;ambushIn=15;
  cursor=carry=time=0;seed=tape.seed;
  P.z=0;camLook.set(0,2,-8);camera.position.set(0,3,7.5);
  surgeTime=recharge=0;surgePending=false;surgeButton.disabled=false;surgeButton.textContent="SURGE";surgeButton.dataset.active="false";
  energy=100;spin=dodge=cool=0;exhausted=threatActive=false;
  controls.screenState('play',false,false);instruments8.reset();
  effects.reset();
  pending.length = 0;
  for (const s of shots) scene.remove(s.m);
  shots.length = 0;
  for (const q of parts) { retire(q.pts); retire(q.flash); }
  parts.length = 0;
  shake = deadT = toastT = 0;
  hud.toast.style.opacity = 0;
  Object.assign(P, {vx:0, vy:0, roll:0, pitch:0, cd:0, mcd:0});
  score = 0; lives = 3; P.fuel = 100; P.speed = SPD_NORM; P.alive = true; P.inv = 2; ship.visible = true; P.x = 0; P.y = 1.6;
  P.wlv = 1; P.missiles = 0; P.shield = SHIP.armor > 0; missiles.splice(0).forEach(m => scene.remove(m.g)); pickups.splice(0).forEach(k => scene.remove(k.g));
  ship.position.set(P.x,P.y,P.z);ship.rotation.set(0,0,0);
  stage=cp?.stage??1;score=cp?.score??0;lives=cp?.lives??[5,3,3,2][ops.rank];
  P.missiles=cp?.ammo??4;P.wlv=cp?.gun??1;
  wallsPassed=0;enemyT=12/factor();resetWorld(cp?.phase);
  const briefing=ops.mission(stage,lives,D(stage).walls);
  state = 'play'; hud.title.style.display = 'none'; hud.over.style.display = 'none';
  document.body.classList.remove('titleon');
  if(cp?.phase==='fort'){
    P.y=4.5;ship.position.y=P.y;
    banner('FORTRESS',briefing,1.6);
  }else if(cp?.phase==='space'){
    phase='space';spaceT=D(stage).spaceTime;formT=2.5;
    ops.objective.result='SECTOR RESUMED';banner('SPACE','ENEMY SQUADRONS',2);
  }else if(cp?.phase==='boss'){
    phase='boss';spawnBoss();banner('BOSS',bosses[boss.variant],2);
  }else banner('STAGE '+stage,'CLIMB · '+briefing,2.6);
}

// ---------------------------------------------------------------- autopilot (title attract mode + screenshots)
function autopilot() {
  let tx = P.x, ty = 3.2;
  const wall = world.walls.find(w => w.z < P.z - 1 && w.z > P.z - 38);
  const bar = world.barriers.find(b => b.z < P.z - 1 && b.z > P.z - 30);
  const las = lasers.find(L => L.beam ? (L.z < P.z && L.z > P.z - 14) : true);
  if (phase === 'intro') { ty = 1.6; if (wall) ty = wall.top + 1.7; }
  else if (phase !== 'fort') {
    const e = enemies.filter(e => !e.dead && e.z < P.z - 6).sort((a, b) => b.z - a.z)[0];
    if (boss && boss.dying <= 0) { tx = boss.x; ty = boss.y; }
    else if (e) { tx = e.m.position.x; ty = e.y; }
    if (las) ty = las.y > 3.6 ? las.y - 2.2 : las.y + 2.2;
  } else if (wall) { if (wall.gw === 0 || (wall.over ??= random() < 0.4)) { ty = Math.min(7.2, wall.top + 1.6); } else { tx = wall.gx; ty = wall.gy + wall.gh / 2; } }
  else if (bar) { ty = bar.by > 3 ? 2.2 : 6.6; }
  else {
    const t = world.targets.filter(t => t.alive && t.z < P.z - 6 && t.z > P.z - 30).sort((a, b) => b.z - a.z)[0];
    if (t) { tx = t.x * 0.9; ty = Math.max(0.9, (t.h + t.y0) / 2); }
  }
  input.x = THREE.MathUtils.clamp((tx - P.x) * 0.8, -1, 1);
  input.alt = THREE.MathUtils.clamp((ty - P.y) * 0.9, -1, 1); input.spd = 0;
  const pk = pickups.find(k => k.g.position.z < P.z - 2 && k.g.position.z > P.z - 22);
  if (pk && phase !== 'boss' && !lasers.length) { input.x = THREE.MathUtils.clamp((pk.g.position.x - P.x) * 0.8, -1, 1); input.alt = THREE.MathUtils.clamp((pk.g.position.y - P.y) * 0.9, -1, 1); }
  input.fire = true;
}

// ---------------------------------------------------------------- main loop
const clock = new THREE.Clock();
let shake = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
const tmp = new THREE.Vector3();
recycle(0);

function update(dt) {
  advanceTimers(dt);
  time += dt;
  const auto = state !== 'play' || SHOT;
  let flags=0;
  if (auto) autopilot();
  else if (replaying) {
    const f=tape.frames[cursor++];
    input.x=f[1];input.alt=f[2];input.spd=f[3];input.fire=f[4];flags=f[5];ops.weapon=f[6];
  }
  else {
    let kx = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
    let ky = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0);
    let ks = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    if (joy.id === null) { input.x = kx; input.alt = ky; input.spd = ks; }
    else Object.assign(input,stickInput);
    input.fire=!!(keys.Space||fireId!==null);
    flags=controls.read(dt,input,keys,joy.id!==null);
    if(surgePending){flags|=16;surgePending=false}
    if(tape.frames.length<108000)tape.frames.push([dt,input.x,input.alt,input.spd,input.fire,flags,ops.weapon]);
  }

  if(!auto){
    if(surgeTime>0){
      surgeTime=Math.max(0,surgeTime-dt);
      if(surgeTime<1e-6||!P.alive){surgeTime=0;recharge=30}
    }else recharge=Math.max(0,recharge-dt);
    if(recharge<1e-6)recharge=0;
    if((flags&16)&&P.alive&&!recharge&&!surgeTime){
      surgeTime=5;P.cd=0;toast('SURGE · AUTO FIRE');
      if(!replaying)controls.buzz(40);
    }
    drawSurge();
  }else{surgeTime=recharge=0;surgePending=false}
  cool=Math.max(0,cool-dt);spin=Math.max(0,spin-dt);dodge=Math.max(0,dodge-dt);
  if(P.alive && !auto && cool===0 && (flags&12)){
    direction=Math.abs(P.x)>6 ? -Math.sign(P.x) : Math.sign(input.x)|| (P.x>0?-1:1);
    if(flags&8)dodge=.29;else spin=.62;
    cool=1.8;
    if(!replaying)controls.buzz(22);
  }
  const brake=!!(flags&2);
  if(!(flags&1)||energy>=35)exhausted=false;
  const boost=!!(flags&1)&&!brake&&!exhausted&&P.alive;
  energy=THREE.MathUtils.clamp(energy+dt*(boost?-36:15),0,100);
  if(energy===0)exhausted=true;
  // player
  if (P.alive) {
    P.vx = THREE.MathUtils.lerp(P.vx, input.x * 5 * SHIP.steer, 1 - Math.exp(-dt * 7));
    P.vy = THREE.MathUtils.lerp(P.vy, input.alt * 3.4 * SHIP.steer, 1 - Math.exp(-dt * 7));
    const thr = auto ? 0 : input.spd;
    const want = brake ? .8 : boost ? 17 * SHIP.speed : thr >= 0 ? THREE.MathUtils.lerp(SPD_NORM, SPD_FAST * SHIP.speed, thr) : THREE.MathUtils.lerp(SPD_NORM, SPD_SLOW, -thr);
    P.speed = THREE.MathUtils.lerp(P.speed, want*(boost||thr>0?1+.08*ops.mods[0]:1), 1 - Math.exp(-dt * (brake ? 10 : boost ? 6 : 2.5)));
    const pz = P.z;
    P.x = THREE.MathUtils.clamp(P.x + (P.vx+(dodge>0?direction*13:0)) * dt, -8.6, 8.6);
    P.y = THREE.MathUtils.clamp(P.y + P.vy * dt, 0.7, 7.4);
    P.z -= P.speed * dt;
    P.roll = THREE.MathUtils.lerp(P.roll, THREE.MathUtils.clamp(-P.vx / 5 * (0.48 + .022 * P.speed) - (dodge>0?direction*.65:0),-.98,.98), 1 - Math.exp(-dt * 6));
    P.pitch = THREE.MathUtils.lerp(P.pitch, P.vy / 3.4 * 0.3, 1 - Math.exp(-dt * 6));
    P.inv = Math.max(0, P.inv - dt); P.cd -= dt;
    if (input.fire||surgeTime) fire();
    if (state === 'play' && !SHOT) { P.fuel -= dt * 1.4 * (0.6 + 0.4 * P.speed / SPD_NORM) * (phase === 'fort' ? 1 : 0.3); if (P.fuel <= 0) { P.fuel = 0; killPlayer(); } }
    else P.fuel = Math.max(P.fuel - dt * 2.4, 35);
    // wall crossing
    for (const w of world.walls) if (pz > w.z + 0.4 && P.z <= w.z + 0.4) {
      const inX = Math.abs(P.x - w.gx) < w.gw / 2 - 0.9, inY = P.y > w.gy + 0.35 && P.y < w.gy + w.gh - 0.35;
      if (!(inX && inY) && P.y < w.top + 0.45) killPlayer();
      if (P.alive && w.st === stage) wallsPassed++;
    }
    for (const b of world.barriers) if (pz > b.z && P.z <= b.z) { if (Math.abs(P.y - b.by) < 0.75) killPlayer(); if (P.alive && b.st === stage) wallsPassed++; }
    for (const t of world.targets) if (t.alive && P.y < t.h + 0.3 && P.y > t.y0 - 0.3 && Math.abs(P.x - t.x) < t.r + 0.6 && Math.abs(P.z - t.z) < t.r + 0.6) killPlayer();
    ship.visible = P.inv > 0 ? Math.floor(time * 12) % 2 === 0 : true;
  } else {
    P.z -= P.speed * dt; deadT -= dt;
    if (deadT <= 0) {
      if (lives > 0 || state !== 'play') { ops.armor=ops.mods[1]; P.alive = true; P.inv = 2.2; P.shield = SHIP.armor > 0; P.fuel = Math.max(P.fuel, 70); P.x = 0; P.y = 3; ship.visible = true; if (state !== 'play') lives = 3; }
      else { state = 'over'; ops.screen(state,false); overT = performance.now() + 2600; hud.over.style.display = 'flex'; P.alive = true; P.inv = 2; ship.visible = true; lives = 3; }
    }
  }
  ship.position.set(P.x, P.y, P.z);
  ship.rotation.set(P.pitch, 0, P.roll + direction*2*Math.PI*spin/.62);
  const fs = 0.35 + P.speed / SPD_NORM * 0.75;
  for (const f of ship.userData.flames) f.scale.set(1, fs * (0.8 + random() * 0.5), 1);
  updateBombs(dt);
  if(state==='play' && phase==='fort'){
    ops.objective.elapsed+=dt;
    ambushIn-=dt;
    if(ambushIn<=0){ambush();ambushIn=23/factor()}
    for(const seg of world.segs){
      const {pod,tunnel}=seg.userData;
      if(pod&&pod.visible&&P.alive&&pod.position.distanceTo(ship.position)<2.2){
        pod.visible=false;ops.objective.count++;award(12);toast('PILOT RESCUED');sfx('pick');
      }
      if(tunnel&&!tunnel.done){
        const distance=tunnel.z-P.z;
        if(distance>=0){
          const inside=P.alive&&Math.abs(P.x-tunnel.x)<1.9&&P.y<3.9;
          if(distance<1.3&&inside)tunnel.entered=true;
          if(!inside)tunnel.failed=true;
          if(distance>=20){
            tunnel.done=true;
            if(tunnel.entered&&!tunnel.failed){
              P.fuel=100;P.shield=true;ops.bombs=Math.min(8,ops.bombs+2);
              award(35);toast('SECRET CACHE · +35 CR');sfx('pick');
            }
          }
        }
      }
    }
  }
  P.mcd -= dt; updateMissiles(dt); updatePickups(dt);
  shieldMesh.visible = P.shield && P.alive; if (shieldMesh.visible) shieldMesh.material.opacity = 0.14 + Math.sin(time * 6) * 0.05;
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) hud.toast.style.opacity = 0; }
  spdLbl.textContent = boost?'AFTERBURNER':brake?'AIR BRAKE':'SPEED ' + (P.speed < 2.5 ? 'SLOW' : P.speed > 9 ? 'FAST' : 'NORM');

  recycle(P.z);

  // barriers animation
  for (const b of world.barriers) {
    const a = b.zap.geometry.attributes.position;
    for (let i = 0; i < 40; i++) a.setXYZ(i, -HALF + (i / 39) * HALF * 2, b.by + (random() - 0.5) * 0.9, b.z);
    a.needsUpdate = true; b.beam.material.opacity = 0.55 + random() * 0.4;
  }

  // targets
  for (const t of world.targets) {
    if (!t.alive) continue;
    if (t.obj.userData.piv) t.obj.userData.piv.rotation.y += dt * 2;
    const ud = t.obj.userData;
    if (ud.rings) { ud.rings[0].rotation.y += dt * 2.5; ud.rings[1].rotation.z += dt * 1.7; ud.core.scale.setScalar(1 + Math.sin(time * 6) * 0.08); }
    if (ud.lamp) ud.lamp.visible = Math.floor(time * 2.5 + t.x) % 2 === 0;
    if (t.type === 'silo' && t.ms === 'idle' && P.alive && t.z - P.z < -6 && t.z - P.z > (stage === 1 ? -17 : -26) && Math.abs(t.x - P.x) < 9) { t.ms = 'fly'; ud.flame.visible = true; t.h = 0.6; }
    if (t.ms === 'fly') {
      const m = ud.missile; m.position.y += dt * (3 + m.position.y * 0.9) * D(stage).silo;
      m.position.x += THREE.MathUtils.clamp(P.x - (t.x + m.position.x), -1, 1) * dt * 2.2;
      ud.flame.scale.y = 0.8 + random() * 0.6;
      const wp = tmp.set(t.x + m.position.x, m.position.y + 1, t.z);
      if (P.alive && !spin && !dodge && wp.distanceTo(ship.position) < 1.1) { killPlayer(); t.ms = 'gone'; m.visible = false; }
      if (m.position.y > 14) { t.ms = 'gone'; m.visible = false; }
    }
    if (t.type === 'bunker') {
      ud.head.rotation.y = Math.atan2(P.x - t.x, P.z - t.z);
      const dz = t.z - P.z;
      if (dz < -7 && dz > -34 && P.alive) {
        t.cool -= dt;
        if (t.cool <= 0) {
          t.cool = rnd(2.2, 3.2) * D(stage).fire; const nb = D(stage).burst;
          for (let k = 0; k < nb; k++) later(() => {
            if (!t.alive) return;
            const m = ebulMesh(0.15); m.position.set(t.x, 0.7, t.z); scene.add(m);
            ebullets.push({ m, v: new THREE.Vector3(P.x + (nb > 1 ? (k - 1) * 1.2 : 0), P.y, P.z - P.speed).sub(m.position).normalize().multiplyScalar(D(stage).bspd * 0.85), life: 3 });
          }, k * 160);
        }
      }
    }
    if (t.type === 'tank') { t.ph += dt * 0.7; t.x = THREE.MathUtils.clamp(t.x0 + Math.sin(t.ph) * 3, -8.8, 8.8); t.obj.position.x = t.x; t.obj.rotation.y = Math.cos(t.ph) > 0 ? Math.PI / 2 : -Math.PI / 2; }
    if (ud.mine) { t.ph += dt; ud.mine.position.y = ud.baseY + Math.sin(t.ph * 1.6) * 0.35; ud.spin.rotation.y += dt * 1.5; ud.spin.rotation.x += dt * 0.8; t.h = ud.mine.position.y + 0.75; t.y0 = ud.mine.position.y - 0.75; }
    if (t.type === 'turret' || t.type === 'tank') {
      const dz = t.z - P.z;
      t.obj.userData.head.rotation.y = Math.atan2(P.x - t.x, P.z - t.z) - t.obj.rotation.y;
      if (dz < -8 && dz > -42 && P.alive) {
        t.cool -= dt;
        if (t.cool <= 0) {
          t.cool = rnd(1.4, 2.6) * D(stage).fire;
          const m = ebulMesh(0.18);
          m.position.set(t.x, 1.0, t.z); scene.add(m);
          const tgt = new THREE.Vector3(P.x, P.y, P.z - P.speed * 1.2);
          const v = tgt.sub(m.position).normalize().multiplyScalar(D(stage).bspd);
          ebullets.push({ m, v, life: 3 });
        }
      }
    }
  }

  // enemies
  if (phase === 'fort') enemyT -= dt;
  if (enemyT <= 0) { const dd = D(stage); enemyT = rnd(...dd.enemyEvery); const n = 1 + ((random() * dd.enemyMax) | 0); for (let i = 0; i < n; i++) later(() => { if (phase === 'fort') spawnEnemy(); }, i * 350); }
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if(e.tactic==='flank'){
      const goal=THREE.MathUtils.clamp(P.x+e.side*2.7,-8,8);
      e.x+=(goal-e.x)*(1-Math.exp(-dt*1.35));
      e.y+=(P.y-e.y)*dt;
    }else if (!e.form && e.z < P.z-6 && P.alive) {
      const lead = e.tactic==='intercept' ? .72 : 0;
      if (e.tactic!=='sweep') {
        const rate = lead ? 2.1 : 1.5;
        e.x += THREE.MathUtils.clamp(P.x + P.vx*lead-e.x,-rate*dt,rate*dt);
        e.y += THREE.MathUtils.clamp(P.y-e.y,-dt,dt);
        e.amp = lead ? .35 : .85;
      }
    }
    e.z += (e.form ? 9 : 10) * dt; e.ph += dt * 1.8; const ex = e.x + Math.sin(e.ph) * (e.amp ?? 3);
    e.m.position.set(ex, e.y, e.z); e.m.rotation.z = Math.cos(e.ph) * 0.6;
    e.cd -= dt;
    if (e.cd <= 0 && e.z < P.z - 10) {
      e.cd = rnd(1.5, 2.5) * (e.form ? D(stage).formReload : D(stage).enemyReload);
      const m = ebulMesh(0.16); m.position.copy(e.m.position); scene.add(m);
      ebullets.push({ m, v: new THREE.Vector3(P.x + (e.tactic==='intercept' ? P.vx*.4 : 0), P.y, P.z).sub(m.position).normalize().multiplyScalar((stage === 1 ? 13 : 22)*factor()), life: 3 });
    }
    if (P.alive && e.m.position.distanceTo(ship.position) < 1.4) { killPlayer(); e.dead = true; }
    if (e.z > P.z + 25) e.dead = true;
    if (e.dead) { if (e.z <= P.z + 25) boom(e.m.position.clone(), 0xff5bd0, 70, 7, 'jetDown'); retire(e.m); enemies.splice(i, 1); }
  }

  // Sample along the projectile path, including frames spanning a thin wall.

  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i], p = s.m.position;
    const travel=(s.laser?98:62)*dt, steps=Math.max(1,Math.ceil(travel/.55));
    let hit = false;
    s.life -= dt;
    for (let j = 0; j < steps && !hit; j++) {
      p.z -= travel / steps;
      p.x += s.vx * dt / steps;
      for (const t of world.targets) {
        if (t.ms === 'fly') {
          const m = t.obj.userData.missile;
          if (tmp.set(t.x + m.position.x, m.position.y + 1, t.z).distanceTo(p) < 1.0) {
            t.ms = 'gone'; m.visible = false; hit = true; boom(tmp.clone(), 0xffe08a, 50, 5, 'rocket'); if (state === 'play') score += 400; break;
          }
        }
        if (!t.alive) continue;
        if (Math.abs(p.z - t.z) < t.r + 0.7 && Math.abs(p.x - t.x) < t.r + 0.35 && p.y < t.h + 0.5 && p.y > t.y0 - 0.5) {
          hit = !s.laser; destroyTarget(t);
          break;
        }
      }
      if (!hit) for (const e of enemies) if (!e.dead && e.m.position.distanceTo(p) < 1.4) { e.dead = true; hit = true; if (state === 'play') {score += 300;award(7)} maybeDrop(e.m.position, 0.06); break; }
      if (!hit && boss && boss.dying <= 0) {
        const bp = boss.root.position;
        if (Math.abs(p.z - bp.z) < 1.6 && Math.hypot(p.x - bp.x, p.y - bp.y) < 4.2) {
          hit = true;
          if (boss.open && boss.dist < 28 && Math.hypot(p.x - bp.x, p.y - bp.y) < 1.5) {
            if (boss.hitCd > 0) boom(p.clone(), 0xff8080, 6, 2);
            else {
              boss.hitCd = 0.25; damageBoss(SHIP.power*(s.laser?1.7:1), p);
            }
          } else boom(p.clone(), 0x7ffcff, 10, 3);
        }
      }
      if (!hit) for (const w of world.walls) if (Math.abs(p.z - w.z) < 0.6) {
        const inX = Math.abs(p.x - w.gx) < w.gw / 2, inY = p.y > w.gy && p.y < w.gy + w.gh;
        if (!(inX && inY) && p.y < w.top) { hit = true; boom(p.clone(), 0x7ffcff, 14, 3); }
      }
    }
    if (hit || s.life <= 0) { scene.remove(s.m); shots.splice(i, 1); }
  }
  // enemy bullets
  for (let i = ebullets.length - 1; i >= 0; i--) {
    const b = ebullets[i]; b.m.position.addScaledVector(b.v, dt); b.life -= dt;
    if (P.alive && !spin && !dodge && b.m.position.distanceTo(ship.position) < 0.75) { killPlayer(); b.life = 0; }
    if (b.life <= 0) { scene.remove(b.m); ebullets.splice(i, 1); }
  }
  // particles
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i]; q.life -= dt * 1.1;
    const a = q.pts.geometry.attributes.position;
    q.v.forEach((v, k) => { v.y -= 9 * dt; a.setXYZ(k, a.getX(k) + v.x * dt, Math.max(0.05, a.getY(k) + v.y * dt), a.getZ(k) + v.z * dt); });
    a.needsUpdate = true; q.pts.material.opacity = Math.max(0, q.life);
    q.flash.scale.setScalar(1 + (1 - q.life) * 3); q.flash.material.opacity = Math.max(0, q.life * 2 - 1);
    if (q.life <= 0) { scene.remove(q.pts, q.flash); q.pts.geometry.dispose(); q.pts.material.dispose(); q.flash.material.dispose(); parts.splice(i, 1); }
  }

  // phases: fortress -> space -> boss
  if (phase === 'intro' && world.fortZ !== null && P.z < world.fortZ + 2) {
    phase='fort';savePoint();
  }
  if (phase === 'fort' && world.spaceZ !== null && P.z < world.spaceZ) {
    const won=state==='play' && ops.finish(lives);
    if(won)award(55);
    phase='space';spaceT=D(stage).spaceTime;formT=2.5;savePoint();
    banner('SPACE',won?'CONTRACT COMPLETE · +55 CR':'ENEMY SQUADRONS',2.2);
  } else if (phase === 'space') {
    spaceT -= dt; formT -= dt;
    if (formT <= 0 && spaceT > 6) { formT = D(stage).formEvery * rnd(0.85, 1.2); spawnFormation(); }
    if (spaceT <= 0) { phase='boss';spawnBoss();savePoint();banner('WARNING',bosses[boss.variant]+' APPROACHING',2.6); sfx('warn'); }
  }
  if (boss) updateBoss(dt);
  marker.visible = phase !== 'fort' && P.alive; marker.position.set(P.x, SPACE_Y + 0.03, P.z); marker.scale.setScalar(0.8 + (P.y - SPACE_Y) * 0.08);
  hud.hint.style.visibility = phase === 'fort' || phase === 'intro' ? '' : 'hidden';
  updateLasers(dt);

  // camera
  if (camMode === 'iso') {
    // Raised diagonal view
    view=deckCam;
    // Follow more closely at the left edge to keep the aircraft on screen.
    camLook.set(P.x*(P.x<0?.73:.46),2,P.z);
    const reach=distance*Math.cos(pitch);
    view.position.set(camLook.x+reach*Math.sin(yaw),2+distance*Math.sin(pitch),P.z+reach*Math.cos(yaw));
  } else if(camMode==='pilot'){
    view=camera;
    view.position.set(P.x,P.y+.36,P.z-.55);
    camLook.set(P.x+P.vx*.24,P.y+.36+P.vy*.24,P.z-14);
    ship.visible=false;
  } else {
    view = camera;
    camPos.set(P.x * 0.75, P.y * 0.85 + 1.9, P.z + 7.5);
    camera.position.lerp(camPos, 1 - Math.exp(-dt * 9)); camera.position.z = camPos.z;
    camLook.set(P.x * 0.9, P.y * 0.9 + 0.4, P.z - 10);
  }
  if (shake > 0) { shake -= dt; view.position.x += (random() - 0.5) * shake; view.position.y += (random() - 0.5) * shake; }
  view.lookAt(camLook);
  if(camMode==='pilot')view.rotateZ(ship.rotation.z-P.roll*.68);
  rp.camera = view;
  effects.tick(dt, stage, ship, P, lives);
  if(state==='play'){
    ops.hud(P,lives,phase,replaying);
    const missile=world.targets.some(t=>t.ms==='fly' && t.z<P.z && t.z>P.z-32);
    const laser=lasers.some(l=>l.z<P.z&&Math.abs(l.y-P.y)<1);
    const threat=laser?'LASER · CHANGE ALTITUDE':missile?'MISSILE · EVADE':'';
    if(threat&&!threatActive&&!replaying)controls.buzz([35,35,35]);
    threatActive=!!threat;
    const track=targetPos(missileTarget(ship.position),trackPoint);
    instruments8.tick({P,stage,view,camMode,threat,track,armed:ops.weapon===2&&P.missiles>0,lives,boost:energy,cool,
      playing:true,time,dt,targets:world.targets,enemies,boss,replay:replaying,
      motion:controls.live()?(controls.cfg.mode==='Hybrid'?'GYRO + STICK':'GYRO'):'STICK'});
  }else if(state==='over')controls.screenState(state,false,!!tape?.frames.length);
  stars.position.set(view.position.x, 0, view.position.z);

  sun.position.set(P.x, 32, P.z - 5); sun.target.position.set(P.x, 0, P.z - 5);

  // HUD
  if (!replaying && score > hi) { hi = score; try { localStorage.setItem('a1f3d_hi', hi); } catch (e) {} }
  hud.score.textContent = 'SCORE ' + String(score).padStart(7, '0');
  hud.hi.textContent = 'HI ' + String(hi).padStart(7, '0');
  hud.lives.textContent = '▲'.repeat(Math.max(0, lives));
  hud.fuel.style.width = P.fuel + '%';
  const need = D(stage).walls;
  hud.weap.textContent = 'GUN LV' + P.wlv + (P.missiles ? '  ·  MSL ' + P.missiles : '') + (P.shield ? '  ·  SHIELD' : '');
  hud.stage.textContent = 'STAGE ' + stage + '  ·  ' + (phase === 'intro' ? 'APPROACH' : phase === 'fort' ? 'WALL ' + Math.min(wallsPassed, need) + '/' + need : phase === 'space' ? 'SPACE ' + Math.max(0, Math.ceil(spaceT)) + 's' : 'BOSS');
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) hud.banner.style.display = 'none'; }
  hud.fuel.style.filter = P.fuel < 25 && Math.floor(time * 4) % 2 ? 'brightness(2)' : '';
}

function loop() {
  if (paused) { clock.getDelta(); requestAnimationFrame(loop); return; }
  if (state === 'over' && performance.now() > overT) toTitle();
  const dt = Math.min(clock.getDelta(), 1 / 20);
  if(replaying&&state==='play'){
    carry+=dt;
    while(cursor<tape.frames.length && carry>=tape.frames[cursor][0] && state==='play'){
      const delta=tape.frames[cursor][0];carry-=delta;update(delta);
    }
    if(cursor===tape.frames.length&&state==='play')toTitle();
  }else update(dt);
  composer.render();
  renderHangar(dt);
  requestAnimationFrame(loop);
}
// ---------------------------------------------------------------- hangar
const prevCanvas = document.getElementById('shipPrev');
const pren = new THREE.WebGLRenderer({ canvas: prevCanvas, alpha: true, antialias: true });
pren.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); pren.toneMapping = THREE.ACESFilmicToneMapping;
const pscene = new THREE.Scene();
{ const pm = new THREE.PMREMGenerator(pren); pscene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pscene.environmentIntensity = 0.5; }
pscene.add(new THREE.HemisphereLight(0xbfd8ff, 0x201030, 1.4));
const pkey = new THREE.DirectionalLight(0xffffff, 2.4); pkey.position.set(3, 5, 4); pscene.add(pkey);
const pcam = new THREE.PerspectiveCamera(30, 1, 0.1, 50); pcam.position.set(0, 2.6, 7.2); pcam.lookAt(0, 0, 0);
let pship = null;
function updateHangar() {
  if (pship) retire(pship);
  pship = buildShip(SHIP.pal, shipKey); pscene.add(pship);paint();
  $('shipName').textContent = SHIP.name; $('shipDesc').textContent = SHIP.desc;
  document.querySelectorAll('#stats i').forEach((el, i) => el.style.width = SHIP.bars[i] + '%');
}
function sizePrev() { const r = prevCanvas.getBoundingClientRect(); if (r.width) { pren.setSize(r.width, r.height, false); pcam.aspect = r.width / r.height; pcam.updateProjectionMatrix(); } }
document.getElementById('pauseBtn').addEventListener('pointerdown', e => { e.stopPropagation(); setPaused(true); });
document.getElementById('resumeBtn').addEventListener('pointerdown', e => { e.stopPropagation(); setPaused(false); });
document.getElementById('hangarBtn').addEventListener('pointerdown', e => { e.stopPropagation(); toTitle(); if (ac) ac.resume(); });
document.getElementById('soundBtn').addEventListener('pointerdown', e => { e.stopPropagation(); setSound(!soundOn); });
setSound(soundOn);
hud.pause.addEventListener('pointerdown', e => e.stopPropagation());
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });   // auto-pause when the app goes to background
for (const [id, d] of [['prevShip', -1], ['nextShip', 1]]) document.getElementById(id).addEventListener('pointerdown', e => {
  e.stopPropagation(); const i = SHIP_KEYS.indexOf(shipKey); setShip(SHIP_KEYS[(i + d + SHIP_KEYS.length) % SHIP_KEYS.length]);
});
addEventListener('keydown', e => { if (state === 'title' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { const i = SHIP_KEYS.indexOf(shipKey); setShip(SHIP_KEYS[(i + (e.code === 'ArrowLeft' ? -1 : 1) + SHIP_KEYS.length) % SHIP_KEYS.length]); } });
addEventListener('resize', sizePrev);
updateHangar(); sizePrev();
function renderHangar(dt) {
  if (state !== 'title' || !pship) return;
  pship.rotation.y += dt * 0.8; pship.rotation.z = Math.sin(time * 1.3) * 0.12; pship.position.y = Math.sin(time * 2) * 0.08;
  for (const f of pship.userData.flames) f.scale.set(1, 0.8 + random() * 0.4, 1);
  pren.render(pscene, pcam);
}

// ---------------------------------------------------------------- warm-up: compile every shader once at load (no mid-game stutter)
{
  const warm = new THREE.Group(); warm.position.set(0, 2, P.z - 14);
  for (const k of SHIP_KEYS) warm.add(buildShip(SHIPS[k].pal, k));
  warm.add(buildShip('enemy'));
  const bb = buildBoss(); bb.root.scale.setScalar(0.3); warm.add(bb.root);
  const tseg = new THREE.Group(), nT = world.targets.length;
  for (const t of ['turret', 'fuel', 'radar', 'silo', 'generator', 'jet', 'bunker', 'antenna', 'tank', 'mine', 'crates']) addTarget(tseg, t, 0, 0);
  world.targets.length = nT; tseg.scale.setScalar(0.2); warm.add(tseg);
  for (const k in PICK) { const c = new THREE.Mesh(GEO.capsule, PICK[k].mat); warm.add(c, new THREE.Mesh(GEO.capRing, PICK[k].ringMat)); }
  warm.add(new THREE.Mesh(GEO.shot, M.shot), new THREE.Mesh(GEO.ebul, M.ebul), new THREE.Mesh(GEO.mslBody, M.missile), new THREE.Mesh(GEO.mslFlame, M.mslFlame),
    new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 0.5), M.laser), new THREE.Mesh(new THREE.PlaneGeometry(1, 1), M.laserWarn), new THREE.Mesh(GEO.shield, shieldMesh.material));
  const bp = new THREE.BufferGeometry(); bp.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  warm.add(new THREE.Points(bp, new THREE.PointsMaterial({ size: 0.45, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  warm.add(new THREE.Mesh(GEO.flash, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  scene.add(warm);
  try { renderer.compile(scene, deckCam); renderer.compile(scene, camera); composer.render(); } catch (e) {}
  sharedMaterial.add(shieldMesh.material);
  for (const item of Object.values(PICK)) {
    sharedMaterial.add(item.mat);
    sharedMaterial.add(item.ringMat);
  }
  retire(warm);
}

window.__sfx = k => sfx(k);   // test hook
window.__boomSfx = (k, x, y, z) => sfx(k, new THREE.Vector3(x, y, z));   // spatial destruction test hook
window.__dbg = () => ({ audio: ac ? ac.state : 'none', mood: mus.mood, step: mus.step, snd: soundOn, programs: renderer.info.programs.length, wlv: P.wlv, msl: P.missiles, shield: P.shield, picks: pickups.length, ship: shipKey });   // test hook
if (SHOT) { hud.title.style.display = 'none'; state = 'play'; document.body.classList.remove('titleon'); }
if (import.meta.env.DEV && params.has('boss')) { phase = 'boss'; spawnBoss(); }   // test only: jump straight to the boss
loop();

}
// Boot once the React host has rendered the HUD DOM (#app and friends).
(function __bootFortress() {
  if (document.getElementById('app')) { __startGame(); return; }
  requestAnimationFrame(__bootFortress);
})();
