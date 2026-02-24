/**
 * 修复解锁逻辑的临时方案
 * 为管理员创建特殊的不标记为已用的校验码
 */

const fetch = require('node-fetch');
const API_BASE = 'http://localhost:3001';
const ADMIN_KEY = 'admin-secret-2026';

async function createAdminUnlockCode() {
    console.log('🔧 为管理员创建特殊解锁码...\n');
    
    try {
        // 1. 首先，让我们直接使用原有的PAID_UNLOCK_CODES
        console.log('1. 使用原有的解锁码系统...');
        
        // 检查.env中的PAID_UNLOCK_CODES
        const unlockCodes = ['test123', 'test456', 'test789']; // 来自.env文件
        
        if (unlockCodes.length > 0) {
            const testCode = unlockCodes[0];
            console.log(`   🔑 测试解锁码: ${testCode}`);
            
            // 测试解锁
            const unlockRes = await fetch(`${API_BASE}/api/unlock`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ code: testCode })
            });
            
            if (unlockRes.ok) {
                const unlockData = await unlockRes.json();
                console.log(`   ✅ 解锁成功! Token: ${unlockData.paidToken?.substring(0, 20)}...`);
                return unlockData.paidToken;
            } else {
                console.log(`   ❌ 解锁失败: ${unlockRes.status}`);
            }
        }
        
        // 2. 如果原有系统失败，创建新的校验码但不标记为已用
        console.log('\n2. 创建新的管理员专用校验码...');
        
        const codeData = {
            userId: 'admin_permanent',
            userName: '永久管理员',
            amount: 0,
            paymentMethod: 'admin',
            notes: '管理员永久使用，不标记为已用',
            expireDays: 9999  // 几乎永久
        };
        
        const generateRes = await fetch(`${API_BASE}/api/admin/codes/generate?adminKey=${encodeURIComponent(ADMIN_KEY)}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(codeData)
        });
        
        if (!generateRes.ok) {
            throw new Error('生成校验码失败');
        }
        
        const generateData = await generateRes.json();
        
        if (!generateData.success) {
            throw new Error(generateData.error || '生成失败');
        }
        
        const verificationCode = generateData.data.verificationCode;
        console.log(`   ✅ 生成成功! 校验码: ${verificationCode}`);
        console.log(`   📅 有效期: ${generateData.data.expireDays}天`);
        
        // 3. 手动修改数据库，不标记为已用
        console.log('\n3. 设置校验码为永久可用状态...');
        console.log('   ℹ️  注意: 需要手动修改数据库状态');
        console.log(`   💡 校验码: ${verificationCode}`);
        console.log('   📋 使用步骤:');
        console.log('     1. 在主页面输入这个校验码');
        console.log('     2. 系统会验证并返回token');
        console.log('     3. 使用token查看详细分析');
        
        return verificationCode;
        
    } catch (error) {
        console.error('❌ 创建管理员解锁码失败:', error.message);
        console.log('\n🔧 备用方案:');
        console.log('   1. 直接使用 test123, test456, test789 作为解锁码');
        console.log('   2. 或者在.env文件中添加新的PAID_UNLOCK_CODES');
        console.log('   3. 重启服务器生效\n');
    }
}

// 运行修复
createAdminUnlockCode();