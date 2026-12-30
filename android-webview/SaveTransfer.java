package io.github.r3111453.pillagefirst;

import android.net.Uri;
import android.util.Base64;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

// Export only. The web page never receives a filesystem path or a URI.
// The user must select a destination for each individual SQLite backup.
final class SaveTransfer extends WebMessagePort.WebMessageCallback {
    private final GameActivity activity;
    private final WebMessagePort port;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private long remaining;
    private boolean closed, ready, first = true;
    private OutputStream output; // accessed only by the serial I/O executor

    SaveTransfer(GameActivity activity, WebMessagePort port) {
        this.activity = activity;
        this.port = port;
        port.setWebMessageCallback(this);
    }

    @Override public void onMessage(WebMessagePort sender, WebMessage message) {
        if (closed) return;
        String text = message.getData();
        if (text == null) return;
        if (remaining == 0 && text.startsWith("save:")) {
            if (!text.matches("save:[0-9]{1,10}:s-[a-f0-9]{4}\\.sqlite3")) {
                reply("failed");
                return;
            }
            String[] fields = text.split(":");
            remaining = Long.parseLong(fields[1]);
            if (remaining < 512 || remaining > Integer.MAX_VALUE ||
                    !activity.chooseDestination(fields[2])) reply("failed");
        } else if (ready && text.startsWith("chunk:") && text.length() <= 32774) {
            ready = false;
            long before = remaining;
            boolean checkHeader = first;
            io.execute(() -> writeChunk(text.substring(6), before, checkHeader));
        }
    }

    void destination(Uri uri) {
        if (closed || remaining == 0) return;
        if (uri == null) {
            reply("cancelled");
            return;
        }
        io.execute(() -> {
            try {
                output = activity.getContentResolver().openOutputStream(uri, "wt");
                if (output == null) throw new IOException("No destination");
                activity.runOnUiThread(() -> reply("next"));
            } catch (IOException | RuntimeException e) {
                fail();
            }
        });
    }

    private void writeChunk(String encoded, long before, boolean checkHeader) {
        try {
            byte[] bytes = Base64.decode(encoded, Base64.NO_WRAP);
            if (bytes.length != Math.min(before, 24576L)) throw new IOException("Length mismatch");
            if (checkHeader && !"SQLite format 3\0".equals(
                    new String(bytes, 0, 16, StandardCharsets.US_ASCII))) {
                throw new IOException("Invalid header");
            }
            output.write(bytes);
            boolean done = before == bytes.length;
            if (done) {
                output.close();
                output = null;
            }
            activity.runOnUiThread(() -> {
                remaining = before - bytes.length;
                first = false;
                reply(done ? "saved" : "next");
            });
        } catch (IOException | RuntimeException e) {
            fail();
        }
    }

    private void reply(String result) {
        if (closed) return;
        ready = "next".equals(result);
        if (!ready) {
            remaining = 0;
            first = true;
        }
        if ("saved".equals(result)) activity.message("世界存檔已匯出");
        port.postMessage(new WebMessage(result));
    }

    private void closeOutput() {
        try { if (output != null) output.close(); }
        catch (IOException ignored) {}
        output = null;
    }

    private void fail() {
        closeOutput();
        activity.runOnUiThread(() -> reply("failed"));
    }

    void close() {
        closed = true;
        port.close();
        io.execute(this::closeOutput);
        io.shutdown();
    }
}
