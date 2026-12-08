const themeIds = {
 frost:'zombicide-white-death',
 western:'zombicide-undead-or-alive',
 citadel:'game-of-thrones',
 terminal:'star-wars-outer-rim',
 logbook:'unfathomable',
 comic:'unmatched',
 archive:'intent-to-kill',
 cadastre:'carcassonne',
 dungeon:'munchkin',
 survival:'maximum-apocalypse',
 botanical:'defenders-of-the-wild',
 poster:'sobakistan',
 broadsheet:'hogwarts-battle',
 'stone-quest':'dungeon-saga-origins',
 'midnight-cinema':'spooktacular',
 quarantine:'pathologic',
 warrant:'bang-star-wars',
 contract:'deal-with-the-devil',
 atlas:'geroi-3',
 storybook:'fluxx-alice',
 marble:'cyclades'
}
export function visualStyle(game) {
 const style = game?.visual?.style
 return Object.hasOwn(themeIds,style) ? style : ''
}
export const gameName=game=>game.visual?.tableTitle||game.name

export function matchLayout(game) {
 const layout=game?.visual?.matchLayout
 return game?.modules.includes('match-log') && ['comic','dossier','ledger','poster','cinema','warrant','contract','atlas','storybook','marble-auction'].includes(layout) ? layout : ''
}

