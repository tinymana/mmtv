// Five places for the music to live. Each one is { scene, cam, enter(song, pal), frame(t, dt, s) }.
// s is the sound: s.spec (64 bands), s.wave, s.bass, s.mid, s.high, s.level, s.beat, s.beats
import * as THREE from 'three'
import { N } from './sound.js'

const C = h => new THREE.Color(h)
const PINK = '#ff1fa8', CYAN = '#00e5ff', YELLOW = '#ffe600', PURPLE = '#8a2be2'
// night: the dark. a, b, c: the three loud colors. fur: root and tip
export const PALETTES = [
  { night: '#160530', a: PINK, b: CYAN, c: YELLOW, fur: ['#3d0a78', '#c43bff'] },
  { night: '#03202e', a: CYAN, b: YELLOW, c: PINK, fur: ['#00475c', '#2ff3ff'] },
  { night: '#2b0520', a: YELLOW, b: PINK, c: CYAN, fur: ['#8c0a4c', '#ff5cb8'] },
  { night: '#0a0b3a', a: PURPLE, b: CYAN, c: PINK, fur: ['#1a1290', '#6f7bff'] },
  { night: '#2a1200', a: '#ff7a1a', b: YELLOW, c: CYAN, fur: ['#8a2500', '#ffae2b'] }
]
const rnd = (() => { let s = 20261216; return () => ((s = Math.imul(s ^ s >>> 15, 2246822519) + 1 | 0) >>> 0) / 4294967296 })()
const ease = (v, to, dt, speed) => v + (to - v) * Math.min(1, dt * speed)

// the sound, as a texture every shader can read: row 0 is the spectrum, and it scrolls into history
const ROWS = 192
class SoundTexture {
  constructor() {
    this.now = new THREE.DataTexture(new Float32Array(N), N, 1, THREE.RedFormat, THREE.FloatType)
    this.past = new THREE.DataTexture(new Float32Array(N * ROWS), N, ROWS, THREE.RedFormat, THREE.FloatType)
    for (const t of [this.now, this.past]) { t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true }
    this.past.wrapT = THREE.RepeatWrapping; this.row = 0; this.due = 0
  }
  frame(dt, s) {
    this.now.image.data.set(s.spec); this.now.needsUpdate = true
    this.due += dt
    while (this.due > 1 / 30) {
      this.due -= 1 / 30; this.row = (this.row + 1) % ROWS
      const d = this.past.image.data, o = this.row * N
      for (let i = 0; i < N; i++) d[o + i] = (s.spec[i] * 2 + s.spec[Math.max(0, i - 1)] + s.spec[Math.min(N - 1, i + 1)]) / 4
      this.past.needsUpdate = true
    }
  }
}
export const heard = new SoundTexture()

const DOTS = `
float dots(vec2 p, float size){ vec2 g = fract(p) - .5; vec2 h = fract(p + .5) - .5; float d = min(length(g), length(h)); return smoothstep(size, size - .05, d); }`
const HASH = `float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`

function backdrop(scene, frag, uniforms) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms,
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: frag }))
  m.frustumCulled = false; m.renderOrder = -10; scene.add(m); return m
}

