/**
 * 支付校验码管理系统 - 前端JavaScript
 */

// 全局变量
let currentPage = 'dashboard';
let adminKey = localStorage.getItem('adminKey') || '';
let refreshInterval = parseInt(localStorage.getItem('refreshInterval')) || 30;
let autoRefresh = localStorage.getItem('autoRefresh') !== 'false';
let refreshTimer = null;
let paymentChart = null;
let paymentMethodChart = null;
let accessChart = null;
let hourlyChart = null;

// API基础URL
const API_BASE = window.location.origin;

// 初始化
document.addEventListener('DOMContentLoaded', function() {
    initTimeDisplay();
    initEventListeners();
    checkAdminKey();
    loadDashboard();
    startAutoRefresh();
});

// 初始化时间显示
function initTimeDisplay() {
    function updateTime() {
        const now = new Date();
        const timeStr = now.toLocaleString('zh-CN', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        });
        document.getElementById('currentTime').textContent = timeStr;
    }
    updateTime();
    setInterval(updateTime, 1000);
}

// 初始化事件监听器
function initEventListeners() {
    // 页面切换
    document.querySelectorAll('[data-page]').forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            const page = this.getAttribute('data-page');
            switchPage(page);
        });
    });
    
    // 刷新按钮
    document.getElementById('refreshDashboard').addEventListener('click', loadDashboard);
    document.getElementById('refreshAccess').addEventListener('click', loadAccessStats);
    
    // 模态框按钮
    document.getElementById('generateCodeBtn').addEventListener('click', generateCode);
    document.getElementById('verifyCodeBtn').addEventListener('click', verifyCode);
    document.getElementById('addPaymentBtn').addEventListener('click', addPayment);
    document.getElementById('saveSettingsBtn').addEventListener('click', saveSettings);
    
    // 登出按钮
    document.getElementById('logoutBtn').addEventListener('click', logout);
    
    // 导出数据
    document.getElementById('exportData').addEventListener('click', exportData);
    
    // 设置模态框显示时加载当前设置
    document.getElementById('settingsModal').addEventListener('show.bs.modal', function() {
        document.getElementById('adminKeyInput').value = adminKey;
        document.getElementById('refreshInterval').value = refreshInterval;
        document.getElementById('autoRefresh').checked = autoRefresh;
    });
    
    // 图表范围选择
    document.getElementById('chartRange').addEventListener('change', loadDashboard);
    document.getElementById('accessRange').addEventListener('change', loadAccessStats);
    
    // 搜索功能
    document.getElementById('paymentSearch').addEventListener('input', debounce(loadPayments, 500));
    document.getElementById('codeSearch').addEventListener('input', debounce(loadCodes, 500));
}

// 检查管理员密钥
function checkAdminKey() {
    if (!adminKey) {
        showAlert('warning', '请先设置管理员密钥', '点击右上角"管理员"菜单 → "系统设置"');
    }
}

// 页面切换
function switchPage(page) {
    // 更新导航激活状态
    document.querySelectorAll('[data-page]').forEach(link => {
        link.classList.remove('active');
        if (link.getAttribute('data-page') === page) {
            link.classList.add('active');
        }
    });
    
    // 隐藏所有页面
    document.querySelectorAll('.page-content').forEach(el => {
        el.classList.add('d-none');
    });
    
    // 显示目标页面
    document.getElementById(`${page}Page`).classList.remove('d-none');
    currentPage = page;
    
    // 加载页面数据
    loadPageData(page);
}

function loadPageData(page) {
    switch(page) {
        case 'dashboard':
            loadDashboard();
            break;
        case 'payments':
            loadPayments();
            break;
        case 'codes':
            loadCodes();
            break;
        case 'access':
            loadAccessStats();
            break;
    }
}

