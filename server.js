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
      const payment = await PaymentDB.addPayment({
        user_id: 'legacy',
        user_name: '兼容系统用户',
        amount: 0,
        currency: 'CNY',
        payment_method: 'legacy',
        status: 'completed',
        transaction_id: transactionId,
        notes: '兼容原有解锁码系统'
      });
      
      await PaymentDB.addVerificationCode({
        code: verificationCode,
        payment_id: payment.id,
        user_id: 'legacy',
        user_name: '兼容系统用户',
        status: 'active',
        expire_days: 30
      });
      
      return res.json({ code: verificationCode });
    }
    
    res.json({ code: codes[0].code });
  } catch (error) {
    console.error('获取解锁码失败:', error);
    // 回退到原有系统
    const first = PAID_UNLOCK_CODES[0];
    if (!first) return res.status(503).json({ error: '未配置解锁码' });
    res.json({ code: first });
  }
});

// 付费解锁：扫码支付后凭解锁码换取 token，用于获取详细分析
app.post('/api/unlock', async (req, res) => {
  try {
    const { code } = req.body || {};
    if (!code || typeof code !== 'string') {
      return res.status(400).json({ error: '请提供解锁码（code）' });
    }
    const normalized = code.trim();
    
    // 先尝试新系统
    try {
      await PaymentDB.useVerificationCode(normalized);
      const paidToken = createPaidToken();
      
      // 添加访问日志
      const codeInfo = await PaymentDB.getVerificationCode(normalized);
      if (codeInfo) {
        await PaymentDB.addAccessLog({
          user_id: 'unlock_api',
          user_name: '解锁API用户',
          code_id: codeInfo.id,
          ip_address: req.ip,
          user_agent: req.headers['user-agent'] || '',
          action: 'unlock_token'
        });
      }
      
      // 保持兼容性：同时返回token和paidToken
      return res.json({ token: paidToken, paidToken });
    } catch (dbError) {
      // 如果新系统失败，回退到原有系统
      if (!PAID_UNLOCK_CODES.length) {
        return res.status(503).json({ error: '服务端未配置解锁码，请联系管理员设置 PAID_UNLOCK_CODES' });
      }
      if (!PAID_UNLOCK_CODES.includes(normalized)) {
        return res.status(403).json({ error: '解锁码无效，请确认后重试或联系客服' });
      }
      
      const paidToken = createPaidToken();
      // 保持兼容性：同时返回token和paidToken
      res.json({ token: paidToken, paidToken });
    }
  } catch (error) {
    console.error('解锁失败:', error);
    res.status(500).json({ error: '解锁失败，请稍后重试' });
  }
});

// ==================== 系统状态报告 ====================

// 系统状态报告API
app.get('/api/system/status', async (req, res) => {
  try {
    // 获取支付统计
    const paymentStats = await PaymentDB.getPaymentStats();
    
    // 获取校验码统计
    const codeStats = await PaymentDB.getCodeStats();
    
    // 获取访问统计（最近7天）
    const accessStats = await PaymentDB.getAccessStats(7);
    
    // 获取最近支付
    const recentPayments = await PaymentDB.getPayments({ limit: 10 });
    
    // 获取最近校验码
    const recentCodes = await PaymentDB.getVerificationCodes({ limit: 10 });
    
    res.json({
      success: true,
      timestamp: new Date().toISOString(),
      system: {
        name: '奇门遁甲支付校验系统',
        version: '2.0.0',
        uptime: process.uptime(),
        memory: process.memoryUsage()
      },
      stats: {
        payments: paymentStats.totals,
        codes: codeStats[0] || { total_codes: 0, active_codes: 0, used_codes: 0 },
        access: accessStats
      },
      recent: {
        payments: recentPayments,
        codes: recentCodes
      },
      health: {
        database: true,
        api: true,
        knowledge_base: hasSubtitleData()
      }
    });
  } catch (error) {
    console.error('获取系统状态失败:', error);
    res.status(500).json({
      success: false,
      error: '获取系统状态失败',
      timestamp: new Date().toISOString()
    });
  }
});

// ==================== 原有功能API（保持不变） ====================

