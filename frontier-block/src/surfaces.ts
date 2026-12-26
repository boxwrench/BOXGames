import * as T from "three";
/** What things are made of. The shader below draws each one, so the models stay simple and there are no textures to download. */
export const SURFACES = ["plain", "brick", "siding", "plaster", "window", "asphalt", "grass", "slabs", "shingle", "leaves", "tower", "paint", "gloss", "wood", "ribbed", "face", "metal", "crystal", "stone", "pages", "fur"] as const;
export type Surface = (typeof SURFACES)[number];
/** Shared by every surface at once; the atmosphere and the game loop drive them. */
export const world = {
  /** How strongly windows, lamps and signs glow. */
  night: { value: 0.12 },
  time: { value: 0 },
  /** What the windows and the bay reflect. */
  sky: { value: new T.Color("#ffb766") },
  noise: { value: makeNoise() },
};
/** A small tiling texture: r = soft clouds, g = fine grain, b = crack lines, a = blotches. */
function makeNoise() {
  const N = 256,
    data = new Uint8Array(N * N * 4);
  let s = 7;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0), s / 4294967296),
    lattice = (n: number) => Float32Array.from({ length: n * n }, rnd),
    layers = [4, 8, 16, 32, 64].map((n) => ({ n, v: lattice(n) })),
    other = [6, 12, 24].map((n) => ({ n, v: lattice(n) }));
  const at = ({ n, v }: { n: number; v: Float32Array }, x: number, y: number) => {
    const u = (x / N) * n,
      w = (y / N) * n,
      i = Math.floor(u),
      j = Math.floor(w),
      f = (t: number) => t * t * (3 - 2 * t),
      a = f(u - i),
      b = f(w - j),
      g = (p: number, q: number) => v[(q % n) * n + (p % n)];
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
  };
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const k = (y * N + x) * 4,
        soft = at(layers[0], x, y) * 0.45 + at(layers[1], x, y) * 0.28 + at(layers[2], x, y) * 0.17 + at(layers[3], x, y) * 0.1,
        ridge = at(other[0], x, y) * 0.5 + at(other[1], x, y) * 0.32 + at(other[2], x, y) * 0.18;
      data[k] = soft * 255;
      data[k + 1] = (rnd() * 0.6 + at(layers[4], x, y) * 0.4) * 255;
      data[k + 2] = Math.min(1, Math.abs(ridge - 0.5) * 9) * 255;
      data[k + 3] = at(layers[2], x, y) * 255;
    }
  const t = new T.DataTexture(data, N, N);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
