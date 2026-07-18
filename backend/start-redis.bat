@echo off
title Local Redis Server
echo Starting local Redis Server on port 6379...
"%~dp0scratch\redis-local\redis-server.exe"
pause
