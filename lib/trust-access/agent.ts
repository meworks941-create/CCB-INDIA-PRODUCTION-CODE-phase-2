import { accounts, agentOrg, agentUser } from './fixtures.ts'
import { canAccessAgentWorkspace, type Directory } from './policy.ts'

const registrationKey = 'ccb:e12:fixture-registration'
const receipt = JSON.stringify([1, agentUser, agentOrg])
export const agentEmail = accounts.find(a => a.id === agentUser)!.email
export const agentPassword = 'AgentDemo123!'

export function registeredAgent(store: Pick<Storage, 'getItem'>) {
  return store.getItem(registrationKey) === receipt
}

export function enterAgentFixture(dir: Directory, store: Pick<Storage,'getItem'|'setItem'>, email: string, password: string, register: boolean) {
  if (email.trim().toLowerCase() !== agentEmail || password !== agentPassword ||
      !canAccessAgentWorkspace(dir, agentUser, agentOrg).allowed) throw Error('Check your fictional Agency credentials.')
  if (register) store.setItem(registrationKey, receipt)
  if (!registeredAgent(store)) throw Error('Register the fictional Agency before signing in.')
  return agentUser
}
