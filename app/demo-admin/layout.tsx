import {BrandLogo} from '@/components/ccb/brand'
import type {ReactNode} from 'react'
import {AppearancePicker} from '@/components/ccb/appearance'

export default function InternalConsole({children}:{children:ReactNode}){
 return <div className="studio-admin">
   <div className="studio-admin-head"><div><BrandLogo/><small>Internal administration</small></div>
    <AppearancePicker/>
   </div>
   {children}
 </div>
}
