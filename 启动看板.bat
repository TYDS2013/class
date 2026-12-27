@echo off
chcp 65001 >nul
title 班级管理看板 - 启动器

:: 获取当前所在目录（即看板程序目录）
set "APP_DIR=%~dp0"

:: 设置需要打开的网页文件
set "HTML_FILE=%APP_DIR%index.html"

:: 设置缓存文件夹（放在当前程序的文件夹下，避免C盘还原丢失数据）
set "USER_DATA_DIR=%APP_DIR%EdgeData"

:: 1. 尝试查找 Edge (64位和32位默认路径)
set "BROWSER="
if exist "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" (
    set "BROWSER=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
) else if exist "C:\Program Files\Microsoft\Edge\Application\msedge.exe" (
    set "BROWSER=C:\Program Files\Microsoft\Edge\Application\msedge.exe"
)

:: 2. 如果没找到 Edge，尝试查找 Chrome (64位和32位默认路径)
if not defined BROWSER (
    if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
        set "BROWSER=C:\Program Files\Google\Chrome\Application\chrome.exe"
    ) else if exist "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe" (
        set "BROWSER=C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
    )
)

:: 3. 如果都找不到，尝试使用系统默认浏览器（但可能无法保存数据）
if not defined BROWSER (
    echo 未检测到 Edge 或 Chrome，尝试使用系统默认浏览器打开...
    start "" "%HTML_FILE%"
    exit
)

:: 4. 启动浏览器并直接打开看板页面
:: --new-window: 强制新窗口
:: --user-data-dir: 强制将数据和授权保存在 D 盘
:: --allow-file-access-from-files: 允许读取本地 data 文件夹
start "" "%BROWSER%" --new-window --user-data-dir="%USER_DATA_DIR%" --allow-file-access-from-files "%HTML_FILE%"

:: 退出批处理
exit