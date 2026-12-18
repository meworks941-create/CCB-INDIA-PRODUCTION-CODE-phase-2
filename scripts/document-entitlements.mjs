import {writeFileSync} from 'node:fs'
import {features,definition,developmentConfiguration as policy} from '../lib/entitlements/catalog.ts'

const path='docs/ccb-engineering/E07-entitlements/ALLOCATION-MATRIX.md'
const impl={
 'SH-COPILOT':'ccb-app', 'FUN-001':'creator-dashboard', 'FUN-002':'growth-intelligence','FUN-003':'audience-intelligence','CR04':'engagement-intelligence',
 'FUN-004':'content-intelligence','FUN-005':'publishing-intelligence','CR07':'audience-quality','CR08':'growth-forecast',
 'FUN-006':'growth-planner','C08-CR09-CR10':'weekly-plan','FUN-007':'content-experiment-lab','FUN-008':'content-studio, workspace-pages',
 'FUN-009':'creator-business-workspace','FUN-010':'workspace-pages','FUN-011':'creator-business-workspace','FUN-012':'creator-business-workspace',
 'FUN-013':'creator-business-workspace','FUN-014':'creator-business-workspace','FUN-015':'creator-business-workspace','FUN-016':'creator-portfolio',
 'FUN-017':'campaign-reports','FUN-018':'creator-portfolio, public-creator-portfolio','FUN-019':'action-center-pages','FUN-020':'creator-business-workspace',
 'FUN-021':'creator-search, command-palette','FUN-022':'brand-matching','FUN-023':'creator-comparison, workspace-pages','FUN-024':'brand-matching',
 'FUN-025':'campaign-composer, ccb-app','FUN-026':'application-review','FUN-027':'campaign-planning','FUN-028':'brand-intelligence-workspace',
 'FUN-029':'brand-intelligence-workspace','FUN-030':'brand-intelligence-workspace','FUN-031':'brand-intelligence-workspace','FUN-032':'brand-intelligence-workspace',
 'FUN-033':'brand-intelligence-workspace','FUN-034':'creator-business-workspace, brand-intelligence-workspace','FUN-035':'brand-intelligence-workspace, workspace-pages',
 'FUN-036':'brand-intelligence-workspace','FUN-037':'brand-intelligence-workspace','FUN-038':'execution-workspace','FUN-039':'ccb-app, sidebar',
 'FUN-040':'demo-login, ccb-app','FUN-044':'public-creator-portfolio, creator-portfolio','FUN-045':'public-creator-portfolio','FUN-046':'ccb-app, campaign-reports, public-creator-portfolio',
 'FUN-049':'execution-workspace, collaboration-workspace','FUN-050':'collaboration-workspace','FUN-051':'creator-business-workspace','C17-CR-NEW01':'market-finder',
 'C18-CR-NEW02':'areas-to-improve','E01':'../trust-access/applicant','E02':'connections','E03':'messaging','E04':'reputation','E05':'reporting',
 'E06':'view-as-brand','E07':'subscription','B01':'workspace-pages','B05':'creator-evaluation'
}
const rows=[]
for(const id of features){
 const {name,kind,pages,dependencies}=definition(id)
 if(!impl[id])throw Error('Missing integration reference '+id)
 for(const [side,surfaces] of Object.entries(pages)){
   const row=policy[side][id],approval=kind==='protected'?'Protected':'Pending'
   rows.push([id,name,side,kind,surfaces.join(', '),impl[id],dependencies.join(', ')||'Independent',row?String(row.free):'Essential',row?String(row.pro):'Essential',approval,approval])
 }
}
function table(lines){return lines.map(row=>'| '+row.join(' | ')+' |').join('\n')}
writeFileSync(path,'# E07 allocation and enforcement inventory\n\nGenerated with `node scripts/document-entitlements.mjs`. Component names refer to `components/ccb`. Free and Pro development columns describe the normal local workspace. Owner decisions belong in the two approval columns during commercial review. Store approved mappings in the central catalog and version their release.\n\n'+table([['ID','Purpose','Workspace','Class','Entry points and operations','Implementation','Required feature','Dev Free','Dev Pro','Free approval','Pro approval'],Array(11).fill('---'),...rows])+'\n\n## Supporting inventory\n\nFUN-041 stores browser state. FUN-042 renders chart primitives. FUN-043 supplies dialogs governed by the invoking campaign or content operation. FUN-047 loads workspace bundles. FUN-048 supplies application telemetry. These five infrastructure records have no independent subscription. Demo Admin intake and moderation use the E01 and E05 reviewer contracts. C10 was skipped by the Creator roadmap. B01 and B05 use their established increment IDs. SH-COPILOT identifies the shared assistant surface missing from the historical functionality CSV.\n')
console.log(rows.length+' workspace entries')
