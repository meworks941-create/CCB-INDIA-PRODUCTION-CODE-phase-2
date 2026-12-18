import type {ProfessionalDemoState} from '../professional-data.ts'
import type {Feature} from './catalog.ts'

const fields = {
  experimentLab:'FUN-007', experiments:'FUN-007', goals:'FUN-006', weeklyActions:'C08-CR09-CR10',
  quotations:'FUN-012', invoices:'FUN-013', expenses:'FUN-014', campaignReports:'FUN-017', caseStudies:'FUN-016',
  savedOpportunityIds:'FUN-009', relationshipNotes:'FUN-030', budgetPlans:'FUN-027', rateCard:'FUN-011',
  authorizations:'FUN-034', amplificationCampaigns:'FUN-034', portfolioViewsByWeek:'FUN-051',
  revenueTarget:'FUN-014', monthlyWorkDays:'FUN-014', maxMonthlyDeals:'FUN-014', deals:'FUN-049', availability:'FUN-049',
} as const satisfies Record<Exclude<keyof ProfessionalDemoState,'growthPlanner'>,Feature>
export function professionalChangeAllowed(previous:ProfessionalDemoState,next:ProfessionalDemoState,check:(id:Feature)=>boolean) {
  for(const field of Object.keys(fields) as (keyof typeof fields)[]){
    if(previous[field]!==next[field] && !check(fields[field]))return false
  }
  // Planner restoration can recreate unchanged arrays. Compare their content only for a denied operation.
  if(previous.growthPlanner!==next.growthPlanner){
    for(const [key,id] of [['goals','FUN-006'],['plans','C08-CR09-CR10']] as const){
      if(!check(id) && JSON.stringify(previous.growthPlanner?.[key]??[])!==JSON.stringify(next.growthPlanner?.[key]??[]))return false
    }
  }
  return true
}
