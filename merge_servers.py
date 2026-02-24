#!/usr/bin/env python3
"""
合并server.js文件
"""

import os

# 读取文件内容
with open('server_enhanced.js', 'r', encoding='utf-8') as f:
    part1 = f.read()

with open('server_enhanced_part2.js', 'r', encoding='utf-8') as f:
    part2 = f.read()

# 合并文件
merged = part1 + part2

# 写入新文件
with open('server_new.js', 'w', encoding='utf-8') as f:
    f.write(merged)

print(f'文件合并完成: server_new.js ({len(merged)} 字节)')

# 备份原server.js
if os.path.exists('server.js'):
    os.rename('server.js', 'server_backup.js')
    print('原server.js已备份为server_backup.js')

# 重命名新文件
os.rename('server_new.js', 'server.js')
print('新server.js已就绪')