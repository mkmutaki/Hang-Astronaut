// GLSL for the space backdrop. Skies and planets are painted once into large
// textures, so they stay sharp and cost almost nothing per frame.
const NOISE = `
float hash(vec3 p) {
  p = fract(p * vec3(443.897, 441.423, 437.195));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float fbm(vec3 p) {
  float sum = 0.0, size = 0.5;
  for (int i = 0; i < 8; i++) {
    sum += noise(p) * size;
    p = p * 2.03 + vec3(17.1, 9.2, 4.7);
    size *= 0.5;
  }
  return sum;
}
float ridged(vec3 p) {
  float sum = 0.0, size = 0.5;
  for (int i = 0; i < 7; i++) {
    float n = 1.0 - abs(noise(p) * 2.0 - 1.0);
    sum += n * n * size;
    p = p * 2.1 + vec3(3.7, 11.3, 7.9);
    size *= 0.5;
  }
  return sum;
}`;

export const PAINT_VERTEX = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Turns a texture position into a direction, matching three.js sphere UVs.
const DIRECTION = `
varying vec2 vUv;
vec3 direction() {
  float lon = vUv.x * 6.28318531, lat = (1.0 - vUv.y) * 3.14159265;
  return vec3(-cos(lon) * sin(lat), cos(lat), sin(lon) * sin(lat));
}`;

// The Milky Way: a dusty band across a nearly black sky.
export const SKY_PAINT = `
${NOISE}${DIRECTION}
void main() {
  vec3 p = direction();
  float warp = fbm(p * 2.2) - 0.5;
  float band = exp(-pow((p.y + warp * 0.35) * 3.4, 2.0));
  float detail = fbm(p * 14.0 + 2.0);
  float glow = band * smoothstep(0.2, 0.8, fbm(p * 3.1 + 5.0) * 0.6 + detail * 0.4);
  float dust = smoothstep(0.34, 0.66, ridged(p * vec3(4.0, 8.0, 4.0) + warp * 2.0 + detail * 0.5)) * exp(-pow((p.y + warp * 0.3) * 6.5, 2.0));
  float core = exp(-pow(distance(p, normalize(vec3(-0.35, 0.05, -1.0))) * 1.7, 2.0));
  vec3 color = mix(vec3(0.20, 0.25, 0.34), vec3(0.52, 0.41, 0.30), core) * glow * (0.42 + core * 0.34);
  color += vec3(0.30, 0.08, 0.10) * smoothstep(0.62, 0.8, fbm(p * 24.0 + 20.0)) * band * 0.22;
  color *= 1.0 - dust * 0.82;
  color += (hash(p * 731.0) - 0.5) / 255.0;
  gl_FragColor = vec4(max(color, 0.0), 1.0);
}`;

