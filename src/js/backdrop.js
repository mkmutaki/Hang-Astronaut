// The live 3D space behind the game: sharp stars, the Milky Way, and the
// planet of the current destination. It never repeats, so there is no loop.
import * as THREE from "../../vendor/three.min.js";
import * as glsl from "./space-shaders.js";
import { reducedMotion } from "./effects.js";

const WORLDS = {
  earth: { kind: 0, air: [0.32, 0.6, 1.0], airAmount: 1, relief: 3, tilt: 0.41, start: 3.3 },
  gear: { kind: 1, air: [0.5, 0.5, 0.5], airAmount: 0.06, relief: 7, tilt: 0.1 },
  planets: { kind: 2, air: [0.95, 0.8, 0.55], airAmount: 0.4, relief: 0, tilt: 0.42, ring: true },
  tech: { kind: 3, air: [0.55, 0.9, 1.0], airAmount: 0.6, relief: 6, tilt: 0.2 },
  missions: { kind: 4, air: [1.0, 0.62, 0.42], airAmount: 0.5, relief: 7, tilt: 0.44 },
  phenomena: { kind: 5, air: [0.4, 0.85, 1.0], airAmount: 0.9, relief: 3, tilt: 0.3 },
  galaxies: { galaxy: true },
};

// Where the planet sits on each screen: x and y from -1 to 1 across the view,
// and its radius as a share of half the view's height.
const POSES = {
  wide: { menu: [0.56, -0.12, 0.86], modes: [0.5, -2.05, 1.7], map: [0, -4.2, 1.6], game: [-0.25, -2.2, 1.7] },
  tall: { menu: [0.1, -1.0, 0.86], modes: [0.2, -1.75, 1.1], map: [0, -4, 1.1], game: [0, -2.6, 1.1] },
};

const DISTANCE = 20;
const SUN = new THREE.Vector3(-0.62, 0.55, 0.56).normalize();
const small = Math.min(window.innerWidth, window.innerHeight) < 700;

const canvas = document.getElementById("space");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.autoClear = false;
renderer.setClearColor(0x000000, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
const maxTexture = renderer.capabilities.maxTextureSize;

//// Painting textures once ////

const painter = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
const paintScene = new THREE.Scene();
paintScene.add(painter);
const paintCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

function paint(fragmentShader, width, uniforms = {}) {
  const size = Math.min(width, maxTexture);
  const target = new THREE.WebGLRenderTarget(size, size / 2, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
  });
  painter.material = new THREE.ShaderMaterial({ vertexShader: glsl.PAINT_VERTEX, fragmentShader, uniforms, depthTest: false });
  renderer.setRenderTarget(target);
  renderer.render(paintScene, paintCamera);
  renderer.setRenderTarget(null);
  painter.material.dispose();
  return target;
}

//// Sky ////

const sky = new THREE.Group();
const SKY_START = 0.15;
const skyTilt = new THREE.Group();
skyTilt.rotation.set(0.1, 0, 0.62); // the Milky Way crosses the view diagonally
skyTilt.add(sky);
scene.add(skyTilt);

const skyTexture = paint(glsl.SKY_PAINT, small ? 2048 : 4096);
const dome = new THREE.Mesh(
  new THREE.SphereGeometry(300, 64, 32),
  new THREE.ShaderMaterial({
    uniforms: { uMap: { value: skyTexture.texture } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform sampler2D uMap; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(uMap, vUv).rgb, 1.0); }",
    side: THREE.BackSide,
    depthWrite: false,
  })
);
dome.renderOrder = -3;
sky.add(dome);

const time = { value: 0 };
const pixels = { value: 1 };

function makeStars(count) {
  const tints = [[0.68, 0.79, 1], [0.86, 0.92, 1], [1, 1, 1], [1, 0.94, 0.82], [1, 0.8, 0.6]];
  const position = new Float32Array(count * 3);
  const color = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    // Half of the stars crowd toward the Milky Way.
    const y = i % 2 ? Math.random() * 2 - 1 : Math.max(-1, Math.min(1, (Math.random() + Math.random() + Math.random() - 1.5) * 0.42));
    const around = Math.random() * Math.PI * 2;
    const flat = Math.sqrt(1 - y * y);
    position.set([Math.cos(around) * flat * 200, y * 200, Math.sin(around) * flat * 200], i * 3);
    // Few bright stars and many faint ones, as in a real sky.
    const brightness = Math.min(0.22 / Math.sqrt(Math.random() + 0.0012), 4.2);
    const tint = tints[Math.floor(Math.random() * tints.length)];
    color.set(tint.map((value) => value * Math.min(0.36 + brightness * 0.8, 1)), i * 3);
    size[i] = Math.max(brightness * 1.15, 0.7);
    phase[i] = Math.random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(color, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  const stars = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { uTime: time, uPixels: pixels },
      vertexShader: glsl.STAR_VERTEX,
      fragmentShader: glsl.STAR_FRAGMENT,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    })
  );
  stars.renderOrder = -2;
  return stars;
}
sky.add(makeStars(small ? 9000 : 26000));

