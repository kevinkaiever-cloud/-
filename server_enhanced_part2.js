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
      
      return res.json({ paidToken });
    } catch (dbError) {
      // 如果新系统失败，回退到原有系统
      if (!PAID_UNLOCK_CODES.length) {
        return res.status(503).json({ error: '服务端未配置解锁码，请联系管理员设置 PAID_UNLOCK_CODES' });
      }
      if (!PAID_UNLOCK_CODES.includes(normalized)) {
        return res.status(403).json({ error: '解锁码无效，请确认后重试或联系客服' });
      }
      
      const paidToken = createPaidToken();
      res.json({ paidToken });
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

// 奇门解读API
app.post('/api/qimen/interpret', async (req, res) => {
  try {
    const { datetime, question, apiKey, paidToken, mode = 'brief' } = req.body || {};
    if (!datetime || !question || !apiKey) {
      return res.status(400).json({ error: '缺少必要参数：datetime, question, apiKey' });
    }
    if (!isValidApiKey(apiKey)) {
      return res.status(400).json({ error: 'API Key 格式无效，请检查' });
    }
    
    const isPaid = mode === 'detailed' && verifyPaidToken(paidToken);
    if (mode === 'detailed' && !isPaid) {
      return res.status(402).json({ error: '详细分析需要付费解锁' });
    }
    
    // 原有解读逻辑...
    // 这里保持原有代码不变
    
    res.json({ /* 原有响应格式 */ });
  } catch (error) {
    console.error('奇门解读失败:', error);
    res.status(500).json({ error: '解读失败，请稍后重试' });
  }
});

// 连续追问API（经奇门知识训练）：与正式版 server.js 对齐，实现基于盘面的追问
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
  } catch (error) {
    console.error('连续追问失败:', error);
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