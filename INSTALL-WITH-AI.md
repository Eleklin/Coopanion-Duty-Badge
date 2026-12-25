# 让助手协助安装 0.5.0

**0.5.0 · 独立人格**　[下载配套补丁源码](https://github.com/Eleklin/Coopanion-Duty-Badge/raw/refs/heads/main/DutyBadge-050-source.zip) · [发行说明](RELEASE-NOTES.md) · [安装指南](INSTALL-WITH-AI.md) · [停用与回退](UNINSTALL-WITH-AI.md) · [常见问题](TROUBLESHOOTING.md)

> **已安装 B3 或更早补丁？先备份，完全退出，用原配工具卸载，再装 0.5.0 补丁，最后更新扩展。** 若市场尚未显示 0.5.0，请等待同步完成再升级，保留当前配套版本。只使用模拟排班的用户可直接更新市场扩展。

源码 ZIP 的 SHA-256：`ef1f6175f9ec07d787958789a9c1b2fd48b29dc7d8a400034b3597f71c54f9bc`。仅支持 GitHub Coopanion 0.2.30 Windows x64 安装版、本地 NTFS。第三方工具，无官方背书。请核验来源，遇到系统安全警告请停止。

先在桌宠以外的浏览器中保留本页。内置 Coo 会随桌宠退出。仅能聊天的助手可以逐步指导你操作。

```text
请按本页和源码包根目录 README 指导我安装当班名牌 0.5.0。先只读核对宿主版本、旧补丁和原配工具，确认市场已有匹配版本。下载、构建、退出、备份、修改安装和清理前分别征得同意。不要读取密钥、上传私人资料、代为授予人格权限、提权或跳过安全提示。无法核验版本、校验值或回滚条件时停止。
```

# 当班名牌 0.5.0 · 源码复核版

仅支持 GitHub Coopanion 0.2.30 Windows x64 安装版和本地 NTFS。构建使用普通账户、Python 3.13（包含 Tk）、Git、Node 22.23.5、.NET Framework 4.8。预留 8 GB，解压到短路径，远离桌宠目录、工作区和同步盘。核对来源与校验值，遇到系统安全警告请停止。

从 https://github.com/electron/electron/releases/tag/v44.4.4 下载 electron-v44.4.4-win32-x64.zip，按官方 SHASUMS256.txt 核验后原样放在 Build.cmd 旁。双击根目录 Build.cmd。脚本会使用 bridge3 中的旧版源码构建基础文件，下载固定输入并执行基础测试，再编译新版、核对核心和面板。只有最后出现 PASS Duty Badge 0.5.0 才算通过。失败请换新目录重新解压。bridge3 里的说明、工具和产物仅供构建旧版基线，切勿用来安装新版。

完全退出后备份资料，用原配工具卸载旧补丁。运行 output/DutyPatch-050.exe，选择含 Coopanion.exe 的目录，检查结果无误后再确认安装。保留此工具用于卸载。另行安装匹配的市场扩展。未签名工具只供本机构建使用，勿转发。回滚时先导出资料，再用此工具卸载，恢复对应旧补丁与扩展。旧版无法读取新版独立资料。

完全退出后运行 output/Backup.cmd，选择同一安装目录。备份文件放在 output/backups，另行妥善保存口令和加密文件。恢复时先将 .duty 文件放回此文件夹。请在卸载或更新补丁前完成导出，工具会核对当前核心版本。请勿共享构建目录。
