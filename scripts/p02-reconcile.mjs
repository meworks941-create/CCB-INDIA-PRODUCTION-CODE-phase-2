// Decide from the private manifest and a fresh Auth catalog lookup under the local provisioning lock.
export function provisioningStep(row,record){
  if(!row.operation || !['planned','creating','created'].includes(row.state)) throw Error('Invalid provisioning state.')
  if(record && (record.email!==row.email || record.operation!==row.operation || (row.id && row.id!==record.id)))
    throw Error('Reserved Auth identity conflicts with the private manifest.')
  if(row.state==='created'){
    if(!record || !row.id)throw Error('Previously created identity missing.')
    return 'verify'
  }
  return record?'recover':'create'
}