// One surface per destination. Alpha holds the height, used for relief.
export const PLANET_PAINT = `
uniform int uKind;
uniform sampler2D uPhoto;
${NOISE}${DIRECTION}
float craters(vec3 p, float scale) {
  vec3 cell = floor(p * scale), local = fract(p * scale);
  float height = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 at = vec3(x, y, z);
    vec3 id = cell + at;
    float radius = 0.12 + 0.36 * pow(hash(id + 3.3), 2.0);
    float d = length(at + vec3(hash(id), hash(id + 7.1), hash(id + 13.7)) - local) / radius;
    height += smoothstep(1.0, 0.35, d) * -0.5 + smoothstep(0.25, 0.0, abs(d - 1.0)) * 0.25;
  }
  return height;
}
void main() {
  vec3 p = direction();
  vec3 color;
  float height = 0.5;
  if (uKind == 0) { // Earth
    vec3 photo = texture2D(uPhoto, vUv).rgb;
    float isLand = smoothstep(-0.02, 0.06, max(photo.r, photo.g) - photo.b * 0.85);
    color = pow(photo, vec3(0.85)) * 1.15;
    vec3 swirl = p + 0.22 * vec3(fbm(p * 2.6), fbm(p * 2.6 + 9.0), fbm(p * 2.6 + 19.0));
    float cloud = smoothstep(0.53, 0.76, fbm(swirl * vec3(3.4, 6.2, 3.4) + 40.0) + (fbm(swirl * 22.0) - 0.5) * 0.22);
    color = mix(color, vec3(0.97), cloud * 0.92);
    height = 0.4 + isLand * dot(photo, vec3(0.33)) * 0.16 + cloud * 0.18;
  } else if (uKind == 1) { // Moon
    float seas = smoothstep(0.42, 0.62, fbm(p * 1.7 + 3.0));
    height = 0.5 + (craters(p, 3.0) + craters(p, 7.0) * 0.5 + craters(p, 17.0) * 0.3 + craters(p, 41.0) * 0.16) * 0.42 + (fbm(p * 18.0) - 0.5) * 0.12;
    color = mix(vec3(0.62, 0.59, 0.54), vec3(0.30, 0.29, 0.29), seas) * (0.6 + height * 0.7);
  } else if (uKind == 2) { // Ringed gas giant
    float stir = fbm(p * vec3(2.0, 7.0, 2.0)) - 0.5;
    float bands = fbm(vec3(0.0, p.y * 9.0 + stir * 1.3, 2.0));
    float fine = fbm(vec3(p.x * 1.5, p.y * 60.0 + stir * 5.0, p.z * 1.5));
    color = mix(vec3(0.50, 0.35, 0.21), vec3(0.93, 0.82, 0.62), smoothstep(0.28, 0.72, bands)) * (0.80 + fine * 0.38);
    color = mix(color, vec3(0.52, 0.50, 0.46), smoothstep(0.75, 1.0, abs(p.y)) * 0.6);
  } else if (uKind == 3) { // Ice world
    float cracks = smoothstep(0.62, 0.86, ridged(p * 3.2 + (fbm(p * 3.0) - 0.5) * 1.6));
    float fine = smoothstep(0.6, 0.9, ridged(p * 12.0));
    color = mix(vec3(0.62, 0.78, 0.83), vec3(0.90, 0.95, 0.96), fbm(p * 4.0));
    color = mix(color, vec3(0.12, 0.38, 0.46), cracks * 0.85);
    color = mix(color, vec3(0.35, 0.55, 0.60), fine * 0.35);
    height = 0.55 - cracks * 0.16 - fine * 0.05 + fbm(p * 20.0) * 0.1;
  } else if (uKind == 4) { // Mars
    float rock = fbm(p * 2.4 + 12.0);
    height = 0.45 + (ridged(p * 4.5) - 0.5) * 0.32 + craters(p, 6.0) * 0.12 + craters(p, 19.0) * 0.07 + (fbm(p * 26.0) - 0.5) * 0.1;
    color = mix(vec3(0.33, 0.13, 0.07), vec3(0.80, 0.42, 0.22), smoothstep(0.3, 0.66, rock)) * (0.62 + height * 0.75);
    color = mix(color, vec3(0.93, 0.88, 0.84), smoothstep(0.90, 0.94, abs(p.y) + (fbm(p * 9.0) - 0.5) * 0.12));
  } else { // Storm world
    vec3 q = p + 0.55 * vec3(fbm(p * 1.8), fbm(p * 1.8 + 7.0), fbm(p * 1.8 + 15.0));
    float flow = fbm(q * vec3(2.4, 5.0, 2.4));
    float wisps = ridged(q * vec3(3.5, 9.0, 3.5));
    color = mix(vec3(0.05, 0.10, 0.26), vec3(0.16, 0.46, 0.62), smoothstep(0.35, 0.65, flow));
    color = mix(color, vec3(0.86, 0.93, 0.96), smoothstep(0.58, 0.9, wisps) * 0.65);
    height = 0.4 + wisps * 0.12;
  }
  gl_FragColor = vec4(color, clamp(height, 0.0, 1.0));
}`;

export const PLANET_VERTEX = `
varying vec2 vUv;
varying vec3 vNormal2, vTangent2, vBitangent2, vView;
void main() {
  vUv = uv;
  vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0001), normal));
  vNormal2 = normalize(mat3(modelMatrix) * normal);
  vTangent2 = normalize(mat3(modelMatrix) * east);
  vBitangent2 = cross(vNormal2, vTangent2);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vView = cameraPosition - world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const PLANET_FRAGMENT = `
