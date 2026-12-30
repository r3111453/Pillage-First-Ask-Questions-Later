package io.github.r3111453.pillagefirst;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class GameActivity extends Activity {
    private static final String ORIGIN = "https://r3111453.github.io";
    private static final String BASE = ORIGIN + "/Pillage-First-Ask-Questions-Later/";
    private static final String START = BASE + "game-worlds/";
    private static final int OPEN = 1, SAVE = 2;
    private WebView web;
    private ValueCallback<Uri[]> input;
    private SaveTransfer transfer;
    private boolean choosingDestination;
    private boolean failed;

    static boolean trusted(String url) {
        if (url == null || !url.startsWith(BASE)) return false;
        String path = Uri.parse(url).getPath();
        return path != null && !path.contains("..") && !path.contains("\\");
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        try {
            web = new WebView(this);
        } catch (RuntimeException missing) {
            unsupported();
            return;
        }
        WebSettings settings = web.getSettings();
        Matcher chrome = Pattern.compile("Chrome/(\\d+)").matcher(settings.getUserAgentString());
        if (!chrome.find() || Integer.parseInt(chrome.group(1)) < 111) {
            unsupported();
            return;
        }
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUseWideViewPort(true);
        settings.setUserAgentString(settings.getUserAgentString() + " PillageFirstWebView/1");
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        FrameLayout root = new FrameLayout(this);
        root.setFitsSystemWindows(true);
        root.addView(web, -1, -1);
        setContentView(root);

        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri url = r.getUrl();
                if (trusted(url.toString())) return false;
                if (r.isForMainFrame() && r.hasGesture() && "https".equals(url.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, url)); }
                    catch (ActivityNotFoundException ignored) { message("找不到瀏覽器"); }
                }
                return true;
            }

            @Override public void onPageStarted(WebView v, String url, Bitmap icon) {
                disconnect();
                failed = false;
                if (!trusted(url)) v.stopLoading();
            }

            @Override public void onPageFinished(WebView v, String url) {
                if (failed || !trusted(url) || !trusted(v.getUrl()) || transfer != null) return;
                WebMessagePort[] ports = v.createWebMessageChannel();
                transfer = new SaveTransfer(GameActivity.this, ports[0]);
                v.postWebMessage(new WebMessage("pillage:export:v1",
                        new WebMessagePort[]{ports[1]}), Uri.parse(ORIGIN));
            }

            @Override public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame() && !failed && !isFinishing()) {
                    failed = true;
                    new AlertDialog.Builder(GameActivity.this)
                        .setMessage("無法載入遊戲，請檢查網路連線。")
                        .setPositiveButton("重試", (d, i) -> web.loadUrl(START))
                        .setNegativeButton("關閉", (d, i) -> finish()).show();
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb,
                                                       FileChooserParams params) {
                if (!trusted(v.getUrl()) || input != null || choosingDestination ||
                    params.getMode() != FileChooserParams.MODE_OPEN) return false;
                input = cb;
                try {
                    // Many document providers have no MIME type registered for .sqlite3.
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), OPEN);
                } catch (ActivityNotFoundException e) {
                    input = null;
                    cb.onReceiveValue(null);
                    message("找不到系統檔案選擇器");
                }
                return true;
            }
        });
        web.loadUrl(START);
    }

    private void unsupported() {
        new AlertDialog.Builder(this).setTitle("請更新手機的 WebView")
            .setMessage("遊戲需要 Chromium 111 以上的 Android System WebView。請依手機設定更新 WebView 或 Chrome，再重新開啟。")
            .setCancelable(false).setPositiveButton("關閉", (d, i) -> finish()).show();
    }

    boolean chooseDestination(String filename) {
        if (choosingDestination || input != null || !trusted(web.getUrl())) return false;
        try {
            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream")
                .putExtra(Intent.EXTRA_TITLE, filename), SAVE);
            choosingDestination = true;
            return true;
        } catch (ActivityNotFoundException e) {
            return false;
        }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (uri != null && !"content".equals(uri.getScheme())) uri = null;
        if (code == OPEN && input != null) {
            ValueCallback<Uri[]> cb = input;
            input = null;
            cb.onReceiveValue(uri == null ? null : new Uri[]{uri});
        } else if (code == SAVE && choosingDestination) {
            choosingDestination = false;
            if (transfer != null) transfer.destination(uri);
        }
    }

    void message(String text) { Toast.makeText(this, text, Toast.LENGTH_SHORT).show(); }

    private void disconnect() {
        if (transfer != null) transfer.close();
        transfer = null;
        if (input != null) input.onReceiveValue(null);
        input = null;
    }

    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override protected void onDestroy() {
        disconnect();
        if (web != null) {
            if (web.getParent() instanceof FrameLayout) ((FrameLayout) web.getParent()).removeView(web);
            web.destroy();
        }
        super.onDestroy();
    }
}
