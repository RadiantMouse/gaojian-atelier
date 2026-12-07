@echo off
chcp 65001 >nul
set SRC=D:\work\paper-chat
set DST=D:\gaojian
if not exist "%DST%" (
  echo 目标目录 %DST% 不存在，请先创建或检查路径。
  exit /b 1
)
echo 正在同步白名单公开文件到 %DST% ...
for %%F in (index.html app.css library.js review-studio.js revision-lab.js ornaments.js logo.svg server.py team_store.py 打开稿见.cmd) do (
  if exist "%SRC%\%%F" copy /Y "%SRC%\%%F" "%DST%\%%F" >nul
)
if not exist "%DST%\img" mkdir "%DST%\img"
copy /Y "%SRC%\img\*.webp" "%DST%\img\" >nul
if exist "%SRC%\vendor" xcopy /Y /E /I "%SRC%\vendor" "%DST%\vendor" >nul
echo 同步完成（未覆盖 key.txt、archive、collection 与 library 用户数据）。
