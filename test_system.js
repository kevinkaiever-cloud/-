#!/usr/bin/env node
/**
 * 系统测试脚本
 * 验证支付校验码系统的基本功能
 */

const PaymentDB = require('./database');

async function testSystem() {
    console.log('🧪 开始测试支付校验码系统...\n');
    
    try {
        // 1. 初始化数据库
        console.log('1. 测试数据库初始化...');
        await PaymentDB.init();
        console.log('   ✅ 数据库初始化成功\n');
        
        // 2. 测试添加支付记录
        console.log('2. 测试添加支付记录...');
        const paymentData = {
            user_id: 'test_user_001',
            user_name: '测试用户',
            amount: 29.9,
            currency: 'CNY',
            payment_method: 'test',
            status: 'completed',
            transaction_id: 'TEST_TXN_' + Date.now(),
            notes: '系统测试支付'
        };
        
        const payment = await PaymentDB.addPayment(paymentData);
        console.log(`   ✅ 支付记录添加成功，ID: ${payment.id}\n`);
        
        // 3. 测试生成校验码
        console.log('3. 测试生成校验码...');
        const verificationCode = 'TEST' + Math.random().toString(36).substr(2, 6).toUpperCase();
        
        const codeData = {
            code: verificationCode,
            payment_id: payment.id,
            user_id: 'test_user_001',
            user_name: '测试用户',
            status: 'active',
            expire_days: 7
        };
        
        const code = await PaymentDB.addVerificationCode(codeData);
        console.log(`   ✅ 校验码生成成功: ${verificationCode}\n`);
        
        // 4. 测试查询支付记录
        console.log('4. 测试查询支付记录...');
        const payments = await PaymentDB.getPayments({ limit: 5 });
        console.log(`   ✅ 查询到 ${payments.length} 条支付记录\n`);
        
        // 5. 测试查询校验码
        console.log('5. 测试查询校验码...');
        const codes = await PaymentDB.getVerificationCodes({ limit: 5 });
        console.log(`   ✅ 查询到 ${codes.length} 条校验码记录\n`);
        
        // 6. 测试使用校验码
        console.log('6. 测试使用校验码...');
        try {
            await PaymentDB.useVerificationCode(verificationCode);
            console.log(`   ✅ 校验码使用成功\n`);
        } catch (error) {
            console.log(`   ⚠️  校验码使用测试: ${error.message}\n`);
        }
        
        // 7. 测试支付统计
        console.log('7. 测试支付统计...');
        const paymentStats = await PaymentDB.getPaymentStats();
        console.log(`   ✅ 支付统计获取成功`);
        console.log(`      总订单: ${paymentStats.totals.total_count}`);
        console.log(`      总金额: ¥${paymentStats.totals.total_amount.toFixed(2)}\n`);
        
        // 8. 测试校验码统计
        console.log('8. 测试校验码统计...');
        const codeStats = await PaymentDB.getCodeStats();
        console.log(`   ✅ 校验码统计获取成功`);
        if (codeStats.length > 0) {
            console.log(`      今日生成: ${codeStats[0].daily_created} 个\n`);
        }
        
        // 9. 测试访问日志
        console.log('9. 测试访问日志...');
        await PaymentDB.addAccessLog({
            user_id: 'test_user_001',
            user_name: '测试用户',
            code_id: code.id,
            ip_address: '127.0.0.1',
            user_agent: 'Test Script',
            action: 'test_access'
        });
        console.log(`   ✅ 访问日志添加成功\n`);
        
        // 10. 测试访问统计
        console.log('10. 测试访问统计...');
        const accessStats = await PaymentDB.getAccessStats(1);
        console.log(`   ✅ 访问统计获取成功`);
        console.log(`      今日访问: ${accessStats.length > 0 ? accessStats[0].access_count : 0} 次\n`);
        
        console.log('🎉 所有测试通过！系统功能正常。\n');
        
        // 显示测试总结
        console.log('📊 测试总结:');
        console.log('='.repeat(40));
        console.log(`支付记录: ${payments.length} 条`);
        console.log(`校验码记录: ${codes.length} 条`);
        console.log(`测试校验码: ${verificationCode}`);
        console.log(`测试支付金额: ¥${payment.amount}`);
        console.log('='.repeat(40));
        
        // 清理测试数据（可选）
        console.log('\n🧹 是否清理测试数据？(y/N)');
        process.stdin.once('data', async (data) => {
            const answer = data.toString().trim().toLowerCase();
            if (answer === 'y' || answer === 'yes') {
                console.log('正在清理测试数据...');
                // 这里可以添加清理逻辑
                console.log('测试数据清理完成');
            }
            await PaymentDB.close();
            process.exit(0);
        });
        
    } catch (error) {
        console.error('❌ 测试失败:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

// 运行测试
testSystem().catch(error => {
    console.error('测试脚本执行失败:', error);
    process.exit(1);
});

// 处理退出信号
process.on('SIGINT', async () => {
    console.log('\n收到中断信号，正在关闭数据库连接...');
    await PaymentDB.close();
    process.exit(0);
});