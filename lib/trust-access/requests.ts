import { canGrantBrandAccessException, canReviewBrandAccessRequest, canRevokeBrandAccessException, canSubmitBrandAccessRequest, canViewBrandAccessRequest, classifyEmail, type Directory, type Grant } from './policy.ts'

export const industries = ['Technology', 'Finance', 'Retail', 'Media', 'Education', 'Health', 'Other'] as const
export const regions: Record<string, readonly string[]> = { India: ['Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chandigarh','Chhattisgarh','Delhi','Goa','Gujarat','Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal','Andaman and Nicobar Islands','Dadra and Nagar Haveli and Daman and Diu','Jammu and Kashmir','Ladakh','Lakshadweep','Puducherry'], Singapore: ['Central','East','North','North-East','West'], 'United Kingdom': ['England','Scotland','Wales','Northern Ireland'] }
export type Form = { name: string; business: string; email: string; phone: string; industry: string; country: string; state: string; city: string; link: string; description: string; reason: string; consent: boolean }
export const limits = { name: 100, business: 140, email: 254, phone: 24, industry: 60, country: 60, state: 70, city: 100, link: 512, description: 1500, reason: 1000 }
export function cleanForm(raw: Form, email: string): Form {
  const form = {} as Form
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    const value = raw?.[key]
    if (typeof value !== 'string' || value.length > limits[key] || (key !== 'link' && !value.trim()) || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(value)) throw new Error('Check the ' + key + ' field.')
    form[key] = value.trim()
  }
  form.email = classifyEmail(form.email).email
  if (!email || form.email !== email) throw new Error('Use your signed-in email.')
  if (!/^\+?[\d ()-]+$/.test(form.phone) || !/^\d{7,15}$/.test(form.phone.replace(/\D/g,''))) throw new Error('Enter a valid contact number.')
  if (!(industries as readonly string[]).includes(form.industry) || !Object.hasOwn(regions, form.country) || !regions[form.country].includes(form.state)) throw new Error('Choose a supported industry and location.')
  if (form.link) {
    let valid = false
    try {
      const url = new URL(form.link)
      valid = /^https:\/\//i.test(form.link) && url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash && !url.port && /^[a-z\d.-]+\.[a-z]{2,}$/i.test(url.hostname) && !/\.(local|localhost|internal)$/i.test(url.hostname) && !/[\s\\]/.test(form.link)
    } catch { /* Display the field error below. */ }
    if (!valid) throw new Error('Use a public HTTPS website or profile without credentials or tracking parameters.')
  }
  if (raw.consent !== true) throw new Error('Consent is required.')
  form.consent = true
  return form
}
export const statuses = ['submitted','pending','review','information','approved','rejected','withdrawn','revoked'] as const
export type Status = typeof statuses[number]
export const labels: Record<Status,string> = { submitted:'Submitted',pending:'Pending review',review:'Under review',information:'Additional information required',approved:'Approved',rejected:'Rejected',withdrawn:'Withdrawn',revoked:'Revoked' }
export const transitions: Record<Status, readonly Status[]> = { submitted:['pending','withdrawn'],pending:['review','withdrawn'],review:['information','approved','rejected','withdrawn'],information:['pending','withdrawn'],approved:['revoked'],rejected:[],withdrawn:[],revoked:[] }
export const isOpen = (s: Status) => ['submitted','pending','review','information','approved'].includes(s)
export type Summary = { id: string; owner: string; org: string; business: string; name: string; status: Status; revision: number; updated: string }
export type Audit = { actor: string; target: string; operation: string; at: string; revision: number; from: Status | null; to: Status; message: string; note: string }
export type EventType = 'brand.access.requested' | 'brand.access.information' | 'brand.access.approved' | 'brand.access.rejected' | 'brand.access.revoked'
export type AccessEvent = { id: string; type: EventType; actor: string; target: string; recipient: string; organization: string; occurredAt: string; revision: number }
export type Application = Summary & { form: Form; verifiedEmail: string | null; created: string; history: Audit[]; events: AccessEvent[]; grant?: Grant }
export type Command = { operation: string; expected: number; next: Status; message: string; note: string }
export type Receipt = { request: string; fingerprint: string }
export interface AccessRepository {
  summary(id: string): Summary | undefined
  detail(id: string): Application | undefined
  current(owner: string, org: string): Summary | undefined
  receipt(actor: string, operation: string): Receipt | undefined
  commit(row: Application, actor: string, operation: string, fingerprint: string): void
}
const eventTypes: Partial<Record<Status,EventType>> = { submitted:'brand.access.requested',information:'brand.access.information',approved:'brand.access.approved',rejected:'brand.access.rejected',revoked:'brand.access.revoked' }
function append(row: Application, actor: string, operation: string, to: Status, at: string, message = '', note = '') {
  const from = row.revision ? row.status : null
  row.revision++; row.status = to; row.updated = at
  row.history.push({ actor, target:row.id, operation, at, revision:row.revision, from, to, message, note })
  const type = eventTypes[to]
  if (type) row.events.push({ id:row.id + '/' + row.revision, type, actor, target:row.id, recipient:row.owner, organization:row.org, occurredAt:at, revision:row.revision })
}

