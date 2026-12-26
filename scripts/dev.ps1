param([switch]$Check)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$backend = Join-Path $root 'Backend'
$frontend = Join-Path $root 'Frontend'
$api = 'http://localhost:5000/api/categories'
$site = 'http://localhost:5173'

function Test-DockerReady {
    $ErrorActionPreference = 'Continue'
    docker info --format '{{.ServerVersion}}' *> $null
    return $LASTEXITCODE -eq 0
}

function Start-Infrastructure {
    if (!(Test-DockerReady)) {
        Write-Host 'Đang mở Docker Desktop...'
        docker desktop start --detach
        if ($LASTEXITCODE) { throw 'Không mở được Docker Desktop. Hãy kiểm tra Docker Desktop trên Windows.' }
        $deadline = (Get-Date).AddMinutes(3)
        while (!(Test-DockerReady)) {
            if ((Get-Date) -gt $deadline) { throw 'Docker chưa sẵn sàng sau 3 phút.' }
            Start-Sleep 2
        }
    }

    docker compose up -d --no-recreate
    if ($LASTEXITCODE) { throw 'Docker Compose gặp lỗi. Kiểm tra các cổng 5432, 6379, 5672 và 15672.' }

    $deadline = (Get-Date).AddMinutes(2)
    do {
        # Check inside each container, not just whether Docker has bound its port.
        docker exec ecommerce_postgres sh -c 'pg_isready -q -h 127.0.0.1 -U $POSTGRES_USER -d $POSTGRES_DB'
        if (!$LASTEXITCODE -and (docker exec ecommerce_redis redis-cli ping) -eq 'PONG') {
            docker exec ecommerce_rabbitmq sh -c 'rabbitmq-diagnostics -q check_port_connectivity --timeout 5 >/dev/null 2>&1'
            if (!$LASTEXITCODE) { return }
        }
        Start-Sleep 2
    } while ((Get-Date) -lt $deadline)
    throw 'Dịch vụ Docker chưa sẵn sàng. Xem log bằng docker compose logs --tail 30.'
}

function New-BackendStartInfo {
    $info = [System.Diagnostics.ProcessStartInfo]::new()
    $info.WorkingDirectory = $backend
    $info.UseShellExecute = $false
    $info.FileName = $env:ComSpec
    $info.Arguments = '/d /c mvnw.cmd -q spring-boot:run'

    # Only pass known application settings to Maven. Shell overrides take priority.
    $settings = Join-Path $backend '.idea\workspace.xml'
    if (Test-Path -LiteralPath $settings) {
        try {
            $xml = [System.Xml.XmlDocument]::new()
            $xml.XmlResolver = $null
            $xml.Load($settings)
        } catch {
            throw 'Không đọc được cấu hình IntelliJ. Hãy lưu cấu hình BackendApplication và thử lại.'
        }
        $path = '//configuration[@name="BackendApplication" and @type="SpringBootApplicationConfigurationType"]/envs/env'
        foreach ($entry in $xml.SelectNodes($path)) {
            $name = $entry.GetAttribute('name')
            if ($name -match '^(FRONTEND_URL|MAIL_(USERNAME|PASSWORD)|GEMINI_(API_KEY|MODEL)|MOMO_[A-Z_]+|PAYOS_[A-Z_]+|PAYMENT_RECONCILIATION_ENABLED)$' -and
                !$info.EnvironmentVariables[$name]) {
                $info.EnvironmentVariables[$name] = $entry.GetAttribute('value')
            }
        }
    }
    foreach ($key in 'MAIL_USERNAME', 'MAIL_PASSWORD') {
        if (!$info.EnvironmentVariables[$key]) {
            throw "Thiếu $key. Hãy đặt biến trong IntelliJ > BackendApplication > Environment variables hoặc trong PowerShell."
        }
    }
    return $info
}

function Wait-WebApp($process, $url, $seconds) {
    $deadline = (Get-Date).AddSeconds($seconds)
    do {
        if ($process.HasExited) { throw "Tiến trình chạy $url đã dừng. Xem lỗi ở trên." }
        try {
            $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3
            if ($response.StatusCode -eq 200) { return }
        } catch {
            # Spring Boot and Vite may still be starting.
        }
        Start-Sleep 1
    } while ((Get-Date) -lt $deadline)
    throw "Quá thời gian chờ $url. Xem log ở trên rồi chạy lại."
}

function Stop-DevProcess($process) {
    if ($process -and !$process.HasExited) {
        # Stop only this run's tree (including Maven's forked Spring JVM).
        taskkill.exe /PID $process.Id /T /F | Out-Null
    }
}

try {
    foreach ($command in 'docker.exe','java.exe','javac.exe','node.exe','npm.cmd') {
        if (!(Get-Command $command -ErrorAction SilentlyContinue)) { throw "Không tìm thấy $command trong PATH." }
    }
    foreach ($port in 5000,5173) {
        if ($port -in [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port) {
            throw "Cổng $port đang được dùng. Hãy dừng phiên chạy cũ trước."
        }
    }
    $beInfo = New-BackendStartInfo
    Write-Host '[1/4] Chuẩn bị Frontend...'
    if (!(Test-Path "$frontend\node_modules\.bin\vite.cmd")) {
        npm.cmd --prefix "$frontend" ci
        if ($LASTEXITCODE) { throw 'Cài thư viện Frontend thất bại.' }
    }

    Write-Host '[2/4] Khởi động PostgreSQL, Redis và RabbitMQ...'
    Start-Infrastructure

    Write-Host '[3/4] Khởi động Spring Boot...'
    $be = [System.Diagnostics.Process]::Start($beInfo)
    Wait-WebApp $be $api 300

    Write-Host '[4/4] Khởi động Vite...'
    $feInfo = [System.Diagnostics.ProcessStartInfo]::new()
    $feInfo.WorkingDirectory = $frontend
    $feInfo.UseShellExecute = $false
    $feInfo.FileName = 'node.exe'
    $feInfo.Arguments = 'node_modules/vite/bin/vite.js --port 5173 --strictPort --clearScreen false'
    $fe = [System.Diagnostics.Process]::Start($feInfo)
    Wait-WebApp $fe $site 60

    Write-Host "Zentro Store đã sẵn sàng tại $site | API http://localhost:5000/api" -ForegroundColor Green
    if (!$Check) {
        foreach ($adapter in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
            if ($adapter.OperationalStatus -ne 'Up' -or $adapter.NetworkInterfaceType -ne 'Wireless80211') { continue }
            foreach ($ip in $adapter.GetIPProperties().UnicastAddresses) {
                if ($ip.Address.AddressFamily -eq 'InterNetwork') {
                    Write-Host "Link cùng Wi-Fi: http://$($ip.Address):5173/" -ForegroundColor Cyan
                }
            }
        }
        Write-Host 'Nhấn Ctrl+C để dừng FE và BE. Các dịch vụ Docker vẫn chạy.'
        while (!$be.HasExited -and !$fe.HasExited) { Start-Sleep 1 }
        throw 'FE hoặc BE đã dừng. Kiểm tra log phía trên.'
    }
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
} finally {
    Stop-DevProcess $fe
    Stop-DevProcess $be
}