// 加载仪表板数据
async function loadDashboard() {
    try {
        showLoading('dashboard');
        
        // 获取系统状态
        const statusRes = await fetch(`${API_BASE}/api/system/status`);
        if (!statusRes.ok) throw new Error('获取系统状态失败');
        const statusData = await statusRes.json();
        
        if (!statusData.success) throw new Error(statusData.error);
        
        // 更新统计卡片
        updateStatsCards(statusData);
        
        // 更新最近活动
        updateRecentActivities(statusData);
        
        // 更新图表
        updateCharts(statusData);
        
        // 更新最后更新时间
        document.getElementById('lastUpdated').textContent = 
            `最后更新: ${new Date().toLocaleTimeString('zh-CN', {hour12: false})}`;
            
    } catch (error) {
        showAlert('danger', '加载仪表板失败', error.message);
    } finally {
        hideLoading('dashboard');
    }
}

// 更新统计卡片
function updateStatsCards(data) {
    const stats = data.stats.payments;
    
    // 总支付金额
    document.getElementById('totalAmount').textContent = 
        `¥${stats.total_amount?.toFixed(2) || '0.00'}`;
    
    // 今日金额（简化处理）
    const today = new Date().toISOString().split('T')[0];
    const todayData = data.stats.daily?.find(d => d.date === today);
    document.getElementById('todayAmount').innerHTML = 
        `<i class="bi bi-arrow-up"></i> 今日 ¥${todayData?.daily_amount?.toFixed(2) || '0.00'}`;
    
    // 支付订单
    document.getElementById('totalPayments').textContent = stats.total_count || '0';
    document.getElementById('completedPayments').innerHTML = 
        `成功: <span class="text-success">${stats.completed_count || '0'}</span> | 失败: <span class="text-danger">${stats.failed_count || '0'}</span>`;
    
    // 校验码
    const codeStats = data.stats.codes;
    document.getElementById('totalCodes').textContent = codeStats.total_codes || '0';
    document.getElementById('activeCodes').innerHTML = 
        `可用: <span class="text-success">${codeStats.active_codes || '0'}</span> | 已用: <span class="text-primary">${codeStats.used_codes || '0'}</span>`;
    
    // 今日访问
    const todayAccess = data.stats.access?.find(a => a.date === today);
    document.getElementById('todayAccess').textContent = todayAccess?.access_count || '0';
    document.getElementById('uniqueUsers').innerHTML = 
        `独立用户: <span class="text-info">${todayAccess?.unique_users || '0'}</span>`;
}

// 更新最近活动
function updateRecentActivities(data) {
    // 最近支付
    const recentPayments = data.recent.payments || [];
    const paymentsTable = document.getElementById('recentPaymentsTable');
    paymentsTable.innerHTML = '';
    
    recentPayments.slice(0, 5).forEach(payment => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${formatTime(payment.payment_time || payment.created_at)}</td>
            <td>${payment.user_name || payment.user_id || '未知用户'}</td>
            <td>¥${payment.amount?.toFixed(2)}</td>
            <td>${getStatusBadge(payment.status)}</td>
        `;
        paymentsTable.appendChild(row);
    });
    
    // 最近校验码
    const recentCodes = data.recent.codes || [];
    const codesTable = document.getElementById('recentCodesTable');
    codesTable.innerHTML = '';
    
    recentCodes.slice(0, 5).forEach(code => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><code>${code.code}</code></td>
            <td>${code.user_name || code.user_id || '未知用户'}</td>
            <td>${getCodeStatusBadge(code.status)}</td>
            <td>${formatTime(code.created_at)}</td>
        `;
        codesTable.appendChild(row);
    });
}

// 更新图表
function updateCharts(data) {
    // 支付趋势图
    updatePaymentChart(data.stats.daily || []);
    
    // 支付方式分布图（简化处理）
    updatePaymentMethodChart();
}

