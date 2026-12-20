// Apply optional zh-TW support to a disposable GitHub Actions checkout.
// Never run this against the player's database or saved games.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const patchDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(patchDir);
const appRoot = path.join(root, 'apps/web/app');
const localization = path.join(appRoot, 'localization');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const checksum = (s) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 16);
const fail = (where) => { throw new Error(`zh-TW: ${where}. The upstream source may have changed; no partial translation patch will be written.`); };
const staged = new Map();

function replaceOne(source, pattern, replacement, where) {
  const re = typeof pattern === 'string'
    ? new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')
    : new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
  if ([...source.matchAll(re)].length !== 1) fail(where);
  return source.replace(re, replacement);
}
const stage = (file, text) => staged.set(file, text);
const read = (file) => fs.readFileSync(file, 'utf8');
const hashIndex = readJson(path.join(patchDir, 'source-checksums.json'));

function prepareDictionary(name, relative) {
  const englishFile = path.join(localization, 'locales/en-US', relative);
  const english = readJson(englishFile);
  const translated = readJson(path.join(patchDir, name + '.json'));
  const index = new Map(hashIndex[name].map(([keys, hash]) => [JSON.stringify(keys), hash]));
  let localized = 0, fallback = 0;
  function merge(node, candidate, keys = []) {
    if (node !== null && typeof node === 'object') {
      if (Array.isArray(node)) return node; // Preserve any future non-dictionary data.
      return Object.fromEntries(Object.entries(node).map(([key, value]) =>
        [key, merge(value, candidate && typeof candidate === 'object' && Object.hasOwn(candidate, key) ? candidate[key] : undefined, [...keys, key])]));
    }
    if (typeof node === 'string' && typeof candidate === 'string' &&
        checksum(node) === index.get(JSON.stringify(keys))) {
      localized += 1;
      return candidate;
    }
    fallback += 1;
    return node;
  }
  const result = merge(english, translated);
  stage(path.join(localization, 'locales/zh-TW', relative), JSON.stringify(result, null, 2) + '\n');
  console.log(`zh-TW ${name}: ${localized} source-matched entries, ${fallback} English fallbacks.`);
}

prepareDictionary('app', 'extracted/app.json');
prepareDictionary('assets', 'assets.json');

// Leave the initial/default/fallback language unchanged.
const i18nFile = path.join(localization, 'i18n.ts');
let i18nSource = read(i18nFile);
if (!/export type AvailableLocale\s*=\s*[^;]*'zh-TW'/.test(i18nSource)) {
  i18nSource = replaceOne(i18nSource, /(export type AvailableLocale\s*=\s*[^;]+)(;)/,
    "$1 | 'zh-TW'$2", 'AvailableLocale declaration');
}
if (!/export const locales:[^=]*=\s*\[[^\]]*'zh-TW'/.test(i18nSource)) {
  i18nSource = replaceOne(i18nSource, /(export const locales:\s*AvailableLocale\[\]\s*=\s*\[)([^\]]*)(\])/,
    (_match, start, inside, end) => start + inside.trimEnd().replace(/,$/, '') + ", 'zh-TW'" + end,
    'supported locale list');
}
stage(i18nFile, i18nSource);

// Activate the upstream game's existing language selector, not a duplicate UI.
const prefsFile = path.join(appRoot, '(game)/(village-slug)/(preferences)/components/general-preferences.tsx');
let prefs = read(prefsFile);
if (!prefs.includes('zh-TW language pack')) {
  prefs = replaceOne(prefs, /(<Select\s+)disabled\s+(value=\{locale\})/,
    '$1$2', 'disabled native language selector');
  prefs = replaceOne(prefs,
    /onValueChange=\{async \(value: AvailableLocale\) => \{\s*await setCookie\(LOCALE_COOKIE_NAME, value\);\s*await loadAppTranslations\(locale\);\s*await i18n\.changeLanguage\(locale\);\s*\}\}/,
    `onValueChange={async (value: AvailableLocale) => {
                  // zh-TW language pack: load only the chosen locale.
                  try {
                    if (value === 'zh-TW') await loadAppTranslations('en-US');
                    await loadAppTranslations(value);
                    await setCookie(LOCALE_COOKIE_NAME, value);
                    await i18n.changeLanguage(value);
                  } catch (error) {
                    console.warn('Could not change selected language:', error);
                    window.alert('Unable to change language. 無法切換語言，請稍後再試。');
                  }
                }}`, 'native locale change handler');
  prefs = replaceOne(prefs, /(<SelectItem value="en-US">English<\/SelectItem>)/,
    '$1\n                  <SelectItem value="zh-TW">繁體中文（台灣）</SelectItem>', 'English option');
}
stage(prefsFile, prefs);

