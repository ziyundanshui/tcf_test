@echo off
cd /d D:\tcf_projet
echo.
echo  ========================================
echo    TCF Canada 口语模拟考试
echo  ========================================
echo.
echo  正在启动服务器...
echo  请在浏览器中访问: http://localhost:8080
echo.
echo  按 Ctrl+C 关闭服务器
echo.
python -m http.server 8080
pause