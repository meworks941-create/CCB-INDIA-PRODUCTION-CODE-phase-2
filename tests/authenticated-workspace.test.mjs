import test from 'node:test'
import assert from 'node:assert/strict'
import { authenticatedPage,authenticatedPages,workspaceHref,needsProfessionalDirectory } from '../lib/foundation/workspace-navigation.ts'
import { pendingSections } from '../lib/foundation/workspace-modules.ts'
import { pageIndex } from '../lib/entitlements/catalog.ts'
import { commercialIntelligenceTabs,commercialIntelligenceTab } from '../lib/participants/commercial-navigation.ts'
import { isReleasedWorkspacePage } from '../lib/release-scope.ts'

test('authenticated commercial workspaces retain every released Brand page with Agent-only Brand discovery',()=>{
 const brand=authenticatedPages('brand'),agent=authenticatedPages('agent')
 assert.deepEqual(agent.filter(x=>x!=='Discover Brands'),brand)
 assert.equal(authenticatedPage('brand','Discover Brands'),'Overview')
 assert.equal(authenticatedPage('agent','Discover Brands'),'Discover Brands')
 for(const page of commercialIntelligenceTabs.filter(isReleasedWorkspacePage)){
  assert.ok(brand.includes(page));assert.ok(pendingSections[page])
 }
 for(const page of ['Meta ads','Published Content','Partnership ads','Growth Analytics']){
  assert.equal(authenticatedPage('agent',page),'Overview')
 }
 for(const page of brand.filter(p=>!['Overview','Settings','Connections','Discover Creators','Access requests'].includes(p))){
   assert.ok(pendingSections[page]||pendingSections[commercialIntelligenceTab(page)],page)
 }
})
test('authenticated Creator registry preserves its analytics, planning, collaboration and account destinations',()=>{
 const pages=authenticatedPages('creator')
 for(const page of pageIndex.creator.keys()) {
   if(!isReleasedWorkspacePage(page)||['Workspace','Logout','Export','Published kit'].includes(page))continue
   assert.ok(pages.includes(page),page)
   if(!['Overview','Settings','Connections','Access requests'].includes(page))assert.ok(pendingSections[page],page)
 }
 assert.equal(authenticatedPage('creator','Creator Evaluation'),'Overview')
 assert.equal(authenticatedPage('creator','toString'),'Overview')
 const link=new URL(workspaceHref('verified-id','Growth & experiments'),'https://example.com')
 assert.equal(link.searchParams.get('participant'),'verified-id')
 assert.equal(link.searchParams.get('page'),'Growth & experiments')
 assert.ok(needsProfessionalDirectory('Connections'))
 assert.ok(!needsProfessionalDirectory('Creator Evaluation'))
})
