import * as THREE from 'three';
import './style.css';

const root = document.querySelector('#game');
const ui = {
  hud: document.querySelector('#hud'), overlay: document.querySelector('#overlay'), start: document.querySelector('#start-button'),
  pause: document.querySelector('#pause-screen'), resume: document.querySelector('#resume-button'), end: document.querySelector('#end-screen'),
  endTitle: document.querySelector('#end-title'), endCopy: document.querySelector('#end-copy'), endEyebrow: document.querySelector('#end-eyebrow'),
  objective: document.querySelector('#objective'), objectiveBar: document.querySelector('.objective-progress i'), clearance: document.querySelector('#clearance-level'),
  sector: document.querySelector('#sector-name'), clock: document.querySelector('#clock'), heart: document.querySelector('#heart-rate'), pulse: document.querySelector('#pulse-bar'),
  stamina: document.querySelector('#stamina-label'), staminaBar: document.querySelector('#stamina-bar'), threat: document.querySelector('#threat-meter'), threatText: document.querySelector('#threat-status'),
  item: document.querySelector('#item-name'), prompt: document.querySelector('#prompt'), alert: document.querySelector('#alert'), toast: document.querySelector('#toast'),
  blink: document.querySelector('#blink'), damage: document.querySelector('#damage-flash'),
};

const scene = new THREE.Scene();
scene.background = new THREE.Color('#141a19');
scene.fog = new THREE.FogExp2('#141a19', 0.026);
const camera = new THREE.PerspectiveCamera(76, innerWidth / innerHeight, 0.08, 110);
camera.rotation.order = 'YXZ';
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
root.appendChild(renderer.domElement);

