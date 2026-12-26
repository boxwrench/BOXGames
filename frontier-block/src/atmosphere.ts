import * as T from "three";
import { world } from "./surfaces";
const { night } = world;
export type Mood = "golden" | "dusk" | "night" | "fog" | "day";
interface Look {
  top: string;
  horizon: string;
  bottom: string;
  fog: string;
  density: number;
  hemi: [string, string, number];
  key: [string, number];
  fill: number;
  night: number;
  sea: string;
}
const LOOKS: Record<Mood, Look> = {
  golden: { top: "#2f7fd6", horizon: "#ffb766", bottom: "#3f97c0", fog: "#ffc48a", density: 0.0046, hemi: ["#cfe4ff", "#b89a78", 1.25], key: ["#ffb868", 4.1], fill: 0.8, night: 0.03, sea: "#1f8fc4" },
  dusk: { top: "#2c2470", horizon: "#ff6a5f", bottom: "#6a3f8f", fog: "#c25a80", density: 0.0052, hemi: ["#a892ff", "#a0506a", 1.1], key: ["#ff8a5a", 3], fill: 1, night: 0.95, sea: "#4a4fae" },
  night: { top: "#070d30", horizon: "#4a3f9f", bottom: "#1a2560", fog: "#232a6a", density: 0.005, hemi: ["#7f92ff", "#3a2f6a", 0.85], key: ["#a8c0ff", 1.25], fill: 0.8, night: 1.9, sea: "#1a3a86" },
  fog: { top: "#9fb4c8", horizon: "#eef0ea", bottom: "#b8ccd2", fog: "#dbe3e4", density: 0.0085, hemi: ["#eef5ff", "#b4a890", 1.7], key: ["#ffeeda", 2], fill: 0.6, night: 0.55, sea: "#7fb0bd" },
  day: { top: "#1f78e0", horizon: "#a8dcff", bottom: "#3fa0d0", fog: "#bfe4ff", density: 0.0038, hemi: ["#cfe8ff", "#b0b878", 1.1], key: ["#fff0d0", 3.9], fill: 0.6, night: 0.02, sea: "#1a94d2" },
};
/** The bay: rolling ripples, sky in the wave tops, and foam along the shore. */
function water() {
  const m = new T.MeshStandardMaterial({ roughness: 0.2 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: world.time, uNoise: world.noise, uSky: world.sky });
    s.vertexShader = "varying vec3 vAt;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz;");
    s.fragmentShader =
      /* glsl */ `uniform float uTime; uniform sampler2D uNoise; uniform vec3 uSky; varying vec3 vAt; vec2 sWave; float sFoam;
      float box(vec2 p, vec2 c, vec2 h) { vec2 q = abs(p - c) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }\n` +
      s.fragmentShader
        .replace(
          "#include <color_fragment>",
          /* glsl */ `#include <color_fragment>
          {
            vec2 p = vAt.xz;
            vec4 a = texture2D(uNoise, p * 0.05 + vec2(uTime * 0.012, uTime * 0.007)), b = texture2D(uNoise, p.yx * 0.021 - vec2(uTime * 0.005, -uTime * 0.008));
            float fade = 1.0 / (1.0 + length(fwidth(p)) * 2.0);
            sWave = (vec2(a.r, a.a) + vec2(b.a, b.r) - 1.0) * 0.55 * fade;
            float shore = min(min(box(p, vec2(0.0), vec2(23.8)), box(p, vec2(1.0, -34.0), vec2(30.0, 11.0))), min(box(p, vec2(-26.0, -18.0), vec2(4.0, 8.0)), (length((p - vec2(-39.0, -8.0)) / vec2(5.9, 3.2)) - 1.0) * 3.2));
            float lap = sin(shore * 2.2 - uTime * 1.3 + a.r * 7.0) * 0.5 + 0.5;
            sFoam = smoothstep(2.6, 0.0, shore) * smoothstep(0.45, 0.75, lap * 0.6 + a.a * 0.55);
            sFoam = max(sFoam, smoothstep(0.62, 0.72, b.r) * smoothstep(0.1, 0.0, texture2D(uNoise, p * vec2(0.05, 0.13) + uTime * 0.006).b) * 0.45);
            diffuseColor.rgb *= 0.62 + b.r * 0.5 + a.r * 0.3;
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.9, 1.35, 1.2) + 0.03, smoothstep(5.0, 0.0, shore));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.97, 1.0), sFoam);
          }`,
        )
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.9, sFoam);")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(normalize(vec3(sWave.x, 1.0, sWave.y)), 0.0)).xyz);")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += uSky * (0.05 + 0.6 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0)) * (1.0 - sFoam);");
  };
  return m;
}
/** Sky, sun, fog and sea. Changing mood fades everything over a couple of seconds. */
export class Atmosphere {
  readonly key: T.DirectionalLight;
  private sky: T.Mesh<T.SphereGeometry, T.ShaderMaterial>;
  private hemi = new T.HemisphereLight();
  private fill = new T.DirectionalLight("#8fb8ff", 0.7);
  private fog = new T.FogExp2("#ffffff", 0.005);
  private sea: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>;
  private stars: T.Points<T.BufferGeometry, T.PointsMaterial>;
  private look: Look = LOOKS.golden;
  private c = new T.Color();
  constructor(scene: T.Scene) {
    this.sky = new T.Mesh(
      new T.SphereGeometry(500, 32, 16),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { top: { value: new T.Color() }, horizon: { value: new T.Color() }, bottom: { value: new T.Color() }, sun: { value: new T.Color() }, uTime: world.time, uNoise: world.noise, uNight: world.night },
        vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader:
          /* glsl */ `uniform vec3 top, horizon, bottom, sun; uniform float uTime, uNight; uniform sampler2D uNoise; varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float h = d.y;
            vec3 c = h > 0.0 ? mix(horizon, top, pow(smoothstep(0.0, 0.5, h), 0.6)) : mix(horizon, bottom, smoothstep(0.0, 0.08, -h));
            if (h > 0.0) {
              // Two layers of cloud sliding past each other, lit from the sun's side.
              vec2 p = d.xz / (h + 0.16);
              float a = texture2D(uNoise, p * 0.06 + uTime * 0.0015).r * 0.65 + texture2D(uNoise, p * 0.17 - uTime * 0.001).r * 0.35;
              float cloud = smoothstep(0.5, 0.68, a) * smoothstep(0.02, 0.2, h);
              c = mix(c, mix(horizon, vec3(1.0), 0.45) * (1.0 - 0.72 * min(1.0, uNight * 0.6)), cloud * 0.8);
              float s = max(0.0, dot(d, normalize(vec3(-24.0, 14.0, -30.0))));
              c += sun * (smoothstep(0.9985, 0.9991, s) * 1.4 + pow(s, 90.0) * 0.35 + pow(s, 9.0) * 0.12);
            }
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.sky.renderOrder = -1;
    this.key = new T.DirectionalLight("#ffffff", 3);
    this.key.position.set(-24, 28, 12);
    this.key.castShadow = true;
    Object.assign(this.key.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 0.1, far: 110 });
    this.key.shadow.normalBias = 0.035;
    this.key.shadow.bias = -0.0004;
    this.fill.position.set(20, 12, -18);
    this.sea = new T.Mesh(new T.PlaneGeometry(1400, 1400), water());
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.y = -2.3;
    const dots = (n: number, place: () => number[], size: number, color: string) => {
      const p = new T.Points(
        new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(Array.from({ length: n }, place).flat(), 3)),
        new T.PointsMaterial({ size, color: new T.Color(color).multiplyScalar(2), transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false, sizeAttenuation: size < 1 }),
      );
      p.frustumCulled = false;
      return p;
    };
    this.stars = dots(260, () => {
      const a = Math.random() * 6.283,
        h = 0.12 + Math.random() * 0.8;
      return [Math.cos(a) * 420 * Math.sqrt(1 - h * h), h * 420, Math.sin(a) * 420 * Math.sqrt(1 - h * h)];
    }, 1.6, "#ffffff");
    scene.fog = this.fog;
    scene.add(this.sky, this.hemi, this.key, this.fill, this.sea, this.stars);
    this.update(99);
  }
  set(mood: Mood, now = false) {
    this.look = LOOKS[mood];
    if (now) this.update(99);
  }
  update(dt: number, camera?: T.Vector3) {
    const k = 1 - Math.exp(-dt * 2.2),
      l = this.look,
      to = (color: T.Color, hex: string) => color.lerp(this.c.set(hex), k),
      u = this.sky.material.uniforms;
    to(u.top.value, l.top);
    to(u.horizon.value, l.horizon);
    to(u.bottom.value, l.bottom);
    to(this.fog.color, l.fog);
    to(this.hemi.color, l.hemi[0]);
    to(this.hemi.groundColor, l.hemi[1]);
    to(this.key.color, l.key[0]);
    to(this.sea.material.color, l.sea);
    this.fog.density += (l.density - this.fog.density) * k;
    this.hemi.intensity += (l.hemi[2] - this.hemi.intensity) * k;
    this.key.intensity += (l.key[1] - this.key.intensity) * k;
    this.fill.intensity += (l.fill - this.fill.intensity) * k;
    night.value += (l.night - night.value) * k;
    // Glass and water mirror a bit of both ends of the sky.
    world.sky.value.copy(u.horizon.value).lerp(u.top.value, 0.45);
    u.sun.value.copy(this.key.color);
    if (dt < 1) world.time.value += dt;
    this.stars.material.opacity = Math.max(0, night.value - 0.9);
    if (camera) {
      this.sky.position.copy(camera);
      this.stars.position.copy(camera);
    }
  }
}
