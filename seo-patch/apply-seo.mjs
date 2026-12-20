import fs from 'node:fs';
import path from 'node:path';
const url = 'https://r3111453.github.io/Pillage-First-Ask-Questions-Later/';
const title = 'Pillage First! Ask Questions Later! | English & 繁體中文';
const description = 'A free, open-source, Travian-inspired browser strategy game. Play in English or Traditional Chinese (Taiwan). 免費開源網頁策略遊戲，支援英文與繁體中文。';
function* scan(dir) {
  for (const e of fs.readdirSync(dir,{withFileTypes:true})) {
    const p=path.join(dir,e.name);
    if(e.isDirectory()) yield* scan(p); else if(e.isFile()) yield p;
  }
}
if(process.argv[2]==='--prepare') {
  const files=[...scan('apps/web/app')].filter(p=>path.basename(p)==='page-metadata.tsx');
  if(files.length!==1) throw new Error('Expected one page-metadata.tsx');
  const file=files[0]; let s=fs.readFileSync(file,'utf8');
  const old='  const canonicalUrl = `${siteOrigin}${pathname}`;';
  const replacement=`  const seoBase = ${JSON.stringify(url.slice(0,-1))};
  const seoPath = (pathname || '/').replace(/^\\/Pillage-First-Ask-Questions-Later(?=\\/|$)/, '') || '/';
  const canonicalUrl = seoBase + (seoPath.startsWith('/') ? seoPath : '/' + seoPath);
  if (seoPath === '/') {
    title = ${JSON.stringify(title)};
    description = ${JSON.stringify(description)};
  }`;
  if(!s.includes(replacement)) {
    if(s.split(old).length!==2) throw new Error('Metadata source changed; review SEO patch');
    s=s.replace(old,replacement); fs.writeFileSync(file,s);
  }
  console.log('SEO source prepared:',file);
} else {
  const root='apps/web/build/client';
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const head=html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
  if(!head) throw new Error('Missing homepage head');
  const tags=[...head.matchAll(/<(?:meta|link)\b[^>]*>/gi)].map(m=>Object.fromEntries([...m[0].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(a=>[a[1].toLowerCase(),a[2]??a[3]])));
  const decode=s=>s?.replace(/&amp;|&#38;|&#x26;/gi,'&');
  function check(key,name,field,value){const found=tags.filter(a=>a[key]===name);if(found.length!==1||decode(found[0][field])!==value)throw new Error('SEO validation failed: '+name+'; expected '+JSON.stringify(value)+'; actual '+JSON.stringify(found.map(a=>a[field])));}
  check('rel','canonical','href',url);
  for(const [key,name,value] of [['name','description',description],['name','twitter:title',title],['name','twitter:description',description],['name','twitter:url',url],['property','og:title',title],['property','og:description',description],['property','og:url',url]])check(key,name,'content',value);
  const titles=[...head.matchAll(/<title>([\s\S]*?)<\/title>/gi)];
  if(titles.length!==1||decode(titles[0][1])!==title)throw new Error('SEO title validation failed');
  if(tags.some(a=>['robots','googlebot'].includes(a.name)&&/\bnoindex\b/i.test(a.content??'')))console.warn('Existing noindex preserved; review before indexing.');
  console.log('Homepage SEO validated without rewriting React HTML.');
  fs.copyFileSync(new URL('./sitemap.xml',import.meta.url),path.join(root,'sitemap.xml'));
  const dir=new URL('./',import.meta.url);
  for(const e of fs.readdirSync(dir,{withFileTypes:true}))if(e.isFile()&&/^google[a-f0-9]+\.html$/i.test(e.name))fs.copyFileSync(new URL(e.name,dir),path.join(root,e.name));
  if(!fs.existsSync(path.join(root,'google0f18e2f7c1f2e7e7.html')))throw new Error('Missing Google verification file');
  fs.copyFileSync(new URL('./donate.html',import.meta.url),path.join(root,'donate.html'));
  console.log('Donation page copied.');
  fs.copyFileSync(new URL('./about.html',import.meta.url),path.join(root,'about.html'));
  console.log('Traditional Chinese player guide copied.');
  console.log('SEO complete.');
}
