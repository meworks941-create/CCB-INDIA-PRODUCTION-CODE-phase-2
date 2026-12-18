import {developmentConfiguration,policyVersion} from '../lib/entitlements/catalog.ts'
import {validateConfiguration} from '../lib/entitlements/engine.ts'

const commercialRelease=process.argv.includes('--release')
validateConfiguration(developmentConfiguration,commercialRelease)
if(commercialRelease && process.env.NEXT_PUBLIC_CCB_E07_FIXTURE)throw Error('Commercial release cannot include a fixture build.')
console.log(policyVersion+' configuration validated for '+(commercialRelease?'commercial release':'local development'))
