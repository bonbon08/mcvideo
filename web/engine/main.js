// Einstiegspunkt im Browser: lädt eine kompilierte Zeitleiste und rendert beliebige Zeitpunkte deterministisch.
import * as THREE from 'three';
import { buildAtlas } from './textures.js';
import { buildWorld, meshWorld, makeBuildGroups, isIndoor, CX, CZ, H } from './world.js';
import { createActor, applyPose } from './characters.js';
import { clamp, lerp, smoothstep, easeInOut, angleLerp, hashStr, valueNoise, rngFor } from './rng.js';
import { drawOverlay } from './overlay.js';

let TL = null;
let renderer, glCanvas, outCanvas, outCtx;
let atlas, materials;
let current = { index: -1 };

const TIMES = {
  day: { top: '#5f9cf5', horizon: '#b9d7ff', sun: [0.45, 0.8, 0.35], sunCol: '#fff3df', sunI: 2.4, hemiSky: '#cfe3ff', hemiGround: '#7a6a4a', hemiI: 1.15, fog: [38, 78] },
  morning: { top: '#7ea6e0', horizon: '#f4cfa6', sun: [0.85, 0.32, 0.3], sunCol: '#ffd8a8', sunI: 2.0, hemiSky: '#e8d8c8', hemiGround: '#6a5a40', hemiI: 0.95, fog: [32, 72] },
  sunset: { top: '#3f4f8f', horizon: '#ff9558', sun: [-0.85, 0.22, 0.35], sunCol: '#ffa066', sunI: 2.2, hemiSky: '#d8a8a8', hemiGround: '#5a4a40', hemiI: 0.95, fog: [30, 70] },
  night: { top: '#03081a', horizon: '#13203f', sun: [0.3, 0.7, -0.4], sunCol: '#9fb4ff', sunI: 0.45, hemiSky: '#2a3a6a', hemiGround: '#141820', hemiI: 0.32, fog: [26, 62], stars: true, moon: true },
};
TIMES.evening = TIMES.sunset;
TIMES.noon = TIMES.day;

function makeMaterials(tex) {
  return {
    solid: new THREE.MeshLambertMaterial({ map: tex, vertexColors: true }),
    cutout: new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide }),
    water: new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, transparent: true, opacity: 0.78, depthWrite: false }),
    emissive: new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide }),
  };
}

function skyMaterial(top, horizon) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, horizon: { value: new THREE.Color(horizon) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 horizon; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.05,0.0,1.0); gl_FragColor = vec4(mix(horizon, top, pow(h,0.8)),1.0);\n#include <colorspace_fragment>\n}',
  });
}

function squareSprite(color, size) {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(3, 3, 10, 10);
  ctx.globalAlpha = 0.35;
  ctx.fillRect(1, 1, 14, 14);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: false, depthWrite: false }));
  s.scale.setScalar(size);
  return s;
}

function buildClouds(seed) {
  const cells = [];
  const N = 40, size = 9;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) if (valueNoise(i * 0.35, j * 0.35, seed + 7) > 0.66) cells.push([i, j]);
  const geo = new THREE.BoxGeometry(size, 3, size);
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, fog: false });
  const im = new THREE.InstancedMesh(geo, m, Math.max(1, cells.length));
  const m4 = new THREE.Matrix4();
  cells.forEach(([i, j], k) => im.setMatrixAt(k, m4.makeTranslation((i - N / 2) * size, 0, (j - N / 2) * size)));
  im.count = cells.length;
  const g = new THREE.Group();
  g.add(im);
  g.userData.span = N * size;
  return g;
}

function buildStars(seed) {
  const r = rngFor('stars', seed);
  const pos = [];
  for (let i = 0; i < 900; i++) {
    const u = r() * 2 - 1, a = r() * Math.PI * 2;
    const y = Math.abs(u) * 0.95 + 0.05;
    const s = Math.sqrt(1 - y * y);
    pos.push(Math.cos(a) * s * 400, y * 400, Math.sin(a) * s * 400);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false }));
}

function buildWeather(kind, seed) {
  const r = rngFor('weather', seed);
  const n = kind === 'rain' ? 5000 : 3500;
  const base = [];
  for (let i = 0; i < n; i++) base.push([r() * 60 - 30, r() * 30, r() * 60 - 30, r()]);
  const g = new THREE.BufferGeometry();
  const arr = new Float32Array(n * (kind === 'rain' ? 6 : 3));
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const obj = kind === 'rain'
    ? new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaabbdd, transparent: true, opacity: 0.55 }))
    : new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, opacity: 0.9 }));
  obj.frustumCulled = false;
  obj.userData = { kind, base };
  return obj;
}