const VERTEX = /* glsl */ `
attribute vec3 glow;
attribute vec4 face;
attribute float kind;
varying vec3 vGlow, vSolid, vWorldAt, vWorldN, vFacing;
varying vec4 vFace;
flat varying float vKind;
`;
const PARS = /* glsl */ `
uniform float uNight, uTime, uDamage;
uniform vec3 uSky;
uniform sampler2D uNoise;
varying vec3 vGlow, vSolid, vWorldAt, vWorldN, vFacing;
varying vec4 vFace;
flat varying float vKind;
float sRough = -1.0, sHeight = 0.0, sGlow = 1.0;
vec3 sShine = vec3(0.0);
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// Evenly spaced lines, softened to nothing when they get thinner than a pixel.
float lines(float x, float gap, float w, float fw) {
  float d = abs(fract(x / gap - 0.5) - 0.5) * gap;
  return (1.0 - smoothstep(w, w + fw, d)) * min(1.0, 2.5 * w / fw) * (1.0 - smoothstep(gap * 0.35, gap * 0.9, fw));
}
`;
const COLOR = /* glsl */ `
{
  int k = int(floor(vKind + 0.001));
  float seed = fract(vKind), wall = abs(vFacing.y) < 0.6 ? 1.0 : 0.0;
  bool flatFace = vFace.z > 0.0;
  vec2 solid = wall < 0.5 ? vSolid.xz : (abs(vFacing.x) > abs(vFacing.z) ? vSolid.zy : vSolid.xy),
    p = flatFace ? vFace.xy : solid,
    fw = max(fwidth(p), vec2(1e-4));
  float px = max(fw.x, fw.y);
  vec4 big = texture2D(uNoise, (solid + seed * 9.0) * 0.045), small = texture2D(uNoise, (solid + seed * 5.0) * 0.31);
  vec3 col = diffuseColor.rgb;
  float edge = flatFace ? min(vFace.z - abs(p.x), vFace.w - abs(p.y)) : 1.0;
  float speck = small.g - 0.5, cloudy = big.r - 0.5;
  bool isWall = k == 1 || k == 2 || k == 3;
  if (k == 1) {
    float row = floor(p.y / 0.135), x = p.x + mod(row, 2.0) * 0.17;
    float mortar = max(lines(p.y, 0.135, 0.012, fw.y), lines(x, 0.34, 0.012, fw.x)) * wall;
    float each = hash(vec2(floor(x / 0.34), row) + seed * 31.0) - 0.5;
    col *= 1.0 + each * 0.34 * (1.0 - smoothstep(0.08, 0.3, px)) + speck * 0.16;
    col = mix(col, mix(col, vec3(0.86, 0.8, 0.72), 0.55), mortar);
    sHeight = -mortar * 0.018;
    sRough = 0.92;
  } else if (k == 2) {
    float s = fract(p.y / 0.12), fade = 1.0 - smoothstep(0.05, 0.13, px);
    col *= 1.0 + ((s - 0.5) * 0.12 - (1.0 - smoothstep(0.0, 0.22, s)) * 0.3 * wall) * fade + speck * 0.07;
    sRough = 0.66;
  } else if (k == 3) {
    float streak = texture2D(uNoise, vec2(solid.x * 0.22 + seed, solid.y * 0.02)).r - 0.5;
    col *= 1.0 + speck * 0.14 + cloudy * 0.25 + streak * 0.22 * wall;
    sHeight = small.g * 0.006;
    sRough = 0.9;
  } else if (k == 4) {
    // Glass: a reflected sky, blinds or curtains behind it, and glazing bars in front.
    vec2 q = flatFace ? p / vFace.zw : vec2(0.0);
    float drop = 1.0 - 2.0 * hash(vec2(seed, 3.0)), style = hash(vec2(seed, 7.0));
    float blind = style < 0.55 ? smoothstep(drop - 0.03, drop + 0.03, q.y) : style < 0.8 ? smoothstep(0.42, 0.5, abs(q.x) + q.y * 0.12) : 0.0;
    float slat = 0.85 + 0.15 * step(0.5, fract(p.y / 0.05));
    vec3 cloth = mix(vec3(0.95, 0.9, 0.78), vec3(0.72, 0.42, 0.38), step(0.72, hash(vec2(seed, 11.0))));
    col = mix(col * (0.55 + 0.35 * q.y), cloth * slat * 0.62, blind * 0.8);
    float bars = max(1.0 - smoothstep(0.012, 0.012 + fw.x, abs(p.x)), 1.0 - smoothstep(0.012, 0.012 + fw.y, abs(p.y - vFace.w * 0.15)));
    bars *= step(vFace.z, 0.42);
    float broken = uDamage > 0.02 && hash(vec2(seed, 19.0)) < uDamage * 0.9 ? 1.0 : 0.0;
    vec3 ray = normalize(vWorldAt - cameraPosition), up = reflect(ray, normalize(vWorldN));
    float fres = pow(1.0 - abs(dot(ray, normalize(vWorldN))), 3.0);
    float sheen = smoothstep(0.35, 0.6, texture2D(uNoise, vec2(up.x + up.y, up.z) * 0.22 + vWorldAt.xz * 0.012).r);
    sShine = uSky * (0.06 + 0.26 * sheen + 0.5 * fres) * (1.0 - broken) * (1.0 - bars);
    col = mix(col, vec3(0.93, 0.9, 0.84), bars * (1.0 - broken));
    float jag = smoothstep(0.35, 0.4, small.b + abs(q.x) * 0.3);
    col = mix(col, mix(vec3(0.6, 0.7, 0.74), vec3(0.03, 0.035, 0.05), jag), broken);
    if (flatFace) col *= 0.55 + 0.45 * smoothstep(0.0, 0.09, vFace.w - p.y);
    sGlow = (1.0 - bars) * (0.75 + 0.35 * q.y) * mix(1.0, 0.72 * slat, blind) * (1.0 - broken * 0.85);
    sRough = 0.16;
  } else if (k == 5) {
    float patchy = smoothstep(0.6, 0.62, big.a), crack = 1.0 - smoothstep(0.02, 0.1, texture2D(uNoise, solid * 0.11).b);
    col *= 1.0 + speck * 0.42 + cloudy * 0.55 - patchy * 0.13 - crack * 0.32;
    sHeight = small.g * 0.01;
    sRough = 0.94 - patchy * 0.14;
  } else if (k == 6) {
    float tuft = texture2D(uNoise, solid * 0.6).g - 0.5;
    col *= 1.0 + tuft * 0.5 + cloudy * 0.6;
    col = mix(col, col * vec3(1.25, 1.12, 0.6), smoothstep(0.5, 0.75, big.a) * 0.45);
    sHeight = tuft * 0.03;
    sRough = 1.0;
  } else if (k == 7) {
    float gap = max(lines(solid.x, 0.72, 0.014, fw.x), lines(solid.y, 0.72, 0.014, fw.y)) * (1.0 - wall);
    col *= 1.0 + (hash(floor(solid / 0.72)) - 0.5) * 0.12 + speck * 0.16 + cloudy * 0.25 - gap * 0.38;
    sHeight = -gap * 0.015;
    sRough = 0.9;
  } else if (k == 8) {
    float slope = flatFace ? p.y : (wall > 0.5 ? solid.y : solid.x), across = flatFace ? p.x : (wall > 0.5 ? solid.x : solid.y);
    float row = floor(slope / 0.13), s = fract(slope / 0.13), x = across + mod(row, 2.0) * 0.1, fade = 1.0 - smoothstep(0.06, 0.16, px);
    col *= 1.0 + ((hash(vec2(floor(x / 0.2), row)) - 0.5) * 0.34 - (1.0 - smoothstep(0.0, 0.25, s)) * 0.32 - lines(x, 0.2, 0.01, px) * 0.2) * fade + speck * 0.12;
    sRough = 0.86;
  } else if (k == 9) {
    vec4 lf = texture2D(uNoise, solid * 0.3 + seed);
    float leaf = mix(lf.a, lf.g, 0.3);
    col *= 0.72 + leaf * 0.5 + vFacing.y * 0.2 + cloudy * 0.3;
    col = mix(col, col * vec3(1.35, 1.2, 0.6), smoothstep(0.62, 0.8, leaf) * 0.5);
    sHeight = lf.a * 0.09;
    sRough = 0.95;
  } else if (k == 10) {
    // The far skyline: a grid of windows on every wall, some of them working late.
    vec2 cell = vec2(0.34, 0.46), id = floor(solid / cell), f = fract(solid / cell);
    float pane = smoothstep(0.14, 0.2, f.x) * (1.0 - smoothstep(0.8, 0.86, f.x)) * smoothstep(0.2, 0.26, f.y) * (1.0 - smoothstep(0.84, 0.9, f.y)) * wall;
    float h = hash(id + floor(seed * 50.0));
    col *= 1.0 + speck * 0.1 + cloudy * 0.3;
    col = mix(col, mix(col * 0.36, uSky * 0.55, 0.3 + 0.4 * h), pane);
    sShine = mix(vec3(1.0, 0.72, 0.36), vec3(0.62, 0.85, 1.0), step(0.8, fract(h * 7.0))) * pane * step(0.52, h) * uNight * 0.75;
    sRough = mix(0.85, 0.3, pane);
  } else if (k == 11) {
    float worn = smoothstep(0.5, 0.72, small.g * 0.55 + big.a * 0.55);
    col = mix(col, vec3(0.2, 0.215, 0.24), worn * 0.7) * (1.0 + speck * 0.14);
    sRough = 0.85;
  } else if (k == 12) {
    float fres = pow(1.0 - abs(dot(normalize(vWorldAt - cameraPosition), normalize(vWorldN))), 3.0);
    sShine = uSky * (0.05 + 0.4 * fres + 0.1 * max(0.0, vWorldN.y));
    sRough = 0.28;
  } else if (k == 13) {
    float grain = texture2D(uNoise, vec2(p.x * 1.4, p.y * 0.12) + seed).g - 0.5;
    col *= 1.0 + grain * 0.5 - lines(p.x, 0.16, 0.01, fw.x) * 0.35;
    sRough = 0.85;
  } else if (k == 14) {
    float r = sin(p.x * 6.2832 / 0.12) * (1.0 - smoothstep(0.03, 0.1, px));
    col *= 1.0 + r * 0.13 + speck * 0.12 + cloudy * 0.2;
    sHeight = r * 0.008;
    sRough = 0.45;
  } else if (k == 15) {
    // Every local shares one model tinted by shirt colour; faces get a skin tone of their own instead.
    float tone = fract(dot(col, vec3(7.1, 3.7, 5.3)));
    col = mix(vec3(0.86, 0.6, 0.42), vec3(0.3, 0.16, 0.09), tone * tone);
  } else {
    col *= 1.0 + speck * 0.08 + cloudy * 0.16;
  }
  if (flatFace && k != 5 && k != 6 && k != 7 && k != 11) {
    // Worn, light-catching edges; walls also sit in the shade of the ledge above them.
    float bevel = (1.0 - smoothstep(0.0, 0.028 + px * 0.5, edge)) * step(0.05, min(vFace.z, vFace.w));
    if (!isWall && k != 4) col *= 1.0 + bevel * 0.2;
    if (isWall && wall > 0.5) {
      col *= mix(0.62, 1.0, smoothstep(0.0, 0.2, vFace.w - p.y)) * mix(0.8, 1.0, smoothstep(0.0, 0.16, vFace.w + p.y));
      col *= mix(0.86, 1.0, smoothstep(0.0, 0.1, vFace.z - abs(p.x)));
    }
  }
  if (uDamage > 0.02 && k != 4) {
    float crack = 1.0 - smoothstep(0.03, 0.05 + uDamage * 0.13, texture2D(uNoise, solid * 0.17 + 0.31).b);
    float soot = smoothstep(0.75 - uDamage * 0.4, 1.0, big.a + small.r * 0.35);
    col *= 1.0 - crack * 0.72 * min(1.0, uDamage * 2.0) - soot * 0.35;
  }
  // Clouds drifting between the sun and the city.
  col *= 0.86 + 0.24 * smoothstep(0.3, 0.62, texture2D(uNoise, vWorldAt.xz * 0.011 + vec2(uTime * 0.004, uTime * 0.002)).r);
  diffuseColor.rgb = max(col, 0.0);
}
`;
const NORMAL = /* glsl */ `
{
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 g = sign(det) * (dFdx(sHeight) * r1 + dFdy(sHeight) * r2);
  normal = normalize(abs(det) * normal - g * 1.4);
}
`;
/** The one material everything baked uses. `damage` (0–1) cracks the walls and breaks the windows. */
export function clay(roughness = 0.78, metalness = 0) {
  const damage = { value: 0 },
    m = new T.MeshStandardMaterial({ vertexColors: true, roughness, metalness });
  m.userData.damage = damage;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uNight: world.night, uTime: world.time, uSky: world.sky, uNoise: world.noise, uDamage: damage });
    s.vertexShader =
      VERTEX +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vGlow = glow; vFace = face; vKind = kind; vSolid = position; vFacing = normal;
        mat4 toWorld = modelMatrix;
        #ifdef USE_INSTANCING
          toWorld = modelMatrix * instanceMatrix;
        #endif
        vWorldAt = (toWorld * vec4(position, 1.0)).xyz;
        vWorldN = mat3(toWorld) * normal;`,
      );
    s.fragmentShader =
      PARS +
      s.fragmentShader
        .replace("#include <color_fragment>", "#include <color_fragment>\n" + COLOR)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif (sRough >= 0.0) roughnessFactor = min(sRough, roughness + 0.25);")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + NORMAL)
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow * uNight * sGlow + sShine;");
  };
  m.customProgramCacheKey = () => "clay2";
  return m;
}
export interface Hide {
  bump: number;
  roughness: number;
  clearcoat: number;
  iridescence?: number;
  /** How bright the light around the silhouette is. */
  rim?: number;
}
/** What the monsters are made of: their own skin, plus gloss, metal, crystal, stone and page edges where a part asks for it. */
export function hide(o: Hide) {
  const m = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: o.roughness, clearcoat: o.clearcoat, clearcoatRoughness: 0.25, iridescence: o.iridescence ?? 0, iridescenceIOR: 1.4, iridescenceThicknessRange: [120, 420] });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uNoise: world.noise, uSky: world.sky, uTime: world.time, uBump: { value: o.bump }, uRim: { value: o.rim ?? 0.8 } });
    s.vertexShader =
      "attribute vec3 glow; attribute float kind; varying vec3 vSolid, vFacing, vGlow; flat varying float vKind;\n" +
      s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvSolid = position; vFacing = normal; vGlow = glow; vKind = kind;");
    s.fragmentShader =
      "uniform sampler2D uNoise; uniform vec3 uSky; uniform float uBump, uRim, uTime; varying vec3 vSolid, vFacing, vGlow; flat varying float vKind; float sHeight = 0.0, sRough = -1.0, sMetal = 0.0; int sKind;\n" +
      s.fragmentShader
        .replace(
          "#include <color_fragment>",
          /* glsl */ `#include <color_fragment>
          {
            sKind = int(floor(vKind + 0.001));
            vec3 a = abs(vFacing);
            vec2 q = a.y > 0.6 ? vSolid.xz : (a.x > a.z ? vSolid.zy : vSolid.xy);
            vec4 n = texture2D(uNoise, q * 0.5 + fract(vKind)), b = texture2D(uNoise, q * 0.12);
            if (sKind == 12) sRough = 0.12;
            else if (sKind == 13) diffuseColor.rgb *= 0.7 + 0.5 * texture2D(uNoise, vec2(q.x * 1.6, q.y * 0.15)).g;
            else if (sKind == 16) { sRough = 0.3; sMetal = 0.75; diffuseColor.rgb *= 0.9 + n.g * 0.2; }
            else if (sKind == 17) { sRough = 0.1; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), smoothstep(0.55, 0.8, n.r) * 0.35); }
            else if (sKind == 18) { sHeight = (n.g * 0.5 + n.a) * 0.06; sRough = 0.95; diffuseColor.rgb *= 0.7 + n.a * 0.35 + n.g * 0.25; }
            else if (sKind == 19) {
              // Page edges on the sides, clean paper on the face.
              float side = 1.0 - smoothstep(0.55, 0.8, a.z), f = fwidth(q.x) + fwidth(q.y);
              float line = 0.5 + 0.5 * sin((a.x > 0.6 ? vSolid.z : vSolid.y) * 95.0);
              diffuseColor.rgb *= 1.0 - side * line * 0.34 * (1.0 - smoothstep(0.02, 0.07, f)) - n.a * 0.05;
              sRough = 0.95;
            } else if (sKind == 20) {
              // One of a stack of shells: only the strands long enough to reach this layer are drawn.
              float layer = fract(vKind);
              vec2 h = q * 11.0 + (n.ra - 0.5) * 2.2 + vec2(0.0, layer * 0.55), cell = floor(h), f = fract(h) - 0.5;
              float tall = 0.45 + 0.55 * fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
              if (layer > 0.03 && length(f) > 0.72 * (1.0 - layer / tall)) discard;
              diffuseColor.rgb *= 0.66 + 0.4 * layer + 0.1 * b.r;
              sRough = 1.0;
            } else {
              sHeight = (n.r + n.a * 0.4) * uBump;
              diffuseColor.rgb *= 0.9 + n.g * 0.06 + n.a * 0.06 + b.r * 0.12;
            }
          }`,
        )
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif (sRough >= 0.0) roughnessFactor = sRough;")
        .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = sMetal;")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + NORMAL)
        .replace(
          "#include <emissivemap_fragment>",
          /* glsl */ `#include <emissivemap_fragment>
          {
            float fres = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
            // Crystals glow from inside; lamps and eyes breathe a little.
            totalEmissiveRadiance += vGlow * (sKind == 17 ? 0.22 + 0.5 * fres : 1.15 + 0.2 * sin(uTime * 3.0));
            totalEmissiveRadiance += mix(uSky, vec3(1.0), 0.25) * fres * uRim * 0.32;
            if (sKind == 12 || sKind == 17) totalEmissiveRadiance += uSky * 0.35 * smoothstep(0.55, 0.62, texture2D(uNoise, normal.xy * 0.3 + 0.2).r);
          }`,
        );
  };
  m.customProgramCacheKey = () => "hide2";
  return m;
}
