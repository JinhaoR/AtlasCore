@echo off
setlocal
title Oppenheimer Home layers
pushd "%~dp0..\.." || exit /b 1
call npm.cmd --prefix extension run build
if errorlevel 1 goto failed
python -B themes\Oppenheimer\preview_layers.py
if errorlevel 1 goto failed
popd
exit /b 0

:failed
popd
echo See themes\Oppenheimer\layers\README.md for preview setup.
pause
exit /b 1
