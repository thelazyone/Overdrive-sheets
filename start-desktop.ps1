param([switch]$Build)
$ErrorActionPreference = 'Stop'
$webDirectory = Join-Path $PSScriptRoot 'web'
Push-Location $webDirectory
try {
    if ($Build -or -not (Test-Path -LiteralPath 'dist/desktop/index.html')) {
        & node electron/build.mjs
        if ($LASTEXITCODE -ne 0) { throw 'Desktop build failed.' }
    }
    & node node_modules/electron/cli.js .
} finally {
    Pop-Location
}
