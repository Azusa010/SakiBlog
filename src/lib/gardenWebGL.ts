/**
 * Native zero-dependency WebGL2/WebGL1 optical stage engine for SakiBlog HomeView.
 *
 * Capabilities:
 * 1. Dual-world X-Ray sonar wave & Shift optical lens performing real-time GPU 3x3 Sobel
 *    architectural edge extraction directly over the 4K photographic plates, plus barrel
 *    refraction and subtle RGB chromatic aberration at the wave/lens rim. Zero extra textures.
 * 2. Scene 4 lotus pond real-time fluid wave equation refraction + Fresnel caustic glints,
 *    strictly masked to the right-side pond surface so the left stone wall stays 100% crisp.
 * 3. 1,200 GPU-simulated particles (pollen motes / X-Ray telemetry sparks / night fireflies)
 *    with cursor fluid wake displacement.
 */

import { LAYERS, layerSrc, pickLayerWidth, stageRequiredPixels } from './layers'

export interface GardenWebGLState {
  progress: number
  pointerX: number // normalized -1..1
  pointerY: number // normalized -1..1
  mouseNormX: number // screen 0..1 (CSS left -> right)
  mouseNormY: number // screen 0..1 (CSS top -> bottom)
  mouseVelX: number
  mouseVelY: number
  wind: number
  isNight: boolean
  inspectMode: boolean
  lensActive: boolean
}

export interface GardenWebGLController {
  readonly rendererLabel: string
  update: (state: GardenWebGLState) => void
  addRipple: (screenNormX: number, screenNormY: number, strength?: number) => void
  triggerWave: (originNormX: number, originNormY: number, enableXray: boolean) => void
  resize: () => void
  dispose: () => void
}

const SCENE_LAYERS = [
  LAYERS.s1Scene,
  LAYERS.s2Scene,
  LAYERS.s3Scene,
  LAYERS.s4Scene,
  LAYERS.s5Scene,
] as const

// 和 HomeView 的 stage-canvas 使用同一实际宽度公式,并保留完整 DPR,才能复用 <img> 已下载的候选。
function sceneTextureUrl(idx: number): string {
  const required = stageRequiredPixels(
    window.innerWidth,
    window.innerHeight,
    window.devicePixelRatio || 1,
  )
  return layerSrc(SCENE_LAYERS[idx] ?? SCENE_LAYERS[0], pickLayerWidth(required))
}

const QUAD_VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

