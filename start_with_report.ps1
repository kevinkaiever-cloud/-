# 奇门遁甲支付校验码系统启动脚本 (PowerShell)

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "奇门遁甲支付校验码系统启动脚本" -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# 检查Node.js
try {
    $nodeVersion = node --version
    Write-Host "✅ Node.js 版本: $nodeVersion" -ForegroundColor Green
} catch {
    Write-Host "❌ 错误: 未安装Node.js或版本过低" -ForegroundColor Red
    Write-Host "请安装Node.js 18或更高版本" -ForegroundColor Yellow
    Read-Host "按回车退出"
    exit 1
}

# 检查依赖
if (-not (Test-Path "node_modules")) {
    Write-Host "📦 安装依赖..." -ForegroundColor Cyan
    npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "❌ 依赖安装失败" -ForegroundColor Red
        Read-Host "按回车退出"
        exit 1
    }
}

# 检查环境变量
if (-not (Test-Path ".env")) {
    Write-Host "⚠️  警告: 未找到.env文件" -ForegroundColor Yellow
    Write-Host "正在从.env.example创建..." -ForegroundColor Cyan
    Copy-Item ".env.example" ".env" -ErrorAction SilentlyContinue
    Write-Host "✅ 已创建.env文件，请编辑配置" -ForegroundColor Green
}

# 创建数据目录
if (-not (Test-Path "data")) {
    New-Item -ItemType Directory -Path "data" -Force | Out-Null
    Write-Host "📁 已创建数据目录" -ForegroundColor Green
}

# 显示配置信息
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "系统配置信息:" -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Cyan

if (Test-Path ".env") {
    $envContent = Get-Content ".env" -First 10
    foreach ($line in $envContent) {
        if ($line -match "^(PORT|DEEPSEEK_API_KEY|PAID_SECRET)=") {
            $key = $line.Split('=')[0]
            $value = $line.Split('=')[1]
            if ($key -eq "DEEPSEEK_API_KEY" -or $key -eq "PAID_SECRET") {
                $value = "***" + $value.Substring($value.Length - 4)
            }
            Write-Host "  $key`: $value" -ForegroundColor Gray
        }
    }
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "访问地址:" -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "主网站:      http://localhost:3001" -ForegroundColor Green
Write-Host "管理后台:    http://localhost:3001/admin-new.html" -ForegroundColor Green
Write-Host "系统状态:    http://localhost:3001/api/health" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "📊 自动汇报系统已启用 (每3分钟)" -ForegroundColor Cyan
Write-Host "📝 查看控制台输出获取详细状态" -ForegroundColor Cyan
Write-Host ""
Write-Host "按 Ctrl+C 停止服务" -ForegroundColor Yellow
Write-Host ""

# 启动服务器
Write-Host "🚀 启动服务器..." -ForegroundColor Green
node server.js

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ 服务器启动失败" -ForegroundColor Red
    Read-Host "按回车退出"
    exit 1
}