# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09
"""登记网页协议 poe2trees-picked:// —— 页面上的「已点文件夹」按钮靠它在资源管理器里打开 picked/。

    python register_protocol.py            登记（只写当前用户的注册表，不改系统级）
    python register_protocol.py --remove   撤掉

网页自己打不开资源管理器，只能借浏览器的外部协议；协议指向本目录的 open-picked.vbs（无窗口启动）。
工具目录挪了位置要重新跑一次。
"""
import argparse
import winreg
from pathlib import Path

ROOT = Path(__file__).resolve().parent
KEY = r"Software\Classes\poe2trees-picked"


def register():
    cmd = f'wscript.exe "{ROOT / "open-picked.vbs"}"'
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, KEY) as k:
        winreg.SetValue(k, "", winreg.REG_SZ, "URL:天赋树已点文件夹")
        winreg.SetValueEx(k, "URL Protocol", 0, winreg.REG_SZ, "")
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, KEY + r"\shell\open\command") as k:
        winreg.SetValue(k, "", winreg.REG_SZ, cmd)
    print("已登记 poe2trees-picked:// ->", cmd)


def remove():
    try:
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, KEY + r"\shell\open\command")
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, KEY + r"\shell\open")
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, KEY + r"\shell")
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, KEY)
        print("已撤掉 poe2trees-picked://")
    except FileNotFoundError:
        print("没有登记过")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--remove", action="store_true")
    register() if not ap.parse_args().remove else remove()
