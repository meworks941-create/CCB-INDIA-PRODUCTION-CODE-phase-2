$ErrorActionPreference='Stop'
$dest='docs/ccb-engineering/F01-feature-completion'
New-Item -ItemType Directory -Force -Path $dest | Out-Null
$map=Import-Csv -Encoding utf8 '../DA00-DATABASE-EXTRACTION/01-MASTER-FUNCTIONALITY-DATA-MAP.csv'
$coverage=Import-Csv -Encoding utf8 'docs/ccb-engineering/P02-identity-provisioning/workspace-coverage.csv'
$extra=@{'FUN-001'='P09';'FUN-013'='E09';'FUN-032'='E10';'FUN-039'='E12';'FUN-042'='C01';'FUN-043'='B07';'FUN-044'='C14';'FUN-045'='C14';'FUN-050'='C13';'FUN-051'='C14'}
$checks=@(
'Overview periods and stale input','Growth comparison gaps','Private audience countries','Content filters and denominator','Persist schedule defaults','Goal edits and status','Experiment revisions and assignment','Draft recovery and organization','Discovery filtering','Stage history and withdrawal','Remove pricing recommendations','Save and retrieve exact quotations','Separate obligations and collections','Exact expenses and net amount','Verified completion provenance','Draft versus publication','Persist comparable targets','Current disclosure on print','Read watermark and source','Private reusable negotiation text','Reset directory filters','Explain cold start','Reset comparison and lists','No private score inference','Campaign lifecycle guards','Stale selections and invitations','Allocation versus accepted work','Insufficient forecast evidence','Fulfillment evidence and export','Relationship history per creator','Overlapping commitments','Financial periods and filters','Release gate','Release gate','Report window and saved objective','Prioritized actions','Contract history only','Approval versus publication','Keyboard dismissal and focus','Profile and session recovery','Trace storage boundaries','Units and missing values','Cancel unsaved changes','Recipient reauthorization','Unpublish visibility','Scoped print export','Hydration size','No unauthorized telemetry','Bilateral dated amendment','Private conflict reasons','Selection and disclosure',
'Save and revisit opportunity','Reschedule and dismiss','Track repeated findings','Reviewer scope','Confirm disconnect and block','Copy search retry and read positions','Double blind status','Evidence isolation','Preview revocation','Plan explanations','Cancellation status','Agent professional network','Payment evidence','Independent approval and queue','Preferences and pagination','No unauthorized AI execution','Denominator and period','Quality evidence','7 14 30 day eligibility','Shared dated dashboard','Objective resets')
if($map.Count -ne 72 -or $checks.Count -ne 72){throw 'Unexpected map'}
$i=0
$rows=foreach($item in $map){
 $id=$item.ID
 $key=if($extra[$id]){$extra[$id]}else{$id}
 $m=$coverage | Where-Object {$_.'Original ID' -like "*$key*"} | Select-Object -First 1
 $defer=$id -in 'FUN-033','FUN-034'
 [pscustomobject]@{ID=$id;Name=$item.Name;Participants=if($m){$m.Participants}else{$item.'Participant context'};Route=if($m){$m.'Authenticated route (root uses verified workspace)'}else{$item.'Registry pages or historical area'};Component=if($m){$m.'Shared component or rendering path'}else{$item.'Historical files'};Service=$item.'Service group';Intended=$item.'Historical label';Observed=if($m){$m.'Frontend availability'}else{'Cross-cutting review'};Gap=$m.'Remaining phase';Decision=$checks[$i++];Persistence=$m.'Database integration';Authorization=$item.Access;Correction='Pending inspection';Desktop='Pending';Mobile='Pending';Evidence='Historical only';External='';Status=if($defer){'Deferred'}elseif($id -eq 'FUN-011'){'Removed recommendation'}else{'Review'}}
}
if(-not (Test-Path "$dest/register.csv")){$rows | Export-Csv "$dest/register.csv" -Encoding utf8 -NoTypeInformation}
$files=Get-ChildItem docs/ccb-engineering,docs/ccb-complete-audit,database/increments -File -Recurse | Where-Object {$_.Extension -in '.md','.sql' -and $_.FullName -notmatch 'F01-feature'}
$index=foreach($file in $files){
 $lines=Get-Content -Encoding UTF8 -LiteralPath $file.FullName
 [pscustomobject]@{File=(Resolve-Path -Relative $file.FullName);Sections=(($lines | Where-Object {$_ -match '^## '} | Select-Object -First 12) -join ' / ');Limits=(($lines | Where-Object {$_ -match 'pending|partial|unverified|outstanding|deferred'} | Select-Object -First 2) -join ' ')}
}
$index | Export-Csv "$dest/source-index.csv" -Encoding utf8 -NoTypeInformation
$controls=foreach($file in Get-ChildItem components,app -Filter '*.tsx' -Recurse){
 $line=0
 foreach($body in Get-Content -Encoding utf8 -LiteralPath $file.FullName){
  $line++
  foreach($tag in [regex]::Matches($body,'<(button|Button|a|input|textarea|select|form|dialog|summary|WorkspaceTabs|Dialog)\b[^>]{0,190}>[^<]{0,80}')){
   [pscustomobject]@{File=(Resolve-Path -Relative $file.FullName);Line=$line;Kind=$tag.Groups[1].Value;Source=$tag.Value}
  }
 }
}
$controls | Export-Csv "$dest/control-index.csv" -Encoding utf8 -NoTypeInformation
Write-Output "Rows $($rows.Count), sources $($index.Count), controls $($controls.Count)"

