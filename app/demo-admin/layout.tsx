import type {ReactNode} from 'react'
import {AppearancePicker} from '@/components/ccb/appearance'

export default function InternalConsole({children}:{children:ReactNode}){
 return <div className="studio-admin">
   <div className="studio-admin-head"><div><b>CCB India</b><small>Internal administration</small></div>
    <AppearancePicker/>
   </div>
   {children}
 </div>
}
