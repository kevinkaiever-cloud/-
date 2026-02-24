#!/usr/bin/env python3
"""
合并简化版管理后台
"""

import os

# 读取三个部分
parts = []
for filename in ['admin-simple.html', 'admin-simple_part2.html', 'admin-simple_part3.html']:
    filepath = os.path.join('public', filename)
    if os.path.exists(filepath):
        with open(filepath, 'r', encoding='utf-8') as f:
            parts.append(f.read())
        print(f'已读取: {filename}')
    else:
        print(f'文件不存在: {filename}')

# 合并内容
merged_content = ''.join(parts)

# 写入最终文件
output_path = os.path.join('public', 'admin-new.html')
with open(output_path, 'w', encoding='utf-8') as f:
    f.write(merged_content)

print(f'管理后台已生成: {output_path} ({len(merged_content)} 字节)')

# 删除临时文件
for filename in ['admin-simple.html', 'admin-simple_part2.html', 'admin-simple_part3.html']:
    filepath = os.path.join('public', filename)
    if os.path.exists(filepath):
        os.remove(filepath)
        print(f'已删除临时文件: {filename}')