function updateWeather(obj, t, center) {
  const { kind, base } = obj.userData;
  const a = obj.geometry.attributes.position.array;
  for (let i = 0; i < base.length; i++) {
    const [bx, by, bz, ph] = base[i];
    if (kind === 'rain') {
      const y = 30 - ((by + t * 22 + ph * 30) % 30);
      const x = center.x + bx, z = center.z + bz, yy = center.y - 6 + y;
      a.set([x, yy, z, x + 0.05, yy - 0.7, z], i * 6);
    } else {
      const y = 30 - ((by + t * 1.6 + ph * 30) % 30);
      a.set([center.x + bx + Math.sin(t * 0.8 + ph * 20) * 0.6, center.y - 6 + y, center.z + bz + Math.cos(t * 0.6 + ph * 15) * 0.6], i * 3);
    }
  }
  obj.geometry.attributes.position.needsUpdate = true;
}

async function loadScene(index) {
  const sc = TL.scenes[index];
  if (current.scene) {
    current.scene.traverse((o) => { if (o.geometry && !o.userData.shared) o.geometry.dispose(); });
  }
  const scene = new THREE.Scene();
  const set = sc.set;
  const indoor = isIndoor(set);
  const tm = { ...(TIMES[sc.time] || TIMES.day) };
  if (sc.weather === 'rain' || sc.weather === 'snow') {
    tm.top = mixHex(tm.top, '#7a8494', 0.65);
    tm.horizon = mixHex(tm.horizon, '#9aa2ae', 0.6);
    tm.sunI *= 0.45;
    tm.hemiI *= 0.9;
    tm.fog = [tm.fog[0] * 0.6, tm.fog[1] * 0.75];
  }
  const world = buildWorld(sc);
  const { group, lights } = meshWorld(world, atlas, materials);
  scene.add(group);
  const builds = makeBuildGroups(world, atlas, materials);
  builds.forEach((b) => { scene.add(b.group); b.setProgress(1); });

  const fogCol = indoor ? new THREE.Color(set === 'cave' ? '#05060a' : '#1a140e') : new THREE.Color(tm.horizon);
  scene.fog = new THREE.Fog(fogCol, indoor ? 20 : tm.fog[0], indoor ? 60 : tm.fog[1]);
  scene.background = fogCol;
  if (!indoor || set === 'interior') {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 24, 16), skyMaterial(tm.top, tm.horizon));
    sky.renderOrder = -10;
    scene.add(sky);
    sky.userData.follow = true;
    current.sky = sky;
  } else current.sky = null;

  const sunDir = new THREE.Vector3(...tm.sun).normalize();
  const hemi = new THREE.HemisphereLight(tm.hemiSky, tm.hemiGround, indoor ? (set === 'cave' ? 0.28 : 0.85) : tm.hemiI);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(tm.sunCol, set === 'cave' ? 0 : set === 'interior' ? tm.sunI * 0.8 : tm.sunI);
  const stage = new THREE.Vector3(CX, world.stageY, CZ);
  sun.position.copy(stage).addScaledVector(sunDir, 60);
  sun.target.position.copy(stage);
  sun.castShadow = set !== 'cave';
  sun.shadow.mapSize.set(4096, 4096);
  const sc2 = sun.shadow.camera;
  sc2.left = -42; sc2.right = 42; sc2.top = 42; sc2.bottom = -42; sc2.near = 1; sc2.far = 160;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // Lichtquellen (Fackeln, Laternen, Lava): die nächsten zur Bühne
  const night = sc.time === 'night' || indoor;
  lights.sort((a, b) => Math.hypot(a.x - CX, a.z - CZ) - Math.hypot(b.x - CX, b.z - CZ));
  const flick = [];
  for (const l of lights.slice(0, 10)) {
    const pl = new THREE.PointLight(l.color, night ? (set === 'cave' ? 14 : 9) : 2.5, night ? 16 : 9, 1.4);
    pl.position.set(l.x, l.y + 0.3, l.z);
    scene.add(pl);
    flick.push({ pl, base: pl.intensity, ph: (l.x * 7.1 + l.z * 3.3) % 6 });
  }

  let sunSprite = null, clouds = null, stars = null, weather = null;
  if (!indoor) {
    sunSprite = squareSprite(tm.moon ? '#e8eeff' : '#fff6c8', tm.moon ? 26 : 34);
    sunSprite.position.copy(sunDir).multiplyScalar(380);
    sunSprite.userData.dir = sunDir.clone();
    scene.add(sunSprite);
    if (sc.weather !== 'rain') {
      clouds = buildClouds(sc.seed ?? 3);
      clouds.position.y = world.stageY + 34;
      clouds.children[0].material.color.set(tm.stars ? '#3a4560' : sc.time === 'sunset' ? '#ffd2b8' : '#ffffff');
      scene.add(clouds);
    }
    if (tm.stars) { stars = buildStars(sc.seed ?? 1); scene.add(stars); }
    if (sc.weather === 'rain' || sc.weather === 'snow') { weather = buildWeather(sc.weather, sc.seed ?? 5); scene.add(weather); }
  }

  // Darsteller
  const rigs = {};
  for (const id of Object.keys(sc.actors)) {
    const spec = TL.cast[id];
    const rig = createActor(spec || { type: 'human' });
    scene.add(rig.root);
    rigs[id] = rig;
  }

  current = { index, scene, world, sc, rigs, builds, sun, sunSprite, clouds, stars, weather, flick, sky: current.sky };
}