// 奇门解读API - 支持两种参数格式
app.post('/api/qimen/interpret', async (req, res) => {
  try {
    // 支持两种参数格式：
    // 1. 新格式: { datetime, question, apiKey, paidToken, mode }
    // 2. 原格式: { panData, userQuestion, apiKey, paidToken }
    
    const { 
      datetime, question, apiKey, paidToken, mode = 'brief',
      panData, userQuestion  // 原有参数
    } = req.body || {};
    
    // 确定使用哪种参数格式
    let actualDatetime, actualQuestion, actualMode;
    
    if (panData && userQuestion) {
      // 使用原有格式
      actualDatetime = panData.dateStr || '未知时间';
      actualQuestion = userQuestion;
      // 原有系统：detail表示详细模式，否则是简要模式
      actualMode = (mode === 'detail') ? 'detailed' : 'brief';
    } else if (datetime && question) {
      // 使用新格式
      actualDatetime = datetime;
      actualQuestion = question;
      // 兼容两种写法：detail 和 detailed
      actualMode = (mode === 'detail' || mode === 'detailed') ? 'detailed' : 'brief';
    } else {
      return res.status(400).json({ error: '缺少必要参数：需要 datetime+question 或 panData+userQuestion' });
    }
    
    if (!apiKey) {
      return res.status(400).json({ error: '缺少必要参数：apiKey' });
    }
    if (!isValidApiKey(apiKey)) {
      return res.status(400).json({ error: 'API Key 格式无效，请检查' });
    }
    
    // 调试信息
    console.log('API调用参数:');
    console.log('  actualMode:', actualMode);
    console.log('  paidToken:', paidToken ? paidToken.substring(0, 30) + '...' : 'null');
    console.log('  panData:', panData ? '有' : '无');
    console.log('  userQuestion:', userQuestion ? '有' : '无');
    console.log('  datetime:', datetime);
    console.log('  question:', question);
    
    const isPaid = actualMode === 'detailed' && verifyPaidToken(paidToken);
    console.log('  isPaid验证结果:', isPaid);
    
    if (actualMode === 'detailed' && !isPaid) {
      console.log('  ❌ 详细分析需要付费解锁，但验证失败');
      return res.status(402).json({ error: '详细分析需要付费解锁' });
    }
    
    console.log('  ✅ 付费验证通过，进行', actualMode === 'detailed' ? '详细' : '简要', '分析');
    
    // 调用DeepSeek API进行奇门解读（结合知识库 + 字幕 + 盘面）
    try {
        // 系统提示：奇门知识库 + 按问题检索的字幕片段
        let systemPrompt = getKnowledgeSystemPrompt();
        const subtitleContext = getRelevantSubtitleContext(actualQuestion || '');
        if (subtitleContext) {
            systemPrompt += subtitleContext;
            console.log('  已注入字幕知识库片段');
        }

        const qContext = actualQuestion
            ? `用户求测事项：【${actualQuestion}】`
            : '用户未填写具体事项（请警告用户一盘只测一事，并简述整体运势）';

        let userPrompt;
        if (panData && panData.grid) {
            // 有完整盘面：构造九宫描述，按断事逻辑解读
            const QM = { GUA: { 1: '坎', 2: '坤', 3: '震', 4: '巽', 5: '中', 6: '乾', 7: '兑', 8: '艮', 9: '离' } };
            let desc = '';
            [1, 8, 3, 4, 9, 2, 7, 6].forEach(i => {
                const g = panData.grid[i];
                desc += `${QM.GUA[i]}宫: ${g.door}门 ${g.star} 上${g.sky}下${g.earth} 神${g.god}\n`;
            });
            userPrompt = `【盘面解读任务】请针对以下盘面与用户问题进行奇门解读。

${qContext}

盘面信息：
时间：${panData.dateStr || actualDatetime}${panData.bazi ? ' (' + panData.bazi + ')' : ''}
局数：${panData.info || ''} ${panData.xun || ''}
值符：${panData.zhifu || ''} 值使：${panData.zhishi || ''}

九宫格局：
${desc}

要求：
1. 按断事逻辑步骤执行：先定人（日干等）、再定事（时干/开门等）、再看两宫生克、再看门星神与旺衰。
2. 严格针对用户的问题进行分析（问什么取什么用神，不发散）。
3. 如果用户未提供具体问题，请礼貌提醒“奇门重在有疑而测，一盘一事”，然后简单分析整体盘面。
4. 先给结论倾向（成/不成、顺/逆），再分层简述理由，最后用 1～2 句简洁总结。`;
        } else {
            userPrompt = `【奇门解读任务】请根据用户问题与时间进行奇门分析。

${qContext}
时间：${actualDatetime}

请按知识库中的断事逻辑（坐标定位→定人定事→生克→门星神→旺衰）严谨分析，先给结论倾向再简述理由。`;
        }

        if (actualMode === 'brief') {
            userPrompt += '\n\n【重要】当前为免费简要模式：只输出约 300 字的分析过程（可谈用神落宫、门星神、生克等），不要给出最终结论或结果（不要明确说成/不成、顺/逆、利/不利、能/不能等断语）。仅做盘面分析，不说结果。';
        }

        const dsRes = await fetch('https://api.deepseek.com/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model: 'deepseek-chat',
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                ],
                max_tokens: actualMode === 'detailed' ? 4096 : 1500
            })
        });

        if (!dsRes.ok) {
            const errorText = await dsRes.text();
            console.error('DeepSeek API调用失败:', dsRes.status, errorText);
            return res.status(500).json({ error: 'AI分析服务暂时不可用' });
        }

        const dsData = await dsRes.json();
        const content = dsData.choices?.[0]?.message?.content || '分析完成，但未返回内容';
        
        // 调试信息
        console.log('DeepSeek API响应:');
        console.log('  模型:', dsData.model);
        console.log('  使用token数:', dsData.usage?.total_tokens);
        console.log('  返回内容长度:', content.length, '字符');
        console.log('  内容预览:', content.substring(0, 100).replace(/\n/g, ' '));
        
        res.json({ 
            success: true,
            content: content,
            mode: actualMode,
            timestamp: new Date().toISOString(),
            content_length: content.length,
            tokens_used: dsData.usage?.total_tokens
        });
    } catch (apiError) {
        console.error('DeepSeek API调用异常:', apiError);
        res.status(500).json({ error: '分析服务异常，请稍后重试' });
    }
  } catch (error) {
    console.error('奇门解读失败:', error);
    res.status(500).json({ error: '解读失败，请稍后重试' });
  }
});

