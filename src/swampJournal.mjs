import { forms } from './swampCatalog.mjs'

const habitats = {
  BROOK: 'Forest brook', POND: 'Pond', VERNAL: 'Vernal pool', MAPLE: 'Red maple swamp', SHRUB: 'Shrub swamp',
  FLOOD: 'Floodplain forest', UPLAND: 'Upland woods', MEADOW: 'Sun meadow', MARSH: 'Freshwater marsh', RIDGE: 'Rocky ridge'
}
const habits = {
  shy: 'Shy. Flees when hurt and never hunts on its own.',
  guard: 'Defensive. Leaves others alone until a player or creature attacks it, then fights back.',
  hunt: 'Predator. In the wilderness it hunts nearby players and creatures of other species in sight.'
}
const travel = { land: 'Land mount', soar: 'Flying mount', boat: 'Water mount', swim: 'Swims', fly: 'Flies', hop: 'Hops', walk: 'Walks' }
const effects = {
  blind: 'blinds and slows', bind: 'holds in place', burn: 'ignites', crush: 'heavy knockback',
  desperate: 'stronger below 30 HP', drain: 'absorbs damage as HP', execute: 'finishes weakened forms',
  expose: 'weakens and recovers quickly', finish: 'extra damage at half HP', guard: 'temporary protection',
  gust: 'blows back', haste: 'shorter cooldown', haunt: 'strong against unhurt forms', heal: 'restores own HP',
  leap: 'lunges forward', pull: 'draws closer', push: 'knocks back', rend: 'weakens', repel: 'breaks pursuit',
  rest: 'absorbs HP, long cooldown', sicken: 'weakens', slow: 'slows', sting: 'weakens', stun: 'stuns',
  swarm: 'stronger near other forms', tighten: 'tightens each cycle', venom: 'poisons'
}

export function traits (form, level = 5) {
  const score = form.hp + form.power * 2
  return {
    rarity: form.hp <= 80 && score <= 120 ? 'Common' : score <= 180 ? 'Uncommon' : score <= 260 ? 'Rare' : 'Legendary',
    power: Math.round(form.power * (1 + .04 * (level - 5)) * 10) / 10,
    ride: ['land', 'soar', 'boat'].includes(form.motion),
    home: habitats[form.home], behavior: habits[form.mood], movement: travel[form.motion],
    strike: effects[form.effect], special: effects[form.bonus]
  }
}

// Only locally authored catalog strings and validated numbers reach the markup.
export function readJournal (rows) {
  const pets = [], discoveries = new Map()
  for (const row of rows) {
    const [kind, key, tag, hp, level, xp, need, state] = row.split('|')
    if (!Object.hasOwn(forms, key)) continue
    if (kind === 'd' && ['1', '2'].includes(tag)) discoveries.set(key, +tag)
    if (kind !== 'p' || !/^[a-f0-9-]{36}$/.test(tag) || ![hp, level, xp, need, state].every(n => Number.isInteger(+n))) continue
    if (+hp < 1 || +hp > forms[key].hp || +level < 5 || +level > 30 || +state < 0 || +state > 2 || +xp < 0 || +need < 0) continue
    pets.push({ key, tag, hp: +hp, level: +level, xp: +xp, need: +need, state: +state })
  }
  for (const p of pets) discoveries.set(p.key, 2)
  return { pets, party: pets.filter(p => p.state !== 2), discoveries }
}

const style = `
:host{all:initial;position:fixed;inset:0;z-index:10000;display:grid;place-items:center;background:#031315b8;font:15px/1.45 system-ui,sans-serif;color:#f6f4df;pointer-events:auto;cursor:auto}
*{box-sizing:border-box}
main{width:min(940px,95vw);max-height:92vh;display:flex;flex-direction:column;background:#10282b;border:1px solid #507473;box-shadow:0 15px 80px #0009;border-radius:14px;overflow:hidden}
header,nav,.row,footer{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
header{padding:18px 24px 12px;justify-content:space-between}
h1,h2,p{margin:0}h1{font-size:clamp(19px,3vw,27px)}h2{font-size:23px;letter-spacing:-.5px}
small,dt{font:bold 11px/1.6 ui-monospace,monospace;color:#95ddbc;text-transform:uppercase;letter-spacing:1px}
nav{padding:0 24px 14px;border-bottom:1px solid #44605f}
button{font:inherit;font-weight:650;color:inherit;background:#204248;border:1px solid #4c706e;border-radius:7px;padding:8px 14px;cursor:pointer}
button:is(:hover,:focus-visible){border-color:#ffcc7a;background:#315456;outline:none}
button[aria-pressed=true],button.primary{color:#092623;background:#94e5ba;border-color:#94e5ba}
section{overflow:auto;padding:20px 24px;overscroll-behavior:contain;min-height:140px}
.grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(175px,100%),1fr))}
.party{grid-template-columns:repeat(auto-fit,minmax(min(215px,100%),1fr))}
.card{padding:12px;text-align:left;display:grid;gap:6px;align-content:start}
.art{display:block;width:100%;max-width:300px;aspect-ratio:23/14;margin:auto;background-image:url('/swamp-forms.png');background-size:693.913% 1678.571%;border-radius:6px}
.card b{font-size:17px}.row{justify-content:space-between}.gold{color:#ffcd7b}
.sub,footer{font-size:13px;color:#bfd4d1}footer{padding:12px 24px;border-top:1px solid #44605f}
.bar{display:block;height:7px;border-radius:3px;background:#091d20;overflow:hidden}.bar i{display:block;height:100%;background:#96df9d}.bar.xp i{background:#ffc569}
.detail{display:grid;grid-template-columns:minmax(200px,1fr) 1.5fr;gap:22px;margin:16px 0}
.info{display:grid;align-content:start;gap:10px}dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0}dd{margin:0}
.move{border-left:3px solid #86d6ae;padding:6px 12px;background:#19393c}.move:last-child{border-color:#ffcc7a}
.filters{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}.filters button{font-size:13px}.empty{padding:20px;border:1px dashed #466562;border-radius:6px;color:#b9d4cf}
@media(max-width:620px){.detail{grid-template-columns:1fr}.art{max-width:190px}header,nav,section,footer{padding:10px 14px}button{padding:7px 9px}:host{font-size:14px}}
`

