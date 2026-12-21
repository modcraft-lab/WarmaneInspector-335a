@echo off
cd /d "%~dp0"
if exist "%~dp0dist-portable\WarmaneInspector.exe" (
  start "" "%~dp0dist-portable\WarmaneInspector.exe" --restart
) else if exist "%~dp0src-tauri\target\release\WarmaneInspector.exe" (
  start "" "%~dp0src-tauri\target\release\WarmaneInspector.exe" --restart
) else (
  echo WarmaneInspector.exe not found. Run: npm run build
  pause
)
