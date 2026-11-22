# Publishes weekly posts to Facebook Page + Instagram via the Meta Graph API.
# Usage:
#   powershell -NoProfile -File publish-meta.ps1 -Check                      # verifies tokens/IDs, posts nothing
#   powershell -NoProfile -File publish-meta.ps1 -SpecPath <spec.json> -DryRun   # shows what it would do
#   powershell -NoProfile -File publish-meta.ps1 -SpecPath <spec.json>        # PUBLISHES for real
# Config (secrets, never commit): meta-config.json next to this script, see SETUP-META-API.md.
# Spec: same shape as spec.json: { "clients": [ { "name","image","postText","firstComment","hashtags" } ] }
param([string]$SpecPath,[string]$ConfigPath="$PSScriptRoot\meta-config.json",[switch]$DryRun,[switch]$Check)
$ErrorActionPreference='Stop'
$G='https://graph.facebook.com/v21.0'
$cfg=Get-Content $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
# Config is just: { "systemUserToken": "..." }. Pages, page tokens and Instagram IDs are discovered from it.
$pageKeys=@{ "Alex's Cords and Bundles"="Alex's Cords"; "Castle Coordinating & Event Planning"="Castle Wedding"; "Dilger L.L.C."="Dilger.LLC" }
$rawPages=& curl.exe -s "$G/me/accounts?fields=id,name,access_token,instagram_business_account&limit=100&access_token=$($cfg.systemUserToken)" | ConvertFrom-Json
if($rawPages.error){ throw "Meta API error listing pages: $($rawPages.error.message)" }
$cfg=[pscustomobject]@{ clients=@( $pageKeys.GetEnumerator() | % {
  $k=$_.Value; $p=$rawPages.data | ? { $_.name -like "*$k*" } | Select-Object -First 1
  if($p){ [pscustomobject]@{ name=$_.Key; pageId=$p.id; pageToken=$p.access_token; igUserId=$p.instagram_business_account.id } } else { Write-Warning "Page for '$($_.Key)' not found"; $null } } | ? { $_ } ) }
$tmpDir=Join-Path $env:TEMP 'meta-post'; New-Item -ItemType Directory -Force $tmpDir | Out-Null

function TextFile($s){ $p=Join-Path $tmpDir ([guid]::NewGuid().ToString()+'.txt'); [IO.File]::WriteAllText($p,[string]$s,(New-Object Text.UTF8Encoding $false)); $p }
function Call($method,$path,[hashtable]$fields,$token,$file){
  $a=@('-s','-X',$method,"$G/$path"); $tmp=@()
  foreach($k in $fields.Keys){ $t=TextFile $fields[$k]; $tmp+=$t; $a+=@('-F',"$k=<$t") }
  $at=TextFile $token; $tmp+=$at; $a+=@('-F',"access_token=<$at")
  if($file){ $a+=@('-F',"source=@$file") }
  $raw=& curl.exe @a; $tmp | Remove-Item -Force -ErrorAction SilentlyContinue
  $j=$raw | ConvertFrom-Json
  if($j.error){ throw "Meta API error on $path : $($j.error.message)" }
  $j }
function Get($path,$token){ $raw=& curl.exe -s "$G/$path&access_token=$token"; $j=$raw|ConvertFrom-Json; if($j.error){throw "Meta API error on $path : $($j.error.message)"}; $j }

if($Check){
  foreach($c in $cfg.clients){
    $p=Get "$($c.pageId)?fields=name" $c.pageToken
    $i=Get "$($c.igUserId)?fields=username" $c.pageToken
    "OK  $($c.name): Facebook Page '$($p.name)', Instagram '@$($i.username)'" }
  return }

$spec=Get-Content $SpecPath -Raw -Encoding UTF8 | ConvertFrom-Json
foreach($s in $spec.clients){
  # "postAs" lets an entry publish from a different account (e.g. Dilger spotlight posts about other clients)
  $who=if($s.postAs){$s.postAs}else{$s.name}
  $c=$cfg.clients | ? { $_.name -eq $who }
  if(-not $c){ throw "No config entry for '$($s.name)' in meta-config.json" }
  if(-not (Test-Path $s.image)){ throw "Image not found: $($s.image)" }
  "== $($s.name)"
  if($DryRun){ "  [dry run] would post $($s.image) to Facebook page $($c.pageId) and Instagram $($c.igUserId)"; "  caption: $($s.postText)"; "  first comment: $($s.firstComment) $($s.hashtags)"; continue }
  # 1) Facebook photo post
  $fb=Call POST "$($c.pageId)/photos" @{message=$s.postText;published='true'} $c.pageToken $s.image
  $fbPostId=if($fb.post_id){$fb.post_id}else{$fb.id}
  "  Facebook posted: $fbPostId"
  $null=Call POST "$fbPostId/comments" @{message=$s.firstComment} $c.pageToken $null
  "  Facebook first comment added"
  # Like our own Facebook post as the Page (Instagram's API has no like endpoint)
  try { $null=Call POST "$fbPostId/likes" @{} $c.pageToken $null; "  Facebook post liked" } catch { Write-Warning "  Could not like the Facebook post: $($_.Exception.Message)" }
  # 2) Instagram: needs a public image URL; reuse the one Facebook just hosted
  $img=(Get "$($fb.id)?fields=images" $c.pageToken).images[0].source
  $cont=Call POST "$($c.igUserId)/media" @{image_url=$img;caption=$s.postText} $c.pageToken $null
  for($n=0;$n -lt 20;$n++){ $st=(Get "$($cont.id)?fields=status_code" $c.pageToken).status_code; if($st -eq 'FINISHED'){break}; if($st -eq 'ERROR'){throw 'Instagram media processing failed'}; Start-Sleep 3 }
  $pub=Call POST "$($c.igUserId)/media_publish" @{creation_id=$cont.id} $c.pageToken $null
  "  Instagram posted: $($pub.id)"
  $null=Call POST "$($pub.id)/comments" @{message=("$($s.firstComment)`n`n$($s.hashtags)")} $c.pageToken $null
  "  Instagram first comment added"
}