// ------------------------------------------------------------------ 1. FUZZ: the furry creature from the logo, and its friends
export class Fuzz {
  constructor() {
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 100)
    this.u = { night: { value: C('#160530') }, a: { value: C(PINK) }, b: { value: C(CYAN) }, c: { value: C(YELLOW) }, t: { value: 0 }, bass: { value: 0 }, beat: { value: 0 } }
    backdrop(this.scene, `varying vec2 v; uniform vec3 night,a,b,c; uniform float t,bass,beat; ${DOTS}
      float tri(vec2 p, vec2 at, float r, float s){ p -= at; float k = cos(r), j = sin(r); p = mat2(k,-j,j,k) * p; p /= s; float d = max(abs(p.x) * .866 + p.y * .5, -p.y); return d - .5; }
      void main(){ vec2 p = (v - .5) * vec2(1.7778, 1.);
        vec3 col = mix(night * 1.5, night * .6, length(p) * .9);
        float big = tri(p, vec2(0., -.04), 3.14159, 1.02 + bass * .10);
        float edge = smoothstep(.034, .026, abs(big - .02));
        float ins = smoothstep(.004, -.004, big);
        col = mix(col, b * (.50 + .16 * bass), ins);
        col = mix(col, night * .55, ins * dots(p * 21. + vec2(t * .12, 0.), .24 + .12 * bass));
        col = mix(col, a * 1.25, edge);
        for (int i = 0; i < 9; i++) { float f = float(i); vec2 at = vec2(sin(f * 2.4) * .98, fract(f * .37 + t * .018 * (1. + fract(f * .61))) * 1.5 - .75);
          if (abs(at.x) < .52) at.x += sign(at.x + .001) * .46;
          float d = tri(p, at, f + t * (.14 + .1 * fract(f * .7)), .055 + .03 * fract(f * .53));
          vec3 k = mod(f, 3.) < 1. ? c : (mod(f, 3.) < 2. ? a : b);
          col = mix(col, k * .9, smoothstep(.12, .04, abs(d + .08)) * .85); }
        gl_FragColor = vec4(col, 1.); }`, this.u)
    this.fuzzies = [this.make(24000, 1.42, 0)]
    for (let i = 0; i < 6; i++) this.fuzzies.push(this.make(3200, 0.33 + 0.1 * (i % 3), i + 1))
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-2, 4, 6); this.scene.add(key, new THREE.AmbientLight(0xcfc0ff, 0.9)); this.bloom = 0.12
    this.look = new THREE.Vector2(); this.lookTo = new THREE.Vector2(); this.next = 0; this.blink = 3; this.lid = 0; this.spin = 0
  }
  make(count, R, id) {
    const g = new THREE.Group(), geo = new THREE.InstancedBufferGeometry(), cone = new THREE.CylinderGeometry(0, 1, 1, 4, 4, true); cone.translate(0, 0.5, 0)
    geo.index = cone.index; geo.setAttribute('position', cone.attributes.position)
    const dir = new Float32Array(count * 3), r = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {            // evenly over the ball, then shaken a little
      const y = 1 - 2 * (i + 0.5) / count, a = i * 2.399963 + rnd() * 0.4, s = Math.sqrt(1 - y * y)
      dir.set([Math.cos(a) * s, y, Math.sin(a) * s], i * 3); r.set([rnd(), rnd(), rnd(), rnd()], i * 4)
    }
    geo.setAttribute('dir', new THREE.InstancedBufferAttribute(dir, 3)); geo.setAttribute('r', new THREE.InstancedBufferAttribute(r, 4)); geo.instanceCount = count
    const u = { spec: { value: heard.now }, t: { value: 0 }, R: { value: R }, root: { value: C('#3d0a78') }, tip: { value: C('#c43bff') }, hot: { value: C(PINK) }, beat: { value: 0 }, sway: { value: new THREE.Vector3() }, id: { value: id } }
    const fur = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: `
      attribute vec3 dir; attribute vec4 r; uniform sampler2D spec; uniform float t, R, beat, id; uniform vec3 sway; varying float h; varying vec3 n; varying float loud; varying float k;
      void main(){
        h = position.y; n = normalize(dir); k = r.y;
        float az = abs(atan(n.x, n.z)) / 3.14159;                     // the face hears the bass, the back hears the highs
        loud = texture2D(spec, vec2(clamp(az * .55 + (n.y * .5 + .5) * .42, .01, .99), .5)).r;
        float L = R * (.30 + .24 * r.x) * (1. + loud * .85 + beat * .14);
        vec3 side = normalize(cross(n, vec3(.13, 1., .21))), up = cross(side, n);
        float w = R * .0145 * (1. - h * h) * (.75 + r.z * .5);
        vec3 p = n * (R * .96 + L * h) + (side * position.x + up * position.z) * w * 1.6;
        vec3 wind = vec3(sin(t * 2.1 + n.y * 4. + r.w * 5.), sin(t * 1.7 + n.x * 4. + r.x * 4.), cos(t * 1.9 + n.z * 4.)) * .13;
        p += (wind + vec3(0., -.42, 0.) * (1. - loud * .7) + sway + (r.xyz - .5) * .5) * h * h * L;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); n = normalize(mat3(modelMatrix) * n); }`, fragmentShader: `
      uniform vec3 root, tip, hot; uniform float beat; varying float h; varying vec3 n; varying float loud; varying float k;
      void main(){
        float l = .5 + .5 * dot(n, normalize(vec3(-.35, .75, .55)));
        vec3 c = mix(root * .35, mix(root, tip, .55 + k * .45), smoothstep(0., .8, h)); c = mix(c, hot, smoothstep(.45, 1., h) * smoothstep(.35, 1., loud) * .85);
        c *= .28 + l * 1.15; c += tip * pow(1. - abs(n.z), 3.) * .22 * h;
        gl_FragColor = vec4(c, 1.); }` }))
    fur.frustumCulled = false
    const skin = new THREE.Mesh(new THREE.SphereGeometry(R * 0.97, 32, 24), new THREE.MeshBasicMaterial({ color: 0x0c0218 }))
    g.add(skin, fur)
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f0ff, roughness: 0.6 }), black = new THREE.MeshBasicMaterial({ color: 0x030106 }), glint = new THREE.MeshBasicMaterial({ color: 0xffffff })
    const eyes = [-1, 1].map(s => {
      const eye = new THREE.Group(), E = R * 0.36
      eye.add(new THREE.Mesh(new THREE.SphereGeometry(E, 40, 28), white))
      const aim = new THREE.Group(), pupil = new THREE.Mesh(new THREE.SphereGeometry(E * 0.46, 28, 20), black); pupil.scale.z = 0.35; pupil.position.z = E * 0.9; const g1 = new THREE.Mesh(new THREE.SphereGeometry(E * 0.11, 16, 12), glint); g1.position.set(-E * 0.16, E * 0.18, E * 1.03); aim.add(pupil, g1); eye.add(aim)
      const lid = new THREE.Mesh(new THREE.SphereGeometry(E * 1.07, 36, 20, 0, 6.2832, 0, 1.62), new THREE.MeshStandardMaterial({ color: 0x8a2be2, roughness: 0.9, side: THREE.DoubleSide })); eye.add(lid)
      eye.position.set(s * R * 0.37, R * 0.42, R * 1.12); g.add(eye); return { eye, aim, lid }
    })
    this.scene.add(g); return { g, u, eyes, R, hop: 0, vel: 0, seen: 0, id }
  }
  enter(song, pal) {
    for (const k of ['night', 'a', 'b', 'c']) this.u[k].value.set(pal[k])
    const crowd = [pal.fur, [pal.a, pal.c], [pal.b, pal.a], [pal.c, pal.b], [pal.a, pal.b], [pal.b, pal.c], [pal.c, pal.a]]
    this.fuzzies.forEach((f, i) => { f.u.root.value.set(crowd[i][0]).multiplyScalar(i ? 0.55 : 1); f.u.tip.value.set(crowd[i][1]); f.u.hot.value.set(i ? crowd[i][1] : pal.a); f.eyes.forEach(e => e.lid.material.color.set(crowd[i][0])) })
    this.spin = (rnd() - 0.5) * 0.5
  }
  frame(t, dt, s) {
    const u = this.u; u.t.value = t; u.bass.value = s.bass; u.beat.value = s.beat
    if (t > this.next) { this.next = t + 0.8 + rnd() * 2.6; this.lookTo.set((rnd() - 0.5) * 1.5, (rnd() - 0.45) * 0.8) }
    this.look.lerp(this.lookTo, Math.min(1, dt * 9))
    this.blink -= dt; if (this.blink < 0) this.blink = 1.6 + rnd() * 4
    const shut = Math.max(0, 1 - Math.abs(this.blink - 0.09) / 0.09), sleepy = 0.34 - s.energy * 0.3
    for (const f of this.fuzzies) {
      f.u.t.value = t + f.id * 3; const i = f.id
      if (i && s.beats !== f.seen) { f.seen = s.beats; if ((s.beats + i) % 2 === 0) f.vel = 2.1 + (i % 3) * 0.5 }      // the little ones take turns hopping
      f.vel -= dt * 9; f.hop = Math.max(0, f.hop + f.vel * dt); if (f.hop === 0) f.vel = Math.max(0, f.vel)
      const sq = i ? 1 + Math.min(0.12, f.vel * 0.04) - (f.hop === 0 ? s.beat * 0.16 : 0) : 1 + s.beat * 0.035
      f.g.scale.set(2 - sq, sq, 2 - sq); f.u.beat.value = s.beat
      f.u.sway.value.set(Math.sin(t * 1.1 + i) * 0.16, f.hop ? -f.vel * 0.16 : 0, 0)
      if (i) { const x = (i - 3.5) * 0.98 + Math.sign(i - 3.5) * 0.28; f.g.position.set(x, -1.62 + f.hop + f.R * 0.6, 1.2 + Math.abs(i - 3.5) * 0.25); f.g.rotation.y = -x * 0.14 + Math.sin(t * 0.9 + i) * 0.25 }
      else { f.g.position.set(0, 0.14 + Math.sin(t * 0.9) * 0.05 + s.bass * 0.05, 0); f.g.rotation.set(Math.sin(t * 0.7) * 0.05 - s.beat * 0.03, Math.sin(t * 0.33) * 0.28 + this.spin * 0.3, Math.sin(t * 0.5) * 0.08) }
      for (const { aim, lid, eye } of f.eyes) {
        const lx = i ? Math.sin(t * 0.8 + i * 2) * 0.6 : this.look.x, ly = i ? Math.cos(t * 0.6 + i) * 0.35 : this.look.y
        aim.rotation.set(-ly * 0.75, lx * 0.75, 0); lid.rotation.x = -0.95 + (i ? Math.max(0, Math.sin(t * 1.3 + i * 2) * 8 - 7) * 1.3 : Math.max(shut * 1.5, sleepy)); eye.scale.setScalar(1 + s.beat * 0.07)
      }
    }
    this.cam.position.set(Math.sin(t * 0.13) * 1.1, 0.35 + Math.sin(t * 0.17) * 0.35, 8.1 - s.energy * 0.5 - s.beat * 0.07); this.cam.lookAt(0, 0.05, 0)
  }
}