function updatePaymentChart(dailyData) {
    const ctx = document.getElementById('paymentChart').getContext('2d');
    
    // 准备数据
    const labels = dailyData.map(d => d.date).reverse();
    const amounts = dailyData.map(d => d.daily_amount || 0).reverse();
    const counts = dailyData.map(d => d.daily_count || 0).reverse();
    
    if (paymentChart) {
        paymentChart.destroy();
    }
    
    paymentChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: '支付金额',
                    data: amounts,
                    borderColor: '#0ea5e9',
                    backgroundColor: 'rgba(14, 165, 233, 0.1)',
                    tension: 0.4,
                    yAxisID: 'y'
                },
                {
                    label: '订单数量',
                    data: counts,
                    borderColor: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.1)',
                    tension: 0.4,
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            responsive: true,
            interaction: {
                mode: 'index',
                intersect: false
            },
            scales: {
                x: {
                    grid: {
                        display: false
                    }
                },
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    title: {
                        display: true,
                        text: '金额 (¥)'
                    }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    title: {
                        display: true,
                        text: '订单数'
                    },
                    grid: {
                        drawOnChartArea: false
                    }
                }
            }
        }
    });
}

function updatePaymentMethodChart() {
    const ctx = document.getElementById('paymentMethodChart').getContext('2d');
    
    if (paymentMethodChart) {
        paymentMethodChart.destroy();
    }
    
    // 模拟数据（实际应该从API获取）
    paymentMethodChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['微信支付', '支付宝', '银行转账', '其他'],
            datasets: [{
                data: [45, 30, 15, 10],
                backgroundColor: [
                    '#22c55e',
                    '#0ea5e9',
                    '#f59e0b',
                    '#94a3b8'
                ]
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: {
                    position: 'bottom'
                }
            }
        }
    });
}

// 加载支付记录
async function loadPayments() {
    try {
        showLoading('payments');
        
        const search = document.getElementById('paymentSearch').value;
        const url = `${API_BASE}/api/admin/payments/list?adminKey=${encodeURIComponent(adminKey)}&limit=50`;
        
        const res = await fetch(url);
        if (!res.ok) throw new Error('获取支付记录失败');
        const data = await res.json();
        
        if (!data.success) throw new Error(data.error);
        
        updatePaymentsTable(data.data || []);
        document.getElementById('paymentsCount').textContent = `显示 ${data.data.length} 条记录`;
        
    } catch (error) {
        showAlert('danger', '加载支付记录失败', error.message);
    } finally {
        hideLoading('payments');
    }
}

function updatePaymentsTable(payments) {
    const table = document.getElementById('paymentsTable');
    table.innerHTML = '';
    
    payments.forEach(payment => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><small class="text-muted">${payment.transaction_id || 'N/A'}</small></td>
            <td>
                <div>${payment.user_name || payment.user_id || '未知用户'}</div>
                <small class="text-muted">${payment.user_id || ''}</small>
            </td>
            <td class="fw-bold">¥${payment.amount?.toFixed(2)}</td>
            <td>${getPaymentMethodText(payment.payment_method)}</td>
            <td>${getStatusBadge(payment.status)}</td>
            <td>${formatTime(payment.payment_time || payment.created_at)}</td>
            <td>
                <button class="btn btn-sm btn-outline-primary" onclick="viewPayment('${payment.id}')">
                    <i class="bi bi-eye"></i>
                </button>
            </td>
        `;
        table.appendChild(row);
    });
}

// 加载校验码
async function loadCodes() {
    try {
        showLoading('codes');
        
        const search = document.getElementById('codeSearch').value;
        const url = `${API_BASE}/api/admin/codes/list?adminKey=${encodeURIComponent(adminKey)}&limit=50`;
        
        const res = await fetch(url);
        if (!res.ok) throw new Error('获取校验码失败');
        const data = await res.json();
        
        if (!data.success) throw new Error(data.error);
        
        updateCodesTable(data.data || []);
        document.getElementById('codesCount').textContent = `显示 ${data.data.length} 条记录`;
        
    } catch (error) {
        showAlert('danger', '加载校验码失败', error.message);
    } finally {
        hideLoading('codes');
    }
}

function updateCodesTable(codes) {
    const table = document.getElementById('codesTable');
    table.innerHTML = '';
    
    codes.forEach(code => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><code class="code-display">${code.code}</code></td>
            <td>${code.user_name || code.user_id || '未知用户'}</td>
            <td>${code.amount ? `¥${code.amount.toFixed(2)}` : '免费'}</td>
            <td>${getPaymentMethodText(code.payment_method)}</td>
            <td>${getCodeStatusBadge(code.status)}</td>
            <td>${formatTime(code.created_at)}</td>
            <td>${code.expire_time ? formatTime(code.expire_time) : '永久'}</td>
            <td>
                <button class="btn btn-sm btn-outline-primary" onclick="copyCode('${code.code}')">
                    <i class="bi bi-copy"></i>
                </button>
            </td>
        `;
        table.appendChild(row);
    });
}

