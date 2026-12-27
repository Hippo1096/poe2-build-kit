// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09
// 在 Node 里用假网页试存档模块：顶栏按钮、导出的数据与文件名、导入解析、加载 BD。
// 用法：node run_archive.js <页面html> <passive|atlas> <旧工具的一份已点存档> [<规范构筑文件> <Maxroll 导出件>]
'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv } = require('./fakedom.js');
const [HTML, TREE, OLD, CANON, MAXROLL] = process.argv.slice(2);
if (!HTML || !TREE || !OLD) { console.error('用法：node run_archive.js <页面html> <passive|atlas> <旧存档> [<规范构筑> <Maxroll>]'); process.exit(2); }
const fail = [];
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const html = fs.readFileSync(HTML, 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const page = new Function('window', 'with(window){\n' + blocks.join('\n;\n') + '\n}');
const env = makeEnv();
page(env.window);
const T = env.window.Trees, S = T.env, D = T.data;
const bar = env.document.getElementById('bar');
const A = TreeAlgos_expect();
function TreeAlgos_expect() { return env.window.TreeAlgos; }

// ---- 一、顶栏：三个按钮文字，排在计数之前；异界页没有「加载BD」 ----
{
  const kids = bar.children, cntAt = kids.findIndex(c => c.id === 'cnt');
  const exp = kids.findIndex(c => c.textContent === '⇩导出已点');
  const labels = kids.slice(exp, cntAt).map(c => (c.children[0] || c).textContent);   // 从「导出已点」起到计数前；下拉列表取第一项
  const want = TREE === 'passive' ? ['⇩导出已点', '⇧导入已点', '⇧加载BD', '↻刷新BD'] : ['⇩导出已点', '⇧导入已点'];   // 这一轮是不支持文件夹授权的退路；刷新当前 BD 的测试在 test_refresh_bd.js
  if (!eq(labels, want)) fail.push('顶栏按钮不对：' + labels.join(','));
  if (kids[cntAt + 1]) fail.push('计数后面还有元素');
  if (TREE !== 'passive' && S.archive.loadBdText) fail.push('异界页不该有加载 BD');
  if (!S.archive.loadBdText && TREE === 'passive') fail.push('主树页缺加载 BD');
}

// ---- 二、导出：字段与现行页面写的存档相同；旧 picked/ 目录里更早的存档也要能导入 ----
const old = JSON.parse(fs.readFileSync(OLD, 'utf8'));
S.archive.importPickedText(JSON.stringify(old));
const data = S.archive.exportData();
{
  const wantKeys = (TREE === 'passive'
    ? ['_schema', 'app', 'auto', 'bd', 'date', 'kind', 'order']
    : ['_schema', 'app', 'auto', 'date', 'kind', 'order']).sort();
  if (!eq(Object.keys(data).sort(), wantKeys)) fail.push(`导出的字段不对：${Object.keys(data)}`);
  for (const k of ['app']) if (data[k] !== old[k]) fail.push(`导出的 ${k} 与旧存档不同：${data[k]}`);
  if (data.auto !== false) fail.push('手动导出却标成了自动存档');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date)) fail.push('导出的日期不对：' + data.date);
  if (!eq(data.order, [...new Set(old.order)].map(String).filter(id => S.viewer.byId[id]))) fail.push('导出的已点顺序与导入的不一致');
  if (TREE === 'passive' && !data.bd) fail.push('主树页的导出缺 bd 字段');
}
S.archive.exportPicked();
{
  const a = env.lastAnchor(), blob = env.blobs.slice(-1)[0];
  if (!a || !/^\d{6}-已点\.json$/.test(a.download)) fail.push('下载的文件名不对：' + (a && a.download));
  if (a.parentNode) fail.push('下载用的链接没从页面上拿掉');
  if (!blob || !eq(JSON.parse(blob.parts.join('')), data)) fail.push('下载的内容与导出数据不一致');
}
{
  const name0 = TreeAlgos_expect().archiveName(['1208-已点.json', '1209-已点.json', 'x.json'], new Date(2026, 11, 9));
  const name1 = TreeAlgos_expect().archiveName([], new Date(2026, 11, 9));
  if (name0 !== '120901-已点.json' || name1 !== '120901-已点.json') fail.push(`文件名流水不对：${name0}，${name1}`);
  const sameDay = TreeAlgos_expect().archiveName(['1209-已点.json', '120903-已点.json'], new Date(2026, 11, 9));
  if (sameDay !== '120904-已点.json') fail.push('当日有存档时流水号没加一：' + sameDay);
  // 带树名：两页共用一个文件夹，各编各的号
  const mixed = ['120901-已点.json', '120903-已点-异界.json', '120902-已点-主树.json'];
  const d = new Date(2026, 11, 9);
  if (TreeAlgos_expect().archiveName(mixed, d, '主树') !== '120903-已点-主树.json' || TreeAlgos_expect().archiveName(mixed, d, '异界') !== '120904-已点-异界.json')
    fail.push('带树名的流水号不对');
}

