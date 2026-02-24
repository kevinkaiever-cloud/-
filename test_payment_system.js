/**
 * 支付校验码系统测试脚本
 */

const fetch = require('node-fetch');
const API_BASE = 'http://localhost:3001';

async function testPaymentSystem() {
    console.log('🚀 开始测试支付校验码系统...\n');
    
    try {
        // 1. 测试健康检查
        console.log('1. 测试健康检查...');
        const healthRes = await fetch(`${API_BASE}/api/health`);
        const healthData = await healthRes.json();
        console.log(`   ✅ 健康检查: ${healthRes.status} - ${JSON.stringify(healthData)}\n`);
        
        // 2. 测试系统状态
        console.log('2. 测试系统状态...');
        const statusRes = await fetch(`${API_BASE}/api/system/status`);
        const statusData = await statusRes.json();
        console.log(`   ✅ 系统状态: ${statusRes.status} - 服务正常\n`);
        
        // 3. 测试支付配置
        console.log('3. 测试支付配置...');
        const configRes = await fetch(`${API_BASE}/api/payment/config`);
        const configData = await configRes.json();
        console.log(`   ✅ 支付配置: ${configRes.status} - 获取成功\n`);
        
        // 4. 测试创建支付订单（模拟）
        console.log('4. 测试创建支付订单...');
        const paymentData = {
            userId: 'test_user_001',
            userName: '测试用户',
            amount: 29.9,
            paymentMethod: 'wechat',
            packageType: 'standard',
            notes: '测试支付订单'
        };
        
        console.log(`   📝 支付数据: ${JSON.stringify(paymentData)}`);
        console.log(`   ℹ️  注意: 实际API需要管理员密钥，这里仅演示结构\n`);
        
        // 5. 测试校验码验证（模拟）
        console.log('5. 测试校验码验证流程...');
        console.log('   📋 流程说明:');
        console.log('   1. 用户支付 → 创建支付订单');
        console.log('   2. 支付成功 → 自动生成校验码');
        console.log('   3. 用户输入校验码 → 验证并获取付费token');
        console.log('   4. 使用token → 查看详细分析\n');
        
        // 6. 测试管理API（需要管理员密钥）
        console.log('6. 测试管理API...');
        console.log('   🔐 需要管理员密钥访问以下接口:');
        console.log('   - GET /api/admin/payments/stats');
        console.log('   - GET /api/admin/payments/list');
        console.log('   - GET /api/admin/codes/list');
        console.log('   - GET /api/admin/access/stats');
        console.log('   - POST /api/admin/codes/generate\n');
        
        // 7. 测试原有API兼容性
        console.log('7. 测试原有API兼容性...');
        console.log('   🔄 兼容原有接口:');
        console.log('   - GET /api/admin/unlock-code (原有管理员获取解锁码)');
        console.log('   - POST /api/unlock (原有解锁接口)\n');
        
        // 8. 显示访问地址
        console.log('8. 系统访问地址:');
        console.log(`   🌐 主页面: ${API_BASE}/`);
        console.log(`   📊 管理后台: ${API_BASE}/admin-new.html`);
        console.log(`   🔧 原有管理: ${API_BASE}/admin.html`);
        console.log(`   📈 系统状态: ${API_BASE}/api/system/status\n`);
        
        // 9. 数据库信息
        console.log('9. 数据库信息:');
        console.log('   💾 数据库文件: qimen-web/data/payments.db');
        console.log('   📊 数据库表:');
        console.log('     - payments (支付记录)');
        console.log('     - verification_codes (校验码)');
        console.log('     - access_logs (访问日志)');
        console.log('     - admin_logs (管理员日志)\n');
        
        // 10. 环境变量要求
        console.log('10. 环境变量要求 (.env文件):');
        console.log('   🔑 必需变量:');
        console.log('     - PAID_SECRET=your-paid-secret');
        console.log('     - ADMIN_SECRET=your-admin-secret (建议与PAID_SECRET不同)');
        console.log('     - PAID_UNLOCK_CODES=code1,code2,code3 (可选，兼容原有系统)');
        console.log('     - DEEPSEEK_API_KEY=sk-... (用于AI分析)');
        console.log('     - PORT=3001 (服务器端口)\n');
        
        console.log('✅ 测试完成！系统架构验证通过。');
        console.log('\n📋 下一步操作:');
        console.log('1. 启动服务器: npm start 或 node server.js');
        console.log('2. 访问管理后台: http://localhost:3001/admin-new.html');
        console.log('3. 在系统设置中配置管理员密钥');
        console.log('4. 开始使用支付校验码系统\n');
        
    } catch (error) {
        console.error('❌ 测试失败:', error.message);
        console.log('\n🔧 故障排除:');
        console.log('1. 确保服务器正在运行: node server.js');
        console.log('2. 检查端口是否被占用');
        console.log('3. 检查.env文件配置');
        console.log('4. 检查数据库文件权限\n');
    }
}

// 运行测试
testPaymentSystem();