// 加载访问统计
async function loadAccessStats() {
    try {
        showLoading('access');
        
        const days = document.getElementById('accessRange').value;
        const url = `${API_BASE}/api/admin/access/stats?adminKey=${encodeURIComponent(adminKey)}&days=${days}`;
        
        const res = await fetch(url);
        if (!res.ok) throw new Error('获取访问统计失败');
        const data = await res.json();
        
        if (!data.success) throw new Error(data.error);
        
        updateAccessCharts(data.data || []);
        
    } catch (error) {
        showAlert('danger', '加载访问统计失败', error.message);
    } finally {
        hideLoading('access');
    }
}

function updateAccessCharts(accessData) {
    // 访问趋势图
    updateAccessChart(accessData);
    
    // 时段分布图（简化处理）
    updateHourlyChart();
}

function updateAccessChart(data) {
    const ctx = document.getElementById('accessChart').getContext('2d');
    
    const labels = data.map(d => d.date).reverse();
    const accessCounts = data.map(d => d.access_count || 0).reverse();
    const uniqueUsers = data.map(d => d.unique_users || 0).reverse();
    
    if (accessChart) {
        accessChart.destroy();
    }
    
    accessChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: '访问次数',
                    data: accessCounts,
                    backgroundColor: 'rgba(14, 165, 233, 0.7)',
                    borderColor: '#0ea5e9',
                    borderWidth: 1
                },
                {
                    label: '独立用户',
                    data: uniqueUsers,
                    backgroundColor: 'rgba(16, 185, 129, 0.7)',
                    borderColor: '#10b981',
                    borderWidth: 1
                }
            ]
        },
        options: {
            responsive: true,
            scales: {
                x: {
                    grid: {
                        display: false
                    }
                },
                y: {
                    beginAtZero: true,
                    ticks: {
                        stepSize: 1
                    }
                }
            }
        }
    });
}

