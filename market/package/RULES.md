# 当班名牌规则 v1

`rules.js` 是共享纯 ESM 模块，包导出 `cortico-world-duty-badge/rules`。`vectors.json` 中 `rules` 是完整示例，`cases` 每行是连接 ID、模型 ID 或 null、期望名字或 null、期望来源。数据只适用于模拟目标，不包含部署路径、账号或授权；不得按别名自动关联真实连接。

## 文档

UTF-8 JSON 对象，最多 65536 字节。必须且仅含以下字段；嵌套记录也拒绝额外字段。文件由 `JSON.parse` 解析，生产方应输出唯一字段名。禁止把规则视为脚本、HTML、文件路径或提示模板。

- `version: 1`，`scope: "simulation"`。
- `badges: [{id,name}]`，至多 64 个。`connections: [{id,label,models}]`，至多 64 个。ID 为 1–64 个 ASCII 字母、数字、`_` 或 `-`，在各自列表内唯一。界面分配随机 UUID，改名保留 ID。
- `name` 和 `label` NFC 后去首尾空白，限 1–24 个字素簇且 UTF-8 最多 96 字节；允许 Unicode 字母、数字、附属组合标记，词间可用单个普通空格、中点或连字符。拒绝控制、隐形字符、换行和独立组合标记。各列表用 NFKC → 大写 → 小写去重；名牌还保留“未指定”“跟随连接”“繼承”“跟隨連線”“Unspecified”“Inherit”“Use connection”。
- `models` 是精确 ID 字符串数组，每连接最多 64 个，非空、无首尾空白、控制字符、换行或隐形字符，每项至多 160 字节。按原始大小写和码点比较，点、斜杠等不作分隔符。界面添加时先去首尾空白。同连接下唯一，不同连接可重复。连接和模型总计最多 256 项。
- `bindings: [{connectionId,model,badgeId}]`，至多 256 项。`model:null` 表示连接默认，字符串表示该连接已经登记的模型。`badgeId` 必须引用名牌，或为显式 `null`。重复目标或悬空引用整份拒绝。导入须确认替换当前草稿，保存才写入；导出包含当前规则草稿，不含未添加的输入框内容。

## 解析和更新

`validate` 校验并返回新副本，`parseRules` 读取 JSON 文本。`compile(rules)` 固定快照，返回 `(connectionId, model = null) => {name,source}`。先查模型绑定，再查连接默认。模型未知时仍可继承连接；未知连接或无绑定返回 `{name:null,source:"unbound"}`。命中显式空值时返回 `explicit-none` 并停止查找；其余来源为 `model` 或 `connection`。不依赖前一次选择、时间或外部状态。

`assign(rules,targets,badgeId,confirm)` 批量分配，已有不同直接绑定时只返回冲突清单；确认后整体替换。`undefined` 表示清除直接绑定，`null` 表示明确未指定。`removeBadge` 把被删除名牌的直接绑定改为显式空值，避免意外继承。删除连接同时删除其模型及绑定。UI 展示实际解析结果及来源。

保存范围是当前部署 `worlds.duty-badge`。`revision` 为部署内修订号，初始 0；服务端要求与当前版本相同，校验成功并持久化后加一。导入不覆盖修订号。并发冲突保留草稿供导出或重新载入。不支持未来版本和真实连接范围，遇到未知格式停止导入。