// ------------------------------------------------------------------ 2. TELLIES: a curved wall of old TVs, every screen a piece of the music
export class Tellies {
  constructor(logo) {
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 100)
    const cols = this.cols = 15, rows = this.rows = 7, count = cols * rows * 2          // the second half is the reflection
    const cell = new Float32Array(count * 4), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
    const body = new THREE.BoxGeometry(1.06, 0.86, 0.7), scr = new THREE.PlaneGeometry(0.9, 0.7, 10, 8)
    { const p = scr.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 0.45, y = p.getY(i) / 0.35; p.setZ(i, 0.07 * (1 - x * x * 0.5 - y * y * 0.5)) } }
    this.u = { spec: { value: heard.now }, past: { value: heard.past }, row: { value: 0 }, t: { value: 0 }, beat: { value: 0 }, bass: { value: 0 }, mode: { value: 0 }, was: { value: 0 }, turn: { value: 1 }, logo: { value: logo }, night: { value: C('#160530') }, a: { value: C(PINK) }, b: { value: C(CYAN) }, c: { value: C(YELLOW) }, size: { value: new THREE.Vector2(cols, rows) } }
    const shell = this.shell = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: `attribute vec4 cell; varying vec3 n; varying float f; varying vec3 w; varying vec4 c4;
        void main(){ n = normalize(mat3(instanceMatrix) * normal); vec4 p = instanceMatrix * vec4(position, 1.); w = p.xyz; f = cell.w; c4 = cell; gl_Position = projectionMatrix * modelViewMatrix * p; }`,
      fragmentShader: `uniform vec3 night,a,b,c; uniform float beat; varying vec3 n; varying float f; varying vec3 w; varying vec4 c4;
        void main(){ float l = .25 + .75 * max(0., dot(n, normalize(vec3(.2, .6, 1.)))); vec3 k = mod(floor(c4.z * 5.), 5.) < 1. ? a : (mod(floor(c4.z * 5.), 5.) < 2. ? b : (mod(floor(c4.z * 5.), 5.) < 3. ? c : vec3(.16,.14,.2)));
          gl_FragColor = vec4(k * k * l * .42 * f, 1.); }` })
    const glass = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: `attribute vec4 cell; varying vec2 v; varying vec4 c4; void main(){ v = uv; c4 = cell; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform sampler2D spec, past, logo; uniform float t, beat, bass, mode, was, turn, row; uniform vec3 night,a,b,c; uniform vec2 size; varying vec2 v; varying vec4 c4; ${HASH} ${DOTS}
        vec3 pick(float i){ i = mod(i, 3.); return i < 1. ? a : (i < 2. ? b : c); }
        vec3 draw(float m, vec2 p, vec2 cell, vec2 wall, float h){
          float mid = abs(cell.x - (size.x - 1.) * .5) / (size.x * .5);
          if (m < .5) {                                             // the whole wall is one big equalizer
            float s = .10 + .95 * pow(texture2D(spec, vec2(mid * .9 + .03, .5)).r, .6), y = (cell.y + p.y) / size.y, on = step(y, s * 1.02);
            float bar = step(.12, fract(p.y * 4.)) * step(.05, p.x) * step(p.x, .95);
            return mix(night * .35, mix(mix(b, a, smoothstep(.12, .55, y)), c, smoothstep(.58, .85, y)), on * bar) * (on > .5 ? 1.25 : 1.); }
          if (m < 1.5) {                                            // color blocks that swap on the beat
            float k = hash(cell + floor(bass * 3.) + floor(row * 6.)); float r = length(p - .5); vec3 x = pick(floor(k * 3.)), y = pick(floor(k * 3.) + 1.);
            float s = texture2D(spec, vec2(h * .8 + .05, .5)).r; return k < .34 ? mix(x, y, step(r, .12 + s * .38)) : (k < .67 ? mix(x, y, step(.5, fract((p.x + p.y) * 2.5 - t * .6))) : mix(x * .55, y, dots(p * 4., .12 + s * .34))); }
          if (m < 2.5) { vec2 q = vec2((wall.x - .5) * 2.35 + .5, (wall.y - .5) * 1.56 + .5 - beat * .01); vec4 l = texture2D(logo, q); float in1 = step(0., q.x) * step(q.x, 1.) * step(0., q.y) * step(q.y, 1.);
            float k = dots(wall * vec2(44., 22.) + t * .4, .2 + bass * .12); return mix(mix(b * .62, night * .7, k), l.rgb * l.rgb * 1.15, l.a * in1); }   // the logo, across every set
          if (m < 3.5) {                                            // the last few seconds, rippling out from the middle
            float d = length((wall - .5) * vec2(2.1, 1.)), s = texture2D(past, vec2(.04 + d * .25, fract(row - d * .55))).r; return mix(night * .4, mix(a, c, d), pow(s, 1.5) * 1.5) + b * smoothstep(.9, 1., s) * .5; }
          float s = texture2D(spec, vec2(h * .9 + .05, .5)).r;       // a face on every set
          vec2 e = vec2(abs(p.x - .5) - .19, p.y - .56); float eye = step(length(e), .155), look = step(length(e - vec2(sin(t * .8 + h * 9.) * .05 * sign(p.x - .5), cos(t * .7 + h * 5.) * .05)), .07);
          float mouth = step(abs(p.x - .5), .24) * step(abs(p.y - .2), .02 + s * .12); vec3 bg = pick(floor(h * 3.)); return mix(mix(mix(bg, vec3(1.15), eye), vec3(.02), look), night * .5, mouth); }
        void main(){
          vec2 cell = c4.xy, p = v, wall = (cell + p) / size; float h = c4.z;
          float flip = smoothstep(0., 1., clamp(turn * 1.7 - distance(wall, vec2(.5)) * 1.1, 0., 1.)), noise = flip > .02 && flip < .98 ? 1. : 0.;
          vec3 col = draw(flip > .5 ? mode : was, p, cell, wall, h);
          col = mix(col, vec3(hash(floor(p * vec2(60., 46.)) + fract(t) * 91.)) * .8, noise * .8);
          col *= .80 + .20 * sin(p.y * 230.); vec2 q = abs(p - .5) * 2.; col *= smoothstep(1.03, .80, pow(pow(q.x, 7.) + pow(q.y, 7.), 1. / 7.));
          col += vec3(.06) * smoothstep(.5, .0, length(p - vec2(.28, .8)));
          gl_FragColor = vec4(col * c4.w * (.92 + beat * .25), 1.); }` })
    const A = new THREE.InstancedMesh(body, shell, count), B = new THREE.InstancedMesh(scr, glass, count); let i = 0
    for (const flip of [0, 1]) for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const a = (x - (cols - 1) / 2) * 0.148, R = 7.6, px = Math.sin(a) * R, pz = -Math.cos(a) * R + 2.2, py = (y + 0.5) * 0.89, j = (Math.sin(x * 12.9 + y * 78.2) * 43758.5) % 1 * 0.16
      const s = flip ? -1 : 1; q.setFromAxisAngle(up, -a)
      m.compose(new THREE.Vector3(px, s * py, pz + j), q, new THREE.Vector3(1, s, 1)); A.setMatrixAt(i, m)
      m.compose(new THREE.Vector3(px - Math.sin(a) * 0.36, s * py, pz + j + Math.cos(a) * 0.36), q, new THREE.Vector3(1, s, 1)); B.setMatrixAt(i, m)
      cell.set([x, y, Math.abs(Math.sin(x * 3.7 + y * 9.1) * 437.5) % 1, flip ? 0.2 : 1], i * 4); i++
    }
    for (const M of [A, B]) { M.geometry.setAttribute('cell', new THREE.InstancedBufferAttribute(cell, 4)); M.frustumCulled = false; M.material.side = THREE.DoubleSide; this.scene.add(M) }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), this.floor = new THREE.MeshBasicMaterial({ color: 0x160530, transparent: true, opacity: 0.5 })); floor.rotation.x = -Math.PI / 2; floor.position.z = -4; floor.renderOrder = 2; this.scene.add(floor)
    this.bloom = 0.3; this.order = [0, 4, 1, 3, 2]; this.at = 0; this.hold = 0
  }
  enter(song, pal) { for (const k of ['night', 'a', 'b', 'c']) this.u[k].value.set(pal[k]); this.scene.background = C(pal.night).multiplyScalar(0.5); this.floor.color.set(pal.night).multiplyScalar(0.5); this.hold = 9; this.side = rnd() < 0.5 ? -1 : 1 }
  frame(t, dt, s) {
    const u = this.u; u.t.value = t; u.beat.value = s.beat; u.bass.value = s.bass; u.row.value = (heard.row + 0.5) / ROWS; u.turn.value = Math.min(1, u.turn.value + dt * 0.9)
    this.hold -= dt
    if (this.hold < 0 && s.beat > 0.8) { this.hold = 11 + rnd() * 7; this.at = (this.at + 1) % 5; u.was.value = u.mode.value; u.mode.value = this.order[this.at]; u.turn.value = 0 }
    const a = Math.sin(t * 0.11) * 0.42 * this.side
    this.cam.position.set(Math.sin(a) * 3.2, 2.35 + Math.sin(t * 0.09) * 0.7, 3.5 + Math.cos(t * 0.07) * 0.9 - s.beat * 0.05); this.cam.lookAt(Math.sin(a) * 0.5, 2.55, -4)
  }
}

