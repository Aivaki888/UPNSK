@echo off
chcp 65001 >nul
title PlayGift — запуск Node.js
cd /d "%~dp0"
echo ========================================
echo       PlayGift — JavaScript edition
echo ========================================
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js не найден. Установите Node.js 20 или новее:
  echo https://nodejs.org/
  pause
  exit /b 1
)
if not exist .env (
  copy .env.example .env >nul
  echo Создан .env. Проверьте настройки MySQL в этом файле.
)
if not exist node_modules (
  echo Установка зависимостей...
  call npm install
  if errorlevel 1 (
    echo Не удалось установить зависимости.
    pause
    exit /b 1
  )
)
echo.
echo Запуск сервера...
call npm start
echo.
echo Сервер остановлен.
pause