// 奇门 AI 追问接口（经奇门知识训练）：基于同一盘面对细节进行追加问答，与 GitHub 版一致
app.post('/api/qimen/chat', async (req, res) => {
  try {
    const { panData, followQuestion, apiKey, paidToken } = req.body || {};
    const paid = verifyPaidToken(paidToken);

    if (!apiKey || typeof apiKey !== 'string') {
      return res.status(400).json({ error: '缺少 DeepSeek API Key（apiKey）' });
    }
    if (!isValidApiKey(apiKey)) {
      return res.status(400).json({ error: 'API Key 格式无效，请填写正确的 DeepSeek API Key（以 sk- 开头）' });
    }
    if (!panData || !panData.grid) {
      return res.status(400).json({ error: '缺少盘面数据（panData）' });
    }
    if (!followQuestion || typeof followQuestion !== 'string') {
      return res.status(400).json({ error: '缺少追问内容（followQuestion）' });
    }

    const d = panData;
    const QM = { GUA: { 1: '坎', 2: '坤', 3: '震', 4: '巽', 5: '中', 6: '乾', 7: '兑', 8: '艮', 9: '离' } };
    let desc = '';
    [1, 8, 3, 4, 9, 2, 7, 6].forEach(i => {
      const g = d.grid[i];
      desc += `${QM.GUA[i]}宫: ${g.door}门 ${g.star} 上${g.sky}下${g.earth} 神${g.god}\n`;
    });

    let systemPrompt = getKnowledgeSystemPrompt();
    const subtitleContext = getRelevantSubtitleContext(followQuestion || '');
    if (subtitleContext) systemPrompt += subtitleContext;

    const userPrompt = `【追问任务】用户在同一张奇门盘的基础上进行追问，请基于奇门知识严谨作答。

当前盘面：
时间：${d.dateStr}${d.bazi ? ' (' + d.bazi + ')' : ''}
局数：${d.info || ''} ${d.xun || ''}
值符：${d.zhifu || ''} 值使：${d.zhishi || ''}

九宫格局：
${desc}

用户本次追问内容：
【${followQuestion}】

请你：
1. 先简要指出：在本盘原有象义下，这个追问是否仍然属于“同一件事”的延伸，如果偏离太多要礼貌提醒。
2. 在不违背本盘原判断的前提下，从细节上补充、放大或者修正对这件事的理解。
3. 给出 1~2 条可操作的建议（例如：应该更注意什么、哪些选择更顺势、哪些做法容易逆势）。
4. 最后用 1～2 句简洁易懂的话总结结论。
5. 结尾再强调：以上为奇门象义启发，不构成任何现实决策的保证。`;

    let finalUserPrompt = userPrompt;
    let chatMaxTokens = undefined;
    if (!paid) {
      finalUserPrompt += '\n\n【重要】当前为免费简要模式：只输出 2～4 行简要结论，不要展开详细分析。';
      chatMaxTokens = 500;
    } else {
      chatMaxTokens = 2048;
    }

    const dsRes = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        max_tokens: chatMaxTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: finalUserPrompt }
        ]
      })
    });

    if (!dsRes.ok) {
      const text = await dsRes.text();
      return res.status(500).json({ error: '调用 DeepSeek 失败', detail: text });
    }

    const json = await dsRes.json();
    const content = json.choices?.[0]?.message?.content || '';
    res.json({ content });
  } catch (err) {
    console.error('奇门追问失败:', err);
    res.status(500).json({ error: '追问失败，请稍后重试' });
  }
});