//// Warp streaks ////

const travel = { value: 0 };
const warpAmount = { value: 0 };

function makeStreaks(count) {
  const position = new Float32Array(count * 6);
  const end = new Float32Array(count * 2);
  const light = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const around = Math.random() * Math.PI * 2;
    const away = 3 + Math.random() * 42;
    const at = [Math.cos(around) * away, Math.sin(around) * away, Math.random() * 120];
    position.set([...at, ...at], i * 6);
    end[i * 2 + 1] = 1;
    light.fill(0.35 + Math.random() * 0.65, i * 2, i * 2 + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("aEnd", new THREE.BufferAttribute(end, 1));
  geometry.setAttribute("aLight", new THREE.BufferAttribute(light, 1));
  const streaks = new THREE.LineSegments(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { uTravel: travel, uWarp: warpAmount },
      vertexShader: glsl.NEAR_VERTEX,
      fragmentShader: glsl.NEAR_FRAGMENT,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    })
  );
  streaks.frustumCulled = false;
  streaks.renderOrder = -1;
  streaks.visible = false;
  return streaks;
}
const streaks = makeStreaks(900);
scene.add(streaks);

//// Planets ////

// NASA's Blue Marble, so Earth looks like home. The clouds are added on top.
const earthPhoto = await new THREE.TextureLoader().loadAsync(new URL("../../Images/earth.webp", import.meta.url).href);
earthPhoto.wrapS = THREE.RepeatWrapping;

const ball = new THREE.SphereGeometry(1, 256, 128);

function makeWorld(id, textureWidth) {
  const world = WORLDS[id];
  const group = new THREE.Group();
  if (world.galaxy) {
    const disc = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.ShaderMaterial({
        uniforms: { uTime: time },
        vertexShader: "varying vec3 vLocal; void main() { vLocal = position / 1.6; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: glsl.GALAXY_FRAGMENT,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        transparent: true,
      })
    );
    const tilt = new THREE.Group();
    tilt.rotation.set(-0.95, 0.25, 0);
    tilt.add(disc);
    group.add(tilt);
    return { group, spin: (angle) => (disc.rotation.z = angle), dispose: () => disc.material.dispose() };
  }

  const texture = paint(glsl.PLANET_PAINT, textureWidth, { uKind: { value: world.kind }, uPhoto: { value: earthPhoto } });
  const shared = { uSun: { value: SUN }, uAir: { value: new THREE.Vector3(...world.air) }, uAirAmount: { value: world.airAmount } };
  const globe = new THREE.Mesh(
    ball,
    new THREE.ShaderMaterial({
      uniforms: {
        ...shared,
        uMap: { value: texture.texture },
        uTexel: { value: { x: 1 / 2048, y: 1 / 1024 } },
        uRelief: { value: world.relief },
      },
      vertexShader: glsl.PLANET_VERTEX,
      fragmentShader: glsl.PLANET_FRAGMENT,
    })
  );
  const axis = new THREE.Group();
  axis.rotation.z = -world.tilt;
  axis.add(globe);
  group.add(axis);

  const air = new THREE.Mesh(
    ball,
    new THREE.ShaderMaterial({
      uniforms: shared,
      vertexShader: glsl.PLANET_VERTEX,
      fragmentShader: glsl.AIR_FRAGMENT,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      depthWrite: false,
      transparent: true,
    })
  );
  air.scale.setScalar(1.03);
  group.add(air);

  let ring = null;
  if (world.ring) {
    ring = new THREE.Mesh(
      new THREE.RingGeometry(1.3, 2.3, 256, 1),
      new THREE.ShaderMaterial({
        uniforms: { uSun: { value: SUN }, uCenter: { value: group.position }, uRadius: { value: 1 } },
        vertexShader: glsl.RING_VERTEX,
        fragmentShader: glsl.RING_FRAGMENT,
        side: THREE.DoubleSide,
        depthWrite: false,
        transparent: true,
      })
    );
    ring.rotation.x = -1.28;
    axis.add(ring);
  }

  return {
    group,
    spin: (angle) => {
      globe.rotation.y = (world.start ?? 0) + angle;
      if (ring) ring.material.uniforms.uRadius.value = group.scale.x;
    },
    dispose: () => {
      texture.dispose();
      globe.material.dispose();
      air.material.dispose();
      ring?.geometry.dispose();
      ring?.material.dispose();
    },
  };
}

let current = null;
let currentId = null;

