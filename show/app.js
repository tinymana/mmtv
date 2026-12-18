// AIM TV's music show. Plays the songs in playlist.json in a shuffled order, forever.
//   ?demo          pretend music, no songs needed      ?world=fuzz|tellies|chute|wax|drift   stay in one place
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { Sound, Pretend } from './sound.js'
import { VJs } from './vj.js'
import { Fuzz, Tellies, Chute, Wax, Drift, PALETTES, SUITS, heard } from './worlds.js'

const $ = s => document.querySelector(s), Q = new URLSearchParams(location.search), DEMO = Q.has('demo'), OBS = !!window.obsstudio
const wait = s => new Promise(r => setTimeout(r, s * 1000)), any = a => a[Math.floor(Math.random() * a.length)], clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const fit = () => { $('#stage').style.transform = `scale(${Math.min(innerWidth / 1920, innerHeight / 1080)})` }; addEventListener('resize', fit); fit()

// ---------------------------------------------------------------- pictures
const size = Q.get('size') ? +Q.get('size') : 1
const renderer = new THREE.WebGLRenderer({ canvas: $('#world'), antialias: false, powerPreference: 'high-performance' })
renderer.setPixelRatio(1); renderer.setSize(1920 * size, 1080 * size, false); renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.05
const target = new THREE.WebGLRenderTarget(1920 * size, 1080 * size, { type: THREE.HalfFloatType, samples: Q.has('rough') ? 0 : 4 })
const composer = new EffectComposer(renderer, target), view = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera())
const bloom = new UnrealBloomPass(new THREE.Vector2(960 * size, 540 * size), 0.34, 0.5, 0.82); composer.addPass(view); composer.addPass(bloom); composer.addPass(new OutputPass())
const logo = new THREE.TextureLoader().load('../brand/aimtv-logo-600.png'); logo.colorSpace = THREE.SRGBColorSpace
const MAKE = { fuzz: () => new Fuzz(), tellies: () => new Tellies(logo), chute: () => new Chute(), wax: () => new Wax(), drift: () => new Drift() }, worlds = {}
let world = null, worldName = '', pal = PALETTES[0], sound = DEMO ? new Pretend() : new Sound()
const vjs = new VJs($('#vj'), '../')

function enter(name, song, p) {
  world = worlds[name] ||= MAKE[name](); worldName = name; pal = p; world.enter(song, p); view.scene = world.scene; view.camera = world.cam; bloom.strength = world.bloom
  const st = $('#stage').style; for (const [k, v] of [['--a', p.a], ['--b', p.b], ['--c', p.c], ['--n', p.night]]) st.setProperty(k, v)
}
let clock = performance.now(), T = 0
function frame(now, still) {
  const dt = still ?? clamp((now - clock) / 1000, 0.001, 0.1); clock = now; T += dt
  sound.listen(dt); heard.frame(dt, sound)
  if (world) { world.frame(T, dt, sound); composer.render() }
  if (vjs.visible) vjs.frame(dt, sound.beat, sound.level)
}
const spin = now => { requestAnimationFrame(spin); if (!window.HOLD) frame(now) }

async function wipe(mid) {
  const W = $('#wipe'), bars = [...W.children]; W.style.visibility = 'visible'
  const run = bars.map((b, i) => b.animate([{ transform: 'translateX(-125%)' }, { transform: 'translateX(105%)' }], { duration: 1250, delay: i * 110, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'both' }))
  await wait(0.72); mid(); await Promise.all(run.map(r => r.finished)); run.forEach(r => r.cancel()); W.style.visibility = 'hidden'
}

// ---------------------------------------------------------------- titles
let titleRun = 0
async function title(song, secs = 9) {
  const run = ++titleRun, el = $('#song'), t = el.querySelector('.title')
  el.querySelector('.band span').textContent = song.artist; t.textContent = song.title; el.querySelector('.from').textContent = 'From the album ' + song.album
  el.classList.add('on'); let px = 88; do { t.style.fontSize = px + 'px'; px -= 4 } while (t.offsetWidth > 1240 && px > 44)
  void el.offsetWidth; el.classList.add('in'); await wait(secs); if (run !== titleRun) return; el.classList.remove('in'); await wait(0.7); if (run === titleRun) el.classList.remove('on')
}
const titleOff = async () => { titleRun++; $('#song').classList.remove('in'); await wait(0.5); $('#song').classList.remove('on') }

// ---------------------------------------------------------------- the VJ
async function popUp(id) {
  await vjs.show(id); const P = $('#pop'), w = $('#who'); $('#who .n').textContent = vjs.name(id)
  P.classList.remove('bye'); P.classList.add('on'); w.classList.add('on'); void P.offsetWidth; P.classList.add('in'); wait(0.9).then(() => w.classList.add('in'))
}
async function popDown() { const P = $('#pop'), w = $('#who'); vjs.hide(); w.classList.remove('in'); P.classList.add('bye'); await wait(0.75); P.classList.remove('on', 'in', 'bye'); w.classList.remove('on') }
async function speak(id, url, bed, almost) {       // bed() starts soft music near the end of the line; almost() runs just before the last word
  let line; try { line = await sound.speech(url) } catch (e) { console.warn(e); return false }
  try { await popUp(id) } catch (e) { console.warn(e); return false }
  await wait(0.75); const v = line.say(); vjs.talk(line.jaw, v.now)
  const soft = Math.max(0.2, line.secs - 8.5); await wait(soft); bed(); await wait(Math.max(0.1, line.secs - soft - 0.8)); almost(); await wait(1.15); vjs.hush(); await wait(0.45); await popDown(); return true
}

