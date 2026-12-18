export function profileInput(form:FormData) {
  function field(name:string,max:number) {
    const value=form.get(name)
    if(typeof value!=='string'||value.length>max||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(value))throw Error('Invalid profile field.')
    return value.trim()
  }
  const name=field('name',140),description=field('description',4000),location=field('location',200),category=field('category',100),url=field('url',512)
  const revision=Number(field('revision',16))
  if(!name||!Number.isSafeInteger(revision)||revision<1)throw Error('Invalid profile.')
  if(url) {
    const parsed=new URL(url)
    if(!url.startsWith('https://')||parsed.username||parsed.password||parsed.search||parsed.hash||parsed.port||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(parsed.hostname)||/[\s\\]/.test(url))throw Error('Invalid professional link.')
  }
  return {revision,name,description,location,category,url}
}
