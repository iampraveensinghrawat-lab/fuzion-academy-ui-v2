'use client';

export type Keyframe = readonly [number, number];

export interface MonotoneTrack {
  eval: (t: number) => number;
}

/**
 * Monotone cubic (Fritsch–Carlson) interpolation with flat end tangents.
 * Guarantees zero overshoot and exact reversal when scrolling up.
 */
export function createMonotoneTrack(keys: readonly Keyframe[]): MonotoneTrack {
  const n = keys.length;
  if (n === 0) return { eval: () => 0 };
  if (n === 1) return { eval: () => keys[0][1] };

  const x = new Float64Array(n);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = keys[i][0];
    y[i] = keys[i][1];
  }

  const dx = new Float64Array(n - 1);
  const m = new Float64Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    dx[i] = Math.max(1e-9, x[i + 1] - x[i]);
    m[i] = (y[i + 1] - y[i]) / dx[i];
  }

  const tang = new Float64Array(n);
  tang[0] = 0;
  tang[n - 1] = 0;

  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) {
      tang[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      tang[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i]);
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(m[i]) < 1e-12) {
      tang[i] = 0;
      tang[i + 1] = 0;
    } else {
      const a = tang[i] / m[i];
      const b = tang[i + 1] / m[i];
      const s = a * a + b * b;
      if (s > 9) {
        const k = 3 / Math.sqrt(s);
        tang[i] = k * a * m[i];
        tang[i + 1] = k * b * m[i];
      }
    }
  }

  return {
    eval(t: number): number {
      if (t <= x[0]) return y[0];
      if (t >= x[n - 1]) return y[n - 1];
      let lo = 0;
      let hi = n - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (x[mid] <= t) lo = mid;
        else hi = mid;
      }
      const h = dx[lo];
      const u = (t - x[lo]) / h;
      const u2 = u * u;
      const u3 = u2 * u;
      const h00 = 2 * u3 - 3 * u2 + 1;
      const h10 = u3 - 2 * u2 + u;
      const h01 = -2 * u3 + 3 * u2;
      const h11 = u3 - u2;
      return h00 * y[lo] + h10 * h * tang[lo] + h01 * y[hi] + h11 * h * tang[hi];
    },
  };
}

const S_MAP: readonly number[] = [0, 2.5, 3.0, 10.5, 11.1, 18.0];
const TAU_MAP: readonly number[] = [3.2, 5.7, 7.0, 14.5, 15.7, 22.6];

export function scrollToTau(s: number): number {
  if (s <= S_MAP[0]) return TAU_MAP[0];
  const last = S_MAP.length - 1;
  if (s >= S_MAP[last]) return TAU_MAP[last];
  for (let i = 0; i < last; i++) {
    if (s <= S_MAP[i + 1]) {
      const f = (s - S_MAP[i]) / (S_MAP[i + 1] - S_MAP[i]);
      return TAU_MAP[i] + f * (TAU_MAP[i + 1] - TAU_MAP[i]);
    }
  }
  return TAU_MAP[last];
}

export function smoothStep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Shine Your Skill linear-space palette (channels squared per spec)
const STAGE_LIN: readonly [number, number, number] = [0.0026, 0.0044, 0.0138]; // #0d111e Obsidian Ink
const COL_HIGH_LIN: readonly [number, number, number] = [1.0, 0.892, 0.658]; // #fff1cf highlight
const COL_BODY_LIN: readonly [number, number, number] = [0.922, 0.384, 0.002]; // #f59e0b Luminous Amber
const COL_DEEP_LIN: readonly [number, number, number] = [0.365, 0.103, 0.0002]; // #9a5204 deep Solar Amber

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildSeeds(count: number, seedBase: number): Float32Array {
  const rng = mulberry32(seedBase);
  const data = new Float32Array(count * 8);
  for (let i = 0; i < count; i++) {
    const o = i * 8;
    data[o + 0] = rng();
    data[o + 1] = rng();
    data[o + 2] = rng();
    data[o + 3] = rng();
    data[o + 4] = rng();
    data[o + 5] = rng();
    data[o + 6] = rng();
    data[o + 7] = rng();
  }
  return data;
}

const SEGMENTS = 96;
const HERO_STRANDS = 300;
const BRUSH_STRANDS = 460;
const BEAM_STRANDS = 250;
const IRIS_STRANDS = 720;
const WALL_BEADS = 300;
const BOKEH_COUNT = 30;