// ---------------------------------------------------------------- running the show
let list = [], opens = {}, heardLately = []
// What has played is remembered from one night to the next, so the whole collection goes round before anything comes back.
try { heardLately = JSON.parse(localStorage.getItem('aim-heard') || '[]').filter(s => s?.id) } catch {}
async function refresh() {
  try { const r = await fetch('playlist.json', { cache: 'no-store' }); if (r.ok) { const j = await r.json(); if (j.songs?.length) { list = j.songs; opens = j.opens || {} } } } catch (e) {}
  return list.length
}
// The night starts lively and settles down: after the first hour and a half, only the calm kinds play.
const LIVELY = ['Pop punk', 'Hard rock', 'Eurodance', 'Trance', 'Surf rock', 'Funk', 'Disco pop', 'Hip-hop', 'Indie pop'], began = Date.now()
function next(minutes = (Date.now() - began) / 6e4) {     // nothing comes back for at least a night and a half, the longest unheard go first, and the order is never the same twice
  heardLately = heardLately.slice(-400)
  const last = heardLately.at(-1), here = new Set(list.map(s => s.id)), recent = new Set(heardLately.filter(s => here.has(s.id)).slice(-Math.floor(list.length * 0.6)).map(s => s.id)), some = (a, f) => { const b = a.filter(f); return b.length ? b : a }
  const ago = new Map(heardLately.map((s, i) => [s.id, i]))
  let pool = some(list, s => !recent.has(s.id))
  if (minutes > 90) pool = some(pool, s => !LIVELY.includes(s.kind)); else if (Math.random() < 0.6) pool = some(pool, s => LIVELY.includes(s.kind))
  pool = some(pool, s => !last || s.artist !== last.artist).sort((a, b) => (ago.get(a.id) ?? -1) - (ago.get(b.id) ?? -1))
  const s = any(pool.slice(0, Math.max(3, pool.filter(s => !ago.has(s.id)).length, Math.ceil(pool.length / 2)))); heardLately.push({ id: s.id, artist: s.artist, title: s.title }); try { localStorage.setItem('aim-heard', JSON.stringify(heardLately.slice(-400))) } catch {}
  return s
}
let lastPal = -1
function place(song) {
  let p; do p = Math.floor(Math.random() * PALETTES.length); while (p === lastPal); lastPal = p
  const fits = SUITS[song.kind] || Object.keys(MAKE), w = Q.get('world') || any(fits.filter(x => x !== worldName).length ? fits.filter(x => x !== worldName) : fits)
  return [w, PALETTES[p]]
}
async function show() {
  while (!await refresh()) await wait(5)
  let player = null, sinceVJ = 0, due = 2, first = true
  for (;;) {
    const song = next(), [w, p] = place(song), up = sound.song(song.url, 0)
    if (!world) { enter(w, song, p) }
    if (!await up.ready) { up.close(); console.warn('skipped', song.title); await wait(1); await refresh(); continue }
    const begin = () => { up.play(); up.fade(1, 1.2) }, bed = () => { up.play(); up.fade(0.16, 1.5) }, go = () => { up.fade(1, 1.6); wipe(() => enter(w, song, p)) }
    let talked = false
    if (first && opens.skip) { talked = await speak('skip', opens.skip, bed, go) }
    else if (song.intro && sinceVJ >= due) { talked = await speak(song.vj, song.intro, bed, go) }
    if (talked) { sinceVJ = 0; due = 2 + Math.round(Math.random()) } else { sinceVJ++; if (up.el.paused) { begin(); wipe(() => enter(w, song, p)) } }
    first = false; player?.close(); player = up
    wait(talked ? 1.5 : 3).then(() => title(song))
    // once more before the end, then hand over a moment early so there's never a hole
    let again = false
    for (;;) {
      const left = (up.el.duration || song.seconds) - up.el.currentTime
      if (!again && left < 17 && up.el.duration > 60) { again = true; title(song, 8) }
      if (up.el.ended || left < 0.9 || up.el.error) break
      const at = up.el.currentTime; await wait(0.25)
      if (up.el.currentTime === at && !up.el.paused) { up.stuck = (up.stuck || 0) + 1; if (up.stuck > 60) break } else up.stuck = 0
      if (up.el.paused && !up.el.ended) up.play()
    }
    titleOff(); up.fade(0, 0.8); refresh(); await wait(0.35)
  }
}
window.SHOW = { enter, title, popUp, popDown, vjs, frame, worlds, PALETTES, get sound() { return sound }, wipe, get now() { return { worldName, list: list.length, lately: heardLately.map(s => s.title) } } }

await Promise.all([document.fonts.load('60px Bungee'), document.fonts.load('60px Marker'), document.fonts.load('italic 600 40px BC')]).catch(() => {})
if (DEMO) {
  list = await (await fetch('songs.json')).json(); let i = +(Q.get('song') || 0)
  const go = () => { const s = list[i++ % list.length]; const [w, p] = place(s); wipe(() => enter(w, s, p)); wait(2).then(() => title(s)) }
  const s = list[i], first = place(s); enter(first[0], s, Q.get('pal') ? PALETTES[+Q.get('pal')] : first[1]); if (!window.HOLD) { title(s); setInterval(go, 24000) }
  requestAnimationFrame(spin)
} else {
  enter(Q.get('world') || 'fuzz', { title: 'Midnight AIM', artist: 'AIM TV', album: 'All night long' }, PALETTES[0]); requestAnimationFrame(spin); vjs.load('skip')
  // in OBS, wait until the scene is really on air so the opening isn't missed
  if (OBS) await new Promise(r => { addEventListener('obsSourceActiveChanged', e => e.detail.active && r()); setTimeout(r, 12000) })
  await Promise.race([sound.wake(), wait(0.5)])
  if (sound.asleep) { const b = $('#tap'); b.hidden = false; await new Promise(r => b.onclick = r); await sound.wake(); b.hidden = true }
  show()
}