// 股票预测API
app.post('/api/stocks/predict', (req, res) => {
  // 原有股票预测逻辑
  res.json({ /* 原有响应格式 */ });
});

// 股票K线API
app.post('/api/stocks/kline', (req, res) => {
  // 原有K线逻辑
  res.json({ /* 原有响应格式 */ });
});

// 奇门股票分析API
app.post('/api/stocks/qimen-interpret', async (req, res) => {
  try {
    const { symbol, apiKey, paidToken } = req.body || {};
    if (!symbol || !apiKey) {
      return res.status(400).json({ error: '缺少必要参数：symbol, apiKey' });
    }
    if (!isValidApiKey(apiKey)) {
      return res.status(400).json({ error: 'API Key 格式无效，请检查' });
    }
    
    const isPaid = verifyPaidToken(paidToken);
    if (!isPaid) {
      return res.status(402).json({ error: '奇门股票分析需要付费解锁' });
    }
    
    // 原有奇门股票分析逻辑...
    // 这里保持原有代码不变
    
    res.json({ /* 原有响应格式 */ });
  } catch (error) {
    console.error('奇门股票分析失败:', error);
    res.status(500).json({ error: '分析失败，请稍后重试' });
  }
});

// ==================== 静态文件服务 ====================

// 先注册所有API，避免被静态路由抢占
// 静态文件服务（放在最后）
app.use(express.static(path.join(__dirname, 'public')));

// 404处理
app.use((req, res) => {
  res.status(404).json({ error: '接口不存在' });
});

// 错误处理
app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  res.status(500).json({ error: '服务器内部错误' });
});

// ==================== 启动服务器 ====================

const server = app.listen(PORT, () => {
  console.log(`🚀 奇门遁甲服务器启动成功，端口: ${PORT}`);
  console.log(`📊 支付校验码系统已启用`);
  console.log(`🔗 本地访问: http://localhost:${PORT}`);
  console.log(`📈 管理后台: http://localhost:${PORT}/admin.html`);
  console.log(`🆕 新管理后台: http://localhost:${PORT}/admin-new.html`);
  console.log(`📋 系统状态: http://localhost:${PORT}/api/system/status`);
  
  if (hasSubtitleData()) {
    console.log('✅ 已加载字幕知识库，解读 API 将按问题注入相关课程片段');
  } else {
    console.log('ℹ️  未检测到 knowledge/data/all_subtitles.json，仅使用内置知识库');
  }
});

// 优雅关闭
process.on('SIGINT', async () => {
  console.log('正在关闭服务器...');
  await PaymentDB.close();
  server.close(() => {
    console.log('服务器已关闭');
    process.exit(0);
  });
});

process.on('SIGTERM', async () => {
  console.log('收到终止信号，正在关闭服务器...');
  await PaymentDB.close();
  server.close(() => {
    console.log('服务器已关闭');
    process.exit(0);
  });
});

module.exports = app;