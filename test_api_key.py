#!/usr/bin/env python3
"""
测试DeepSeek API密钥有效性
"""

import requests
import json

def test_deepseek_api_key():
    print("🔑 测试DeepSeek API密钥...")
    
    # 你的API密钥
    api_key = "sk-6959f951d23a46f0a52f692ef5bcbf03"
    
    # DeepSeek API端点
    url = "https://api.deepseek.com/chat/completions"
    
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json"
    }
    
    data = {
        "model": "deepseek-chat",
        "messages": [
            {"role": "user", "content": "你好，请回复'测试成功'"}
        ],
        "max_tokens": 50
    }
    
    try:
        print("正在测试API密钥...")
        response = requests.post(url, headers=headers, json=data, timeout=10)
        
        if response.status_code == 200:
            result = response.json()
            print(f"✅ API密钥有效！")
            print(f"   模型: {result.get('model', '未知')}")
            print(f"   回复: {result['choices'][0]['message']['content']}")
            return True
        elif response.status_code == 401:
            print("❌ API密钥无效或已过期")
            print(f"   错误: {response.text}")
            return False
        else:
            print(f"❌ API请求失败，状态码: {response.status_code}")
            print(f"   错误: {response.text}")
            return False
            
    except requests.exceptions.RequestException as e:
        print(f"❌ 网络请求失败: {e}")
        return False
    except Exception as e:
        print(f"❌ 未知错误: {e}")
        return False

def test_local_api():
    print("\n🔗 测试本地奇门API...")
    
    # 1. 先解锁
    print("1. 解锁获取token...")
    unlock_data = {"code": "test123"}
    
    try:
        response = requests.post(
            "http://localhost:3001/api/unlock",
            json=unlock_data,
            headers={"Content-Type": "application/json"},
            timeout=5
        )
        
        if response.status_code == 200:
            data = response.json()
            token = data.get("token") or data.get("paidToken")
            print(f"   ✅ 解锁成功，token: {token[:30]}...")
            
            # 2. 测试简要分析（不依赖DeepSeek API）
            print("\n2. 测试简要分析（免费模式）...")
            api_key = "sk-6959f951d23a46f0a52f692ef5bcbf03"
            
            interpret_data = {
                "datetime": "2026-02-24 21:10",
                "question": "测试问题",
                "apiKey": api_key,
                "paidToken": token,
                "mode": "brief"  # 简要分析模式
            }
            
            response = requests.post(
                "http://localhost:3001/api/qimen/interpret",
                json=interpret_data,
                headers={"Content-Type": "application/json"},
                timeout=10
            )
            
            if response.status_code == 200:
                result = response.json()
                print(f"   ✅ 本地API调用成功！")
                print(f"      响应: {json.dumps(result, ensure_ascii=False, indent=2)}")
                return True
            else:
                print(f"   ❌ 本地API调用失败: {response.status_code}")
                print(f"      错误: {response.text}")
                return False
        else:
            print(f"   ❌ 解锁失败: {response.status_code}")
            print(f"      错误: {response.text}")
            return False
            
    except Exception as e:
        print(f"   ❌ 请求失败: {e}")
        return False

if __name__ == "__main__":
    print("=" * 50)
    print("🧪 开始API测试")
    print("=" * 50)
    
    # 测试DeepSeek API密钥
    api_valid = test_deepseek_api_key()
    
    if api_valid:
        print("\n✅ DeepSeek API密钥有效，可以用于奇门分析")
    else:
        print("\n⚠️  DeepSeek API密钥可能有问题")
        print("   请检查：")
        print("   1. 密钥是否正确")
        print("   2. 密钥是否已过期")
        print("   3. 账户是否有余额")
    
    # 测试本地API
    print("\n" + "=" * 50)
    local_working = test_local_api()
    
    if local_working:
        print("\n✅ 本地奇门API工作正常")
    else:
        print("\n⚠️  本地奇门API可能有问题")
    
    print("\n" + "=" * 50)
    print("📋 总结：")
    if api_valid and local_working:
        print("🎉 所有系统正常，可以开始使用！")
    elif api_valid and not local_working:
        print("⚠️  DeepSeek API正常，但本地API需要检查")
    elif not api_valid and local_working:
        print("⚠️  本地API正常，但需要有效的DeepSeek API密钥")
    else:
        print("❌ 需要检查系统配置")
    
    print("\n🔗 访问地址：")
    print("   主页面: http://localhost:3001/")
    print("   直接解锁: http://localhost:3001/direct-unlock.html")
    print("   简化管理: http://localhost:3001/admin-simple.html")