// ------------------------------------------------------------------ 3. CHUTE: flying down a tunnel of neon triangles
export class Chute {
  constructor() {
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(72, 16 / 9, 0.1, 140); this.len = 44; this.gap = 2.6; this.z = 0
    this.u = { past: { value: heard.past }, row: { value: 0 }, t: { value: 0 }, z: { value: 0 }, bass: { value: 0 }, beat: { value: 0 }, night: { value: C('#160530') }, a: { value: C(PINK) }, b: { value: C(CYAN) }, c: { value: C(YELLOW) } }
    const R = 3.4, corner = i => { const a = -Math.PI / 2 + i * Math.PI * 2 / 3; return new THREE.Vector2(Math.cos(a) * R, Math.sin(a) * R) }
    const bend = `uniform float t; vec2 path(float d){ return vec2(sin(d * .045 + t * .21) * 3.2, cos(d * .038 + t * .17) * 2.2) * smoothstep(0., 30., d); } mat2 twist(float d){ float a = sin(t * .13) * .5 + d * .016 * sin(t * .09); return mat2(cos(a), -sin(a), sin(a), cos(a)); }`
    // three long walls, covered in the logo's dots
    const pos = [], uv = [], SEG = 120, D = this.len * this.gap
    for (let f = 0; f < 3; f++) { const p = corner(f), q = corner((f + 1) % 3)
      for (let i = 0; i < SEG; i++) { const d0 = i / SEG * D, d1 = (i + 1) / SEG * D, v = (c, u, d) => { pos.push(c.x, c.y, -d); uv.push(u + f, d) }; v(p, 0, d0); v(q, 1, d0); v(q, 1, d1); v(p, 0, d0); v(q, 1, d1); v(p, 0, d1) } }
    const wall = new THREE.BufferGeometry(); wall.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wall.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    const W = new THREE.Mesh(wall, new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide, vertexShader: `${bend} uniform float bass; varying vec2 v; varying float d; void main(){ v = uv; d = -position.z; vec3 p = position; p.xy = twist(d) * (p.xy * (1. + bass * .05)) + path(d); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform sampler2D past; uniform float row, z, bass, beat, t; uniform vec3 night, a, b, c; varying vec2 v; varying float d; ${DOTS}
        void main(){ float f = floor(v.x), x = fract(v.x), run = v.y + z; float s = texture2D(past, vec2(.03 + abs(x - .5) * 1.5, fract(row - d * .0042))).r;
          vec3 k = f < 1. ? b : (f < 2. ? a : c); float fade = exp(-d * .021);
          float stripe = step(.5, fract(run / 20.8)), big = dots(vec2(x * 8., run * 1.36), mix(.14 + s * .32, .34 - s * .22, stripe));
          vec3 col = stripe > .5 ? mix(k * (.55 + s * .5), night * .45, big) : mix(night * .5, k * (.35 + s * .95), big);
          gl_FragColor = vec4(mix(night * .35, col, fade), 1.); }` })); W.frustumCulled = false
    // neon frames
    const rail = new THREE.CylinderGeometry(0.075, 0.075, R * Math.sqrt(3) + 0.1, 8), M = this.M = new THREE.InstancedMesh(rail, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: `${bend} attribute vec2 id; uniform float bass, beat; varying float d; varying float g; varying float n; void main(){ vec4 p = instanceMatrix * vec4(position, 1.); d = -p.z; n = id.x; g = id.y; float pump = 1. - .10 * beat * smoothstep(40., 0., d); p.xy = twist(d) * (p.xy * pump * .95) + path(d); gl_Position = projectionMatrix * modelViewMatrix * p; }`,
      fragmentShader: `uniform sampler2D past; uniform float row, beat; uniform vec3 night, a, b, c; varying float d, g, n; void main(){ float s = texture2D(past, vec2(.05, fract(row - d * .0042))).r; float m = mod(floor(n + .5), 3.); vec3 k = m < 1. ? a : (m < 2. ? b : c); gl_FragColor = vec4(mix(night * .4, k * (.75 + 2.1 * s), exp(-d * .018)), 1.); }` }), this.len * 3); M.frustumCulled = false
    M.geometry.setAttribute('id', this.ids = new THREE.InstancedBufferAttribute(new Float32Array(this.len * 6), 2)); this.R = R; this.corner = corner
    // things that fly past: records, cassettes and stars
    this.toys = []; const mats = [PINK, CYAN, YELLOW, '#ffffff', '#111111'].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, emissive: c === '#111111' ? '#000000' : c, emissiveIntensity: 0.12 })); this.mats = mats
    const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), disc = (r, h, m) => { const x = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 40), m); x.rotation.x = Math.PI / 2; return x }
    for (let i = 0; i < 12; i++) { const g = new THREE.Group()
      if (i % 3 === 0) { g.add(disc(0.62, 0.04, mats[4]), disc(0.24, 0.06, mats[i % 4 && i % 2]), disc(0.035, 0.08, mats[3])) }
      else if (i % 3 === 1) { g.add(box(1.15, 0.74, 0.14, mats[i % 2]), box(0.95, 0.36, 0.16, mats[3])); for (const s of [-1, 1]) { const r = disc(0.12, 0.18, mats[4]); r.position.x = s * 0.25; g.add(r) } const f = box(0.7, 0.12, 0.17, mats[4]); f.position.y = -0.3; g.add(f) }
      else { const s = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 + Math.PI / 2, r = k % 2 ? 0.27 : 0.6; s[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r) } const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }), mats[2 - i % 2]); g.add(m) }
      this.scene.add(g); this.toys.push({ g, d: i * 9 + 6, a: rnd() * 6.28, r: 0.9 + rnd() * 0.7, sx: rnd() * 2 - 1, sy: rnd() * 2 - 1 }) }
    const l = new THREE.PointLight(0xffffff, 26, 40, 1.4); l.position.set(0, 0.5, 1); this.scene.add(W, M, l, new THREE.AmbientLight(0xffffff, 0.9)); this.W = W; this.speed = 8; this.bloom = 0.42
  }
  path(t, d) { const k = THREE.MathUtils.smoothstep(d, 0, 30); return [Math.sin(d * 0.045 + t * 0.21) * 3.2 * k, Math.cos(d * 0.038 + t * 0.17) * 2.2 * k] }
  enter(song, pal) { for (const k of ['night', 'a', 'b', 'c']) this.u[k].value.set(pal[k]); this.scene.background = C(pal.night).multiplyScalar(0.35); ['a', 'b', 'c'].forEach((k, i) => { this.mats[i].color.set(pal[k]); this.mats[i].emissive.set(pal[k]) }) }
  frame(t, dt, s) {
    const u = this.u; this.speed = ease(this.speed, 4.5 + s.energy * 13 + s.beat * 5, dt, 3); this.z += this.speed * dt
    u.t.value = t; u.z.value = this.z; u.bass.value = s.bass; u.beat.value = s.beat; u.row.value = (heard.row + 0.5) / ROWS
    const first = Math.floor(this.z / this.gap), m = new THREE.Matrix4(), q = new THREE.Quaternion(), ax = new THREE.Vector3(0, 0, 1)
    for (let i = 0; i < this.len; i++) for (let f = 0; f < 3; f++) {
      const d = (i + 1) * this.gap - (this.z % this.gap), p = this.corner(f), r = this.corner((f + 1) % 3)
      q.setFromAxisAngle(ax, Math.atan2(r.y - p.y, r.x - p.x) - Math.PI / 2); m.compose(new THREE.Vector3((p.x + r.x) / 2, (p.y + r.y) / 2, -d), q, new THREE.Vector3(1, 1, 1)); this.M.setMatrixAt(i * 3 + f, m); this.ids.setXY(i * 3 + f, first + i, f)
    }
    this.M.instanceMatrix.needsUpdate = true; this.ids.needsUpdate = true
    for (const o of this.toys) { o.d -= this.speed * 1.15 * dt; if (o.d < 0.5) { o.d += 108; o.a = rnd() * 6.28; o.r = 0.8 + rnd() * 0.8 } const [x, y] = this.path(t, o.d); o.g.position.set(x + Math.cos(o.a) * o.r, y + Math.sin(o.a) * o.r * 0.8, -o.d); o.g.rotation.set(o.sx * t * 0.8, o.sy * t * 1.1, t * 0.5 * o.sx); o.g.scale.setScalar(0.72 + s.beat * 0.2); o.g.visible = o.d < 75 }
    this.cam.position.set(Math.sin(t * 0.5) * 0.25, Math.cos(t * 0.43) * 0.2, 0); const [x, y] = this.path(t, 16); this.cam.lookAt(x * 0.8, y * 0.8, -16); this.cam.rotateZ(Math.sin(t * 0.19) * 0.14)
  }
}

