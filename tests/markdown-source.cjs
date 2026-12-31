const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// 只加载对话导出，保持与双端组装器相同的模块顺序和严格模式。
const parts = require('../src/modules.json')
    .filter(name => name.startsWith('features/markdown/') && name.endsWith('.js'))
    .map(name => readFileSync(join(__dirname, '../src', name), 'utf8'));
module.exports = ['"use strict";', ...parts, 'mdExportUnit'].join('\n\n');
