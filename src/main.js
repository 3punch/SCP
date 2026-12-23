import * as THREE from 'three';
import { TOTAL_STAGES, canArmBeacon, canEvacuate, canRestoreRelay, canUnlockEgress, getMissionStage } from './mission.js';
import './style.css';
import './map.css';

const root = document.querySelector('#game');
const ui = {
  hud: document.querySelector('#hud'), overlay: document.querySelector('#overlay'), start: document.querySelector('#start-button'),
  pause: document.querySelector('#pause-screen'), resume: document.querySelector('#resume-button'), end: document.querySelector('#end-screen'),
  endTitle: document.querySelector('#end-title'), endCopy: document.querySelector('#end-copy'), endEyebrow: document.querySelector('#end-eyebrow'),
  objective: document.querySelector('#objective'), objectiveBar: document.querySelector('.objective-progress i'), directiveStage: document.querySelector('#directive-stage'), clearance: document.querySelector('#clearance-level'),
  sector: document.querySelector('#sector-name'), clock: document.querySelector('#clock'), heart: document.querySelector('#heart-rate'), pulse: document.querySelector('#pulse-bar'),
  stamina: document.querySelector('#stamina-label'), staminaBar: document.querySelector('#stamina-bar'), threat: document.querySelector('#threat-meter'), threatText: document.querySelector('#threat-status'),
  item: document.querySelector('#item-name'), prompt: document.querySelector('#prompt'), alert: document.querySelector('#alert'), toast: document.querySelector('#toast'),
  blink: document.querySelector('#blink'), damage: document.querySelector('#damage-flash'),
  map: document.querySelector('#map-screen'), mapPlayer: document.querySelector('#map-player'), mapThreat: document.querySelector('#map-threat'),
  mapObjective: document.querySelector('#map-objective'), mapSector: document.querySelector('#map-sector'), mapObjectiveLabel: document.querySelector('#map-objective-label'),
  mapCard: document.querySelector('#map-card'), mapFuses: [document.querySelector('#map-fuse-1'),document.querySelector('#map-fuse-2')], mapRelay: document.querySelector('#map-relay'), mapBeacon: document.querySelector('#map-beacon'),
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
room(-21, -4, -14, -2, { openings: [[-11, -7]], oppositeOpenings: [[-11, -7]], label: 'BIOLOGY LAB 03' });
room(-21, -4, 4, 16, { openings: [[6, 10]], oppositeOpenings: [[6, 10]], label: 'MATERIALS STORAGE' });
room(4, 21, -18, -5, { openings: [[-13, -9]], oppositeOpenings: [[-13, -9]], label: 'SECURITY OFFICE' });
room(4, 21, 2, 16, { openings: [[6, 10]], oppositeOpenings: [[6, 10]], label: 'CONTAINMENT // 173' });
// The lower wing continues into two connector galleries and four new annex rooms.
room(-34,-21,-14,16,{openings:[[-11,-7],[6,10]],oppositeOpenings:[[-11,-7],[6,10]],label:'WEST CONNECTOR GALLERY'});
room(-49,-34,-14,-2,{oppositeOpenings:[[-11,-7]],label:'RECORDS ARCHIVE'});
room(-49,-34,4,16,{oppositeOpenings:[[6,10]],label:'COLD STORAGE ANNEX'});
room(21,34,-18,-5,{openings:[[-13,-9]],oppositeOpenings:[[-13,-9]],label:'EAST SERVICE GALLERY'});
room(21,34,2,16,{openings:[[6,10]],oppositeOpenings:[[6,10]],label:'EAST SERVICE GALLERY'});
room(34,49,-18,-5,{openings:[[-13,-9]],label:'EQUIPMENT BAY 04'});
room(34,49,2,16,{openings:[[6,10]],label:'MEDICAL TRIAGE'});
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
for (const [x, z] of [[-13,-8],[-13,10],[13,-12],[13,9],[-28,-8],[-28,10],[-41,-9],[-41,10],[28,-12],[28,9],[41,-12],[41,9]]) ceilingLight(x, z, z === 9 ? '#c4b6a0' : '#bdc9be', 1.15);
function wallConsole(x, z, side = 1) {
  const panel = addBox(x, 1.65, z, .13, 1.2, .72, mats.black, { collision: true });
  addBox(x + side * .08, 1.92, z, .035, .28, .42, mats.panel);
  addBox(x + side * .08, 1.5, z - .14, .035, .08, .08, mats.amber);
  addBox(x + side * .08, 1.5, z + .14, .035, .08, .08, mats.red);
  return panel;
}
wallConsole(-3.72, -1, -1); wallConsole(3.72, 15, 1); wallConsole(-20.72, -5, -1);
wallConsole(3.72, -19.4, -1); wallConsole(-33.72,0,1); wallConsole(33.72,-11,-1);
wallConsole(33.72,7,-1);
const relayLamp = addBox(3.63, 1.53, -19.4, .025, .12, .21, new THREE.MeshStandardMaterial({color:'#d2644b',emissive:'#932917',emissiveIntensity:1.8}));
// Tables, storage lockers, monitors and a spill of field equipment.
function table(x, z, w = 2.4, d = 1.1) {
  addBox(x, .95, z, w, .14, d, mats.black, { collision: true });
  for (const dx of [-w * .42, w * .42]) for (const dz of [-d * .37, d * .37]) addBox(x + dx, .45, z + dz, .09, .9, .09, mats.trim, { collision: true });
}
table(15.7, -7.3, 3.7, 1.35); table(-15.4, -5.3, 4, 1.4); table(-15.2, 12.1, 3.5, 1.2);
table(-41.2,-7.1,4.4,1.35);
// Annex props: archive desks, stacked cold-room cargo, equipment racks and triage beds.
for(const [x,z,h] of [[-46,-5.2,1.4],[-43.8,-5.2,1.4],[-46,-8.5,2.1],[-38.2,9.3,1.5],[-43.1,12.5,1.9],[36.8,-14.1,1.6],[40,-14.1,2.3],[43.2,-14.1,1.6],[46.2,-9.1,2.1]]) {
  addBox(x,h/2,z,1.25,h,.95,mats.wallDark,{collision:true,cast:true});
  addBox(x,h+.03,z,1.3,.06,.99,mats.trim);
  addBox(x,h*.57,z-.49,1.1,.035,.025,mats.amber);
}
for(const [x,z] of [[38.3,8.5],[43.8,8.5],[38.3,12.5],[43.8,12.5]]) {
  addBox(x,.5,z,2.3,.16,.92,mats.black,{collision:true});
  addBox(x,.64,z,1.82,.08,.72,new THREE.MeshStandardMaterial({color:'#889186',roughness:.92}));
  for(const dx of [-.88,.88]) addBox(x+dx,.27,z,.07,.52,.07,mats.trim,{collision:true});
}
for (let i = 0; i < 4; i++) {
  const x = 7.1 + i * 3.25;
  addBox(x, 1.45, -17.05, 1.45, 2.9, .55, mats.wallDark, { collision: true });
  addBox(x, 2.18, -16.74, 1.2, .05, .03, mats.trim);
}
for (const [x,z] of [[14.5,-7.7],[16.3,-7.7],[-16,-5.7],[-14.5,11.7]]) {
  addBox(x, 1.44, z, .78, .42, .06, mats.black);
  addBox(x, 1.48, z - .04, .66, .31, .02, new THREE.MeshStandardMaterial({ color:'#243b37', emissive:'#244c40', emissiveIntensity:.55, roughness:.4 }));
}

// Facility dressing: cable trays, exposed pipework, vents, floor seams and warning paint.
const details = new THREE.Group(); scene.add(details);
function detailBox(x,y,z,w,h,d,material,rotationY=0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), material); mesh.position.set(x,y,z); mesh.rotation.y=rotationY; mesh.castShadow=true; mesh.receiveShadow=true; details.add(mesh); return mesh;
}
function pipeRun(x,y,z,length,axis='z',radius=.075,material=mats.trim) {
  const pipe=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,length,10),material);
  pipe.position.set(x,y,z); if(axis==='z') pipe.rotation.x=Math.PI/2; else pipe.rotation.z=Math.PI/2; details.add(pipe);
  const count=Math.floor(length/2.5);
  for(let i=0;i<=count;i++){
    const offset=-length/2+(length/count)*i;
    const clamp=new THREE.Mesh(new THREE.TorusGeometry(radius+.025,.025,5,10),mats.black);
    clamp.position.set(x+(axis==='x'?offset:0),y,z+(axis==='z'?offset:0));
    if(axis==='z')clamp.rotation.x=Math.PI/2; else clamp.rotation.y=Math.PI/2; details.add(clamp);
  }
}
function wallVent(x,y,z,face=1) {
  detailBox(x,y,z,.1,.8,1.25,mats.black);
  for(let i=0;i<7;i++) detailBox(x+face*.062,y-.29+i*.095,z,.035,.035,1.08,mats.trim);
  detailBox(x+face*.07,y+.39,z,.035,.045,1.28,mats.trim);
}
function floorStripe(x,z,width=3.1,depth=.12,color='#b68a4f',rotation=0) {
  const material=new THREE.MeshStandardMaterial({color,roughness:.8,emissive:color,emissiveIntensity:.07});
  const stripe=new THREE.Mesh(new THREE.BoxGeometry(width,.012,depth),material); stripe.position.set(x,-.003,z); stripe.rotation.y=rotation; details.add(stripe);
}
function stencil(text,x,y,z,rotationY=0,color='#c3c9bc') {
  const canvas=document.createElement('canvas'); canvas.width=512; canvas.height=128;
  const c=canvas.getContext('2d'); c.clearRect(0,0,512,128); c.fillStyle=color; c.font='bold 42px monospace'; c.textAlign='center'; c.fillText(text,256,78);
  const texture=new THREE.CanvasTexture(canvas); texture.colorSpace=THREE.SRGBColorSpace;
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2.7,.67),new THREE.MeshBasicMaterial({map:texture,transparent:true,side:THREE.DoubleSide,depthWrite:false}));
  mesh.position.set(x,y,z); mesh.rotation.y=rotationY; details.add(mesh);
}
// Twin overhead service conduits trace the long corridor, with heavier mains in the labs.
pipeRun(-3.45,3.78,0,45,'z',.065,mats.trim); pipeRun(3.45,3.78,0,45,'z',.065,mats.trim);
pipeRun(-2.88,3.9,0,45,'z',.045,mats.black); pipeRun(2.88,3.9,0,45,'z',.045,mats.black);
pipeRun(-19.4,3.76,-8,12,'z',.07,mats.trim); pipeRun(19.4,3.76,9,12,'z',.07,mats.trim);
pipeRun(-32.8,3.8,1,28,'z',.07,mats.trim); pipeRun(-23,3.8,1,28,'z',.045,mats.black);
pipeRun(32.8,3.8,-11.5,13,'z',.07,mats.trim); pipeRun(32.8,3.8,9,13,'z',.07,mats.trim);
pipeRun(-47.5,3.8,-8,11,'z',.065,mats.trim); pipeRun(47.5,3.8,9,12,'z',.065,mats.trim);
// Vent banks and access panels add scale to the otherwise clean concrete walls.
for(const z of [-18,-5,14]) { wallVent(-3.76,2.95,z,1); wallVent(3.76,2.95,z,-1); }
for(const [x,z] of [[-20.72,-10],[-20.72,9],[20.72,-10],[20.72,12]]) {
  detailBox(x,2.15,z,.12,1.05,.72,mats.black);
  for(let i=0;i<5;i++) detailBox(x+(x<0?.07:-.07),1.83+i*.12,z,.025,.035,.58,mats.trim);
  detailBox(x+(x<0?.08:-.08),2.5,z,.03,.06,.13,mats.amber);
}
// Repeating tile joints, grated service covers, and scuffed yellow exclusion lines.
const seamMat=new THREE.MeshStandardMaterial({color:'#252d29',roughness:1});
for(let z=-22;z<=22;z+=2) detailBox(0,-.006,z,7.8,.012,.025,seamMat);
for(let x=-20;x<=20;x+=2) { detailBox(x,-.006,-8,33,.012,.022,seamMat); detailBox(x,-.006,10,33,.012,.022,seamMat); }
for(let z=-12;z<=14;z+=2) { detailBox(-27.5,-.006,z,12.8,.012,.022,seamMat); detailBox(-41.5,-.006,z,14.8,.012,.022,seamMat); }
for(let z=-17;z<=14;z+=2) { detailBox(27.5,-.006,z,12.8,.012,.022,seamMat); detailBox(41.5,-.006,z,14.8,.012,.022,seamMat); }
for(const [x,z,w] of [[0,-11,7.8],[0,6,7.8],[0,-24,7.8],[0,24,7.8],[-4,-9,16],[4,8,16],[-27.5,-11,12.8],[-27.5,6,12.8],[27.5,-13,12.8],[27.5,6,12.8]]) {
  floorStripe(x,z,w,.14,'#b58a4e'); floorStripe(x,z+.22,w,.055,'#3b4039');
}
for(const [x,z] of [[-3.1,-11],[-3.1,6],[3.1,-11],[3.1,6],[-20,-8],[20,9]]) {
  detailBox(x,.012,z,1.05,.02,.8,mats.black);
  for(let i=0;i<6;i++) detailBox(x-.42+i*.168,.025,z,.025,.018,.7,mats.trim);
}
// Directional wall stencils and containment warning placards.
stencil('SECTOR C  //  RESTRICTED',-3.76,3.45,-9,Math.PI/2,'#d0a46f');
stencil('SITE-19  /  LOWER WING',3.76,3.45,12,-Math.PI/2,'#c6cfc3');
stencil('BIOHAZARD  /  AUTHORIZED PERSONNEL ONLY',-4.45,2.75,-8.8,Math.PI/2,'#d08a59');
stencil('CONTAINMENT CELL 173',4.45,2.75,8.2,-Math.PI/2,'#d08a59');
stencil('WEST ANNEX  /  ARCHIVE & COLD STORAGE',-33.76,3.45,0,Math.PI/2,'#c6cfc3');
stencil('EAST SERVICE  /  AUTHORIZED ACCESS',33.76,3.45,-11,-Math.PI/2,'#c6cfc3');
wallVent(-33.76,2.95,0,1); wallVent(48.76,2.95,-10,-1); wallVent(48.76,2.95,10,-1);
// A tipped instrument trolley and scattered debris mark the first failed response.
const debrisMat=new THREE.MeshStandardMaterial({color:'#59645b',metalness:.35,roughness:.8});
const trolley=detailBox(-1.85,.54,1.8,1.2,.1,.62,debrisMat,.24); trolley.rotation.z=.12;
for(const [dx,dz] of [[-.48,-.22],[.48,-.22],[-.48,.22],[.48,.22]]) {
  const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,.07,10),mats.black); wheel.rotation.z=Math.PI/2; wheel.position.set(-1.85+dx,.18,1.8+dz); details.add(wheel);
}
detailBox(-2.2,.08,2.65,.42,.1,.24,mats.trim,.5); detailBox(-1.25,.07,2.8,.18,.08,.34,mats.black,-.3);