uniform sampler2D uMap;
uniform vec2 uTexel;
uniform vec3 uSun, uAir;
uniform float uRelief, uAirAmount;
varying vec2 vUv;
varying vec3 vNormal2, vTangent2, vBitangent2, vView;
void main() {
  vec4 surface = texture2D(uMap, vUv);
  float dx = texture2D(uMap, vUv + vec2(uTexel.x, 0.0)).a - texture2D(uMap, vUv - vec2(uTexel.x, 0.0)).a;
  float dy = texture2D(uMap, vUv + vec2(0.0, uTexel.y)).a - texture2D(uMap, vUv - vec2(0.0, uTexel.y)).a;
  vec3 smoothNormal = normalize(vNormal2);
  vec3 bumped = normalize(smoothNormal - uRelief * (dx * vTangent2 + dy * vBitangent2));
  float day = smoothstep(-0.12, 0.35, dot(smoothNormal, uSun));
  float light = max(dot(bumped, uSun), 0.0) * day;
  float rim = pow(1.0 - max(dot(smoothNormal, normalize(vView)), 0.0), 3.0);
  vec3 color = surface.rgb * (light * 1.25 + 0.006);
  color = mix(color, uAir * (day * 1.1), rim * uAirAmount);
  gl_FragColor = vec4(color, 1.0);
}`;

export const AIR_FRAGMENT = `
uniform vec3 uSun, uAir;
uniform float uAirAmount;
varying vec3 vNormal2, vView;
void main() {
  vec3 n = normalize(vNormal2);
  float edge = max(dot(-n, normalize(vView)), 0.0);
  float day = smoothstep(-0.35, 0.5, dot(n, uSun));
  gl_FragColor = vec4(uAir * pow(edge * 2.6, 2.6) * day * uAirAmount, 1.0);
}`;

export const RING_VERTEX = `
varying vec3 vLocal, vWorld;
void main() { vLocal = position; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

export const RING_FRAGMENT = `
uniform vec3 uSun, uCenter;
uniform float uRadius;
varying vec3 vLocal, vWorld;
${NOISE}
void main() {
  float r = length(vLocal.xy);
  float t = (r - 1.3) / 1.0;
  float lines = noise(vec3(r * 26.0, 1.0, 1.0)) * 0.55 + noise(vec3(r * 90.0, 4.0, 1.0)) * 0.45;
  float gap = smoothstep(0.012, 0.03, abs(t - 0.62));
  float alpha = smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.9, t) * gap * (0.25 + lines * 0.8);
  // The planet's shadow falls across the ring.
  vec3 toRing = vWorld - uCenter;
  float along = dot(toRing, uSun);
  float shade = along < 0.0 ? smoothstep(0.94, 1.04, length(toRing - along * uSun) / uRadius) : 1.0;
  gl_FragColor = vec4(mix(vec3(0.55, 0.45, 0.33), vec3(0.95, 0.87, 0.72), lines) * (0.05 + shade), alpha * 0.9);
}`;

// The last destination is a whole galaxy, seen at an angle.
export const GALAXY_FRAGMENT = `
varying vec3 vLocal;
uniform float uTime;
${NOISE}
void main() {
  vec2 p = vLocal.xy;
  float r = length(p);
  float angle = atan(p.y, p.x) - log(r + 0.04) * 2.6;
  float arms = pow(0.5 + 0.5 * cos(angle * 2.0), 2.2);
  vec3 q = vec3(p * 5.0, 2.0);
  float dust = fbm(q * 1.4), clumps = fbm(q * 3.0 + 8.0);
  float fade = smoothstep(1.0, 0.25, r);
  float disc = fade * (0.12 + arms * smoothstep(0.3, 0.75, dust) * 1.25);
  float core = exp(-r * 8.0) * 1.5 + exp(-r * 3.2) * 0.35;
  vec3 color = mix(vec3(0.42, 0.55, 0.95), vec3(0.95, 0.80, 0.68), smoothstep(0.5, 0.05, r)) * disc;
  color += vec3(0.95, 0.35, 0.48) * arms * smoothstep(0.58, 0.75, clumps) * fade * 0.7;
  color += vec3(1.0, 0.88, 0.70) * core;
  float cell = hash(vec3(floor(p * 240.0), 3.0));
  color += vec3(0.9, 0.95, 1.0) * pow(cell, 40.0) * (arms * 0.8 + 0.25) * fade;
  gl_FragColor = vec4(color, 1.0);
}`;

// Stars are drawn at the screen's own resolution, never stretched.
export const STAR_VERTEX = `
attribute float aSize, aPhase;
attribute vec3 aColor;
uniform float uTime, uPixels;
varying vec3 vColor;
varying float vSize;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  float twinkle = 0.86 + 0.14 * sin(uTime * (0.6 + aPhase * 1.6) + aPhase * 40.0);
  vSize = max(aSize * uPixels, 1.0);
  gl_PointSize = vSize > 3.0 * uPixels ? vSize * 4.0 : vSize + 1.0;
  vColor = aColor * twinkle * min(aSize * uPixels, 1.0);
  vSize = gl_PointSize;
}`;

export const STAR_FRAGMENT = `
uniform float uPixels;
varying vec3 vColor;
varying float vSize;
void main() {
  float d = length(gl_PointCoord - 0.5) * vSize;
  float glow = 0.0, radius = vSize * 0.5 - 0.5;
  if (vSize > 9.0 * uPixels) {
    radius = vSize * 0.115;
    glow = pow(max(1.0 - d / (vSize * 0.5), 0.0), 3.0) * 0.28;
  }
  float disc = 1.0 - smoothstep(radius - 0.5, radius + 0.5, d);
  gl_FragColor = vec4(vColor * (disc + glow), 1.0);
}`;

// Nearby stars wrap around as they pass, so the flight has no start or end.
export const NEAR_VERTEX = `
attribute float aEnd, aLight;
uniform float uTravel, uWarp;
varying float vLight;
void main() {
  float depth = mod(position.z + uTravel, 120.0);
  vec3 at = vec3(position.xy, depth - 120.0 - aEnd * (0.05 + uWarp * 26.0));
  gl_Position = projectionMatrix * viewMatrix * vec4(at + cameraPosition, 1.0);
  vLight = aLight * smoothstep(0.0, 25.0, depth) * smoothstep(120.0, 112.0, depth) * (1.0 - aEnd) * min(uWarp * 1.6, 1.0);
}`;

export const NEAR_FRAGMENT = `
varying float vLight;
void main() { gl_FragColor = vec4(vec3(0.80, 0.90, 1.0) * vLight, 1.0); }`;
