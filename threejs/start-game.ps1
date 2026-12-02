$ErrorActionPreference = 'Stop'
$port = 8765
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $listener) {
    $python = (Get-Command python -ErrorAction Stop).Source
    Start-Process -FilePath $python -ArgumentList @('-m', 'http.server', "$port", '--bind', '127.0.0.1') -WorkingDirectory $projectRoot -WindowStyle Hidden
    Start-Sleep -Milliseconds 700
}
Start-Process "http://127.0.0.1:$port/"