// Story keyframe tracks (Fritsch-Carlson monotone cubic)
const TRACKS = {
  introLen: createMonotoneTrack([
    [0.0, 0.0],
    [0.2, 0.0],
    [0.4, 0.26],
    [0.6, 0.43],
    [1.0, 0.72],
    [1.5, 0.9],
    [2.1, 1.0],
  ]),
  introDens: createMonotoneTrack([
    [0.0, 0.3],
    [0.3, 0.3],
    [2.0, 1.0],
  ]),
  dolly: createMonotoneTrack([
    [3.2, 0.0],
    [3.6, 0.5],
    [4.0, 2.4],
    [4.4, 3.2],
    [5.4, 3.5],
    [7.0, 3.1],
    [9.2, 0.9],
    [10.5, 0.0],
  ]),
  yaw: createMonotoneTrack([
    [3.2, 0.0],
    [4.6, 0.18],
    [7.2, 0.12],
    [9.8, 0.0],
  ]),
  heroOriginY: createMonotoneTrack([
    [3.2, 0.0],
    [4.4, 0.25],
    [7.0, 0.22],
    [9.2, 0.05],
  ]),
  heroOriginX: createMonotoneTrack([
    [3.2, 1.0],
    [9.2, 1.0],
    [11.4, 1.48],
  ]),
  heroWave: createMonotoneTrack([
    [3.2, 0.012],
    [4.4, 0.23],
    [7.0, 0.18],
    [8.4, 0.05],
  ]),
  heroCurl: createMonotoneTrack([
    [3.2, 0.0],
    [4.4, 0.35],
    [7.0, 0.22],
    [8.5, 0.06],
  ]),
  heroWallX: createMonotoneTrack([
    [3.2, 0.47],
    [3.6, 0.48],
    [4.6, 0.53],
    [7.0, 0.55],
  ]),
  heroSpreadMul: createMonotoneTrack([
    [7.0, 1.0],
    [8.4, 0.38],
  ]),
  heroDensMul: createMonotoneTrack([
    [7.0, 1.0],
    [8.4, 0.3],
    [9.4, 0.22],
  ]),
  heroAlpha: createMonotoneTrack([
    [7.0, 1.0],
    [8.4, 0.75],
    [9.3, 0.55],
    [11.4, 0.0],
  ]),
  nodeLineReveal: createMonotoneTrack([
    [4.1, 0.0],
    [4.65, 1.0],
  ]),
  nodeAlpha: createMonotoneTrack([
    [4.35, 0.0],
    [4.65, 1.0],
    [6.9, 0.95],
    [8.6, 0.0],
  ]),
  brushReveal: createMonotoneTrack([
    [4.6, 0.0],
    [4.7, 0.2],
    [4.85, 0.38],
    [5.0, 0.52],
    [5.2, 0.68],
    [5.5, 0.86],
    [5.9, 1.0],
  ]),
  brushFocusOff: createMonotoneTrack([
    [4.6, 2.8],
    [7.0, 2.8],
    [8.0, 0.0],
  ]),
  brushWidth: createMonotoneTrack([
    [4.6, 2.6],
    [7.0, 2.6],
    [8.2, 1.8],
  ]),
  brushDroop: createMonotoneTrack([
    [4.6, 2.2],
    [7.0, 2.0],
    [7.6, 0.9],
    [8.2, 0.2],
    [9.2, 0.1],
  ]),
  brushSpread: createMonotoneTrack([
    [4.6, 1.0],
    [7.0, 1.1],
    [8.2, 1.8],
    [9.2, 2.2],
  ]),
  brushOriginX: createMonotoneTrack([
    [4.6, 0.6],
    [7.0, 0.6],
    [9.2, 1.08],
  ]),
  brushOriginY: createMonotoneTrack([
    [4.6, 0.5],
    [7.0, 0.5],
    [9.2, 0.18],
  ]),
  brushWallX: createMonotoneTrack([
    [8.5, 0.38],
    [9.1, 0.49],
    [9.25, 0.52],
    [9.8, 0.58],
    [10.5, 0.62],
    [11.5, 0.7],
  ]),
  brushAlpha: createMonotoneTrack([
    [4.55, 0.0],
    [4.75, 1.0],
    [10.6, 0.92],
    [11.9, 0.0],
  ]),
  beamReveal: createMonotoneTrack([
    [9.0, 0.0],
    [9.3, 0.2],
    [9.6, 0.45],
    [10.0, 0.8],
    [10.4, 1.0],
  ]),
  beamAnchorX: createMonotoneTrack([
    [9.0, 0.52],
    [9.8, 0.58],
    [10.5, 0.62],
    [11.2, 0.66],
    [12.0, 0.5],
  ]),
  beamRoll: createMonotoneTrack([
    [10.0, 0.0],
    [12.0, -0.35],
    [12.4, -0.52],
    [12.8, -0.7],
    [13.1, -1.15],
    [13.4, -1.8],
    [13.7, -2.62],
    [14.0, -3.1],
    [14.5, -Math.PI],
  ]),
  beamHourglass: createMonotoneTrack([
    [11.9, 0.0],
    [13.1, 0.45],
    [14.2, 1.0],
  ]),
  beamTwist: createMonotoneTrack([
    [12.2, 0.6],
    [14.5, 2.75],
  ]),
  beamRingR: createMonotoneTrack([
    [12.0, 0.62],
    [13.8, 1.0],
    [14.8, 1.35],
    [15.65, 1.28],
    [16.3, 0.03],
  ]),
  beamFocusOff: createMonotoneTrack([
    [12.6, 0.0],
    [13.35, 9.0],
    [14.05, 0.0],
  ]),
  beamWidth: createMonotoneTrack([
    [9.0, 1.9],
    [12.6, 2.4],
    [13.6, 3.4],
    [14.5, 2.75],
    [16.2, 3.1],
  ]),
  beamTubeMix: createMonotoneTrack([
    [15.85, 0.0],
    [16.45, 1.0],
  ]),
  beamTubeScale: createMonotoneTrack([
    [16.0, 0.7],
    [16.5, 0.82],
    [16.9, 0.98],
    [17.3, 1.08],
    [17.65, 1.22],
    [18.0, 1.5],
    [18.4, 1.9],
  ]),
  beamTubeZ: createMonotoneTrack([
    [16.0, 0.0],
    [16.5, 0.6],
    [16.9, 0.9],
    [17.3, 1.4],
    [17.85, 3.0],
    [18.4, 4.4],
  ]),
  beamTubeX: createMonotoneTrack([
    [16.0, 0.0],
    [18.4, 0.7],
  ]),
  beamTubeTilt: createMonotoneTrack([
    [16.0, 0.0],
    [18.4, 0.9],
  ]),
  beamAlpha: createMonotoneTrack([
    [8.95, 0.0],
    [9.2, 1.0],
    [18.1, 1.0],
    [18.6, 0.0],
  ]),
  irisInner: createMonotoneTrack([
    [18.6, 0.03],
    [18.8, 0.04],
    [19.2, 0.09],
    [19.6, 0.16],
    [20.2, 0.32],
    [22.6, 0.38],
  ]),
  irisOuter: createMonotoneTrack([
    [18.6, 0.05],
    [18.8, 0.09],
    [19.2, 0.19],
    [19.6, 0.45],
    [20.2, 0.95],
    [22.6, 1.05],
  ]),
  irisTilt: createMonotoneTrack([
    [18.6, 0.8],
    [20.2, 0.5],
  ]),
  irisY: createMonotoneTrack([
    [18.6, 0.5],
    [20.2, 0.4],
    [22.6, 0.35],
  ]),
  irisAlpha: createMonotoneTrack([
    [18.52, 0.0],
    [18.85, 1.0],
    [22.6, 0.72],
  ]),
};

const FULLSCREEN_VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = pos;
  gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
}`;

const BLUR_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uDir;
void main() {
  vec3 c = texture(uTex, vUv).rgb * 0.227027;
  c += texture(uTex, vUv + uDir * 1.384615).rgb * 0.316216;
  c += texture(uTex, vUv - uDir * 1.384615).rgb * 0.316216;
  c += texture(uTex, vUv + uDir * 3.230769).rgb * 0.070270;
  c += texture(uTex, vUv - uDir * 3.230769).rgb * 0.070270;
  outColor = vec4(c, 1.0);
}`;

