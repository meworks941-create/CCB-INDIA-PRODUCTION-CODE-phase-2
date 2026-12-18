import {createHash,createHmac,timingSafeEqual} from 'node:crypto'

/** Cashfree signs timestamp followed immediately by the original bytes. */
export function authenticateCashfree(raw:Uint8Array,headers:Headers,secret:string,now:number,version:string,requireVersion=false){
  const stamp=headers.get('x-webhook-timestamp'),signature=headers.get('x-webhook-signature')
  const schema=headers.get('x-webhook-version')
  if(!secret||!stamp||!/^\d{13}$/.test(stamp)||!Number.isSafeInteger(now)||Number(stamp)>now+300000||
     !signature||!/^[A-Za-z0-9+/]{43}=$/.test(signature)||raw.length>262144||
     ((requireVersion||schema!==null)&&schema!==version))throw Error('Webhook authentication failed.')
  const result=createHmac('sha256',secret).update(stamp).update(raw).digest()
  if(!timingSafeEqual(result,Buffer.from(signature,'base64')))throw Error('Webhook authentication failed.')
  return createHash('sha256').update(raw).digest('hex')
}
