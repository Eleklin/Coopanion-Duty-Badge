import { assign, compile, MAX_BYTES, parseRules, removeBadge, targetKey, validate } from './rules.js';

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};
const row = (...children) => {
  const node = el('div', 'db-row');
  node.append(...children);
  return node;
};
const field = (hint, value = '') => {
  const input = el('input');
  input.placeholder = hint;
  input.setAttribute('aria-label', hint);
  input.value = value;
  input.autocomplete = 'off';
  return input;
};
const selector = (label, options, current) => {
  const select = el('select');
  select.setAttribute('aria-label', label);
  for (const [id, title] of options) select.add(new Option(title, id));
  if (options.some(([id]) => id === current)) select.value = current;
  return select;
};
const uuid = () => crypto.randomUUID();
const sourceText = { model: '模型覆盖', connection: '连接默认', 'explicit-none': '明确未指定', unbound: '无绑定' };

async function mount(ctx) {
  const page = el('div', 'db-world');
  const header = el('div', 'db-top');
  const banner = el('div', 'db-banner', '仅预览 · 手填模拟目标，不读取账号，不改变实际模型请求。');
  const message = el('div', 'db-message');
  message.setAttribute('role', 'status');
  const content = el('div', 'db-content');
  page.append(header, message, content);
  ctx.root.append(page);
  let saved, draft, currentConnection, choice, renameId, busy = false, transferOpen = false;
  let badgeText = '', modelText = '', connectionText = '', transferText = '';
  const selected = new Set();
  const dirty = () => saved && JSON.stringify(saved.rules) !== JSON.stringify(draft);
  ctx.guardLeave(() => dirty() ? '名牌规则尚未保存，确定离开？' : null);
  const notice = (text = '', error = false) => {
    message.replaceChildren(text);
    message.classList.toggle('db-error', error);
    if (text) message.scrollIntoView({ block: 'nearest' });
  };
  function button(title, action, cls = '') {
    const b = el('button', cls, title);
    b.type = 'button';
    b.onclick = async () => {
      if (busy) return;
      notice();
      try { await action(); } catch (e) { notice(e.message, true); }
    };
    return b;
  }
  function ask(text, proceed) {
    notice('', true);
    message.append(el('div', 'db-question', text));
    content.inert = header.inert = true;
    const close = () => { content.inert = header.inert = false; };
    const cancel = button('取消', close);
    message.append(row(button('确认', () => { close(); return proceed(); }, 'db-primary'), cancel));
    cancel.focus();
  }
  function change(next, info) {
    draft = validate(next);
    selected.clear();
    render();
    notice(info || '预览已更新，请保存规则。');
  }
  async function sync(save) {
    busy = page.inert = true;
    try {
      const result = save ? await ctx.invoke('save', [saved.revision, draft]) : await ctx.invoke('read');
      if (ctx.signal.aborted) return;
      draft = validate(result.rules);
      saved = result;
      selected.clear();
      renameId = null;
      badgeText = modelText = connectionText = transferText = '';
      transferOpen = false;
      render();
      notice(save ? '规则已保存。' : '');
    } finally { busy = page.inert = false; }
  }
  function manageBadges() {
    const box = el('section');
    const name = field('名牌名称', badgeText);
    name.oninput = () => { badgeText = name.value; };
    const add = button(renameId ? '完成改名' : '添加名牌', () => {
      const id = renameId || uuid();
      const badges = renameId ? draft.badges.map(b => b.id === id ? { id, name: name.value } : b)
        : [...draft.badges, { id, name: name.value }];
      const next = validate({ ...draft, badges });
      choice = id;
      badgeText = '';
      renameId = null;
      change(next);
    });
    name.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) add.click(); };
    const editor = row(name, add);
    if (renameId) editor.append(button('取消改名', () => { renameId = null; badgeText = ''; render(); }));
    box.append(el('h3', '', '名牌'), editor);
    for (const b of draft.badges) {
      const count = draft.bindings.filter(item => item.badgeId === b.id).length;
      box.append(row(el('strong', 'db-grow', b.name), el('small', '', `${count} 项`),
        button('改名', () => { badgeText = b.name; renameId = b.id; render(); page.querySelector('input').focus(); }),
        button('删除', () => ask(`删除「${b.name}」？${count} 个直接绑定将变为明确未指定。`, () => {
          renameId = null; badgeText = ''; change(removeBadge(draft, b.id));
        }))));
    }
    return box;
  }
  function manageConnections() {
    const box = el('section');
    const name = field('模拟连接别名', connectionText);
    name.oninput = () => { connectionText = name.value; };
    box.append(el('h3', '', '模拟目标'), row(name, button('添加连接', () => {
      const connection = { id: uuid(), label: name.value, models: [] };
      const next = validate({ ...draft, connections: [...draft.connections, connection] });
      currentConnection = connection.id;
      connectionText = '';
      change(next);
    })));
    if (!draft.connections.length) {
      box.append(el('small', '', '请使用虚构别名，勿填写密钥或服务地址。添加连接后可逐个添加模型。'));
      return box;
    }
    const connection = selector('模型所属连接', draft.connections.map(c => [c.id, c.label]), currentConnection);
    currentConnection = connection.value;
    connection.onchange = () => { currentConnection = connection.value; };
    const model = field('模型 ID', modelText);
    model.oninput = () => { modelText = model.value; };
    box.append(row(connection, model, button('添加模型', () => {
      const next = structuredClone(draft);
      next.connections.find(c => c.id === connection.value).models.push(model.value.trim());
      validate(next);
      modelText = '';
      change(next);
    })), el('small', '', '模型按完整 ID 区分大小写。仅模拟，不会联网。'));
    return box;
  }
  function preview() {
    const box = el('section');
    const resolve = compile(draft);
    const targets = draft.connections.flatMap(c => [null, ...c.models].map(model => ({
      connectionId: c.id, model, title: model === null ? c.label : `${c.label} / ${model}`,
    })));
    const value = selector('分配名牌', [...draft.badges.map(b => [b.id, b.name]), ['', '未指定']], choice);
    choice = value.value;
    value.onchange = () => { choice = value.value; };
    const count = el('small');
    const update = () => { count.textContent = `已选 ${selected.size} 项`; };
    update();
    function apply(badgeId) {
      const items = targets.filter(t => selected.has(targetKey(t)));
      if (!items.length) throw new Error('请先勾选下方的连接或模型。');
      const result = assign(draft, items, badgeId);
      if (!result.conflicts) return change(result.rules);
      const details = result.conflicts.map(b => {
        const target = items.find(t => targetKey(t) === targetKey(b));
        const from = draft.badges.find(badge => badge.id === b.badgeId)?.name ?? '未指定';
        return `${target.title}（${from}）`;
      });
      const to = badgeId === undefined ? '清除直接绑定，模型恢复跟随' : `改为「${value.selectedOptions[0].textContent}」`;
      ask(`已有绑定：${details.join('、')}。确认${to}？`, () => change(assign(draft, items, badgeId, true).rules));
    }
    box.append(el('h3', '', '分配与预览 · 仅模拟，不改变模型请求'), row(value, button('分配给所选', () => apply(value.value || null), 'db-primary'),
      button('清除绑定', () => apply(undefined)), count),
      el('small', '', '模型覆盖优先。选“未指定”阻断继承；清除模型绑定后跟随连接。'));
    if (!targets.length) box.append(el('p', 'db-empty', '添加模拟连接后，在这里勾选多个目标并查看结果。'));
    for (const t of targets) {
      const result = resolve(t.connectionId, t.model);
      const check = el('input');
      check.type = 'checkbox';
      check.setAttribute('aria-label', t.title);
      check.checked = selected.has(targetKey(t));
      check.onchange = () => {
        if (check.checked) selected.add(targetKey(t)); else selected.delete(targetKey(t));
        update();
      };
      const line = el('div', 'db-target');
      const label = el('label', t.model === null ? 'db-parent' : 'db-child');
      label.append(check, el('span', '', t.title));
      const reason = t.model !== null && result.source === 'connection' ? '跟随连接'
        : t.model !== null && !draft.bindings.some(b => targetKey(b) === targetKey(t)) ? '跟随连接 · 未指定'
        : sourceText[result.source];
      line.append(label, el('strong', result.name ? 'db-name' : '', result.name ?? '未指定'), el('small', '', reason),
        button('移除', () => ask(`移除 ${t.title} 及其绑定？${t.model === null ? '此连接下的模型也会移除。' : ''}`, () => {
          const next = structuredClone(draft);
          if (t.model === null) next.connections = next.connections.filter(c => c.id !== t.connectionId);
          else {
            const c = next.connections.find(c => c.id === t.connectionId);
            c.models = c.models.filter(m => m !== t.model);
          }
          next.bindings = next.bindings.filter(b => b.connectionId !== t.connectionId || (t.model !== null && b.model !== t.model));
          change(next);
        })));
      box.append(line);
    }
    return box;
  }
  function transfer() {
    const box = el('section');
    const area = el('textarea');
    area.setAttribute('aria-label', '规则 JSON');
    area.value = transferText;
    area.oninput = () => { transferText = area.value; };
    const file = el('input');
    file.type = 'file';
    file.accept = '.json,application/json';
    file.setAttribute('aria-label', '选择规则文件');
    file.onchange = async () => {
      try {
        const f = file.files[0];
        if (!f) return;
        if (f.size > MAX_BYTES) throw new Error('文件超过 64 KiB');
        const text = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer());
        parseRules(text);
        area.value = transferText = text;
        notice('已读取文件，请点“导入到草稿”确认。');
      } catch (e) { area.value = transferText = ''; notice(e.message, true); }
    };
    box.append(el('h3', '', '规则 JSON · v1'), el('small', '', '导出当前草稿，含模拟名称和 ID。只导入可信的规则文件，或直接粘贴 JSON。'),
      area, row(file, button('导入到草稿', () => {
        const next = parseRules(area.value);
        ask(`将以 ${next.badges.length} 个名牌、${next.connections.length} 个模拟连接整体替换草稿。保存后才会写入。`, () => {
          renameId = null; badgeText = connectionText = modelText = transferText = '';
          transferOpen = false;
          change(next, '已导入，请检查预览后保存规则。');
        });
      }), button('导出 JSON', () => {
        area.value = transferText = JSON.stringify(validate(draft));
        area.select();
        const link = el('a');
        const url = URL.createObjectURL(new Blob([transferText], { type: 'application/json' }));
        link.href = url;
        link.download = 'duty-badge-v1.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        notice('已生成 JSON。如窗口未下载，可复制文本框中的内容。');
      })));
    return box;
  }
  function render() {
    const save = button('保存规则', () => sync(true), 'db-primary');
    save.disabled = !dirty();
    header.replaceChildren(banner, row(el('small', 'db-grow', `${dirty() ? '未保存 · ' : '已保存 · '}修订 ${saved.revision}`),
      button(transferOpen ? '收起导入导出' : '导入 / 导出', () => { transferOpen = !transferOpen; render(); }),
      button('重新载入', () => dirty() ? ask('放弃未保存的更改？', () => sync(false)) : sync(false)), save));
    const grid = el('div', 'db-grid');
    grid.append(manageBadges(), manageConnections());
    content.replaceChildren(...transferOpen ? [transfer()] : [], grid, preview());
  }
  header.append(banner);
  try { await sync(false); }
  catch (e) { notice(`无法读取规则：${e.message}`, true); }
}
export default { panels: { badges: { mount } } };
