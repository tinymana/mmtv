// The VJs. One of them pops up from the bottom of the screen, says a line, and drops back down.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const CAST = {
  // rest and open: the part of each mouth that looks good. lift: how high they stand in the frame
  skip: { name: 'Skip Static', file: 'skip-static', rest: 0.08, open: 0.92, rim: [0xff1fa8, 0x00e5ff], lively: 0.7 },
  deedee: { name: 'Dee Dee Decibel', file: 'dee-dee-decibel', rest: 0.35, open: 0.85, rim: [0x00e5ff, 0xffe600], lively: 1.5 },
  lint: { name: 'DJ Lint', file: 'dj-lint', rest: 0.1, open: 0.8, rim: [0xffe600, 0xff1fa8], lively: 0.9 }
}
const W = 900, H = 1000
const q = new THREE.Quaternion(), e = new THREE.Euler()
const wob = (t, s) => Math.sin(t * 1.3 + s) * 0.5 + Math.sin(t * 0.71 + s * 2.1) * 0.3 + Math.sin(t * 2.3 + s * 0.7) * 0.2

export class VJs {
  constructor(canvas, base) {
    this.base = base; this.cast = {}; this.who = null; this.up = 0; this.speed = 0; this.want = 0; this.t = 0
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    r.setSize(W, H, false); r.setPixelRatio(1); r.outputColorSpace = THREE.SRGBColorSpace
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1; r.setClearColor(0, 0)
    const s = this.scene = new THREE.Scene()
    this.cam = new THREE.PerspectiveCamera(26, W / H, 0.05, 30)
    s.add(new THREE.HemisphereLight(0xd9ccff, 0x3a1060, 1.5))
    const key = new THREE.DirectionalLight(0xfff0e0, 3); key.position.set(-1.8, 2.6, 3.5); s.add(key)
    this.rimA = new THREE.PointLight(0xffffff, 12, 6, 1.6); this.rimA.position.set(-1.1, 2.1, -0.9); s.add(this.rimA)
    this.rimB = new THREE.PointLight(0xffffff, 12, 6, 1.6); this.rimB.position.set(1.2, 1.6, -0.8); s.add(this.rimB)
  }
  name(id) { return CAST[id]?.name }
  load(id) {
    if (!CAST[id]) return Promise.reject(new Error('who is ' + id))
    return this.cast[id] ||= new Promise((ok, no) => new GLTFLoader().load(`${this.base}assets/puppets/${CAST[id].file}.glb`, g => {
      const p = { ...CAST[id], root: g.scene, bones: {}, rest0: {}, jaw: [] }
      g.scene.traverse(o => {
        if (o.isBone) { p.bones[o.name] = o; p.rest0[o.name] = o.quaternion.clone() }
        if (o.isMesh) { o.frustumCulled = false; const i = o.morphTargetDictionary?.jawOpen; if (i !== undefined) p.jaw.push([o, i]) }
      })
      g.scene.visible = false; this.scene.add(g.scene)
      // where the head is, so everyone is framed the same way
      g.scene.updateMatrixWorld(true); const v = new THREE.Vector3(); p.head = p.bones.Head ? p.bones.Head.getWorldPosition(v).y : 1.3
      ok(p)
    }, undefined, err => { delete this.cast[id]; no(err) }))
  }
  async show(id) {
    const p = await this.load(id)
    if (this.who) this.who.root.visible = false
    this.who = p; p.root.visible = true; this.rimA.color.set(p.rim[0]); this.rimB.color.set(p.rim[1])
    this.up = 0; this.speed = 0; this.want = 1; this.line = null
  }
  talk(track, clock) { this.line = { track, clock } }
  hush() { this.line = null }
  hide() { this.want = 0 }
  get visible() { return !!this.who && (this.want > 0 || this.up > 0.004) }

  frame(dt, beat, level) {
    if (!this.visible) return false
    this.t += dt; const p = this.who, t = this.t
    // a springy pop up, a quick drop down
    const k = this.want ? 90 : 60, d = this.want ? 11 : 15
    this.speed += ((this.want - this.up) * k - this.speed * d) * Math.min(dt, 0.04); this.up += this.speed * Math.min(dt, 0.04)
    let jaw = 0, en = 0
    if (this.line) { const i = Math.floor(this.line.clock() * 100), j = this.line.track; jaw = j.jaw[i] || 0; en = j.energy[i] || 0 }
    const nod = this.line ? 0 : beat * 0.07 * p.lively, L = p.lively, a = en * L
    const pose = (n, x, y, z) => { const b = p.bones[n]; if (b) b.quaternion.copy(p.rest0[n]).multiply(q.setFromEuler(e.set(x, y, z))) }
    pose('Hips', 0, wob(t * 0.35, 7) * 0.08 * L, 0)
    pose('Spine', wob(t * 0.5, 2) * 0.02, 0, wob(t * 0.4, 3) * 0.03 * L)
    pose('Spine01', -0.02 - a * 0.05 + nod * 0.5, wob(t * 0.45, 4) * 0.05, 0)
    pose('neck', nod, wob(t * 0.6, 5) * 0.08, 0)
    pose('Head', -0.03 - a * 0.05 + jaw * 0.04 + nod, wob(t * 0.55, 6) * 0.17, wob(t * 0.5, 7) * 0.07 * L)
    pose('LeftArm', 0, 0, -0.05 - a * 0.3 + wob(t * 0.8, 8) * 0.06)
    pose('RightArm', 0, 0, 0.05 + a * 0.36 + wob(t * 0.9, 9) * 0.07)
    pose('LeftForeArm', 0, -0.25 - a * 0.7, 0)
    pose('RightForeArm', 0, 0.25 + a * 0.85, 0)
    for (const [m, i] of p.jaw) m.morphTargetInfluences[i] = p.rest + (p.open - p.rest) * Math.min(1, jaw)
    p.root.position.y = (this.up - 1) * 1.5; p.root.rotation.y = -0.16 + (1 - this.up) * 0.5
    this.rimA.intensity = 9 + beat * 9; this.rimB.intensity = 9 + level * 8
    this.cam.position.set(0, p.head - 0.02, 2.35); this.cam.lookAt(0, p.head - 0.1, 0)
    this.r.render(this.scene, this.cam)
    return true
  }
}
