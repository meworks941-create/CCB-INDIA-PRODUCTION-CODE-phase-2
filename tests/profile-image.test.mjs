import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectImage,validateDimensions,cropBox,maxBytes} from '../lib/profile-image.ts'
test('Media preflight rejects spoofed types, excessive size, animation and malformed dimensions',()=>{
 const b=new ArrayBuffer(40),d=new DataView(b)
 for(const [at,value] of [[0,0x89504e47],[4,0x0d0a1a0a],[12,0x49484452],[16,1200],[20,300]])d.setUint32(at,value)
 assert.equal(inspectImage(b,'image/png','cover').width,1200)
 assert.throws(()=>inspectImage(b,'image/jpeg','avatar'))
 assert.throws(()=>inspectImage(new TextEncoder().encode('<svg/>').buffer,'image/png','avatar'))
 assert.throws(()=>inspectImage(new ArrayBuffer(maxBytes+1),'','avatar'))
 d.setUint32(12,0x6163544c)
 assert.throws(()=>inspectImage(b,'image/png','avatar'))
 for(const size of [[12,12],[8000,8000],[Infinity,900],[299,100]])assert.throws(()=>validateDimensions(...size,'cover'))
})
test('Centered logo stays inside the circle and cover panning never introduces gaps',()=>{
 const logo=cropBox(1400,480,false,true,{zoom:1,x:0,y:0})
 assert.ok(Math.hypot(logo.w,logo.h)<=logo.outW+.001)
 for(const x of [-1,1])for(const y of [-1,1]){
  const b=cropBox(900,1000,true,false,{zoom:2,x,y})
  assert.ok(b.left<=0&&b.top<=0&&b.w+b.left>=b.outW&&b.h+b.top>=b.outH)
 }
})
