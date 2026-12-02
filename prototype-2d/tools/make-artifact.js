#!/usr/bin/env node
/* Builds artifact/index.html (page body without the document wrapper) for publishing
 * as a claude.ai Artifact; the src/*.js files are published alongside it. */
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace(/<!doctype html>\s*/i, '').replace(/<\/?html[^>]*>\s*/gi, '').replace(/<\/?head>\s*/gi, '')
  .replace(/<meta [^>]*>\s*/gi, '').replace(/<\/?body>\s*/gi, '')
  .replace(/<title>[^<]*<\/title>/, '<title>Forge &amp; Fire Playtest</title>')
  .replace(':root {', ':root { color-scheme:dark;');
fs.mkdirSync(path.join(root, 'artifact'), { recursive: true });
fs.writeFileSync(path.join(root, 'artifact', 'index.html'), html);
console.log('wrote artifact/index.html');
