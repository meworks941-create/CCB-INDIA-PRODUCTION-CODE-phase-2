import {test} from 'node:test'
import assert from 'node:assert/strict'
import {projectReviews,ratingSummary} from '../lib/reputation/workspace.ts'

const completed=new Date('2026-12-01T12:00:00Z')
const given={id:'mine',rating:1,own:true,feedback:'Author only',published:false}
const received={id:'theirs',rating:5,own:false,feedback:'Published',published:true}
const row={id:'work',completed,kind:'creator',partner:'creator',name:'Partner',campaign:'Work',feedback:[],authored:false}
const project=(...rows)=>projectReviews(rows,'brand',true,false)
test('Only published partner feedback contributes, including after deduplication',()=>{
 const rows=project({...row,feedback:[given,received]},row,{...row,id:'work2',feedback:[{...received,id:'two',rating:4}]})
 assert.deepEqual(ratingSummary([...rows,...rows]),{count:2,average:4.5})
 assert.equal(rows[0].eligible,false)
 assert.equal(rows[0].given.published,false)
 assert.equal(rows.length,2)
})
test('Private feedback and review metadata cannot reach the recipient',()=>{
 const rows=project({...row,feedback:[{...received,published:false,feedback:'private body'}],submitted:completed})
 assert.equal(rows[0].received,undefined)
 assert.equal(rows[0].submitted,undefined)
 assert.equal(JSON.stringify(rows).includes('private body'),false)
 assert.deepEqual(ratingSummary(rows),{average:null,count:0})
})
test('An authored but restricted review cannot create a second opportunity',()=>{
 const rows=project({...row,authored:true,submitted:completed})
 assert.equal(rows[0].eligible,false)
 assert.equal(rows[0].given,undefined)
 assert.equal(rows[0].submitted,undefined)
})
test('Visibility, completion, role and self checks apply before opening a form',()=>{
 assert.deepEqual(project({...row,kind:'agent'},{...row,partner:'brand'},{...row,completed:null}),[])
 assert.equal(projectReviews([row],'brand',false,false)[0].eligible,false)
 assert.equal(project(row)[0].eligible,true)
 assert.equal(projectReviews([{...row,partner:'brand',kind:'brand'}],'creator',true,false)[0].eligible,true)
 assert.equal(project(row,{...row,id:'another'}).length,2)
})
test('Empty and invalid records never create zero scores or duplicate ratings',()=>{
 assert.equal(ratingSummary(project({...row,feedback:[{...received,rating:6}]})).average,null)
 assert.deepEqual(ratingSummary([]),{count:0,average:null})
})