export function trackerLayout(game) {
 const layout=game?.visual?.trackerLayout
 return game?.modules.includes('score-tracker') && ['dungeon','cinema','warrant','contract','atlas'].includes(layout) ? layout : ''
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

function tint(base,target,surface,minimum=4.5){
 if(contrast(base,surface)>=minimum)return base
 const channels=color=>color.slice(1).match(/../g).map(x=>parseInt(x,16))
 const a=channels(base),b=channels(target)
 for(let i=1;i<=32;i++){
  const hex='#'+a.map((n,j)=>Math.round(n+(b[j]-n)*i/32).toString(16).padStart(2,'0')).join('')
  if(contrast(hex,surface)>=minimum)return hex
 }
 return target
}

export function designTokens(theme) {
 const {bg,panel,paper,muted,accent} = theme
 if (![bg,panel,paper,muted,accent].every(value => /^#[0-9a-f]{6}$/i.test(value))) return null
 return {
  bg,panel,paper,muted,accent,
  'title-font':theme['title-font'] || 'Table, sans-serif',
  'body-font':theme['body-font'] || 'Table, sans-serif',
  'accent-ink':contrast(bg,accent)>=contrast(paper,accent) ? bg : paper,
  'paper-accent':tint(accent,bg,paper),
  'panel-accent':tint(accent,paper,panel),
  'danger-on-panel':tint('#dc6c68',paper,panel),
  'danger-on-paper':tint('#b33838',bg,paper),
  'panel-muted':contrast(muted,panel)>=4.5 ? muted : paper
 }
}

export function mark(game, className = '') {
 const path = game?.visual?.mark
 if (typeof path !== 'string' || !/^[MmLlHhVvQqTtCcSsAaZz0-9., +\-]+$/.test(path)) return ''
 return `<svg class="${className}" viewBox="0 0 160 112" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`
}

export function themeId(game) {
 const style = visualStyle(game)
 if (!style) return ''
 const expected = themeIds[style]
 return game.visual.id === expected ? game.visual.id : expected
}

export function copy(game,key,fallback) {
 const label = game?.visual?.copy?.[key]
 return typeof label === 'string' && label.trim() ? label : fallback
}

// Solid text surfaces sit above the ornaments. Keeping these as individual
// small tiles avoids raster downloads and large filter regions.
const textures = {
 grain:[64,64,
  '<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" stitchTiles="stitch" result="g"/><feComposite in="SourceGraphic" in2="g" operator="in"/></filter><path fill="INK" opacity=".045" filter="url(#n)" d="M0 0h64v64H0z"/>'],
 foxing:[211,173,
  '<path fill="INK" opacity=".18" d="M9 17l2-1 1 2-2 1zm34 26 3-2 4 1-1 3-5 1zm9 6 2-1 2 2-2 1zm55 68 2-3 4 1 1 4-4 1zm6 7 3-2 2 2-2 2zm48-97 4-1 1 3-3 1zm14 129 2-1 3 2v3l-3-1zm22-68 2-2 1 2-1 2zm-175 48 3-1 2 2-3 2zm6 5 2-1v3l-2-1z"/>'],
 frost:[64,16,
  '<path fill="INK" opacity=".28" d="M0 0h64v2l-8 5-6-4-10 10-8-6-9 7-7-7-8 5-8-7z"/>'],
 icicles:[180,49,
  '<path fill="INK" opacity=".8" d="M0 0h180v4l-12 2-7 15-5-14-11 2-8 37-6-35-12 5-5-8-12-4-7 18-4-14-16 2-6 9-6-13-16 3-7 34-7-36-12 6-9-7L8 32 5 7 0 10z"/>'],
 planks:[108,168,
  '<path fill="none" stroke="INK" opacity=".22" d="M2 0v168M7 0v168M36 0q-8 40 0 77t0 91M70 0q5 46-2 83t2 85M92 0q-4 43 0 89t0 79"/>'],
 snow:[120,120,
  '<path fill="none" stroke="INK" stroke-width="2" stroke-linecap="round" opacity=".24" d="M18 24h.1m60 28h.1m-34 44h.1m60-82h.1"/>'],
 wood:[128,72,
  '<path fill="none" stroke="INK" opacity=".21" d="M0 1h128M0 4h128M0 28q32-4 64 0t64 0M0 53q31 3 62 0t66 0M0 69h128"/>'],
 dots:[8,8,
  '<path fill="none" stroke="INK" stroke-width="2.2" stroke-linecap="round" opacity=".14" d="M2 2h.1M6 6h.1"/>'],
 lines:[32,28, '<path stroke="INK" opacity=".14" d="M0 27.5h32"/>'],
 hatch:[10,10, '<path stroke="INK" opacity=".12" d="M-1 1l2-2M0 10 10 0M9 11l2-2"/>'],
 diamond:[16,16, '<path fill="none" stroke="INK" d="M2 2h12v12H2zM8 4l4 4-4 4-4-4z"/>'],
 scan:[12,3, '<path stroke="INK" opacity=".05" d="M0 1.5h12"/>'],
 grid:[16,16, '<circle cx="2" cy="2" r="1" fill="INK" opacity=".24"/>'],
 plots:[64,48, '<path fill="none" stroke="INK" opacity=".16" d="M1 0v48M1 25l23-9 20 9 20-9M24 16V0M44 25v23"/>'],
 contour:[180,140,'<path fill="none" stroke="INK" opacity=".23" d="M0 52q37 13 58-25t42-27M0 64q43 15 65-24T113 0M0 77q55 18 77-31t56-46M0 94q53 7 79-19t33-43q17-25 63-27M180 29q-40-5-60 32t-21 79M180 42q-35-5-49 28t-19 70M180 57q-34-4-46 36t-8 47M180 76q-31-8-38 39l-3 25M2 128q12-10 27-1t34-5"/>'],
 leaves:[72,72,'<path fill="none" stroke="INK" stroke-width="1.7" d="M7 65Q4 24 41 17l23-9M10 54Q28 35 30 18M10 38Q9 18 25 6q-1 19-15 32zm16-15Q31 4 47 4q1 13-21 19zm1 4q18 6 32-8-16-6-32 8zM13 46Q31 48 36 30q-16 1-23 16z"/>'],
 posterLine:[48,24,'<path fill="none" stroke="INK" stroke-width="1.6" d="M0 2h48M0 22h48M0 5h48M0 19h48M24 5l9 7-9 7-9-7zm0 4 4 3-4 3-4-3z"/>'],
 stone:[144,78,'<path fill="none" stroke="INK" opacity=".14" d="M0 38h41l7-5 25 2 5 3h66M0 40h42l6-5 25 2 4 3h67M24 0v11l4 5-3 8 5 13m72 2-4 14 4 5-2 20M24 12l-10 8 4 8m84 26 12 4 6 10"/>'],
 filigree:[72,72,'<path fill="none" stroke="INK" stroke-width="2" d="M4 66V4h62M12 57V12h45M8 44 44 8M10 42q4-28 29-31-10 5-17 18zm8 4Q51 42 52 16q-8 13-21 19M10 56q19-2 28-14m12-22 6-9m-38 7 5 5"/>'],
 engraving:[70,70,'<path fill="none" stroke="INK" stroke-width="1.7" d="M5 64Q0 7 43 7q22 0 19 11-3 10-11 4-4-5 1-7M6 60q17 6 18-8 0-10-7-7-5 3 0 6M9 39q4-20 23-16 8 3 5 9-4 6-10 1M10 24q2-16 17-19m-9 39q10-1 17-8m4-19q10 14 23 13-8-10-23-13zM10 58q23 0 22 10-15 0-22-10z"/>'],
 carpet:[88,88,'<path fill="none" stroke="INK" opacity=".18" stroke-width="2" d="M44 1l43 43-43 43L1 44zm0 9 34 34-34 34L10 44zm0 15 19 19-19 19-19-19zm0 8 11 11-11 11-11-11zM0 12 12 0m64 0 12 12m0 64-12 12m-64 0L0 76"/>'],
 atlasGrid:[28,28,'<path fill="none" stroke="INK" opacity=".26" d="M0 .5h28M.5 0v28"/><path fill="none" stroke="INK" opacity=".1" d="M14.5 0v28M0 14.5h28"/>'],
 vine:[106,106,'<path fill="none" stroke="INK" stroke-width="1.45" d="M68 8Q9 0 9 46q0 25 17 16 9-8 0-12-6-2-5 5M10 70q-2 24 10 29m-7-27q13-5 12 9-10 0-12-9M20 22q16-8 44-1t31-3q3-9-6-10-8 1-4 7M35 17q-4-11 11-12-3 9-11 12zm9 1q6 10 21 5-6-7-21-5zM15 43q14 1 17-14-13 2-17 14zM8 85q-10-6-6-18 8 5 6 18z"/>'],
 meander:[24,12,'<path fill="none" stroke="INK" d="M0 1h24M0 11h24M0 8h5V4h13v4H8V6h7M18 8h6"/>'],
 veins:[196,143,'<path fill="none" stroke="INK" opacity=".11" d="M-9 18q23-7 38 8l13 13 18 5 10 15 21 11 9 14q26 17 47 16l14 15 40 13M40 37l17-11 19-2 18-13m-29 49-10 15-4 25-15 21M87 68l16-14 15-3 13-14q11-7 23-6l19-16 29-5m-55 90-18 11-10 13-8 19M92 74l-1 23 8 14-4 20"/>']
}

function texture(name,color) {
 const [width,height,shape] = textures[name]
 const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${shape.replaceAll('INK',color)}</svg>`
 // The generator only interpolates validated hex colors and fixed SVG. Escape
 // the URI delimiters and leave compact SVG punctuation as written.
 const encoded = svg.replace(/[%#<>" ()]/g,char=>'%'+char.charCodeAt(0).toString(16).toUpperCase())
 return `url("data:image/svg+xml,${encoded}")`
}

const surfaces = {
 frost:{table:['snow'],card:['frost','grain']},
 western:{table:['wood'],card:['grain']},
 citadel:{table:[],card:['grain']},
 terminal:{table:['grid'],card:['scan']},
 logbook:{table:[],card:['lines','grain']},
 comic:{table:['dots'],card:['dots']},
 archive:{table:['grain'],card:['grain']},
 cadastre:{table:[],card:['plots','grain']},
 dungeon:{table:['hatch'],card:['hatch','grain']},
 survival:{table:['grain'],card:['contour','grain'],accessibleAccent:true},
 botanical:{table:['wood'],card:['grain'],accessibleAccent:true},
 poster:{table:['grain'],card:['grain'],accessibleAccent:true},
 broadsheet:{table:['wood'],card:['grain'],accessibleAccent:true},
 'stone-quest':{table:['stone'],card:['grain'],accessibleAccent:true},
 'midnight-cinema':{table:['carpet','grain'],card:['grain'],accessibleAccent:true},
 quarantine:{table:['grain'],card:['foxing','grain'],accessibleAccent:true},
 warrant:{table:['grain'],card:['grain'],accessibleAccent:true},
 contract:{table:['grain'],card:['foxing','grain'],accessibleAccent:true},
 atlas:{table:['grain'],card:['grain'],accessibleAccent:true},
 storybook:{table:['grain'],card:['grain'],accessibleAccent:true},
 marble:{table:['grain'],card:['veins','grain'],accessibleAccent:true}
}

export function themedTokens(game) {
 const palette = designTokens(game.theme)
 const style = visualStyle(game)
 if (!style || !palette) return game.theme
 const rules = surfaces[style]
 const tones = {grain:palette.bg,foxing:palette.accent,frost:palette.muted,snow:palette.paper,wood:palette.muted,dots:palette.bg,lines:palette.bg,hatch:palette.bg,scan:palette.paper,grid:palette.muted,plots:palette.muted,contour:palette.muted,stone:palette.muted,carpet:palette.accent,veins:palette.bg}
 const images = (layers,colors) => layers.map(name=>texture(name,colors[name])).join(', ') || 'none'
 const terminal = style==='terminal'
 const {bg,panel,paper,muted,accent}=palette
 const ink=rules.accessibleAccent?paper:palette['accent-ink']
 const secondary=rules.accessibleAccent?tint(muted,paper,panel,4.8):palette['panel-muted']
 return {
  ...palette,
  'bg-table':palette.bg, 'bg-panel':palette.panel, 'bg-card':terminal?palette.panel:palette.paper,
  'text-on-dark':palette.paper, 'text-on-card':terminal?palette.paper:palette.bg,
  'panel-muted':secondary, 'text-muted':secondary, 'accent-ink':ink, 'accent-contrast':ink,
  ...(rules.accessibleAccent?{'action-fill':tint(accent,bg,paper,5.1)}:{}),
  'border-subtle':palette.muted, 'font-display':palette['title-font'], 'font-body':palette['body-font'],
  'table-bg-image':images(rules.table,{...tones,dots:palette.muted}), 'card-bg-image':images(rules.card,tones),
  'tex-heraldic-corner':texture('diamond',palette['paper-accent']),
  ...(style==='frost'?{'tex-icicles':texture('icicles',palette.paper)}:{}),
  ...(style==='western'?{'tex-planks':texture('planks',palette.muted)}:{}),
  ...(style==='cadastre'?{'tex-wood':texture('wood',palette.muted)}:{}),
  ...(style==='botanical'?{'tex-leaves':texture('leaves',muted)}:{}),
  ...(style==='poster'?{'tex-poster-line':texture('posterLine',accent)}:{}),
  ...(style==='stone-quest'||style==='contract'?{'tex-filigree':texture(style==='contract'?'engraving':'filigree',muted)}:{}),
  ...(style==='warrant'?{'counter-fill':tint(accent,paper,bg,5.1)}:{}),
  ...(style==='atlas'?{'tex-atlas-grid':texture('atlasGrid',muted)}:{}),
  ...(style==='storybook'?{'tex-vine':texture('vine',palette['paper-accent'])}:{}),
  ...(style==='marble'?{'tex-meander':texture('meander',palette['paper-accent']),'tex-meander-light':texture('meander',paper)}:{})
 }
}