// Spill lights keep the main route legible; the recesses remain deliberately dark.
const ambient = new THREE.HemisphereLight('#a4b5ad', '#242923', .42); scene.add(ambient);
const mainLight = new THREE.DirectionalLight('#d4d6c6', .48); mainLight.position.set(-6, 12, 8); scene.add(mainLight);
// Unsteady emergency beacons and suspended dust make the breached wing feel alive.
const flickerLights=[];
for(const [x,z,side] of [[-3.68,-15,1],[3.68,2,-1],[3.68,19,-1],[-3.68,13,1]]) {
  const beaconMat=new THREE.MeshStandardMaterial({color:'#a53e30',emissive:'#b53927',emissiveIntensity:1.5,roughness:.35});
  detailBox(x,3.25,z,.11,.22,.3,beaconMat);
  const beacon=new THREE.PointLight('#d34c35',.42,7,2); beacon.position.set(x+side*.3,3.2,z); scene.add(beacon);
  flickerLights.push({light:beacon,material:beaconMat,phase:Math.random()*10});
}
const dustCount=260, dustPositions=new Float32Array(dustCount*3), dustSpeeds=new Float32Array(dustCount);
for(let i=0;i<dustCount;i++) { dustPositions[i*3]=(Math.random()-.5)*38; dustPositions[i*3+1]=Math.random()*4.1+.1; dustPositions[i*3+2]=(Math.random()-.5)*60-2; dustSpeeds[i]=.08+Math.random()*.2; }
const dustGeometry=new THREE.BufferGeometry(); dustGeometry.setAttribute('position',new THREE.BufferAttribute(dustPositions,3));
const dust=new THREE.Points(dustGeometry,new THREE.PointsMaterial({color:'#c8d3c6',size:.026,transparent:true,opacity:.48,depthWrite:false,sizeAttenuation:true})); scene.add(dust);
// Player and handheld cone.
const player = { x: 0, z: 19, y: 1.67, yaw: 0, pitch: 0, speed: 3.15, stamina: 100, hasCard: false, fuses: 0, relayPowered: false, hasBeacon: false, beaconArmed: false, gateOpen: false, stage: 1, alive: true, active: false, elapsed: 0, blinkAt: 11, blinking: false, blinkEnd: 0, flashlight: true, logs: 0, lastStep: 0 };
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
function makeFuse(x,z,id) {
  const group=new THREE.Group(); group.position.set(x,1.07,z); group.userData.fuse=id; scene.add(group);
  const core=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,.56,12),new THREE.MeshStandardMaterial({color:'#859689',metalness:.72,roughness:.28,emissive:'#182a20',emissiveIntensity:.35}));
  core.rotation.z=Math.PI/2; group.add(core);
  for(const side of [-1,1]) { const cap=new THREE.Mesh(new THREE.CylinderGeometry(.105,.105,.075,12),mats.trim); cap.rotation.z=Math.PI/2; cap.position.x=side*.29; group.add(cap); }
  const band=new THREE.Mesh(new THREE.TorusGeometry(.082,.022,6,12),new THREE.MeshStandardMaterial({color:'#d3a45f',metalness:.45,roughness:.4})); band.rotation.y=Math.PI/2; group.add(band);
  const glow=new THREE.PointLight('#b7ca8a',.22,1.8); glow.position.y=.14; group.add(glow);
  return group;
}
const fuses=[makeFuse(-14.25,-5.15,1),makeFuse(-14.05,12.15,2)];
const evacuationBeacon=new THREE.Group();evacuationBeacon.position.set(42,.42,-7.2);scene.add(evacuationBeacon);
const beaconBody=new THREE.Mesh(new THREE.CylinderGeometry(.13,.16,.64,10),new THREE.MeshStandardMaterial({color:'#9e4935',metalness:.48,roughness:.4,emissive:'#51170e',emissiveIntensity:.55}));evacuationBeacon.add(beaconBody);
const beaconCap=new THREE.Mesh(new THREE.CylinderGeometry(.17,.13,.12,10),mats.amber);beaconCap.position.y=.35;evacuationBeacon.add(beaconCap);
const beaconBase=new THREE.Mesh(new THREE.CylinderGeometry(.19,.19,.1,10),mats.black);beaconBase.position.y=-.34;evacuationBeacon.add(beaconBase);
const beaconGlow=new THREE.PointLight('#d86643',.5,3);beaconGlow.position.y=.62;evacuationBeacon.add(beaconGlow);
const reader = addBox(3.72, 1.45, -23.1, .12, .58, .42, mats.black);
addBox(3.63, 1.53, -23.1, .025, .12, .21, mats.red);

