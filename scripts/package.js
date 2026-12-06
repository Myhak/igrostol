import {execFileSync} from 'node:child_process'
import {rmSync,renameSync} from 'node:fs'
rmSync('igrostol.zip',{force:true})
execFileSync('zip',['-qr','igrostol.zip','README.md','package.json','scripts','tests','dist','-x','dist/igrostol.zip'])
renameSync('igrostol.zip','dist/igrostol.zip')
