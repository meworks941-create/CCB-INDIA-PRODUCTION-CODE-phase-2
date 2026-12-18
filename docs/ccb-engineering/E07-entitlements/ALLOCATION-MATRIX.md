# E07 allocation and enforcement inventory

Generated with `node scripts/document-entitlements.mjs`. Component names refer to `components/ccb`. Free and Pro development columns describe the normal local workspace. Owner decisions belong in the two approval columns during commercial review. Store approved mappings in the central catalog and version their release.

| ID | Purpose | Workspace | Class | Entry points and operations | Implementation | Required feature | Dev Free | Dev Pro | Free approval | Pro approval |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SH-COPILOT | Workspace copilot | creator | commercial | Copilot | ccb-app | Independent | true | true | Pending | Pending |
| SH-COPILOT | Workspace copilot | brand | commercial | Copilot | ccb-app | Independent | true | true | Pending | Pending |
| FUN-001 | Performance overview | creator | commercial | Overview | creator-dashboard | Independent | true | true | Pending | Pending |
| FUN-002 | Growth analytics | creator | commercial | Growth Analytics | growth-intelligence | Independent | true | true | Pending | Pending |
| FUN-003 | Audience demographics | creator | commercial | Audience Intelligence | audience-intelligence | Independent | true | true | Pending | Pending |
| CR04 | Engagement intelligence | creator | commercial | Engagement Analytics | engagement-intelligence | Independent | true | true | Pending | Pending |
| FUN-004 | Content performance | creator | commercial | Content Analytics | content-intelligence | Independent | true | true | Pending | Pending |
| FUN-005 | Publishing intelligence | creator | commercial | Posting Intelligence | publishing-intelligence | Independent | true | true | Pending | Pending |
| CR07 | Audience quality | creator | commercial | Audience Quality | audience-quality | Independent | true | true | Pending | Pending |
| CR08 | Growth forecast | creator | commercial | Growth Forecast | growth-forecast | Independent | true | true | Pending | Pending |
| FUN-006 | Growth goals | creator | commercial | Goal planner | growth-planner | Independent | true | true | Pending | Pending |
| C08-CR09-CR10 | Weekly action planning | creator | commercial | Weekly plan | weekly-plan | Independent | true | true | Pending | Pending |
| FUN-007 | Content experiments | creator | commercial | Experiment lab | content-experiment-lab | Independent | true | true | Pending | Pending |
| FUN-008 | Content Studio | creator | commercial | Content Studio, Drafts, Published Content, Content Calendar | content-studio, workspace-pages | Independent | true | true | Pending | Pending |
| FUN-008 | Content Studio | brand | commercial | Content Studio, Drafts, Published Content, Content Calendar | content-studio, workspace-pages | Independent | true | true | Pending | Pending |
| FUN-009 | Opportunity discovery and applications | creator | commercial | Brand Opportunities, Campaigns, Opportunities | creator-business-workspace | Independent | true | true | Pending | Pending |
| FUN-011 | Pricing intelligence | creator | commercial | Pricing | creator-business-workspace | Independent | true | true | Pending | Pending |
| FUN-012 | Quotation tools | creator | commercial | Quotations | creator-business-workspace | Independent | true | true | Pending | Pending |
| FUN-014 | Expense and profitability analysis | creator | commercial | Profitability | creator-business-workspace | Independent | true | true | Pending | Pending |
| FUN-015 | Collaboration passport | creator | commercial | Passport | creator-business-workspace | Independent | true | true | Pending | Pending |
| FUN-016 | Portfolio builder | creator | commercial | Portfolio Builder | creator-portfolio | Independent | true | true | Pending | Pending |
| FUN-017 | Campaign performance reports | creator | commercial | Reports, Reports & portfolio | campaign-reports | Independent | true | true | Pending | Pending |
| FUN-018 | Media kit builder | creator | commercial | Media Kit | creator-portfolio, public-creator-portfolio | Independent | true | true | Pending | Pending |
| FUN-020 | Negotiation templates | creator | commercial | Templates | creator-business-workspace | Independent | true | true | Pending | Pending |
| FUN-050 | Availability intelligence | creator | commercial | Capacity | collaboration-workspace | Independent | true | true | Pending | Pending |
| FUN-051 | Portfolio analytics | creator | commercial | Portfolio activity | creator-business-workspace | Independent | true | true | Pending | Pending |
| C17-CR-NEW01 | Potential market finder | creator | commercial | Potential Market Finder | market-finder | Independent | true | true | Pending | Pending |
| C18-CR-NEW02 | Private improvement plan | creator | commercial | Areas to Improve | areas-to-improve | Independent | true | true | Pending | Pending |
| B01 | Brand dashboard | brand | commercial | Overview | workspace-pages | Independent | true | true | Pending | Pending |
| FUN-021 | Creator discovery | brand | commercial | Discover Creators | creator-search, command-palette | Independent | true | true | Pending | Pending |
| FUN-022 | Recommended creator cards | brand | commercial | Recommended Creators | brand-matching | FUN-024 | true | true | Pending | Pending |
| FUN-024 | Creator matching | brand | commercial | Creator matching | brand-matching | Independent | true | true | Pending | Pending |
| FUN-023 | Shortlists and comparisons | brand | commercial | Creator Comparison, Saved Creators | creator-comparison, workspace-pages | Independent | true | true | Pending | Pending |
| B05 | Creator evaluation | brand | commercial | Creator Evaluation | creator-evaluation | Independent | true | true | Pending | Pending |
| FUN-025 | Campaign creation and management | brand | commercial | Campaigns | campaign-composer, ccb-app | Independent | true | true | Pending | Pending |
| FUN-026 | Application selection and invitations | brand | commercial | Applications | application-review | Independent | true | true | Pending | Pending |
| FUN-027 | Campaign budget planning | brand | commercial | Campaign Planner, Budget optimizer | campaign-planning | Independent | true | true | Pending | Pending |
| FUN-028 | Budget forecasts | brand | commercial | Forecasts | brand-intelligence-workspace | Independent | true | true | Pending | Pending |
| FUN-029 | Campaign health | brand | commercial | Health monitor, Campaign Analytics | brand-intelligence-workspace | Independent | true | true | Pending | Pending |
| FUN-030 | Creator relationship intelligence | brand | commercial | Relationships, Creator CRM | brand-intelligence-workspace | Independent | true | true | Pending | Pending |
| FUN-031 | Conflict analysis | brand | commercial | Conflicts | brand-intelligence-workspace | Independent | true | true | Pending | Pending |
| FUN-033 | Advertising analytics | brand | commercial | Meta ads | brand-intelligence-workspace | Independent | true | true | Pending | Pending |
| FUN-034 | Partnership advertising | creator | commercial | Partnership ads & actions | creator-business-workspace, brand-intelligence-workspace | Independent | true | true | Pending | Pending |
| FUN-034 | Partnership advertising | brand | commercial | Partnership ads | creator-business-workspace, brand-intelligence-workspace | Independent | true | true | Pending | Pending |
| FUN-035 | Campaign reporting | brand | commercial | Campaign reporting, Affiliate & Attribution | brand-intelligence-workspace, workspace-pages | Independent | true | true | Pending | Pending |
| FUN-036 | Brand intelligence feed | brand | commercial | Intelligence feed | brand-intelligence-workspace | Independent | true | true | Pending | Pending |
| FUN-037 | Rate intelligence | brand | commercial | Rate intelligence | brand-intelligence-workspace | Independent | true | true | Pending | Pending |
| FUN-046 | Workspace export | creator | commercial | Export | ccb-app, campaign-reports, public-creator-portfolio | Independent | true | true | Pending | Pending |
| FUN-046 | Workspace export | brand | commercial | Export | ccb-app, campaign-reports, public-creator-portfolio | Independent | true | true | Pending | Pending |
| FUN-039 | Workspace navigation | creator | protected | Workspace, Growth & experiments, Pricing & quotes | ccb-app, sidebar | Independent | Essential | Essential | Protected | Protected |
| FUN-039 | Workspace navigation | brand | protected | Workspace | ccb-app, sidebar | Independent | Essential | Essential | Protected | Protected |
| FUN-040 | Identity and account security | creator | protected | Settings, Logout | demo-login, ccb-app | Independent | Essential | Essential | Protected | Protected |
| FUN-040 | Identity and account security | brand | protected | Settings, Logout | demo-login, ccb-app | Independent | Essential | Essential | Protected | Protected |
| FUN-019 | Account notifications | creator | protected | Notifications | action-center-pages | Independent | Essential | Essential | Protected | Protected |
| FUN-019 | Account notifications | brand | protected | Notifications | action-center-pages | Independent | Essential | Essential | Protected | Protected |
| E01 | Workspace access requests | creator | protected | Access requests | ../trust-access/applicant | Independent | Essential | Essential | Protected | Protected |
| E01 | Workspace access requests | brand | protected | Access requests | ../trust-access/applicant | Independent | Essential | Essential | Protected | Protected |
| E02 | Connections and blocking | creator | protected | Connections | connections | Independent | Essential | Essential | Protected | Protected |
| E02 | Connections and blocking | brand | protected | Connections | connections | Independent | Essential | Essential | Protected | Protected |
| E03 | Participant messaging | creator | protected | Messages | messaging | Independent | Essential | Essential | Protected | Protected |
| E03 | Participant messaging | brand | protected | Messages | messaging | Independent | Essential | Essential | Protected | Protected |
| E04 | Verified reviews | creator | protected | Reviews | reputation | Independent | Essential | Essential | Protected | Protected |
| E04 | Verified reviews | brand | protected | Reviews | reputation | Independent | Essential | Essential | Protected | Protected |
| E05 | Reporting and moderation notices | creator | protected | Safety reports | reporting | Independent | Essential | Essential | Protected | Protected |
| E05 | Reporting and moderation notices | brand | protected | Safety reports | reporting | Independent | Essential | Essential | Protected | Protected |
| E07 | Subscription management | creator | protected | Subscription | subscription | Independent | Essential | Essential | Protected | Protected |
| E07 | Subscription management | brand | protected | Subscription | subscription | Independent | Essential | Essential | Protected | Protected |
| FUN-049 | Contractual fulfillment | creator | protected | Collaborations, Deals & availability, Content Approvals | execution-workspace, collaboration-workspace | Independent | Essential | Essential | Protected | Protected |
| FUN-049 | Contractual fulfillment | brand | protected | Collaborations, Deals & availability, Content Approvals | execution-workspace, collaboration-workspace | Independent | Essential | Essential | Protected | Protected |
| FUN-013 | Earnings and invoice obligations | creator | protected | Earnings, Earnings & invoices | creator-business-workspace | Independent | Essential | Essential | Protected | Protected |
| FUN-032 | Campaign financial records | brand | protected | Reports & Finance, Campaign finance | brand-intelligence-workspace | Independent | Essential | Essential | Protected | Protected |
| E06 | Profile transparency | creator | protected | View as Brand | view-as-brand | Independent | Essential | Essential | Protected | Protected |
| FUN-044 | Sharing and revocation | creator | protected | My Portfolio, Sharing | public-creator-portfolio, creator-portfolio | Independent | Essential | Essential | Protected | Protected |
| FUN-010 | Application and deal history | creator | protected | My Applications | workspace-pages | Independent | Essential | Essential | Protected | Protected |
| FUN-045 | Published media kit | creator | protected | Published kit | public-creator-portfolio | Independent | Essential | Essential | Protected | Protected |
| FUN-045 | Published media kit | brand | protected | Published kit | public-creator-portfolio | Independent | Essential | Essential | Protected | Protected |
| FUN-038 | Deliverable reviews | creator | protected | Deliverable reviews | execution-workspace | Independent | Essential | Essential | Protected | Protected |
| FUN-038 | Deliverable reviews | brand | protected | Deliverable reviews | execution-workspace | Independent | Essential | Essential | Protected | Protected |

## Supporting inventory

FUN-041 stores browser state. FUN-042 renders chart primitives. FUN-043 supplies dialogs governed by the invoking campaign or content operation. FUN-047 loads workspace bundles. FUN-048 supplies application telemetry. These five infrastructure records have no independent subscription. Demo Admin intake and moderation use the E01 and E05 reviewer contracts. C10 was skipped by the Creator roadmap. B01 and B05 use their established increment IDs. SH-COPILOT identifies the shared assistant surface missing from the historical functionality CSV.