function mixHex(a, b, t) {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
}

// ---------- Zustand der Darsteller zu Zeit t ----------

function hash01(s) { return (hashStr(s) % 10000) / 10000; }

function baseState(sc, id) {
  const a = sc.actors[id];
  return {
    x: a.x, z: a.z, yaw: a.yaw, visible: a.visible !== false, pose: a.pose || 'stand', poseAmt: 1, prevPose: 'stand',
    emotion: a.emotion || 'neutral', item: a.item || null, look: a.look ?? null,
    walkPhase: 0, walkAmt: 0, armRx: 0, armRz: 0, armLx: 0, armLz: 0, headYaw: 0, headPitch: 0, headRoll: 0,
    bodyY: 0, hop: 0, lean: 0, mouth: 0, blink: false, gesture: null,
  };
}

function evalActor(sc, id, t) {
  const s = baseState(sc, id);
  for (const a of sc.actions) {
    if (a.who !== id || a.start > t) continue;
    const dur = Math.max(1e-3, a.end - a.start);
    const p = clamp((t - a.start) / dur, 0, 1);
    switch (a.do) {
      case 'walk':
      case 'run': {
        const dx = a.to[0] - a.from[0], dz = a.to[1] - a.from[1];
        const dist = Math.hypot(dx, dz);
        const travel = dist > 0.01 ? Math.atan2(dx, dz) : s.yaw;
        const pe = p; // konstante Geschwindigkeit
        s.x = a.from[0] + dx * pe;
        s.z = a.from[1] + dz * pe;
        const startYaw = s.yaw;
        s.yaw = angleLerp(startYaw, travel, clamp((t - a.start) / 0.3, 0, 1));
        if (p < 1) {
          s.walkAmt = Math.min(1, (t - a.start) / 0.2, (a.end - t) / 0.2);
          s.walkPhase = dist * pe * (a.do === 'run' ? 2.0 : 2.7);
          if (a.do === 'run') { s.walkAmt *= 1.4; s.lean = 0.15; }
        }
        if (p >= 1 && a.endYaw !== undefined && a.endYaw !== null) s.yaw = angleLerp(travel, a.endYaw, clamp((t - a.end) / 0.35, 0, 1));
        break;
      }
      case 'turn':
      case 'face':
        s.yaw = angleLerp(a.fromYaw, a.toYaw, easeInOut(p));
        break;
      case 'sit': case 'lie': case 'sleep':
        s.prevPose = s.pose;
        s.pose = a.do === 'sleep' ? 'lie' : a.do;
        s.poseAmt = easeInOut(p);
        if (a.do === 'sleep' && p >= 1) s.emotion = 'sleepy';
        break;
      case 'stand':
        if (s.pose !== 'stand') { s.poseAmt = 1 - easeInOut(p); if (p >= 1) s.pose = 'stand'; }
        break;
      case 'emote': s.emotion = a.emotion; break;
      case 'hold': s.item = a.item || null; break;
      case 'appear': s.visible = true; if (a.at) { s.x = a.at[0]; s.z = a.at[1]; } break;
      case 'disappear': s.visible = false; break;
      case 'look_at': s.look = a.target ?? null; break;
      case 'teleport': s.x = a.at[0]; s.z = a.at[1]; if (a.yaw !== undefined) s.yaw = a.yaw; break;
      default:
        if (p < 1) s.gesture = { name: a.do, p, lt: t - a.start, dur, a };
    }
  }
  return s;
}

