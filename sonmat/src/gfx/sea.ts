// 하늘 돔 + 바다 셰이더 (Gerstner 파도, 프레넬 반사, 집어등 반짝임, 포말)
import * as THREE from 'three';

export const WAVES = [ // 방향(도, 풍향 기준 오프셋), 파장, 진폭비, 가파름
  [0, 36, .30, .55], [28, 21, .19, .5], [-34, 12.5, .1, .45], [72, 7.2, .05, .4], [150, 74, .22, .25], [-110, 4.6, .025, .3],
];
export class WaveField {
  h = .6; dir = 0; t = 0; drift = new THREE.Vector2();
  params: { dx: number; dz: number; k: number; w: number; a: number; q: number; ph: number }[] = [];
  set(h: number, dirDeg: number) {
    this.h = h; this.dir = dirDeg;
    this.params = WAVES.map(([o, L, ar, st], i) => {
      const ang = (dirDeg + o) * Math.PI / 180; const k = 2 * Math.PI / L; const a = ar * h;
      return { dx: Math.sin(ang), dz: Math.cos(ang), k, w: Math.sqrt(9.8 * k), a, q: st / (k * Math.max(a, .01) * WAVES.length), ph: i * 1.7 };
    });
  }
  height(x: number, z: number): number {
    let y = 0; const X = x + this.drift.x, Z = z + this.drift.y;
    for (const p of this.params) y += p.a * Math.sin(p.k * (p.dx * X + p.dz * Z) - p.w * this.t + p.ph);
    return y;
  }
}

export const SKY_GLSL = /* glsl */`
uniform vec3 uSunDir; uniform vec3 uMoonDir; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunGlow; uniform vec3 uSunCol;
uniform float uMoonVis; uniform float uCloud; uniform float uStars; uniform float uTime; uniform vec2 uWindV; uniform float uHaze; uniform vec3 uCloudCol; uniform vec3 uCloudShade;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p, int oct){ float s=0., a=.5; for(int i=0;i<5;i++){ if(i>=oct) break; s+=a*vnoise(p); p=p*2.03+vec2(1.7,9.2); a*=.5;} return s; }
vec3 skyBase(vec3 d){
  float y = clamp(d.y, -0.2, 1.0);
  float t = pow(1.0 - max(y, 0.0), 2.6);
  vec3 c = mix(uZenith, uHorizon, t);
  float sd = max(dot(d, uSunDir), 0.0);
  c += uSunGlow * (pow(sd, 5.0) * (0.25 + 0.75 * t) + pow(sd, 48.0) * 0.55);
  float md = max(dot(d, uMoonDir), 0.0);
  c += vec3(0.16, 0.2, 0.3) * pow(md, 90.0) * uMoonVis;
  c = mix(c, uHorizon, uHaze * (0.3 + 0.7 * t));
  c += uHorizon * 0.10 * exp(-abs(d.y) * 16.0) * (1.0 - uHaze * 0.6);
  if (y < 0.0) c = mix(c, uHorizon * 0.85, clamp(-y * 6.0, 0.0, 1.0));
  return c;
}
vec4 clouds(vec3 d, int oct){
  if (d.y < 0.01) return vec4(0.0);
  vec2 p = d.xz / (d.y + 0.08) * 0.55 + uWindV * uTime;
  vec2 q = vec2(fbm(p * 0.45 + 3.1, 3), fbm(p * 0.45 + 7.7, 3));
  p += (q - 0.5) * 0.9;
  float n = fbm(p, oct);
  float th = 1.0 - uCloud * 0.95 - 0.02;
  float cov = smoothstep(th, th + 0.16 - uCloud * 0.06, n + uCloud * 0.25);
  float thick = clamp((n + uCloud * 0.25 - th) * 3.0, 0.0, 1.0);
  float ns = fbm(p + uSunDir.xz * 0.16, max(oct - 1, 1));
  float lit = clamp(0.62 + (ns - n) * 3.2, 0.0, 1.0);
  float sd = max(dot(d, uSunDir), 0.0);
  vec3 col = mix(uCloudShade * (1.0 - thick * 0.28), uCloudCol * 1.08, lit);
  col += uSunGlow * pow(sd, 7.0) * (0.35 + 0.9 * (1.0 - cov)) ;
  col += uCloudCol * pow(sd, 22.0) * (1.0 - thick) * 0.8;
  float fade = smoothstep(0.0, 0.14, d.y);
  return vec4(col, cov * fade);
}
`;