const keys = new Set(); let toastTimer = 0; let alertTimer = 0; let audioContext = null; let ambientOsc = null;
function showToast(text, duration = 2600) { ui.toast.textContent = text; ui.toast.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => ui.toast.classList.remove('show'), duration); }
function setObjective(text, progress) { ui.objective.textContent = text; ui.objectiveBar.style.width = `${progress}%`; }
function setStage(text,progress) {
  player.stage=getMissionStage(player);
  ui.directiveStage.textContent=`${String(player.stage).padStart(2,'0')} / ${String(TOTAL_STAGES).padStart(2,'0')}`;
  setObjective(text,progress);
}
function roomAt() {
  if (player.z < -24 && Math.abs(player.x)<4) return 'EGRESS AIRLOCK';
  if (player.x < -34 && player.z < -2) return 'RECORDS ARCHIVE';
  if (player.x < -34 && player.z > 2) return 'COLD STORAGE ANNEX';
  if (player.x > 34 && player.z < -5) return 'EQUIPMENT BAY 04';
  if (player.x > 34 && player.z > 2) return 'MEDICAL TRIAGE';
  if (player.x < -21) return 'WEST CONNECTOR GALLERY';
  if (player.x > 21) return 'EAST SERVICE GALLERY';
  if (player.x > 4 && player.z < -5) return 'SECURITY OFFICE';
  if (player.x > 4 && player.z > 2) return 'CONTAINMENT 173';
  if (player.x < -4 && player.z < -2) return 'BIOLOGY LAB 03';
  if (player.x < -4 && player.z > 2) return 'MATERIALS STORAGE';
  return 'LOWER SERVICE WING';
}
function distanceXZ(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }
function updateMapDisplay() {
  ui.mapPlayer.setAttribute('transform',`translate(${player.x} ${player.z}) rotate(${-player.yaw*180/Math.PI})`);
  ui.mapSector.textContent=`SECTOR: ${roomAt()}`;
  ui.mapCard.classList.toggle('hidden',player.hasCard);
  fuses.forEach((fuse,index)=>ui.mapFuses[index].classList.toggle('hidden',Boolean(fuse.userData.collected)));
  ui.mapRelay.classList.toggle('hidden',player.beaconArmed);
  ui.mapBeacon.classList.toggle('hidden',player.hasBeacon);
  let x=15.8,z=-7.32,label='DIRECTIVE 01 / LOCATE LEVEL-2 CARD';
  if(player.stage===2) {
    const next=fuses.find(fuse=>!fuse.userData.collected);if(next){x=next.position.x;z=next.position.z;}label=`DIRECTIVE 02 / BACKUP FUSES ${player.fuses} OF 2`;
  } else if(player.stage===3) { x=3.45;z=-19.4;label='DIRECTIVE 03 / RESTORE RELAY POWER'; }
  else if(player.stage===4) { x=evacuationBeacon.position.x;z=evacuationBeacon.position.z;label='DIRECTIVE 04 / RECOVER LOCATOR BEACON'; }
  else if(player.stage===5) { x=3.45;z=-19.4;label='DIRECTIVE 05 / ARM THE BEACON'; }
  else if(player.stage===6) { x=0;z=-23.4;label='DIRECTIVE 06 / UNLOCK EGRESS'; }
  else if(player.stage===7) { x=0;z=-30;label='DIRECTIVE 07 / EVACUATION POINT'; }
  ui.mapObjective.setAttribute('cx',x);ui.mapObjective.setAttribute('cy',z);ui.mapObjectiveLabel.textContent=label;
  const threatDistance=distanceXZ(player,anomaly.position);
  ui.mapThreat.setAttribute('cx',anomaly.position.x);ui.mapThreat.setAttribute('cy',anomaly.position.z);
  ui.mapThreat.classList.toggle('hidden',player.blinking||threatDistance>24);
}
function isObserved() {
  if (player.blinking) return false;
  const dx = anomaly.position.x - player.x, dz = anomaly.position.z - player.z;
  const dist = Math.hypot(dx,dz); if (dist > 24) return false;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const dot = (dx * fx + dz * fz) / (dist || 1);
  return dot > .955 && Math.abs(player.pitch) < .72;
}
function nearInteractable() {
  if(!player.hasCard&&distanceXZ(player,cardGroup.position)<2.1)return {type:'card',text:'<kbd>E</kbd> PICK UP LEVEL-2 KEYCARD',target:cardGroup};
  if(player.hasCard) for(const fuse of fuses) if(!fuse.userData.collected&&distanceXZ(player,fuse.position)<2.1)return {type:'fuse',text:`<kbd>E</kbd> RECOVER BACKUP FUSE ${fuse.userData.fuse}`,target:fuse};
  if(player.relayPowered&&!player.hasBeacon&&distanceXZ(player,evacuationBeacon.position)<2.1)return {type:'beacon',text:'<kbd>E</kbd> RECOVER EMERGENCY LOCATOR BEACON',target:evacuationBeacon};
  for(const doc of documents) if(!doc.userData.collected&&distanceXZ(player,doc.position)<1.7)return {type:'document',text:'<kbd>E</kbd> RECOVER INCIDENT REPORT',target:doc};
  if((!player.relayPowered||(player.hasBeacon&&!player.beaconArmed))&&Math.hypot(player.x-3.45,player.z+19.4)<2.05) {
    const label=!player.relayPowered?'RESTORE AIRLOCK POWER':'ARM EMERGENCY BEACON';
    return {type:'relay',text:`<kbd>E</kbd> ${label}  ${player.fuses}/2`,target:null};
  }
  const dGate=Math.hypot(player.x,player.z+23.4);
  if(!player.gateOpen&&dGate<3) {
    const text=!player.hasCard?'CARD REQUIRED — LEVEL 2':!player.relayPowered?'AIRLOCK POWER OFF — RESTORE RELAY':!player.beaconArmed?'BEACON NOT ARMED — COMPLETE DIRECTIVE 05':'OPEN EGRESS BLAST DOOR';
    return {type:'gate',text:`<kbd>E</kbd> ${text}`,target:gate};
  }
  if(canEvacuate(player)&&player.z<-29&&Math.abs(player.x)<2.3)return {type:'exit',text:'<kbd>E</kbd> INITIATE EVACUATION',target:null};
  return null;
}
function interact() {
  const target=nearInteractable();if(!target)return;
  if(target.type==='card') {
    player.hasCard=true;scene.remove(cardGroup);ui.clearance.textContent='LEVEL 2';ui.item.textContent='L-2 KEYCARD';
    ui.item.style.color='#d7ad77';ui.clearance.style.color='#d7ad77';gateLamp.material=mats.amber;gateLight.color.set('#d99b53');gateLight.intensity=.8;
    setStage('Recover two backup fuses from the Biology Lab and Materials Storage.',24);showToast('STAGE 01 COMPLETE  /  LEVEL-2 ACCESS GRANTED');
  } else if(target.type==='fuse') {
    target.target.userData.collected=true;scene.remove(target.target);player.fuses++;
    if(player.fuses<2){setObjective(`Recover the second backup fuse. ${player.fuses}/2 secured.`,42);showToast(`BACKUP FUSE SECURED  /  ${player.fuses} OF 2`);}
    else{setStage('Return to the lower-wing relay and restore airlock power.',58);showToast('STAGE 02 COMPLETE  /  BOTH FUSES SECURED');}
  } else if(target.type==='relay') {
    if(!player.hasCard){showToast('RELAY LOCKED  /  LEVEL-2 KEYCARD REQUIRED');return;}
    if(!player.relayPowered) {
      if(!canRestoreRelay(player)){showToast(`RELAY OFFLINE  /  ${2-player.fuses} BACKUP FUSE${player.fuses===1?'':'S'} STILL REQUIRED`);return;}
      player.relayPowered=true;relayLamp.material.emissive.set('#68a977');relayLamp.material.color.set('#78b984');
      setStage('Recover the emergency locator beacon from Equipment Bay 04.',68);showToast('STAGE 03 COMPLETE  /  AIRLOCK POWER RESTORED');return;
    }
    if(!canArmBeacon(player)){showToast('BEACON ARMING LOCKED  /  RECOVER THE LOCATOR FROM EQUIPMENT BAY 04');return;}
    player.beaconArmed=true;beaconGlow.color.set('#8cd49b');beaconGlow.intensity=1.15;
    setStage('Unlock the north egress blast door.',82);showToast('STAGE 05 COMPLETE  /  EMERGENCY BEACON ARMED');
  } else if(target.type==='beacon') {
    player.hasBeacon=true;scene.remove(evacuationBeacon);ui.item.textContent='CARD / BEACON';ui.item.style.color='#d7ad77';
    setStage('Return to the relay and arm the emergency locator beacon.',74);showToast('STAGE 04 COMPLETE  /  LOCATOR BEACON RECOVERED');
  } else if(target.type==='gate') {
    if(!player.hasCard){showToast('ACCESS DENIED  /  LEVEL-2 CLEARANCE REQUIRED');return;}
    if(!player.relayPowered){showToast('AIRLOCK INTERLOCK ACTIVE  /  RESTORE POWER AT THE RELAY');return;}
    if(!canUnlockEgress(player)){showToast('EGRESS LOCKED  /  ARM THE EMERGENCY BEACON AT THE RELAY');return;}
    player.gateOpen=true;gate.position.y=-4.5;
    const gateCollider=colliders.findIndex(c=>c.minZ < -24 && c.maxZ > -24.1 && c.minX < 0 && c.maxX > 0);if(gateCollider>=0)colliders.splice(gateCollider,1);
    navigation.rebuild();setStage('Proceed to the north evacuation point.',94);showToast('STAGE 06 COMPLETE  /  BLAST DOOR OPEN');
  } else if(target.type==='document') {
    target.target.userData.collected=true;scene.remove(target.target);player.logs++;showToast(`INCIDENT REPORT RECOVERED  /  ${player.logs} OF 2 LOGS`);
  } else if(target.type==='exit'&&canEvacuate(player)) endGame(true);
}
function collisionAt(x,z) {
  const r = .32;
  for (const c of colliders) if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) return true;
  return false;
}
// Use a coarse navigation grid so the statue can follow the facility's doorways
// instead of walking directly into walls when it pursues the player.
const navigation = (() => {
  const step=.8, minX=-52, minZ=-35, columns=131, rows=81;
  const blocked=new Uint8Array(columns*rows);
  const insideFloor=(x,z)=>
    (x>=-4&&x<=4&&z>=-32&&z<=24) ||
    (x>=-21&&x<=-4&&z>=-14&&z<=-2) || (x>=-21&&x<=-4&&z>=4&&z<=16) ||
    (x>=4&&x<=21&&z>=-18&&z<=-5) || (x>=4&&x<=21&&z>=2&&z<=16) ||
    (x>=-34&&x<=-21&&z>=-14&&z<=16) ||
    (x>=-49&&x<=-34&&z>=-14&&z<=-2) || (x>=-49&&x<=-34&&z>=4&&z<=16) ||
    (x>=21&&x<=34&&z>=-18&&z<=-5) || (x>=21&&x<=34&&z>=2&&z<=16) ||
    (x>=34&&x<=49&&z>=-18&&z<=-5) || (x>=34&&x<=49&&z>=2&&z<=16);
  const position=(index)=>({x:minX+(index%columns)*step,z:minZ+Math.floor(index/columns)*step});
  const cellFor=(x,z)=>{
    const col=THREE.MathUtils.clamp(Math.round((x-minX)/step),0,columns-1);
    const row=THREE.MathUtils.clamp(Math.round((z-minZ)/step),0,rows-1);
    return row*columns+col;
  };
  function rebuild() {
    for(let row=0;row<rows;row++) for(let col=0;col<columns;col++) {
      const index=row*columns+col, p=position(index);
      blocked[index]=(!insideFloor(p.x,p.z)||collisionAt(p.x,p.z))?1:0;
    }
  }
  function nearestOpen(index) {
    if(!blocked[index])return index;
    const p=position(index); let best=-1, bestDistance=Infinity;
    for(let radius=1;radius<=5&&best<0;radius++) for(let dz=-radius;dz<=radius;dz++) for(let dx=-radius;dx<=radius;dx++) {
      const col=Math.round((p.x-minX)/step)+dx,row=Math.round((p.z-minZ)/step)+dz;
      if(col<0||col>=columns||row<0||row>=rows)continue;
      const candidate=row*columns+col;
      if(!blocked[candidate]&&dx*dx+dz*dz<bestDistance){best=candidate;bestDistance=dx*dx+dz*dz;}
    }
    return best;
  }
  function findPath(startX,startZ,targetX,targetZ) {
    let start=nearestOpen(cellFor(startX,startZ)), goal=nearestOpen(cellFor(targetX,targetZ));
    if(start<0||goal<0)return [];
    const parent=new Int32Array(blocked.length);parent.fill(-2);parent[start]=-1;
    const queue=new Int32Array(blocked.length);let head=0,tail=0;queue[tail++]=start;
    while(head<tail&&parent[goal]===-2) {
      const current=queue[head++], col=current%columns,row=Math.floor(current/columns);
      for(const next of [col>0?current-1:-1,col<columns-1?current+1:-1,row>0?current-columns:-1,row<rows-1?current+columns:-1]) {
        if(next<0||blocked[next]||parent[next]!==-2)continue;
        parent[next]=current;queue[tail++]=next;
        if(next===goal)break;
      }
    }
    if(parent[goal]===-2)return [];
    const path=[];for(let index=goal;index>=0;index=parent[index])path.push(index);
    path.reverse();return path;
  }
  rebuild();
  return {cellFor,position,findPath,rebuild};
})();
let anomalyRoute=[], anomalyRouteIndex=0, anomalyRouteAt=0;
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
  if (document.pointerLockElement !== renderer.domElement || !ui.map.classList.contains('hidden')) return;
  player.yaw -= e.movementX * .0022; player.pitch -= e.movementY * .002;
  player.pitch = THREE.MathUtils.clamp(player.pitch, -1.38, 1.38);
});
document.addEventListener('keydown', e => {
  keys.add(e.code);
  if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
  if(e.code==='KeyM'&&!e.repeat&&player.active) {
    ui.map.classList.toggle('hidden');keys.clear();
    if(!ui.map.classList.contains('hidden'))updateMapDisplay();
    return;
  }
  if (e.code === 'KeyE' && !e.repeat && player.active && ui.map.classList.contains('hidden')) interact();
  if (e.code === 'KeyF' && !e.repeat && player.active && ui.map.classList.contains('hidden')) { player.flashlight = !player.flashlight; flashlight.visible = player.flashlight; handLight.visible = player.flashlight; showToast(player.flashlight ? 'FLASHLIGHT ON' : 'FLASHLIGHT OFF', 1000); }
  if(e.code==='Escape'&&!ui.map.classList.contains('hidden')) { ui.map.classList.add('hidden');keys.clear(); }
  else if (e.code === 'Escape' && document.pointerLockElement === renderer.domElement) document.exitPointerLock();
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
  if (player.active && player.alive && ui.map.classList.contains('hidden')) {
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
      if(player.elapsed>=anomalyRouteAt || (anomalyRoute.length>0&&anomalyRouteIndex>=anomalyRoute.length)) {
        anomalyRoute=navigation.findPath(anomaly.position.x,anomaly.position.z,player.x,player.z);
        anomalyRouteIndex=Math.min(1,anomalyRoute.length); anomalyRouteAt=player.elapsed+.8;
      }
      let targetX=player.x,targetZ=player.z;
      if(anomalyRouteIndex<anomalyRoute.length) {
        const waypoint=navigation.position(anomalyRoute[anomalyRouteIndex]);
        targetX=waypoint.x;targetZ=waypoint.z;
        if(Math.hypot(targetX-anomaly.position.x,targetZ-anomaly.position.z)<.28) {
          anomalyRouteIndex++;
          if(anomalyRouteIndex<anomalyRoute.length) { const next=navigation.position(anomalyRoute[anomalyRouteIndex]);targetX=next.x;targetZ=next.z; }
          else { targetX=player.x;targetZ=player.z; }
        }
      }
      const toX=targetX-anomaly.position.x,toZ=targetZ-anomaly.position.z,waypointDistance=Math.hypot(toX,toZ);
      if(waypointDistance>.001) {
        const speed=threatDistance<7?1.18:.86,step=Math.min(speed*dt,waypointDistance);
        const nx=anomaly.position.x+toX/waypointDistance*step,nz=anomaly.position.z+toZ/waypointDistance*step;
        if(!collisionAt(nx,anomaly.position.z))anomaly.position.x=nx;
        if(!collisionAt(anomaly.position.x,nz))anomaly.position.z=nz;
        anomaly.rotation.y=Math.atan2(-toX,-toZ);
      }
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
  for(const beacon of flickerLights) {
    const pulse=.35+.65*Math.max(0,Math.sin(now*.004+beacon.phase))*(.72+.28*Math.sin(now*.021+beacon.phase));
    beacon.light.intensity=.12+pulse*.42; beacon.material.emissiveIntensity=.35+pulse*1.5;
  }
  for(let i=0;i<dustCount;i++) {
    const yIndex=i*3+1, zIndex=i*3+2;
    dustPositions[yIndex]+=(Math.sin(now*.00045+i)*.035)*dt-dustSpeeds[i]*dt;
    dustPositions[zIndex]+=Math.sin(now*.0003+i*1.7)*.012;
    if(dustPositions[yIndex]<.06) dustPositions[yIndex]=4.15;
  }
  dustGeometry.attributes.position.needsUpdate=true;
  renderer.render(scene, camera); requestAnimationFrame(update);
}
requestAnimationFrame(update);
window.addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6)); });
