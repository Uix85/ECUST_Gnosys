# 桌面端调试与发行产物

此目录集中存放 Electron 桌面端生成的可运行包和安装包，不存放源码。

- `Gnosys-portable/`：解压后的 Windows x64 便携程序，运行 `Gnosys.exe`。
- `Gnosys-win32-x64-portable.zip`：便携程序压缩包。
- `installers/`：Electron Builder 生成的 NSIS 安装程序。

目录中的生成产物由 `.gitignore` 排除。修改源码后，用项目根目录的命令重新生成：

```powershell
uv run python tools/desktop/build_desktop_runtime.py --portable
```

构建 NSIS 安装程序时运行：

```powershell
uv run python tools/desktop/build_desktop_runtime.py
```