// ---- 三、导入：数组、带 order 的对象、重复项、认不得的节点 ----
{
  const ids = S.viewer.ids.slice(0, 5);
  if (S.archive.importPickedText(JSON.stringify([ids[0], ids[1], ids[0], '不存在的节点'])) !== 2) fail.push('数组形式的导入不对');
  if (!eq(S.picked.pickedOrder, [ids[0], ids[1]])) fail.push('导入后已点顺序不对');
  if (S.archive.importPickedText(JSON.stringify({ order: [ids[2], ids[3], ids[2]], date: '2026-12-09' })) !== 2) fail.push('带 order 的导入不对');
  if (!eq(S.picked.pickedOrder, [ids[2], ids[3]])) fail.push('导入后已点顺序不对');
  let threw = false; try { S.archive.importPickedText('{"order":5}'); } catch (e) { threw = true; }
  if (!threw) fail.push('认不得的存档没报错');
  threw = false; try { S.archive.importPickedText('不是存档'); } catch (e) { threw = true; }
  if (!threw) fail.push('不是存档的文本没报错');
  // 另一棵树写的存档必须拒收（2026-12-09：来源标记以前只是写着，导入时不看）
  { const other = TREE === 'passive' ? 'atlas-tree-map' : 'bd-treemap', before = S.picked.pickedOrder.slice();
    let msg = ''; try { S.archive.importPickedText(JSON.stringify({ app: other, order: S.viewer.ids.slice(0, 3) })); } catch (e) { msg = e.message; }
    if (!msg.includes('另一棵树')) fail.push('另一棵树的存档没被拒收：' + (msg || '没报错'));
    if (!eq(S.picked.pickedOrder, before)) fail.push('拒收之后已点被改动'); }
}