const OPTICAL_FRAG = `
precision highp float;
varying vec2 vUv;

uniform sampler2D uSceneTex;
uniform float uSceneReady;

uniform vec2 uResolution;
uniform vec2 uSceneTranslate;
uniform float uSceneScale;

uniform float uTime;
uniform float uWaterWeight;
uniform float uXrayMix;
uniform float uWaveProgress;
uniform vec2 uWaveOrigin; // CSS top-left normalized (0..1, 0..1)

uniform vec2 uMouse; // CSS top-left normalized (0..1, 0..1)
uniform float uLensRadius;
uniform vec4 uRipples[10]; // xy in CSS top-left normalized, z = time, w = strength

// Match CSS .stage-canvas 16:9 cover sizing + per-scene translate/scale in top-left UV space
vec2 screenToLayerUv(vec2 screenTopUv) {
  float vw = max(uResolution.x, 1.0);
  float vh = max(uResolution.y, 1.0);
  float targetAspect = 16.0 / 9.0;
  float cw = max(vw, vh * targetAspect) * 1.05;
  float ch = max(vh, vw / targetAspect) * 1.05;

  vec2 px = (screenTopUv - 0.5) * vec2(vw, vh);
  vec2 layerPx = (px - uSceneTranslate * vec2(cw, ch)) / max(uSceneScale, 0.001);
  return layerPx / vec2(cw, ch) + 0.5;
}

float pondMask(vec2 layerUv) {
  // Right-side lotus pond bounds verified on s4-scene-3840.webp (top-down UV: y=0 top, y=1 bottom)
  float xEdgeL = mix(0.515, 0.485, smoothstep(0.57, 0.92, layerUv.y));
  float mx = smoothstep(xEdgeL - 0.025, xEdgeL + 0.025, layerUv.x)
           * (1.0 - smoothstep(0.96, 1.0, layerUv.x));
  float my = smoothstep(0.555, 0.60, layerUv.y)
           * (1.0 - smoothstep(0.89, 0.94, layerUv.y));
  return mx * my;
}

float waveHeight(vec2 screenTopUv, float t) {
  float h = 0.0;
  // Gentle ambient breeze micro-ripples on pond surface
  h += sin(screenTopUv.x * 78.0 + t * 1.8 + sin(screenTopUv.y * 28.0 + t * 0.9)) * 0.0011;
  h += cos(screenTopUv.y * 92.0 - t * 1.45 + cos(screenTopUv.x * 34.0)) * 0.0009;

  float aspect = uResolution.x / max(uResolution.y, 1.0);
  for (int i = 0; i < 10; i++) {
    vec4 rp = uRipples[i];
    if (rp.w > 0.001) {
      float age = max(0.0, t - rp.z);
      if (age < 3.6) {
        vec2 d = (screenTopUv - rp.xy) * vec2(aspect, 2.35);
        float dist = length(d);
        float radius = age * 0.20;
        float ring = exp(-pow((dist - radius) * 20.0, 2.0));
        float decay = exp(-age * 1.35) * rp.w;
        h += sin((dist - radius) * 72.0) * ring * decay * 0.0042;
      }
    }
  }
  return h;
}

float sampleLuma(vec2 uv) {
  vec3 c = texture2D(uSceneTex, clamp(uv, 0.002, 0.998)).rgb;
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec3 computeSobelBlueprint(vec2 uv, vec2 screenTopUv, float t) {
  vec2 texel = vec2(1.0 / 1920.0, 1.0 / 1080.0) * 1.4;

  float tl = sampleLuma(uv + vec2(-texel.x, -texel.y));
  float tc = sampleLuma(uv + vec2(0.0, -texel.y));
  float tr = sampleLuma(uv + vec2(texel.x, -texel.y));
  float ml = sampleLuma(uv + vec2(-texel.x, 0.0));
  float mc = sampleLuma(uv);
  float mr = sampleLuma(uv + vec2(texel.x, 0.0));
  float bl = sampleLuma(uv + vec2(-texel.x, texel.y));
  float bc = sampleLuma(uv + vec2(0.0, texel.y));
  float br = sampleLuma(uv + vec2(texel.x, texel.y));

  float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
  float gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
  float rawEdge = length(vec2(gx, gy));
  float edge = smoothstep(0.14, 0.72, rawEdge * 1.15);

  // Prussian blueprint dark glass base
  vec3 base = mix(vec3(0.015, 0.050, 0.118), vec3(0.048, 0.132, 0.242), mc * 0.72);
  // Crisp cyan architectural lines without noisy foliage clutter
  vec3 cyanEdge = vec3(0.28, 0.84, 0.96) * edge * 0.72;
  // Subtle warm brass structural highlights
  vec3 amberNode = vec3(0.92, 0.75, 0.44) * smoothstep(0.68, 0.98, edge) * 0.24;

  vec3 bp = base + cyanEdge + amberNode;

  // Delicate subtle scanline breath (no harsh square grid)
  vec2 px = screenTopUv * uResolution;
  float scan = 0.97 + 0.03 * sin(px.y * 0.45 - t * 2.5);
  return bp * scan;
}

void main() {
  vec2 screenTopUv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 layerUv = screenToLayerUv(screenTopUv);
  vec2 clampedUv = clamp(layerUv, 0.002, 0.998);

  // 1. Compute X-Ray coverage from global sonar wave + optical cursor lens
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 waveDelta = (screenTopUv - uWaveOrigin) * vec2(aspect, 1.0);
  float waveDist = length(waveDelta);

  float globalXray = uXrayMix;
  float waveRim = 0.0;
  if (uWaveProgress > 0.001 && uWaveProgress < 1.85) {
    float waveFront = uWaveProgress;
    float insideWave = 1.0 - smoothstep(waveFront - 0.04, waveFront + 0.01, waveDist);
    globalXray = mix(1.0 - uXrayMix, uXrayMix, insideWave);
    waveRim = exp(-pow((waveDist - waveFront) * 32.0, 2.0));
  }

  vec2 lensDelta = (screenTopUv - uMouse) * vec2(aspect, 1.0);
  float lensDist = length(lensDelta);
  float lensMask = 0.0;
  float lensRim = 0.0;
  float lensBrassRim = 0.0;
  float lensGlassSheen = 0.0;
  vec2 lensUv = clampedUv;

  if (uLensRadius > 0.001) {
    float rNorm = lensDist / uLensRadius;
    lensMask = 1.0 - smoothstep(0.95, 1.0, rNorm);
    lensRim = exp(-pow((rNorm - 0.975) * 32.0, 2.0));
    lensBrassRim = exp(-pow((rNorm - 1.0) * 38.0, 2.0));
    if (rNorm < 1.04) {
      vec2 refractOffset = lensDelta * (0.042 * (1.0 - rNorm * rNorm));
      lensUv = clamp(clampedUv - vec2(refractOffset.x / aspect, refractOffset.y), 0.002, 0.998);
      // Subtle top-left curved optical glass specular sheen
      vec2 lLocal = lensDelta / uLensRadius;
      lensGlassSheen = smoothstep(0.55, 0.0, length(lLocal - vec2(-0.32, -0.34))) * 0.085 * lensMask;
    }
  }

  float xrayAmount = clamp(max(globalXray, lensMask), 0.0, 1.0);

  // 2. Water pond refraction (Scene 4)
  float wMask = uWaterWeight * pondMask(layerUv);
  vec2 waterUv = clampedUv;
  float caustic = 0.0;
  if (wMask > 0.005) {
    float eps = 0.0026;
    float hC = waveHeight(screenTopUv, uTime);
    float hX = waveHeight(screenTopUv + vec2(eps, 0.0), uTime);
    float hY = waveHeight(screenTopUv + vec2(0.0, eps), uTime);
    vec2 grad = vec2(hX - hC, hY - hC) / eps;
    waterUv = clamp(clampedUv + grad * 0.024 * wMask, 0.002, 0.998);
    float slope = length(grad);
    caustic = clamp(slope * 1.35, 0.0, 0.75) * wMask;
  }

  // Fast exit when pixel is completely outside water, xray, wave rim, and lens
  if (xrayAmount < 0.005 && wMask < 0.005 && waveRim < 0.005 && lensRim < 0.005) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec3 color = vec3(0.0);
  float outAlpha = 0.0;

  // Sample Scene 4 refracted water
  if (wMask > 0.005 && uSceneReady > 0.5 && xrayAmount < 0.98) {
    vec3 refracted = texture2D(uSceneTex, waterUv).rgb;
    refracted += vec3(0.84, 0.95, 0.96) * caustic * 0.11;
    color = refracted;
    outAlpha = wMask * (1.0 - xrayAmount);
  }

  // Sample real-time GPU Sobel Architectural Blueprint (with RGB dispersion on wave/lens rims)
  if (xrayAmount > 0.005 || waveRim > 0.01 || lensRim > 0.01) {
    vec2 sampleUv = lensMask > 0.1 ? lensUv : waterUv;
    float chroma = (waveRim * 0.006 + lensRim * 0.005);
    vec2 dir = length(lensDelta) > 0.0001 ? normalize(lensDelta) : vec2(1.0, 0.0);

    vec3 bp;
    if (uSceneReady > 0.5) {
      vec3 bpMain = computeSobelBlueprint(sampleUv, screenTopUv, uTime);
      if (chroma > 0.0005) {
        float r = computeSobelBlueprint(sampleUv + dir * chroma, screenTopUv, uTime).r;
        float b = computeSobelBlueprint(sampleUv - dir * chroma, screenTopUv, uTime).b;
        bp = vec3(r, bpMain.g, b);
      } else {
        bp = bpMain;
      }
    } else {
      bp = vec3(0.02, 0.07, 0.14);
    }

    vec3 rimColor = mix(vec3(0.40, 0.91, 0.98), vec3(0.95, 0.78, 0.44), 0.35);
    vec3 brassColor = vec3(0.84, 0.70, 0.47);
    bp += rimColor * (waveRim * 0.6 + lensRim * 0.52) + brassColor * (lensBrassRim * 0.78) + vec3(0.86, 0.95, 1.0) * lensGlassSheen;

    color = mix(color, bp, xrayAmount);
    outAlpha = max(outAlpha, xrayAmount);
    color += rimColor * waveRim * 0.52 + brassColor * lensBrassRim * 0.55;
    outAlpha = max(outAlpha, clamp(waveRim * 0.88 + lensRim * 0.85 + lensBrassRim * 0.9, 0.0, 1.0));
  }

  gl_FragColor = vec4(color, clamp(outAlpha, 0.0, 1.0));
}
`

