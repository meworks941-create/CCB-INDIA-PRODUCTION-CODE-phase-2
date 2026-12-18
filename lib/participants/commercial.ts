import {emptyStudio,type StudioState} from '../content-studio/storage.ts'
import type {ProfessionalDemoState} from '../professional-data.ts'
export type AgentTools=Pick<ProfessionalDemoState,'budgetPlans'|'relationshipNotes'|'amplificationCampaigns'|'authorizations'>&{studio:StudioState}
export const emptyAgentTools=():AgentTools=>({studio:emptyStudio,budgetPlans:[],relationshipNotes:{},amplificationCampaigns:[],authorizations:[]})
export function projectAgentTools(t:AgentTools):ProfessionalDemoState{
  return {availability:{status:'Unavailable',maxConcurrent:0,preferredFormats:[],preferredDuration:'',availableDays:[],unavailableDates:[],timezone:'Asia/Kolkata'},
    rateCard:{Reel:0,Story:0,Carousel:0,Photo:0,UGC:0,Ambassador:0,longTermDiscount:0,minimum:0,target:0,premium:0,taxRate:0},
    revenueTarget:0,monthlyWorkDays:0,maxMonthlyDeals:0,deals:[],quotations:[],invoices:[],expenses:[],campaignReports:[],caseStudies:[],goals:[],
    experiments:[],weeklyActions:[],portfolioViewsByWeek:[],savedOpportunityIds:[],budgetPlans:t.budgetPlans,
    relationshipNotes:t.relationshipNotes,amplificationCampaigns:t.amplificationCampaigns,authorizations:t.authorizations}
}