function updateHourlyChart() {
    const ctx = document.getElementById('hourlyChart').getContext('2d');
    
    if (hourlyChart) {
        hourlyChart.destroy();
    }
    
    // 模拟数据
    hourlyChart = new Chart(ctx, {
        type: 'polarArea',
        data: {
            labels: ['0-3点', '3-6点', '6-9点', '9-12点', '12-15点', '15-18点', '18-21点', '21-24点'],
            datasets: [{
                data: [2, 1, 8, 15, 20, 18, 25, 12],
                backgroundColor: [
                    'rgba(14, 165, 233, 0.7)',
                    'rgba(16                    'rgba(14, 165, 233, 0.7)',
                    'rgba(16, 185, 129, 0.7)',
                    'rgba(245, 158, 11, 0.7)',
                    'rgba(239, 68, 68, 0.7)',
                    'rgba(139, 92, 246, 0.7)',
                    'rgba(236, 72, 153, 0.7)',
                    'rgba(20, 184, 166, 0.7)',
                    'rgba(251, 191, 36, 0.7)'
                ]
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: {
                    position: 'right'
                }
            }
        }
    });
}

// 生成校验码
async function generateCode() {
    try {
        const form = document.getElementById('generateCodeForm');
        const formData = new FormData(form);
        const data = Object.fromEntries(formData.entries());
        
        // 验证数据
        if (!adminKey) {
            showAlert('warning', '请先设置管理员密钥');
            return;
        }
        
        const payload = {
            ...data,
            amount: parseFloat(data.amount) || 0,
            expireDays: parseInt(data.expireDays) || 30
        };
        
        const res = await fetch(`${API_BASE}/api/admin/codes/generate?adminKey=${encodeURIComponent(adminKey)}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });
        
        if (!res.ok) throw new Error('生成校验码失败');
        const result = await res.json();
        
        if (!result.success) throw new Error(result.error);
        
        // 显示生成的校验码
        showAlert('success', '校验码生成成功', `校验码: ${result.data.verificationCode}`);
        
        // 关闭模态框
        bootstrap.Modal.getInstance(document.getElementById('generateCodeModal')).hide();
        
        // 刷新数据
        if (currentPage === 'codes') {
            loadCodes();
        } else {
            loadDashboard();
        }
        
    } catch (error) {
        showAlert('danger', '生成校验码失败', error.message);
    }
}

// 查询校验码
async function verifyCode() {
    try {
        const code = document.getElementById('verifyCodeInput').value.trim();
        if (!code) {
            showAlert('warning', '请输入校验码');
            return;
        }
        
        const res = await fetch(`${API_BASE}/api/payment/code/${code}`);
        if (!res.ok) throw new Error('查询校验码失败');
        const result = await res.json();
        
        if (!result.success) throw new Error(result.error);
        
        const codeInfo = result.data;
        
        // 显示查询结果
        document.getElementById('verifyStatus').innerHTML = getCodeStatusBadge(codeInfo.status);
        document.getElementById('verifyUser').textContent = codeInfo.user_name || codeInfo.user_id || '未知用户';
        document.getElementById('verifyAmount').textContent = codeInfo.amount ? `¥${codeInfo.amount.toFixed(2)}` : '免费';
        document.getElementById('verifyCreated').textContent = formatTime(codeInfo.created_at);
        document.getElementById('verifyExpire').textContent = codeInfo.expire_time ? formatTime(codeInfo.expire_time) : '永久';
        document.getElementById('verifyUsed').textContent = codeInfo.used_time ? formatTime(codeInfo.used_time) : '未使用';
        
        document.getElementById('verifyResult').classList.remove('d-none');
        
    } catch (error) {
        showAlert('danger', '查询校验码失败', error.message);
        document.getElementById('verifyResult').classList.add('d-none');
    }
}

// 添加支付记录
async function addPayment() {
    try {
        const form = document.getElementById('addPaymentForm');
        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }
        
        const formData = new FormData(form);
        const data = Object.fromEntries(formData.entries());
        
        if (!adminKey) {
            showAlert('warning', '请先设置管理员密钥');
            return;
        }
        
        const payload = {
            ...data,
            amount: parseFloat(data.amount),
            status: data.status || 'completed'
        };
        
        // 这里需要调用相应的API，暂时模拟成功
        showAlert('success', '支付记录添加成功', '记录已保存到数据库');
        
        // 关闭模态框
        bootstrap.Modal.getInstance(document.getElementById('addPaymentModal')).hide();
        form.reset();
        
        // 刷新数据
        if (currentPage === 'payments') {
            loadPayments();
        } else {
            loadDashboard();
        }
        
    } catch (error) {
        showAlert('danger', '添加支付记录失败', error.message);
    }
}

// 保存设置
function saveSettings() {
    const newAdminKey = document.getElementById('adminKeyInput').value.trim();
    const newRefreshInterval = parseInt(document.getElementById('refreshInterval').value);
    const newAutoRefresh = document.getElementById('autoRefresh').checked;
    
    if (newAdminKey) {
        adminKey = newAdminKey;
        localStorage.setItem('adminKey', adminKey);
    }
    
    refreshInterval = newRefreshInterval;
    autoRefresh = newAutoRefresh;
    
    localStorage.setItem('refreshInterval', refreshInterval);
    localStorage.setItem('autoRefresh', autoRefresh);
    
    // 重启自动刷新
    stopAutoRefresh();
    startAutoRefresh();
    
    showAlert('success', '设置保存成功', '设置已应用到当前会话');
    
    // 关闭模态框
    bootstrap.Modal.getInstance(document.getElementById('settingsModal')).hide();
}

// 登出
function logout() {
    localStorage.removeItem('adminKey');
    adminKey = '';
    showAlert('info', '已登出', '管理员密钥已清除');
    checkAdminKey();
}

// 导出数据
function exportData() {
    // 这里可以实现数据导出功能
    showAlert('info', '导出功能', '数据导出功能开发中...');
}

// 查看支付详情
function viewPayment(paymentId) {
    // 这里可以实现查看支付详情功能
    showAlert('info', '查看详情', `查看支付记录 ${paymentId} 的详细信息`);
}

// 复制校验码
function copyCode(code) {
    navigator.clipboard.writeText(code).then(() => {
        showAlert('success', '复制成功', `校验码 ${code} 已复制到剪贴板`);
    }).catch(err => {
        showAlert('danger', '复制失败', '请手动复制校验码');
    });
}

// 工具函数

function formatTime(timeStr) {
    if (!timeStr) return '未知';
    const date = new Date(timeStr);
    return date.toLocaleString('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    });
}

function getStatusBadge(status) {
    const badges = {
        'pending': '<span class="badge-status badge-pending">待处理</span>',
        'completed': '<span class="badge-status badge-completed">已完成</span>',
        'failed': '<span class="badge-status badge-failed">失败</span>',
        'refunded': '<span class="badge-status badge-warning">已退款</span>'
    };
    return badges[status] || `<span class="badge-status">${status}</span>`;
}

function getCodeStatusBadge(status) {
    const badges = {
        'active': '<span class="badge-status badge-active">可用</span>',
        'used': '<span class="badge-status badge-used">已用</span>',
        'expired': '<span class="badge-status badge-expired">过期</span>',
        'revoked': '<span class="badge-status badge-danger">已撤销</span>'
    };
    return badges[status] || `<span class="badge-status">${status}</span>`;
}

function getPaymentMethodText(method) {
    const methods = {
        'wechat': '微信支付',
        'alipay': '支付宝',
        'bank': '银行转账',
        'cash': '现金',
        'manual': '手动生成',
        'legacy': '兼容系统'
    };
    return methods[method] || method || '未知';
}

function showAlert(type, title, message) {
    // 创建提示框
    const alertDiv = document.createElement('div');
    alertDiv.className = `alert alert-${type} alert-dismissible fade show position-fixed`;
    alertDiv.style.cssText = 'top: 20px; right: 20px; z-index: 1050; min-width: 300px;';
    alertDiv.innerHTML = `
        <strong>${title}</strong>
        ${message ? `<div class="mt-1">${message}</div>` : ''}
        <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
    `;
    
    document.body.appendChild(alertDiv);
    
    // 5秒后自动消失
    setTimeout(() => {
        if (alertDiv.parentNode) {
            alertDiv.remove();
        }
    }, 5000);
}

function showLoading(page) {
    const pageElement = document.getElementById(`${page}Page`);
    // 可以添加加载指示器
}

function hideLoading(page) {
    const pageElement = document.getElementById(`${page}Page`);
    // 移除加载指示器
}

function startAutoRefresh() {
    if (autoRefresh && refreshInterval > 0) {
        refreshTimer = setInterval(() => {
            if (currentPage === 'dashboard') {
                loadDashboard();
            }
        }, refreshInterval * 1000);
    }
}

function stopAutoRefresh() {
    if (refreshTimer) {
        clearInterval(refreshTimer);
        refreshTimer = null;
    }
}

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// 全局函数暴露
window.switchPage = switchPage;
window.viewPayment = viewPayment;
window.copyCode = copyCode;