// ------------------------------------------------------------------ 4. WAX: skimming over a giant record whose grooves are the song
export class Wax {
  constructor() {
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 80); this.turn = 0
    this.u = { past: { value: heard.past }, row: { value: 0 }, t: { value: 0 }, bass: { value: 0 }, beat: { value: 0 }, turn: { value: 0 }, night: { value: C('#160530') }, a: { value: C(PINK) }, b: { value: C(CYAN) }, c: { value: C(YELLOW) } }
    this.sky = backdrop(this.scene, `varying vec2 v; uniform vec3 night,a,b,c; uniform float t,bass; ${HASH} ${DOTS}
      void main(){ vec2 p = (v - vec2(.5, .62)) * vec2(1.7778, 1.); float r = length(p); vec3 col = mix(a * .55, night * .8, smoothstep(0., .62, r));
        float ray = step(.5, fract(atan(p.y, p.x) * 24. / 6.28318 + t * .02)); col = mix(col, col * 1.5 + c * .06, ray * smoothstep(.75, .1, r)); col += c * .25 * smoothstep(.34, .0, r); gl_FragColor = vec4(col, 1.); }`, this.u)
    const disc = new THREE.RingGeometry(1.05, 5, 420, 170); disc.rotateX(-Math.PI / 2)
    const wax = new THREE.Mesh(disc, new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide, vertexShader: `uniform sampler2D past; uniform float row, turn; varying float s; varying float r; varying float an; varying vec3 w;
      float at(float an, float r){ float age = clamp((r - 1.15) / 3.75, 0., 1.); float f = abs(an) / 3.14159; return texture2D(past, vec2(.02 + f * .9, fract(row - age * .62))).r * smoothstep(0., .05, age) * (1. - .45 * age); }
      void main(){ vec3 p = position; r = length(p.xz); an = atan(p.x, p.z); s = at(an, r); p.y += s * s * .78; w = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform vec3 night,a,b,c; uniform float turn, beat, bass; varying float s, r, an; varying vec3 w;
      void main(){ vec3 n = normalize(cross(dFdx(w), dFdy(w))); if (n.y < 0.) n = -n; vec3 eye = normalize(cameraPosition - w);
        float groove = .62 + .38 * sin(r * 190.), sheen = pow(abs(cos((an + turn) * 1. + .6)), 22.) + .7 * pow(abs(cos((an + turn) + 2.2)), 30.);
        vec3 col = vec3(.018, .014, .026) + night * .16; col += (mix(a, b, smoothstep(1.2, 4.6, r)) * .5 + .25) * sheen * .34 * groove;
        vec3 hot = mix(mix(b, a, smoothstep(.18, .55, s)), c, smoothstep(.55, .95, s)); col = mix(col, hot * (.55 + .6 * n.y), smoothstep(.16, .5, s)); col *= .72 + .28 * groove;
        col += a * pow(1. - max(0., dot(n, eye)), 4.) * .3; col = mix(col, night * .8, smoothstep(3.6, 5., r) * .65); gl_FragColor = vec4(col, 1.); }` })); wax.frustumCulled = false
    const c = this.paper = document.createElement('canvas'); c.width = c.height = 1024; this.label = new THREE.CanvasTexture(c); this.label.colorSpace = THREE.SRGBColorSpace; this.label.anisotropy = 8
    const sticker = this.sticker = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.05, 96), [new THREE.MeshBasicMaterial({ color: 0x111111 }), new THREE.MeshBasicMaterial({ map: this.label }), new THREE.MeshBasicMaterial({ color: 0x111111 })])
    const pin = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.14, 6, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.6 })); pin.position.y = 0.09
    // the arm, with a puppet-sized needle
    const metal = new THREE.MeshStandardMaterial({ color: 0xe9e4f5, roughness: 0.3, metalness: 0.35 }), arm = this.arm = new THREE.Group(), tube = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.9, 16), metal); tube.rotation.z = Math.PI / 2; tube.position.set(-2.45, 0, 0)
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.17, 0.32), this.headMat = new THREE.MeshStandardMaterial({ color: PINK, roughness: 0.5 })); head.position.set(-4.95, -0.05, 0); const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.1, 32), this.headMat); base.position.y = -0.4
    arm.add(tube, head, base); arm.position.set(5.6, 1.0, -3.6); const l = new THREE.DirectionalLight(0xffffff, 3); l.position.set(2, 5, 3); this.scene.add(wax, sticker, pin, arm, l, new THREE.AmbientLight(0xffffff, 0.8)); this.bloom = 0.22
  }
  enter(song, pal) {
    for (const k of ['night', 'a', 'b', 'c']) this.u[k].value.set(pal[k]); this.headMat.color.set(pal.a); this.dir = rnd() < 0.5 ? -1 : 1
    const g = this.paper.getContext('2d'), S = 1024; g.fillStyle = pal.c; g.fillRect(0, 0, S, S)
    g.fillStyle = pal.a; g.beginPath(); g.arc(S / 2, S / 2, S / 2, Math.PI, 0); g.fill(); g.strokeStyle = '#0c0218'; g.lineWidth = 16; g.beginPath(); g.arc(S / 2, S / 2, 490, 0, 7); g.stroke(); g.lineWidth = 5; g.beginPath(); g.arc(S / 2, S / 2, 462, 0, 7); g.stroke()
    g.fillStyle = '#0c0218'; g.textAlign = 'center'; const fit = (txt, font, size, max, y) => { do { g.font = `${size}px ${font}`; size -= 3 } while (g.measureText(txt).width > max && size > 20); g.fillText(txt, S / 2, y) }
    fit('AIM TV RECORDS', 'Bungee', 62, 560, 235); fit(song.artist, 'Marker', 120, 820, 400); fit(song.title.toUpperCase(), 'Bungee', 86, 800, 665); fit(song.album, 'Marker', 62, 620, 765); fit('SIDE A   33 1/3', 'Bungee', 40, 460, 850)
    g.fillStyle = '#0c0218'; g.beginPath(); g.arc(S / 2, S / 2, 24, 0, 7); g.fill(); this.label.needsUpdate = true
  }
  frame(t, dt, s) {
    const u = this.u; this.turn += dt * 0.55; u.turn.value = this.turn; u.t.value = t; u.bass.value = s.bass; u.beat.value = s.beat; u.row.value = (heard.row + 0.5) / ROWS
    this.sticker.rotation.y = -this.turn; this.sticker.scale.setScalar(1 + s.beat * 0.012); this.arm.rotation.y = 0.627 + Math.sin(t * 0.04) * 0.05; this.arm.rotation.z = 0.06; this.arm.position.y = 1.0 + s.beat * 0.012
    const a = t * 0.055 * this.dir, r = 5.3 + Math.sin(t * 0.08) * 0.9, h = 1.75 + Math.sin(t * 0.061 + 1) * 0.85
    this.cam.position.set(Math.sin(a) * r, h, Math.cos(a) * r); this.cam.lookAt(0, 0.28, 0)
  }
}