const COMPOSITE_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSharp;
uniform sampler2D uBlur1;
uniform sampler2D uBlur2;
uniform vec3 uStage;
void main() {
  vec3 c = texture(uSharp, vUv).rgb
         + texture(uBlur1, vUv).rgb * 0.26
         + texture(uBlur2, vUv).rgb * 0.34;
  vec3 mapped = 1.0 - exp(-max(c, vec3(0.0)) * 0.95);
  vec3 linear = uStage + mapped * (1.0 - uStage);
  vec3 srgb = pow(clamp(linear, 0.0, 1.0), vec3(1.0 / 2.2));
  outColor = vec4(srgb, 1.0);
}`;

const FAN_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aQuad;
layout(location = 1) in vec4 aSeed1;
layout(location = 2) in vec4 aSeed2;

uniform vec2 uRes;
uniform float uDpr;
uniform float uHalfW;
uniform float uHalfH;
uniform float uTime;
uniform float uWidth;
uniform float uFocus;
uniform float uDof;
uniform float uDolly;
uniform float uYaw;
uniform vec2 uOrigin;
uniform float uLength;
uniform float uSpread;
uniform float uReveal;
uniform float uDensity;
uniform float uWaveAmp;
uniform float uCurl;
uniform float uDroop;
uniform float uWallX;
uniform float uWallDim;
uniform float uAlpha;
uniform float uStemLen;
uniform float uPortrait;
uniform float uMode; // 0 = hero fan, 1 = brush

out float vSide;
out float vAlong;
out float vAlpha;
out float vHue;

vec3 rotY(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}

vec3 evalFanPoint(float uNorm, out float sOut) {
  float s = uNorm * uReveal * uLength;
  sOut = s;

  float rawA = aSeed1.x * 2.0 - 1.0;
  float layered = (floor(aSeed1.x * 7.0) / 6.0) * 2.0 - 1.0;
  float dist = mix(rawA, layered, uMode > 0.5 ? 0.3 : 0.55);
  float edgeBias = sign(dist) * pow(abs(dist), 0.78);
  float targetTheta = edgeBias * uSpread;

  float s0 = mix(0.26, 0.72, aSeed1.y);
  float blendLate = aSeed1.z;
  float freq = mix(1.6, 3.6, aSeed2.x);
  float phase = aSeed2.y * 6.2831853;
  float speed = mix(0.55, 1.35, aSeed2.z);
  float waveBase = mix(0.06, 0.2, aSeed2.w) * uWaveAmp;
  float curlAmt = (aSeed1.w - 0.5) * 2.0 * (1.0 - aSeed2.z) * targetTheta * 0.55 * uCurl;
  float az = (aSeed2.y - 0.5) * 1.4;
  float nearCam = step(0.965, aSeed1.w);

  float stemPart = uStemLen;
  float startX = (uOrigin.x - 0.5) * 2.0 * uHalfW;
  float startY = (0.5 - uOrigin.y) * 2.0 * uHalfH;

  if (uMode > 0.5) {
    // Trumpet brush shares stem up to the glowing node
    float stemSpan = min(s, stemPart);
    vec3 p = vec3(startX + (0.42 * stemSpan * (1.0 - stemPart)), startY, 0.0);
    if (s <= stemPart) {
      float fStem = s / max(stemPart, 0.001);
      return vec3(mix((1.05 - 0.5) * 2.0 * uHalfW, startX, fStem), startY, 0.0);
    }
    s -= stemPart;
  }

  vec3 pos = vec3(startX, startY, 0.0);
  int steps = 20;
  float ds = s / float(steps);

  for (int i = 0; i < 20; i++) {
    float frac = (float(i) + 0.5) / float(steps);
    float sc = frac * s;
    float trumpet = 1.0 - exp(-sc / s0);
    float late = 1.0 - exp(-(sc / s0) * (sc / s0));
    float bend = mix(trumpet, late, blendLate);
    float waveFade = smoothstep(0.0, 0.35, frac);
    float wave = sin(sc * freq + phase - uTime * speed * 1.4) * waveBase * waveFade;
    float droopTerm = -uDroop * pow(sc / max(uLength, 0.2), 1.35);
    float heading = targetTheta * bend + curlAmt * frac + wave + droopTerm;
    heading = max(heading, -1.62);

    float dx = -cos(heading);
    float dy = sin(heading);
    float dz = sin(az) * 0.42 * (1.0 + nearCam * 1.6) * sin(frac * 1.8);
    pos += vec3(dx, dy, dz) * ds;
  }

  return pos;
}

vec4 projectWorld(vec3 wp, out float wDepth) {
  vec3 camP = wp - vec3(0.0, 0.0, 6.0 - uDolly);
  camP = rotY(camP, -uYaw);
  wDepth = max(0.25, -camP.z);
  float f = 1.0 / tan(radians(15.0));
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 ndc = vec2(camP.x * f / (aspect * wDepth), camP.y * f / wDepth);
  return vec4(ndc, 0.0, 1.0);
}

void main() {
  float idxNorm = float(gl_InstanceID) / max(1.0, float(${HERO_STRANDS}));
  if (uMode > 0.5) idxNorm = float(gl_InstanceID) / max(1.0, float(${BRUSH_STRANDS}));
  float visible = step(aSeed1.z, uDensity);
  float uNorm = aQuad.x;
  float side = aQuad.y;

  float sCurr = 0.0;
  float sPrev = 0.0;
  float sNext = 0.0;
  vec3 pCurr = evalFanPoint(uNorm, sCurr);
  vec3 pPrev = evalFanPoint(max(0.0, uNorm - 0.015), sPrev);
  vec3 pNext = evalFanPoint(min(1.0, uNorm + 0.015), sNext);

  float wC, wP, wN;
  vec4 cCurr = projectWorld(pCurr, wC);
  vec4 cPrev = projectWorld(pPrev, wP);
  vec4 cNext = projectWorld(pNext, wN);

  vec2 scrC = (cCurr.xy * 0.5 + 0.5) * uRes;
  vec2 scrP = (cPrev.xy * 0.5 + 0.5) * uRes;
  vec2 scrN = (cNext.xy * 0.5 + 0.5) * uRes;
  vec2 tanV = scrN - scrP;
  float tLen = length(tanV);
  vec2 normal = tLen > 1e-4 ? vec2(-tanV.y, tanV.x) / tLen : vec2(0.0, 1.0);

  float dofBlur = abs(wC - uFocus) * uDof;
  float baseW = uWidth * uDpr * (6.0 / wC) * (0.55 + 0.9 * aSeed2.x);
  float finalW = baseW + dofBlur * uDpr;
  float dofAtten = baseW / max(0.5, finalW);

  vec2 offsetPx = normal * side * finalW * 0.5;
  vec2 finalNdc = cCurr.xy + (offsetPx / max(vec2(1.0), uRes)) * 2.0;
  gl_Position = vec4(finalNdc, 0.0, visible > 0.5 ? 1.0 : 0.0);

  float screenX = finalNdc.x * 0.5 + 0.5;
  float ragged = (aSeed2.y - 0.5) * 0.035;
  float behindWall = smoothstep(uWallX + ragged - 0.055, uWallX + ragged + 0.04, screenX);
  float wallFactor = mix(1.0, mix(0.28, 1.0, behindWall), uWallDim);

  float tipFade = 1.0 - smoothstep(0.92, 1.0, uNorm);
  float originFade = smoothstep(0.0, 0.04, uNorm);
  float brightRand = mix(0.45, 1.35, aSeed2.z);

  vSide = side;
  vAlong = uNorm;
  vHue = clamp(uNorm * 0.85 + abs(aSeed1.x - 0.5) * 0.45, 0.0, 1.0);
  vAlpha = visible * uAlpha * tipFade * originFade * wallFactor * dofAtten * brightRand * (uPortrait > 0.5 ? 0.9 : 1.0);
  if (idxNorm > 1.01) vAlpha = 0.0;
}`;

const STRAND_FRAG = `#version 300 es
precision highp float;
in float vSide;
in float vAlong;
in float vAlpha;
in float vHue;
out vec4 outColor;

uniform vec3 uColHigh;
uniform vec3 uColBody;
uniform vec3 uColDeep;

void main() {
  float x = vSide;
  float body = exp(-x * x * 2.4);
  float core = exp(-x * x * 14.0);
  vec3 col = mix(uColHigh, uColBody, smoothstep(0.05, 0.48, vHue));
  col = mix(col, uColDeep, smoothstep(0.48, 1.0, vHue));
  col = mix(col, uColHigh, core * 0.72);
  float energy = (body * 0.24 + core * 0.38) * vAlpha;
  outColor = vec4(col * energy, 1.0);
}`;

