import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {createHash} from 'node:crypto';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('new brand preserves supplied path and transform without active SVG content',()=>{
 const original=read('app/brand/simbolo-original.svg');
 for(const name of ['simbolo-grafito.svg','simbolo-claro.svg']){const svg=read('app/brand/'+name);assert.equal(svg.match(/\sd="([^"]+)"/)[1],original.match(/\sd="([^"]+)"/)[1]);assert.equal(svg.match(/transform="([^"]+)"/)[1],original.match(/transform="([^"]+)"/)[1]);assert.doesNotMatch(svg,/<script|<foreignObject|\bhref=|\bon\w+=|url\(/i);}
 const newSymbol=read('app/brand/moderno_app_simbolo_negro.svg');assert.match(newSymbol,/viewBox="0 0 186\.37916 149\.05239"/);assert.match(newSymbol,/<path fill="#000000"/);assert.doesNotMatch(newSymbol,/<script|<foreignObject|\bhref=|\bon\w+=|url\(/i);
});
test('document fallback stays on original wordmark independently of app identity',()=>{
 const html=read('app/index.html');const source=html.match(/function legacyDocumentLogo\(\)\{[^}]+\}/)[0];
 const context={};vm.runInNewContext(source+';result=legacyDocumentLogo()',context);assert.match(context.result,/src="\/brand\/modernoapp-grafito.svg"/);
 assert.doesNotMatch(html,/document\.querySelector\("\.logo"\)\.outerHTML/);assert.match(html,/function pdfFoot\(extra\)\{\s+return[^\n]+fileImageAttrs\("\/brand\/modernoapp-grafito.svg"\)/);
});

test('favicon is self-contained outlined artwork with square canvas',()=>{
 const svg=read('app/brand/favicon.svg');assert.match(svg,/viewBox="0 0 40 40"/);assert.match(svg,/<path/);
 assert.doesNotMatch(svg,/<text|<script|<foreignObject|\bhref=|\bon\w+=|url\(/i);
 const png=fs.readFileSync(new URL('../app/brand/icon-180.png',import.meta.url));assert.equal(png.readUInt32BE(16),180);assert.equal(png.readUInt32BE(20),180);
});

test('browser tab uses the fixed title and the approved versioned icon',()=>{
 const head=read('app/index.html').split('</head>',1)[0];
 const ico=fs.readFileSync(new URL('../app/brand/favicon-moderno-app.ico',import.meta.url));
 const expectedHash='f79b7bdeea53df7e802578ba79a8e885472b9b1df8bf731943a076e3e486ec9a';
 assert.equal(createHash('sha256').update(ico).digest('hex'),expectedHash);
 assert.deepEqual([...head.matchAll(/<title>([^<]+)<\/title>/g)].map(match=>match[1]),['Moderno App']);
 assert.deepEqual([...head.matchAll(/<link\s+rel="(?:shortcut )?icon"[^>]+>/g)].map(match=>match[0]),[
  `<link rel="icon" type="image/x-icon" href="/brand/favicon-moderno-app.ico?v=${expectedHash.slice(0,12)}">`,
 ]);
});
