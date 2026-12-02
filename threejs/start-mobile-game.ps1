$ErrorActionPreference = 'Stop'
$serverPort = 8766
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$listener = Get-NetTCPConnection -LocalPort $serverPort -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $listener) {
    $pythonPath = (Get-Command python -ErrorAction Stop).Source
    Start-Process -FilePath $pythonPath -ArgumentList @('-m', 'http.server', "$serverPort", '--bind', '0.0.0.0') -WorkingDirectory $projectRoot -WindowStyle Hidden
    Start-Sleep -Milliseconds 900
}
$localAddress = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notmatch '^(127|169\.254)\.' -and $_.InterfaceAlias -match 'Wi-Fi|Wireless|Беспровод' } |
    Select-Object -First 1 -ExpandProperty IPAddress
if (-not $localAddress) {
    $localAddress = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object { $_.IPAddress -notmatch '^(127|169\.254)\.' } |
        Select-Object -First 1 -ExpandProperty IPAddress
}
if (-not $localAddress) { throw 'Не удалось найти локальный IPv4 адрес компьютера.' }
Write-Host "Откройте на телефоне (та же Wi-Fi сеть): http://${localAddress}:$serverPort/"
Start-Process "http://127.0.0.1:$serverPort/"