const BEAM_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aQuad;
layout(location = 1) in vec4 aSeed1;
layout(location = 2) in vec4 aSeed2;

uniform vec2 uRes;
uniform float uDpr;
uniform float uHalfW;
uniform float uHalfH;
uniform float uTime;
uniform float uWidth;
uniform float uFocus;
uniform float uDof;
uniform float uAnchorX;
uniform float uReveal;
uniform float uRoll;
uniform float uHourglass;
uniform float uTwist;
uniform float uRingR;
uniform float uTubeMix;
uniform float uTubeScale;
uniform float uTubeZ;
uniform float uTubeX;
uniform float uTubeTilt;
uniform float uAlpha;
uniform float uPortrait;

out float vSide;
out float vAlong;
out float vAlpha;
out float vHue;

const vec2 TUBE_PTS[16] = vec2[16](
  vec2(-1.35, -0.68),
  vec2(-1.05, -0.45),
  vec2(-0.72, -0.14),
  vec2(-0.48,  0.22),
  vec2(-0.22,  0.50),
  vec2( 0.08,  0.60),
  vec2( 0.36,  0.48),
  vec2( 0.48,  0.18),
  vec2( 0.36, -0.14),
  vec2( 0.06, -0.26),
  vec2(-0.24, -0.14),
  vec2(-0.34,  0.18),
  vec2(-0.14,  0.48),
  vec2( 0.28,  0.42),
  vec2( 0.78,  0.12),
  vec2( 1.38, -0.22)
);

