import {readFile,writeFile,readdir,stat} from 'node:fs/promises'
import {dirname,posix} from 'node:path'
import {policies} from '../lib/notifications/policy.ts'
const root='docs/ccb-engineering/',folder=root+'P16-demo-cleanup/'
const files=async base=>(await readdir(base,{recursive:true,withFileTypes:true})).filter(x=>x.isFile()).map(x=>(x.parentPath+'/'+x.name).replaceAll('\\','/')).sort()
const all=(await Promise.all(['app','components','lib'].map(files))).flat().filter(x=>/\.tsx?$/.test(x))
const source=new Map(await Promise.all(all.map(async path=>[path,await readFile(path,'utf8')])))
const routes=all.filter(p=>p.startsWith('app/')&&/\/(page|route)\.tsx?$/.test(p))
const direct=[],reachable=new Set()
function visit(path){
 if(reachable.has(path))return
 reachable.add(path)
 const code=source.get(path)
 for(const m of code.matchAll(/(?:import|export)\s+(?!type\b)[^'"\n]*?from\s*['"]([.@][^'"]+)['"]|import\(['"]([.@][^'"]+)['"]\)/g)){
  const key=m[1]||m[2]
  const mod=key.startsWith('@/')?key.slice(2):posix.join(dirname(path).replaceAll('\\','/'),key)
  for(const suffix of ['','.ts','.tsx','/index.ts','/index.tsx'])if(source.has(mod+suffix)){visit(mod+suffix);break}
 }
}
const starts=['components/ccb/verified-workspace.tsx','app/brand-verification/page.tsx',...routes.filter(x=>/demo-admin\/.+\/page|social\/live/.test(x))]
starts.forEach(visit)
for(const [file,data] of source){
 const lines=data.split('\n').flatMap((l,i)=>/\b(localStorage|sessionStorage|indexedDB)\b/.test(l)?[i+1]:[])
 if(lines.length)direct.push({file,lines,sharedImport:reachable.has(file)})
}
const chunks=await files('.next/static')
const coverage=(await readFile(root+'P02-identity-provisioning/workspace-coverage.csv','utf8')).trim().split(/\r?\n/).slice(1).map(l=>l.split(',')[0])
const report={routes,coverage,starts,sourceFiles:source.size,reachable:reachable.size,direct,staticFiles:chunks.length,staticBytes:(await Promise.all(chunks.map(async f=>(await stat(f)).size))).reduce((a,b)=>a+b,0)}
await writeFile(folder+'inventory.json',JSON.stringify(report,null,2)+'\n')
console.log(source.size,reachable.size,coverage.length,direct.length,report.staticFiles,report.staticBytes)
console.log(direct.filter(d=>d.sharedImport).map(d=>d.file))
const producers={
 'P02 access decisions':['access-requested','access-updated'],
 'P03–04 relationship and message operations':['connection-request','connection-accepted','message-received'],
 'P05 campaigns and applications':['campaign-invitation','application-received','application-updated','creator-selected','campaign-updated'],
 'P06 proposals and acceptance':['proposal-received','agreement-action','agreement-accepted','obligation-created'],
 'P07 execution':['deliverable-submitted','revision-requested','content-approved','publication-recorded','collaboration-completed'],
 'P08 publication and moderation':['review-published','report-received','report-updated','restriction-updated','moderation-case'],
 'P13 funded cycles / mandate / failed or unallocated evidence':['billing-activated','billing-renewed','billing-cancelled','billing-failed','billing-reconciliation'],
 'P14 order / application / allocation / financial event':['payment-requested','payment-collected','creator-earnings-recognized','split-confirmed','settlement-completed','payment-reconciliation','finance-case','refund-requested','refund-approved','refund-rejected','refund-completed'],
 'Observation dependent / no live provider':['payment-failed','refund-failed','settlement-updated'],
 'P15 current deadline evaluation':['billing-ended','coverage-due','deliverable-due','negotiation-due','planning-due','payment-due']
}
const rows=['Policy,Category,Default destination,Producer family']
for(const [kind,v] of Object.entries(policies)){
 const families=Object.keys(producers).filter(k=>producers[k].includes(kind))
 if(families.length!==1)throw Error(kind)
 rows.push([kind,v.category,v.destination,families[0]].join(','))
}
await writeFile(root+'P15-notifications-workers/policies.csv',rows.join('\n')+'\n')

