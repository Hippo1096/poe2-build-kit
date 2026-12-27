/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 页面内核（按技能库「模块化插件架构范本」的参考内核改写，2026-12-09）：模块登记、按声明注入服务、事件、装载校验。
 * 不画任何东西。模块写法＝清单自述（manifest）＋ 入口 apply(ctx) ＋ 返回服务实现。
 *
 * 模块名＝命名空间＝服务名（三位一体）：apply 返回的对象就是它对外的全部服务，挂在 Trees.env.<服务名> 下。
 * 用别人的服务只能两条路——①清单 inject 里声明，内核注入 ctx.<服务名>；②清单 listens 里声明，收事件。
 *   inject 写法：{ 服务名: 'required' | 'optional' | [用到的成员…] }；写了成员名，注入时逐个核对，缺一个就拒载。
 * 装载次序＝模块清单的次序；必需的服务必须排在前面，否则拒载（宁可在建页和测试里炸，不在用户手里静默出错）。
 * 事件名只在下面 EVENTS 一张表里登记；事件带信封 { id, type, source, time, data }，发布者不知道谁在听。
 * 建页时核对：有人监听的事件必须有人发；静态审计核对自述与代码一致、没有私通（tests/audit.js）。
 * 硬约束：algorithms/ 与 bd-source-*.js 是纯计算，只碰本内核的 TreeAlgos／登记接口，不碰任何网页元素。
 */
window.Trees = {
  API: 1,          // 范本契约主版本（装载握手）
  EVENTS: {
    'view:change':   '视图缩放或平移变了（data：s、x、y）',
    'node:enter':    '鼠标移到节点上（data：id）',
    'node:leave':    '鼠标离开节点（data：id）',
    'node:click':    '点了节点（data：id、shift）',
    'node:select':   '要定位到某个节点（搜索列表、顺序面板点名时；data：id）',
    'picked:change': '已点集合变了（data：picked 数组、order 数组）',
    'layer:change':  '同屏点亮的档位变了（data：keys 数组）',
  },
  data: null,      // 建页时拼进来的数据，只读
  config: null,    // 这一页的配置（装哪些模块），只读
  env: Object.create(null),   // 服务名 → 服务实现
  services: new Map(),        // 服务名 → { provider, impl }
  modules: [],                // 登记过的模块：{ manifest, apply }
  sources: {},                // 页面认得的 BD 文件格式，一种一个文件（bd-source-*.js）

  /* 登记一种 BD 文件格式：{ detect(obj) 是否认得, toProfiles(obj) 转成档位列表 } */
  source(name, src) { this.sources[name] = src; },
  /* 把一份拖进来的文件内容转成档位列表。认不得就报错，不硬猜 */
  toProfiles(obj) {
    const src = Object.values(this.sources).find(s => { try { return s.detect(obj); } catch (e) { return false; } });
    if (!src) throw new Error('认不得的文件：只支持数据真源的规范构筑文件或 Maxroll 导出 JSON');
    return src.toProfiles(obj);
  },

  /* 登记一个模块。manifest = { name, provides?, inject?, listens?, emits? } */
  module(manifest, apply) { this.modules.push({ manifest, apply }); return apply; },

  _l: {}, _seq: 0, _eid: 0,
  on(type, fn) {
    if (!this.EVENTS[type]) throw new Error('事件没在内核登记：' + type);
    (this._l[type] = this._l[type] || []).push(fn);
  },
  emit(type, data, source) {
    if (!this.EVENTS[type]) throw new Error('事件没在内核登记：' + type);
    const env = { id: ++this._eid, type, source, time: new Date().toISOString(), data: data || {} };
    for (const fn of this._l[type] || []) fn(env);
  },

  /* 装载一个模块：先校验清单（L1），再建 ctx、跑 apply，返回的服务挂到 Trees.env 下 */
  use(m) {
    const mf = m.manifest, name = mf.name;
    if (this.services.has(name) && !(mf.provides || []).length) throw new Error('模块重名：' + name);
    for (const t of [...(mf.listens || []), ...(mf.emits || [])])
      if (!this.EVENTS[t]) throw new Error(`模块 ${name} 的事件没在内核登记：${t}`);
    const inject = mf.inject || {};
    for (const k of Object.keys(inject)) {
      if (inject[k] === 'required' && !this.services.has(k))
        throw new Error(`装载失败：${name} 必需的服务 ${k} 还没有（模块清单里要把它排在前面）`);
    }
    const ready = this._ready || (this._ready = []);
    const svc = n => this.services.get(n) ? this.services.get(n).impl : null;   // 用到时才取（迟绑定：两边互相要用的模块不必分先后）
    const ctx = {
      name, data: this.data,
      host: { svg: document.getElementById('svg'), root: document.getElementById('g') },   // 页面骨架，只读
      on: (type, fn) => {
        if (!(mf.listens || []).includes(type)) throw new Error(`模块 ${name} 没在清单里声明监听 ${type}`);
        this.on(type, fn);
      },
      emit: (type, data) => {
        if (!(mf.emits || []).includes(type)) throw new Error(`模块 ${name} 没在清单里声明发 ${type}`);
        this.emit(type, data, name);
      },
      onReady: fn => ready.push(fn),      // 全部模块装完后的收尾动作，按登记顺序执行
    };
    for (const k of Object.keys(inject)) {
      Object.defineProperty(ctx, k, { get: () => svc(k), enumerable: true });
      const need = inject[k];
      if (Array.isArray(need) && inject[k] !== 'optional') {
        const have = svc(k);
        for (const member of need) if (!have || !(member in have))
          throw new Error(`装载失败：${name} 要用 ${k}.${member}，但 ${k} 没有提供（${have ? '成员不存在' : '服务没装'}）`);
      }
    }
    const impl = m.apply(ctx) || {};
    for (const s of (mf.provides && mf.provides.length ? mf.provides : [name])) {
      if (this.services.has(s)) throw new Error(`服务重名：${s}（${name} 与 ${this.services.get(s).provider}）`);
      this.services.set(s, { provider: name, impl });
      this.env[s] = impl;
    }
    return impl;
  },

  /* 启动：按登记顺序逐个装入，最后统一跑收尾动作 */
  boot(payload, config) {
    this.data = payload; this.config = config;
    document.body.classList.add('tree-' + config.tree);
    for (const m of this.modules) this.use(m);
    for (const fn of this._ready || []) fn();
  },
};
