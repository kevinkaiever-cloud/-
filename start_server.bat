@echo off
echo ========================================
echo   奇门遁甲支付校验码系统 - 启动脚本
echo ========================================
echo.

REM 检查Node.js是否安装
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo ❌ 错误: 未找到Node.js，请先安装Node.js
    pause
    exit /b 1
)

REM 检查npm是否安装
where npm >nul 2>nul
if %errorlevel% neq 0 (
    echo ❌ 错误: 未找到npm，请检查Node.js安装
    pause
    exit /b 1
)

REM 检查依赖是否安装
if not exist "node_modules" (
    echo 📦 正在安装依赖...
    call npm install
    if %errorlevel% neq 0 (
        echo ❌ 错误: 依赖安装失败
        pause
        exit /b 1
    )
    echo ✅ 依赖安装完成
)

REM 检查.env文件
if not exist ".env" (
    echo ⚠️  警告: 未找到.env文件，正在创建示例配置...
    copy .env.example .env >nul 2>nul
    if exist ".env.example" (
        echo ✅ 已创建.env文件，请编辑配置
    ) else (
        echo ❌ 错误: 未找到.env.example文件
        pause
        exit /b 1
    )
)

REM 创建数据目录
if not exist "data" (
    mkdir data
    echo 📁 已创建数据目录: data
)

echo.
echo 🚀 正在启动服务器...
echo 📊 支付校验码系统已启用
echo 💾 数据库: data/payments.db
echo.

REM 启动服务器
node server.js

if %errorlevel% neq 0 (
    echo.
    echo ❌ 服务器启动失败
    echo 🔧 可能的原因:
    echo   - 端口被占用 (默认: 3001)
    echo   - .env文件配置错误
    echo   - 依赖包缺失
    echo.
    pause
    exit /b 1
)