const PARTICLE_VERT = `
attribute vec4 aSeed; // x, y, size, phase
uniform float uTime;
uniform float uProgress;
uniform float uWind;
uniform vec2 uMouse; // CSS top-left normalized (0..1, 0..1)
uniform vec2 uMouseVel;
uniform vec2 uResolution;
uniform float uXray;

varying float vAlpha;
varying float vKind;

void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  float windPush = (uWind - 1.5) * 0.022;

  float px = fract(aSeed.x + uTime * (0.008 + aSeed.z * 0.006) * (0.5 + windPush * 8.0)
             + sin(uTime * 0.5 + aSeed.w) * 0.015);
  float py = fract(aSeed.y - uTime * (0.006 + aSeed.z * 0.005) - uProgress * (0.35 + aSeed.z * 0.45));

  vec2 pos = vec2(px, py);
  vec2 mouseGl = vec2(uMouse.x, 1.0 - uMouse.y);

  // Fluid wake repulsion around cursor
  vec2 d = (pos - mouseGl) * vec2(aspect, 1.0);
  float dist = length(d);
  if (dist < 0.18 && dist > 0.001) {
    float push = (1.0 - dist / 0.18);
    pos += normalize(d) * push * push * 0.045;
    pos += vec2(uMouseVel.x, -uMouseVel.y) * push * 0.015;
  }

  vec2 clip = pos * 2.0 - 1.0;
  gl_Position = vec4(clip, 0.0, 1.0);
  gl_PointSize = (2.2 + aSeed.z * 5.2) * (1.0 + uXray * 0.25);

  float twinkle = 0.45 + 0.55 * sin(uTime * 1.9 + aSeed.w * 6.2831);
  vAlpha = (0.18 + aSeed.z * 0.34) * twinkle;
  vKind = fract(aSeed.w * 13.37);
}
`

