// Boxes are in sixteenths of a block. Facing north (-Z) matches Mineflayer yaw.
// Keep the sculpture independent of Three.js so the whole bestiary can be checked in CI.
const shapes = {
  // width, depth, body height, leg length, head width, head rise, head reach
  shell: [13, 14, 5, 2, 6, 0, 8], frog: [11, 10, 5, 2, 10, 2, 4],
  bird: [8, 11, 7, 3, 7, 4, 5], heron: [7, 9, 5, 6, 5, 6, 4],
  fish: [5, 12, 8, 2, 5, 0, 4], serpent: [8, 13, 4, 1, 6, 3, 5],
  newt: [8, 13, 4, 2, 9, 1, 6], bug: [8, 10, 6, 2, 6, 1, 5],
  crawler: [10, 13, 5, 2, 7, 1, 6], cat: [8, 12, 6, 5, 8, 3, 6],
  bear: [11, 14, 8, 4, 9, 2, 7], hound: [7, 13, 6, 5, 7, 3, 7],
  deer: [7, 12, 6, 7, 5, 5, 6], rabbit: [8, 10, 6, 2, 7, 4, 5],
  squirrel: [6, 9, 6, 3, 7, 4, 4]
}
export function sculpture ({ rig, traits, colors }) {
  const [w, d, h, leg, head, rise, reach] = shapes[rig]
  const [fur, coat, mark] = colors
  const dark = '171a2a', ivory = 'fff5dd'
  const parts = []
  const has = name => traits.includes(name)
  const add = (color, x, y, z, width, height, depth, joint = 'body') => {
    parts.push({ color, x, y, z, width, height, depth, joint })
  }
  const both = fn => { fn(-1); fn(1) }
  const mid = leg + h / 2, top = leg + h, face = mid + rise, nose = -reach - head * .39
  const avian = rig === 'bird' || rig === 'heron'
  const ears = ['bear', 'cat', 'hound', 'squirrel', 'deer', 'rabbit'].includes(rig)
  add(fur, 0, mid, 0, w, h, d)
  add(coat, 0, top - .35, 0, w - 1, 2, d - 1)
  add(ivory, 0, leg + .45, -1, w * .73, 1.25, d * .72)
  if (rise > 3) add(coat, 0, mid + rise / 2, -reach + 1, head * .74, rise + 1, 4)
  add(fur, 0, face, -reach, head, head * .77, head * .78)
  if (has('mask')) add(dark, 0, face + .6, nose, head + .3, 2.3, .5)
  if (avian || has('bill')) {
    const length = rig === 'heron' ? 6 : has('bill') ? 4 : 2.6
    add(mark, 0, face - .6, nose - length / 2, head * .55, 1.6, length)
    add('c46933', 0, face - 1.4, nose - length / 2, head * .45, .7, length - .3)
  } else {
    add(coat, 0, face - 1, nose - .45, head * .66, 1.95, ears ? 2.5 : 1.3)
    add(dark, 0, face - .65, nose - (ears ? 1.8 : 1.16), head * .29, .82, .4)
  }
  both(i => {
    const ex = i * head * .31, ey = face + (rig === 'frog' ? 3.3 : .68)
    if (rig === 'frog') add(coat, ex, ey, -reach - 2.3, 3, 3.5, 3.6)
    add(ivory, ex, ey, nose - .28, 1.95, 2.25, .67)
    add(dark, ex - i * .15, ey, nose - .66, 1.25, 1.91, .42)
    add('ffffff', ex - i * .35, ey + .5, nose - .9, .48, .48, .2)
    if (ears || has('ear')) {
      const n = has('ear') && rig !== 'bear' ? 5.5 : 2.5
      add(fur, ex, face + head * .34 + n / 2, -reach, 2.1, n, 2)
      add(mark, ex, face + head * .34 + n / 2, -reach - 1, 1, n * .65, .3)
    }
    if (has('fang')) add(ivory, ex * .8, face - 2.55, nose - 1.15, .95, 3, 1)
    if (has('whisker')) for (const y of [0, 1]) add(ivory, i * head * .51, face - 1 - y, nose, 4, .3, .35)
    if (has('antler')) {
      for (let k = 0; k < 3; k++) {
        add(coat, i * (2 + k * 1.45), face + 3 + k * 1.45, -reach + k * .6, 2, 2, 1.1)
        add(mark, i * (2 + k * 1.45), face + 4 + k * 1.45, -reach + k * .6, .8, 2, .85)
      }
    }
    if (has('antenna')) {
      add(dark, ex, face + 3, -reach, .7, 4, .7)
      add(mark, ex, face + 5, -reach, 1.65, 1.65, 1.65)
    }
    if (rig !== 'fish' && rig !== 'serpent') {
      const pairs = avian ? 1 : rig === 'crawler' ? 5 : rig === 'bug' ? 3 : 2
      for (let k = 0; k < pairs; k++) {
        const z = pairs === 1 ? 0 : d * (.3 - k * .6 / (pairs - 1))
        const x = i * (pairs > 2 ? w / 2 + .6 : w * .34)
        const width = pairs > 2 || avian ? 1.1 : rig === 'frog' && k === 0 ? 4 : 2.1
        const joint = i * (k % 2 ? 1 : -1) > 0 ? 'stepA' : 'stepB'
        add(fur, x, leg / 2 + .55, z, width, leg + 1, width, joint)
        add(avian ? mark : coat, x, .7, z - .6, width + .35, 1.4, width + 1.25, joint)
      }
    }
    if (has('claw')) {
      add(mark, i * (w / 2 + .6), mid, -d * .4, 2.2, 2, 6)
      add(coat, i * (w / 2 + .6), mid - 1, -d * .4 - 3, 1.2, 3, 1.3)
    }
    if (avian || has('wing') || has('fin')) {
      const fin = !avian && !has('wing')
      const wing = i > 0 ? 'right' : 'left'
      const n = fin ? 2 : 4
      for (let k = 0; k < n; k++) {
        const x = i * (w / 2 + 1 + k * 2)
        add(k % 2 ? coat : mark, x, mid + 1.5, k * 1.35, 2.1, 1.1, 8 - k, wing)
        add(fur, x, mid + 1.6, k * 1.35 + 3.8 - k / 2, 2.15, 1.3, 1.35, wing)
      }
    }
    if (has('spots')) for (let k = 0; k < 3; k++) add(mark, i * w / 2, mid, k * 3 - 3, .5, 1.7, 1.65)
  })
  if (has('stripe')) for (let k = 0; k < 3; k++) add(mark, 0, mid + .2, k * 3 - 3, w + .28, h + .75, 1.25)
  if (rig === 'shell' || has('shell')) {
    add(coat, 0, top, 0, w + 1.8, 2, d + 1.6)
    add(fur, 0, top + 1.5, 0, w - 1, 2, d - 1)
    for (const x of [-1, 0, 1]) add(coat, x * w * .24, top + 2.5, 0, w * .21, 1, d * .6)
  }
  const crown = top + (has('shell') || rig === 'shell' ? 3.5 : 1)
  if (has('lily') || has('bud')) {
    add('559542', 0, crown, 0, w * .8, .9, 7)
    both(i => {
      add(mark, 2 * i, crown + 1, 0, 2.4, 2, 2.7)
      add(mark, 0, crown + 1, 2 * i, 2.7, 2, 2.4)
    })
    add('ffb92f', 0, crown + 1.8, 0, 2, 2.5, 2)
  }
  if (has('berry')) for (const [x, z] of [[-2, 1], [1, 2], [0, -1]]) add(mark, x, crown + 1.3, z, 2.6, 2.8, 2.6)
  if (has('pine')) for (let i = 0; i < 3; i++) add(coat, 0, crown + 1 + i * 2, 0, 7 - i * 2, 2, 7 - i * 2)
  if (has('leaf')) both(i => {
    for (let k = 0; k < 3; k++) add(k === 2 ? 'a4dc52' : '529739', i * (1.5 + k * 1.4), crown + k, 2, 2, 1, 4 - k)
  })
  if (has('crest')) for (let i = 0; i < 3; i++) add(i ? coat : mark, 0, face + head * .39 + i * .65, -reach + i, 2.4, 1.4, 1.8)
  if (has('spiral')) {
    add(coat, 0, top + 2, 1, 5, 7, 7)
    both(i => add(mark, i * 2.5, top + 2, 1, .6, 3.8, 3.8))
  }
  if (rig === 'fish' || has('fin')) add(mark, 0, top + 1, 1, 1, 3, 6)
  const tail = (color, y, z, width, height, depth) => add(color, 0, y, d / 2 + z, width, height, depth, 'tail')
  if (has('plume')) {
    tail(coat, mid + 2, 2, 4, 8, 4)
    tail(mark, mid + 6, 1, 4.2, 3, 5)
  } else if (has('paddle')) tail(coat, mid - 2, 3, 5, 1.6, 7)
  else if (rig === 'fish' || rig === 'newt') tail(mark, mid, 2, 1.5, 6, 5)
  else if (has('tail') || rig === 'serpent') {
    for (let i = 0; i < 4; i++) tail(i === 3 ? mark : coat, mid + i * .5, i * 2, 3 - i * .4, 2.4, 2.4)
  } else if (avian || has('fan')) tail(coat, mid + 1, 2, 6, 1.5, 5)
  if (has('sting')) tail(dark, mid, 2, 1, 1, 5)
  return parts
}