function portrait (f) {
  const x = 56 + f.plate % 6 * 250, y = 183 + Math.floor(f.plate / 6) * 209
  return `<span role="img" aria-label="${f.name}" class="art" style="background-position:${100 * x / 1366}% ${100 * y / 2210}%"></span>`
}
function bar (n, max, kind = '') {
  return `<span class="bar ${kind}"><i style="width:${max ? Math.min(100, 100 * n / max) : 100}%"></i></span>`
}
function button (action, name, active) {
  return `<button data-action="${action}" ${active == null ? '' : 'aria-pressed="' + active + '"'}>${name}</button>`
}
function vitals (p, f) {
  return `<div class="row"><b>Lv ${p.level}</b> ${p.hp} / ${f.hp} HP</div>${bar(p.hp, f.hp)}
    <div class="sub">${p.need ? p.xp + ' / ' + p.need + ' XP' : 'Max level'}</div>${bar(p.xp, p.need, 'xp')}`
}

export function profile (key, pet, mounted) {
  const f = forms[key], t = traits(f, pet?.level)
  const status = pet ? ['In party', 'Following', 'In storage'][pet.state] : 'Base stats'
  const actions = []
  if (pet && pet.state !== 2) {
    actions.push(button(7, pet.state ? 'Recall' : 'Call'))
    if (t.ride && pet.state) actions.push(button(8, mounted ? 'Dismount' : 'Ride'))
    if (pet.hp < f.hp) actions.push(button(9, '+30 tonic'), button(10, '+80 tonic'))
  }
  return `<div class="detail"><div class="info">${portrait(f)}
    <small>${status} &nbsp; • &nbsp; <span class="gold">${t.rarity}</span></small>
    <h2>${f.name}</h2><p class="sub">${f.note}</p>
    ${pet ? vitals(pet, f) : '<b>' + f.hp + ' HP</b>'}
    <div class="row">${actions.join('')}</div></div>
    <div class="info"><small>In the wild</small><p>${t.behavior}</p>
    <dl><dt>Habitat</dt><dd>${t.home} • ${f.group === 1 ? 'Solitary' : 'Groups of 2–' + f.group}</dd>
    <dt>Diet</dt><dd>${f.food}</dd><dt>Travel</dt><dd>${t.movement}${t.ride ? '' : ' • Cannot ride'}</dd>
    <dt>Speed</dt><dd>${f.pace}${f.motion === 'land' || f.motion === 'hop' ? ' • Jump ' + f.jump : ''}</dd></dl>
    <small>Battle &nbsp; / &nbsp; Strength ${t.power}</small>
    <div class="move"><b>${f.move}</b> • ${t.power ? t.power + ' power' : 'Support'}<br>${t.strike}</div>
    <div class="move"><b>${f.charged}</b> • Every third attack<br>${f.fraction} of target HP • ${t.special}</div></div></div>`
}