vec3 catmullRom(float t) {
  float f = clamp(t, 0.0, 0.9999) * 15.0;
  int i = int(floor(f));
  float u = f - float(i);
  int i0 = max(0, i - 1);
  int i1 = i;
  int i2 = min(15, i + 1);
  int i3 = min(15, i + 2);
  vec2 p0 = TUBE_PTS[i0];
  vec2 p1 = TUBE_PTS[i1];
  vec2 p2 = TUBE_PTS[i2];
  vec2 p3 = TUBE_PTS[i3];
  float u2 = u * u;
  float u3 = u2 * u;
  vec2 xy = 0.5 * (
    (2.0 * p1) +
    (-p0 + p2) * u +
    (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * u2 +
    (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * u3
  );
  float z = sin(t * 6.2831853) * 0.42;
  return vec3(xy, z);
}

vec3 rotX(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
}
vec3 rotZ(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
}

vec3 evalBeamPoint(float uNorm, out float satinMul) {
  float scaleP = uPortrait > 0.5 ? 0.66 : 1.0;
  float uRev = uNorm * uReveal;

  // 72 evenly ordered angles for clean woven hourglass pinch
  float rawAng = aSeed1.x * 6.2831853;
  float snapAng = (floor(aSeed1.x * 72.0) / 72.0) * 6.2831853;
  float ang = mix(rawAng, snapAng, uHourglass);
  float radRand = mix(0.65, 1.12, aSeed1.y);

  // Mode A: long tapered horn starting at W2 anchor
  float hornX = (uAnchorX - 0.5) * 2.0 * uHalfW - uRev * (uHalfW * 1.45);
  float hornR = mix(0.04, 0.4, smoothstep(0.0, 0.42, uRev));
  hornR = mix(hornR, 0.09, smoothstep(0.42, 1.0, uRev));
  float wave = sin(uRev * 8.0 + aSeed2.y * 6.2831853 - uTime * 1.2) * 0.03 * uRev;
  vec3 hornP = vec3(
    hornX,
    sin(ang) * hornR * radRand + wave,
    cos(ang) * hornR * radRand
  ) * scaleP;
  hornP = rotZ(hornP, uRoll);

  // Mode B: ruled hourglass between two twisted rings
  float hSpan = mix(-1.0, 1.0, uNorm);
  float angA = ang;
  float angB = ang + uTwist;
  vec3 ringA = vec3(uRingR * cos(angA), -1.05 * scaleP, uRingR * sin(angA));
  vec3 ringB = vec3(uRingR * cos(angB),  1.05 * scaleP, uRingR * sin(angB));
  vec3 hgP = mix(ringA, ringB, uNorm) * scaleP;
  hgP = rotZ(hgP, uRoll + 3.14159265);
  hgP = rotX(hgP, 0.22);
  // keep slight vertical breathing
  hgP.y += sin(uTime * 0.9 + ang) * 0.015 * abs(hSpan);

  vec3 pos = mix(hornP, hgP, uHourglass);

  // Mode C: 16-point looping Catmull-Rom satin tube flying past camera
  float tubeR = 0.05 * mix(0.25, 1.0, aSeed1.z) * scaleP;
  vec3 cPos = catmullRom(uNorm) * uTubeScale * scaleP;
  vec3 cNext = catmullRom(min(1.0, uNorm + 0.01)) * uTubeScale * scaleP;
  vec3 tDir = normalize(cNext - cPos);
  vec3 sideA = normalize(cross(tDir, vec3(0.0, 0.0, 1.0)) + vec3(0.0, 0.001, 0.0));
  vec3 sideB = normalize(cross(tDir, sideA));
  float ph = aSeed1.x * 6.2831853 + uNorm * 10.0 - uTime * 0.7;
  vec3 tubeP = cPos + (sideA * cos(ph) + sideB * sin(ph)) * tubeR;
  tubeP = rotX(tubeP, uTubeTilt);
  tubeP.x -= uTubeX;
  tubeP.z += uTubeZ;

  // Satin shading: bright center, dark rim edges
  float rim = abs(cos(ph));
  satinMul = mix(1.0, mix(0.12, 1.5, rim * rim), uTubeMix);

  return mix(pos, tubeP, uTubeMix);
}

vec4 projectWorld(vec3 wp, out float wDepth) {
  vec3 camP = wp - vec3(0.0, 0.0, 6.0);
  wDepth = max(0.2, -camP.z);
  float f = 1.0 / tan(radians(15.0));
  float aspect = uRes.x / max(1.0, uRes.y);
  return vec4(camP.x * f / (aspect * wDepth), camP.y * f / wDepth, 0.0, 1.0);
}

void main() {
  float uNorm = aQuad.x;
  float side = aQuad.y;
  float satinC = 1.0, satinTmp = 1.0;
  vec3 pC = evalBeamPoint(uNorm, satinC);
  vec3 pP = evalBeamPoint(max(0.0, uNorm - 0.012), satinTmp);
  vec3 pN = evalBeamPoint(min(1.0, uNorm + 0.012), satinTmp);

  float wC, wP, wN;
  vec4 cC = projectWorld(pC, wC);
  vec4 cP = projectWorld(pP, wP);
  vec4 cN = projectWorld(pN, wN);

  vec2 scrC = (cC.xy * 0.5 + 0.5) * uRes;
  vec2 scrP = (cP.xy * 0.5 + 0.5) * uRes;
  vec2 scrN = (cN.xy * 0.5 + 0.5) * uRes;
  vec2 tanV = scrN - scrP;
  float tLen = length(tanV);
  vec2 normal = tLen > 1e-4 ? vec2(-tanV.y, tanV.x) / tLen : vec2(0.0, 1.0);

  float dofBlur = abs(wC - uFocus) * uDof;
  float baseW = uWidth * uDpr * (6.0 / wC) * (0.55 + 0.8 * aSeed2.x) * mix(1.0, 0.8, uHourglass);
  float finalW = min(22.0 * uDpr, baseW + dofBlur * uDpr);
  float dofAtten = baseW / max(0.5, finalW);

  vec2 offsetPx = normal * side * finalW * 0.5;
  gl_Position = vec4(cC.xy + (offsetPx / max(vec2(1.0), uRes)) * 2.0, 0.0, 1.0);

  float endFade = smoothstep(0.0, 0.05, uNorm) * (1.0 - smoothstep(0.95, 1.0, uNorm));
  vSide = side;
  vAlong = uNorm;
  vHue = clamp(mix(uNorm, abs(uNorm - 0.5) * 2.0, uHourglass) * 0.9, 0.0, 1.0);
  vAlpha = uAlpha * endFade * dofAtten * satinC * mix(0.65, 1.35, aSeed2.z);
}`;

const IRIS_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aQuad;
layout(location = 1) in vec4 aSeed1;
layout(location = 2) in vec4 aSeed2;

uniform vec2 uRes;
uniform float uDpr;
uniform float uTime;
uniform float uInner;
uniform float uOuter;
uniform float uTilt;
uniform float uY;
uniform float uAlpha;
uniform float uPortrait;

out float vSide;
out float vAlong;
out float vAlpha;
out float vHue;

vec3 rotX(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
}

void main() {
  float uNorm = aQuad.x;
  float side = aQuad.y;
  float scaleP = uPortrait > 0.5 ? 0.68 : 1.0;

  float baseAng = (float(gl_InstanceID) / float(${IRIS_STRANDS})) * 6.2831853;
  float ang = baseAng + (aSeed1.x - 0.5) * 0.03 + sin(uTime * 0.35 + aSeed1.y * 6.283) * 0.015;
  float rJitter = mix(0.86, 1.1, aSeed1.z);
  float r = mix(uInner, uOuter * rJitter, uNorm) * scaleP;
  float coneZ = mix(0.18, -0.35, uNorm) * scaleP;

  vec3 pC = vec3(cos(ang) * r, sin(ang) * r, coneZ);
  pC = rotX(pC, uTilt);
  pC.y += (0.5 - uY) * 2.1 * scaleP;

  vec3 camP = pC - vec3(0.0, 0.0, 6.0);
  float wC = max(0.25, -camP.z);
  float f = 1.0 / tan(radians(15.0));
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 ndc = vec2(camP.x * f / (aspect * wC), camP.y * f / wC);

  vec2 radialDir = normalize(vec2(cos(ang), sin(ang)));
  vec2 normal = vec2(-radialDir.y, radialDir.x);
  float wPx = mix(2.2, 1.1, uNorm) * uDpr * (0.65 + 0.7 * aSeed2.x);
  vec2 offsetPx = normal * side * wPx * 0.5;

  gl_Position = vec4(ndc + (offsetPx / max(vec2(1.0), uRes)) * 2.0, 0.0, 1.0);
  float falloff = mix(1.1, 0.65, uNorm) * smoothstep(0.0, 0.08, uNorm) * (1.0 - smoothstep(0.88, 1.0, uNorm));
  vSide = side;
  vAlong = uNorm;
  vHue = clamp(uNorm * 0.92, 0.0, 1.0);
  vAlpha = uAlpha * falloff * mix(0.38, 1.05, aSeed2.z);
}`;

const SPRITE_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aSeed1;
layout(location = 1) in vec4 aSeed2;

uniform vec2 uRes;
uniform float uDpr;
uniform float uTime;
uniform float uWallX;
uniform float uAlpha;
uniform float uMode; // 0 = wall beads, 1 = bokeh, 2 = node glow
uniform vec2 uNodePos;
uniform float uScrollNorm;
uniform float uPortrait;

out float vAlpha;
out float vSoft;

void main() {
  if (uMode > 1.5) {
    // Single glowing node where stem meets wall
    vec2 ndc = vec2(uNodePos.x * 2.0 - 1.0, (1.0 - uNodePos.y) * 2.0 - 1.0);
    gl_Position = vec4(ndc, 0.0, 1.0);
    gl_PointSize = (uPortrait > 0.5 ? 72.0 : 108.0) * uDpr;
    vAlpha = uAlpha;
    vSoft = 1.0;
    return;
  }

  if (uMode > 0.5) {
    // 30 soft drifting gold bokeh discs
    float speed = mix(0.008, 0.022, aSeed2.x);
    float x = fract(aSeed1.x - uTime * speed + uScrollNorm * mix(0.04, 0.25, aSeed1.z));
    float y = fract(aSeed1.y + sin(uTime * 0.28 + aSeed2.y * 6.2831853) * 0.035);
    vec2 ndc = vec2(x * 2.0 - 1.0, (1.0 - y) * 2.0 - 1.0);
    gl_Position = vec4(ndc, 0.0, 1.0);
    float sizePx = (10.0 + aSeed1.w * aSeed1.w * 145.0) * (uPortrait > 0.5 ? 0.65 : 1.0);
    gl_PointSize = sizePx * uDpr;
    vAlpha = uAlpha * 0.34 * mix(0.5, 1.0, aSeed2.z);
    vSoft = 1.0;
    return;
  }

  // Particle wall beads sitting along ragged wall edge
  float isBig = step(0.93, aSeed1.w);
  float ragged = (aSeed2.y - 0.5) * 0.035 - 0.008;
  float jitterX = (aSeed2.z - 0.5) * 0.028;
  float x = uWallX + ragged + jitterX;
  float spreadY = mix(0.14, 0.88, aSeed1.x) + sin(uTime * 0.8 + aSeed2.w * 6.2831853) * 0.012;
  vec2 ndc = vec2(x * 2.0 - 1.0, (1.0 - spreadY) * 2.0 - 1.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  float baseSize = (3.0 + aSeed1.y * aSeed1.y * 10.0) * (uPortrait > 0.5 ? 0.8 : 1.0);
  float sizePx = isBig > 0.5 ? min(105.0, baseSize * 6.5) : min(13.0, baseSize);
  gl_PointSize = sizePx * uDpr;
  float twinkle = 0.72 + 0.28 * sin(uTime * mix(1.4, 3.6, aSeed2.x) + aSeed1.z * 6.283);
  vAlpha = uAlpha * twinkle * mix(0.7, 1.8, aSeed2.w) * (isBig > 0.5 ? 0.14 : 0.65);
  vSoft = isBig > 0.5 ? 1.0 : 0.0;
}`;

const SPRITE_FRAG = `#version 300 es
precision highp float;
in float vAlpha;
in float vSoft;
out vec4 outColor;
uniform vec3 uColHigh;
uniform vec3 uColBody;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  float core = exp(-r2 * mix(9.0, 2.8, vSoft));
  float halo = pow(max(0.0, 1.0 - r2), 2.2) * 0.45;
  vec3 col = mix(uColBody, uColHigh, exp(-r2 * 6.0) * 0.8);
  outColor = vec4(col * (core + halo) * vAlpha, 1.0);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type);
  if (!s) throw new Error('Unable to create shader');
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s) || 'Shader compile error';
    gl.deleteShader(s);
    throw new Error(log);
  }
  return s;
}

