#!/usr/bin/env python3
"""
合并管理后台HTML文件
"""

import os

# 读取文件内容
with open('public/admin-new.html', 'r', encoding='utf-8') as f:
    part1 = f.read()

with open('public/admin-new_part2.html', 'r', encoding='utf-8') as f:
    part2 = f.read()

# 找到第一个文件的结束位置（在</body>之前）
end_index = part1.rfind('</body>')

if end_index == -1:
    # 如果没有找到</body>，直接拼接
    merged = part1 + part2
else:
    # 在</body>之前插入第二个文件的内容
    merged = part1[:end_index] + part2 + part1[end_index:]

# 写入新文件
with open('public/admin-new-complete.html', 'w', encoding='utf-8') as f:
    f.write(merged)

print(f'文件合并完成: admin-new-complete.html ({len(merged)} 字节)')

# 重命名为最终文件
os.rename('public/admin-new-complete.html', 'public/admin-new.html')
print('管理后台页面已更新')

# 删除临时文件
if os.path.exists('public/admin-new_part2.html'):
    os.remove('public/admin-new_part2.html')
    print('临时文件已删除')