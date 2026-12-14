// Original Bot Lab robot suits. Four faces per limb and independent top/bottom UVs.
import sharp from 'sharp'
export const suits={
  Ember:['#e65d30','#ffda71'],Tide:['#168bb6','#6ef5df'],Fern:['#389464','#d3ff82'],
  Nova:['#834dd6','#ffabd5'],Frost:['#9ebcda','#ffffff'],Onyx:['#394557','#fcbc37']
}
export async function textures(){
  const images=new Map()
  for(const [name,[base,light]] of Object.entries(suits)){
    const data=Buffer.alloc(64*64*4)
    const dark='#152333',steel='#31485b'
    function box(x,y,w,h,color){
      for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)data.writeUInt32BE(parseInt(color.slice(1)+'ff',16),4*(j*64+i))
    }
    function cube(x,y,w,d,h,color){
      box(x+d,y,w*2,d,color)
      box(x,y+d,2*(w+d),h,color)
      box(x,y+d+h-2,2*(w+d),2,dark)
    }
    cube(0,0,8,8,8,base)
    box(0,10,32,4,dark)
    box(9,11,6,2,steel)
    for(const x of [10,13])box(x,11,1,2,light)
    box(11,8,2,2,light)
    box(11,14,2,1,base)
    cube(16,16,8,4,12,base)
    box(20,21,8,3,dark);box(22,22,4,1,light)
    box(22,26,4,3,steel);box(23,27,2,1,light)
    for(const [x,y] of [[40,16],[32,48],[0,16],[16,48]]){
      cube(x,y,4,4,12,steel)
      box(x,y+4,16,4,base);box(x,y+8,16,1,light)
      box(x,y+11,16,2,base)
    }
    images.set(name,await sharp(data,{raw:{width:64,height:64,channels:4}}).png().toBuffer())
  }
  return images
}