const PARTICLE_FRAG = `
precision highp float;
uniform float uXray;
uniform float uNight;
varying float vAlpha;
varying float vKind;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c);
  if (r > 0.5) discard;
  float soft = smoothstep(0.5, 0.06, r);

  vec3 dayGold = mix(vec3(1.0, 0.93, 0.78), vec3(0.97, 0.78, 0.72), step(0.68, vKind));
  vec3 nightGlow = vec3(1.0, 0.88, 0.52);
  vec3 xrayCyan = mix(vec3(0.40, 0.91, 0.98), vec3(0.96, 0.78, 0.45), step(0.84, vKind));

  vec3 col = mix(dayGold, nightGlow, uNight);
  col = mix(col, xrayCyan, uXray);
  float alpha = soft * vAlpha * (1.0 + uNight * 0.35 + uXray * 0.25);
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
}
`

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function createProgram(
  gl: WebGLRenderingContext,
  vsSrc: string,
  fsSrc: string,
): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc)
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs)
    if (fs) gl.deleteShader(fs)
    return null
  }
  const prog = gl.createProgram()
  if (!prog) return null
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog)
    return null
  }
  return prog
}

function createSeedParticles(count: number): Float32Array {
  const data = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const s1 = Math.sin(i * 12.9898 + 1.2) * 43758.5453
    const s2 = Math.sin(i * 78.233 + 2.7) * 19341.123
    const s3 = Math.sin(i * 41.17 + 0.9) * 8913.456
    const s4 = Math.sin(i * 93.71 + 4.1) * 27413.89
    data[i * 4 + 0] = s1 - Math.floor(s1)
    data[i * 4 + 1] = s2 - Math.floor(s2)
    data[i * 4 + 2] = s3 - Math.floor(s3)
    data[i * 4 + 3] = s4 - Math.floor(s4)
  }
  return data
}

