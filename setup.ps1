<#
.SYNOPSIS
  Writes .env with random secrets (once), then builds and starts Memento. Windows version of setup.sh.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File setup.ps1

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File setup.ps1 -Url https://notes.example.com -Port 3000
#>
param(
  [string]$Url = '',
  [int]$Port = 3000
)

$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot

function Stop-Setup([string]$Message) {
  Write-Host $Message -ForegroundColor Red
  exit 1
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Stop-Setup 'Docker is required. Install Docker Desktop: https://docs.docker.com/desktop/setup/install/windows-install/'
}

# Native commands do not throw: read their exit code.
$ErrorActionPreference = 'Continue'
docker compose version *> $null
if ($LASTEXITCODE -ne 0) { Stop-Setup 'Docker Compose v2 is required.' }
docker info *> $null
if ($LASTEXITCODE -ne 0) { Stop-Setup 'Docker is not running. Start Docker Desktop, wait until it is ready, then run this script again.' }
$ErrorActionPreference = 'Stop'

function New-Secret {
  $bytes = New-Object byte[] 32
  $generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $generator.GetBytes($bytes)
  $generator.Dispose()
  -join ($bytes | ForEach-Object { $_.ToString('x2') })
}

$envFile = Join-Path $PSScriptRoot '.env'

if (Test-Path $envFile) {
  Write-Host '.env already exists: keeping it.'
}
else {
  if (-not $Url) { $Url = "http://localhost:$Port" }
  $Url = $Url.TrimEnd('/')

  $values = @{
    NEXTAUTH_URL          = $Url
    APP_PORT              = $Port
    POSTGRES_PASSWORD     = New-Secret
    NEXTAUTH_SECRET       = New-Secret
    MASTER_ENCRYPTION_KEY = New-Secret
    CRON_SECRET           = New-Secret
  }

  $utf8 = New-Object System.Text.UTF8Encoding($false)
  $lines = [System.IO.File]::ReadAllLines((Join-Path $PSScriptRoot '.env.example'), $utf8) | ForEach-Object {
    if ($_ -match '^([A-Z_]+)=' -and $values.ContainsKey($Matches[1])) { "$($Matches[1])=$($values[$Matches[1]])" }
    else { $_ }
  }

  # UTF-8 without a byte order mark, and LF line endings: Docker Compose reads the file as is.
  [System.IO.File]::WriteAllText($envFile, (($lines -join "`n") + "`n"), $utf8)
  Write-Host ".env written for $Url"
}

$ErrorActionPreference = 'Continue'
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { Stop-Setup 'Memento could not start. Read the messages above.' }

$address = ((Get-Content $envFile) -match '^NEXTAUTH_URL=') -replace '^NEXTAUTH_URL=', ''
Write-Host ''
Write-Host "Memento starts in a minute or two at $address"
Write-Host 'Open it and create your account: the first account is the administrator.'
