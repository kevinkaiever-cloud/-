/**
 * 支付校验码数据库模块
 * 使用SQLite存储支付记录和校验码信息
 */

const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

// 数据库文件路径
const DB_PATH = path.join(__dirname, 'data', 'payments.db');
const DB_DIR = path.join(__dirname, 'data');

// 确保数据目录存在
if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
}

// 创建数据库连接
let db = null;

function initDatabase() {
    return new Promise((resolve, reject) => {
        db = new sqlite3.Database(DB_PATH, (err) => {
            if (err) {
                console.error('数据库连接失败:', err.message);
                reject(err);
                return;
            }
            console.log('✅ 支付数据库连接成功');
            
            // 创建表
            createTables().then(resolve).catch(reject);
        });
    });
}

function createTables() {
    return new Promise((resolve, reject) => {
        const tables = [
            // 支付记录表
            `CREATE TABLE IF NOT EXISTS payments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT NOT NULL,
                user_name TEXT,
                amount REAL NOT NULL,
                currency TEXT DEFAULT 'CNY',
                payment_method TEXT,
                payment_time DATETIME DEFAULT CURRENT_TIMESTAMP,
                status TEXT DEFAULT 'pending', -- pending, completed, failed, refunded
                transaction_id TEXT UNIQUE,
                notes TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,
            
            // 校验码表
            `CREATE TABLE IF NOT EXISTS verification_codes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                code TEXT UNIQUE NOT NULL,
                payment_id INTEGER,
                user_id TEXT,
                user_name TEXT,
                status TEXT DEFAULT 'active', -- active, used, expired, revoked
                used_time DATETIME,
                expire_time DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (payment_id) REFERENCES payments (id)
            )`,
            
            // 看盘访问记录
            `CREATE TABLE IF NOT EXISTS access_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT,
                user_name TEXT,
                code_id INTEGER,
                access_time DATETIME DEFAULT CURRENT_TIMESTAMP,
                ip_address TEXT,
                user_agent TEXT,
                action TEXT, -- view_chart, view_detail, etc.
                FOREIGN KEY (code_id) REFERENCES verification_codes (id)
            )`,
            
            // 管理员操作日志
            `CREATE TABLE IF NOT EXISTS admin_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                admin_id TEXT,
                action TEXT NOT NULL,
                target_type TEXT, -- payment, code, user
                target_id INTEGER,
                details TEXT,
                ip_address TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`
        ];
        
        let completed = 0;
        tables.forEach((sql, index) => {
            db.run(sql, (err) => {
                if (err) {
                    console.error(`创建表 ${index + 1} 失败:`, err.message);
                    reject(err);
                    return;
                }
                completed++;
                if (completed === tables.length) {
                    console.log('✅ 数据库表创建完成');
                    resolve();
                }
            });
        });
    });
}

// 支付相关操作
const PaymentDB = {
    // 初始化数据库
    init: initDatabase,
    
    // 添加支付记录
    addPayment: function(paymentData) {
        return new Promise((resolve, reject) => {
            const {
                user_id,
                user_name,
                amount,
                currency = 'CNY',
                payment_method,
                status = 'pending',
                transaction_id,
                notes
            } = paymentData;
            
            const sql = `
                INSERT INTO payments 
                (user_id, user_name, amount, currency, payment_method, status, transaction_id, notes)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `;
            
            db.run(sql, [
                user_id, user_name, amount, currency, payment_method, status, transaction_id, notes
            ], function(err) {
                if (err) {
                    reject(err);
                } else {
                    resolve({ id: this.lastID, ...paymentData });
                }
            });
        });
    },
    
    // 更新支付状态
    updatePaymentStatus: function(transactionId, status, notes = '') {
        return new Promise((resolve, reject) => {
            const sql = `
                UPDATE payments 
                SET status = ?, notes = COALESCE(?, notes), payment_time = CURRENT_TIMESTAMP
                WHERE transaction_id = ?
            `;
            
            db.run(sql, [status, notes, transactionId], function(err) {
                if (err) {
                    reject(err);
                } else {
                    resolve({ changes: this.changes });
                }
            });
        });
    },
    
    // 获取支付记录
    getPayments: function(options = {}) {
        return new Promise((resolve, reject) => {
            const {
                limit = 100,
                offset = 0,
                status,
                startDate,
                endDate,
                userId
            } = options;
            
            let sql = 'SELECT * FROM payments WHERE 1=1';
            const params = [];
            
            if (status) {
                sql += ' AND status = ?';
                params.push(status);
            }
            
            if (userId) {
                sql += ' AND user_id = ?';
                params.push(userId);
            }
            
            if (startDate) {
                sql += ' AND payment_time >= ?';
                params.push(startDate);
            }
            
            if (endDate) {
                sql += ' AND payment_time <= ?';
                params.push(endDate);
            }
            
            sql += ' ORDER BY payment_time DESC LIMIT ? OFFSET ?';
            params.push(limit, offset);
            
            db.all(sql, params, (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    },
    
    // 获取支付统计
    getPaymentStats: function() {
        return new Promise((resolve, reject) => {
            const sql = `
                SELECT 
                    COUNT(*) as total_count,
                    SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_count,
                    SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_count,
                    SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_count,
                    SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END) as total_amount,
                    strftime('%Y-%m-%d', payment_time) as date,
                    COUNT(*) as daily_count,
                    SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END) as daily_amount
                FROM payments 
                WHERE payment_time IS NOT NULL
                GROUP BY strftime('%Y-%m-%d', payment_time)
                ORDER BY date DESC
                LIMIT 30
            `;
            
            db.all(sql, [], (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    // 计算总计
                    const totals = {
                        total_count: 0,
                        completed_count: 0,
                        pending_count: 0,
                        failed_count: 0,
                        total_amount: 0
                    };
                    
                    rows.forEach(row => {
                        totals.total_count += row.total_count;
                        totals.completed_count += row.completed_count;
                        totals.pending_count += row.pending_count;
                        totals.failed_count += row.failed_count;
                        totals.total_amount += row.total_amount || 0;
                    });
                    
                    resolve({ totals, daily: rows });
                }
            });
        });
    },
    
    // 校验码相关操作
    addVerificationCode: function(codeData) {
        return new Promise((resolve, reject) => {
            const {
                code,
                payment_id,
                user_id,
                user_name,
                status = 'active',
                expire_days = 30
            } = codeData;
            
            // 计算过期时间
            const expireTime = new Date();
            expireTime.setDate(expireTime.getDate() + expire_days);
            
            const sql = `
                INSERT INTO verification_codes 
                (code, payment_id, user_id, user_name, status, expire_time)
                VALUES (?, ?, ?, ?, ?, ?)
            `;
            
            db.run(sql, [
                code, payment_id, user_id, user_name, status, expireTime.toISOString()
            ], function(err) {
                if (err) {
                    reject(err);
                } else {
                    resolve({ id: this.lastID, code, ...codeData });
                }
            });
        });
    },
    
    // 使用校验码
    useVerificationCode: function(code, userId = null) {
        return new Promise((resolve, reject) => {
            const sql = `
                UPDATE verification_codes 
                SET status = 'used', used_time = CURRENT_TIMESTAMP
                WHERE code = ? AND status = 'active' 
                AND (expire_time IS NULL OR expire_time > CURRENT_TIMESTAMP)
            `;
            
            db.run(sql, [code], function(err) {
                if (err) {
                    reject(err);
                } else if (this.changes === 0) {
                    // 检查原因
                    db.get('SELECT * FROM verification_codes WHERE code = ?', [code], (err, row) => {
                        if (err) {
                            reject(err);
                        } else if (!row) {
                            reject(new Error('校验码不存在'));
                        } else if (row.status !== 'active') {
                            reject(new Error(`校验码状态为: ${row.status}`));
                        } else if (row.expire_time && new Date(row.expire_time) < new Date()) {
                            reject(new Error('校验码已过期'));
                        } else {
                            reject(new Error('未知错误'));
                        }
                    });
                } else {
                    resolve({ success: true, code });
                }
            });
        });
    },
    
    // 获取校验码信息
    getVerificationCode: function(code) {
        return new Promise((resolve, reject) => {
            const sql = `
                SELECT vc.*, p.amount, p.payment_method, p.payment_time
                FROM verification_codes vc
                LEFT JOIN payments p ON vc.payment_id = p.id
                WHERE vc.code = ?
            `;
            
            db.get(sql, [code], (err, row) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(row);
                }
            });
        });
    },
    
    // 获取所有校验码
    getVerificationCodes: function(options = {}) {
        return new Promise((resolve, reject) => {
            const {
                limit = 100,
                offset = 0,
                status,
                userId
            } = options;
            
            let sql = `
                SELECT vc.*, p.amount, p.payment_method, p.payment_time, p.user_name as payer_name
                FROM verification_codes vc
                LEFT JOIN payments p ON vc.payment_id = p.id
                WHERE 1=1
            `;
            const params = [];
            
            if (status) {
                sql += ' AND vc.status = ?';
                params.push(status);
            }
            
            if (userId) {
                sql += ' AND vc.user_id = ?';
                params.push(userId);
            }
            
            sql += ' ORDER BY vc.created_at DESC LIMIT ? OFFSET ?';
            params.push(limit, offset);
            
            db.all(sql, params, (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    },
    
    // 获取校验码统计
    getCodeStats: function() {
        return new Promise((resolve, reject) => {
            const sql = `
                SELECT 
                    COUNT(*) as total_codes,
                    SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_codes,
                    SUM(CASE WHEN status = 'used' THEN 1 ELSE 0 END) as used_codes,
                    SUM(CASE WHEN status = 'expired' THEN 1 ELSE 0 END) as expired_codes,
                    SUM(CASE WHEN status = 'revoked' THEN 1 ELSE 0 END) as revoked_codes,
                    strftime('%Y-%m-%d', created_at) as date,
                    COUNT(*) as daily_created
                FROM verification_codes 
                GROUP BY strftime('%Y-%m-%d', created_at)
                ORDER BY date DESC
                LIMIT 30
            `;
            
            db.all(sql, [], (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    },
    
    // 添加访问日志
    addAccessLog: function(logData) {
        return new Promise((resolve, reject) => {
            const {
                user_id,
                user_name,
                code_id,
                ip_address,
                user_agent,
                action
            } = logData;
            
            const sql = `
                INSERT INTO access_logs 
                (user_id, user_name, code_id, ip_address, user_agent, action)
                VALUES (?, ?, ?, ?, ?, ?)
            `;
            
            db.run(sql, [
                user_id, user_name, code_id, ip_address, user_agent, action
            ], function(err) {
                if (err) {
                    reject(err);
                } else {
                    resolve({ id: this.lastID });
                }
            });
        });
    },
    
    // 获取访问统计
    getAccessStats: function(days = 7) {
        return new Promise((resolve, reject) => {
            const sql = `
                SELECT 
                    strftime('%Y-%m-%d', access_time) as date,
                    COUNT(*) as access_count,
                    COUNT(DISTINCT user_id) as unique_users,
                    COUNT(DISTINCT code_id) as unique_codes
                FROM access_logs 
                WHERE access_time >= date('now', ?)
                GROUP BY strftime('%Y-%m-%d', access_time)
                ORDER BY date DESC
            `;
            
            db.all(sql, [`-${days} days`], (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    },
    
    // 添加管理员日志
    addAdminLog: function(logData) {
        return new Promise((resolve, reject) => {
            const {
                admin_id,
                action,
                target_type,
                target_id,
                details,
                ip_address
            } = logData;
            
            const sql = `
                INSERT INTO admin_logs 
                (admin_id, action, target_type, target_id, details, ip_address)
                VALUES (?, ?, ?, ?, ?, ?)
            `;
            
            db.run(sql, [
                admin_id, action, target_type, target_id, details, ip_address
            ], function(err) {
                if (err) {
                    reject(err);
                } else {
                    resolve({ id: this.lastID });
                }
            });
        });
    },
    
    // 关闭数据库连接
    close: function() {
        return new Promise((resolve, reject) => {
            if (db) {
                db.close((err) => {
                    if (err) {
                        reject(err);
                    } else {
                        console.log('数据库连接已关闭');
                        resolve();
                    }
                });
            } else {
                resolve();
            }
        });
    }
};

module.exports = PaymentDB;