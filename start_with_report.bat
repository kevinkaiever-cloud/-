@echo off
echo ========================================
echo 奇门遁甲支付校验码系统启动脚本
echo ========================================
echo.

REM 检查Node.js
node --version >nul 2>&1
if errorlevel 1 (
    echo ❌ 错误: 未安装Node.js或版本过低
    echo 请安装Node.js 18或更高版本
    pause
    exit /b 1
)

REM 检查依赖
if not exist "node_modules" (
    echo 📦 安装依赖...
    npm install
    if errorlevel 1 (
        echo ❌ 依赖安装失败
        pause
        exit /b 1
    )
)

REM 检查环境变量
if not exist ".env" (
    echo ⚠️  警告: 未找到.env文件
    echo 正在从.env.example创建...
    copy .env.example .env >nul
    echo ✅ 已创建.env文件，请编辑配置
)

REM 创建数据目录
if not exist "data" (
    mkdir data
    echo 📁 已创建数据目录
)

REM 启动服务器
echo 🚀 启动服务器...
echo.
echo ========================================
echo 访问地址:
echo 主网站:      http://localhost:3001
echo 管理后台:    http://localhost:3001/admin-new.html
echo 系统状态:    http://localhost:3001/api/health
echo ========================================
echo.
echo 📊 自动汇报系统已启用 (每3分钟)
echo 📝 查看控制台输出获取详细状态
echo.
echo 按 Ctrl+C 停止服务
echo.

node server.js

if errorlevel 1 (
    echo ❌ 服务器启动失败
    pause
    exit /b 1
)