const ts=require('typescript')
module.exports=function(source){
 if(this.resourcePath.endsWith('.css'))return 'export default {}'
 return ts.transpileModule(source,{fileName:this.resourcePath,compilerOptions:{
  module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022
 }}).outputText
}
