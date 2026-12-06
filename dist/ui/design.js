const styles = ['frost', 'western', 'citadel', 'terminal', 'logbook', 'comic', 'archive', 'cadastre', 'dungeon']
export function visualStyle(game) {
 return styles.includes(game?.visual?.style) ? game.visual.style : ''
}

function luminance(hex) {
 const channels = hex.slice(1).match(/.{2}/g).map(value => parseInt(value,16)/255)
 return channels.map(value => value <= .04045 ? value/12.92 : ((value+.055)/1.055)**2.4)
  .reduce((sum,value,index) => sum + value*[.2126,.7152,.0722][index],0)
}
export function contrast(a,b) {
 const x = luminance(a), y = luminance(b)
 return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)
}

export function designTokens(theme) {
 const {bg,panel,paper,muted,accent} = theme
 if (![bg,panel,paper,muted,accent].every(value => /^#[0-9a-f]{6}$/i.test(value))) return null
 const readable = (text,surface,fallback) => contrast(text,surface)>=4.5 ? text : fallback
 return {
  bg,panel,paper,muted,accent,
  'title-font':theme['title-font'] || 'Table, sans-serif',
  'body-font':theme['body-font'] || 'Table, sans-serif',
  'accent-ink':contrast(bg,accent)>=contrast(paper,accent) ? bg : paper,
  'paper-accent':readable(accent,paper,bg),
  'panel-accent':readable(accent,panel,paper),
  'panel-muted':readable(muted,panel,paper)
 }
}

export function mark(game, className = '') {
 const path = game?.visual?.mark
 if (typeof path !== 'string' || !/^[MmLlHhVvQqTtCcSsAaZz0-9., +\-]+$/.test(path)) return ''
 return `<svg class="${className}" viewBox="0 0 160 112" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`
}

const patterns = {
 frost:'<path d="M22 16v14m-6-10 12 6m-12 0 12-6M94 69v10m-4-7 8 4m-8 0 8-4M140 112h3m-80-8h2" fill="none" stroke="COLOR"/>',
 western:'<path d="M0 17Q39 11 80 17T160 17M0 23Q39 17 80 23T160 23M0 89Q48 80 80 89T160 89M0 96Q48 86 80 96T160 96M26 61h2m33-13h2m61-9h2m17 24h2" fill="none" stroke="COLOR"/>',
 citadel:'<path d="M80 9l8 9-8 9-8-9zM3 53l8 9-8 9m154-18-8 9 8 9M80 97l8 9-8 9-8-9z" fill="none" stroke="COLOR"/>',
 terminal:'<defs><pattern id="scan" width="160" height="3" patternUnits="userSpaceOnUse"><path d="M0 1.5H160" stroke="COLOR" opacity=".28"/></pattern></defs><path d="M0 0H160V120H0Z" fill="url(#scan)"/><path d="M0 .5H160M0 30.5H160M0 60.5H160M0 90.5H160M.5 0V120M40.5 0V120M80.5 0V120M120.5 0V120" fill="none" stroke="COLOR"/>',
 logbook:'<path d="M0 19.5H160M0 43.5H160M0 67.5H160M0 91.5H160M0 115.5H160" fill="none" stroke="COLOR"/>',
 comic:'<defs><pattern id="dots" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.2" fill="COLOR"/><circle cx="6" cy="6" r="1" fill="COLOR"/></pattern></defs><path d="M0 0H160V120H0Z" fill="url(#dots)"/>',
 archive:'<path d="M0 30H160M0 60H160M0 90H160M25 0V120" fill="none" stroke="COLOR" stroke-dasharray="2 5"/>',
 cadastre:'<path d="M0 18H42L59 0M42 18L57 47H107L123 20H160M0 78H23L57 47M107 47L118 77L160 92M23 78L41 120M118 77L94 120" fill="none" stroke="COLOR"/>',
 dungeon:'<path d="M5 10l27-7M6 17l26-8M47 48l19-9M49 55l20-9M83 94l27-10M85 103l28-11M121 22l27-10m-24 16 24-9M129 75l25-9m-21 17 21-8" fill="none" stroke="COLOR"/>'
}
export function themedTokens(game) {
 const palette = designTokens(game.theme)
 const style = visualStyle(game)
 if (!style || !palette) return game.theme
 const svg = (color) => {
  const grit = ['frost','western','archive'].includes(style)
   ? '<defs><filter id="fibres"><feTurbulence type="fractalNoise" baseFrequency=".85 .18" numOctaves="2" stitchTiles="stitch" result="noise"/><feComposite in="SourceGraphic" in2="noise" operator="in"/></filter></defs><rect width="160" height="120" fill="'+color+'" filter="url(#fibres)" opacity=".07"/>'
   : ''
  const image = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120" viewBox="0 0 160 120">'+grit+'<g opacity=".17">'+patterns[style].replaceAll('COLOR',color)+'</g></svg>'
  return 'url("data:image/svg+xml,'+encodeURIComponent(image)+'")'
 }
 return {...palette,'table-pattern':svg(palette.muted),'paper-pattern':svg(palette.bg)}
}
