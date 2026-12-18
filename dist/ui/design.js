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
 legend:'call-to-adventure',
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
 return game?.modules.includes('match-log') && ['comic','dossier','ledger','poster','cinema','warrant','contract','atlas','storybook','marble-auction','legend'].includes(layout) ? layout : ''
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
 const bestInk=(dark,light)=>contrast(dark,accent)>=contrast(light,accent)?dark:light
 const ink=bestInk(bg,paper)
 const accentInk=contrast(ink,accent)>=4.5?ink:bestInk('#000000','#ffffff')
 return {
  bg,panel,paper,muted,accent,
  'title-font':theme['title-font'] || 'Table, sans-serif',
  'body-font':theme['body-font'] || 'Table, sans-serif',
  'accent-ink':accentInk,
  'accent-contrast':accentInk,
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
 oak:[196,72,'<path fill="none" stroke="INK" opacity=".12" d="M0 1q40 3 96 0t100 0M0 5q38 3 96 0t100 0M0 16q29-7 70 0t126 0M0 22q42-5 81 1t115-1M0 41q55-5 95 0t101 0M27 26q29-4 61 1-42-1-61-1zm91 22q38-10 70-4-35-1-70 4zM0 67q42 6 97 0t99 0"/>'],
 castle:[324,100,'<path fill="INK" d="M3 98v-17l12-5 4-16 5 16h8l6-39 8 40h12V64l13-11 11 8V44l12-18 12 18V27L118 0l14 27v40l12-7 17 10v9l9-16 8 14h8V49l10-23 10 23v27h7V52l9-33 8 33v19l9-11 10 11v-25l11-13 10 13v31l9-23 7 22h12l7-35 7 46 9-5v16z"/>',true],
 castleHatch:[324,100,'<path fill="none" stroke="INK" stroke-width="1.5" d="M15 94v-9m8 8V81m17 11V61m14 32V81m16 11V63m7 33V71m12 25V48m8 43V47m17 49V27m8 67V28m14 66V76m9 18V73m9 22V76m19 20V84m21 10V52m7 41V56m19 39V54m8 39V56m11 36V75m17 20V50m7 45V49m16 46V79m11 15V80m12 16V65M3 97h318"/>',true],
 omen:[400,112,'<path fill="INK" opacity=".92" d="M9 0h380q-6 25-30 23-11 15-35 11-13 20-41 15-14 23-38 17-8 14-27 13-5 12-19 13-10 3-8 17-17-7-5-21-10-4-10-15-31 1-37-15-35 7-51-14-33 7-40-16Q16 33 9 0z"/>',true],
 smoke:[400,112,'<path fill="none" stroke="INK" stroke-width="1.4" opacity=".68" d="M17 9q22 25 49 11m-27-17q26 26 46 9M68 9q16 34 42 13m-7-20q8 30 31 19M81 22q18 31 43 16m-5-7q7 22 31 17m102 5q23-5 28-24m6 14q25 3 33-21m-2 6q27 1 36-21m0 10q19 4 23-12M163 72q9 10 23 6m22 4q13-2 19-10"/>',true],
 skullWisp:[400,112,'<path fill="INK" opacity=".79" d="M142 29q4-20 30-23 29-5 46 15 26-5 37 16 7 15-12 23-12 5-18 14l-11-2 5-9-8-2-6 10-6-1 3-12-8-1-4 7-10-4q0-10-19-10-20-2-19-21z"/><path fill="none" stroke="INK" d="M193 68q-8 7 1 15m-8 9q19-15 30-17"/>',true],
 skullEyes:[400,112,'<path fill="INK" d="M157 34q4-13 22-14 15 0 18 13-14 13-29 9zm58 0q8-12 19-9 10 2 9 12-13 10-28 6zm-7 6 7 12-9 3-7-4z"/>',true],
 crypt:[364,210,'<path fill="INK" d="M147 210v-88a86 86 0 0 1 172 0v88zm117-20 28 20h44l-20-25-18-3-6-9-17 5zm-87-19 9-30h14l10 15-4 38-13 16h-22l14-24z"/><path fill="none" stroke="INK" stroke-width="2.5" d="M122 210v-84a112 112 0 0 1 224 0v84M126 210h235m-133-198v24m42-17-9 21m52 2-18 20m44 16-28 13m34 22-25 6m26 24-27 3"/>',true],
 cryptRubble:[364,210,'<path fill="INK" opacity=".7" d="M12 20l16-6 15 11-5 23-23 7-10-19zm55 41 12-11 23 7 7 25-31 10-17-17zm36-51 17-9 24 11-6 22-19 7-15-9zm21 100 16-15 22 18-13 17-19-1zm-73 43 6-22 21-8 25 18-1 28-30 4zm-37 19 23-15 15 22-11 28H3zM63 209l26-31 42 4 23 28zm108-13 25-24 31 10 16 28h-57zm164-25 11-16 16 18-8 15z"/>',true],
 cryptEtch:[364,210,'<path fill="none" stroke="INK" stroke-width="1.6" opacity=".83" d="M12 25l14 6 16-6M26 31l-3 19M66 69l14 11 26-2m-26 2 2 10M106 13l15 10 21-11m-21 11-1 16m-66 102 24 17 24-14m-24 14-1 13m-62 7 22 9 13-8m-13 8-4 16m58-20 17 12 34 12m35-10 27-3 32 12M2 71l40 43M0 81l36 40M2 91l25 29M21 4l27 24"/>',true],
 clawPrint:[150,105,'<path fill="INK" d="M0 91 30 67l18-1 14-14 20-5 17-14q7-2 6 6L86 60l-9 7 15-4 21-16q8-1 6 8l-25 24-17 6 18 0 23-11q9 2 2 9L97 98l-23 5H0zm81-91 18 21 21 2 8 6 7 22q-3 9-8 3l-5-16-7-2 2 16q-3 8-9 1l-4-17-14-5L59 0z"/>',true],
 phantom:[134,105,'<path fill="INK" fill-rule="evenodd" d="M134 105H12l14-15 4-12-8-14-10-4q-4-6 3-6l14 4-3-17q4-5 8 1l5 14 3-20q6-5 8 4l-2 19 8-13q7-2 5 5l-9 24-1 16 16-8 17-22q-8-13-8-33 0-25 14-28t22 23q2 14-2 29l6 9 18 14zm-47-63 2 4 6-2 2-5-7 0zm15-3 5 4 5-3 0-4-7 0zm-13 15 4 3 4-3 4 3 4-4-4-2-4 3-4-2z"/>',true],
 carpet:[88,88,'<path fill="none" stroke="INK" opacity=".18" stroke-width="2" d="M44 1l43 43-43 43L1 44zm0 9 34 34-34 34L10 44zm0 15 19 19-19 19-19-19zm0 8 11 11-11 11-11-11zM0 12 12 0m64 0 12 12m0 64-12 12m-64 0L0 76"/>'],
 atlasGrid:[28,28,'<path fill="none" stroke="INK" opacity=".26" d="M0 .5h28M.5 0v28"/><path fill="none" stroke="INK" opacity=".1" d="M14.5 0v28M0 14.5h28"/>'],
 vine:[106,106,'<path fill="none" stroke="INK" stroke-width="1.45" d="M68 8Q9 0 9 46q0 25 17 16 9-8 0-12-6-2-5 5M10 70q-2 24 10 29m-7-27q13-5 12 9-10 0-12-9M20 22q16-8 44-1t31-3q3-9-6-10-8 1-4 7M35 17q-4-11 11-12-3 9-11 12zm9 1q6 10 21 5-6-7-21-5zM15 43q14 1 17-14-13 2-17 14zM8 85q-10-6-6-18 8 5 6 18z"/>'],
 meander:[24,12,'<path fill="none" stroke="INK" d="M0 1h24M0 11h24M0 8h5V4h13v4H8V6h7M18 8h6"/>'],
 veins:[196,143,'<path fill="none" stroke="INK" opacity=".11" d="M-9 18q23-7 38 8l13 13 18 5 10 15 21 11 9 14q26 17 47 16l14 15 40 13M40 37l17-11 19-2 18-13m-29 49-10 15-4 25-15 21M87 68l16-14 15-3 13-14q11-7 23-6l19-16 29-5m-55 90-18 11-10 13-8 19M92 74l-1 23 8 14-4 20"/>']
}

