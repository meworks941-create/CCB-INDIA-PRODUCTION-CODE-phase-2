// Copy the complete project tree except secrets, dependency installs and local caches.
import {createHash} from 'node:crypto'
import {copyFile,mkdir,readdir,readFile,writeFile} from 'node:fs/promises'
import {dirname,join,relative,resolve,sep} from 'node:path'
import assert from 'node:assert/strict'
const name=process.argv[2]
assert.ok(/^f02-closure-[a-z0-9-]+$/.test(name))
const folder=join('.tmp','ig-recovery',name)
const hash=async path=>createHash('sha256').update(await readFile(path)).digest('hex')
const ignored=/^(?:node_modules|\.tmp|\.ccb-private|\.git|\.next(?:-.*)?|\.vercel|out|build|.*\.tsbuildinfo|.*\.log|\.env(?!\.example$).*|ccb-demo-credentials.*|.*\.key)$/i
const contents=async function*(dir){
 for(const item of await readdir(dir,{withFileTypes:true})){
  if(ignored.test(item.name))continue
  const path=join(dir,item.name)
  assert.ok(!item.isSymbolicLink())
  if(item.isDirectory())yield*contents(path)
  else if(item.isFile())yield relative('.',path)
 }
}
async function* selected(){
 yield*contents('.')
 // Keep the existing private test captures recoverable locally. Never package terminal logs.
 yield*contents('.tmp/ig-restoration')
}
const manifest=join(folder,'manifest.json')
if(!process.argv.includes('--verify')){
 await mkdir(folder)
 const files=[]
 for await(const path of selected()){
  const dest=join(folder,path)
  await mkdir(dirname(dest),{recursive:true})
  await copyFile(path,dest)
  files.push({path,sha256:await hash(path)})
 }
 await writeFile(manifest,JSON.stringify(files,null,2)+'\n')
}
const files=JSON.parse(await readFile(manifest,'utf8'))
for(const f of files){
 const dest=join(folder,f.path)
 assert.ok(resolve(dest).startsWith(resolve(folder)+sep))
 assert.equal(await hash(dest),f.sha256)
 assert.equal(await hash(f.path),f.sha256)
}
console.log('Verified files',files.length,'manifest SHA-256',await hash(manifest))
