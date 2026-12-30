import { useEffect, useState } from 'react';

// Fixed Taiwan deadline. Subsequent builds must never restart the month.
const deadline = Date.parse('2027-01-30T13:02:00+08:00');

export function DownloadNotice() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let timer: number;
    function refresh() {
      window.clearTimeout(timer);
      const left = deadline - Date.now();
      setVisible(left > 0);
      // One month exceeds the browser's maximum setTimeout delay.
      if (left > 0) timer = window.setTimeout(refresh, Math.min(left, 86400000));
    }
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, []);
  if (!visible) return null;
  return (
    <aside lang="zh-TW" className="mx-auto max-w-7xl px-2 pb-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2">
        <div>
          <p className="text-sm font-medium">Android 手機版（測試版）</p>
          <p className="text-xs text-muted-foreground">Android 8 以上，需連網及 WebView 111 以上。App 與瀏覽器的存檔分開保存。</p>
        </div>
        <a href="https://raw.githubusercontent.com/r3111453/Pillage-First-Ask-Questions-Later/android-download/PillageFirst-WebView.apk" className="rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground">
          下載 Android APK
        </a>
      </div>
    </aside>
  );
}