function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const p = gl.createProgram();
  if (!p) throw new Error('Unable to create program');
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(p) || 'Program link error';
    gl.deleteProgram(p);
    throw new Error(log);
  }
  return p;
}

interface FboTarget {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

export interface EnergyFibresEngine {
  resize: (width: number, height: number, dpr: number) => void;
  render: (tau: number, introTime: number, scrollNorm: number, elapsed: number) => void;
  dispose: () => void;
}

export function createEnergyFibresEngine(canvas: HTMLCanvasElement): EnergyFibresEngine | null {
  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }
  if (!gl) return null;

  const hasFloat = Boolean(gl.getExtension('EXT_color_buffer_float'));
  const texInternal = hasFloat ? gl.RGBA16F : gl.RGBA8;
  const texType = hasFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

  let progFan: WebGLProgram;
  let progBeam: WebGLProgram;
  let progIris: WebGLProgram;
  let progSprite: WebGLProgram;
  let progBlur: WebGLProgram;
  let progComp: WebGLProgram;

  try {
    progFan = linkProgram(gl, FAN_VERT, STRAND_FRAG);
    progBeam = linkProgram(gl, BEAM_VERT, STRAND_FRAG);
    progIris = linkProgram(gl, IRIS_VERT, STRAND_FRAG);
    progSprite = linkProgram(gl, SPRITE_VERT, SPRITE_FRAG);
    progBlur = linkProgram(gl, FULLSCREEN_VERT, BLUR_FRAG);
    progComp = linkProgram(gl, FULLSCREEN_VERT, COMPOSITE_FRAG);
  } catch (err) {
    console.warn('[EnergyFibres] Shader initialization failed:', err);
    return null;
  }

