# Backup / restore the IndexedDB folder that stores the picked-folder credential
# for the poe2-trees local pages (file:// origin, Chrome DebugProfile).
# Usage:
#   powershell -ExecutionPolicy Bypass -File cred-backup.ps1 backup
#   powershell -ExecutionPolicy Bypass -File cred-backup.ps1 restore
# Note: restore ONLY while Chrome is fully closed, otherwise the leveldb may corrupt.

$src = "$env:LOCALAPPDATA\Google\Chrome\DebugProfile\Default\IndexedDB\file__0.indexeddb.leveldb"
$dst = "D:\agent-workspace\002-tools\poe2-trees\_cred-backup\file__0.indexeddb.leveldb"

if ($args.Count -lt 1) { Write-Host "usage: cred-backup.ps1 backup|restore"; exit 1 }
$mode = $args[0]

if ($mode -eq "backup") {
  if (-not (Test-Path $src)) { Write-Host "SOURCE NOT FOUND: $src"; exit 1 }
  if (Test-Path $dst) { Remove-Item -Path $dst -Recurse -Force }
  robocopy $src $dst /E /NFL /NDL /NJH /NJS | Out-Null
  if ($LASTEXITCODE -ge 8) { Write-Host "ROBOCOPY FAILED (code $LASTEXITCODE)"; exit 1 }
  Write-Host "BACKUP OK -> $dst"
} elseif ($mode -eq "restore") {
  $p = Get-Process chrome -ErrorAction SilentlyContinue
  if ($p) { Write-Host "CHROME IS RUNNING - close Chrome first, then restore again."; exit 1 }
  if (-not (Test-Path $dst)) { Write-Host "NO BACKUP FOUND: $dst"; exit 1 }
  New-Item -ItemType Directory -Force -Path $src | Out-Null
  robocopy $dst $src /E /NFL /NDL /NJH /NJS | Out-Null
  if ($LASTEXITCODE -ge 8) { Write-Host "ROBOCOPY FAILED (code $LASTEXITCODE)"; exit 1 }
  Write-Host "RESTORE OK -> $src  (start Chrome, open the page, one-click confirm)"
} else {
  Write-Host "unknown mode: $mode"
  exit 1
}
