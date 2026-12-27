// AI-Provenance: ZCode Hippo1096 [07B1F500] | 2026-12-15
// 固定 1214 的 29 目标与升华，代价规则复用 1213 样本。不随 user/ 正式稿换表或改目标而漂移。
const { costs, attrs } = require('./决斗者-世界切割者-1213初版选路稿.json').route;
const goals = '41512 44605 47363 25513 41210 48006 56910 38888 5710 17340 59263 19442 45013 46060 13708 15435 63451 44836 53853 35855 35739 59767 45363 64321 10048 1087 52392 20397 6544'.split(' ');
module.exports = {
  name: '旧表回归样本', class: 'Duelist', route: { goals, costs, attrs },
  ascendancy: { name: 'Master at Arms', goals: ['多面大师', '成长岁月', '战斗传统', '防御流派'], budget: 8, history: [] }
};
