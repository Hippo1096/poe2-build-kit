// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09
// 静态审计（模块化范本的第三层执行者）＋每页装载一遍。建页与一致性检查都会跑它；有任何一条不过就退出码 1。
// 核对什么：
//   一、自述与清单一致：文件头 [BLUEPRINT-MODULE] 的 提供／需要／监听／发 与代码里的清单逐项相同；
//   二、自述与代码一致：用到的服务成员都在「需要」里、都在提供方的「提供」里；自己的「提供」逐个真的挂上了；声明了的监听与发都在代码里出现；
//   三、没有私通：不碰内核的登记表，不把服务存到变量里绕过声明（ctx.谁.名字 必须原样写）；
//   四、每页：页面设定模块排第一且只有一个；必需的服务排在前面；有人监听的事件有人发；真的装得起来。
// 用法：node tests/audit.js            （由 build.py 把清单经标准输入送进来）
//       node tests/audit.js --table    （按清单打印模块交互总表，给人看、贴进 README）
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MDIR = path.join(ROOT, 'modules');
const KERNEL = ['on', 'emit', 'onReady', 'data', 'host', 'name'];       // 内核给模块的东西（不算服务）
const bad = [];
const fail = msg => bad.push(msg);

// ---------- 取清单 ----------
globalThis.window = globalThis;
const manifests = {};                                                    // 模块名 → 清单
const texts = {};
for (const f of fs.readdirSync(MDIR).filter(x => x.endsWith('.js') && !x.startsWith('bd-source-')).sort()) {
  const name = f.slice(0, -3);
  texts[name] = fs.readFileSync(path.join(MDIR, f), 'utf8');
  globalThis.Trees = { module(m) { manifests[name] = m; } };
  new Function('window', texts[name])(globalThis.window);
}
const set = xs => [...new Set(xs)].sort();
const same = (a, b) => JSON.stringify(set(a)) === JSON.stringify(set(b));
const byService = {};                                                    // 服务名 → 模块名
for (const [name, m] of Object.entries(manifests)) for (const s of (m.provides && m.provides.length ? m.provides : [name])) byService[s] = name;
const newEvents = ['view:change', 'node:enter', 'node:leave', 'node:click', 'node:select', 'picked:change', 'layer:change'];   // 与内核 EVENTS 一致（下面会用内核核对）

