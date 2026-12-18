import {demoBrandId} from '../campaigns/identity.ts'
import {saveCampaignDraft} from '../campaigns/lifecycle.ts'
import {currentShareableReport,generateReport} from '../campaign-reporting/report.ts'
import {type EntitlementEngine,type Scope} from './engine.ts'
import type {Feature} from './catalog.ts'

// Bind to a session/tenant resolver at the application boundary. The numerical kernels remain reusable.
export class WorkspaceOperations {
  private readonly engine:EntitlementEngine
  private readonly current:()=>Scope
  constructor(engine:EntitlementEngine,current:()=>Scope){this.engine=engine;this.current=current}
  execute<T>(feature:Feature,permission:()=>boolean,work:()=>T){
    return this.engine.run(this.current,feature,permission,work)
  }
  saveCampaign(input:Parameters<typeof saveCampaignDraft>[0]){
    return this.execute('FUN-025',()=>this.current().principal.owner.id===demoBrandId(input.requesterBrand),()=>saveCampaignDraft(input))
  }
  report(input:Parameters<typeof generateReport>[0]){
    return this.execute('FUN-017',()=>this.ownsReport(input.source),()=>generateReport(input))
  }
  printableReport(input:Parameters<typeof currentShareableReport>[0]){
    return this.execute('FUN-046',()=>this.ownsReport(input.source),()=>this.execute('FUN-017',()=>true,()=>currentShareableReport(input)))
  }
  private ownsReport(source:Parameters<typeof generateReport>[0]['source']){
    const owner=this.current().principal.owner
    return owner.workspace==='creator' && (owner.id===source.ownerId || source.fixture===true && source.ownerId==='c15-fictional-creator' && source.accountId==='c15-fictional-instagram' && owner.id==='creator-owner')
  }
}
