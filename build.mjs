import fs from 'node:fs';import path from 'node:path';import {gzipSync} from 'node:zlib';import {createHash} from 'node:crypto';
import {readSources} from './inspect.mjs';import {normalize,cents} from './src/search.mjs';
fs.mkdirSync('dist',{recursive:true});fs.mkdirSync('output',{recursive:true});
let stored;
if(!process.argv.includes('--csv')&&fs.existsSync('data/prices.json'))stored=JSON.parse(fs.readFileSync('data/prices.json','utf8'));
const sources=stored?[]:readSources(),map=new Map(),stats=stored?.meta.sources||[];
for(const [i,s]of sources.entries()){const ki=s.header.indexOf(s.key),pi=s.header.indexOf(s.price);let missing=0;for(const r of s.rows){if(r.length!==s.header.length)throw Error('Число столбцов: '+r[0]);const raw=r[ki].trim(),key=normalize(raw),n=cents(r[pi]);if(!key)throw Error('Пустой номер');if(n===null)missing++;if(!map.has(key))map.set(key,[key,raw,null,null]);const entry=map.get(key);entry[2+i]??=[];if(!entry[2+i].includes(n))entry[2+i].push(n);}stats.push({name:path.basename(s.file),priceColumn:s.price,rows:s.rows.length,missing,sha256:createHash('sha256').update(s.raw).digest('hex')});}
const records=stored?.records||[...map.values()].sort((a,b)=>a[0].localeCompare(b[0],'en')),meta={version:JSON.parse(fs.readFileSync('package.json','utf8')).version,date:'15.07.2024',count:records.length,sources:stats};
const json=JSON.stringify({meta,records}),packed=gzipSync(Buffer.from(json),{level:9}).toString('base64');
const search=fs.readFileSync('src/search.mjs','utf8').replaceAll('export function','function');
const app=fs.readFileSync('src/app.js','utf8');
let html=fs.readFileSync('src/index.html','utf8').replace('/* STYLES */',fs.readFileSync('src/style.css','utf8')).replace('<!-- ART -->',fs.readFileSync('src/art.html','utf8')).replace('/* MODULE */',search+'\n'+app).replace('DATA_PLACEHOLDER',packed).replaceAll('COUNT_PLACEHOLDER',new Intl.NumberFormat('ru-RU').format(meta.count));
fs.writeFileSync('dist/index.html',html);fs.writeFileSync('output/data.json',json);fs.writeFileSync('output/source-audit.json',JSON.stringify(meta,null,2));
console.log(JSON.stringify({unique:meta.count,rows:stats.map(s=>s.rows),htmlBytes:Buffer.byteLength(html),missing:stats.map(s=>s.missing),conflicting:records.filter(r=>r[2]?.length>1||r[3]?.length>1).length}));
