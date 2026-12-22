// Pure v1 contract. No framework, storage or DOM dependencies.
export const emptyRules = () => ({ version: 1, scope: 'simulation', badges: [], connections: [], bindings: [] });
export const MAX_BYTES = 65536;
const bytes = text => new TextEncoder().encode(text).length;
const segments = new Intl.Segmenter('und', { granularity: 'grapheme' });
function requireRule(condition, message = '规则格式不正确') {
  if (!condition) throw new Error(message);
}
function fields(object, names) {
  requireRule(object && typeof object === 'object' && !Array.isArray(object) &&
    Object.keys(object).length === names.length && names.every(key => Object.hasOwn(object, key)),
    '字段缺失或含不支持的字段');
}
function list(items, limit) {
  requireRule(Array.isArray(items) && items.length <= limit, `需要列表，最多 ${limit} 项`);
  return items;
}
function id(value) {
  requireRule(typeof value === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value), '无效的内部 ID');
  return value;
}
const fold = value => value.normalize('NFKC').toUpperCase().toLowerCase();
const reserved = new Set(['未指定', '跟随连接', '繼承', '跟隨連線', 'Unspecified', 'Inherit', 'Use connection'].map(fold));
function label(value, badge) {
  const msg = '名称限 1–24 个字符：字母、汉字、数字，可用空格、中点或连字符分隔';
  requireRule(typeof value === 'string' && !/[\p{C}\p{Default_Ignorable_Code_Point}\p{Zl}\p{Zp}]/u.test(value), msg);
  const text = value.normalize('NFC').trim();
  requireRule(bytes(text) <= 96 && [...segments.segment(text)].length <= 24 &&
    /^[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:[ ·-][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*$/u.test(text), msg);
  requireRule(!badge || !reserved.has(fold(text)), '此名称保留给规则选项');
  return text;
}
function modelId(value) {
  requireRule(typeof value === 'string' && value.length && value === value.trim() &&
    bytes(value) <= 160 && !/[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u.test(value),
    '模型 ID 不能为空、含控制字符或超过 160 字节');
  return value;
}
function unique(items, key, message) {
  requireRule(new Set(items.map(key)).size === items.length, message);
}
export const targetKey = ({ connectionId, model }) => JSON.stringify([connectionId, model]);

export function validate(raw) {
  fields(raw, Object.keys(emptyRules()));
  requireRule(raw.version === 1 && raw.scope === 'simulation', '只支持模拟规则 v1');
  const badges = list(raw.badges, 64).map(b => {
    fields(b, ['id', 'name']);
    return { id: id(b.id), name: label(b.name, true) };
  });
  const connections = list(raw.connections, 64).map(c => {
    fields(c, ['id', 'label', 'models']);
    const models = list(c.models, 64).map(modelId);
    unique(models, x => x, '同一连接下的模型 ID 重复');
    return { id: id(c.id), label: label(c.label, false), models };
  });
  unique(badges, b => b.id, '名牌 ID 重复');
  unique(badges, b => fold(b.name), '名牌名称重复');
  unique(connections, c => c.id, '连接 ID 重复');
  unique(connections, c => fold(c.label), '模拟连接名称重复');
  requireRule(connections.reduce((n, c) => n + 1 + c.models.length, 0) <= 256, '模拟目标总数不能超过 256');
  const bindings = list(raw.bindings, 256).map(b => {
    fields(b, ['connectionId', 'model', 'badgeId']);
    const connectionId = id(b.connectionId);
    const c = connections.find(item => item.id === connectionId);
    requireRule(c && (b.model === null || c.models.includes(b.model)), '绑定引用了不存在的目标');
    requireRule(b.badgeId === null || badges.some(item => item.id === b.badgeId), '绑定引用了不存在的名牌');
    return { connectionId, model: b.model, badgeId: b.badgeId };
  });
  unique(bindings, targetKey, '同一目标存在多条绑定，请先解决冲突');
  const result = { ...emptyRules(), badges, connections, bindings };
  requireRule(bytes(JSON.stringify(result)) <= MAX_BYTES, '规则超过 64 KiB');
  return result;
}

export function parseRules(text) {
  requireRule(typeof text === 'string' && bytes(text) <= MAX_BYTES, '导入文件不能超过 64 KiB');
  return validate(JSON.parse(text));
}

export function compile(input) {
  const rules = validate(input);
  const names = new Map(rules.badges.map(b => [b.id, b.name]));
  const assignments = new Map(rules.bindings.map(b => [targetKey(b), b.badgeId]));
  const known = new Set(rules.connections.map(c => c.id));
  return (connectionId, model = null) => {
    if (!known.has(connectionId) || (model !== null && typeof model !== 'string')) return { name: null, source: 'unbound' };
    for (const key of model === null ? [null] : [model, null]) {
      const target = targetKey({ connectionId, model: key });
      if (!assignments.has(target)) continue;
      const badge = assignments.get(target);
      return { name: names.get(badge) ?? null, source: badge === null ? 'explicit-none' : key === null ? 'connection' : 'model' };
    }
    return { name: null, source: 'unbound' };
  };
}

// undefined removes a rule. null is an explicit no-name rule.
export function assign(input, targets, badgeId, confirm = false) {
  const rules = validate(input);
  const keys = new Set(targets.map(targetKey));
  const conflicts = rules.bindings.filter(b => keys.has(targetKey(b)) && b.badgeId !== badgeId);
  if (conflicts.length && !confirm) return { conflicts };
  rules.bindings = rules.bindings.filter(b => !keys.has(targetKey(b)));
  if (badgeId !== undefined) for (const { connectionId, model } of targets)
    rules.bindings.push({ connectionId, model, badgeId });
  return { rules: validate(rules) };
}

export function removeBadge(input, badgeId) {
  const rules = validate(input);
  rules.badges = rules.badges.filter(b => b.id !== badgeId);
  for (const binding of rules.bindings) if (binding.badgeId === badgeId) binding.badgeId = null;
  return validate(rules);
}
