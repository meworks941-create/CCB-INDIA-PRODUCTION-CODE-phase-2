import test from 'node:test'
import assert from 'node:assert/strict'
import {profileWeeks} from '../lib/instagram/profile-weeks.ts'
const days=Array.from({length:16},(_,i)=>({date:'2026-12-'+String(i+1).padStart(2,'0'),value:i}))
test('Weekly chart sums complete trailing weeks with exact inclusive dates',()=>{
 assert.deepEqual(profileWeeks(days),[
  {start:'2026-12-03',end:'2026-12-09',value:35},
  {start:'2026-12-10',end:'2026-12-16',value:84}
 ])
 assert.deepEqual(profileWeeks(days.slice(0,6)),[])
})
test('Gaps and duplicate dates cannot become a partial weekly total',()=>{
 for(const patch of [{value:null},{value:NaN},{value:-1},{date:days[10].date}]){
  const points=days.map((d,i)=>i===11?{...d,...patch}:d)
  assert.equal(profileWeeks(points)[1].value,null)
 }
 assert.equal(profileWeeks(days.map(d=>({...d,value:0})))[1].value,0)
})
