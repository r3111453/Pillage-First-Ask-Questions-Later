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

for (const [file, content] of staged) writeFileSync(file, content);
console.log('Applied Android browser compatibility to', staged.size, 'build inputs.');
