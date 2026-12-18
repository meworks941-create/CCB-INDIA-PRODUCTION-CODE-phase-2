// Serialize invalidations for a single authorized view. Keep one trailing read
// if a change arrives while reading. A disposed generation cannot deliver results.
export function refreshQueue<T>(read:()=>Promise<T>,receive:(result:T|null)=>void){
 let alive=true,pending=false,running=false
 async function refresh(){
  if(!alive)return
  if(running){pending=true;return}
  running=true
  try{
   do{
    pending=false
    const result=await read().catch(()=>null)
    if(alive)receive(result)
   }while(alive&&pending)
  }finally{running=false}
 }
 return {refresh,dispose:()=>{alive=false;pending=false}}
}