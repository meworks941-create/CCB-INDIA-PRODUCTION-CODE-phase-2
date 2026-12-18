import { isUuid } from './access.ts'
import { validText } from '../messaging/content.ts'
import type { Action } from '../connections/model.ts'

export const networkLists = ['discover','received','sent','connected','blocked','recipient'] as const
export const networkKinds = ['all','creator','brand','agent'] as const
export type NetworkList = typeof networkLists[number]
export type NetworkKind = typeof networkKinds[number]
export const relationshipLabels = {
 request:'Connect',accept:'Accept request',decline:'Decline request',withdraw:'Withdraw request',
 remove:'Remove connection',block:'Block account',unblock:'Unblock account',
} satisfies Record<Action,string>

export function requiredId(value: unknown) {
 if(!isUuid(value))throw Error('Invalid selection.')
 return value
}
export function optionalId(value: unknown) {
 if(value == null || value==='')return null
 return requiredId(value)
}
export function sequence(value: unknown) {
 if(typeof value!=='string' || !/^(0|[1-9]\d{0,17})$/.test(value))throw Error('Invalid revision.')
 return value
}
export function searchText(value: unknown) {
 if(typeof value!=='string' || value.length>120)throw Error('Search must be 120 characters or fewer.')
 return value.trim()
}
export function messageBody(input: unknown) {
 if(!validText(input))throw Error('Enter a message of up to 4,000 characters.')
 return input.replace(/\r\n?/g,'\n').trim()
}
