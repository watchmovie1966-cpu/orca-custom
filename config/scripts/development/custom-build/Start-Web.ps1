param([ValidateRange(1, 65535)][int]$Port = 6778)

$ErrorActionPreference = 'Stop'
$taskRepo = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..\..'))
if (-not (Test-Path -LiteralPath (Join-Path $taskRepo 'out\web\web-index.html'))) {
    throw 'Build the web client first: config/scripts/development/custom-build/Build-Custom.ps1 -Target web'
}
$taskPreviousBackground = $env:ORCA_BACKGROUND_LAUNCH
Push-Location -LiteralPath $taskRepo
try {
    $env:ORCA_BACKGROUND_LAUNCH = '1'
    Write-Output ('Open http://127.0.0.1:' + $Port + '/web-index.html')
    & node 'node_modules\vite\bin\vite.js' preview --config config/vite.web.config.ts --host 127.0.0.1 --port $Port --strictPort
    if ($LASTEXITCODE -ne 0) { throw 'Starting the built web client failed.' }
}
finally {
    $env:ORCA_BACKGROUND_LAUNCH = $taskPreviousBackground
    Pop-Location
}
