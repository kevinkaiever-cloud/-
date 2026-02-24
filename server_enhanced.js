require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');
const { getKnowledgeSystemPrompt } = require('./knowledge/qimen-knowledge');

// 导入支付数据库模块
const PaymentDB = require('./database');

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

// 健康检查
app.get('/api/health', (req, res) => {
  res.json({ 
    ok: true,
    timestamp: new Date().toISOString(),
    service: 'qimen-web',
    version: '2.0.0'
  });
});

// 知识库状态
app.get('/api/knowledge/status', (req, res) => {
  res.json({
    subtitlesLoaded: hasSubtitleData(),
    hint: hasSubtitleData() ? '奇门解读/追问将自动注入相关课程字幕以提升准确性' : '未检测到 knowledge/data/all_subtitles.json，仅使用内置知识库'
  });
});

// ==================== 支付校验码系统 API ====================

// 1. 获取支付配置
app.get('/api/payment/config', (req, res) => {
  res.json({
    success: true,
    data: {
      methods: PAYMENT_CONFIG.methods,
      prices: PAYMENT_CONFIG.prices,
      currency: 'CNY'
    }
  });
});

// 2. 创建支付订单
app.post('/api/payment/create', async (req, res) => {
  try {
    const { 
      userId, 
      userName, 
      amount, 
      paymentMethod, 
      packageType = 'standard',
      notes = '' 
    } = req.body;

    if (!userId || !amount || !paymentMethod) {
      return res.status(400).json({ 
        success: false, 
        error: '缺少必要参数: userId, amount, paymentMethod' 
      });
    }

    // 生成交易ID
    const transactionId = `TXN${Date.now()}${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
    
    // 创建支付记录
    const paymentData = {
      user_id: userId,
      user_name: userName || `用户${userId.substr(0, 8)}`,
      amount: parseFloat(amount),
      currency: 'CNY',
      payment_method: paymentMethod,
      status: 'pending',
      transaction_id: transactionId,
      notes: `套餐: ${packageType}; ${notes}`
    };

    const payment = await PaymentDB.addPayment(paymentData);
    
    res.json({
      success: true,
      data: {
        transactionId,
        amount: payment.amount,
        paymentMethod,
        status: 'pending',
        createdAt: new Date().toISOString(),
        paymentId: payment.id
      }
    });
  } catch (error) {
    console.error('创建支付订单失败:', error);
    res.status(500).json({ 
      success: false, 
      error: '创建支付订单失败',
      details: error.message 
    });
  }
});

// 3. 支付成功回调（模拟第三方支付回调）
app.post('/api/payment/callback', async (req, res) => {
  try {
    const { 
      transactionId, 
      status, 
      actualAmount,
      paidTime,
      signature 
    } = req.body;

    if (!transactionId || !status) {
      return res.status(400).json({ 
        success: false, 
        error: '缺少必要参数' 
      });
    }

    // 这里应该验证签名，简化处理
    if (status !== 'completed') {
      await PaymentDB.updatePaymentStatus(transactionId, 'failed', '支付失败');
      return res.json({ success: true, message: '支付状态已更新' });
    }

    // 更新支付状态为完成
    await PaymentDB.updatePaymentStatus(transactionId, 'completed', '支付成功');
    
    // 获取支付记录
    const payments = await PaymentDB.getPayments({ limit: 1 });
    const payment = payments.find(p => p.transaction_id === transactionId);
    
    if (!payment) {
      return res.status(404).json({ 
        success: false, 
        error: '支付记录不存在' 
      });
    }

    // 生成校验码
    const verificationCode = generateVerificationCode();
    
    // 保存校验码
    await PaymentDB.addVerificationCode({
      code: verificationCode,
      payment_id: payment.id,
      user_id: payment.user_id,
      user_name: payment.user_name,
      status: 'active',
      expire_days: 30
    });

    // 添加管理员日志
    await PaymentDB.addAdminLog({
      admin_id: 'system',
      action: 'code_generated',
      target_type: 'payment',
      target_id: payment.id,
      details: `支付成功，生成校验码: ${verificationCode}`,
      ip_address: req.ip
    });

    res.json({
      success: true,
      data: {
        transactionId,
        status: 'completed',
        verificationCode,
        expireDays: 30,
        generatedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('支付回调处理失败:', error);
    res.status(500).json({ 
      success: false, 
      error: '支付回调处理失败' 
    });
  }
});

// 4. 使用校验码看盘
app.post('/api/payment/verify', async (req, res) => {
  try {
    const { code, userId, userName } = req.body;
    
    if (!code) {
      return res.status(400).json({ 
        success: false, 
        error: '请输入校验码' 
      });
    }

    // 使用校验码
    await PaymentDB.useVerificationCode(code, userId);
    
    // 获取校验码信息
    const codeInfo = await PaymentDB.getVerificationCode(code);
    
    // 添加访问日志
    await PaymentDB.addAccessLog({
      user_id: userId || 'anonymous',
      user_name: userName || `用户${(userId || 'anonymous').substr(0, 8)}`,
      code_id: codeInfo.id,
      ip_address: req.ip,
      user_agent: req.headers['user-agent'] || '',
      action: 'view_chart'
    });

    // 生成付费token（兼容原有系统）
    const paidToken = createPaidToken();
    
    res.json({
      success: true,
      data: {
        verified: true,
        paidToken,
        codeInfo: {
          code: codeInfo.code,
          userName: codeInfo.user_name,
          paymentAmount: codeInfo.amount,
          paymentMethod: codeInfo.payment_method,
          paymentTime: codeInfo.payment_time,
          expireTime: codeInfo.expire_time
        }
      }
    });
  } catch (error) {
    console.error('校验码验证失败:', error);
    res.status(400).json({ 
      success: false, 
      error: error.message || '校验码验证失败' 
    });
  }
});

// 5. 校验码状态查询
app.get('/api/payment/code/:code', async (req, res) => {
  try {
    const { code } = req.params;
    const codeInfo = await PaymentDB.getVerificationCode(code);
    
    if (!codeInfo) {
      return res.status(404).json({ 
        success: false, 
        error: '校验码不存在' 
      });
    }

    res.json({
      success: true,
      data: codeInfo
    });
  } catch (error) {
    console.error('查询校验码失败:', error);
    res.status(500).json({ 
      success: false, 
      error: '查询失败' 
    });
  }
});

// 6. 管理后台API - 需要管理员权限
const ADMIN_SECRET = process.env.ADMIN_SECRET || process.env.PAID_SECRET || '';

// 验证管理员权限
function verifyAdmin(req) {
  const key = (req.query.adminKey || req.headers['x-admin-key'] || '').trim();
  return ADMIN_SECRET && key === ADMIN_SECRET;
}

// 6.1 获取支付统计
app.get('/api/admin/payments/stats', async (req, res) => {
  if (!verifyAdmin(req)) {
    return res.status(403).json({ error: '需要管理员密钥' });
  }

  try {
    const stats = await PaymentDB.getPaymentStats();
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    console.error('获取支付统计失败:', error);
    res.status(500).json({ 
      success: false, 
      error: '获取统计失败' 
    });
  }
});

// 6.2 获取支付列表
app.get('/api/admin/payments/list', async (req, res) => {
  if (!verifyAdmin(req)) {
    return res.status(403).json({ error: '需要管理员密钥' });
  }

  try {
    const { 
      limit = 50, 
      offset = 0, 
      status,
      startDate,
      endDate 
    } = req.query;

    const payments = await PaymentDB.getPayments({
      limit: parseInt(limit),
      offset: parseInt(offset),
      status,
      startDate,
      endDate
    });

    res.json({
      success: true,
      data: payments,
      pagination: {
        limit: parseInt(limit),
        offset: parseInt(offset),
        total: payments.length
      }
    });
  } catch (error) {
    console.error('获取支付列表失败:', error);
    res.status(500).json({ 
      success: false, 
      error: '获取列表失败' 
    });
  }
});

// 6.3 获取校验码列表
app.get('/api/admin/codes/list', async (req, res) => {
  if (!verifyAdmin(req)) {
    return res.status(403).json({ error: '需要管理员密钥' });
  }

  try {
    const { 
      limit = 50, 
      offset = 0, 
      status 
    } = req.query;

    const codes = await PaymentDB.getVerificationCodes({
      limit: parseInt(limit),
      offset: parseInt(offset),
      status
    });

    res.json({
      success: true,
      data: codes,
      pagination: {
        limit: parseInt(limit),
        offset: parseInt(offset),
        total: codes.length
      }
    });
  } catch (error) {
    console.error('获取校验码列表失败:', error);
    res.status(500).json({ 
      success: false, 
      error: '获取列表失败' 
    });
  }
});

// 6.4 获取访问统计
app.get('/api/admin/access/stats', async (req, res) => {
  if (!verifyAdmin(req)) {
    return res.status(403).json({ error: '需要管理员密钥' });
  }

  try {
    const { days = 7 } = req.query;
    const stats = await PaymentDB.getAccessStats(parseInt(days));
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    console.error('获取访问统计失败:', error);
    res.status(500).json({ 
      success: false, 
      error: '获取统计失败' 
    });
  }
});

// 6.5 手动生成校验码（管理员操作）
app.post('/api/admin/codes/generate', async (req, res) => {
  if (!verifyAdmin(req)) {
    return res.status(403).json({ error: '需要管理员密钥' });
  }

  try {
    const { 
      userId, 
      userName, 
      amount, 
      paymentMethod = 'manual',
      notes = '管理员手动生成'
    } = req.body;

    // 创建支付记录
    const transactionId = `MANUAL${Date.now()}${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
    
    const paymentData = {
      user_id: userId || 'manual',
      user_name: userName || '手动生成用户',
      amount: parseFloat(amount) || 0,
      currency: 'CNY',
      payment_method: paymentMethod,
      status: 'completed',
      transaction_id: transactionId,
      notes: `手动生成: ${notes}`
    };

    const payment = await PaymentDB.addPayment(paymentData);
    
    // 生成校验码
    const verificationCode = generateVerificationCode();
    
    // 保存校验码
    await PaymentDB.addVerificationCode({
      code: verificationCode,
      payment_id: payment.id,
      user_id: payment.user_id,
      user_name: payment.user_name,
      status: 'active',
      expire_days: 30
    });

    // 添加管理员日志
    await PaymentDB.addAdminLog({
      admin_id: 'admin',
      action: 'manual_code_generation',
      target_type: 'payment',
      target_id: payment.id,
      details: `手动生成校验码: ${verificationCode}, 金额: ${amount}`,
      ip_address: req.ip
    });

    res.json({
      success: true,
      data: {
        verificationCode,
        paymentId: payment.id,
        userId: payment.user_id,
        userName: payment.user_name,
        amount: payment.amount,
        expireDays: 30,
        generatedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('手动生成校验码失败:', error);
    res.status(500).json({ 
      success: false, 
      error: '生成失败',
      details: error.message 
    });
  }
});

// ==================== 原有API（保持兼容） ====================

// 管理员：收到款后获取解锁码（兼容原有系统）
app.get('/api/admin/unlock-code', async (req, res) => {
  const key = (req.query.adminKey || req.headers['x-admin-key'] || '').trim();
  if (!ADMIN_SECRET || key !== ADMIN_SECRET) {
    return res.status(403).json({ error: '需要管理员密钥' });
  }
  
  try {
    // 从数据库获取一个可用的校验码
    const codes = await PaymentDB.getVerificationCodes({ 
      status: 'active', 
      limit: 1 
    });
    
    if (codes.length === 0) {
      // 如果没有可用的，生成一个新的
      const verificationCode = generateVerificationCode();
      
      // 创建手动支付记录
      const transactionId = `LEGACY${Date.now()}`;
      const payment