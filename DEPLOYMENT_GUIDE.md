# 支付校验码系统部署指南

## 🚀 系统概述

本项目为奇门遁甲网站增加了完整的支付校验码系统，包括：

### 核心功能：
1. **用户支付后自动获取校验码**看盘
2. **管理后台实时查看**支付和校验码情况
3. **每3分钟自动汇报**系统状态
4. **完整的数据库记录**和统计功能

### 技术栈：
- **后端**: Node.js + Express + SQLite
- **前端**: HTML + CSS + JavaScript + Chart.js
- **数据库**: SQLite (轻量级，无需额外安装)

## 📋 部署步骤

### 1. 环境准备

```bash
# 确保Node.js版本 >= 18
node --version

# 安装依赖
cd qimen-web
npm install
```

### 2. 环境变量配置

复制 `.env.example` 为 `.env` 并编辑：

```env
# 服务器配置
PORT=3001
NODE_ENV=production

# DeepSeek API配置
DEEPSEEK_API_KEY=your_deepseek_api_key_here

# 支付系统配置
PAID_SECRET=your_secure_payment_secret
PAID_UNLOCK_CODES=CODE1,CODE2,CODE3  # 兼容原有系统
ADMIN_SECRET=your_admin_password     # 管理后台密码

# 自动汇报配置
AUTO_REPORT=true                     # 启用自动汇报
REPORT_WEBHOOK=                      # 可选：Webhook URL
```

### 3. 数据库初始化

系统首次启动时会自动创建SQLite数据库文件：
```
qimen-web/data/payments.db
```

数据库包含以下表：
- `payments` - 支付记录
- `verification_codes` - 校验码
- `access_logs` - 访问日志
- `admin_logs` - 管理员操作日志

### 4. 启动服务器

```bash
# 开发模式
npm run dev

# 生产模式
npm start

# 单独运行自动汇报系统
npm run report
```

### 5. 访问地址

- **主网站**: `http://localhost:3001`
- **管理后台**: `http://localhost:3001/admin-new.html`
- **API文档**: `http://localhost:3001/api/health`
- **原有管理后台**: `http://localhost:3001/admin.html` (兼容)

## 🔧 系统配置

### 支付方式配置
在 `server.js` 中修改 `PAYMENT_CONFIG`：
```javascript
const PAYMENT_CONFIG = {
  methods: {
    wechat: { name: '微信支付', enabled: true },
    alipay: { name: '支付宝', enabled: true },
    bank: { name: '银行转账', enabled: true }
  },
  prices: {
    basic: 9.9,
    standard: 29.9,
    premium: 99.9
  }
};
```

### 自动汇报配置
- 默认每3分钟汇报一次
- 可通过环境变量 `AUTO_REPORT=false` 禁用
- 汇报内容包括：支付统计、校验码状态、访问情况等

## 📊 API接口

### 支付系统API
```
GET    /api/payment/config           # 获取支付配置
POST   /api/payment/create          # 创建支付订单
POST   /api/payment/callback        # 支付回调
POST   /api/payment/verify          # 校验码验证
GET    /api/payment/code/:code      # 查询校验码
```

### 管理后台API (需要管理员密钥)
```
GET    /api/admin/payments/stats    # 支付统计
GET    /api/admin/payments/list     # 支付列表
GET    /api/admin/codes/list        # 校验码列表
GET    /api/admin/access/stats      # 访问统计
POST   /api/admin/codes/generate    # 手动生成校验码
```

### 系统状态API
```
GET    /api/system/status           # 完整系统状态
GET    /api/report/status           # 汇报系统状态
POST   /api/report/generate         # 手动生成汇报
GET    /api/report/detailed         # 获取详细报告
```

## 🎯 使用流程

### 用户支付流程：
1. 用户在前端选择支付套餐
2. 系统创建支付订单
3. 用户完成支付（微信/支付宝/银行）
4. 支付回调生成校验码
5. 用户使用校验码看盘

### 管理员操作流程：
1. 访问 `http://localhost:3001/admin-new.html`
2. 输入管理员密钥登录
3. 查看实时统计和图表
4. 手动生成校验码
5. 导出数据或查询记录

## 🔒 安全建议

1. **保护管理员密钥**：使用强密码，定期更换
2. **HTTPS部署**：生产环境务必使用HTTPS
3. **数据库备份**：定期备份 `data/payments.db`
4. **访问控制**：限制管理后台的访问IP
5. **日志监控**：定期检查访问日志

## 🚨 故障排除

### 常见问题：

1. **数据库连接失败**
   ```bash
   # 检查data目录权限
   chmod 755 data
   
   # 删除损坏的数据库文件
   rm data/payments.db
   # 重启服务会自动重建
   ```

2. **管理后台无法登录**
   - 检查 `.env` 中的 `ADMIN_SECRET`
   - 清除浏览器缓存
   - 检查控制台错误信息

3. **支付回调失败**
   - 检查网络连接
   - 验证回调URL配置
   - 查看服务器日志

4. **自动汇报不工作**
   ```bash
   # 检查环境变量
   echo $AUTO_REPORT
   
   # 手动测试汇报
   npm run report
   ```

### 查看日志：
```bash
# 查看实时日志
tail -f logs/server.log

# 查看错误日志
tail -f logs/error.log
```

## 📈 监控和维护

### 日常维护：
1. **每日检查**：支付成功率、校验码使用率
2. **每周备份**：数据库和日志文件
3. **每月统计**：生成月度报告

### 性能监控：
- 数据库大小：`data/payments.db`
- 内存使用：`process.memoryUsage()`
- 请求数量：访问日志统计

### 数据清理：
```sql
-- 清理过期校验码（手动执行）
DELETE FROM verification_codes 
WHERE status = 'expired' 
AND expire_time < date('now', '-30 days');

-- 清理旧日志（手动执行）
DELETE FROM access_logs 
WHERE access_time < date('now', '-90 days');
```

## 🔄 升级指南

### 从v1.0升级到v2.0：
1. 备份原有代码和数据库
2. 安装新依赖：`npm install sqlite3`
3. 更新环境变量配置
4. 启动服务测试兼容性

### 数据迁移：
如果需要从原有系统迁移数据，创建迁移脚本：
```javascript
// migrate.js
const oldCodes = ['CODE1', 'CODE2']; // 原有解锁码
// 转换为新系统的校验码
```

## 📞 支持与反馈

- **问题反馈**：GitHub Issues
- **功能建议**：GitHub Discussions
- **紧急支持**：系统管理员

## 📄 许可证

MIT License - 详见 LICENSE 文件

---

**部署完成！** 🎉

现在你的奇门遁甲网站已经具备了完整的支付校验码系统，可以开始接受用户支付并提供安全的看盘服务了。