import {analyze} from './analysis'
import type {Spec,Offer,Objective} from './model'

type Request={spec:Spec;offers:Offer[];objective:Objective}
self.onmessage=({data}:MessageEvent<Request>)=>{
  self.postMessage(analyze(data.spec,data.offers,data.objective))
}
