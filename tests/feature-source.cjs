const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const names = require('../src/modules.json').flat();

// 按生产清单顺序加载某个功能的 JS，跳过 CSS 和其他功能。
module.exports = function featureSource(feature) {
    const parts = names.filter(name => name.startsWith('features/' + feature + '/') && name.endsWith('.js'))
        .map(name => readFileSync(join(__dirname, '../src', name), 'utf8'));
    if (!parts.length) throw new Error('未找到功能模块 ' + feature);
    return ['"use strict";', ...parts].join('\n\n');
};