// ------------------------------------------------------------------ 5. DRIFT: hills made of the song under a big felt moon
export class Drift {
  constructor() {
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 200)
    this.u = { past: { value: heard.past }, row: { value: 0 }, part: { value: 0 }, t: { value: 0 }, bass: { value: 0 }, level: { value: 0 }, beat: { value: 0 }, lid: { value: 0 }, night: { value: C('#160530') }, a: { value: C(PINK) }, b: { value: C(CYAN) }, c: { value: C(YELLOW) } }
    backdrop(this.scene, `varying vec2 v; uniform vec3 night,a,b,c; uniform float t, bass, level, lid; ${HASH} ${DOTS}
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
      void main(){ vec2 p = (v - .5) * vec2(1.7778, 1.); vec3 col = mix(a * .42, night * .55, smoothstep(-.16, .36, p.y)); col = mix(col, night * .3, smoothstep(.25, .6, p.y));
        vec2 g = floor(v * vec2(170., 96.)), f = fract(v * vec2(170., 96.)) - .5; float h = hash(g); col += step(.987, h) * smoothstep(.34, .05, length(f)) * (.4 + .6 * sin(t * (1. + h * 3.) + h * 90.)) * vec3(.9, .9, 1.) * smoothstep(-.02, .2, p.y);
        vec2 m = p - vec2(0., .155); float R = .235 + bass * .010, d = length(m), fuzz = n2(vec2(atan(m.y, m.x) * 42., t * .8)) * .016 + n2(vec2(atan(m.y, m.x) * 120., 3.)) * .012;
        float moon = smoothstep(.004, -.004, d - R - fuzz); float felt = .86 + .14 * n2(m * 210.) - .12 * n2(m * 18.); float z = sqrt(max(0., R * R - d * d)) / R; vec3 mc = mix(c, vec3(1.), .42) * felt * (.60 + .46 * z);
        float cr = 0.; cr += smoothstep(.052, .046, length(m - vec2(-.09, .06))); cr += smoothstep(.034, .029, length(m - vec2(.10, -.02))); cr += smoothstep(.025, .021, length(m - vec2(.03, .13))); cr += smoothstep(.04, .035, length(m - vec2(-.02, -.12))); mc *= 1. - .16 * cr;
        for (int i = 0; i < 2; i++) { vec2 e = m - vec2(i == 0 ? -.072 : .072, .052 + .003 * sin(t * .6)); float ed = length(e), E = .058; float eye = smoothstep(E, E - .003, ed);
          vec3 ec = vec3(.96, .94, 1.); vec2 pu = e - vec2(sin(t * .23) * .016, -.014 + cos(t * .19) * .008); ec = mix(ec, vec3(.02, .01, .04), smoothstep(.029, .026, length(pu))); ec = mix(ec, vec3(1.), smoothstep(.008, .006, length(pu - vec2(-.009, .010))));
          float drop = E - lid * E * 1.5, under = e.y - e.x * e.x * 7. * smoothstep(.75, 1., lid), open = 1. - smoothstep(.93, .99, lid); vec3 lc = mc * mix(.80, .97, smoothstep(.9, 1., lid)); ec = mix(lc, ec, smoothstep(drop + .002, drop - .002, under) * open); ec = mix(ec, night * .5, smoothstep(.0042, .0016, abs(under - drop)) * smoothstep(E * .98, E * .86, abs(e.x))); mc = mix(mc, ec, eye); }
        col += mix(c, a, .4) * .30 * exp(-max(0., d - R) * 8.) * (.8 + level * .6); col = mix(col, mc * 1.08, moon); gl_FragColor = vec4(col, 1.); }`, this.u)
    const X = 200, Z = 96, g = new THREE.BufferGeometry(), pos = [], ix = []
    for (let j = 0; j < Z; j++) for (let i = 0; i <= X; i++) pos.push(i / X * 2 - 1, j, 0)
    for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) { const k = j * (X + 1) + i; ix.push(k, k + 1) }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix)
    const place = `uniform sampler2D past; uniform float row, part, t; varying float hgt; varying float dep; varying float ax;
      float hill(float x, float j){ float k = fract(row - j * (1.6 / ${ROWS}.)); float m = abs(x); float s = texture2D(past, vec2(.02 + m * .62, k)).r; return s * s * (1.25 - m) * smoothstep(0., .09, m) * 2.6; }
      vec3 at(float x, float j){ float z = -j * .34; float w = 9.5 + j * .30; hgt = hill(x, j); return vec3(x * w, hgt * (1. + j * .012) + .16 * sin(x * 9. + j * .2 + t * .2) - .9, z); }`
    // each ridge is a ribbon that hides the ones behind it, with a bright line on top
    const sg = new THREE.BufferGeometry(), sp = [], si = []
    for (let j = 0; j < Z; j++) for (let i = 0; i <= X; i++) { sp.push(i / X * 2 - 1, j, 0, i / X * 2 - 1, j, 1) }
    for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) { const k = (j * (X + 1) + i) * 2; si.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setIndex(si)
    const skirt = new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide, vertexShader: `${place} varying float q; void main(){ ax = abs(position.x); dep = position.y / ${Z}.; vec3 p = at(position.x, position.y); q = position.z; p.y -= q * 2.2; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform vec3 night,a,b,c; varying float dep, q, hgt, ax; void main(){ vec3 top = mix(mix(b, a, dep), c, smoothstep(.7, 1.8, hgt)); gl_FragColor = vec4(mix(night * .26, top * .5, exp(-q * 9.) * (.18 + hgt * .5) * (1. - dep * .6)), 1.); }`, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }))
    const lines = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, vertexShader: `${place} void main(){ ax = abs(position.x); dep = position.y / ${Z}.; vec3 p = at(position.x, position.y); p.y += .004; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform vec3 night,a,b,c; uniform float level; varying float dep, hgt, ax; void main(){ vec3 k = mix(mix(b, a, smoothstep(0., .8, dep)), c, smoothstep(.5, 1.6, hgt)); gl_FragColor = vec4(k * (.8 + hgt * 1.3), (1. - dep * .72) * smoothstep(1., .82, ax)); }` }))
    skirt.frustumCulled = lines.frustumCulled = false; this.scene.add(skirt, lines); this.lid = 1; this.next = 4; this.to = 0.55; this.bloom = 0.26
  }
  enter(song, pal) { for (const k of ['night', 'a', 'b', 'c']) this.u[k].value.set(pal[k]) }
  frame(t, dt, s) {
    const u = this.u; u.t.value = t; u.bass.value = s.bass; u.level.value = s.level; u.beat.value = s.beat; u.row.value = (heard.row + 0.5 + heard.due * 30) / ROWS
    if (t > this.next) { this.to = this.to > 0.9 ? 0.35 + rnd() * 0.3 : rnd() < 0.6 ? 1 : 0.5; this.next = t + (this.to > 0.9 ? 0.4 + rnd() * 4 : 3 + rnd() * 5) }
    this.lid = ease(this.lid, this.to, dt, 5); u.lid.value = this.lid
    this.cam.position.set(Math.sin(t * 0.07) * 0.9, 1.25 + Math.sin(t * 0.05) * 0.35, 3.4); this.cam.lookAt(Math.sin(t * 0.07) * 0.3, 0.95, -14)
  }
}

// which places suit which kind of song
export const SUITS = {
  'Lo-fi': ['wax', 'drift', 'fuzz', 'tellies'], 'Chill house': ['drift', 'chute', 'tellies', 'wax', 'fuzz'], 'Synthwave': ['chute', 'tellies'], 'Pop punk': ['fuzz', 'tellies'], 'Hip-hop': ['wax', 'tellies'], 'Disco pop': ['tellies', 'fuzz'], 'Slow jam': ['wax', 'drift'],
  'Dream pop': ['drift', 'fuzz'], 'Country': ['drift', 'wax'], 'House': ['chute', 'fuzz'], 'Ambient': ['drift'], 'Indie pop': ['fuzz', 'wax'], 'Jazz lounge': ['wax'], 'Hard rock': ['tellies', 'chute'], 'Eurodance': ['chute', 'fuzz'],
  'Funk': ['fuzz', 'wax'], 'Folk': ['drift'], 'Torch song': ['drift', 'wax'], 'Trance': ['chute'], 'Surf rock': ['fuzz', 'tellies'], 'Soul': ['wax', 'tellies']
}
