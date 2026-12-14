// Modern Paper sends typed NBT chat components, including nested lists and extras.
export function itemText(value,depth=0){
  if(value==null||depth>24)return ''
  const render=x=>itemText(x,depth+1)
  if(Array.isArray(value))return value.map(render).join('')
  if(typeof value==='string'){
    if(/^[{["]/.test(value)){
      try{return render(JSON.parse(value))}catch{}
    }
    return value
  }
  if(typeof value!=='object')return String(value)
  if('value' in value&&'type' in value)return render(value.value)
  return render(value.text??value.translate)+render(value.extra)
}
export function tooltip(name,lore,fallback){
  const lines=Array.isArray(lore)?lore:lore?.value?.value??lore?.value??[lore]
  return [itemText(name)||fallback,...(Array.isArray(lines)?lines:[lines]).map(x=>itemText(x))].filter(Boolean).join('\n')
}