export function validateTransition(dir: Directory, actor: string, row: Application, cmd: Command) {
  if (!transitions[row.status].includes(cmd.next)) throw new Error('This action is unavailable for the current status.')
  const applicant = cmd.next === 'withdrawn' || cmd.next === 'pending'
  const allowed = applicant ? actor === row.owner && canSubmitBrandAccessRequest(dir, actor, row.org).allowed
    : cmd.next === 'approved' ? canGrantBrandAccessException(dir,actor,row.owner,row.org,row.form.email).allowed
    : canRevokeBrandAccessException(dir,actor,row.owner).allowed
  if (!allowed) throw new Error('Access denied.')
  if (row.revision !== cmd.expected) throw new Error('The request changed. Reopen it before continuing.')
  if (typeof cmd.message !== 'string' || typeof cmd.note !== 'string' || cmd.message.length > 1000 || cmd.note.length > 1500 || (applicant && cmd.note.trim())) throw new Error('Check the decision text.')
  if (['approved','rejected','information','revoked','pending'].includes(cmd.next) && !cmd.message.trim()) throw new Error('Enter an explanation before continuing.')
}

export function applicantProjection(row: Application) {
  return { id:row.id, business:row.business, status:row.status, revision:row.revision, updated:row.updated,
    history:row.history.map(({to,at,message})=>({status:to,at,message})) }
}
export class RequestService {
  readonly dir: Directory
  readonly repo: AccessRepository
  readonly now: () => string
  readonly id: () => string
  constructor(dir: Directory, repo: AccessRepository, now = () => new Date().toISOString(), id: () => string = () => crypto.randomUUID()) {
    this.dir=dir; this.repo=repo; this.now=now; this.id=id
  }
  private async retry(actor: string, operation: string, payload: unknown) {
    if (typeof operation !== 'string' || !/^[\w:-]{1,120}$/.test(operation)) throw new Error('Invalid operation reference.')
    const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(payload)))
    const fingerprint = Array.from(new Uint8Array(bytes), n=>n.toString(16).padStart(2,'0')).join('')
    const receipt = this.repo.receipt(actor,operation)
    if (receipt && receipt.fingerprint !== fingerprint) throw new Error('This operation reference was already used.')
    return { fingerprint, prior:receipt?.request }
  }
  async submit(actor: string, org: string, input: Form, operation: string) {
    if (!canSubmitBrandAccessRequest(this.dir,actor,org).allowed) throw new Error('Access denied.')
    const email = classifyEmail(this.dir.user(actor)!.email).email
    const form = cleanForm(input,email)
    const replay = await this.retry(actor,operation,['submit',org,form])
    if (replay.prior) return replay.prior
    const previous = this.repo.current(actor,org)
    if (previous && isOpen(previous.status)) throw new Error('You already have an active request for this organization.')
    const at = this.now()
    const row: Application = { id:this.id(),owner:actor,org,business:form.business,name:form.name,form,verifiedEmail:classifyEmail(this.dir.user(actor)?.verifiedEmail).email===email?email:null,created:at,updated:at,status:'submitted',revision:0,history:[],events:[] }
    append(row,actor,operation,'submitted',at)
    append(row,actor,operation,'pending',at)
    this.repo.commit(row,actor,operation,replay.fingerprint)
    return row.id
  }
  async change(actor: string, id: string, cmd: Command) {
    const summary = this.repo.summary(id)
    if (!summary || !canViewBrandAccessRequest(this.dir,actor,summary.owner).allowed) throw new Error('Access denied.')
    const applicant = cmd.next === 'withdrawn' || cmd.next === 'pending'
    if (applicant ? actor !== summary.owner : actor === summary.owner || !canReviewBrandAccessRequest(this.dir,actor).allowed) throw new Error('Access denied.')
    const replay = await this.retry(actor,cmd.operation,['change',id,cmd.expected,cmd.next,cmd.message,cmd.note])
    if (replay.prior) return replay.prior
    const existing = this.repo.detail(id)!
    validateTransition(this.dir,actor,existing,cmd)
    const row = { ...existing, history:[...existing.history],events:[...existing.events] }
    append(row,actor,cmd.operation,cmd.next,this.now(),cmd.message.trim(),cmd.note.trim())
    if (cmd.next === 'approved') row.verifiedEmail=row.form.email
    if (cmd.next === 'approved' || cmd.next === 'revoked') row.grant = { userId:row.owner,orgId:row.org,email:row.form.email,requestId:id,status:cmd.next === 'approved' ? 'active':'revoked',revision:row.revision }
    this.repo.commit(row,actor,cmd.operation,replay.fingerprint)
    return id
  }
  applicant(actor: string, id: string) {
    const row = this.repo.summary(id)
    if (!row || row.owner !== actor || !canViewBrandAccessRequest(this.dir,actor,row.owner).allowed) throw new Error('Access denied.')
    return applicantProjection(this.repo.detail(id)!)
  }
  adminDetail(actor: string,id: string) {
    if (!canReviewBrandAccessRequest(this.dir,actor).allowed) throw new Error('Access denied.')
    return this.repo.detail(id)
  }
}

