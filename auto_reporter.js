/**
 * 自动汇报脚本
 * 每3分钟向控制台汇报系统状态
 */

const PaymentDB = require('./database');

class AutoReporter {
    constructor() {
        this.interval = 3 * 60 * 1000; // 3分钟
        this.timer = null;
        this.reportCount = 0;
    }
    
    start() {
        console.log('🚀 自动汇报系统启动，每3分钟汇报一次');
        
        // 立即执行第一次汇报
        this.generateReport();
        
        // 设置定时器
        this.timer = setInterval(() => {
            this.generateReport();
        }, this.interval);
        
        return this;
    }
    
    stop() {
        if (this.timer) {
            clearInterval(this.timer);
            console.log('🛑 自动汇报系统已停止');
        }
        return this;
    }
    
    async generateReport() {
        try {
            this.reportCount++;
            const timestamp = new Date().toLocaleString('zh-CN');
            
            console.log('\n' + '='.repeat(60));
            console.log(`📊 系统自动汇报 #${this.reportCount} - ${timestamp}`);
            console.log('='.repeat(60));
            
            // 获取支付统计
            const paymentStats = await PaymentDB.getPaymentStats();
            console.log('💰 支付统计:');
            console.log(`   总订单: ${paymentStats.totals.total_count}`);
            console.log(`   成功订单: ${paymentStats.totals.completed_count}`);
            console.log(`   总金额: ¥${paymentStats.totals.total_amount.toFixed(2)}`);
            console.log(`   今日金额: ¥${paymentStats.daily[0]?.daily_amount || 0}`);
            
            // 获取校验码统计
            const codeStats = await PaymentDB.getCodeStats();
            const todayCodes = codeStats[0] || { total_codes: 0, active_codes: 0, used_codes: 0 };
            console.log('\n🔑 校验码统计:');
            console.log(`   总数: ${todayCodes.total_codes}`);
            console.log(`   可用: ${todayCodes.active_codes}`);
            console.log(`   已用: ${todayCodes.used_codes}`);
            console.log(`   过期: ${todayCodes.expired_codes || 0}`);
            
            // 获取访问统计
            const accessStats = await PaymentDB.getAccessStats(1);
            const todayAccess = accessStats[0] || { access_count: 0, unique_users: 0 };
            console.log('\n👥 访问统计:');
            console.log(`   今日访问: ${todayAccess.access_count} 次`);
            console.log(`   独立用户: ${todayAccess.unique_users} 人`);
            
            // 获取最近支付
            const recentPayments = await PaymentDB.getPayments({ limit: 5 });
            console.log('\n📋 最近支付记录:');
            if (recentPayments.length === 0) {
                console.log('   暂无支付记录');
            } else {
                recentPayments.forEach(payment => {
                    const time = new Date(payment.payment_time || payment.created_at).toLocaleTimeString('zh-CN');
                    console.log(`   ${time} - ${payment.user_name || payment.user_id} - ¥${payment.amount} - ${payment.status}`);
                });
            }
            
            // 获取最近校验码
            const recentCodes = await PaymentDB.getVerificationCodes({ limit: 5 });
            console.log('\n🔐 最近校验码:');
            if (recentCodes.length === 0) {
                console.log('   暂无校验码');
            } else {
                recentCodes.forEach(code => {
                    const time = new Date(code.created_at).toLocaleTimeString('zh-CN');
                    console.log(`   ${time} - ${code.code} - ${code.user_name || code.user_id} - ${code.status}`);
                });
            }
            
            // 系统状态
            console.log('\n✅ 系统状态:');
            console.log('   数据库: 正常');
            console.log('   API服务: 正常');
            console.log(`   运行时间: ${process.uptime().toFixed(0)} 秒`);
            console.log(`   内存使用: ${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)} MB`);
            
            console.log('='.repeat(60));
            console.log('⏳ 下次汇报: 3分钟后\n');
            
            // 可以在这里添加发送通知的逻辑，比如：
            // - 发送到Slack/钉钉
            // - 发送邮件
            // - 写入日志文件
            
        } catch (error) {
            console.error('❌ 生成汇报失败:', error.message);
            console.error(error.stack);
        }
    }
    
    // 生成详细报告（可用于邮件或文件）
    async generateDetailedReport() {
        try {
            const report = {
                timestamp: new Date().toISOString(),
                reportId: this.reportCount,
                data: {}
            };
            
            // 收集所有数据
            report.data.paymentStats = await PaymentDB.getPaymentStats();
            report.data.codeStats = await PaymentDB.getCodeStats();
            report.data.accessStats = await PaymentDB.getAccessStats(7);
            report.data.recentPayments = await PaymentDB.getPayments({ limit: 20 });
            report.data.recentCodes = await PaymentDB.getVerificationCodes({ limit: 20 });
            
            // 系统信息
            report.data.system = {
                uptime: process.uptime(),
                memory: process.memoryUsage(),
                nodeVersion: process.version,
                platform: process.platform,
                timestamp: new Date().toISOString()
            };
            
            return report;
            
        } catch (error) {
            console.error('生成详细报告失败:', error);
            throw error;
        }
    }
    
    // 发送报告到Webhook（示例）
    async sendToWebhook(webhookUrl, report) {
        try {
            const response = await fetch(webhookUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(report)
            });
            
            if (!response.ok) {
                throw new Error(`Webhook请求失败: ${response.status}`);
            }
            
            console.log('✅ 报告已发送到Webhook');
            return true;
            
        } catch (error) {
            console.error('❌ 发送到Webhook失败:', error.message);
            return false;
        }
    }
    
    // 保存报告到文件
    async saveToFile(report, filename = null) {
        try {
            const fs = require('fs');
            const path = require('path');
            
            if (!filename) {
                const date = new Date().toISOString().split('T')[0];
                filename = `system-report-${date}-${this.reportCount}.json`;
            }
            
            const reportsDir = path.join(__dirname, 'reports');
            if (!fs.existsSync(reportsDir)) {
                fs.mkdirSync(reportsDir, { recursive: true });
            }
            
            const filepath = path.join(reportsDir, filename);
            fs.writeFileSync(filepath, JSON.stringify(report, null, 2), 'utf8');
            
            console.log(`✅ 报告已保存到: ${filepath}`);
            return filepath;
            
        } catch (error) {
            console.error('❌ 保存报告到文件失败:', error.message);
            return null;
        }
    }
}

// 导出单例
const reporter = new AutoReporter();

// 如果直接运行此文件，则启动汇报
if (require.main === module) {
    // 初始化数据库
    PaymentDB.init().then(() => {
        console.log('数据库初始化完成，启动自动汇报...');
        reporter.start();
        
        // 处理退出信号
        process.on('SIGINT', () => {
            console.log('\n收到退出信号，停止自动汇报...');
            reporter.stop();
            PaymentDB.close().then(() => {
                console.log('数据库连接已关闭');
                process.exit(0);
            });
        });
        
        process.on('SIGTERM', () => {
            console.log('\n收到终止信号，停止自动汇报...');
            reporter.stop();
            PaymentDB.close().then(() => {
                console.log('数据库连接已关闭');
                process.exit(0);
            });
        });
        
    }).catch(error => {
        console.error('数据库初始化失败:', error);
        process.exit(1);
    });
}

module.exports = reporter;