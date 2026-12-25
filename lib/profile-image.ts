export type MediaSlot='avatar'|'cover'
export const maxBytes=10*1024*1024
const invalid='Choose a still JPG, PNG or WebP image.'
export function validateDimensions(width:number,height:number,slot:MediaSlot){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||
    Math.max(width,height)>8192||width*height>24_000_000)throw Error('Use an image up to 24 megapixels and 8,192 pixels per side.')
 if(width<(slot==='cover'?400:96)||height<(slot==='cover'?100:96))
  throw Error(slot==='cover'?'Use a cover at least 400 × 100 pixels.':'Use an image at least 96 × 96 pixels.')
}

// Bound allocation before decoding. The browser must also decode the actual
// file successfully. Only a fresh canvas export can leave the crop editor.
export function inspectImage(buffer:ArrayBuffer,type:string,slot:MediaSlot){
 const b=new Uint8Array(buffer),d=new DataView(buffer)
 if(!b.length||b.length>maxBytes)throw Error('Choose an image up to 10 MB.')
 const tag=(at:number)=>String.fromCharCode(...b.subarray(at,at+4))
 let w=0,h=0,mime=''
 if(b.length>=33&&d.getUint32(0)===0x89504e47&&d.getUint32(4)===0x0d0a1a0a&&tag(12)==='IHDR'){
  mime='image/png'
  w=d.getUint32(16);h=d.getUint32(20)
  for(let i=8;i+12<=b.length;i+=12+d.getUint32(i)){
   if(tag(i+4)==='acTL')throw Error(invalid)
   if(tag(i+4)==='IDAT')break
  }
 }else if(b.length>=30&&tag(0)==='RIFF'&&tag(8)==='WEBP'){
  mime='image/webp'
  if(tag(12)==='VP8X'&&!(b[20]&2)){
   w=1+(d.getUint32(24,true)&0xffffff);h=1+(d.getUint32(26,true)&0xffffff)
  }else if(tag(12)==='VP8L'&&b[20]===47){
   const dimensions=d.getUint32(21,true)
   w=1+(dimensions&16383);h=1+((dimensions>>>14)&16383)
  }else if(tag(12)==='VP8 '&&b[23]===157&&b[24]===1&&b[25]===42){
   w=d.getUint16(26,true)&16383;h=d.getUint16(28,true)&16383
  }
 }else if(b[0]===255&&b[1]===216){
  mime='image/jpeg'
  for(let i=2;i+9<b.length&&b[i]===255;){
   if(b[i+1]===255){i++;continue}
   if([192,193,194].includes(b[i+1])){h=d.getUint16(i+5);w=d.getUint16(i+7);break}
   if(b[i+1]===218)break
   i+=2+d.getUint16(i+2)
  }
 }
 if(!w||!h||(type&&type!==mime))throw Error(invalid)
 validateDimensions(w,h,slot)
 return {width:w,height:h,mime}
}

export type Position={zoom:number;x:number;y:number}
export function cropBox(width:number,height:number,cover:boolean,logo:boolean,{zoom,x,y}:Position){
 const outW=cover?2000:640,outH=cover?500:640
 // Fit the whole logo, including the corners, inside the circular mask.
 const scale=zoom*(logo?outW/Math.hypot(width,height):Math.max(outW/width,outH/height))
 const w=width*scale,h=height*scale
 return {outW,outH,w,h,left:(outW-w)/2+x*Math.abs(outW-w)/2,top:(outH-h)/2+y*Math.abs(outH-h)/2}
}