function getSceneIndex(p: number): number {
  if (p < 0.21) return 0
  if (p < 0.43) return 1
  if (p < 0.65) return 2
  if (p < 0.86) return 3
  return 4
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const norm = (v: number, a: number, b: number) => clamp((v - a) / (b - a), 0, 1)
const smoothstep = (t: number) => {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}

function computeSceneTransform(p: number, px: number, py: number, sceneIdx: number) {
  let tx = -px * 0.45
  let ty = -py * 0.35
  let scale = 1.0
  if (sceneIdx === 0) {
    const rest = norm(p, 0, 0.16)
    const t1 = norm(p, 0.16, 0.22)
    scale = 1.0 + rest * 0.035 + smoothstep(t1) * 0.18
    ty = -py * 0.35 - rest * 1.2
  } else if (sceneIdx === 1) {
    const rest = norm(p, 0.22, 0.38)
    scale = 1.0 + rest * 0.03
    tx = -rest * 1.4 - px * 0.45
  } else if (sceneIdx === 2) {
    const rest = norm(p, 0.44, 0.6)
    scale = 1.0 + rest * 0.03
    tx = -rest * 1.2 - px * 0.45
    ty = -rest * 0.8 - py * 0.35
  } else if (sceneIdx === 3) {
    const rest = norm(p, 0.66, 0.82)
    scale = 1.0 + rest * 0.03
    tx = -rest * 1.3 - px * 0.45
  } else {
    const rest = norm(p, 0.88, 1.0)
    scale = 1.0 + rest * 0.03
    ty = -rest * 1.2 - py * 0.35
  }
  return { tx: tx / 100, ty: ty / 100, scale }
}

export function createGardenWebGL(canvas: HTMLCanvasElement): GardenWebGLController | null {
  let gl: WebGLRenderingContext | null = null
  let rendererLabel = 'WebGL'

  try {
    const gl2 = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    })
    if (gl2) {
      gl = gl2
      rendererLabel = 'WebGL2 GLSL'
    } else {
      const gl1 = canvas.getContext('webgl', {
        alpha: true,
        premultipliedAlpha: false,
        antialias: true,
      })
      if (gl1) {
        gl = gl1
        rendererLabel = 'WebGL1 GLSL'
      }
    }
  } catch {
    return null
  }

  if (!gl) return null

  const opticalProg = createProgram(gl, QUAD_VERT, OPTICAL_FRAG)
  const particleProg = createProgram(gl, PARTICLE_VERT, PARTICLE_FRAG)
  if (!opticalProg || !particleProg) return null

  const quadBuf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

  const PARTICLE_COUNT = 1200
  const particleBuf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, particleBuf)
  gl.bufferData(gl.ARRAY_BUFFER, createSeedParticles(PARTICLE_COUNT), gl.STATIC_DRAW)

  interface TexEntry {
    tex: WebGLTexture | null
    ready: boolean
    loading: boolean
  }

  const sceneTexCache = new Map<number, TexEntry>()

  function createFallbackTexture(): WebGLTexture | null {
    if (!gl) return null
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([10, 20, 32, 255]),
    )
    return tex
  }

  const fallbackTex = createFallbackTexture()

  function ensureSceneTexture(idx: number): TexEntry {
    let entry = sceneTexCache.get(idx)
    if (entry) return entry
    entry = { tex: null, ready: false, loading: true }
    sceneTexCache.set(idx, entry)

    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => {
      if (!gl || disposed) return
      const tex = gl.createTexture()
      if (!tex) return
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
      entry!.tex = tex
      entry!.ready = true
      entry!.loading = false
    }
    img.onerror = () => {
      entry!.loading = false
    }
    img.src = sceneTextureUrl(idx)
    return entry
  }

  const optLoc = {
    aPos: gl.getAttribLocation(opticalProg, 'aPos'),
    uSceneTex: gl.getUniformLocation(opticalProg, 'uSceneTex'),
    uSceneReady: gl.getUniformLocation(opticalProg, 'uSceneReady'),
    uResolution: gl.getUniformLocation(opticalProg, 'uResolution'),
    uSceneTranslate: gl.getUniformLocation(opticalProg, 'uSceneTranslate'),
    uSceneScale: gl.getUniformLocation(opticalProg, 'uSceneScale'),
    uTime: gl.getUniformLocation(opticalProg, 'uTime'),
    uWaterWeight: gl.getUniformLocation(opticalProg, 'uWaterWeight'),
    uXrayMix: gl.getUniformLocation(opticalProg, 'uXrayMix'),
    uWaveProgress: gl.getUniformLocation(opticalProg, 'uWaveProgress'),
    uWaveOrigin: gl.getUniformLocation(opticalProg, 'uWaveOrigin'),
    uMouse: gl.getUniformLocation(opticalProg, 'uMouse'),
    uLensRadius: gl.getUniformLocation(opticalProg, 'uLensRadius'),
    uRipples: gl.getUniformLocation(opticalProg, 'uRipples'),
  }

  const partLoc = {
    aSeed: gl.getAttribLocation(particleProg, 'aSeed'),
    uTime: gl.getUniformLocation(particleProg, 'uTime'),
    uProgress: gl.getUniformLocation(particleProg, 'uProgress'),
    uWind: gl.getUniformLocation(particleProg, 'uWind'),
    uMouse: gl.getUniformLocation(particleProg, 'uMouse'),
    uMouseVel: gl.getUniformLocation(particleProg, 'uMouseVel'),
    uResolution: gl.getUniformLocation(particleProg, 'uResolution'),
    uXray: gl.getUniformLocation(particleProg, 'uXray'),
    uNight: gl.getUniformLocation(particleProg, 'uNight'),
  }

  let disposed = false
  let contextLost = false
  let width = 1
  let height = 1
  let dpr = 1
  const startTime = performance.now()
  const ripples = new Float32Array(10 * 4)
  let rippleCursor = 0

  let xrayTarget = 0
  let xrayMix = 0
  let waveProgress = 0
  let waveActive = false
  let waveOriginX = 0.5
  let waveOriginY = 0.5
  let lensRadius = 0

  const onLost = (e: Event) => {
    e.preventDefault()
    contextLost = true
  }
  const onRestored = () => {
    contextLost = false
  }
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    width = Math.max(1, canvas.clientWidth || window.innerWidth)
    height = Math.max(1, canvas.clientHeight || window.innerHeight)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    gl?.viewport(0, 0, canvas.width, canvas.height)
  }

  function addRipple(screenNormX: number, screenNormY: number, strength = 1) {
    const t = (performance.now() - startTime) * 0.001
    const base = rippleCursor * 4
    ripples[base + 0] = clamp(screenNormX, 0, 1)
    ripples[base + 1] = clamp(screenNormY, 0, 1)
    ripples[base + 2] = t
    ripples[base + 3] = clamp(strength, 0.2, 2.0)
    rippleCursor = (rippleCursor + 1) % 10
  }

  function triggerWave(originNormX: number, originNormY: number, enableXray: boolean) {
    waveOriginX = clamp(originNormX, 0, 1)
    waveOriginY = clamp(originNormY, 0, 1)
    xrayTarget = enableXray ? 1 : 0
    xrayMix = xrayTarget
    waveProgress = 0.002
    waveActive = true
  }

  // Scene 1 is the only WebGL texture on the critical path. Later scenes load when their progress becomes active.
  const warmIdle = () => {
    if (disposed) return
    ensureSceneTexture(0)
  }
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(warmIdle, { timeout: 1500 })
  } else {
    window.setTimeout(warmIdle, 450)
  }

  resize()

  function update(state: GardenWebGLState) {
    if (!gl || disposed || contextLost) return
    const nowSec = (performance.now() - startTime) * 0.001

    const desiredXray = state.inspectMode ? 1 : 0
    if (desiredXray !== xrayTarget) {
      triggerWave(state.mouseNormX, state.mouseNormY, state.inspectMode)
    }
    if (waveActive) {
      waveProgress += 0.055
      if (waveProgress >= 1.85) {
        waveProgress = 0
        waveActive = false
      }
    }

    const targetLens = state.lensActive ? 0.16 : 0
    lensRadius += (targetLens - lensRadius) * 0.18

    const sceneIdx = getSceneIndex(state.progress)
    const sceneEntry = ensureSceneTexture(sceneIdx)
    const tr = computeSceneTransform(state.progress, state.pointerX, state.pointerY, sceneIdx)

    const waterIn = smoothstep(norm(state.progress, 0.635, 0.675))
    const waterOut = 1 - smoothstep(norm(state.progress, 0.805, 0.845))
    const waterWeight = state.progress >= 0.63 && state.progress <= 0.85 ? waterIn * waterOut : 0

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)

    const needsOptical = waterWeight > 0.005 || xrayMix > 0.005 || waveActive || lensRadius > 0.002
    if (needsOptical) {
      gl.useProgram(opticalProg)
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf)
      if (optLoc.aPos >= 0) {
        gl.enableVertexAttribArray(optLoc.aPos)
        gl.vertexAttribPointer(optLoc.aPos, 2, gl.FLOAT, false, 0, 0)
      }

      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, sceneEntry.tex ?? fallbackTex)
      gl.uniform1i(optLoc.uSceneTex, 0)

      gl.uniform1f(optLoc.uSceneReady, sceneEntry.ready ? 1 : 0)
      gl.uniform2f(optLoc.uResolution, width, height)
      gl.uniform2f(optLoc.uSceneTranslate, tr.tx, tr.ty)
      gl.uniform1f(optLoc.uSceneScale, tr.scale)
      gl.uniform1f(optLoc.uTime, nowSec)
      gl.uniform1f(optLoc.uWaterWeight, waterWeight)
      gl.uniform1f(optLoc.uXrayMix, xrayMix)
      gl.uniform1f(optLoc.uWaveProgress, waveActive ? waveProgress : 0)
      gl.uniform2f(optLoc.uWaveOrigin, waveOriginX, waveOriginY)
      gl.uniform2f(optLoc.uMouse, clamp(state.mouseNormX, 0, 1), clamp(state.mouseNormY, 0, 1))
      gl.uniform1f(optLoc.uLensRadius, lensRadius)
      gl.uniform4fv(optLoc.uRipples, ripples)

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    gl.useProgram(particleProg)
    gl.bindBuffer(gl.ARRAY_BUFFER, particleBuf)
    if (partLoc.aSeed >= 0) {
      gl.enableVertexAttribArray(partLoc.aSeed)
      gl.vertexAttribPointer(partLoc.aSeed, 4, gl.FLOAT, false, 0, 0)
    }
    gl.uniform1f(partLoc.uTime, nowSec)
    gl.uniform1f(partLoc.uProgress, state.progress)
    gl.uniform1f(partLoc.uWind, state.wind)
    gl.uniform2f(partLoc.uMouse, clamp(state.mouseNormX, 0, 1), clamp(state.mouseNormY, 0, 1))
    gl.uniform2f(partLoc.uMouseVel, state.mouseVelX, state.mouseVelY)
    gl.uniform2f(partLoc.uResolution, width, height)
    gl.uniform1f(partLoc.uXray, Math.max(xrayMix, lensRadius > 0.05 ? 0.45 : 0))
    gl.uniform1f(partLoc.uNight, state.isNight ? 1 : 0)

    gl.drawArrays(gl.POINTS, 0, PARTICLE_COUNT)
  }

  function dispose() {
    disposed = true
    canvas.removeEventListener('webglcontextlost', onLost)
    canvas.removeEventListener('webglcontextrestored', onRestored)
    if (!gl) return
    for (const e of sceneTexCache.values()) {
      if (e.tex) gl.deleteTexture(e.tex)
    }
    if (fallbackTex) gl.deleteTexture(fallbackTex)
    if (quadBuf) gl.deleteBuffer(quadBuf)
    if (particleBuf) gl.deleteBuffer(particleBuf)
    gl.deleteProgram(opticalProg)
    gl.deleteProgram(particleProg)
  }

  return {
    rendererLabel,
    update,
    addRipple,
    triggerWave,
    resize,
    dispose,
  }
}