const mats = {
  floor: new THREE.MeshStandardMaterial({ color: '#343b37', roughness: .91 }),
  wall: new THREE.MeshStandardMaterial({ color: '#535a54', roughness: .91 }),
  wallDark: new THREE.MeshStandardMaterial({ color: '#414943', roughness: .9 }),
  ceiling: new THREE.MeshStandardMaterial({ color: '#252c29', roughness: 1 }),
  trim: new THREE.MeshStandardMaterial({ color: '#777b70', metalness: .26, roughness: .58 }),
  black: new THREE.MeshStandardMaterial({ color: '#151b19', metalness: .35, roughness: .64 }),
  amber: new THREE.MeshStandardMaterial({ color: '#d79751', emissive: '#8d3c10', emissiveIntensity: 1.2 }),
  red: new THREE.MeshStandardMaterial({ color: '#d2644b', emissive: '#932917', emissiveIntensity: 1.8 }),
  panel: new THREE.MeshStandardMaterial({ color: '#a0ab9c', emissive: '#667060', emissiveIntensity: .32, roughness: .48 }),
};
const colliders = [];
const addBox = (x, y, z, w, h, d, material, { collision = false, cast = false, receive = true } = {}) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z); mesh.castShadow = cast; mesh.receiveShadow = receive; scene.add(mesh);
  if (collision) colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  return mesh;
};
const wallHeight = 4.4;
function floorRect(x1, x2, z1, z2) { addBox((x1 + x2) / 2, -.26, (z1 + z2) / 2, x2 - x1, .5, z2 - z1, mats.floor, { receive: true }); }
function wallAlongZ(x, z1, z2, gaps = [], material = mats.wall) {
  const sorted = gaps.slice().sort((a, b) => a[0] - b[0]); let cursor = z1;
  for (const [a, b] of sorted) { if (a > cursor) wallSegmentZ(x, cursor, a, material); cursor = Math.max(cursor, b); }
  if (cursor < z2) wallSegmentZ(x, cursor, z2, material);
}
function wallSegmentZ(x, a, b, material) { if (b - a <= .05) return; addBox(x, wallHeight / 2, (a + b) / 2, .38, wallHeight, b - a, material, { collision: true, cast: true }); }
function wallAlongX(z, x1, x2, gaps = [], material = mats.wall) {
  const sorted = gaps.slice().sort((a, b) => a[0] - b[0]); let cursor = x1;
  for (const [a, b] of sorted) { if (a > cursor) wallSegmentX(z, cursor, a, material); cursor = Math.max(cursor, b); }
  if (cursor < x2) wallSegmentX(z, cursor, x2, material);
}
function wallSegmentX(z, a, b, material) { if (b - a <= .05) return; addBox((a + b) / 2, wallHeight / 2, z, b - a, wallHeight, .38, material, { collision: true, cast: true }); }
function room(x1, x2, z1, z2, { openings = [], oppositeOpenings = [], southOpenings = [], northOpenings = [], label = '' } = {}) {
  floorRect(x1, x2, z1, z2);
  wallAlongZ(x1, z1, z2, openings, mats.wallDark); wallAlongZ(x2, z1, z2, oppositeOpenings, mats.wallDark);
  wallAlongX(z1, x1, x2, southOpenings, mats.wallDark); wallAlongX(z2, x1, x2, northOpenings, mats.wallDark);
  addBox((x1 + x2) / 2, 4.48, (z1 + z2) / 2, x2 - x1, .22, z2 - z1, mats.ceiling);
  if (label) roomLabel(label, (x1 + x2) / 2, 3.75, z1 + .7);
}
function roomLabel(text, x, y, z) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 100;
  const c = canvas.getContext('2d'); c.fillStyle = '#ced5ca'; c.font = 'bold 30px monospace'; c.fillText(text, 8, 54);
  const tex = new THREE.CanvasTexture(canvas); const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.1, .6), m); sign.position.set(x, y, z); sign.rotation.y = Math.PI; scene.add(sign);
}
function ceilingLight(x, z, color = '#c5d3c5', intensity = 1.25) {
  const fixture = addBox(x, 4.31, z, 2.3, .08, .54, new THREE.MeshStandardMaterial({ color: '#aeb8a7', emissive: color, emissiveIntensity: .75, roughness: .4 }));
  const light = new THREE.PointLight(color, intensity, 12, 2); light.position.set(x, 3.95, z); scene.add(light); return fixture;
}
// The cross-shaped service corridor and four accessible wings.
floorRect(-4, 4, -24, 24);
addBox(0, 4.48, 0, 8, .22, 48, mats.ceiling);
wallAlongZ(-4, -24, 24, [[-11, -7], [6, 10]], mats.wall);
wallAlongZ(4, -24, 24, [[-13, -9], [6, 10]], mats.wall);
wallAlongX(24, -4, 4, [], mats.wallDark);
wallAlongX(-24, -4, 4, [[-1.65, 1.65]], mats.wallDark);
room(-21, -4, -14, -2, { oppositeOpenings: [[-11, -7]], label: 'BIOLOGY LAB 03' });
room(-21, -4, 4, 16, { oppositeOpenings: [[6, 10]], label: 'MATERIALS STORAGE' });
room(4, 21, -18, -5, { openings: [[-13, -9]], label: 'SECURITY OFFICE' });
room(4, 21, 2, 16, { openings: [[6, 10]], label: 'CONTAINMENT // 173' });
// The sealed egress vestibule beyond the main corridor.
room(-4, 4, -32, -24, { northOpenings: [[-1.65, 1.65]], label: 'EGRESS AIRLOCK' });
// A heavy blast door blocks the final exit until its card reader is satisfied.
const gate = new THREE.Group();
const gateSlab = new THREE.Mesh(new THREE.BoxGeometry(3.25, 3.9, .32), new THREE.MeshStandardMaterial({ color: '#555c56', metalness: .65, roughness: .4 }));
gateSlab.position.y = 1.94; gate.add(gateSlab);
for (let i = 0; i < 5; i++) { const rib = new THREE.Mesh(new THREE.BoxGeometry(.055, 3.45, .04), mats.trim); rib.position.set(-1.28 + i * .64, 1.95, -.19); gate.add(rib); }
gate.position.set(0, 0, -23.72); scene.add(gate);
colliders.push({ minX: -1.67, maxX: 1.67, minZ: -24.06, maxZ: -23.38 });
const gateLamp = addBox(2.95, 2.35, -23.48, .13, .12, .13, mats.red);
const gateLight = new THREE.PointLight('#d04835', .38, 3); gateLight.position.set(2.7, 2.3, -23.5); scene.add(gateLight);
// Light bars, vents, wall panels, hazard stripes, and small service clutter.
for (const z of [-20, -15, -3, 2, 13, 19]) ceilingLight(0, z, z === -15 ? '#d5c39b' : '#b8cbbb', 1.1);
for (const [x, z] of [[-13,-8],[-13,10],[13,-12],[13,9]]) ceilingLight(x, z, z === 9 ? '#c4b6a0' : '#bdc9be', 1.15);
function wallConsole(x, z, side = 1) {
  const panel = addBox(x, 1.65, z, .13, 1.2, .72, mats.black, { collision: true });
  addBox(x + side * .08, 1.92, z, .035, .28, .42, mats.panel);
  addBox(x + side * .08, 1.5, z - .14, .035, .08, .08, mats.amber);
  addBox(x + side * .08, 1.5, z + .14, .035, .08, .08, mats.red);
  return panel;
}
wallConsole(-3.72, -1, -1); wallConsole(3.72, 15, 1); wallConsole(-20.72, -5, -1);
// Tables, storage lockers, monitors and a spill of field equipment.
function table(x, z, w = 2.4, d = 1.1) {
  addBox(x, .95, z, w, .14, d, mats.black, { collision: true });
  for (const dx of [-w * .42, w * .42]) for (const dz of [-d * .37, d * .37]) addBox(x + dx, .45, z + dz, .09, .9, .09, mats.trim, { collision: true });
}
table(15.7, -7.3, 3.7, 1.35); table(-15.4, -5.3, 4, 1.4); table(-15.2, 12.1, 3.5, 1.2);
for (let i = 0; i < 4; i++) {
  const x = 7.1 + i * 3.25;
  addBox(x, 1.45, -17.05, 1.45, 2.9, .55, mats.wallDark, { collision: true });
  addBox(x, 2.18, -16.74, 1.2, .05, .03, mats.trim);
}
for (const [x,z] of [[14.5,-7.7],[16.3,-7.7],[-16,-5.7],[-14.5,11.7]]) {
  addBox(x, 1.44, z, .78, .42, .06, mats.black);
  addBox(x, 1.48, z - .04, .66, .31, .02, new THREE.MeshStandardMaterial({ color:'#243b37', emissive:'#244c40', emissiveIntensity:.55, roughness:.4 }));
}
// Spill lights keep the main route legible; the recesses remain deliberately dark.
const ambient = new THREE.HemisphereLight('#a4b5ad', '#242923', .42); scene.add(ambient);
const mainLight = new THREE.DirectionalLight('#d4d6c6', .48); mainLight.position.set(-6, 12, 8); scene.add(mainLight);
// Player and handheld cone.
const player = { x: 0, z: 19, y: 1.67, yaw: 0, pitch: 0, speed: 3.15, stamina: 100, hasCard: false, alive: true, active: false, elapsed: 0, blinkAt: 11, blinking: false, blinkEnd: 0, flashlight: true, logs: 0, lastStep: 0 };
camera.position.set(player.x, player.y, player.z); scene.add(camera);
const flashlight = new THREE.SpotLight('#e0dfc9', 3.2, 23, Math.PI / 7, .42, 1.3);
flashlight.position.set(0, 0, 0); flashlight.target.position.set(0, 0, -1); camera.add(flashlight); camera.add(flashlight.target);
const handLight = new THREE.PointLight('#d6d4bc', .35, 5); handLight.position.set(0, -.1, -.4); camera.add(handLight);
// SCP-173 inspired original low-poly, stone-textured anomaly silhouette.
const anomaly = new THREE.Group(); scene.add(anomaly);
const stone = new THREE.MeshStandardMaterial({ color: '#8c8b7d', roughness: .97 });
const stoneLight = new THREE.MeshStandardMaterial({ color: '#b1aa94', roughness: .95 });
const rust = new THREE.MeshStandardMaterial({ color: '#6f3a2e', roughness: .94 });
function statueBox(parent, size, material, pos, rot = [0,0,0]) { const m = new THREE.Mesh(new THREE.BoxGeometry(...size), material); m.position.set(...pos); m.rotation.set(...rot); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }
statueBox(anomaly, [.78, 1.16, .54], stone, [0, 1.45, 0], [0, .04, -.045]);
statueBox(anomaly, [.9, .22, .65], stoneLight, [0, 2.05, 0], [0, .03, -.06]);
statueBox(anomaly, [.61, .6, .56], stoneLight, [0, 2.44, .04], [0, .02, -.03]);
statueBox(anomaly, [.21, .24, .18], rust, [-.17, 2.51, -.255]); statueBox(anomaly, [.21, .24, .18], rust, [.17, 2.51, -.255]);
statueBox(anomaly, [.16, .14, .12], stone, [0, 2.77, .02]);
for (const sx of [-1, 1]) {
  statueBox(anomaly, [.23, 1.12, .25], stone, [sx * .57, 1.36, .04], [0, 0, sx * -.1]);
  statueBox(anomaly, [.25, 1.12, .3], stone, [sx * .24, .58, .02], [0, 0, sx * .035]);
  statueBox(anomaly, [.3, .16, .42], stoneLight, [sx * .24, .08, -.045]);
}
// Original irregular cracks and dark plinth make the figure readable in the gloom.
statueBox(anomaly, [.1, .43, .025], rust, [.24, 1.52, -.279], [0, 0, -.23]);
statueBox(anomaly, [.09, .32, .025], rust, [-.32, 1.1, -.289], [0, 0, .18]);
addBox(13.1, .03, 8.4, 1.45, .18, 1.25, mats.black);
anomaly.position.set(13.1, 0, 8.4);

