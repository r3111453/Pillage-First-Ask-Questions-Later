import fs from 'node:fs';
import path from 'node:path';

const root = 'apps/web/build/client';
const url = 'https://r3111453.github.io/Pillage-First-Ask-Questions-Later/';
const file = path.join(root, 'index.html');

let html = fs.readFileSync(file, 'utf8');

if (!/<\/head\s*>/i.test(html)) {
  throw new Error('Missing homepage head');
}

const title = 'Pillage First! Ask Questions Later! | English & 繁體中文';

const description = 'A free, open-source, Travian-inspired browser strategy game. Play in English or Traditional Chinese (Taiwan). 免費開源網頁策略遊戲，支援英文與繁體中文。';

const esc = s => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const attrs = tag => Object.fromEntries(
  [...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)]
    .map(m => [m[1].toLowerCase(), m[2] ?? m[3] ?? m[4]])
);
const headPattern = /(<head\b[^>]*>)([\s\S]*?)(<\/head\s*>)/i;
if (!headPattern.test(html)) throw new Error('Missing homepage head');
html = html.replace(headPattern, (_, opening, head, closing) => {
  function upsert(pattern, matches, replacement) {
    let found = false;
    head = head.replace(pattern, tag => {
      if (!matches(tag)) return tag;
      if (found) return '';
      found = true;
      return replacement;
    });
    if (!found) head += '\n' + replacement;
  }
  function meta(key, name, value) {
    upsert(/<meta\b[^>]*>/gi, tag => attrs(tag)[key]?.toLowerCase() === name,
      `<meta ${key}="${name}" content="${esc(value)}"/>`);
  }
  upsert(/<title\b[^>]*>[\s\S]*?<\/title\s*>/gi, () => true, `<title>${esc(title)}</title>`);
  upsert(/<link\b[^>]*>/gi, tag => attrs(tag).rel?.toLowerCase().split(/\s+/).includes('canonical'),
    `<link rel="canonical" href="${esc(url)}"/>`);
  meta('name', 'description', description);
  meta('property', 'og:title', title);
  meta('property', 'og:description', description);
  meta('property', 'og:url', url);
  meta('name', 'twitter:title', title);
  meta('name', 'twitter:description', description);
  meta('name', 'twitter:url', url);
  for (const [key, name, value] of [['property','og:type','website'], ['name','twitter:card','summary']]) {
    if (![...head.matchAll(/<meta\b[^>]*>/gi)].some(m => attrs(m[0])[key]?.toLowerCase() === name)) meta(key, name, value);
  }
  if ([...head.matchAll(/<meta\b[^>]*>/gi)].some(m => {
    const a = attrs(m[0]);
    return ['robots','googlebot'].includes(a.name?.toLowerCase()) && /\bnoindex\b/i.test(a.content ?? '');
  })) console.warn('Existing noindex preserved; review before indexing.');
  return opening + head + closing;
});
fs.writeFileSync(file, html);
console.log('Homepage SEO updated:', url);

// Deploy sitemap
fs.copyFileSync(
  new URL('./sitemap.xml', import.meta.url),
  path.join(root, 'sitemap.xml')
);

console.log('Sitemap deployed successfully.');

// Deploy Google Search Console verification files
const patchDir = new URL('./', import.meta.url);

for (const entry of fs.readdirSync(patchDir, {
  withFileTypes: true
})) {
  if (
    entry.isFile() &&
    /^google[a-f0-9]+\.html$/i.test(entry.name)
  ) {
    fs.copyFileSync(
      new URL(entry.name, patchDir),
      path.join(root, entry.name)
    );

    console.log(
      'Google verification file deployed:',
      entry.name
    );
  }
}

// Validate required Google verification file
const verificationFile = 'google0f18e2f7c1f2e7e7.html';

if (fs.existsSync(path.join(root, verificationFile))) {
  console.log('Google verification file confirmed.');
} else {
  console.warn(
    'Google verification file missing:',
    verificationFile
  );
}

console.log('SEO complete.');