(async () => {
// ---- 四、按钮真的接上了：点「导入已点」再选文件，已点被恢复 ----
{
  const kids = bar.children, i = kids.findIndex(c => c.textContent === '⇧导入已点');
  const wantPick = S.viewer.ids[7];
  if (!kids[i]) fail.push('顶栏找不到「导入已点」');
  else kids[i].onclick();
  const input = env.all.filter(e => e.tag === 'input' && e.type === 'file')[0];
  if (!input || input.accept !== '.json') fail.push('导入按钮没有弹出选文件');
  else {
    const id = S.viewer.ids[7];
    input.files = [{ text: async () => JSON.stringify([id]) }];
    env.fire(input, 'change');
  }
  await new Promise(r => setTimeout(r, 30));
  if (!eq(S.picked.pickedOrder, [wantPick])) fail.push('选文件导入后已点不对：' + S.picked.pickedOrder);
}

// ---- 五、加载 BD（主树页）：当前版本的样本加载正确；0.5 时期的样本被拦住（它的点法在 1.0 树上不成立） ----
if (TREE === 'passive') {
  const before = S['bd-layers'].LAYERS;
  const deep = () => JSON.stringify(S['bd-layers'].LAYERS);
  for (const f of [CANON].filter(Boolean)) {
    const profiles = T.toProfiles(JSON.parse(fs.readFileSync(f, 'utf8')));
    const n = S.archive.loadBdText(fs.readFileSync(f, 'utf8'));
    if (n !== profiles.length) fail.push(`加载 ${path.basename(f)}：档位数不对`);
    // 1.0 起页面不再自带示例 BD（原先这里比的是「与页面自带的一致」）：改成同一份文件加载两遍结果相同，且与加载前不同
    const once = deep();
    if (once === JSON.stringify(before)) fail.push(`加载 ${path.basename(f)} 后档位没有变`);
    S.archive.loadBdText(fs.readFileSync(f, 'utf8'));
    if (deep() !== once) fail.push(`加载 ${path.basename(f)}：同一份加载两遍结果不同`);
    if (!eq(JSON.parse(env.window.localStorage.getItem('bdmap_profiles_v1')), profiles)) fail.push('浏览器没记住转换后的档位');
    let threw = false; try { S.archive.loadBdText('{"hello":1}'); } catch (e) { threw = e.message.includes('认不得的文件'); }
    if (!threw) fail.push('认不得的 BD 文件没报出「认不得的文件」');
    threw = false; try { S.archive.loadBdText('不是文件'); } catch (e) { threw = true; }
    if (!threw) fail.push('不是文件的文本没报错');
  }
  if (MAXROLL) {   // 第二个样本是 0.5 时期的：必须拦住，且不动页面上已有的档位
    const keep = deep(); let msg = '';
    try { S.archive.loadBdText(fs.readFileSync(MAXROLL, 'utf8')); } catch (e) { msg = e.message; }
    if (!/旧版本/.test(msg)) fail.push('0.5 时期的 BD 没被拦住：' + (msg || '没报错'));
    if (deep() !== keep) fail.push('拦下旧版 BD 时却改动了页面上已有的档位');
  }
  const viaFn = (S.archive.loadBdText(fs.readFileSync(CANON, 'utf8')), deep());   // 同一份文件走函数加载的结果，作对照
  const kids = bar.children, i = kids.findIndex(c => c.textContent === '⇧加载BD');
  if (!kids[i]) fail.push('顶栏找不到「加载BD」'); else kids[i].onclick();
  const input = env.all.filter(e => e.tag === 'input' && e.type === 'file')[0];
  if (!input) fail.push('加载 BD 按钮没有弹出选文件');
  else { input.files = [{ text: async () => fs.readFileSync(CANON, 'utf8') }]; env.fire(input, 'change'); }
  await new Promise(r => setTimeout(r, 30));
  if (!eq(S['bd-layers'].LAYERS, JSON.parse(viaFn))) fail.push('经按钮加载 BD 后档位不对');
}
// ---- 四、支持文件夹授权的浏览器：导出直接写进已点文件夹，导入是下拉列表，都不开选文件的窗口 ----
{
  const env2 = makeEnv(), kv = new Map();
  const req = act => { const q = {}; setTimeout(() => act(q), 0); return q; };
  const os = () => ({ get: k => req(q => { q.result = kv.get(k); q.onsuccess(); }), put: (v, k) => req(q => { kv.set(k, v); q.onsuccess(); }) });
  const db = { createObjectStore() {}, transaction: () => ({ objectStore: os }) };
  env2.window.indexedDB = { open: () => req(q => { q.result = db; q.onsuccess(); }) };
  const files = {};
  const fh = name => ({ kind: 'file', name, getFile: async () => ({ text: () => Promise.resolve(files[name]) }),   // 与真浏览器一致：取文件、读内容都是异步
    createWritable: async () => { let buf = ''; return { write: async b => { buf = b.parts.join(''); }, close: async () => { files[name] = buf; } }; } });
  const dir = { name: 'picked', kind: 'directory', queryPermission: async () => 'granted', requestPermission: async () => 'granted',
    entries: async function* () { for (const n of Object.keys(files)) yield [n, fh(n)]; },
    getFileHandle: async (n, o) => { if (!(n in files) && !(o && o.create)) throw new Error('没有这个文件：' + n); files[n] = files[n] || ''; return fh(n); } };   // 真浏览器里返回 Promise
  let pickCalls = 0;
  env2.window.showDirectoryPicker = async () => { pickCalls++; throw Object.assign(new Error('不该弹选文件夹窗口'), { name: 'AbortError' }); };
  const wait = () => new Promise(r => setTimeout(r, 60));
  page(env2.window);
  const S2 = env2.window.Trees.env, bar2 = env2.document.getElementById('bar');
    const TAG = TREE === 'passive' ? '主树' : '异界';                 // 文件名里的树名跟着页面走
  kv.set('pickedDir', dir);
  // 顶栏现在有三个下拉（1213 起最前面多了「职业」选择），按首项文字认「导入已点」那个
  const sel = () => bar2.children.find(c => c.tag === 'select' && c.children[0] && c.children[0].textContent === '⇧导入已点');
  const opts = () => sel().children.map(o => o.textContent);
  files['112609-已点.json'] = fs.readFileSync(OLD, 'utf8');       // 旧工具留下的一份存档
  await S2.archive.refreshMenu(); await wait();
  if (!sel()) fail.push('没有「导入已点」下拉列表');
  // 两页共用一个文件夹：别的树的存档、空文件、坏文件都不列
  files['120901-已点-' + (TAG === '主树' ? '异界' : '主树') + '.json'] = JSON.stringify({ app: '另一棵树', order: [] }); files['120903-已点.json'] = ''; files['120904-已点.json'] = '{坏了';
  await S2.archive.refreshMenu(); await wait();
  if (opts().length !== 2) fail.push('别的树的存档或坏文件被列进了下拉：' + opts().join(' | '));
  delete files['120901-已点-' + (TAG === '主树' ? '异界' : '主树') + '.json']; delete files['120903-已点.json']; delete files['120904-已点.json'];
  const openBtn = bar2.children.find(c => c.textContent === '📁已点文件夹');
  const at = n => bar2.children.indexOf(bar2.children.find(c => c.textContent === n));
  if (!(at('⇩导出已点') < bar2.children.indexOf(sel()) && bar2.children.indexOf(sel()) < at('📁已点文件夹'))) fail.push('顶栏次序不对：应为 导出、导入、已点文件夹');
  if (env2.window.location.href) fail.push('没点按钮就去打开文件夹了');
  if (openBtn) openBtn.onclick();
  if (env2.window.location.href !== 'poe2trees-picked://open') fail.push('「已点文件夹」按钮没有触发打开协议');
  // 「加载BD」在支持文件夹授权时也是下拉（1212 用户定），所以两页都不再挂选文件的输入框
  if (env2.all.filter(e => e.tag === 'input' && e.type === 'file').length !== 0)
    fail.push('支持文件夹授权时还挂着选文件的输入框');
  else {
    const sels = bar2.children.filter(c => c.tag === 'select' && !(c.children[0] && c.children[0].textContent.startsWith('职业'))).map(c => c.children.map(o => o.textContent));   // 「职业」下拉归 test_class_switch.js 管
    if (!eq(sels, TREE === 'passive' ? [['⇧导入已点', '📄 112609-已点.json'], ['⇧加载BD', '🔁恢复文件夹权限']] : [['⇧导入已点', '📄 112609-已点.json']]))
      fail.push('下拉列表不对：' + JSON.stringify(sels));   // bd/ 还没建：加载BD 的下拉里只有「恢复」一项
    else {
    if (!eq(opts(), ['⇧导入已点', '📄 112609-已点.json'])) fail.push('下拉列表不对：' + opts().join(' | '));
    // 导出：直接写进文件夹，当天第一份
    const before = env2.lastAnchor();
    const n1st = env2.window.TreeAlgos.archiveName([], new Date(), TAG), n1next = String(+n1st.slice(0, 6) + 1).padStart(6, '0') + n1st.slice(6);
    const n1 = await S2.archive.exportPicked(); await wait();
    if (n1 !== n1st) fail.push('导出的文件名不对：' + n1);
    const n2 = await S2.archive.exportPicked(); await wait();
    if (n2 !== n1next) fail.push('同一天第二份的流水号没加一：' + n2);
    if (env2.lastAnchor() !== before) fail.push('有已点文件夹时导出却走了下载');
    if (!eq(JSON.parse(files[n1st]).order, [])) fail.push('导出文件里的已点顺序不对');
    if (!eq(opts(), ['⇧导入已点', '📄 ' + n1next, '📄 ' + n1st, '📄 112609-已点.json']))
      fail.push('导出后下拉列表没跟着更新：' + opts().join(' | '));
    // 导入：从下拉列表选一份，不开窗口
    const want = [...new Set(JSON.parse(files['112609-已点.json']).order)].map(String).filter(id => S2.viewer.byId[id]);
    sel().value = '112609-已点.json'; env2.fire(sel(), 'change'); await wait();
    if (!eq(S2.picked.pickedOrder, want)) fail.push(`从下拉列表导入后已点不对：${S2.picked.pickedOrder.length} / ${want.length}`);
    if (sel().value !== '') fail.push('导入后下拉列表没有复位');
    // 权限被收回：导出什么都不做、不弹选文件夹窗口、不报错
    dir.queryPermission = async () => 'prompt'; dir.requestPermission = async () => 'denied';
    const n3 = await S2.archive.exportPicked();
    if (n3 !== null || pickCalls !== 0) fail.push('没拿到授权时导出不该写文件也不该弹窗口');
    if (Object.keys(files).length !== 3) fail.push('没拿到授权时却多出了文件');
    }
  }
}
if (fail.length) { console.error('不一致：\n  ' + fail.join('\n  ')); process.exit(1); }
console.log(`存档模块通过（${TREE}）：顶栏 ${bar.children.length} 个元素；导出字段 ${Object.keys(data).length} 个与现行页面相同；导入、加载 BD 均正常`);
})();
