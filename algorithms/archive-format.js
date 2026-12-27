/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-12 */
/*
 * 纯计算：已点存档文件的读与写（格式与现行两个工具的 picked/ 目录相同，互相认得）。
 * _schema 必须居首（文件各字段含义的人读说明，改字段先改这里）。
 * order＝已点节点号列表（按标记顺序）；choices＝多选一的抉择 {母节点号: 选项号}（没有抉择时不写这个字段）；
 * date／auto／app／kind＝日期／是否自动存档／来源页面／种类。
 * 读只有 parseArchive 一个入口：旧的纯数组、只有 order 的对象、带 choices 的对象都认，一律归一成 {order, choices}。
 * 抉择依附于已点：母节点没点，它的抉择就不成立（pruneChoices 负责去掉）。
 */
window.TreeAlgos = window.TreeAlgos || {};

/* 归一一份抉择表：键值都转成字符串号，不是「号: 号」的条目丢弃 */
function normChoices(c) {
  const out = {};
  if (c && typeof c === 'object' && !Array.isArray(c)) {
    for (const k of Object.keys(c)) {
      const v = c[k];                                   // 值只认数或数字串（数组、对象之类一律不认）
      if (/^\d+$/.test(k) && (typeof v === 'number' || typeof v === 'string') && /^\d+$/.test(String(v))) out[k] = String(v);
    }
  }
  return out;
}

/* 读：返回 {order, choices}。节点号一律转成字符串；order 里重复的只留第一个 */
TreeAlgos.parseArchive = function (text) {
  const d = JSON.parse(text);
  const arr = Array.isArray(d) ? d : (d.order || []);
  if (!Array.isArray(arr)) throw new Error('存档里没有 order 列表');
  return { order: [...new Set(arr.map(String))], choices: normChoices(Array.isArray(d) ? null : d.choices) };
};
/* 只要已点顺序的旧调用点 */
TreeAlgos.parsePicked = function (text) { return TreeAlgos.parseArchive(text).order; };

/* 这份存档是哪个页面写的：有 app 字段就返回它，没有（纯数组）返回 null */
TreeAlgos.archiveApp = function (text) {
  const d = JSON.parse(text);
  return !Array.isArray(d) && d.app ? String(d.app) : null;
};

/* 抉择依附于已点：母节点不在已点集合里，就删掉它的抉择。返回删掉的母节点号 */
TreeAlgos.pruneChoices = function (choices, pickedSet) {
  const removed = [];
  for (const k of Object.keys(choices)) if (!pickedSet.has(k)) { delete choices[k]; removed.push(k); }
  return removed;
};

/* 写：app＝来源页面；choices＝{母节点号: 选项号}，为空时不写这个字段（文件与旧版一字不差）；
 * layersOn＝当前点亮的档位名，没有档位的页面不传。种类跟着有没有档位信息走：有＝picked-nodes+bd-ref，没有＝picked-nodes */
TreeAlgos.archiveData = function (app, pickedOrder, date, layersOn, choices) {
  const c = normChoices(choices);
  const out = { app, date, auto: false, order: pickedOrder.slice() };
  if (Object.keys(c).length) out.choices = c;
  if (layersOn) {
    out._schema = 'BD 信息在 bd 字段（bd_names=档名列表，layers_on=当前点亮图层）；已点节点在 order 字段（按标记顺序）'
      + (out.choices ? '；choices＝多选一的抉择（母节点号→选项号）' : '');
    out.kind = 'picked-nodes+bd-ref';
    out.bd = { bd_names: layersOn.names || [], layers_on: layersOn.on || [] };
  } else {
    out._schema = '字段说明见本字段值；已点节点在 order 字段（按点亮顺序）；本工具无 BD 概念'
      + (out.choices ? '；choices＝多选一的抉择（母节点号→选项号）' : '');
    out.kind = 'picked-nodes';
  }
  return out;
};

/* 文件名：MMDDNN-已点.json。NN 是当日流水号，从已有文件名里取当日最大号加一 */
TreeAlgos.archiveName = function (names, date, tag) {
  const pfx = String(date.getMonth() + 1).padStart(2, '0') + String(date.getDate()).padStart(2, '0');
  let mx = 0;
  const end = tag ? '-已点-' + tag + '.json' : '-已点.json';   // tag＝树名（主树／异界）：两页共用一个文件夹，靠文件名肉眼区分
  for (const n of names) { const m = /^(\d{4})(\d{2})(-已点(?:-[^.]+)?)\.json$/.exec(n); if (m && m[1] === pfx && m[3] + '.json' === end) mx = Math.max(mx, +m[2]); }
  return pfx + String(mx + 1).padStart(2, '0') + end;
};
