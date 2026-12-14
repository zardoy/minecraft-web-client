// Original TigerCraft pixel art, standard 64x64 wide-arm UV layout.
export const designs={
  Trailblazer:['Adventurers','#b97b55','#382c23','#358d91','#293e68','explorer'],
  Scout:['Adventurers','#e0ac83','#ac5426','#699a45','#68493b','explorer'],
  Inventor:['Adventurers','#855436','#292022','#e6a44c','#3f526b','goggles'],
  Skater:['Adventurers','#d59d7a','#704027','#814ed0','#27314e','hoodie'],
  Botanist:['Adventurers','#6d4733','#201b22','#3e8763','#b98e5d','explorer'],
  Astronaut:['Adventurers','#e5b992','#68493a','#e1e8ed','#a4b4c8','space'],
  SolarKnight:['Heroes','#be8660','#432f25','#a92c37','#6e1c2d','solar'],
  StormCaptain:['Heroes','#b98761','#432f25','#254e93','#243a68','star'],
  VerdantGuardian:['Heroes','#a9c572','#283f30','#416f35','#42406c','power'],
  IronRegent:['Heroes','#b78a6a','#313b35','#3b7651','#374344','regent'],
  ShadowAgent:['Heroes','#9b684e','#2b252a','#303344','#24252d','mask'],
  ThunderWarden:['Heroes','#e0b18c','#c99745','#424b63','#282f48','thunder'],
  RosePrincess:['Fantasy','#e7b48f','#865035','#d6679a','#ab477b','royal'],
  MoonPrincess:['Fantasy','#a56c51','#29283a','#6267b1','#45477e','royal'],
  FrostRoyal:['Fantasy','#f0c6aa','#e4ca86','#62b9d2','#427eaa','royal'],
  ForestElf:['Fantasy','#c9906b','#b66338','#397d59','#604b37','elf'],
  Spellkeeper:['Fantasy','#8b5c47','#45343e','#7454ac','#42305c','wizard'],
  RoyalKnight:['Fantasy','#c99a77','#4d362e','#a8b3c2','#626f83','knight'],
  Tiger:['Animals','#e3933b','#57331f','#e3933b','#e3933b','tiger'],
  Panda:['Animals','#f2eee0','#252c33','#f2eee0','#30343b','panda'],
  Fox:['Animals','#d8793c','#753722','#d8793c','#9c4929','fox'],
  Axolotl:['Animals','#f3aec5','#d8659b','#f3aec5','#e98aaa','axolotl']
}
function shade(hex,f){return '#'+[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*f))).toString(16).padStart(2,'0')).join('')}
export function rawSkin(id){
  const [,skin,hair,shirt,pants,style]=designs[id]
  const pixels=Buffer.alloc(64*64*4)
  const box=(x,y,w,h,c)=>{const color=parseInt(c.slice(1)+'ff',16);for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)pixels.writeUInt32BE(color,(j*64+i)*4)}
  function cube(x,y,w,d,h,c){
    box(x+d,y,w,d,shade(c,1.15));box(x+d+w,y,w,d,shade(c,.72))
    box(x,y+d,d,h,shade(c,.83));box(x+d,y+d,w,h,c)
    box(x+d+w,y+d,d,h,shade(c,.91));box(x+2*d+w,y+d,w,h,shade(c,.86))
  }
  const animal=['tiger','panda','fox','axolotl'].includes(style)
  cube(0,0,8,8,8,skin)
  if(!animal){
    box(8,0,8,8,hair);box(0,8,32,2,hair);box(0,10,8,3,hair);box(16,10,16,5,hair)
    box(8,10,1,2,hair);box(15,10,1,2,hair)
    box(10,11,2,1,'#f5f2e8');box(13,11,2,1,'#f5f2e8')
    box(11,11,1,1,'#283641');box(13,11,1,1,'#283641')
    box(11,14,2,1,shade(skin,.68))
  }else{
    box(9,11,2,2,'#25303b');box(13,11,2,2,'#25303b')
    box(10,13,4,2,style==='axolotl'?'#f8d8df':'#f9eee0');box(11,13,2,1,'#47313a')
  }
  cube(16,16,8,4,12,shirt)
  const armor=['solar','star','regent','mask','thunder','knight','space'].includes(style)
  for(const [x,y] of [[40,16],[32,48]]){
    cube(x,y,4,4,12,armor?shirt:skin)
    box(x,y+4,16,armor?8:4,shirt)
    if(armor)box(x,y+12,16,4,shade(pants,.8))
    else box(x+4,y+8,1,7,shade(skin,.85))
    if(animal)box(x,y+4,16,12,shirt)
  }
  for(const [x,y] of [[0,16],[16,48]]){
    cube(x,y,4,4,12,pants)
    box(x,y+13,16,3,animal?shade(pants,.75):'#353039')
    box(x+4,y+4,1,8,shade(pants,.83))
  }
  box(20,20,8,1,shade(shirt,1.25));box(20,29,8,2,shade(shirt,.7))
  if(style==='explorer'||style==='elf'){
    box(21,20,6,2,shade(shirt,.65));box(23,22,2,7,shade(shirt,1.24));box(20,27,3,2,'#a97a42')
    box(20,30,8,1,'#6d4931');box(23,29,2,2,'#edc26b')
  }
  if(style==='goggles'){box(8,10,8,3,'#353d49');box(9,11,2,1,'#79d8e5');box(13,11,2,1,'#79d8e5');box(21,23,6,4,'#805638');box(22,24,4,1,'#e0bf70')}
  if(style==='hoodie'){box(0,8,32,2,shirt);box(0,10,8,4,shirt);box(16,10,16,4,shirt);box(22,21,1,5,'#e8ddea');box(25,21,1,5,'#e8ddea');box(22,27,4,2,shade(shirt,.7))}
  if(style==='space'||style==='regent'||style==='mask'){
    box(0,8,32,8,style==='space'?'#dce5ea':style==='regent'?'#536675':'#303344')
    box(8,10,8,3,'#182b3c');box(9,11,2,1,'#82d8e2');box(13,11,2,1,'#82d8e2')
    box(22,23,4,3,'#bac8c8');box(23,24,2,1,'#43677c')
    if(style==='regent'){box(0,8,8,8,'#345a40');box(16,8,16,8,'#345a40');box(21,27,6,2,'#b4bdb0')}
  }
  if(style==='solar'||style==='star'||style==='power'||style==='thunder'||style==='knight'){
    const emblem=style==='solar'?'#ffd36a':style==='star'?'#f3ead5':style==='power'?'#cbe791':style==='thunder'?'#ffe29a':'#d8e2e9'
    box(22,22,4,5,shade(shirt,.63));box(23,23,2,3,emblem);box(22,24,4,1,emblem)
    box(20,30,8,1,'#343742');box(23,29,2,2,emblem)
    if(style==='knight'){box(0,8,32,3,'#9aa7b5');box(8,11,8,2,'#39444e');box(11,13,2,3,'#9aa7b5')}
  }
  if(style==='royal'||style==='wizard'){
    const gold=style==='wizard'?'#c9a4f1':'#f3c56b'
    box(8,8,8,1,gold);for(const x of [9,12,15])box(x,7,1,2,gold)
    box(22,20,4,1,gold);box(23,21,2,2,gold);box(20,27,8,1,gold)
    for(const [x,y] of [[0,16],[16,48]]){box(x,y+4,16,9,shirt);box(x+4,y+8,1,5,shade(shirt,1.25));box(x,y+12,16,1,gold)}
  }
  if(animal){
    box(22,21,4,8,style==='axolotl'?'#fbd0df':'#f4e9d7')
    if(style==='tiger'){for(const x of [8,11,14])box(x,8,1,3,hair);for(const y of [11,14]){box(8,y,1,1,hair);box(15,y,1,1,hair)}for(const [x,y] of [[40,16],[32,48],[0,16],[16,48]])for(const off of [6,10])box(x,y+off,16,1,hair);box(20,23,2,1,hair);box(26,26,2,1,hair)}
    if(style==='panda'){box(8,10,3,3,hair);box(13,10,3,3,hair);box(10,11,1,1,'#ffffff');box(13,11,1,1,'#ffffff');for(const [x,y] of [[40,16],[32,48]])box(x,y+4,16,12,hair)}
    if(style==='fox'){box(8,8,2,2,hair);box(14,8,2,2,hair);box(8,14,8,2,'#f4e9d7')}
    if(style==='axolotl'){for(const x of [0,16])for(const y of [9,12,15])box(x,y,8,1,hair)}
  }
  return pixels
}