// ---------- 一、二、三：逐个模块 ----------
const uses = {};                                                         // 模块名 → { '谁.名字': 次数 }
for (const [name, m] of Object.entries(manifests)) {
  const t = texts[name], head = t.slice(0, t.indexOf('Trees.module(')), body = t.slice(t.indexOf('Trees.module('));
  const code = body.slice(body.indexOf('function (ctx) {'))              // 只审入口函数里面的代码
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/(?<![:"\w])\/\/[^\n]*/g, '');   // 注释里的字不算代码
  if (!head.includes('[BLUEPRINT-MODULE]')) fail(`${name}：文件头没有 [BLUEPRINT-MODULE] 自述块`);
  const line = label => { const mm = head.match(new RegExp(' \\* ' + label + '：(.*)')); return mm ? mm[1].trim() : null; };
  const split = (s, sep = '、') => s === '无' || s === null ? [] : s.split(sep).map(x => x.trim()).filter(Boolean);
  // 一、自述块 ↔ 清单
  const gives = line('提供'), listens = line('监听'), emits = line('发'), need = line('需要');
  if (gives === null || listens === null || emits === null || need === null) fail(`${name}：自述块缺 提供／需要／监听／发 某一行`);
  if (gives !== null && !same(split(gives), m.gives)) fail(`${name}：自述块的「提供」与清单不一致`);
  if (listens !== null && !same(split(listens), m.listens || [])) fail(`${name}：自述块的「监听」与清单不一致`);
  if (emits !== null && !same(split(emits), m.emits || [])) fail(`${name}：自述块的「发」与清单不一致`);
  const needPairs = Object.entries(m.inject || {}).map(([k, v]) => `${k}（${[].concat(v).join('、')}）`);
  if (need !== null && !same(split(need, '；'), needPairs)) fail(`${name}：自述块的「需要」与清单不一致（${need}）`);
  // 二、代码里怎么用别人的服务
  const seen = {};
  const note = key => { seen[key] = (seen[key] || 0) + 1; };
  for (const mm of code.matchAll(/ctx\.([A-Za-z][\w-]*)\.([A-Za-z_]\w*)/g)) { if (!KERNEL.includes(mm[1])) note(mm[1] + '.' + mm[2]); }
  for (const mm of code.matchAll(/ctx\[['"]([\w-]+)['"]\]\.([A-Za-z_]\w*)/g)) note(mm[1] + '.' + mm[2]);
  uses[name] = seen;
  for (const key of Object.keys(seen)) {
    const [svc, member] = key.split('.');
    const inj = (m.inject || {})[svc];
    if (inj === undefined) { fail(`${name}：用了 ${key}，但清单里没有声明需要 ${svc}`); continue; }
    const owner = byService[svc];
    if (!owner) fail(`${name}：需要 ${svc}，但没有模块提供这个服务`);
    else if (!(manifests[owner].gives || []).includes(member)) fail(`${name}：用 ${key}，但 ${owner} 没有提供 ${member}`);
    if (Array.isArray(inj) && !inj.includes(member)) fail(`${name}：用了 ${key}，但「需要」里没列 ${member}`);
  }
  for (const [svc, inj] of Object.entries(m.inject || {})) {
    if (Array.isArray(inj)) for (const member of inj) if (!seen[svc + '.' + member]) fail(`${name}：「需要」里列了 ${svc}.${member}，代码里没用`);
  }
  // 写别人的服务＝越界
  for (const mm of code.matchAll(/ctx(?:\.([A-Za-z][\w-]*)|\[['"]([\w-]+)['"]\])\.([A-Za-z_]\w*)\s*=[^=]/g))
    fail(`${name}：直接改别人的服务（${mm[0].slice(0, 40)}），应该由对方提供函数`);
  // 三、私通与绕过声明
  for (const pat of [/Trees\.(env|services|modules)\b/, /\bctx\.state\b/, /\bsetPage\(/, /=\s*ctx\s*[;,)\n]/,
                     /const\s*\{[^}]*\}\s*=\s*ctx\b/, /const\s+\w+\s*=\s*ctx(?!(?:\.on|\.emit|\.onReady|\.data|\.host|\.name)\b)(?:\.[A-Za-z][\w-]*|\[['"][\w-]+['"]\])\s*;/,
                     /=\s*ctx\[['"][\w-]+['"]\]\s*;/]) {
    const mm = code.match(pat);
    if (mm) fail(`${name}：绕过声明的写法「${mm[0].trim().slice(0, 50)}」——用别人的服务必须原样写 ctx.谁.名字`);
  }
  // 自己的「提供」逐个挂上了，me.名字 也都在「提供」里
  const mine = set([...code.matchAll(/\bme\.([A-Za-z_]\w*)/g)].map(x => x[1]));
  // 返回的服务也可以写成一个对象字面量：const me = { 名字: …, 名字(…) {…} }，这些键也算挂上了
  const lit = code.match(/const me = \{\n([\s\S]*?)\n  \};/);      // 空的 const me = {}; 不算（它后面紧跟的是别的函数）
  if (lit) for (const mm of lit[1].matchAll(/^\s{4}([A-Za-z_]\w*)\s*[:(]/gm)) mine.push(mm[1]);
  for (const g of m.gives || []) if (!mine.includes(g)) fail(`${name}：清单说提供 ${g}，代码里没有挂上`);
  for (const x of mine) if (!(m.gives || []).includes(x)) fail(`${name}：挂了 me.${x}，但清单的「提供」里没有它`);
  // 声明的监听与发都在代码里出现，且都是内核登记过的事件
  const on = set([...code.matchAll(/ctx\.on\('([\w:-]+)'/g)].map(x => x[1]));
  const em = set([...code.matchAll(/ctx\.emit\('([\w:-]+)'/g)].map(x => x[1]));
  if (!same(on, m.listens || [])) fail(`${name}：代码里监听 ${JSON.stringify(on)}，清单写 ${JSON.stringify(m.listens || [])}`);
  if (!same(em, m.emits || [])) fail(`${name}：代码里发 ${JSON.stringify(em)}，清单写 ${JSON.stringify(m.emits || [])}`);
  for (const e of [...on, ...em]) if (!newEvents.includes(e)) fail(`${name}：事件 ${e} 没在内核登记`);
}

// ---------- 交互总表（从清单派生，给人看） ----------
if (process.argv.includes('--table')) {
  console.log('| 模块 | 提供 | 需要 | 监听 → 发 |');
  console.log('|---|---|---|---|');
  for (const [name, m] of Object.entries(manifests)) {
    const need = Object.entries(m.inject || {}).map(([k, v]) => `${k}（${[].concat(v).join('、')}）`).join('；') || '—';
    console.log(`| ${name} | ${(m.gives || []).join('、')} | ${need} | ${(m.listens || []).join('、') || '—'} → ${(m.emits || []).join('、') || '—'} |`);
  }
  process.exit(0);
}

// ---------- 四、每页 ----------
let input = '';
try { input = fs.readFileSync(0, 'utf8'); } catch (e) { /* 没有标准输入 */ }
if (input.trim()) {
  const { makeEnv } = require('./fakedom.js');
  const pages = JSON.parse(input);
  new Function('window', fs.readFileSync(path.join(ROOT, 'kernels', 'core.js'), 'utf8'))(globalThis.window);   // 装真内核，核对事件表
  const EVENTS = Object.keys(window.Trees.EVENTS);
  if (!same(EVENTS, newEvents)) fail(`审计脚本里记的事件表与内核不一致：${EVENTS} vs ${newEvents}`);
  for (const [pname, page] of Object.entries(pages)) {
    const names = page.cfg.modules;
    if (!names[0].endsWith('-page') || names.slice(1).some(x => x.endsWith('-page'))) fail(`${pname}：页面设定模块必须排第一且只有一个`);
    const order = {};
    names.forEach((n, i) => {
      if (!manifests[n]) return fail(`${pname}：模块清单里的 ${n} 没有登记`);
      order[n] = i;
    });
    for (const n of names) {
      const m = manifests[n]; if (!m) continue;
      for (const [svc, inj] of Object.entries(m.inject || {})) {
        // 提供者要在这一页里找（两个页面设定模块提供的是同一个服务名 page，各在各的页）
        const owner = names.find(x => x === svc || (manifests[x] && (manifests[x].provides || []).includes(svc)));
        if (!owner) { if (inj !== 'optional') fail(`${pname}：${n} 必需 ${svc}，但这一页没有模块提供`); continue; }
        if (inj !== 'optional' && order[owner] > order[n]) fail(`${pname}：${n} 必需 ${svc}，但 ${owner} 排在它后面`);
      }
    }
    const on = set(names.flatMap(n => manifests[n] ? manifests[n].listens || [] : []));
    const em = set(names.flatMap(n => manifests[n] ? manifests[n].emits || [] : []));
    for (const e of on) if (!em.includes(e)) fail(`${pname}：事件 ${e} 有人监听但这一页没人发`);
    // 真的装一遍：必需的服务缺成员、事件没声明，都会在这里炸出来
    try {
      const env = makeEnv();
      const load = (dir, f) => new Function('window', 'with(window){' + fs.readFileSync(path.join(ROOT, dir, f + '.js'), 'utf8') + '\n}')(env.window);
      load('kernels', 'core');
      for (const f of page.cfg.algorithms || []) load('algorithms', f);
      for (const f of page.cfg.sources || []) load('modules', f);
      for (const f of names) new Function('window', 'with(window){' + texts[f] + '\n}')(env.window);
      env.window.Trees.boot(page.payload, { tree: page.cfg.tree, modules: names });
      const loaded = [...env.window.Trees.services.keys()];
      for (const n of names) if (!loaded.includes(n) && !(manifests[n].provides || []).length) fail(`${pname}：${n} 没装上`);
    } catch (e) { fail(`${pname}：装不起来 —— ${e.message}`); }
  }
}

if (bad.length) { console.error('审计不过：\n  ' + bad.join('\n  ')); process.exit(1); }
console.log(`审计通过：${Object.keys(manifests).length} 个模块，自述、清单、代码三者一致，没有私通`);
