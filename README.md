# 当班名牌

**一体双魂？也可能是全公司轮班！** 给不同模型发张工牌，看看今天是谁当班。

[npm 扩展](https://www.npmjs.com/package/cortico-world-duty-badge) · [市场反馈](https://github.com/Pal-AI-Lab/cortico-extensions/discussions/1464) · [开发与验证](BUILD.md)

这是第三方项目。扩展和 Windows 宿主补丁分开交付。

## 使用市场扩展

在 Coopanion 的「World 扩展 → 扩展市场」搜索「当班名牌」，核对包名 `cortico-world-duty-badge`，安装后启用。打开「名牌设置」，新建两张名牌，给模拟连接设置默认名牌，再给一个模型指定另一张。模型 ID 按完整字符串匹配，区分大小写。「未指定」阻断继承，「清除绑定」恢复继承。

原版 Coopanion 可配置、预览和导入导出。独立 World 不会改变实际请求。请使用模拟名称，导出文件中不要包含密钥、账号、地址或私人信息。

## 宿主增强 R2 · 源码审阅候选

此目录不提供可直接安装的 Windows 二进制。R2 尚未签名或在真实安装上完成验收。面向开发者的隔离测试范围：

| 项目 | 支持范围 |
|---|---|
| 主程序 | Coopanion 0.2.30，GitHub Windows x64 安装版，本地 NTFS |
| 依赖 | Cortico 0.2.22、内置 Coo 0.4.0、World API 6 |
| World | R2 精确匹配 0.1.0、0.1.1、0.1.2；旧补丁仅支持 0.1.0 |

补丁在连接和模型确定后，按已保存的规则为当次请求添加自称与新日记记录者署名提示。默认关闭，需手动确认映射。不会鉴定实际模型、补签历史或保证模型遵循。连接对象失效、规则冲突或无法核实连续性时需重新确认。停用 World 或关闭自动换名会撤销授权。

**旧补丁用户请勿直接升级 World。** 不兼容时自动换名可能停用并清除授权。保留旧安装器以及本地链接指向的扩展目录。

## 安装与回滚演练（仅隔离环境）

先导出规则并单独记录映射，退出主程序、托盘和更新程序。使用与已安装补丁匹配的工具，不要跨版本覆盖。以下路径为示例。

```powershell
.\DutyPatch-r2.exe check 'X:\Example\Coopanion'
.\DutyPatch-r2.exe install 'X:\Example\Coopanion'
.\DutyPatch-r2.exe check 'X:\Example\Coopanion'
```

核对 5125 项，只有「干净原版」才能安装。确认计划后输入 `INSTALL`。仅替换 `resources/app/build/console/index.js` 和 `resources/app/build/core-modules.json`。同卷 `.duty-0230` 保留原件、摘要与事务日志，请勿手动修改。复查为「补丁已安装」后才启动。新版官方程序不能套用旧补丁。

- 正常卸载：先关闭并清除映射，退出程序，执行 `uninstall` 并输入 `UNINSTALL`。随后 `check` 须为「干净原版」。扩展和规则由用户自行管理。
- 中断：保持程序关闭，执行 `check`。只有提示可修复时才用 `repair` 并输入 `REPAIR`，目标为恢复原版。完成后再次核验。
- 备份损坏、未知差异或官方更新覆盖：停止写入，按官方渠道修复对应版本。不可强行复制旧文件或绕过权限。

## 反馈

请提供程序版本、扩展版本、是否使用宿主补丁、复现步骤、预期和实际结果。请用模拟名称，勿公开聊天、配置文件、授权文件、完整日志或未遮挡截图。
