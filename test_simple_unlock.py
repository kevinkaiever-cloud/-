#!/usr/bin/env python3
"""
简单测试支付验证系统
"""

import requests
import json

BASE_URL = "http://localhost:3001"

def test_unlock_system():
    print("🔧 测试支付验证系统...\n")
    
    # 1. 测试健康检查
    print("1. 测试健康检查...")
    try:
        resp = requests.get(f"{BASE_URL}/api/health")
        print(f"   ✅ 状态: {resp.status_code}")
        print(f"   📊 响应: {resp.json()}\n")
    except Exception as e:
        print(f"   ❌ 失败: {e}\n")
        return
    
    # 2. 测试解锁码
    print("2. 测试解锁码...")
    unlock_codes = ["test123", "test456", "test789"]
    
    for code in unlock_codes:
        try:
            resp = requests.post(
                f"{BASE_URL}/api/unlock",
                json={"code": code},
                headers={"Content-Type": "application/json"}
            )
            
            if resp.status_code == 200:
                data = resp.json()
                print(f"   ✅ 解锁码 '{code}' 成功!")
                print(f"      Token: {data.get('paidToken', '')[:30]}...\n")
                
                # 保存token用于后续测试
                token = data.get('paidToken')
                test_paid_features(token)
                break
            else:
                print(f"   ❌ 解锁码 '{code}' 失败: {resp.status_code}")
                print(f"      错误: {resp.text}\n")
                
        except Exception as e:
            print(f"   ❌ 请求失败: {e}\n")
    
    # 3. 测试支付验证API
    print("3. 测试支付验证API...")
    try:
        # 先获取一个校验码
        admin_key = "admin-secret-2026"
        resp = requests.post(
            f"{BASE_URL}/api/admin/codes/generate?adminKey={admin_key}",
            json={
                "userId": "test_user",
                "userName": "测试用户",
                "amount": 29.9,
                "paymentMethod": "manual",
                "notes": "测试支付验证",
                "expireDays": 30
            },
            headers={"Content-Type": "application/json"}
        )
        
        if resp.status_code == 200:
            data = resp.json()
            if data.get("success"):
                code = data["data"]["verificationCode"]
                print(f"   ✅ 生成校验码: {code}")
                
                # 验证校验码
                verify_resp = requests.post(
                    f"{BASE_URL}/api/payment/verify",
                    json={"code": code, "userId": "test_user"},
                    headers={"Content-Type": "application/json"}
                )
                
                if verify_resp.status_code == 200:
                    verify_data = verify_resp.json()
                    print(f"   ✅ 验证成功!")
                    print(f"      付费Token: {verify_data['data']['paidToken'][:30]}...")
                else:
                    print(f"   ❌ 验证失败: {verify_resp.status_code}")
                    print(f"      错误: {verify_resp.text}")
            else:
                print(f"   ❌ 生成失败: {data.get('error')}")
        else:
            print(f"   ❌ 生成请求失败: {resp.status_code}")
            
    except Exception as e:
        print(f"   ❌ 测试失败: {e}")
    
    print("\n" + "="*50)
    print("📋 系统访问地址:")
    print(f"   主页面: {BASE_URL}/")
    print(f"   简化管理: {BASE_URL}/admin-simple.html")
    print(f"   直接解锁: {BASE_URL}/direct-unlock.html")
    print(f"   完整测试: {BASE_URL}/test-unlock.html")
    print(f"   系统状态: {BASE_URL}/api/system/status")
    print("="*50)

def test_paid_features(token):
    print("4. 测试付费功能（需要真实DeepSeek API密钥）...")
    print("   ℹ️  注意: 需要有效的DeepSeek API密钥")
    print("   🔗 测试API端点:")
    print("      - POST /api/qimen/interpret (简要/详细分析)")
    print("      - POST /api/qimen/chat (连续追问)")
    print("      - POST /api/stocks/qimen-interpret (股票分析)")
    print("   📝 示例请求:")
    print(f"      paidToken: {token[:30]}...")
    print()

if __name__ == "__main__":
    test_unlock_system()