// Collectibles and mission props.
const cardGroup = new THREE.Group(); scene.add(cardGroup); cardGroup.position.set(15.8, 1.15, -7.32);
const card = new THREE.Mesh(new THREE.BoxGeometry(.55, .035, .82), new THREE.MeshStandardMaterial({ color:'#c69c66', metalness:.42, roughness:.42, emissive:'#4a2e13', emissiveIntensity:.25 })); card.rotation.x = -.17; cardGroup.add(card);
const cardMark = new THREE.Mesh(new THREE.BoxGeometry(.19, .009, .12), new THREE.MeshStandardMaterial({ color:'#282a23', metalness:.35 })); cardMark.position.set(0,.023,0); cardGroup.add(cardMark);
const cardLight = new THREE.PointLight('#d99b53', .34, 3); cardLight.position.set(0,.45,0); cardGroup.add(cardLight);
function makeDocument(x,z,id) { const g = new THREE.Group(); g.position.set(x,.97,z); scene.add(g); const sheet = new THREE.Mesh(new THREE.BoxGeometry(.5,.035,.68),new THREE.MeshStandardMaterial({color:'#d1cdb8',roughness:.9}));g.add(sheet);const stamp=new THREE.Mesh(new THREE.BoxGeometry(.12,.01,.12),mats.red);stamp.position.y=.025;g.add(stamp);g.userData.log=id;return g; }
const documents = [makeDocument(-15.4,-5.3,1), makeDocument(-15.2,12.1,2)];
const reader = addBox(3.72, 1.45, -23.1, .12, .58, .42, mats.black);
addBox(3.63, 1.53, -23.1, .025, .12, .21, mats.red);