const skyVS = `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }`;
const skyFS = `${SKY_GLSL}
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  vec3 c = skyBase(d);
  // 별
  if (uStars > 0.01 && d.y > 0.0) {
    vec3 q = d * 260.0; vec3 i = floor(q);
    float h = fract(sin(dot(i, vec3(12.9898,78.233,37.719))) * 43758.5453);
    float st = step(0.9965, h) * smoothstep(0.5, 0.0, length(fract(q) - 0.5)) * (0.6 + 0.4 * sin(uTime * 3.0 + h * 90.0));
    c += vec3(st) * uStars * (1.0 - uCloud) * smoothstep(0.0, 0.2, d.y);
  }
  float sd = dot(d, uSunDir);
  c += uSunCol * smoothstep(0.99955, 0.9998, sd) * 6.0 * smoothstep(0.02, 0.09, uSunDir.y); // 지평선에 반쯤 걸린 해 원판은 서서히 사라지게
  float md = dot(d, uMoonDir);
  float disc = smoothstep(0.99955, 0.9997, md);
  c = mix(c, vec3(0.92, 0.93, 0.98) * (0.55 + 0.45 * uMoonVis), disc * clamp(uMoonVis * 1.4, 0.0, 1.0));
  if (d.y > 0.03) { // 높은 곳의 새털구름(권운)
    vec2 cp = d.xz / (d.y + 0.22) * vec2(0.55, 2.4) + uWindV * uTime * 1.7 + 11.0;
    float ci = fbm(cp * 1.25, 3); float cir = smoothstep(0.5, 0.86, ci) * (1.0 - uCloud * 0.75) * smoothstep(0.03, 0.3, d.y) * 0.4;
    float sdc = max(dot(d, uSunDir), 0.0);
    c = mix(c, uCloudCol * 1.04 + uSunGlow * pow(sdc, 6.0) * 0.5, cir);
  }
  vec4 cl = clouds(d, 5);
  c = mix(c, cl.rgb, cl.a * 0.92);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function skyUniforms() {
  return {
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
    uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunGlow: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() },
    uMoonVis: { value: 0 }, uCloud: { value: .3 }, uStars: { value: 0 }, uTime: { value: 0 }, uWindV: { value: new THREE.Vector2(.004, .002) }, uHaze: { value: .1 },
    uCloudCol: { value: new THREE.Color(1, 1, 1) }, uCloudShade: { value: new THREE.Color(.6, .65, .72) },
  };
}

export function makeSky(U: any) {
  const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: skyVS, fragmentShader: skyFS, side: THREE.BackSide, depthWrite: false, depthTest: true });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(9000, 48, 24), m);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}

// 타일링 가능한 물결 노멀맵 생성
function makeNormalMap(size = 256): THREE.DataTexture {
  const H = new Float32Array(size * size);
  const waves: number[][] = [];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    const kx = Math.round((rnd() - .5) * 2 * (2 + i * .55)), ky = Math.round((rnd() - .5) * 2 * (2 + i * .55));
    if (!kx && !ky) continue; const kl = Math.hypot(kx, ky);
    waves.push([kx, ky, rnd() * 6.283, 1 / Math.pow(kl, 1.25)]);
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let h = 0; const u = x / size, v = y / size;
    for (const [kx, ky, ph, a] of waves) h += a * Math.sin(6.2832 * (kx * u + ky * v) + ph);
    H[y * size + x] = h;
  }
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const hx = H[y * size + (x + 1) % size] - H[y * size + (x - 1 + size) % size];
    const hy = H[((y + 1) % size) * size + x] - H[((y - 1 + size) % size) * size + x];
    const nx = -hx * 2.2, ny = -hy * 2.2, nz = 1; const l = Math.hypot(nx, ny, nz);
    const i = (y * size + x) * 4;
    data[i] = (nx / l * .5 + .5) * 255; data[i + 1] = (ny / l * .5 + .5) * 255; data[i + 2] = (nz / l * .5 + .5) * 255; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// 동심원 격자 — 배 근처는 촘촘, 멀리는 성기게
function ringGeometry(rings: number, segs: number, rMax: number): THREE.BufferGeometry {
  const pos: number[] = []; const idx: number[] = [];
  pos.push(0, 0, 0);
  const k = Math.log(rMax / 1.2 + 1) / rings;
  for (let r = 1; r <= rings; r++) {
    const rad = 1.2 * (Math.exp(k * r) - 1);
    for (let s = 0; s < segs; s++) { const a = s / segs * Math.PI * 2; pos.push(Math.cos(a) * rad, 0, Math.sin(a) * rad); }
  }
  for (let s = 0; s < segs; s++) idx.push(0, 1 + (s + 1) % segs, 1 + s);
  for (let r = 1; r < rings; r++) for (let s = 0; s < segs; s++) {
    const a = 1 + (r - 1) * segs + s, b = 1 + (r - 1) * segs + (s + 1) % segs, c = 1 + r * segs + s, d = 1 + r * segs + (s + 1) % segs;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), rMax);
  return g;
}

const N_W = WAVES.length;
const oceanVS = /* glsl */`
uniform float uTime; uniform vec4 uW[${N_W}]; uniform vec3 uWp[${N_W}]; uniform vec2 uDrift; uniform vec3 uBoat;
varying vec3 vWorld; varying vec3 vNormal; varying float vCrest; varying float vDist;
void main(){
  vec3 p = position;
  float dist = length(p.xz);
  float fade = 1.0 - smoothstep(250.0, 1800.0, dist);
  // 배 아래는 파도 감쇠(갑판 침수 방지)
  vec2 bq = (p.xz - uBoat.xz) / vec2(2.6, 9.0);
  float hull = 1.0 - 0.75 * (1.0 - smoothstep(0.7, 1.3, length(bq)));
  vec3 g = vec3(0.0); vec3 N = vec3(0.0, 1.0, 0.0); float crest = 0.0;
  vec2 X = p.xz + uDrift;
  for (int i = 0; i < ${N_W}; i++) {
    vec2 D = uW[i].xy; float k = uW[i].z; float w = uW[i].w; float A = uWp[i].x * fade; float Q = uWp[i].y; float ph = uWp[i].z;
    float th = k * dot(D, X) - w * uTime + ph;
    float c = cos(th), s = sin(th);
    g.x += Q * A * D.x * c; g.z += Q * A * D.y * c; g.y += A * s;
    N.x -= D.x * k * A * c; N.z -= D.y * k * A * c; N.y -= Q * k * A * s;
    crest += A * s;
  }
  p += g * hull;
  vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
  vNormal = normalize(N);
  vCrest = crest; vDist = dist;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;
const oceanFS = /* glsl */`
${SKY_GLSL}
uniform sampler2D uNorm; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uFogCol; uniform float uFogD; uniform float uDayLight;
uniform vec2 uDrift; uniform float uWaveH; uniform float uAlpha; uniform vec3 uLampP[4]; uniform vec3 uLampC[4]; uniform vec3 uBoat; uniform float uFoamBoat;
uniform float uDetail; uniform vec3 uMoonCol; uniform float uMove; uniform float uRain;
varying vec3 vWorld; varying vec3 vNormal; varying float vCrest; varying float vDist;
void main(){
  vec3 V = normalize(cameraPosition - vWorld);
  float dist = length(cameraPosition - vWorld);
  vec2 wp = vWorld.xz + uDrift;
  vec3 n1 = texture2D(uNorm, wp * 0.045 + uTime * vec2(0.012, 0.009)).xyz * 2.0 - 1.0;
  vec3 n2 = texture2D(uNorm, wp * 0.13 - uTime * vec2(0.021, -0.017)).xyz * 2.0 - 1.0;
  vec3 n3 = texture2D(uNorm, wp * 0.41 + uTime * vec2(-0.05, 0.04)).xyz * 2.0 - 1.0;
  float df = uDetail * exp(-dist * 0.0035);
  float vCrestBoost = 0.0;
  vec3 N = normalize(vNormal + vec3(n1.x + n2.x * 0.8 + n3.x * 0.45 * exp(-dist*0.03), 0.0, n1.y + n2.y * 0.8 + n3.y * 0.45 * exp(-dist*0.03)) * 0.42 * df);
  // 빗방울 파문
  if (uRain > 0.01 && dist < 60.0) {
    vec2 rn = vec2(0.0); float dots = 0.0;
    for (int k = 0; k < 3; k++) {
      vec2 q = wp * 1.7 + float(k) * 7.31; vec2 id = floor(q); vec2 f = fract(q) - 0.5;
      float h = fract(sin(dot(id, vec2(127.1, 311.7)) + float(k) * 13.0) * 43758.5453);
      vec2 o = (vec2(fract(h * 13.1), fract(h * 71.7)) - 0.5) * 0.6; vec2 d = f - o; float r = length(d);
      float ph = fract(uTime * (0.8 + h * 0.5) + h * 7.0); float R = ph * 0.45;
      float ring = sin((r - R) * 60.0) * smoothstep(0.06, 0.0, abs(r - R)) * (1.0 - ph);
      rn += d / (r + 1e-3) * ring; dots += smoothstep(0.03, 0.0, r) * step(ph, 0.08);
    }
    float fadeR = uRain * exp(-dist * 0.06);
    N = normalize(N + vec3(rn.x, 0.0, rn.y) * 0.35 * fadeR);
    vCrestBoost = dots * fadeR;
  }
  float NdV = max(dot(N, V), 0.0);
  float fres = 0.02 + 0.98 * pow(1.0 - NdV, 5.0);
  vec3 R = reflect(-V, N); R.y = abs(R.y) * 0.95 + 0.02; R = normalize(R);
  vec3 refl = skyBase(R);
  #ifdef REFL_CLOUDS
  vec4 cl = clouds(R, 2); refl = mix(refl, cl.rgb, cl.a * 0.8);
  #endif
  // 물빛 (산란)
  float crest = clamp(vCrest / max(uWaveH, 0.1) * 0.5 + 0.5, 0.0, 1.0);
  float sunUp = clamp(uSunDir.y * 3.0 + 0.2, 0.0, 1.0);
  vec3 body = uDeep * (0.35 + 0.65 * uDayLight) + uShallow * (0.08 + 0.22 * crest) * uDayLight;
  float sss = pow(max(dot(V, -uSunDir) * 0.6 + 0.4, 0.0), 4.0) * crest * sunUp;
  vec3 tq = uShallow * vec3(0.75, 1.25, 1.12);
  body += tq * sss * 0.9;
  body += tq * pow(crest, 3.0) * 0.18 * uDayLight * (1.0 - NdV * 0.5);
  vec3 col = mix(body, refl, fres);
  // 태양·달 반짝임
  float sp = max(dot(R, uSunDir), 0.0);
  col += uSunCol * (pow(sp, 900.0) * 9.0 + pow(sp, 90.0) * 0.35) * sunUp * (1.0 - uCloud * 0.85);
  // 반짝이는 윤슬(블룸 대상)
  vec3 Rg = reflect(-V, normalize(N + vec3(n3.x, 0.0, n3.y) * 0.25));
  float gl = pow(max(dot(Rg, uSunDir), 0.0), 2400.0);
  col += uSunCol * gl * 26.0 * sunUp * (1.0 - uCloud * 0.9) * exp(-dist * 0.002);
  col += uSunCol * pow(max(dot(Rg, uSunDir), 0.0), 380.0) * 1.6 * sunUp * (1.0 - uCloud * 0.9) * exp(-dist * 0.003);
  float mp = max(dot(R, uMoonDir), 0.0);
  col += uMoonCol * (pow(mp, 500.0) * 5.0 + pow(mp, 40.0) * 0.12) * uMoonVis * (1.0 - uCloud * 0.8);
  // 집어등 반사·수중광
  for (int i = 0; i < 4; i++) {
    vec3 L = uLampP[i] - vWorld; float ld = length(L); L /= ld;
    float s = max(dot(R, L), 0.0);
    col += uLampC[i] * (pow(s, 160.0) * 3.0 + pow(s, 22.0) * 0.18) / (1.0 + ld * ld * 0.004);
    vec3 glow = uLampC[i] * (mix(uShallow, vec3(0.3, 0.34, 0.36), 0.55) * 0.8 + vec3(0.025)); /* v77: 집어등 민트빛 과다 완화 */
    col += glow * (0.32 * exp(-ld * 0.24) * (1.0 - fres) + 0.025 * exp(-ld * 0.08));
  }
  // 포말
  float fn = texture2D(uNorm, wp * 0.09 + vec2(uTime * 0.01)).x;
  float fn2 = texture2D(uNorm, wp * 0.31 - vec2(uTime * 0.02)).y;
  float foam = smoothstep(0.82, 1.0, crest + fn * 0.22) * smoothstep(0.45, 0.75, fn2) * clamp(uWaveH - 0.5, 0.0, 1.0) * 0.45;
  vec2 bq = (vWorld.xz - uBoat.xz) / vec2(2.15, 8.6);
  float bl = length(bq);
  foam += (smoothstep(0.88, 1.0, bl) * (1.0 - smoothstep(1.0, 1.25, bl))) * smoothstep(0.35, 0.8, fn2) * 0.55 * uFoamBoat;
  // 항적: 선미 뒤 V자 켈빈 파 + 프로펠러 물살 (배는 -z 방향으로 진행)
  if (uMove > 0.01) {
    float wz = vWorld.z - (uBoat.z + 7.0); float wx = abs(vWorld.x - uBoat.x);
    if (wz > 0.0) {
      float edge = 1.6 + wz * 0.36; float fall = exp(-wz * 0.012);
      float vline = exp(-pow((wx - edge) * 0.55, 2.0)) * smoothstep(0.3, 0.7, fn2 + 0.2);
      float prop = exp(-pow(wx * 0.75, 2.0)) * smoothstep(0.25, 0.65, fn + fn2 * 0.5) * exp(-wz * 0.02);
      foam += (vline * 1.25 + prop * 1.5) * fall * uMove;
    }
    // 뱃머리 하얀 물결
    float bz = vWorld.z - (uBoat.z - 8.0); float bx = abs(vWorld.x - uBoat.x);
    if (bz < 1.0 && bz > -6.0) foam += exp(-pow((bx - (0.9 - bz * 0.55)) * 1.6, 2.0)) * smoothstep(0.3, 0.7, fn2) * uMove * 0.9;
  }
  foam += vCrestBoost * 0.5;
  col = mix(col, vec3(0.9, 0.94, 0.96) * (0.12 + 0.88 * uDayLight) + uLampC[0] * 0.12, clamp(foam, 0.0, 0.85));
  // 안개
  float fogF = 1.0 - exp(-dist * uFogD);
  col = mix(col, uFogCol, clamp(fogF, 0.0, 1.0));
  float a = mix(uAlpha, 1.0, clamp(fres * 2.5 + dist / 45.0 + foam, 0.0, 1.0));
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function makeOcean(skyU: any, quality: number) {
  const U = {
    ...skyU,
    uW: { value: Array.from({ length: N_W }, () => new THREE.Vector4()) }, uWp: { value: Array.from({ length: N_W }, () => new THREE.Vector3()) },
    uDrift: { value: new THREE.Vector2() }, uNorm: { value: makeNormalMap(256) },
    uDeep: { value: new THREE.Color('#0e2f33') }, uShallow: { value: new THREE.Color('#2d6a68') }, uFogCol: { value: new THREE.Color() }, uFogD: { value: .0004 },
    uDayLight: { value: 1 }, uWaveH: { value: .6 }, uAlpha: { value: .85 }, uBoat: { value: new THREE.Vector3() }, uFoamBoat: { value: .6 },
    uLampP: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, -100, 0)) }, uLampC: { value: Array.from({ length: 4 }, () => new THREE.Color(0, 0, 0)) },
    uDetail: { value: 1 }, uMoonCol: { value: new THREE.Color(.75, .8, .95) }, uMove: { value: 0 }, uRain: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, vertexShader: oceanVS, fragmentShader: oceanFS, transparent: true, depthWrite: true,
    defines: quality >= 1 ? { REFL_CLOUDS: 1 } : {},
  });
  const rings = quality >= 2 ? 120 : quality >= 1 ? 90 : 64, segs = quality >= 2 ? 160 : quality >= 1 ? 120 : 84;
  const mesh = new THREE.Mesh(ringGeometry(rings, segs, 7000), mat);
  mesh.frustumCulled = false; mesh.renderOrder = 1;
  return { mesh, U };
}

export function syncWaves(U: any, wf: WaveField) {
  wf.params.forEach((p, i) => { U.uW.value[i].set(p.dx, p.dz, p.k, p.w); U.uWp.value[i].set(p.a, p.q, p.ph); });
  U.uDrift.value.copy(wf.drift); U.uWaveH.value = wf.h;
}

// ── 시간대별 하늘 팔레트 ──
const C = (h: string) => new THREE.Color(h);
const KEYS: [number, THREE.Color, THREE.Color, THREE.Color][] = [ // 태양 고도(도), 천정, 지평, 태양빛무리
  [-20, C('#03060d'), C('#0e1b2e'), C('#000000')],
  [-10, C('#060c1e'), C('#1c2440'), C('#2a1a2a')],
  [-4, C('#142a52'), C('#5a5070'), C('#a0503a')],
  [0, C('#2c4f84'), C('#d9835a'), C('#ff8a3a')],
  [5, C('#3a6aa8'), C('#f0b080'), C('#ffb060')],
  [14, C('#3b76bd'), C('#b9d3e8'), C('#ffe0b0')],
  [40, C('#2a69b8'), C('#bcd9ee'), C('#fff2d8')],
];
export function skyPalette(elev: number) {
  let i = 0; while (i < KEYS.length - 2 && elev > KEYS[i + 1][0]) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const t = THREE.MathUtils.clamp((elev - a[0]) / (b[0] - a[0]), 0, 1);
  return { zen: a[1].clone().lerp(b[1], t), hor: a[2].clone().lerp(b[2], t), glow: a[3].clone().lerp(b[3], t) };
}

// 빛무리 스프라이트 텍스처
let glowTex: THREE.Texture | null = null;
export function glowTexture(): THREE.Texture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.18, 'rgba(255,255,255,.7)'); gr.addColorStop(.5, 'rgba(255,255,255,.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}
export function glowSprite(color: string | THREE.Color, size: number, opacity = 1) {
  const m = new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(color as any), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const s = new THREE.Sprite(m); s.scale.setScalar(size); s.renderOrder = 3; return s;
}
