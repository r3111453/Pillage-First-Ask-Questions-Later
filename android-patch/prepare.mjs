// Run only in the disposable Pages build checkout, before Vite hashes assets.
import { readFileSync, writeFileSync } from 'node:fs';

const app = 'apps/web/app';
const staged = new Map();
function patch(file, target, replacement, count = 1) {
  const input = staged.get(file) ?? readFileSync(file, 'utf8');
  if (input.includes(replacement)) return;
  if (input.split(target).length !== count + 1) {
    throw new Error('Review Android compatibility patch for ' + file + ': ' + target);
  }
  staged.set(file, input.replaceAll(target, () => replacement));
}

const config = 'apps/web/vite.config.ts';
patch(config, "target: 'esnext'", "target: 'chrome111'");
// Generate sRGB fallbacks too, for early Chromium builds without OKLCH.
patch(config, "cssTarget: 'safari26'", "cssTarget: ['chrome109', 'safari16.4']");

const intl = app + '/hooks/use-intl.ts';
patch(intl, "import { use } from 'react';",
  "import { GameDurationFormat } from '../../../../android-patch/compat.mjs';\nimport { use } from 'react';");
patch(intl, 'new Intl.DurationFormat(', 'new GameDurationFormat(');

const routes = 'packages/api/src/http/route-matcher.ts';
patch(routes, "import { z } from 'zod';",
  "import { groupRoutes } from '../../../../android-patch/compat.mjs';\nimport { z } from 'zod';");
patch(routes, 'Map.groupBy(', 'groupRoutes(', 2);

patch(app + '/styles/app.css', '@import "tailwindcss-safe-area";',
  '@import "tailwindcss-safe-area";\n@import "../../../../android-patch/mobile.css";');

// Install the receiver before Android's onPageFinished transfers the port.
const webview = 'android-patch/webview.mjs';
patch(app + '/entry.client.tsx', "import { StrictMode, startTransition }",
  `import '../../../${webview}';\nimport { StrictMode, startTransition }`);

const worlds = app + '/(public)/(game-worlds)';
const quota = worlds + '/(create)/hooks/use-browser-storage-quota.ts';
patch(quota, 'const closeWritable =',
  `import { isAndroidWebView, checkWebViewStorage } from '../../../../../../../${webview}';\n\nconst closeWritable =`);
patch(quota, '  const [estimate, canWriteToOpfs]',
  '  if (isAndroidWebView) return !(await checkWebViewStorage());\n  const [estimate, canWriteToOpfs]');

const form = worlds + '/(create)/components/create-new-game-world-form.tsx';
patch(form, 'const createServerFormSchema =',
  `import { isAndroidWebView } from '../../../../../../../${webview}';\n\nconst createServerFormSchema =`);
patch(form, 'Pillage First! requires access to browser storage to function',
  `{isAndroidWebView ? '無法寫入存檔。請更新 Android System WebView 或 Chrome，並確認 App 已開啟 DOM 儲存空間。' : <>Pillage First! requires access to browser storage to function`);
patch(form, 'Private Mode, then try again.', 'Private Mode, then try again.</>}');

const actions = worlds + '/hooks/use-game-world-actions.ts';
patch(actions, 'const getRootHandle =',
  `import { saveWithAndroid } from '../../../../../../${webview}';\n\nconst getRootHandle =`);
patch(actions, '        const exportUrl = URL.createObjectURL(blob);',
  "        if (await saveWithAndroid(blob, server.slug + '.sqlite3')) return;\n        const exportUrl = URL.createObjectURL(blob);");

// Abrupt WebView teardown can leave committed updates in SQLite's WAL.
// Checkpoint the existing database before exporting its main file, including
// when moving a world from Chrome to the separate WebView storage profile.
const exporter = app + '/(public)/workers/export-server-worker.ts';
patch(exporter, '      const exportedDb = await opfsSahPool.exportFile(`/${serverSlug}.sqlite3`);',
  `      const path = '/' + serverSlug + '.sqlite3';
      if (!opfsSahPool.getFileNames().includes(path)) throw new Error('Missing game world');
      const db = new opfsSahPool.OpfsSAHPoolDb(path, 'w');
      try {
        db.exec('PRAGMA locking_mode = EXCLUSIVE');
        if (db.selectValue('PRAGMA main.wal_checkpoint(TRUNCATE)') !== 0) {
          throw new Error('Close the game world before exporting.');
        }
      } finally {
        db.close();
      }
      const exportedDb = await opfsSahPool.exportFile(path);`);

// Only instrument the public home route in the disposable build checkout.
const home = app + '/(public)/(index)/page.tsx';
if (Date.now() < Date.parse('2027-01-30T13:02:00+08:00')) {
  patch(home, 'const HomePage = () => {',
    "import { DownloadNotice } from '../../../../../android-patch/DownloadNotice';\n\nconst HomePage = () => {");
  patch(home, '      <main>', '      <main>\n        <DownloadNotice />');
}

for (const [file, content] of staged) writeFileSync(file, content);
console.log('Applied Android browser compatibility to', staged.size, 'build inputs.');
