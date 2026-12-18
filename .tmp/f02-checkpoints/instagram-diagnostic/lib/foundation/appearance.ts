export const appearanceKey = 'ccb:appearance:v1'
export const modes = ['system','light','dark'] as const
export type Appearance = typeof modes[number]
export function preference(value:unknown):Appearance {
  return value==='light'||value==='dark'?value:'system'
}
export function effectiveTheme(value:unknown, dark:boolean) {
  const stored=preference(value)
  return stored==='system'?(dark?'dark':'light'):stored
}
// Static, synchronous and independent of any account or network call.
export const appearanceBoot = `(()=>{let v;try{v=localStorage.getItem('${appearanceKey}')}catch{}const el=document.documentElement;el.dataset.appearance=v==='light'||v==='dark'?v:'system';el.classList.toggle('dark',v==='dark'||(v!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches))})()`
