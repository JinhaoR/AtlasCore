@echo off
setlocal
title Atlas UI preview
pushd "%~dp0" || exit /b 1
echo Building the current Atlas UI...
call npm.cmd --prefix extension run build
if errorlevel 1 goto failed
echo Opening Atlas in a clean Firefox window...
node extension\scripts\preview-firefox.mjs
if errorlevel 1 goto failed
popd
exit /b 0

:failed
popd
echo.
echo Atlas preview failed. See the error above and the setup steps in README.md.
pause
exit /b 1
