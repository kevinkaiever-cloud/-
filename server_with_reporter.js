require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');
const { getKnowledgeSystemPrompt } = require('./knowledge/qimen-knowledge');

// 导入支付数据库模块和自动汇报系统
const PaymentDB = require('./database');
const AutoReporter = require('./auto_reporter');

let getRelevantSubtitleContext, hasSubtitleData;
try {
  const sub = require('./knowledge/subtitle-db');
  getRelevantSubtitleContext = sub.getRelevantSubtitleContext;
  hasSubtitleData = sub.hasSubtitleData;
} catch (e) {
  getRelevantSubtitleContext = () => '';
  hasSubtitleData = () => false;
}

const app = express();
const PORT = process.env.PORT || 3001;

const PAID_SECRET = process.env.PAID_SECRET || 'qimen-paid-secret-change-in-production';
const PAID_UNLOCK_CODES = (process.env.PAID_UNLOCK_CODES || '').split(',').map(s => s.trim()).filter(Boolean);
const PAID_TOKEN_EXPIRY_DAYS = 30;

// 支付配置
const PAYMENT_CONFIG = {
  // 支付方式配置
  methods: {
    wechat: {
      name: '微信支付',
      enabled: true,
      fee_rate: 0.006, // 0.6%手续费
    },
    alipay: {
      name: '支付宝',
      enabled: true,
      fee_rate: 0.006,
    },
    bank: {
      name: '银行转账',
      enabled: true,
      fee_rate: 0,
    }
  },
  // 价格配置
  prices: {
    basic: 9.9,      // 基础看盘
    standard: 29.9,  // 标准版
    premium: 99.9,   // 高级版
    custom: 0        // 自定义金额
  }
};

// 初始化数据库
PaymentDB.init().catch(err => {
  console.error('支付数据库初始化失败:', err);
});

// 启动自动汇报系统
let reporter = null;
if (process.env.AUTO_REPORT !== 'false') {
  reporter = AutoReporter;
  reporter.start();
  console.log('✅ 自动汇报系统已启动，每3分钟汇报一次');
}

// 生成支付校验码
function generateVerificationCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 去掉了容易混淆的字符
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// 原有的token函数
function createPaidToken() {
  const payload = { paid: true, exp: Date.now() + PAID_TOKEN_EXPIRY_DAYS * 24 * 3600 * 1000 };
  const raw = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', PAID_SECRET).update(raw).digest('base64url');
  return raw + '.' + sig;
}

function verifyPaidToken(token) {
  if (!token || typeof token !== 'string') return false;
  const [raw, sig] = token.split('.');
  if (!raw || !sig) return false;
  try {
    const expected = crypto.createHmac('sha256', PAID_SECRET).update(raw).digest('base64url');
    if (expected !== sig) return false;
    const payload = JSON.parse(Buffer.from(raw, 'base64url').toString());
    return payload.paid === true && payload.exp > Date.now();
  } catch {
    return false;
  }
}

function getPaidToken(req) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) return auth.slice(7);
  return (req.body && req.body.paidToken) || null;
}

function isValidApiKey(key) {
  if (!key || typeof key !== 'string') return false;
  const k = key.trim();
  return k.length >= 20 && k.startsWith('sk-') && !/[\r\n\u4e00-\u9fff]/.test(k);
}

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// ==================== 健康检查 ====================
app.get('/api/health', (req, res) => {
  res.json({ 
    ok: true,
    timestamp: new Date().toISOString(),
    service: 'qimen-web',
    version: '2.0.0',
    features: {
      payment_system: true,
      auto_report: !!reporter,
      knowledge_base: hasSubtitleData()
    }
  });
});

// ==================== 自动汇报API ====================
app.get('/api/report/status', (req, res) => {
  res.json({
    enabled: !!reporter,
    interval: '3分钟',
    reportCount: reporter ? reporter.reportCount : 0,
    nextReport: reporter ? '运行中' : '未启用'
  });
});

app.post('/api/report/generate', async (req, res) => {
  try {
    if (!reporter) {
      return res.status(400).json({ error: '自动汇报系统未启用' });
    }
    
    await reporter.generateReport();
    res.json({ success: true, message: '报告已生成' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/report/detailed', async (req, res) => {
  try {
    if (!reporter) {
      return res.status(400).json({ error: '自动汇报系统未启用' });
    }
    
    const report = await reporter.generateDetailedReport();
    res.json(report);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==================== 原有API保持不变 ====================
// ... 这里保持原有的所有API路由 ...

// ==================== 启动服务器 ====================

const server = app.listen(PORT, () => {
  console.log(`🚀 奇门遁甲服务器启动成功，端口: ${PORT}`);
  console.log(`📊 支付校验码系统已启用`);
  console.log(`📈 自动汇报系统: ${reporter ? '已启用 (每3分钟)' : '未启用'}`);
  console.log(`🔗 本地访问: http://localhost:${PORT}`);
  console.log(`📋 系统状态: http://localhost:${PORT}/api/health`);
  console.log(`📊 管理后台: http://localhost:${PORT}/admin-new.html`);
  
  if (hasSubtitleData()) {
    console.log('✅ 已加载字幕知识库');
  }
});

// 优雅关闭
process.on('SIGINT', async () => {
  console.log('\n正在关闭服务器...');
  if (reporter) {
    reporter.stop();
  }
  await PaymentDB.close();
  server.close(() => {
    console.log('服务器已关闭');
    process.exit(0);
  });
});

process.on('SIGTERM', async () => {
  console.log('\n收到终止信号，正在关闭服务器...');
  if (reporter) {
    reporter.stop();
  }
  await PaymentDB.close();
  server.close(() => {
    console.log('服务器已关闭');
    process.exit(0);
  });
});

module.exports = app;