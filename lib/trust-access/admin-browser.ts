import { localRepository, notifyAccessChange, subscribe, withAccessLock } from './browser.ts'
import { demoAdmin, fixtureDirectory } from './fixtures.ts'
import { canReviewBrandAccessRequest } from './policy.ts'
import { RequestService, type Command, type Status } from './requests.ts'
import {financialFixtures,financialFixturesEnabled,financialPrincipal} from '../financial-admin/policy.ts'
import {enabled as notificationFixturesEnabled,eventOperator} from '../notifications/policy.ts'

const reviewerKey = 'ccb:trust-access:reviewer'
export const reviewerPassword = 'ReviewerDemo1!'

export function currentDemoReviewer() {
  if (process.env.NODE_ENV !== 'development' && !financialFixtureOrigin()) return null
  return sessionStorage.getItem(reviewerKey) === demoAdmin ? demoAdmin : null
}

export function signInDemoReviewer(password: string) {
  if ((process.env.NODE_ENV !== 'development' && !financialFixtureOrigin()) || password !== reviewerPassword) return false
  sessionStorage.setItem(reviewerKey, demoAdmin)
  notifyAccessChange()
  return true
}

export function signOutDemoReviewer() {
  sessionStorage.removeItem(reviewerKey)
  notifyAccessChange()
}
const notificationFixtureOrigin=()=>notificationFixturesEnabled&&typeof window!=='undefined'&&
 ['localhost','127.0.0.1','[::1]'].includes(location.hostname)
export function currentEventOperator(){
 return notificationFixtureOrigin()&&sessionStorage.getItem(reviewerKey)===eventOperator.id?eventOperator.id:null
}
export function signInEventOperator(password:string){
 if(!notificationFixtureOrigin()||password!==eventOperator.password)return false
 sessionStorage.setItem(reviewerKey,eventOperator.id)
 notifyAccessChange()
 return true
}
export const financialFixtureOrigin=()=>financialFixturesEnabled&&typeof window!=='undefined'&&
  ['localhost','127.0.0.1','[::1]'].includes(location.hostname)
export function currentFinancialReviewer(){
  return financialFixtureOrigin()?financialPrincipal(sessionStorage.getItem(reviewerKey)??''):null
}
export function signInFinancialReviewer(password:string){
  if(!financialFixtureOrigin())return false
  const account=financialFixtures.find(user=>user.password===password)
  if(!account)return false
  sessionStorage.setItem(reviewerKey,account.id)
  notifyAccessChange()
  return true
}

function reviewerContext() {
  const actor = currentDemoReviewer()
  const directory = fixtureDirectory(actor ?? undefined)
  if (!actor || !canReviewBrandAccessRequest(directory, actor).allowed) {
    throw new Error('Your demo Admin session ended. Sign in again.')
  }
  const repository = localRepository()
  return { actor, directory, repository, service: new RequestService(directory, repository) }
}

export const demoReviewSource = {
  subscribe,
  queue(query: string, status: Status | '', page: number) {
    const { actor, directory, repository } = reviewerContext()
    return repository.index().query(directory, actor, query, status, page)
  },
  detail(requestId: string) {
    const { actor, service } = reviewerContext()
    return service.adminDetail(actor, requestId)
  },
  change(requestId: string, command: Command) {
    return withAccessLock(() => {
      const { actor, service } = reviewerContext()
      return service.change(actor, requestId, command)
    })
  },
}

