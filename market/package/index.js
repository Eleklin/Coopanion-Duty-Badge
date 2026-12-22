import { emptyRules, validate } from './rules.js';

export default {
  id: 'duty-badge',
  label: '当班名牌',
  defaults: () => ({ enabled: false, revision: 0, rules: emptyRules() }),
  describe: { tools: [], events: [] },
  create(ctx) {
    const read = () => ({ revision: ctx.cfg.revision, rules: validate(ctx.cfg.rules) });
    return {
      id: 'duty-badge',
      tools: () => [],
      envPromptVars: () => null,
      async start() {},
      async stop() {},
      webUi: () => ({
        label: '当班名牌',
        panels: [{ id: 'badges', title: '名牌设置' }],
        async invoke(panel, method, args) {
          if (panel !== 'badges') throw new Error('未知面板');
          if (method === 'read') return read();
          if (method !== 'save') throw new Error('未知操作');
          const [revision, input] = args;
          if (!Number.isSafeInteger(revision) || revision < 0 || revision >= Number.MAX_SAFE_INTEGER || revision !== ctx.cfg.revision)
            throw new Error('规则已在其他页面更新，请先导出草稿，再重新载入');
          const rules = validate(input);
          const previous = read();
          try {
            ctx.persist({ revision: revision + 1, rules });
          } catch (error) {
            // WorldAssembly updates the live config before writing the file.
            Object.assign(ctx.cfg, previous);
            throw error;
          }
          return read();
        },
      }),
    };
  },
};