export function journalUI (modals, send, mounted) {
  let host, root, data, selected, tab = 'party', filter = 'all', scroll = 0
  const modal = { reactType: 'swamp-journal' }
  const top = () => modals.activeModalStack.at(-1)?.reactType === modal.reactType
  function close () {
    if (!host) return
    host.remove()
    host = root = selected = undefined
    modals.hideModal(modal)
  }
  function card (key, pet) {
    const f = forms[key]
    const status = pet ? ['Party', 'Out now', 'Storage'][pet.state] : data.discoveries.get(key) === 2 ? 'Caught' : 'Seen'
    return `<button class="card" data-action="open-${pet?.tag ?? key}">${portrait(f)}
      <small>${status} • ${habitats[f.home]}</small><b>${f.name}</b>
      ${pet ? vitals(pet, f) : '<span class="sub">' + traits(f).rarity + '</span>'}</button>`
  }
  function paint () {
    const { party, pets, discoveries } = data
    const caught = [...discoveries.values()].filter(n => n === 2).length
    let body
    if (selected) {
      const pet = pets.find(p => p.tag === selected)
      const key = pet?.key ?? selected
      const copies = pets.filter(p => p.key === key)
      body = button('back', '← Back') + (copies.length > 1 ? ' ' + copies.map((p, i) => button('open-' + p.tag, 'Copy ' + (i + 1), p === pet)).join(' ') : '') + profile(key, pet, mounted())
    } else if (tab === 'party') {
      body = '<div class="grid party">' + party.map(p => card(p.key, p)).join('') +
        '<div class="empty">Open slot<br><br>Right-click to throw an Element Ball at a wild form. Lower HP improves your odds.</div>'.repeat(3 - party.length) + '</div>'
    } else {
      const cards = [...discoveries].filter(([, flag]) => filter === 'all' || flag === (filter === 'caught' ? 2 : 1))
        .map(([key]) => card(key, pets.find(p => p.key === key && p.state !== 2) ?? pets.find(p => p.key === key)))
      body = '<div class="filters">' + button('all', 'Seen ' + discoveries.size + ' / 60', filter === 'all') +
        button('caught', 'Captured ' + caught, filter === 'caught') + button('wild', 'Seen only', filter === 'wild') + '</div>' +
        (cards.length ? '<div class="grid">' + cards.join('') + '</div>' : '<p class="empty">No entries here yet. Aim at a creature to record it.</p>')
    }
    root.innerHTML = `<style>${style}</style><main role="dialog" aria-modal="true" aria-label="Great Swamp">
      <header><h1>Great Swamp</h1>${button('close', 'Close ×')}</header>
      <nav>${button('party', 'Party ' + party.length + ' / 3', tab === 'party')}${button('guide', 'Field guide', tab === 'guide')}</nav>
      <section>${body}</section><footer>${selected ? 'Click your companion, then click a target. Zero HP is permanent.' : 'Select a portrait for field notes. Visit Frost Mart for free healing.'}</footer></main>`
    root.querySelector('section').scrollTop = selected ? 0 : scroll
    root.querySelector(selected ? '[data-action=back]' : '[aria-pressed=true]')?.focus({ preventScroll: true })
  }
  function handle (event) {
    const action = event.target.closest('button')?.dataset.action
    if (!action || !top()) return
    if (action === 'close') return close()
    if (action.startsWith('open-')) {
      if (!selected) scroll = root.querySelector('section').scrollTop
      selected = action.slice(5)
    } else if (['7', '8', '9', '10'].includes(action)) {
      send([Number(action), ...new TextEncoder().encode(selected)])
      if (+action < 9) close()
      return
    } else {
      selected = undefined
      if (action !== 'back') scroll = 0
      if (['party', 'guide'].includes(action)) tab = action
      if (['all', 'caught', 'wild'].includes(action)) filter = action
    }
    paint()
  }
  return {
    get open () { return Boolean(host) },
    close,
    sync () { if (host && !top()) close() },
    show (rows) {
      if (!modals) return
      data = readJournal(rows)
      if (data.party.length > 3) return close()
      if (!host) {
        tab = 'party'
        filter = 'all'
        scroll = 0
        modals.showModal(modal)
        document.exitPointerLock?.()
        host = document.createElement('div')
        root = host.attachShadow({ mode: 'open' })
        root.addEventListener('click', handle)
        document.body.append(host)
      }
      if (selected && !data.pets.some(p => p.tag === selected) && !data.discoveries.has(selected)) selected = undefined
      paint()
    }
  }
}

// The multiplayer profile has no sound pack. Unlock audio from a user gesture.
export function music () {
  let audio
  function unlock () {
    if (!window.AudioContext) return
    audio ??= new window.AudioContext()
    if (audio.state === 'suspended') void audio.resume()
  }
  const songs = { '!heal': [392, 494, 587, 784, 988], '!drink': [587, 784], '!level': [523, 659, 784, 1047] }
  window.addEventListener('pointerdown', unlock, true)
  window.addEventListener('keydown', unlock, true)
  return {
    play (event) {
      if (!audio) return
      songs[event]?.forEach((hz, i) => {
        const source = audio.createOscillator(), volume = audio.createGain(), t = audio.currentTime + i * .14
        source.frequency.value = hz
        volume.gain.setValueAtTime(0, t)
        volume.gain.linearRampToValueAtTime(.07, t + .015)
        volume.gain.exponentialRampToValueAtTime(.0001, t + .36)
        source.connect(volume).connect(audio.destination)
        source.start(t)
        source.stop(t + .38)
      })
    },
    dispose () {
      window.removeEventListener('pointerdown', unlock, true)
      window.removeEventListener('keydown', unlock, true)
      void audio?.close()
    }
  }
}
