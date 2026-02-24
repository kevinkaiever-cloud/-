# 奇门遁甲支付校验码系统

## 📋 系统概述

这是一个完整的支付验证系统，用户必须支付后才能获取校验码查看详细分析。系统包含：

1. **用户支付流程** - 支付后自动生成校验码
2. **管理后台** - 实时监控支付和校验码状态
3. **数据库记录** - 完整的支付、使用、访问日志
4. **统计报表** - 图表展示支付趋势和访问情况

## 🚀 快速开始

### 1. 安装依赖
```bash
npm install
```

### 2. 配置环境变量
复制 `.env.example` 为 `.env` 并修改配置：
```bash
copy .env.example .env
```

编辑 `.env` 文件：
```env
PORT=3001
PAID_SECRET=your-secure-paid-secret
ADMIN_SECRET=your-secure-admin-secret
DEEPSEEK_API_KEY=sk-your-deepseek-api-key
```

### 3. 启动服务器
```bash
# Windows
start_server.bat

# 或手动启动
node server.js
```

### 4. 访问系统
- 主页面: http://localhost:3001/
- 新管理后台: http://localhost:3001/admin-new.html
- 原有管理: http://localhost:3001/admin.html
- 系统状态: http://localhost:3001/api/system/status

## 📊 功能特性

### 用户支付流程
1. 用户在前端选择套餐并支付
2. 支付成功后系统自动生成8位校验码
3. 用户输入校验码获取付费token
4. 使用token查看详细分析

### 管理后台功能
- ✅ 实时仪表板 - 支付统计和图表
- ✅ 支付记录管理 - 查看所有支付订单
- ✅ 校验码管理 - 生成、查询、监控校验码
- ✅ 访问统计 - 用户访问趋势和分析
- ✅ 数据导出 - 导出支付和访问数据
- ✅ 系统设置 - 管理员密钥和刷新设置

### 数据库设计
```
payments.db
├── payments           # 支付记录
├── verification_codes # 校验码
├── access_logs       # 访问日志
└── admin_logs        # 管理员操作日志
```

## 🔧 API接口

### 支付相关API
- `GET /api/payment/config` - 获取支付配置
- `POST /api/payment/create` - 创建支付订单
- `POST /api/payment/callback` - 支付回调处理
- `POST /api/payment/verify` - 验证校验码
- `GET /api/payment/code/:code` - 查询校验码信息

### 管理API（需要管理员密钥）
- `GET /api/admin/payments/stats` - 支付统计
- `GET /api/admin/payments/list` - 支付列表
- `GET /api/admin/codes/list` - 校验码列表
- `GET /api/admin/access/stats` - 访问统计
- `POST /api/admin/codes/generate` - 手动生成校验码

### 系统API
- `GET /api/health` - 健康检查
- `GET /api/system/status` - 系统状态

### 兼容原有API
- `GET /api/admin/unlock-code` - 原有获取解锁码
- `POST /api/unlock` - 原有解锁接口

## 🎨 管理后台使用指南

### 首次使用
1. 访问 http://localhost:3001/admin-new.html
2. 点击右上角"管理员" → "系统设置"
3. 输入管理员密钥（与.env中的ADMIN_SECRET一致）
4. 保存设置

### 主要功能
1. **仪表板** - 查看实时统计和图表
2. **支付记录** - 管理所有支付订单，支持搜索
3. **校验码管理** - 生成、查询、监控校验码状态
4. **访问统计** - 分析用户访问趋势
5. **工具** - 快速生成校验码、查询、导出数据

### 快捷键
- `Ctrl+R` - 刷新数据
- `Ctrl+G` - 生成校验码
- `Ctrl+F` - 查询校验码
- `Ctrl+E` - 导出数据

## 🔒 安全配置

### 生产环境建议
1. **修改所有密钥** - 不要使用默认密钥
2. **启用HTTPS** - 保护数据传输
3. **限制访问IP** - 仅允许管理员IP访问后台
4. **定期备份** - 备份数据库文件
5. **监控日志** - 定期检查访问日志

### 数据库安全
- 数据库文件: `data/payments.db`
- 自动创建数据目录
- SQLite数据库，无需额外服务
- 建议定期备份到安全位置

## 📈 业务配置

### 支付方式配置
在 `server.js` 中修改 `PAYMENT_CONFIG`：
```javascript
const PAYMENT_CONFIG = {
  methods: {
    wechat: { name: '微信支付', enabled: true, fee_rate: 0.006 },
    alipay: { name: '支付宝', enabled: true, fee_rate: 0.006 },
    bank: { name: '银行转账', enabled: true, fee_rate: 0 }
  },
  prices: {
    basic: 9.9,      // 基础看盘
    standard: 29.9,  // 标准版
    premium: 99.9,   // 高级版
    custom: 0        // 自定义金额
  }
};
```

### 校验码配置
- 长度: 8位字符（去除了容易混淆的字符）
- 有效期: 默认30天（可配置）
- 字符集: A-Z, 2-9（去除了0,1,I,O等）

## 🐛 故障排除

### 常见问题
1. **服务器启动失败**
   - 检查端口是否被占用
   - 检查.env文件配置
   - 检查依赖是否安装

2. **管理后台无法访问API**
   - 检查管理员密钥配置
   - 检查CORS设置
   - 检查网络连接

3. **数据库错误**
   - 检查data目录权限
   - 检查数据库文件是否损坏
   - 重启服务器

4. **支付回调失败**
   - 检查回调URL配置
   - 检查签名验证
   - 检查网络连接

### 日志查看
- 服务器日志在控制台输出
- 数据库日志在 `data/payments.db`
- 访问日志在 `access_logs` 表

## 📞 支持与反馈

### 测试系统
```bash
node test_payment_system.js
```

### 查看系统状态
访问: http://localhost:3001/api/system/status

### 获取帮助
1. 查看服务器控制台日志
2. 检查数据库文件状态
3. 验证环境变量配置
4. 测试API接口连通性

## 📄 许可证

本项目基于原有奇门遁甲系统扩展，遵循原有许可证。

---

**最后更新**: 2026-02-24  
**版本**: 2.0.0  
**作者**: 熙熙 (Xixi) - AI助手