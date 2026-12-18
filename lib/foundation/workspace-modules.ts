// View structure for unavailable inputs. These rows carry no tenant facts or mutation capabilities.
export type PendingSection={title:string;columns?:readonly string[];action?:string}
const table=(title:string,columns:readonly string[],action?:string):PendingSection=>({title,columns,action})
const panel=(title:string,action?:string):PendingSection=>({title,action})
const commercialCampaigns=['Campaign','Status','Budget','Deadline','Creators']
const portfolio=[panel('Professional profile'),panel('Public preview','Publish profile'),panel('Analytics sharing','Manage disclosure')]
const offers=[table('Invitations & negotiations',['Creator','Campaign','Version','Status'],'Send invitation'),table('Agreements',['Agreement','Deliverables','Status'])]
const growth=[panel('Growth goals','Create goal'),panel('Weekly action plan'),panel('Content experiments','Create experiment')]
const content=[table('Content library',['Content','Format','Status','Updated'],'Create draft'),panel('Content recommendations')]
const finance=[table('Financial activity',['Reference','Amount','Status','Updated']),panel('Financial summary','Export')]
export const pendingSections:Record<string,readonly PendingSection[]> = {
 'Growth Analytics':[panel('Follower growth'),panel('Growth drivers'),table('Historical observations',['Date','Followers','Change'])],
 'Growth Forecast':[panel('Forecast and uncertainty'),panel('Backtesting'),panel('Scenario assumptions')],
 'Audience Intelligence':[panel('Audience demographics'),panel('Locations and languages'),panel('Audience activity')],
 'Engagement Analytics':[panel('Interaction rate'),panel('Format comparison'),table('Content interactions',['Content','Reach','Engagement'])],
 'Content Analytics':[panel('Content performance'),table('Content comparisons',['Content','Format','Views','Reach','Interactions'])],
 'Posting Intelligence':[panel('Audience activity'),panel('Recommended posting windows'),panel('Scheduling recommendations')],
 'Audience Quality':[panel('Quality indicators'),panel('Evidence and confidence'),panel('Audience segments')],
 'Potential Market Finder':[table('Market opportunities',['Market','Demand','Fit','Confidence']),panel('Market evidence')],
 'Areas to Improve':[panel('Improvement priorities'),panel('Action plan','Save plan'),panel('Evidence coverage')],
 'Growth & experiments':growth,'Goal planner':growth,'Weekly plan':growth,'Experiment lab':growth,
 'Content Studio':content,'Drafts':content,'Content Calendar':[panel('Content calendar','Add content'),...content],
 'Brand Opportunities':[table('Open opportunities',['Campaign','Brand','Budget','Deadline'],'Apply'),panel('Recommended opportunities')],
 'Opportunities':[table('Opportunity pipeline',['Opportunity','Brand','Eligibility','Status'],'Apply')],
 'My Applications':[table('Application history',['Campaign','Brand','Applied','Status'])],
 'Collaborations':offers,'Deals & availability':[...offers,panel('Availability','Update availability')],
 'Campaigns':[panel('Campaign summary'),table('Campaign portfolio',commercialCampaigns,'Create campaign')],
 'Applications':[table('Application review',['Applicant','Campaign','Fit','Status'],'Review applications'),panel('Selection and shortlist')],
 'Content Approvals':[table('Submission review',['Deliverable','Creator','Version','Status'],'Review submission'),panel('Publication references')],
 'Deliverable reviews':[table('Deliverables',['Deliverable','Due date','Version','Status'])],
 'Recommended Creators':[panel('Campaign matching brief','Run matching'),table('Recommended creators',['Creator','Fit','Strengths','Evidence'])],
 'Creator matching':[panel('Campaign matching brief','Run matching'),table('Ranked matches',['Creator','Fit','Evidence'])],
 'Creator Comparison':[table('Creator comparison',['Creator','Audience','Engagement','Evidence'],'Add creator')],
 'Creator Evaluation':[panel('Performance and audience'),panel('Reliability'),panel('Authorized analytics and evidence')],
 'Saved Creators':[table('Creator shortlists',['List','Campaign','Creators'],'Create shortlist')],
 'Health monitor':[panel('Campaign health'),table('Delivery tracker',commercialCampaigns),panel('Budget reallocation suggestions')],
 'Budget optimizer':[panel('Campaign planning inputs','Save plan'),panel('Budget allocation'),panel('Scenario comparisons')],
 'Relationships':[table('Creator relationships',['Creator','Campaigns','Status','Last activity']),panel('Relationship notes')],
 'Conflicts':[table('Campaign conflicts',['Creator','Campaign','Conflict','Severity'])],
 'Campaign finance':finance,'Campaign Payments':finance,'Earnings':finance,'Earnings & invoices':finance,'Profitability':finance,
 'Rate intelligence':[panel('Rate benchmarks'),table('Comparable rates',['Format','Range','Evidence'])],
 'Forecasts':[panel('Budget assumptions','Run forecast'),panel('Projected outcomes')],
 'Intelligence feed':[table('Intelligence updates',['Signal','Evidence','Priority','Next step'])],
 'Campaign reporting':[panel('Report configuration','Create report'),table('Campaign reports',['Campaign','Period','Evidence','Status'])],
 'Affiliate & Attribution':[panel('Attribution evidence'),table('Affiliate results',['Reference','Campaign','Outcome','Evidence'])],
 'My Portfolio':portfolio,'Portfolio Builder':portfolio,'Media Kit':portfolio,'Sharing':portfolio,'View as Brand':portfolio,'Portfolio activity':portfolio,
 'Passport':[panel('Collaboration passport'),panel('Professional strengths'),panel('Evidence and experience')],
 'Capacity':[panel('Availability calendar','Update availability'),panel('Capacity and commitments')],
 'Pricing & quotes':[panel('Pricing calculator'),table('Quotations',['Client','Amount','Status'],'Create quotation')],
 'Pricing':[panel('Rate calculator','Calculate rate'),panel('Pricing benchmarks')],
 'Quotations':[table('Quotations',['Client','Amount','Status'],'Create quotation')],
 'Reports':[panel('Report configuration','Create report'),table('Performance reports',['Campaign','Period','Status'])],
 'Reports & portfolio':[panel('Reports','Create report'),panel('Portfolio and media kit')],
 'Templates':[table('Negotiation templates',['Template','Purpose','Updated'],'Create template')],
 'Messages':[panel('Conversations','New message'),panel('Message history')],
 'Reviews':[panel('Reputation summary'),table('Reviews',['Participant','Collaboration','Rating','Status'])],
 'Safety reports':[table('Reports and decisions',['Reference','Subject','Status'],'Submit report')],
 'Notifications':[table('Notification inbox',['Notification','Status','Received']),panel('Notification preferences')],
 'Subscription':[panel('Current plan'),panel('Billing history'),panel('Manage subscription','Change plan')],
 'Copilot':[panel('Workspace Copilot','Ask a question')],
}