function applyGesture(s, g) {
  const env = smoothstep(0, 0.25, g.lt) * (1 - smoothstep(g.dur - 0.25, g.dur, g.lt));
  const lt = g.lt;
  switch (g.name) {
    case 'wave': s.armRx = lerp(s.armRx, -2.85, env); s.armRz = (-0.25 + Math.sin(lt * 11) * 0.38) * env; break;
    case 'point': s.armRx = lerp(s.armRx, -1.55, env); break;
    case 'nod': s.headPitch += Math.sin(lt * Math.PI * 4) * 0.28 * env; break;
    case 'shake': s.headYaw += Math.sin(lt * Math.PI * 5) * 0.4 * env; break;
    case 'jump': s.hop = Math.sin(g.p * Math.PI) * 0.9; s.armRx = s.armLx = -0.4 * env; break;
    case 'celebrate': s.armRx = s.armLx = -2.8 * env; s.armRz = -0.3 * env; s.armLz = 0.3 * env; s.hop = Math.abs(Math.sin(lt * 7)) * 0.35 * env; break;
    case 'swing': case 'mine': case 'chop': s.armRx = (-1.3 - Math.sin(lt * 13) * 0.8) * env; s.headPitch += 0.25 * env; break;
    case 'think': s.armRx = -2.1 * env; s.armRz = 0.55 * env; s.headPitch -= 0.15 * env; s.headYaw += 0.2 * env; break;
    case 'shrug': s.armRx = s.armLx = -0.5 * env; s.armRz = -0.45 * env; s.armLz = 0.45 * env; s.headRoll = 0.15 * env; break;
    case 'bow': s.lean = 0.55 * env; s.headPitch += 0.2 * env; break;
    case 'clap': s.armRx = s.armLx = -1.3 * env; s.armRz = (0.35 + Math.sin(lt * 16) * 0.12) * env; s.armLz = -(0.35 + Math.sin(lt * 16) * 0.12) * env; break;
    case 'eat': s.armRx = (-2.0 + Math.sin(lt * 10) * 0.15) * env; s.armRz = 0.45 * env; break;
    case 'dance': s.armRx = Math.sin(lt * 6) * 1.4 * env - 0.6 * env; s.armLx = -Math.sin(lt * 6) * 1.4 * env - 0.6 * env; s.hop = Math.abs(Math.sin(lt * 6)) * 0.18 * env; s.headRoll = Math.sin(lt * 6) * 0.12 * env; break;
    case 'look_around': s.headYaw += Math.sin(lt * 1.9) * 0.9 * env; break;
    case 'look_down': s.headPitch += 0.6 * env; break;
    case 'look_up': s.headPitch -= 0.6 * env; break;
    case 'hug': s.armRx = s.armLx = -1.45 * env; s.armRz = 0.5 * env; s.armLz = -0.5 * env; break;
    case 'cry': s.headPitch += 0.45 * env; s.armRx = -2.0 * env; s.armRz = 0.5 * env; s.armLx = -2.0 * env; s.armLz = -0.5 * env; break;
    case 'give': case 'offer': s.armRx = lerp(s.armRx, -1.3, env); break;
    case 'place': s.armRx = (-1.0 - Math.max(0, Math.sin(lt * 7)) * 0.5) * env; s.headPitch += 0.3 * env; break;
  }
}

function speechAt(sc, t) {
  let cur = null, prev = null;
  for (const sp of sc.speech) {
    if (sp.start <= t) { prev = cur; cur = sp; }
  }
  return { cur, prev };
}

function envAt(sp, t) {
  if (!sp || !sp.env || t < sp.start || t > sp.end) return 0;
  const i = Math.floor((t - sp.start) * sp.envFps);
  return sp.env[i] || 0;
}

function headPos(states, rigs, id, out = new THREE.Vector3()) {
  const s = states[id];
  const r = rigs[id];
  return out.set(s.x, s.y + (r ? r.eye : 1.6), s.z);
}