  // Shared ribbon strip (SEGMENTS + 1 pairs)
  const stripVerts = new Float32Array((SEGMENTS + 1) * 4);
  for (let i = 0; i <= SEGMENTS; i++) {
    const u = i / SEGMENTS;
    const o = i * 4;
    stripVerts[o + 0] = u;
    stripVerts[o + 1] = -1;
    stripVerts[o + 2] = u;
    stripVerts[o + 3] = 1;
  }
  const stripBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, stripBuf);
  gl.bufferData(gl.ARRAY_BUFFER, stripVerts, gl.STATIC_DRAW);

  const makeInstancedVao = (seedData: Float32Array): WebGLVertexArrayObject => {
    const vao = gl!.createVertexArray()!;
    gl!.bindVertexArray(vao);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, stripBuf);
    gl!.enableVertexAttribArray(0);
    gl!.vertexAttribPointer(0, 2, gl!.FLOAT, false, 8, 0);

    const sBuf = gl!.createBuffer();
    gl!.bindBuffer(gl!.ARRAY_BUFFER, sBuf);
    gl!.bufferData(gl!.ARRAY_BUFFER, seedData, gl!.STATIC_DRAW);

    gl!.enableVertexAttribArray(1);
    gl!.vertexAttribPointer(1, 4, gl!.FLOAT, false, 32, 0);
    gl!.vertexAttribDivisor(1, 1);

    gl!.enableVertexAttribArray(2);
    gl!.vertexAttribPointer(2, 4, gl!.FLOAT, false, 32, 16);
    gl!.vertexAttribDivisor(2, 1);

    gl!.bindVertexArray(null);
    return vao;
  };

  const makeSpriteVao = (seedData: Float32Array): WebGLVertexArrayObject => {
    const vao = gl!.createVertexArray()!;
    gl!.bindVertexArray(vao);
    const sBuf = gl!.createBuffer();
    gl!.bindBuffer(gl!.ARRAY_BUFFER, sBuf);
    gl!.bufferData(gl!.ARRAY_BUFFER, seedData, gl!.STATIC_DRAW);
    gl!.enableVertexAttribArray(0);
    gl!.vertexAttribPointer(0, 4, gl!.FLOAT, false, 32, 0);
    gl!.enableVertexAttribArray(1);
    gl!.vertexAttribPointer(1, 4, gl!.FLOAT, false, 32, 16);
    gl!.bindVertexArray(null);
    return vao;
  };

  const vaoHero = makeInstancedVao(buildSeeds(HERO_STRANDS, 101));
  const vaoBrush = makeInstancedVao(buildSeeds(BRUSH_STRANDS, 202));
  const vaoBeam = makeInstancedVao(buildSeeds(BEAM_STRANDS, 303));
  const vaoIris = makeInstancedVao(buildSeeds(IRIS_STRANDS, 404));
  const vaoBeads = makeSpriteVao(buildSeeds(WALL_BEADS, 505));
  const vaoBokeh = makeSpriteVao(buildSeeds(BOKEH_COUNT, 606));
  const vaoNode = makeSpriteVao(new Float32Array(8));
  const vaoQuad = gl.createVertexArray()!;

  const makeFbo = (w: number, h: number): FboTarget => {
    const rw = Math.max(1, Math.floor(w));
    const rh = Math.max(1, Math.floor(h));
    const tex = gl!.createTexture()!;
    gl!.bindTexture(gl!.TEXTURE_2D, tex);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, texInternal, rw, rh, 0, gl!.RGBA, texType, null);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
    const fbo = gl!.createFramebuffer()!;
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, fbo);
    gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, tex, 0);
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
    return { fbo, tex, w: rw, h: rh };
  };

  let curW = 1;
  let curH = 1;
  let curDpr = 1;
  let fboSharp: FboTarget = makeFbo(2, 2);
  let fboQ1: FboTarget = makeFbo(2, 2);
  let fboQ2: FboTarget = makeFbo(2, 2);
  let fboE1: FboTarget = makeFbo(2, 2);
  let fboE2: FboTarget = makeFbo(2, 2);

  const destroyFbo = (t: FboTarget) => {
    gl?.deleteFramebuffer(t.fbo);
    gl?.deleteTexture(t.tex);
  };

  const resize = (width: number, height: number, dpr: number) => {
    if (!gl) return;
    curDpr = Math.min(1.6, Math.max(1, dpr));
    curW = Math.max(1, Math.floor(width * curDpr));
    curH = Math.max(1, Math.floor(height * curDpr));
    canvas.width = curW;
    canvas.height = curH;

    destroyFbo(fboSharp);
    destroyFbo(fboQ1);
    destroyFbo(fboQ2);
    destroyFbo(fboE1);
    destroyFbo(fboE2);

    fboSharp = makeFbo(curW, curH);
    fboQ1 = makeFbo(curW / 4, curH / 4);
    fboQ2 = makeFbo(curW / 4, curH / 4);
    fboE1 = makeFbo(curW / 8, curH / 8);
    fboE2 = makeFbo(curW / 8, curH / 8);
  };

  const setColorUniforms = (p: WebGLProgram) => {
    gl!.uniform3f(gl!.getUniformLocation(p, 'uColHigh'), COL_HIGH_LIN[0], COL_HIGH_LIN[1], COL_HIGH_LIN[2]);
    gl!.uniform3f(gl!.getUniformLocation(p, 'uColBody'), COL_BODY_LIN[0], COL_BODY_LIN[1], COL_BODY_LIN[2]);
    const locDeep = gl!.getUniformLocation(p, 'uColDeep');
    if (locDeep) gl!.uniform3f(locDeep, COL_DEEP_LIN[0], COL_DEEP_LIN[1], COL_DEEP_LIN[2]);
  };

  const runBlur = (src: FboTarget, tmp: FboTarget, dst: FboTarget) => {
    gl!.useProgram(progBlur);
    gl!.bindVertexArray(vaoQuad);
    gl!.uniform1i(gl!.getUniformLocation(progBlur, 'uTex'), 0);
    gl!.activeTexture(gl!.TEXTURE0);

    // 2 separable passes for silky soft bloom
    let curSrc = src;
    for (let pass = 0; pass < 2; pass++) {
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, tmp.fbo);
      gl!.viewport(0, 0, tmp.w, tmp.h);
      gl!.bindTexture(gl!.TEXTURE_2D, curSrc.tex);
      gl!.uniform2f(gl!.getUniformLocation(progBlur, 'uDir'), 1.0 / curSrc.w, 0.0);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);

      gl!.bindFramebuffer(gl!.FRAMEBUFFER, dst.fbo);
      gl!.viewport(0, 0, dst.w, dst.h);
      gl!.bindTexture(gl!.TEXTURE_2D, tmp.tex);
      gl!.uniform2f(gl!.getUniformLocation(progBlur, 'uDir'), 0.0, 1.0 / tmp.h);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      curSrc = dst;
    }
  };

  const render = (tau: number, introTime: number, scrollNorm: number, elapsed: number) => {
    if (!gl) return;
    const isPortrait = curW / Math.max(1, curH) < 1.0 || curW / curDpr <= 820;
    const portraitFlag = isPortrait ? 1.0 : 0.0;
    const aspect = curW / Math.max(1, curH);
    const halfH = 6.0 * Math.tan((15 * Math.PI) / 180);
    const halfW = halfH * aspect;

    gl.bindFramebuffer(gl.FRAMEBUFFER, fboSharp.fbo);
    gl.viewport(0, 0, fboSharp.w, fboSharp.h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    const dolly = TRACKS.dolly.eval(tau);
    const yaw = TRACKS.yaw.eval(tau);
    const heroWallX = TRACKS.heroWallX.eval(tau);
    const introLen = TRACKS.introLen.eval(introTime);
    const introDens = TRACKS.introDens.eval(introTime);
    const wallDimIntro = smoothStep(1.9, 3.0, introTime);

    // 1. HERO FAN
    const heroAlpha = TRACKS.heroAlpha.eval(tau);
    if (heroAlpha > 0.01) {
      gl.useProgram(progFan);
      setColorUniforms(progFan);
      gl.uniform2f(gl.getUniformLocation(progFan, 'uRes'), curW, curH);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uDpr'), curDpr);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uHalfW'), halfW);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uHalfH'), halfH);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uTime'), elapsed);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uWidth'), 1.85);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uFocus'), 6.0 - dolly * 0.9);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uDof'), 1.65);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uDolly'), dolly);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uYaw'), yaw);
      gl.uniform2f(
        gl.getUniformLocation(progFan, 'uOrigin'),
        TRACKS.heroOriginX.eval(tau),
        (isPortrait ? 0.36 : 0.55) + TRACKS.heroOriginY.eval(tau)
      );
      gl.uniform1f(gl.getUniformLocation(progFan, 'uLength'), halfW * (isPortrait ? 3.1 : 2.1));
      gl.uniform1f(gl.getUniformLocation(progFan, 'uSpread'), 2.05 * (isPortrait ? 0.85 : 1.0) * TRACKS.heroSpreadMul.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progFan, 'uReveal'), introLen);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uDensity'), introDens * TRACKS.heroDensMul.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progFan, 'uWaveAmp'), TRACKS.heroWave.eval(tau) * 6.0);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uCurl'), 0.4 + TRACKS.heroCurl.eval(tau) * 2.2);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uDroop'), 0.35);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uWallX'), heroWallX);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uWallDim'), wallDimIntro);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uAlpha'), heroAlpha);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uStemLen'), 0.0);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uPortrait'), portraitFlag);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uMode'), 0.0);
      gl.bindVertexArray(vaoHero);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEGMENTS + 1) * 2, HERO_STRANDS);
    }

    // 2. BRUSH (460 strands)
    const brushAlpha = TRACKS.brushAlpha.eval(tau);
    const brushWallX = TRACKS.brushWallX.eval(tau);
    if (brushAlpha > 0.01) {
      gl.useProgram(progFan);
      setColorUniforms(progFan);
      gl.uniform2f(gl.getUniformLocation(progFan, 'uRes'), curW, curH);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uDpr'), curDpr);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uHalfW'), halfW);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uHalfH'), halfH);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uTime'), elapsed);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uWidth'), TRACKS.brushWidth.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progFan, 'uFocus'), 6.0 + TRACKS.brushFocusOff.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progFan, 'uDof'), 1.25);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uDolly'), 0.0);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uYaw'), 0.0);
      gl.uniform2f(
        gl.getUniformLocation(progFan, 'uOrigin'),
        TRACKS.brushOriginX.eval(tau),
        TRACKS.brushOriginY.eval(tau)
      );
      gl.uniform1f(gl.getUniformLocation(progFan, 'uLength'), halfW * (isPortrait ? 1.95 : 1.35));
      gl.uniform1f(gl.getUniformLocation(progFan, 'uSpread'), TRACKS.brushSpread.eval(tau) * (isPortrait ? 0.85 : 1.0));
      gl.uniform1f(gl.getUniformLocation(progFan, 'uReveal'), TRACKS.brushReveal.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progFan, 'uDensity'), 1.0);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uWaveAmp'), 1.25);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uCurl'), 0.65);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uDroop'), TRACKS.brushDroop.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progFan, 'uWallX'), brushWallX);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uWallDim'), smoothStep(8.5, 9.05, tau));
      gl.uniform1f(gl.getUniformLocation(progFan, 'uAlpha'), brushAlpha * 0.72);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uStemLen'), 0.25 * TRACKS.nodeLineReveal.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progFan, 'uPortrait'), portraitFlag);
      gl.uniform1f(gl.getUniformLocation(progFan, 'uMode'), 1.0);
      gl.bindVertexArray(vaoBrush);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEGMENTS + 1) * 2, BRUSH_STRANDS);
    }

    // 3. BEAM -> HORN -> TWIST -> HOURGLASS -> SATIN TUBE
    const beamAlpha = TRACKS.beamAlpha.eval(tau);
    if (beamAlpha > 0.01) {
      gl.useProgram(progBeam);
      setColorUniforms(progBeam);
      gl.uniform2f(gl.getUniformLocation(progBeam, 'uRes'), curW, curH);
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uDpr'), curDpr);
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uHalfW'), halfW);
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uHalfH'), halfH);
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uTime'), elapsed);
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uWidth'), TRACKS.beamWidth.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uFocus'), 6.0 + TRACKS.beamFocusOff.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uDof'), 0.85);
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uAnchorX'), TRACKS.beamAnchorX.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uReveal'), TRACKS.beamReveal.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uRoll'), TRACKS.beamRoll.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uHourglass'), TRACKS.beamHourglass.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uTwist'), TRACKS.beamTwist.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uRingR'), TRACKS.beamRingR.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uTubeMix'), TRACKS.beamTubeMix.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uTubeScale'), TRACKS.beamTubeScale.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uTubeZ'), TRACKS.beamTubeZ.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uTubeX'), TRACKS.beamTubeX.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uTubeTilt'), TRACKS.beamTubeTilt.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uAlpha'), beamAlpha);
      gl.uniform1f(gl.getUniformLocation(progBeam, 'uPortrait'), portraitFlag);
      gl.bindVertexArray(vaoBeam);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEGMENTS + 1) * 2, BEAM_STRANDS);
    }

    // 4. RADIAL IRIS (720 fibres)
    const irisAlpha = TRACKS.irisAlpha.eval(tau);
    if (irisAlpha > 0.01) {
      gl.useProgram(progIris);
      setColorUniforms(progIris);
      gl.uniform2f(gl.getUniformLocation(progIris, 'uRes'), curW, curH);
      gl.uniform1f(gl.getUniformLocation(progIris, 'uDpr'), curDpr);
      gl.uniform1f(gl.getUniformLocation(progIris, 'uTime'), elapsed);
      gl.uniform1f(gl.getUniformLocation(progIris, 'uInner'), TRACKS.irisInner.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progIris, 'uOuter'), TRACKS.irisOuter.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progIris, 'uTilt'), TRACKS.irisTilt.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progIris, 'uY'), TRACKS.irisY.eval(tau));
      gl.uniform1f(gl.getUniformLocation(progIris, 'uAlpha'), irisAlpha);
      gl.uniform1f(gl.getUniformLocation(progIris, 'uPortrait'), portraitFlag);
      gl.bindVertexArray(vaoIris);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEGMENTS + 1) * 2, IRIS_STRANDS);
    }

    // 5. PARTICLE WALLS (W1 + W2), BOKEH & GLOWING NODE
    gl.useProgram(progSprite);
    setColorUniforms(progSprite);
    gl.uniform2f(gl.getUniformLocation(progSprite, 'uRes'), curW, curH);
    gl.uniform1f(gl.getUniformLocation(progSprite, 'uDpr'), curDpr);
    gl.uniform1f(gl.getUniformLocation(progSprite, 'uTime'), elapsed);
    gl.uniform1f(gl.getUniformLocation(progSprite, 'uScrollNorm'), scrollNorm);
    gl.uniform1f(gl.getUniformLocation(progSprite, 'uPortrait'), portraitFlag);

    const w1Alpha = smoothStep(3.15, 3.4, tau) * (1 - smoothStep(7.2, 8.2, tau)) * 0.9;
    if (w1Alpha > 0.01) {
      gl.uniform1f(gl.getUniformLocation(progSprite, 'uMode'), 0.0);
      gl.uniform1f(gl.getUniformLocation(progSprite, 'uWallX'), heroWallX);
      gl.uniform1f(gl.getUniformLocation(progSprite, 'uAlpha'), w1Alpha);
      gl.bindVertexArray(vaoBeads);
      gl.drawArrays(gl.POINTS, 0, WALL_BEADS);
    }

    const w2Alpha = smoothStep(8.55, 9.0, tau) * (1 - smoothStep(10.4, 11.2, tau)) * 0.95;
    if (w2Alpha > 0.01) {
      gl.uniform1f(gl.getUniformLocation(progSprite, 'uMode'), 0.0);
      gl.uniform1f(gl.getUniformLocation(progSprite, 'uWallX'), brushWallX);
      gl.uniform1f(gl.getUniformLocation(progSprite, 'uAlpha'), w2Alpha);
      gl.bindVertexArray(vaoBeads);
      gl.drawArrays(gl.POINTS, 0, WALL_BEADS);
    }

    const bokehAlpha = smoothStep(0.9, 1.8, introTime) * (1 - smoothStep(3.3, 4.6, tau));
    if (bokehAlpha > 0.01) {
      gl.uniform1f(gl.getUniformLocation(progSprite, 'uMode'), 1.0);
      gl.uniform1f(gl.getUniformLocation(progSprite, 'uAlpha'), bokehAlpha);
      gl.bindVertexArray(vaoBokeh);
      gl.drawArrays(gl.POINTS, 0, BOKEH_COUNT);
    }

    const nodeAlpha = TRACKS.nodeAlpha.eval(tau);
    if (nodeAlpha > 0.01) {
      gl.uniform1f(gl.getUniformLocation(progSprite, 'uMode'), 2.0);
      gl.uniform2f(gl.getUniformLocation(progSprite, 'uNodePos'), 0.6, 0.5);
      gl.uniform1f(gl.getUniformLocation(progSprite, 'uAlpha'), nodeAlpha * 0.9);
      gl.bindVertexArray(vaoNode);
      gl.drawArrays(gl.POINTS, 0, 1);
    }

    gl.disable(gl.BLEND);

    // 6. TWO-LEVEL BLOOM (1/4 and 1/8 res)
    runBlur(fboSharp, fboQ1, fboQ2);
    runBlur(fboQ2, fboE1, fboE2);

    // 7. TONE-CURVE COMPOSITE OVER OBSIDIAN INK STAGE
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, curW, curH);
    gl.useProgram(progComp);
    gl.bindVertexArray(vaoQuad);
    gl.uniform3f(gl.getUniformLocation(progComp, 'uStage'), STAGE_LIN[0], STAGE_LIN[1], STAGE_LIN[2]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fboSharp.tex);
    gl.uniform1i(gl.getUniformLocation(progComp, 'uSharp'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, fboQ2.tex);
    gl.uniform1i(gl.getUniformLocation(progComp, 'uBlur1'), 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, fboE2.tex);
    gl.uniform1i(gl.getUniformLocation(progComp, 'uBlur2'), 2);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const dispose = () => {
    if (!gl) return;
    destroyFbo(fboSharp);
    destroyFbo(fboQ1);
    destroyFbo(fboQ2);
    destroyFbo(fboE1);
    destroyFbo(fboE2);
    gl.deleteProgram(progFan);
    gl.deleteProgram(progBeam);
    gl.deleteProgram(progIris);
    gl.deleteProgram(progSprite);
    gl.deleteProgram(progBlur);
    gl.deleteProgram(progComp);
    gl.deleteVertexArray(vaoHero);
    gl.deleteVertexArray(vaoBrush);
    gl.deleteVertexArray(vaoBeam);
    gl.deleteVertexArray(vaoIris);
    gl.deleteVertexArray(vaoBeads);
    gl.deleteVertexArray(vaoBokeh);
    gl.deleteVertexArray(vaoNode);
    gl.deleteVertexArray(vaoQuad);
    gl.deleteBuffer(stripBuf);
  };

  return { resize, render, dispose };
}
