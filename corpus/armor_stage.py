# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-12
"""小阶段驱动：反复调 armor_sample.py（被额度挡住它会自己停），直到达标或到时限。
用法：python -X utf8 armor_stage.py <table_xxx.json> <armor_xxx.json> <目标数> <时限秒>"""
import json
import subprocess
import sys
import time
from pathlib import Path

src, dst, goal, limit = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
t0 = time.time()
while time.time() - t0 < limit:
    n = len(json.loads(Path(dst).read_text(encoding='utf-8'))['rows'])
    if n >= goal:
        print(f'达标 {n} 份，用时 {time.time() - t0:.0f}s'); break
    out = subprocess.run([sys.executable, '-X', 'utf8', 'armor_sample.py', src, dst, str(goal - n), '1'],
                         capture_output=True, text=True, encoding='utf-8').stdout.strip().splitlines()
    n2 = len(json.loads(Path(dst).read_text(encoding='utf-8'))['rows'])
    print(f'{time.time() - t0:.0f}s 轮结束：{n} → {n2} 份', flush=True)
    if n2 >= goal:
        print(f'达标 {n2} 份，用时 {time.time() - t0:.0f}s'); break
    if n2 == n:
        print('本轮一份没取到，额度未恢复'); break
    time.sleep(20)
print('阶段结束')
