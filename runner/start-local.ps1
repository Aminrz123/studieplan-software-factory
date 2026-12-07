# Resume this installation after Docker Desktop and n8n have started.
param([string]$Container = 'n8n-n8n-1')
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$settings = @('FACTORY_REPO','FACTORY_KEY')
foreach ($name in $settings) {
    $value = docker exec $Container printenv $name
    if ($LASTEXITCODE -or -not $value) { throw "n8n mangler $name." }
    [Environment]::SetEnvironmentVariable($name, $value)
}
$env:FACTORY_BIND = '0.0.0.0'
if (-not $env:GIT_AUTHOR_EMAIL) {
    $account = gh api user | ConvertFrom-Json
    if ($LASTEXITCODE -or -not $account.id) { throw 'Log ind i gh før start.' }
    $env:GIT_AUTHOR_EMAIL = "$($account.id)+$($account.login)@users.noreply.github.com"
    $env:GIT_COMMITTER_EMAIL = $env:GIT_AUTHOR_EMAIL
}
python server.py