function texture(name,color) {
 const [width,height,shape,scalable] = textures[name]
 const bounds=scalable?` viewBox="0 0 ${width} ${height}"`:''
 const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"${bounds}>${shape.replaceAll('INK',color)}</svg>`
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
 broadsheet:{table:['oak','grain'],card:['foxing','grain'],accessibleAccent:true},
 'stone-quest':{table:['stone','grain'],card:['foxing','grain'],accessibleAccent:true},
 'midnight-cinema':{table:['carpet','grain'],card:['grain'],accessibleAccent:true},
 quarantine:{table:['grain'],card:['foxing','grain'],accessibleAccent:true},
 warrant:{table:['grain'],card:['grain'],accessibleAccent:true},
 contract:{table:['grain'],card:['foxing','grain'],accessibleAccent:true},
 atlas:{table:['grain'],card:['grain'],accessibleAccent:true},
 legend:{table:['grain'],card:['foxing','grain'],accessibleAccent:true},
 storybook:{table:['grain'],card:['grain'],accessibleAccent:true},
 marble:{table:['grain'],card:['veins','grain'],accessibleAccent:true}
}

export function themedTokens(game) {
 const palette = designTokens(game.theme)
 const style = visualStyle(game)
 if (!style || !palette) return game.theme
 const rules = surfaces[style]
 const tones = {grain:palette.bg,foxing:palette.accent,frost:palette.muted,snow:palette.paper,wood:palette.muted,oak:palette.muted,dots:palette.bg,lines:palette.bg,hatch:palette.bg,scan:palette.paper,grid:palette.muted,plots:palette.muted,contour:palette.muted,stone:palette.muted,carpet:palette.accent,veins:palette.bg}
 const images = (layers,colors) => layers.map(name=>texture(name,colors[name])).join(', ') || 'none'
 const terminal = style==='terminal'
 const {bg,panel,paper,muted,accent}=palette
 const secondary=rules.accessibleAccent?tint(muted,paper,panel,4.8):palette['panel-muted']
 return {
  ...palette,
  'bg-table':palette.bg, 'bg-panel':palette.panel, 'bg-card':terminal?palette.panel:palette.paper,
  'text-on-dark':palette.paper, 'text-on-card':terminal?palette.paper:palette.bg,
  'panel-muted':secondary, 'text-muted':secondary,
 ...(rules.accessibleAccent?{'action-fill':tint(accent,bg,paper,5.1),'action-ink':paper}:{}),
  'border-subtle':palette.muted, 'font-display':palette['title-font'], 'font-body':palette['body-font'],
  'table-bg-image':images(rules.table,{...tones,dots:palette.muted}), 'card-bg-image':images(rules.card,tones),
  'tex-heraldic-corner':texture('diamond',palette['paper-accent']),
  ...(style==='frost'?{'tex-icicles':texture('icicles',palette.paper)}:{}),
  ...(style==='western'?{'tex-planks':texture('planks',palette.muted)}:{}),
  ...(style==='cadastre'?{'tex-wood':texture('wood',palette.muted)}:{}),
  ...(style==='botanical'?{'tex-leaves':texture('leaves',muted)}:{}),
  ...(style==='poster'?{'tex-poster-line':texture('posterLine',accent)}:{}),
  ...(style==='broadsheet'?{
   'art-castle':texture('castle',bg),'art-castle-hatch':texture('castleHatch',muted),
   'art-omen':texture('omen',bg),'art-smoke':texture('smoke',muted),'art-skull':texture('skullWisp',muted),'art-skull-eyes':texture('skullEyes',bg)
  }:{}),
  ...(style==='stone-quest'?{'art-crypt':texture('crypt',bg),'art-rubble':texture('cryptRubble',bg),'art-etch':texture('cryptEtch',muted)}:{}),
  ...(style==='midnight-cinema'?{'art-claws':texture('clawPrint',bg),'art-phantom':texture('phantom',bg)}:{}),
  ...(style==='stone-quest'||style==='contract'?{'tex-filigree':texture(style==='contract'?'engraving':'filigree',muted)}:{}),
  ...(style==='warrant'?{'counter-fill':tint(accent,paper,bg,5.1),'warrant-out-ink':tint(accent,bg,paper,5.5)}:{}),
  ...(style==='atlas'?{'tex-atlas-grid':texture('atlasGrid',muted)}:{}),
  ...(style==='storybook'?{'tex-vine':texture('vine',palette['paper-accent'])}:{}),
  ...(style==='marble'?{'tex-meander':texture('meander',palette['paper-accent']),'tex-meander-light':texture('meander',paper)}:{})
 }
}
