import {test} from 'node:test'
import assert from 'node:assert/strict'
import {changeLabel,comparisonScale,periodLabels} from '../lib/instagram/period-display.ts'

test('F03 period legend uses adjacent complete Kolkata days across leap day and year boundaries',()=>{
 assert.deepEqual(periodLabels('2024-03-01',30),{current:'31 Jan – 29 Feb',prior:'1 Jan – 30 Jan'})
 assert.deepEqual(periodLabels('2025-01-05',7),{current:'29 Dec – 4 Jan',prior:'22 Dec – 28 Dec'})
})
test('F03 grouped bars share the larger observed count and have a safe denominator when empty',()=>{
 const row={label:'Interactions',prior:null,value:0,change:null}
 assert.equal(comparisonScale([row]),1)
 assert.equal(comparisonScale([row,{...row,value:333},{...row,prior:700}]),700)
 assert.equal(comparisonScale([{...row,value:333}]),333)
})
test('F03 period changes keep unknown, zero baseline, negative and small movements distinct',()=>{
 const label=(prior,change)=>changeLabel({label:'Measure',value:1,prior,change})
 assert.equal(label(null,null),'No prior data')
 assert.equal(label(0,null),'From zero')
 assert.equal(label(1,0),'0%')
 assert.equal(label(2,-50),'-50%')
 assert.equal(label(1,0.003),'+<0.01%')
 assert.equal(label(1,-0.003),'-<0.01%')
 assert.equal(label(1,Infinity),'Unavailable')
})