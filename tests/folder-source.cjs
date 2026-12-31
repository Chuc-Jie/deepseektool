const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const parts = require('../src/modules.json')
    .filter(name => name.startsWith('features/folder/') && name.endsWith('.js'))
    .map(name => readFileSync(join(__dirname, '../src', name), 'utf8'));
module.exports = ['"use strict";', ...parts].join('\n\n');
