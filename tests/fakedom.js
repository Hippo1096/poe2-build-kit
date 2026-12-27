// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-08
// 测试用的假网页环境：记得住画了什么、能手动拨时间、能触发事件。旧页面与新页面共用同一套。
'use strict';
function makeEnv() {
  const byIdReg = new Map(), all = [];
  let clock = 1000, rafSeq = 0;
  const rafQueue = new Map();
  function el(tag) {
    const o = {
      tag, attrs: {}, children: [], dataset: {}, listeners: {}, style: { setProperty(k, v) { this[k] = String(v); }, getPropertyValue(k) { return this[k] || ''; } }, _html: '', _text: '', value: '', parentNode: null,
      clientWidth: 1920, clientHeight: 1080, placeholder: '', onclick: null, onchange: null, scrollTop: 0, _id: '', _class: '',
      get id() { return this._id; }, set id(v) { this._id = v; byIdReg.set(v, this); },
      get className() { return this._class; }, set className(v) { this._class = String(v); this.classList._s = new Set(String(v).split(/\s+/).filter(Boolean)); },
      get textContent() { return this._text; }, set textContent(v) { this._text = String(v); },
      // 不解析超文本，只记字符串；但字符串里写了 id 的元素要能被 getElementById 找到（与真浏览器一致）
      get innerHTML() { return this._html; },
      set innerHTML(v) {
        this._html = String(v); this.children = [];
        for (const m of this._html.matchAll(/<(\w+)[^>]*\sid="([^"]+)"/g)) if (!byIdReg.has(m[2])) byIdReg.set(m[2], el(m[1]));
      },
      get firstChild() { return this.children[0] || null; },
      setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = String(v); if (k === 'class') this.className = String(v); },
      getAttribute(k) { return this.attrs[k]; },
      removeAttribute(k) { delete this.attrs[k]; },
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
      insertBefore(c, ref) { c.parentNode = this; const i = this.children.indexOf(ref); i < 0 ? this.children.push(c) : this.children.splice(i, 0, c); return c; },
      removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; return c; },
      remove() { if (this.parentNode) this.parentNode.removeChild(this); },
      addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); },
      querySelectorAll() { return []; },
      click() { lastAnchor = this; },               // 超文本没有解析成元素，所以按类名找不到东西
      getBoundingClientRect() { return { left: 0, top: 0, width: 1920, height: 1080 }; },
    };
    o.classList = { _s: new Set(), add(...c) { c.forEach(x => this._s.add(x)); }, remove(...c) { c.forEach(x => this._s.delete(x)); },
      contains(c) { return this._s.has(c); },
      toggle(c, f) { if (f === undefined) f = !this._s.has(c); f ? this._s.add(c) : this._s.delete(c); return f; } };
    all.push(o);
    return o;
  }
  const svg = el('svg'), g = el('g'); svg.id = 'svg'; g.id = 'g'; svg.appendChild(g);
  const hint = el('div'); hint.id = 'hint';
  const body = el('body'); body.appendChild(svg); body.appendChild(hint);
  const store = new Map();
  const api = {
    window: null, document: null, svg, g, body, all,
    requestAnimationFrame: fn => { const id = ++rafSeq; rafQueue.set(id, fn); return id; },
    cancelAnimationFrame: id => rafQueue.delete(id),
    performance: { now: () => clock },
    run(t) { clock = t; const fns = [...rafQueue.values()]; rafQueue.clear(); for (const fn of fns) fn(t); },
    fire(target, type, ev) { for (const fn of target.listeners[type] || []) fn(Object.assign({ stopPropagation() {}, preventDefault() {} }, ev)); },
    // 找悬停提示与聚焦环：都没有固定 id，按样式和类名找
    tip: () => body.children.find(c => String(c.style.cssText || '').startsWith('position:fixed;z-index:20')),
    focus: () => all.find(e => e.tag === 'circle' && e.classList.contains('focusring')),
  };
  // 浏览器里挂在 window 上的名字就是全局名，页面脚本用 with(window) 跑，所以全局量都放到 window 上
  const window = {
    innerWidth: 1920, innerHeight: 1080, addEventListener() {}, TreeAlgos: null,
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    location: { search: '' }, URLSearchParams, performance: api.performance,
    requestAnimationFrame: api.requestAnimationFrame, cancelAnimationFrame: api.cancelAnimationFrame,
  };
  // 下载与提示要用到的东西
  window.URL = { createObjectURL: blob => { api.blobs.push(blob); return 'blob:' + api.blobs.length; }, revokeObjectURL() {} };
  window.Blob = class { constructor(parts) { this.parts = parts; } };
  api.blobs = []; let lastAnchor = null; api.lastAnchor = () => lastAnchor;
  const document = { createElementNS: (ns, tag) => el(tag), createElement: tag => el(tag), body,
    getElementById: id => byIdReg.get(id) || null,
    querySelectorAll: sel => { const m = sel.match(/^(\w+)\.(\w+)$/); return m ? all.filter(e => e.tag === m[1] && e.classList.contains(m[2])) : []; } };
  window.document = document; window.window = window;
  api.window = window; api.document = document;
  return api;
}
module.exports = { makeEnv };