function setWorld(id) {
  if (id === currentId) return;
  if (current) {
    scene.remove(current.group);
    current.dispose();
  }
  current = makeWorld(id, small ? 2048 : 4096);
  currentId = id;
  scene.add(current.group);
}

// Small pictures of each world for the journey map.
export function paintPortraits(onReady) {
  const size = 224;
  const ids = Object.keys(WORLDS);
  const studio = new THREE.Scene();
  const lens = new THREE.PerspectiveCamera(20, 1, 0.1, 50);
  lens.position.z = 6.4;
  const target = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
  const data = new Uint8Array(size * size * 4);

  const next = () => {
    const id = ids.shift();
    if (!id) {
      target.dispose();
      return;
    }
    const world = makeWorld(id, 1024);
    world.group.scale.setScalar(WORLDS[id].ring ? 0.56 : WORLDS[id].galaxy ? 0.78 : 1);
    world.spin(0.6);
    studio.add(world.group);
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(studio, lens);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, data);
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(null);
    studio.remove(world.group);
    world.dispose();

    const picture = document.createElement("canvas");
    picture.width = picture.height = size;
    const context = picture.getContext("2d");
    const image = context.createImageData(size, size);
    for (let y = 0; y < size; y++) image.data.set(data.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    context.putImageData(image, 0, 0);
    onReady(id, picture.toDataURL("image/png"));
    setTimeout(next, 60);
  };
  setTimeout(next, 60);
}

//// Moving between screens ////

let screen = "menu";
const pose = [...POSES.wide.menu];
const pointer = { x: 0, y: 0, easedX: 0, easedY: 0 };
let wantedWorld = "earth";
let warpLeft = 0;

const wantedPose = () => POSES[camera.aspect > 1.1 ? "wide" : "tall"][screen];

export function show(name, worldId) {
  screen = name;
  wantedWorld = worldId;
  // Swap planets at once if the old one is out of sight, or let it sink first.
  if (currentId !== worldId && name !== "map" && pose[1] < -3) setWorld(worldId);
  if (reducedMotion) {
    setWorld(worldId);
    pose.splice(0, 3, ...wantedPose());
    draw();
  }
}

export function warp(seconds = 1) {
  if (!reducedMotion) warpLeft = Math.max(warpLeft, seconds);
}

let quality = 1;
let frames = 0;
let slowTime = 0;

// Slower devices get fewer pixels rather than a stuttering picture.
function watchSpeed(seconds) {
  frames += 1;
  slowTime += seconds;
  if (frames < 90) return;
  if (slowTime / frames > 0.03 && quality > 0.5) {
    quality *= 0.75;
    resize();
  }
  frames = 0;
  slowTime = 0;
}

function resize() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2) * quality;
  renderer.setPixelRatio(ratio);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  pixels.value = ratio;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  if (reducedMotion) {
    pose.splice(0, 3, ...wantedPose());
    draw();
  }
}

function draw() {
  const half = Math.tan((camera.fov * Math.PI) / 360) * DISTANCE;
  current.group.position.set(pose[0] * half * camera.aspect, pose[1] * half, -DISTANCE);
  current.group.scale.setScalar(pose[2] * half);
  current.spin(time.value * 0.012);
  sky.rotation.y = SKY_START + time.value * 0.0035;
  camera.rotation.set(pointer.easedY * 0.02, -pointer.easedX * 0.03, 0);
  streaks.visible = warpAmount.value > 0.01;
  renderer.clear();
  renderer.render(scene, camera);
}

let last = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (document.hidden) return;
  watchSpeed(dt);

  time.value += dt;
  warpLeft = Math.max(0, warpLeft - dt);
  const push = warpLeft > 0 ? 1 : 0;
  warpAmount.value += (push - warpAmount.value) * Math.min(dt * (push ? 5 : 2.6), 1);
  travel.value = (travel.value + dt * (4 + warpAmount.value * 110)) % 120;

  const swapping = currentId !== wantedWorld && screen !== "map";
  const goal = swapping ? POSES.wide.map : wantedPose();
  const ease = 1 - Math.exp(-dt * (swapping ? 5 : 2.4));
  goal.forEach((value, i) => (pose[i] += (value - pose[i]) * ease));
  if (swapping && pose[1] < -3) setWorld(wantedWorld);

  pointer.easedX += (pointer.x - pointer.easedX) * ease;
  pointer.easedY += (pointer.y - pointer.easedY) * ease;
  draw();
}

window.addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse") return;
  pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
});
window.addEventListener("resize", resize);

export function start(name, worldId) {
  screen = name;
  wantedWorld = worldId;
  setWorld(worldId);
  resize();
  pose.splice(0, 3, ...wantedPose());
  if (!reducedMotion) {
    pose[1] -= 0.35; // the planet eases into view
    last = performance.now();
    requestAnimationFrame(tick);
  } else {
    draw();
  }
  document.body.classList.add("space-ready");
}