// Restore the chosen language after the original English HTML is hydrated.
// The English-only path makes no additional translation requests.
function findProvider(directory) {
  const results = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) results.push(...findProvider(file));
    else if (entry.isFile() && /\.tsx?$/.test(entry.name) && /export const CookieProvider\s*=/.test(read(file))) results.push(file);
  }
  return results;
}
const providers = findProvider(path.join(appRoot, 'providers'));
if (providers.length !== 1) fail('CookieProvider location');
const providerFile = providers[0];
let provider = read(providerFile);
if (!provider.includes('zh-TW language pack')) {
  provider = replaceOne(provider,
    /import type \{ AvailableLocale \} from 'app\/localization\/i18n';/,
    `import { i18n as translationI18n, locales, type AvailableLocale } from 'app/localization/i18n';
import { loadAppTranslations } from 'app/localization/loaders/app';`,
    'CookieProvider language import');
  provider = replaceOne(provider, /if \(allCookies\.locale\) \{/,
    'if (allCookies.locale && locales.includes(allCookies.locale as AvailableLocale)) {', 'locale cookie validation');
  provider = replaceOne(provider, /  const value = useMemo\(\(\) => cookies, \[cookies\]\);/,
    `  // zh-TW language pack: reapply language preference after hydration.
  useEffect(() => {
    if (cookies.locale !== 'zh-TW' && translationI18n.language !== 'zh-TW') return;
    let active = true;
    const restoreLocale = async () => {
      try {
        if (cookies.locale === 'zh-TW') await loadAppTranslations('en-US');
        await loadAppTranslations(cookies.locale);
        if (active && translationI18n.language !== cookies.locale) {
          await translationI18n.changeLanguage(cookies.locale);
        }
      } catch (error) {
        if (active) {
          console.warn('Could not restore selected language:', error);
          await translationI18n.changeLanguage('en-US');
        }
      }
    };
    void restoreLocale();
    return () => { active = false; };
  }, [cookies.locale]);

  const value = useMemo(() => cookies, [cookies]);`, 'CookieProvider preference restoration');
}
stage(providerFile, provider);

// Use a fork-specific, root-scoped locale cookie, including on older browsers.
// This only changes the locale preference; all game and appearance cookies stay untouched.
const deviceFile = path.join(appRoot, 'utils/device.ts');
let device = read(deviceFile);
const cookieSuffix = (process.env.GITHUB_REPOSITORY || 'r3111453/Pillage-First-Ask-Questions-Later')
  .toLowerCase().replace(/[^a-z0-9_-]/g, '-');
if (!device.includes('zh-TW language pack locale scope')) {
  device = replaceOne(device, /export const LOCALE_COOKIE_NAME = 'pillage-first-locale';/,
    `// zh-TW language pack locale scope\nexport const LOCALE_COOKIE_NAME = 'pillage-first-locale-${cookieSuffix}';`, 'locale cookie key');
  device = replaceOne(device, /document\.cookie = `\$\{name\}=\$\{value\}; expires=\$\{expires\.toUTCString\(\)\}`;/,
    'document.cookie = `${name}=${value}; expires=${expires.toUTCString()}${name === LOCALE_COOKIE_NAME ? "; path=/" : ""}`;',
    'legacy browser cookie path');
  device = replaceOne(device, /row\.startsWith\(name\)/,
    'row.startsWith(name === LOCALE_COOKIE_NAME ? name + "=" : name)', 'legacy browser locale cookie lookup');
}
stage(deviceFile, device);

// Add a homepage-only opt-in notice. Keep it independent from the game routes,
// the translation dictionaries, and SEO. No additional locale loads on mount.
const homepageFile = path.join(appRoot, '(public)/(index)/page.tsx');
const homepageMarker = 'zh-TW homepage language notice';
try {
  let homepage = read(homepageFile);
  if (!homepage.includes(homepageMarker)) {
    homepage = replaceOne(homepage, "import { use } from 'react';",
      "import { use, useState, useSyncExternalStore } from 'react';", 'homepage React import');
    homepage = replaceOne(homepage, "import Landing from './mdx/landing.mdx';",
      `import { i18n as homepageI18n } from 'app/localization/i18n';
import { loadAppTranslations } from 'app/localization/loaders/app';
import { LOCALE_COOKIE_NAME, setCookie } from 'app/utils/device';
import Landing from './mdx/landing.mdx';`, 'homepage translation imports');
    homepage = replaceOne(homepage, 'const HomePage = () => {',
      `// zh-TW homepage language notice
const subscribeToHomepageLanguage = (notify: () => void) => {
  homepageI18n.on('languageChanged', notify);
  return () => {
    homepageI18n.off('languageChanged', notify);
  };
};

const getHomepageLanguage = () => homepageI18n.language;
const getHomepageServerLanguage = () => 'en-US';

const HomeTraditionalChineseNotice = () => {
  const language = useSyncExternalStore(
    subscribeToHomepageLanguage,
    getHomepageLanguage,
    getHomepageServerLanguage,
  );
  const [switching, setSwitching] = useState(false);
  const [failed, setFailed] = useState(false);

  const switchToTraditionalChinese = async () => {
    if (switching) return;
    setSwitching(true);
    setFailed(false);
    try {
      await loadAppTranslations('en-US');
      await loadAppTranslations('zh-TW');
      await setCookie(LOCALE_COOKIE_NAME, 'zh-TW');
      await homepageI18n.changeLanguage('zh-TW');
    } catch (error) {
      console.warn('Could not change selected language:', error);
      setFailed(true);
    } finally {
      setSwitching(false);
    }
  };

  const showLanguageOption = language === 'en-US' || language === 'en';
  if (!showLanguageOption && language !== 'zh-TW') return null;

  return (
    <aside
      lang="zh-Hant-TW"
      aria-label="繁體中文語言設定與自願贊助"
      className="mx-auto max-w-7xl px-2 pb-2 lg:pb-8"
    >
      <div className="flex flex-col gap-2 rounded-md border border-border bg-card px-3 py-2">
        {showLanguageOption && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium">本遊戲支援繁體中文（台灣）</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={switching}
              onClick={() => { void switchToTraditionalChinese(); }}
            >
              {switching ? '切換中…' : '切換至繁體中文'}
            </Button>
            {failed && (
              <p role="alert" className="w-full text-sm text-destructive">
                無法切換語言，請稍後再試。
              </p>
            )}
          </div>
        )}
        <p className="text-sm text-muted-foreground">
          <a
            href="https://r3111453.github.io/Pillage-First-Ask-Questions-Later/about.html"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4 hover:text-foreground"
          >
            繁中遊玩指南
          </a>
          {' ・ '}
          <a
            href="https://r3111453.github.io/Pillage-First-Ask-Questions-Later/donate.html"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4 hover:text-foreground"
            aria-label="自願贊助繁中翻譯與網站維護（於新分頁開啟）"
          >
            {showLanguageOption
              ? '♡ 支持繁中翻譯與網站維護（自願贊助）'
              : '♡ 喜歡繁中翻譯？歡迎自願贊助，支持持續翻譯與網站維護。'}
          </a>
        </p>
      </div>
    </aside>
  );
};

const HomePage = () => {`, 'homepage component declaration');
    homepage = replaceOne(homepage, '      <main>',
      '      <main>\n        <HomeTraditionalChineseNotice />', 'homepage notice position');
    stage(homepageFile, homepage);
    console.log('zh-TW: optional homepage notice added.');
  } else {
    console.log('zh-TW: optional homepage notice already present.');
  }
} catch (error) {
  // A future upstream homepage redesign must not block the language pack.
  // No homepage changes are staged unless all notice anchors matched.
  console.warn('zh-TW: optional homepage notice skipped; review the homepage patch.', error.message);
}

// All source anchors have matched. Only now modify the disposable checkout.
for (const [file, contents] of staged) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents, 'utf8');
}
console.log('Optional zh-TW locale is ready. Original en-US dictionaries and game save code have not been edited.');
