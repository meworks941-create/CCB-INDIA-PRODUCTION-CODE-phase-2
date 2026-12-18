import {policies,validateNotificationRelease} from '../lib/notifications/policy.ts'
if(process.argv.includes('--release'))validateNotificationRelease()
if(Object.values(policies).some(p=>p.channels.length!==1||p.channels[0]!=='in-app'))throw Error('Unexpected notification channel.')
console.log(Object.keys(policies).length+' local notification policies validated.')
