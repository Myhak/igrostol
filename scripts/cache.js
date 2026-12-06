import {readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const files=readdirSync('dist',{recursive:true,withFileTypes:true}).filter(f=>f.isFile()&&!['sw.js','igrostol.zip'].includes(f.name)).map(f=>'./'+f.parentPath.slice(4).replaceAll('\\','/').replace(/^\//,'')+(f.parentPath.length>4?'/':'')+f.name).sort()
const hash=createHash('sha256')
for(const path of files)hash.update(path).update(readFileSync('dist/'+path))
const body=readFileSync('dist/sw.js','utf8').split('// Runtime\n').at(-1)
writeFileSync('dist/sw.js',"const cacheName='igrostol-"+hash.update(body).digest('hex').slice(0,16)+"'\nconst files="+JSON.stringify(['./',...files],null,2)+'\n// Runtime\n'+body)
