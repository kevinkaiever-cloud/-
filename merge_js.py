#!/usr/bin/env python3
"""
合并JavaScript文件
"""

import os

# 读取文件内容
with open('public/admin-new.js', 'r', encoding='utf-8') as f:
    part1 = f.read()

with open('public/admin-new_continue.js', 'r', encoding='utf-8') as f:
    part2 = f.read()

# 合并文件
merged = part1 + part2

# 写入新文件
with open('public/admin-new-complete.js', 'w', encoding='utf-8') as f:
    f.write(merged)

print(f'JavaScript文件合并完成: admin-new-complete.js ({len(merged)} 字节)')

# 重命名为最终文件
os.remove('public/admin-new.js')
os.rename('public/admin-new-complete.js', 'public/admin-new.js')
print('管理后台JavaScript文件已更新')

# 删除临时文件
if os.path.exists('public/admin-new_continue.js'):
    os.remove('public/admin-new_continue.js')
    print('临时文件已删除')