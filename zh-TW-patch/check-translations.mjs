import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const dir=path.dirname(fileURLToPath(import.meta.url));
const root=path.dirname(dir);
const out=path.join(root,'translation-audit-report');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const hash=s=>createHash('sha256').update(s,'utf8').digest('hex').slice(0,16);
const flatten=(obj,keys=[],map=new Map())=>{if(typeof obj==='string')map.set(JSON.stringify(keys),obj);else if(obj && typeof obj==='object'&&!Array.isArray(obj))for(const [k,v] of Object.entries(obj))flatten(v,[...keys,k],map);return map;};
const tokens=(s,re)=>[...s.matchAll(re)].map(m=>m[0]).sort();
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const report={missing:[],changed:[],obsolete:[],errors:[],summary:{}};
fs.mkdirSync(out,{recursive:true});
try {
const checks=read(path.join(dir,'source-checksums.json'));
for(const [name,relative] of [['app','extracted/app.json'],['assets','assets.json']]){
 const en=flatten(read(path.join(root,'apps/web/app/localization/locales/en-US',relative)));
 const zh=flatten(read(path.join(dir,name+'.json')));
 const old=flatten(read(path.join(dir,'baseline',name+'.json')));
 const index=new Map(checks[name].map(([k,h])=>[JSON.stringify(k),h]));
 let matched=0, valid=0;
 for(const [key,english] of en){
  const chinese=zh.get(key), previous=old.get(key), expected=index.get(key);
  const item={dictionary:name,key:JSON.parse(key),english,previousEnglish:previous??null,chinese:chinese??null};
  const approved=expected===hash(english)&&chinese!==undefined;
  if(approved)matched++;
  if(chinese===undefined||expected===undefined)report.missing.push(item);
  if(expected!==undefined&&expected!==hash(english))report.changed.push({...item,previousEnglish:previous!==undefined&&hash(previous)===expected?previous:null});
  const issues=[];
  if(expected!==undefined&&(previous===undefined||hash(previous)!==expected))issues.push('baseline-checksum-mismatch');
  if(chinese!==undefined){
   if(english.trim()&&!chinese.trim())issues.push('empty-translation');
   const source=approved?english:(previous!==undefined&&hash(previous)===expected?previous:english);
   if(!same(tokens(source,/\{\{[^{}]+\}\}/g),tokens(chinese,/\{\{[^{}]+\}\}/g)))issues.push('interpolation-mismatch');
   if(!same(tokens(source,/<\/?[A-Za-z0-9][\w:-]*(?:\s[^<>]*?)?\s*\/?>/g),tokens(chinese,/<\/?[A-Za-z0-9][\w:-]*(?:\s[^<>]*?)?\s*\/?>/g)))issues.push('markup-mismatch');
   if(!same(tokens(source,/\$t\([^)]*\)/g),tokens(chinese,/\$t\([^)]*\)/g)))issues.push('nested-translation-mismatch');
  }
  if(issues.length)report.errors.push({...item,issues});
  if(approved&&!issues.length)valid++;
 }
 for(const key of new Set([...zh.keys(),...index.keys()]))if(!en.has(key))report.obsolete.push({dictionary:name,key:JSON.parse(key),previousEnglish:old.get(key)??null,chinese:zh.get(key)??null});
 report.summary[name]={total:en.size,sourceMatched:matched,validated:valid,completion:en.size?+(100*valid/en.size).toFixed(2):100};
}
const totals=Object.values(report.summary).reduce((a,b)=>({total:a.total+b.total,sourceMatched:a.sourceMatched+b.sourceMatched,validated:a.validated+b.validated}),{total:0,sourceMatched:0,validated:0});
report.summary.all={...totals,completion:totals.total?+(100*totals.validated/totals.total).toFixed(2):100};
const write=(name,data)=>fs.writeFileSync(path.join(out,name),JSON.stringify(data,null,2)+'\n');
write('translation-report.json',report);
for(const [k,n] of Object.entries({missing:'missing-translations',changed:'changed-translations',obsolete:'obsolete-translations',errors:'translation-errors'}))write(n+'.json',report[k]);
const text=['Traditional Chinese translation audit',...Object.entries(report.summary).map(([k,v])=>`${k}: ${v.validated}/${v.total} (${v.completion}%) validated; ${v.sourceMatched} source-matched`),...['missing','changed','obsolete','errors'].map(k=>`${k}: ${report[k].length}`),'Format checks are heuristic; review flagged entries manually.'];
fs.writeFileSync(path.join(out,'translation-report.txt'),text.join('\n')+'\n');
console.log(text.join('\n'));
}catch(error){fs.writeFileSync(path.join(out,'audit-failure.txt'),String(error.stack??error));throw error;}