function computeStates(t) {
  const { sc, world, rigs } = current;
  const states = {};
  for (const id of Object.keys(sc.actors)) {
    const s = evalActor(sc, id, t);
    s.x += CX; s.z += CZ;
    s.y = world.groundAt(s.x, s.z) + s.hop;
    states[id] = s;
  }
  const { cur, prev } = speechAt(sc, t);
  for (const id of Object.keys(states)) {
    const s = states[id];
    const rig = rigs[id];
    const ph = hash01(id) * 10;
    // Atmung / Leerlauf
    s.bodyY += Math.sin(t * 1.9 + ph) * 0.006;
    s.armRz += Math.sin(t * 1.3 + ph) * 0.03;
    s.armLz -= Math.sin(t * 1.3 + ph) * 0.03;
    const period = 3.3 + hash01(id + 'b') * 2;
    s.blink = (t + ph) % period < 0.13;
    // Blickrichtung
    let target = null, weight = 0;
    if (s.look && states[s.look]) target = s.look;
    else if (Array.isArray(s.look)) target = s.look;
    else if (cur && t < cur.end + 1.5) {
      const speaker = cur.who;
      if (speaker && speaker !== id && states[speaker]) target = speaker;
      else if (speaker === id) target = cur.to && states[cur.to] ? cur.to : nearestOther(states, id);
      weight = smoothstep(cur.start - 0.1, cur.start + 0.35, t) * (1 - smoothstep(cur.end + 0.9, cur.end + 1.5, t));
    }
    if (s.look) weight = 1;
    if (target && s.walkAmt < 0.5) {
      const tp = Array.isArray(target) ? new THREE.Vector3(target[0] + CX, s.y + 1.5, target[1] + CZ) : null;
      const tx = tp ? tp.x : states[target].x, tz = tp ? tp.z : states[target].z;
      const ty = tp ? tp.y : states[target].y + (rigs[target]?.eye ?? 1.5);
      const want = Math.atan2(tx - s.x, tz - s.z);
      let rel = ((want - s.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      rel = clamp(rel, -1.2, 1.2);
      const dist = Math.hypot(tx - s.x, tz - s.z);
      const pitch = -Math.atan2(ty - (s.y + rig.eye), Math.max(0.5, dist));
      s.headYaw += rel * weight;
      s.headPitch += clamp(pitch, -0.6, 0.6) * weight;
      // bei großem Winkel dreht der Oberkörper leicht mit
      s.torsoYaw = rel * 0.25 * weight;
      s.headYaw -= s.torsoYaw;
    }
    // Sprechen
    if (cur && cur.who === id && t >= cur.start && t <= cur.end) {
      const e = envAt(cur, t);
      s.mouth = e > 0.55 ? 2 : e > 0.18 ? 1 : 0;
      s.headPitch += Math.sin(t * 5.1 + ph) * 0.035 * Math.min(1, e * 2);
      if (!s.gesture && rig.kind === 'human') {
        const g = Math.max(0, Math.sin(t * 0.9 + ph)) ** 2;
        s.armRx += -0.35 * g;
        s.armRz += -0.12 * g;
      }
    }
    if (s.gesture) applyGesture(s, s.gesture);
    if (s.pose === 'sit' && s.poseAmt > 0.5) s.y -= 0.02;
  }
  return states;
}

function nearestOther(states, id) {
  let best = null, bd = 1e9;
  for (const o of Object.keys(states)) {
    if (o === id || !states[o].visible) continue;
    const d = Math.hypot(states[o].x - states[id].x, states[o].z - states[id].z);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

// ---------- Kamera ----------

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const fwdOf = (yaw) => V(Math.sin(yaw), 0, Math.cos(yaw));
const rightOf = (yaw) => V(-Math.cos(yaw), 0, Math.sin(yaw));
const rotY = (v, a) => V(v.x * Math.cos(a) + v.z * Math.sin(a), v.y, -v.x * Math.sin(a) + v.z * Math.cos(a));

function shotAt(sc, t) {
  let s = sc.shots[0];
  for (const sh of sc.shots) if (sh.start <= t + 1e-6) s = sh;
  return s;
}

function computeCamera(shot, t, states) {
  const { rigs, world } = current;
  const aspect = TL.width / TL.height;
  const k = aspect < 1 ? 1.45 : 1;
  const dur = Math.max(0.01, shot.end - shot.start);
  const p = easeInOut((t - shot.start) / dur);
  const lin = clamp((t - shot.start) / dur, 0, 1);
  const vis = Object.keys(states).filter((id) => states[id].visible);
  const ref = (id) => (id && states[id] ? id : null);
  const on = ref(Array.isArray(shot.on) ? shot.on[0] : shot.on) || vis[0];
  const other = ref(Array.isArray(shot.on) ? shot.on[1] : shot.with) || (on ? nearestOther(states, on) : null);
  const stage = V(CX, world.stageY, CZ);
  const centroid = () => {
    const ids = Array.isArray(shot.on) ? shot.on.filter(ref) : vis;
    if (!ids.length) return stage.clone();
    const c = V();
    ids.forEach((id) => c.add(V(states[id].x, states[id].y, states[id].z)));
    return c.multiplyScalar(1 / ids.length);
  };
  const groupAngle = () => {
    if (shot.angle !== undefined) return (shot.angle * Math.PI) / 180;
    const ids = vis.filter((id) => rigs[id].kind === 'human');
    if (ids.length >= 2) {
      const a = states[ids[0]], b = states[ids[1]];
      const n = V(b.z - a.z, 0, -(b.x - a.x)).normalize();
      const f = fwdOf(a.yaw).add(fwdOf(b.yaw));
      if (n.dot(f) < 0) n.negate();
      return Math.atan2(n.x, n.z) + 0.35;
    }
    if (ids.length === 1) return states[ids[0]].yaw + 0.5;
    return 0.6;
  };
  let pos, look, fov = shot.fov || (aspect < 1 ? 62 : 45);
  const side = shot.side === 'left' ? -1 : 1;
  const type = shot.shot || 'wide';
  const head = (id) => headPos(states, rigs, id);
  switch (type) {
    case 'establishing':
    case 'aerial': {
      const c = centroid();
      const a = groupAngle() + (lin - 0.5) * ((shot.orbit ?? 25) * Math.PI / 180);
      const r = (type === 'aerial' ? 30 : 19) * k * (shot.zoom || 1);
      const h = type === 'aerial' ? lerp(26, 22, p) : lerp(15, 10, p);
      pos = c.clone().add(V(Math.sin(a) * r, h, Math.cos(a) * r));
      look = c.clone().add(V(0, 1.5, 0));
      break;
    }
    case 'wide': {
      const c = centroid();
      const a = groupAngle() + (lin - 0.5) * ((shot.orbit ?? 12) * Math.PI / 180);
      const r = (shot.dist || 11) * k;
      pos = c.clone().add(V(Math.sin(a) * r, shot.height ?? 4.5, Math.cos(a) * r));
      look = c.clone().add(V(0, 1.2, 0));
      break;
    }
    case 'two_shot': {
      const ids = (Array.isArray(shot.on) ? shot.on : [on, other]).filter(ref);
      if (ids.length < 2) return computeCamera({ ...shot, shot: 'medium' }, t, states);
      const A = head(ids[0]), B = head(ids[1]);
      const M = A.clone().add(B).multiplyScalar(0.5);
      const n = V(B.z - A.z, 0, -(B.x - A.x)).normalize();
      const f = fwdOf(states[ids[0]].yaw).add(fwdOf(states[ids[1]].yaw));
      if (n.dot(f) < 0) n.negate();
      const sep = A.distanceTo(B);
      const d = Math.max(3.4, sep * 1.15 + 1.6) * k * lerp(1.05, 0.95, p);
      const dir = rotY(n, side * 0.3);
      pos = M.clone().addScaledVector(dir, d).add(V(0, 0.5, 0));
      look = M.clone().add(V(0, -0.25, 0));
      break;
    }
    case 'medium': {
      const A = head(on);
      let dir = other ? head(other).sub(A).setY(0).normalize() : fwdOf(states[on].yaw);
      if (!other || shot.front) dir = fwdOf(states[on].yaw);
      dir = rotY(dir, side * (shot.front ? 0.3 : 0.55));
      const d = (shot.dist || 3.2) * (aspect < 1 ? 1.2 : 1) * lerp(1.06, 0.94, p);
      pos = A.clone().addScaledVector(dir, d).add(V(0, -0.05, 0));
      look = A.clone().add(V(0, -0.3, 0));
      break;
    }
    case 'closeup': {
      const A = head(on);
      let dir = other && !shot.front ? head(other).sub(A).setY(0).normalize() : fwdOf(states[on].yaw);
      dir = rotY(dir, side * 0.42);
      const d = (shot.dist || (aspect < 1 ? 2.3 : 1.9)) * lerp(1.06, 0.94, p);
      pos = A.clone().addScaledVector(dir, d).add(V(0, 0.02, 0));
      look = A.clone().add(V(0, -0.05, 0));
      fov = shot.fov || (aspect < 1 ? 55 : 40);
      break;
    }
    case 'over_shoulder': {
      const from = ref(shot.from) || other;
      if (!from) return computeCamera({ ...shot, shot: 'closeup' }, t, states);
      const A = head(on), B = head(from);
      const v = B.clone().sub(A).setY(0).normalize();
      const perp = V(-v.z, 0, v.x);
      pos = B.clone().addScaledVector(v, 1.0).addScaledVector(perp, side * 0.55).add(V(0, 0.2, 0));
      look = A.clone().add(V(0, -0.15, 0)).addScaledVector(perp, -side * 0.2);
      break;
    }
    case 'follow': {
      const s = states[on];
      const f = fwdOf(s.yaw), rgt = rightOf(s.yaw);
      const base = V(s.x, s.y, s.z);
      pos = base.clone().addScaledVector(f, -4.5 * k).addScaledVector(rgt, side * 1.8).add(V(0, 2.3, 0));
      look = base.clone().addScaledVector(f, 2).add(V(0, 1.2, 0));
      break;
    }
    case 'tracking': {
      const s = states[on];
      const base = V(s.x, s.y, s.z);
      pos = base.clone().addScaledVector(rightOf(s.yaw), side * 5.5 * k).addScaledVector(fwdOf(s.yaw), 1.0).add(V(0, 1.6, 0));
      look = base.clone().add(V(0, 1.1, 0));
      break;
    }
    case 'front_tracking': {
      const s = states[on];
      const base = V(s.x, s.y, s.z);
      pos = base.clone().addScaledVector(fwdOf(s.yaw), 4.2 * k).addScaledVector(rightOf(s.yaw), side * 0.8).add(V(0, 1.7, 0));
      look = base.clone().add(V(0, 1.3, 0));
      break;
    }
    case 'pov': {
      const s = states[on];
      const A = head(on);
      pos = A.clone().addScaledVector(fwdOf(s.yaw), 0.25);
      look = other ? head(other) : A.clone().addScaledVector(fwdOf(s.yaw + s.headYaw), 6).add(V(0, -Math.tan(s.headPitch) * 6, 0));
      fov = shot.fov || (aspect < 1 ? 70 : 60);
      break;
    }
    case 'low_angle': {
      const s = states[on];
      const A = head(on);
      const dir = rotY(fwdOf(s.yaw), side * 0.5);
      pos = V(s.x, s.y + 0.35, s.z).addScaledVector(dir, 2.6 * (aspect < 1 ? 1.2 : 1));
      look = A.clone().add(V(0, 0.15, 0));
      break;
    }
    case 'orbit': {
      const c = shot.at ? V(shot.at[0] + CX, world.stageY, shot.at[1] + CZ) : on ? V(states[on].x, states[on].y, states[on].z) : centroid();
      const a0 = shot.angle !== undefined ? shot.angle * Math.PI / 180 : groupAngle();
      const a = a0 + lin * ((shot.degrees ?? 60) * Math.PI / 180) * side;
      const r = (shot.dist || 5) * k;
      pos = c.clone().add(V(Math.sin(a) * r, shot.height ?? 2.2, Math.cos(a) * r));
      look = c.clone().add(V(0, shot.look_height ?? 1.3, 0));
      break;
    }
    case 'crane': {
      const c = on ? V(states[on].x, states[on].y, states[on].z) : centroid();
      const a = groupAngle();
      const r = lerp(4, 14, p) * k;
      pos = c.clone().add(V(Math.sin(a) * r, lerp(1.6, 11, p), Math.cos(a) * r));
      look = c.clone().add(V(0, lerp(1.4, 0.8, p), 0));
      break;
    }
    case 'dolly_in': {
      const A = on ? head(on) : centroid().add(V(0, 1.5, 0));
      const a = on ? states[on].yaw + side * 0.35 : groupAngle();
      const r = lerp(12 * k, 2.4, p);
      pos = A.clone().add(V(Math.sin(a) * r, lerp(3.5, 0.1, p), Math.cos(a) * r));
      look = A.clone().add(V(0, -0.2, 0));
      break;
    }
    case 'custom': {
      const rel = (v) => V(v[0] + CX, v[1] + world.stageY, v[2] + CZ);
      // Kamerahöhe relativ zum Gelände an dieser Stelle (falls höher als die Bühne)
      const relCam = (v) => V(v[0] + CX, v[1] + Math.max(world.stageY, world.groundAt(v[0] + CX, v[2] + CZ)), v[2] + CZ);
      const from = relCam(shot.from || [0, 3, 8]);
      const to = shot.to ? relCam(shot.to) : from;
      pos = from.lerp(to, p);
      look = typeof shot.look === 'string' && ref(shot.look) ? head(shot.look) : rel(shot.look || [0, 1.2, 0]);
      break;
    }
    default:
      return computeCamera({ ...shot, shot: 'wide' }, t, states);
  }
  if (shot._rot) pos = look.clone().add(rotY(pos.clone().sub(look), shot._rot));
  if (shot._zoom && shot._zoom !== 1) pos = look.clone().add(pos.clone().sub(look).multiplyScalar(shot._zoom));
  if (shot._lift) pos.y += shot._lift;
  return { pos, look, fov, aspect };
}

function cameraFor(shot, t, states, cam) {
  const { pos, look, fov, aspect } = computeCamera(shot, t, states);
  // sanftes Schweben statt Wackeln
  if (shot.still !== true) {
    pos.x += Math.sin(t * 0.45) * 0.035;
    pos.y += Math.sin(t * 0.6 + 1) * 0.025;
  }
  // feste Kamerapositionen (custom) werden nicht verschoben – sonst stört ein Hindernis vor dem Blickpunkt
  const p = shot.shot === 'custom' ? pos : avoidWalls(look, pos);
  cam.fov = fov;
  cam.aspect = aspect;
  cam.position.copy(p);
  cam.lookAt(look);
  cam.updateProjectionMatrix();
}

// Freie Sicht suchen: Kamera um das Motiv drehen, anheben oder näher heranholen,
// bis Motiv und Figuren frei sichtbar sind (einmal pro Einstellung, damit nichts springt)
function chooseFraming(sc, shot) {
  shot._rot = 0; shot._lift = 0; shot._zoom = 1;
  if (shot.shot === 'custom' || shot.shot === 'pov' || shot.fixed) return;
  const { world, rigs } = current;
  const times = [shot.start + 0.05, (shot.start + shot.end) / 2, Math.max(shot.start, shot.end - 0.05)];
  const samples = times.map((t) => computeStates(t));
  const free = (a, b) => {
    const dir = b.clone().sub(a);
    const len = dir.length();
    dir.normalize();
    for (let d = 0.45; d <= len - 0.3; d += 0.12) {
      const q = a.clone().addScaledVector(dir, d);
      if (world.blocksView(Math.floor(q.x), Math.floor(q.y), Math.floor(q.z))) return false;
    }
    return true;
  };
  const visibleOk = (c, states) => {
    // nichts direkt vor/neben der Linse
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++)
          if (world.isSolid(Math.floor(c.pos.x + dx * 0.9), Math.floor(c.pos.y + dy * 0.9), Math.floor(c.pos.z + dz * 0.9))) return false;
    if (!free(c.look, c.pos)) return false;
    for (const id of Object.keys(states)) {
      const s = states[id];
      if (!s.visible) continue;
      const h = V(s.x, s.y + rigs[id].eye, s.z);
      if (h.distanceTo(c.pos) > 40) continue;
      if (!free(c.pos, h) || !free(c.pos, V(s.x, s.y + 0.3, s.z))) return false;
    }
    return true;
  };
  const big = ['establishing', 'aerial', 'wide', 'crane', 'orbit', 'two_shot'].includes(shot.shot);
  const lifts = big ? [0, 3, 6, 10] : [0, 1.0];
  const zooms = [1, 0.8, 0.6, 0.45, 0.32];
  const rots = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.5, -1.5, 2.0, -2.0, 2.6, -2.6, Math.PI];
  for (const zoom of zooms)
    for (const lift of lifts)
      for (const r of rots) {
        shot._rot = r; shot._lift = lift; shot._zoom = zoom;
        if (times.every((t, i) => visibleOk(computeCamera(shot, t, samples[i]), samples[i]))) { console.log('framing', shot.shot, r, lift, zoom); return; }
      }
  console.log('framing FAILED', shot.shot);
  shot._rot = 0; shot._lift = 0; shot._zoom = 1;
}

// Kamera nicht in Blöcken verschwinden lassen
function avoidWalls(look, pos) {
  const { world } = current;
  const dir = pos.clone().sub(look);
  const len = dir.length();
  dir.normalize();
  // liegt der Blickpunkt selbst in einem Block (z. B. Mauer), erst ab dem Austritt prüfen
  let outside = false;
  for (let d = 0.1; d < len; d += 0.1) {
    const p = look.clone().addScaledVector(dir, d);
    const solid = world.isOpaque(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z));
    if (!solid) { outside = true; continue; }
    if (outside && d > 0.6) return look.clone().addScaledVector(dir, Math.max(0.4, d - 0.35));
  }
  return pos;
}

// ---------- Öffentliche API ----------

const camera = new THREE.PerspectiveCamera(50, 9 / 16, 0.08, 900);

window.MC = {
  debug() {
    const d = new THREE.Vector3();
    camera.getWorldDirection(d);
    return { cam: camera.position.toArray(), dir: d.toArray(), stageY: current.world?.stageY, actors: Object.fromEntries(Object.entries(current.rigs || {}).map(([k, r]) => [k, r.root.position.toArray()])) };
  },
  async init(timeline) {
    TL = timeline;
    glCanvas = document.getElementById('gl');
    outCanvas = document.getElementById('out');
    glCanvas.width = outCanvas.width = TL.width;
    glCanvas.height = outCanvas.height = TL.height;
    outCtx = outCanvas.getContext('2d');
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(TL.width, TL.height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    atlas = await buildAtlas(TL.packUrl || null);
    materials = makeMaterials(atlas.texture);
    current = { index: -1 };
    return { ok: true, gl: renderer.getContext().getParameter(renderer.getContext().VERSION) };
  },
  async frame(t, quality = 0.9, format = 'jpeg') {
    const idx = Math.max(0, TL.scenes.findIndex((s) => t >= s.start && t < s.end));
    const sceneIdx = t >= TL.scenes[TL.scenes.length - 1].end ? TL.scenes.length - 1 : idx;
    if (sceneIdx !== current.index) await loadScene(sceneIdx);
    const sc = current.sc;
    const lt = t - sc.start;
    const states = computeStates(lt);
    for (const [id, rig] of Object.entries(current.rigs)) applyPose(rig, states[id]);
    for (const b of current.builds) {
      const act = sc.actions.find((a) => a.do === 'build' && a.target === b.id);
      if (act) b.setProgress(clamp((lt - act.start) / Math.max(0.01, act.end - act.start), 0, 1));
      else b.setProgress(sc.hidden_builds?.includes(b.id) ? 0 : 1);
    }
    const shot = shotAt(sc, lt);
    if (shot._rot === undefined) chooseFraming(sc, shot);
    cameraFor(shot, lt, states, camera);
    if (current.sky) current.sky.position.copy(camera.position);
    if (current.sunSprite) current.sunSprite.position.copy(camera.position).addScaledVector(current.sunSprite.userData.dir, 380);
    if (current.stars) current.stars.position.copy(camera.position);
    if (current.clouds) {
      const span = current.clouds.userData.span;
      current.clouds.position.x = CX + ((t * 0.7) % (span / 3)) - span / 6;
      current.clouds.position.z = CZ;
    }
    if (current.weather) updateWeather(current.weather, t, camera.position.clone().setY(camera.position.y));
    for (const f of current.flick) f.pl.intensity = f.base * (0.88 + 0.12 * Math.sin(t * 9 + f.ph) * Math.sin(t * 5.3 + f.ph * 2));
    renderer.render(current.scene, camera);
    outCtx.drawImage(glCanvas, 0, 0);
    drawOverlay(outCtx, TL, t, sc, lt);
    return outCanvas.toDataURL(format === 'png' ? 'image/png' : 'image/jpeg', quality);
  },
};
