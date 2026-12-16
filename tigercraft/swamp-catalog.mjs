// node tigercraft/swamp-catalog.mjs ../MinecraftEconomy/src/main/resources/swamp.psv
import { readFileSync, writeFileSync } from 'node:fs'

// Diet is natural-history flavor for each hybrid, independent of its battle targets.
const diet = {
  lily: 'Pondweed and snails', frake: 'Crickets and minnows', tigley: 'Seeds and midges', coyo: 'Grass shoots and voles',
  possa: 'Berries and grubs', snapjay: 'Acorns and crayfish', jaws: 'Fish and frogs', hybird: 'Clover and mice',
  torrent: 'Moths and fish fry', duck: 'Pond seeds and larvae', mire: 'Mice and cicadas', tat: 'Beetles and voles',
  lantern: 'Fish and tree sap', gillpond: 'Flower nectar and plankton', gilldeep: 'River insects and pollen',
  toad: 'Slugs and flies', farso: 'Berries, shoots and mice', pede: 'Silverfish and crickets', mock: 'Mice and berries',
  ser: 'Water voles and frogs', bob: 'Rabbits and young leaves', aby: 'Mice and crayfish', mury: 'Nectar and clover',
  mess: 'Willow bark and roots', copper: 'Mice and grasshoppers', claw: 'Minnows and nuts', mystery: 'Algae and small fish',
  shadow: 'Fish and fallen fruit', invasor: 'Aphids and tree sap', fernie: 'Fern tips and acorns', mud: 'Worms and algae',
  poudy: 'Duckweed and water bugs', bind: 'Flies and small spiders', torta: 'Raspberries and snails', skiffy: 'Nectar and nuts',
  swolk: 'Frogs and voles', hugpool: 'Tadpoles and insects', speron: 'Tree sap and minnows', pip: 'Nectar and bark grubs',
  gill: 'Pollen and pond insects', meer: 'Milkweed nectar and leaves', ad: 'Fish and rodents', saber: 'Rabbits and squirrels',
  burrow: 'Leaf litter and grubs', green: 'Flies and springtails', rod: 'Mosquitoes and nectar', peep: 'Flies and caterpillars',
  lily2: 'Water plants and larvae', bdeer: 'Clover and pollen', foxbar: 'Mice and berries', leaf: 'Midges and nectar',
  dee: 'Berries and tender buds', mono: 'Clover and milkweed nectar', bobee: 'Mice, fish and nectar', trout: 'Voles and lily bulbs',
  ignis: 'Pine seeds and snails', leopard: 'Aphids and fungi', hug: 'Fish and water bugs', granola: 'Acorns and sunflower seeds',
  east: 'Willow shoots and voles'
}
const rows = readFileSync(process.argv[2], 'utf8').trim().split(/\r?\n/).slice(1)
const lines = rows.map((row, plate) => {
  const [id, name, hp, power, fraction, move, effect, charged, bonus, home, mood, motion, size, pace, jump, group, rig, traits, colors, note] = row.split('|')
  if (!diet[id]) throw Error('Missing field note for ' + id)
  return '  ' + id + ': ' + JSON.stringify({
    name, hp: +hp, power: +power, fraction, move, effect, charged, bonus, home, mood, motion, scale: size / 100,
    pace: +pace, jump: +jump, group: +group, rig, traits: traits.split(' '), colors: colors.split(' '), note, food: diet[id], plate
  })
})
writeFileSync(new URL('../src/swampCatalog.mjs', import.meta.url),
  '// Generated from the pinned Economy swamp.psv by tigercraft/swamp-catalog.mjs\nexport const forms = {\n' + lines.join(',\n') + '\n}\n')