const keys = new Set(); let toastTimer = 0; let alertTimer = 0; let audioContext = null; let ambientOsc = null;
function showToast(text, duration = 2600) { ui.toast.textContent = text; ui.toast.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => ui.toast.classList.remove('show'), duration); }
function setObjective(text, progress) { ui.objective.textContent = text; ui.objectiveBar.style.width = `${progress}%`; }
function roomAt() {
  if (player.z < -24) return 'EGRESS AIRLOCK';
  if (player.x > 4 && player.z < -5) return 'SECURITY OFFICE';
  if (player.x > 4 && player.z > 2) return 'CONTAINMENT 173';
  if (player.x < -4 && player.z < -2) return 'BIOLOGY LAB 03';
  if (player.x < -4 && player.z > 2) return 'MATERIALS STORAGE';
  return 'LOWER SERVICE WING';
}
function distanceXZ(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }
function isObserved() {
  if (player.blinking) return false;
  const dx = anomaly.position.x - player.x, dz = anomaly.position.z - player.z;
  const dist = Math.hypot(dx,dz); if (dist > 24) return false;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const dot = (dx * fx + dz * fz) / (dist || 1);
  return dot > .955 && Math.abs(player.pitch) < .72;
}
function nearInteractable() {
  const dCard = distanceXZ(player, cardGroup.position);
  if (!player.hasCard && dCard < 2.1) return { type:'card', text:'<kbd>E</kbd> PICK UP LEVEL-2 KEYCARD', target:cardGroup };
  const dGate = Math.hypot(player.x, player.z + 23.4);
  if (dGate < 3) return { type:'gate', text: player.hasCard ? '<kbd>E</kbd> OPEN EGRESS DOOR' : '<kbd>E</kbd> CARD REQUIRED — LEVEL 2', target:gate };
  for (const doc of documents) if (!doc.userData.collected && distanceXZ(player, doc.position) < 1.7) return { type:'document', text:'<kbd>E</kbd> RECOVER INCIDENT REPORT', target:doc };
  if (player.z < -29 && Math.abs(player.x) < 2.3) return { type:'exit', text:'<kbd>E</kbd> INITIATE EVACUATION', target:null };
  return null;
}
function interact() {
  const target = nearInteractable(); if (!target) return;
  if (target.type === 'card') {
    player.hasCard = true; scene.remove(cardGroup); ui.clearance.textContent = 'LEVEL 2'; ui.item.textContent = 'L-2 KEYCARD';
    ui.item.style.color = '#d7ad77'; ui.clearance.style.color = '#d7ad77'; gateLamp.material = mats.amber; gateLight.color.set('#d99b53'); gateLight.intensity = .8;
    setObjective('Evacuate through the north airlock.', 72); showToast('LEVEL-2 ACCESS GRANTED  /  EGRESS ROUTE UNLOCKED');
  } else if (target.type === 'gate') {
    if (!player.hasCard) { showToast('ACCESS DENIED  /  LEVEL-2 CLEARANCE REQUIRED'); return; }
    gate.position.y = -4.5; colliders.splice(colliders.findIndex(c => c.minZ < -24 && c.maxZ > -24.1 && c.minX < 0 && c.maxX > 0), 1);
    setObjective('Proceed to the egress airlock.', 91); showToast('BLAST DOOR OPEN  /  MOVE TO EVACUATION POINT');
  } else if (target.type === 'document') {
    target.collected = true; scene.remove(target); player.logs++; showToast(`INCIDENT REPORT RECOVERED  /  ${player.logs} OF 2 LOGS`);
  } else if (target.type === 'exit') endGame(true);
}
function collisionAt(x,z) {
  const r = .32;
  for (const c of colliders) if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) return true;
  return false;
}
function startAudio() {
  try {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    ambientOsc = audioContext.createOscillator(); const gain = audioContext.createGain(); const filter = audioContext.createBiquadFilter();
    ambientOsc.type = 'sawtooth'; ambientOsc.frequency.value = 48; filter.type = 'lowpass'; filter.frequency.value = 86; gain.gain.value = .012;
    ambientOsc.connect(filter).connect(gain).connect(audioContext.destination); ambientOsc.start();
  } catch { /* Audio is optional; the simulation remains fully playable. */ }
}
function startGame() {
  ui.overlay.classList.add('hidden'); ui.hud.classList.remove('hidden'); player.active = true;
  if (!audioContext) startAudio();
  renderer.domElement.requestPointerLock?.();
  showToast('SHIFT STARTED  /  LOCATE A LEVEL-2 KEYCARD', 3600);
}
ui.start.addEventListener('click', startGame);
ui.resume.addEventListener('click', () => renderer.domElement.requestPointerLock?.());
ui.end.querySelector('#restart-button').addEventListener('click', () => location.reload());
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === renderer.domElement) { ui.pause.classList.add('hidden'); player.active = true; }
  else if (player.active && player.alive) { player.active = false; ui.pause.classList.remove('hidden'); }
});
document.addEventListener('mousemove', e => {
  if (document.pointerLockElement !== renderer.domElement) return;
  player.yaw -= e.movementX * .0022; player.pitch -= e.movementY * .002;
  player.pitch = THREE.MathUtils.clamp(player.pitch, -1.38, 1.38);
});
document.addEventListener('keydown', e => {
  keys.add(e.code);
  if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyE' && !e.repeat && player.active) interact();
  if (e.code === 'KeyF' && !e.repeat && player.active) { player.flashlight = !player.flashlight; flashlight.visible = player.flashlight; handLight.visible = player.flashlight; showToast(player.flashlight ? 'FLASHLIGHT ON' : 'FLASHLIGHT OFF', 1000); }
  if (e.code === 'Escape' && document.pointerLockElement === renderer.domElement) document.exitPointerLock();
});
document.addEventListener('keyup', e => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
function endGame(won) {
  if (!player.alive) return;
  player.alive = false; player.active = false; if (document.pointerLockElement) document.exitPointerLock();
  ui.pause.classList.add('hidden'); ui.end.classList.remove('hidden');
  ui.endEyebrow.textContent = won ? 'EVACUATION CONFIRMED' : 'CONTAINMENT FAILURE';
  ui.endTitle.textContent = won ? 'SURVIVED' : 'BREACHED';
  ui.endTitle.style.color = won ? '#c5d5bd' : '#d1785d';
  ui.endCopy.textContent = won ? `You made it out of Site-19. ${player.logs} incident report${player.logs === 1 ? '' : 's'} recovered.` : 'The anomaly reached you. The lower wing is lost.';
}

let previous = performance.now();
function update(now) {
  const dt = Math.min((now - previous) / 1000, .05); previous = now;
  if (player.active && player.alive) {
    player.elapsed += dt;
    const forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const strafe = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const moving = forward !== 0 || strafe !== 0;
    const sprinting = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && moving && player.stamina > 1;
    const velocity = player.speed * (sprinting ? 1.62 : 1) * dt;
    if (sprinting) player.stamina = Math.max(0, player.stamina - 25 * dt); else player.stamina = Math.min(100, player.stamina + 15 * dt);
    if (moving) {
      const length = Math.hypot(forward, strafe); const f = forward / length, s = strafe / length;
      const dx = -Math.sin(player.yaw) * f + Math.cos(player.yaw) * s;
      const dz = -Math.cos(player.yaw) * f - Math.sin(player.yaw) * s;
      const nx = player.x + dx * velocity, nz = player.z + dz * velocity;
      if (!collisionAt(nx, player.z)) player.x = nx; if (!collisionAt(player.x, nz)) player.z = nz;
      if (sprinting && now - player.lastStep > 320) player.lastStep = now;
    }
    camera.position.set(player.x, player.y + (moving ? Math.sin(now * .009) * .025 : 0), player.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
    if (!player.blinking && player.elapsed >= player.blinkAt) {
      player.blinking = true; player.blinkEnd = player.elapsed + .22; ui.blink.style.opacity = '1';
      if (ambientOsc) ambientOsc.frequency.setTargetAtTime(37, audioContext.currentTime, .08);
    } else if (player.blinking && player.elapsed >= player.blinkEnd) {
      player.blinking = false; player.blinkAt = player.elapsed + 8 + Math.random() * 6; ui.blink.style.opacity = '0';
      if (ambientOsc) ambientOsc.frequency.setTargetAtTime(48, audioContext.currentTime, .3);
    }
    const observed = isObserved(); const dx = player.x - anomaly.position.x, dz = player.z - anomaly.position.z; const threatDistance = Math.hypot(dx,dz);
    if (!observed && player.elapsed > 4 && threatDistance > 1.48) {
      const speed = threatDistance < 7 ? 1.18 : .86;
      const nx = anomaly.position.x + dx / threatDistance * speed * dt, nz = anomaly.position.z + dz / threatDistance * speed * dt;
      // The statue cannot pass through walls; test the same facility collision map as the player.
      if (!collisionAt(nx, anomaly.position.z)) anomaly.position.x = nx;
      if (!collisionAt(anomaly.position.x, nz)) anomaly.position.z = nz;
      anomaly.rotation.y = Math.atan2(-dx, -dz);
    }
    const threat = THREE.MathUtils.clamp((19 - threatDistance) / 19, 0, 1);
    ui.threat.style.width = `${Math.max(4, threat * 100)}%`;
    ui.threatText.textContent = threatDistance < 7 ? 'PROXIMITY ALERT' : threatDistance < 16 ? 'SIGNAL DETECTED' : 'SIGNAL UNCONFIRMED';
    ui.threatText.style.color = threatDistance < 7 ? '#dc8b6b' : '';
    const bpm = Math.round(72 + threat * 65 + (sprinting ? 17 : 0)); ui.heart.innerHTML = `${bpm} <small>BPM</small>`; ui.pulse.style.width = `${24 + threat * 65}%`;
    ui.stamina.textContent = `${Math.round(player.stamina)}%`; ui.staminaBar.style.width = `${player.stamina}%`;
    if (threatDistance < 1.48) { ui.damage.style.opacity = '.8'; setTimeout(() => ui.damage.style.opacity = '0', 180); endGame(false); }
    const nearby = nearInteractable(); ui.prompt.innerHTML = nearby ? nearby.text : '';
    ui.sector.textContent = roomAt();
    ui.clock.textContent = `${String(Math.floor(player.elapsed / 60)).padStart(2,'0')}:${String(Math.floor(player.elapsed % 60)).padStart(2,'0')}`;
    const danger = threat > .42; ui.alert.textContent = danger ? '⚠  ANOMALY APPROACHING' : ''; ui.alert.classList.toggle('visible', danger);
    if (danger) ui.alert.style.top = `${18 + Math.sin(now * .006) * .4}%`;
  }
  renderer.render(scene, camera); requestAnimationFrame(update);
}
requestAnimationFrame(update);
window.addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6)); });
