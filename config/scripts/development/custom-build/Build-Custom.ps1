param(
    [ValidateSet('web', 'windows')][string]$Target = 'web',
    [switch]$InstallDependencies,
    [switch]$SkipRendererBuild,
    [switch]$SkipPrepare
)

$ErrorActionPreference = 'Stop'
$taskRepo = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..\..'))
$taskTools = Join-Path $taskRepo '.cache\custom-tooling'
$taskPnpm = Join-Path $taskTools 'node_modules\@pnpm\exe.win32-x64\pnpm.exe'
$taskSavedEnvironment = @{}
foreach ($taskKey in @('Path', 'ORCA_BACKGROUND_LAUNCH', 'ORCA_PNPM_GLOBAL_VIRTUAL_STORE', 'ORCA_ELECTRON_VITE_TARGET', 'ORCA_WINDOWS_SIGNING_PROVIDER')) {
    $taskSavedEnvironment[$taskKey] = [Environment]::GetEnvironmentVariable($taskKey, 'Process')
}

function Invoke-CustomCommand {
    param([string]$Executable, [string[]]$Arguments)
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw ('Command failed: ' + $Executable + ' (exit ' + $LASTEXITCODE + ')') }
}

Push-Location -LiteralPath $taskRepo
try {
    $env:ORCA_BACKGROUND_LAUNCH = '1'
    $env:ORCA_PNPM_GLOBAL_VIRTUAL_STORE = '0'
    if (-not (Test-Path -LiteralPath $taskPnpm)) {
        New-Item -ItemType Directory -Path $taskTools -Force | Out-Null
        $taskManifest = Get-Content -LiteralPath 'package.json' -Raw -Encoding UTF8 | ConvertFrom-Json
        $taskPnpmVersion = ($taskManifest.packageManager -replace '^pnpm@', '') -replace '\+.*$', ''
        Invoke-CustomCommand 'npm.cmd' @('install', '--prefix', $taskTools, '--no-package-lock', '--ignore-scripts', '--no-audit', '--no-fund', ('pnpm@' + $taskPnpmVersion))
    }
    $env:Path = (Split-Path -Parent $taskPnpm) + ';' + $env:Path
    if ($InstallDependencies -or -not (Test-Path -LiteralPath 'node_modules\vite\package.json')) {
        Invoke-CustomCommand $taskPnpm @('install', '--frozen-lockfile', '--ignore-scripts', '--store-dir', (Join-Path $taskRepo '.cache\custom-pnpm-store'))
        Invoke-CustomCommand $taskPnpm @('rebuild', 'bun')
    }
    if ($Target -eq 'web') {
        Invoke-CustomCommand $taskPnpm @('run', 'build:web')
        Write-Output ('Web output: ' + (Join-Path $taskRepo 'out\web'))
    }
    else {
        $env:ORCA_WINDOWS_SIGNING_PROVIDER = 'unsigned'
        if (-not $SkipRendererBuild) {
            Invoke-CustomCommand $taskPnpm @('run', 'build:packages')
            $env:ORCA_ELECTRON_VITE_TARGET = 'renderer'
            Invoke-CustomCommand 'node' @('config/scripts/desktop-build/execution/run-electron-vite-build.mjs', '--config', 'config/electron-vite-target.config.cts', '--ignoreConfigWarning')
        }
        if (-not $SkipPrepare) {
            Invoke-CustomCommand 'node' @((Join-Path $PSScriptRoot 'prepare-windows-runtime.mjs'))
        }
        Invoke-CustomCommand 'node' @('node_modules/electron-builder/cli.js', '--config', 'config/electron-builder.config.cjs', '--win', 'nsis', '--x64', '--prepackaged', (Join-Path $taskRepo 'dist/custom-windows/Orca-custom-win-x64'), '--publish', 'never', '--config.directories.output=dist/custom-windows/installer', '--config.nsis.artifactName=Orca-1.4.312-custom-setup.exe', '--config.compression=normal')
        Write-Output ('Installer output: ' + (Join-Path $taskRepo 'dist\custom-windows\installer'))
    }
}
finally {
    foreach ($taskKey in $taskSavedEnvironment.Keys) {
        [Environment]::SetEnvironmentVariable($taskKey, $taskSavedEnvironment[$taskKey], 'Process')
    }
    Pop-Location
}
