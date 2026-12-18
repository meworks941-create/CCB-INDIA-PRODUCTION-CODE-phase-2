import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto'
import {mkdir,readFile,writeFile,unlink} from 'node:fs/promises'
import {join} from 'node:path'

export const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
export function encrypt(key:Buffer,secret:string,ref:string){
 const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce)
 cipher.setAAD(Buffer.from(ref))
 const data=Buffer.concat([cipher.update(secret,'utf8'),cipher.final()])
 return Buffer.concat([nonce,cipher.getAuthTag(),data])
}
export function decrypt(key:Buffer,data:Buffer,ref:string){
 const cipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12))
 cipher.setAAD(Buffer.from(ref))
 cipher.setAuthTag(data.subarray(12,28))
 return Buffer.concat([cipher.update(data.subarray(28)),cipher.final()]).toString('utf8')
}
// Files belong to the private persistent host and must never be bundled.
const privateDir=()=>join(/* turbopackIgnore: true */ process.cwd(),'.ccb-private')
const directory=()=>join(privateDir(),'ig-secrets')
export async function runtime(){
 const {password,key}=JSON.parse(await readFile(/* turbopackIgnore: true */ join(privateDir(),'instagram-runtime.json'),'utf8'))
 if(typeof password!=='string'||!key||Buffer.from(key,'base64').length!==32)throw Error('Instagram runtime unavailable')
 return {password,key:Buffer.from(key,'base64')}
}
function file(ref:string){
 if(!/^[a-f0-9]{64}$/.test(ref))throw Error('Invalid reference')
 return join(directory(),ref)
}
export async function storeToken(token:string){
 const ref=randomBytes(32).toString('hex')
 await mkdir(directory(),{recursive:true,mode:0o700})
 await writeFile(file(ref),encrypt((await runtime()).key,token,ref),{flag:'wx',mode:0o600})
 return ref
}
export async function readToken(ref:string){
 return decrypt((await runtime()).key,await readFile(/* turbopackIgnore: true */ file(ref)),ref)
}
export async function destroyToken(ref:string|null){
 if(ref)await unlink(file(ref)).catch(e=>{if(e.code!=='ENOENT')throw Error('Credential cleanup pending')})
}
