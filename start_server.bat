@echo off
setlocal
cd /d %~dp0

if not exist "frontend\dist\index.html" (
    echo [start_server] frontend build not found, running npm install + build...
    pushd frontend
    call npm install --no-audit --no-fund || goto :error
    call npm run build || goto :error
    popd
)

if not exist ".venv" (
    py -3 -m venv .venv || goto :error
)
if not exist ".venv\Scripts\python.exe" (
    py -3 -m venv --clear .venv || goto :error
)

".venv\Scripts\python.exe" --version >nul 2>nul
if errorlevel 1 (
    echo [start_server] virtual environment is broken, rebuilding...
    py -3 -m venv --clear .venv || goto :error
)

".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q -r backend\requirements.txt || goto :error

".venv\Scripts\python.exe" -m backend.tools.generate_mediamtx_config || goto :error

if exist "mediamtx.yml" (
    for /f "tokens=2 delims==" %%A in ('findstr /b "MEDIAMTX_PATH=" .env 2^>nul') do set MEDIAMTX_PATH=%%A
    if "%MEDIAMTX_PATH%"=="" set MEDIAMTX_PATH=mediamtx
    tasklist /FI "IMAGENAME eq mediamtx.exe" | find /I "mediamtx.exe" >nul
    if errorlevel 1 (
        echo [start_server] starting MediaMTX...
        start "mediamtx" /min "%MEDIAMTX_PATH%" "%CD%\mediamtx.yml"
    )
)

set BIND_HOST=0.0.0.0
set BIND_PORT=3001
".venv\Scripts\python.exe" -m backend.serve
goto :eof

:error
echo [start_server] failed with errorlevel %errorlevel%
exit /b %errorlevel%
