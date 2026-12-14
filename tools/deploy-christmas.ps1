param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = Split-Path $PSScriptRoot -Parent
$mc = Join-Path $env:USERPROFILE 'AppData\Local\Packages\Microsoft.MinecraftEducationEdition_8wekyb3d8bbwe\LocalState\games\com.mojang'
$work = Join-Path $env:TEMP ('christmas-' + [guid]::NewGuid())
$plans = foreach ($kind in 'behavior','resource') {
    $suffix = $kind.Substring(0,1) + 'p'
    $source = Join-Path $work $kind
    $target = Join-Path $mc "development_$($kind)_packs\christmas_mission"
    [IO.Compression.ZipFile]::ExtractToDirectory((Join-Path $root "dist\packages\christmas_mission_$suffix.mcpack"),$source)
    $uuid = (Get-Content "$source\manifest.json" -Raw | ConvertFrom-Json).header.uuid
    if (!$uuid -or $uuid -ne (Get-Content "$target\manifest.json" -Raw | ConvertFrom-Json).header.uuid) { throw "UUID mismatch: $kind" }
    [pscustomobject]@{Kind=$kind; Source=$source; Target=$target}
}
if ($CheckOnly) { Write-Output 'Both UUIDs verified'; return }
$backup = Join-Path $root ('backups\christmas-' + (Get-Date -Format yyyyMMdd-HHmmss))
New-Item -ItemType Directory -Path $backup | Out-Null
foreach ($plan in $plans) {
    Copy-Item -LiteralPath $plan.Target -Destination (Join-Path $backup $plan.Kind) -Recurse
}
Write-Output "Backup: $backup"
foreach ($plan in $plans) {
    Copy-Item (Join-Path $plan.Source '*') -Destination $plan.Target -Recurse -Force
    foreach ($file in Get-ChildItem $plan.Source -File -Recurse) {
        $dest = $plan.Target + $file.FullName.Substring($plan.Source.Length)
        if ((Get-FileHash $file.FullName).Hash -ne (Get-FileHash $dest).Hash) { throw "Check failed: $dest" }
    }
    Write-Output "Updated and verified: $($plan.Kind)"
}
