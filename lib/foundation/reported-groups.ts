import {reportedVersion} from '../portfolio-sharing-controls.ts'

export type ReportedGroups={age?:string;country?:string;validForMs:number}
const countries = new Set('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' '))
const ages = new Set(['18-24','25-34','35-44','45-54','55-64','65+'])
function record(x: unknown): x is Record<string,unknown> {
  return !!x && typeof x==='object' && !Array.isArray(x) && Object.getPrototypeOf(x)===Object.prototype
}
// Pass the statement_timestamp() from the very same query. Use one monotonic clock.
export function reportedLeaders(raw: unknown, statementTime: Date, startedMs: number, nowMs=performance.now()):ReportedGroups|undefined {
  if(!(statementTime instanceof Date))return undefined
  if(!record(raw) || Object.keys(raw).length!==3||!['labels','policy','validUntil'].every(k=>Object.hasOwn(raw,k)) ||
    raw.policy!==reportedVersion || !record(raw.labels) || typeof raw.validUntil!=='string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(raw.validUntil)) return undefined
  const windowMs=Date.parse(raw.validUntil)-statementTime.getTime()
  const elapsed=nowMs-startedMs
  if(!Number.isFinite(windowMs)||windowMs<=0||windowMs>30000||!Number.isFinite(elapsed)||elapsed<0||elapsed>=windowMs)return undefined
  const labels: {age?:string;country?:string}={}
  for(const [k,v] of Object.entries(raw.labels)){
    if(typeof v!=='string')return undefined
    if(k==='age' && ages.has(v)) labels.age=v
    else if(k==='country' && countries.has(v)) labels.country=v
    else return undefined
  }
  if(!Object.keys(labels).length)return undefined
  return {...labels,validForMs:windowMs-elapsed}
}
