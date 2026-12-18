import test from 'node:test'
import assert from 'node:assert/strict'
import {messageBody,optionalId,sequence,searchText} from '../lib/foundation/social-input.ts'
import {relationshipActions,pageResult,mergeMessagePages} from '../lib/foundation/social-model.ts'
import {safePortfolioProjection,validatePublication} from '../lib/foundation/portfolio-model.ts'
const box={owner:'owner',handle:'@creator01',name:'Authorized publication',headline:'Publishing for partnerships',bio:'Public profile',location:'',template:'editorial',revision:1,details:{sections:['about','analytics'],privateForecast:94},published:true,metrics:['followers']}
const evidence=[{accountId:'owner',metric:'followers',provenance:'measured',value:42,observedOn:'2026-12-12'}]
test('P04 reconciles duplicate and out-of-order history without rounding conversation sequences',()=>{
 const oldest={id:'a',sequence:'9007199254740992'},next={id:'b',sequence:'9007199254740993'},recent={id:'c',sequence:'9007199254740994'}
 assert.deepEqual(mergeMessagePages([next,oldest],[recent,next,oldest]),[oldest,next,recent])
})
test('P03 reserved public CCB IDs produce a valid portfolio display handle',()=>{
 const snapshot={...box,handle:'@ccb-demo-creator04'}
 assert.ok(validatePublication(snapshot))
 const result=safePortfolioProjection({snapshot,viewer_kind:'brand',connected:false,metrics:[]})
 assert.equal(result.handle,'@ccb_demo_creator04')
})
test('P03 takes relationship actions from current revision and actor position',()=>{
 const row={participant_id:'partner',sender:'me',state:'pending',own_block:false}
 assert.deepEqual(relationshipActions(row,'me'),['withdraw','block'])
 assert.deepEqual(relationshipActions(row,'partner'),['accept','decline','block'])
 assert.deepEqual(relationshipActions({...row,state:'accepted',own_block:true},'me'),['unblock'])
})
test('P03 released metrics require a permitted Brand projection and current evidence',()=>{
 const authorized={snapshot:box,viewer_kind:'brand',connected:false,metrics:['followers']}
 assert.equal(safePortfolioProjection(authorized,false,evidence,'2026-12-12').metrics[0].value,42)
 for(const viewer_kind of ['agency','agent','creator']){
  const view=safePortfolioProjection({...authorized,viewer_kind},false,evidence,'2026-12-12')
  assert.deepEqual(view.metrics,[])
  assert.ok(!JSON.stringify(view).includes('privateForecast'))
 }
 assert.deepEqual(safePortfolioProjection({...authorized,metrics:[]},false,evidence,'2026-12-12').metrics,[])
 assert.deepEqual(safePortfolioProjection(authorized,false,[],'2026-12-12').metrics,[])
})
test('P04 validates identifiers, revisions and canonical plain-text input',()=>{
 assert.equal(messageBody('  paragraph\r\nnext\r line  '),'paragraph\nnext\n line')
 assert.throws(()=>messageBody('x'.repeat(4001)))
 assert.throws(()=>messageBody('\u0000 text'))
 assert.equal(searchText(' abc '),'abc')
 assert.throws(()=>optionalId('forged'))
 assert.equal(sequence('9007199254740993'),'9007199254740993')
 for(const value of ['-1','NaN','01','1e3',{},0])assert.throws(()=>sequence(value))
 const window=pageResult(Array.from({length:21},(_,i)=>i))
 assert.equal(window.rows.length,20);assert.equal(window.more,true)
})
