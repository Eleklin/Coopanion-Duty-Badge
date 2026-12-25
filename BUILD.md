**0.5.0 · 独立人格**　[下载配套补丁源码](https://github.com/Eleklin/Coopanion-Duty-Badge/raw/refs/heads/main/DutyBadge-050-source.zip) · [发行说明](RELEASE-NOTES.md) · [安装指南](INSTALL-WITH-AI.md) · [停用与回退](UNINSTALL-WITH-AI.md) · [常见问题](TROUBLESHOOTING.md)

> **已安装 B3 或更早补丁？先备份，完全退出，用原配工具卸载，再装 0.5.0 补丁，最后更新扩展。** 若市场尚未显示 0.5.0，请等待同步完成再升级，保留当前配套版本。只使用模拟排班的用户可直接更新市场扩展。

源码 ZIP 的 SHA-256：`ef1f6175f9ec07d787958789a9c1b2fd48b29dc7d8a400034b3597f71c54f9bc`。仅支持 GitHub Coopanion 0.2.30 Windows x64 安装版、本地 NTFS。第三方工具，无官方背书。请核验来源，遇到系统安全警告请停止。

请按 [0.5.0 构建指南](INSTALL-WITH-AI.md) 操作。

---

以下为旧版参考，旧版命令不适用 0.5.0。

# R2 构建与核对

仅在短路径、无用户数据的 Windows x64 测试目录操作。需要 Git、Node 22.23.5、pnpm 11.28.6、Python 3.13、.NET Framework 4.8 的 x64 C# 编译器与可读 NSIS 的可信 7-Zip。所有命令从本目录运行，遇错停止。保留 LF，勿让 Git 改写换行。

1. 准备 `stock` 和 `host` 两个独立的 [Coopanion](https://github.com/Pal-AI-Lab/Coopanion) 工作树，均固定到 `d24a554b89ce1a5509cc1782e1e059a7ceadc67a`。在两者内运行 `git submodule update --init --recursive`，确认 `vendor/cortico` 为 `70d4be946119ba896eead05bf225c64e4948c9f6`。按上游文档分别安装锁定依赖 `pnpm install --frozen-lockfile`。
2. 只给 `host` 应用基础补丁。R2 增量在构建时单独装入，勿再手动叠加。

```powershell
git -C host apply ../artifacts/coopanion-duty-v1.patch
git -C host/vendor/cortico apply ../../../artifacts/cortico-duty-v1.patch
pnpm --dir stock run build:cortico
pnpm --dir host run build:cortico
```

3. 把[官方 v0.2.30](https://github.com/Pal-AI-Lab/Coopanion/releases/tag/v0.2.30) 的 `Coopanion-Setup-0.2.30.exe` 和 `latest.yml` 放入 `artifacts`，无需运行安装程序。在 `g4` 放置 `7z.exe` 与配套 `7z.dll`。从 npm 获取两个发布包，核对 SHA-256（见 `INPUTS.sha256`），然后生成临时兼容源码：

```powershell
npm pack cortico-world-duty-badge@0.1.1 --ignore-scripts --pack-destination market
npm pack cortico-world-duty-badge@0.1.2 --ignore-scripts --pack-destination market
python -I -B market/check-release.py
node g4/build.cjs --r2
node g4/gate-test.cjs --r2
node g4/compile.cjs --r2
python -I -B g4/test.py --r2
```

`market/check-release.py` 比较两个包、校验 R2 增量能应用到基础补丁，并生成 `market/compat-r2`。`g4/build.cjs` 校验 Setup SHA-512、上游程序清单、补丁文件和编译一致性，将 `g4/gate.ts` 的提交状态及版本检查加入 Core。生成的 `g4/generated-r2/manifest.tsv` 应与 `INPUTS.sha256` 中的值匹配。安装器在 `artifacts`，仅允许 `g4/fixture` 的 QA 工具在 `g4`。测试脚本仅运行 QA 工具。

源码材料不含上游完整程序、桌宠贴图、模型、依赖、已编译安装器或个人日志。Coopanion 上游授权及附加许可见 `licenses/Coopanion.txt`，Cortico 的 MIT 许可见 `licenses/Cortico.txt`。本次改动涉及请求提示、映射授权、设置面板、运行时核验和 Windows 补丁事务。公开分发前仍需核查对应源码、第三方声明和签名。未在全新系统完整复现以上步骤。
