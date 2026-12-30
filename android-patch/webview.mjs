import probeUrl from './storage-worker.mjs?worker&url';

const ua = typeof window === 'undefined' ? '' : window.navigator.userAgent;
const nativeApp = ua.includes('PillageFirstWebView/1');
export const isAndroidWebView = nativeApp || (/Android/i.test(ua) && /; wv\)/.test(ua));

export async function checkWebViewStorage() {
  if (!navigator.locks?.request || !navigator.locks.query ||
      !navigator.storage?.getDirectory || !globalThis.WebAssembly) return false;
  try {
    const key = 'pillage-webview-test-' + crypto.randomUUID();
    localStorage.setItem(key, '1');
    localStorage.removeItem(key);
    await navigator.locks.query();
    const worker = new Worker(probeUrl, { type: 'module' });
    let timer;
    try {
      return await new Promise(resolve => {
        timer = setTimeout(() => resolve(false), 15000);
        worker.onmessage = event => resolve(event.data === true);
        worker.onerror = () => resolve(false);
        worker.postMessage(null);
      });
    } finally {
      clearTimeout(timer);
      worker.terminate();
    }
  } catch {
    return false;
  }
}

// Only the bundled Android host supplies a private, origin-targeted port.
// Other browsers and embedded clients keep the upstream download path.
let channel;
if (nativeApp) {
  window.addEventListener('message', event => {
    if ((event.source != null && event.source !== window) || event.data !== 'pillage:export:v1' || !event.ports[0]) return;
    channel?.close();
    channel = event.ports[0];
  });
}

let pending = false;
export async function saveWithAndroid(blob, name) {
  if (!nativeApp) return false;
  if (!channel || pending) throw new Error('請稍候再匯出，或重新開啟遊戲世界清單。');
  pending = true;
  const port = channel;
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      let offset = 0;
      const timeout = () => {
        clearTimeout(timer);
        timer = setTimeout(() => reject(new Error('匯出逾時，請重試。')), 180000);
      };
      port.onmessage = async ({ data }) => {
        try {
          if (data === 'saved') return resolve(true);
          if (data !== 'next' || offset >= blob.size) throw new Error('匯出未完成，原存檔仍保留。');
          timeout();
          // Back pressure keeps only one small chunk in transit on 32-bit devices.
          const slice = blob.slice(offset, offset + 24576);
          const bytes = new Uint8Array(await slice.arrayBuffer());
          offset += bytes.length;
          port.postMessage('chunk:' + btoa(String.fromCharCode(...bytes)));
        } catch (error) { reject(error); }
      };
      timeout();
      port.postMessage('save:' + blob.size + ':' + name);
    });
  } finally {
    clearTimeout(timer);
    port.onmessage = null;
    pending = false;
  }
}
