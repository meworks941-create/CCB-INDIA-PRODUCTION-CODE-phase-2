import {isUuid} from './access.ts'
import {comparisonLimit} from '../creator-comparison/selection.ts'

export function linkedCreators(query:{get:(key:string)=>string|null}){
 const compare=[...new Set((query.get('compare')??'').split(',').filter(isUuid).map(s=>s.toLowerCase()))]
 const evaluate=query.get('evaluate')
 return {compare:compare.slice(0,comparisonLimit),evaluate:isUuid(evaluate)?evaluate.toLowerCase():''}
}

// The first 500 ids are the authorized search page. The extra id signals a next page.
// Resolve selected creators separately without dropping the last rows on the current page.
export function candidatePage(matches:string[],selected:string[]){
 if(!Array.isArray(selected)||selected.length>comparisonLimit+1||!selected.every(isUuid))throw Error('Invalid selection.')
 const ids=matches.slice(0,500),group=new Set(ids)
 const pinned=[...new Set(selected)].filter(key=>!group.has(key))
 return {ids,pinned,more:matches.length>500}
}
