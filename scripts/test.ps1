# Run from test.cmd in a separate process, without reading IntelliJ credentials.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$failed = @()
$container = $null

function Test-EngineReady {
    $ErrorActionPreference = 'Continue'
    docker info --format '{{.ServerVersion}}' *> $null
    return $LASTEXITCODE -eq 0
}

try {
    Set-Location -LiteralPath (Join-Path $root 'Frontend')
    if (!(Test-Path -LiteralPath 'node_modules/.bin/vite.cmd')) {
        npm.cmd ci
        if ($LASTEXITCODE) { throw 'npm ci failed' }
    }
    npm.cmd test
    if ($LASTEXITCODE) { $failed += 'Frontend tests' }
    npm.cmd run lint
    if ($LASTEXITCODE) { $failed += 'Lint' }
    npm.cmd run build
    if ($LASTEXITCODE) { $failed += 'Build' }

    Set-Location -LiteralPath (Join-Path $root 'Backend')
    if (!(Test-EngineReady)) {
        docker desktop start
        if ($LASTEXITCODE -or !(Test-EngineReady)) { throw 'Docker Desktop is unavailable' }
    }
    $env:POSTGRES_PASSWORD = [guid]::NewGuid().ToString('N')
    $container = docker run -d --rm -p 127.0.0.1::5432 -e POSTGRES_PASSWORD -e POSTGRES_DB=qa postgres:16-alpine
    if ($LASTEXITCODE -or $container -notmatch '^[a-f0-9]{64}$') { throw 'Cannot create the isolated QA database' }
    $binding = docker port $container 5432/tcp
    if ($LASTEXITCODE -or $binding -notmatch '^127\.0\.0\.1:(\d+)$') { throw 'Cannot identify QA database port' }
    $env:SPRING_DATASOURCE_URL = 'jdbc:postgresql://127.0.0.1:' + $Matches[1] + '/qa'
    $env:SPRING_DATASOURCE_USERNAME = 'postgres'
    $env:SPRING_DATASOURCE_PASSWORD = $env:POSTGRES_PASSWORD
    $env:MAIL_USERNAME = 'qa@example.invalid'
    $env:MAIL_PASSWORD = 'fixture'
    $env:PAYOS_ENABLED = 'false'
    $env:MOMO_ENABLED = 'false'
    $env:PAYMENT_RECONCILIATION_ENABLED = 'false'
    $env:SPRING_JPA_SHOW_SQL = 'false'
    $env:SPRING_RABBITMQ_LISTENER_SIMPLE_AUTO_STARTUP = 'false'
    $deadline = (Get-Date).AddSeconds(60)
    do {
        docker exec $container pg_isready -q -h 127.0.0.1 -U postgres -d qa
        if (!$LASTEXITCODE) { break }
        if ((Get-Date) -gt $deadline) { throw 'QA database startup timeout' }
        Start-Sleep -Seconds 1
    } while ($true)
    .\mvnw.cmd test
    if ($LASTEXITCODE) { $failed += 'Backend tests' }
} finally {
    if ($container -and $container -match '^[a-f0-9]{64}$') {
        docker stop $container | Out-Null
        if ($LASTEXITCODE) { $failed += 'QA database cleanup' }
    }
}
if ($failed.Count) { throw ('Failed checks: ' + ($failed -join ', ')) }
Write-Host 'PASS - Frontend tests, lint, build and Backend tests' -ForegroundColor Green
