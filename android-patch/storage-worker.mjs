// SQLite uses sync access handles in a dedicated worker. Test exactly that
// interface, without touching any world or keeping a handle after the check.
self.onmessage = async () => {
  let root, file, ok = false;
  const name = 'pillage-webview-probe-' + crypto.randomUUID();
  try {
    root = await navigator.storage.getDirectory();
    const entry = await root.getFileHandle(name, { create: true });
    file = await entry.createSyncAccessHandle();
    const buf = new Uint8Array(1);
    const written = file.write(Uint8Array.of(71), { at: 0 });
    file.flush();
    ok = written === 1 && file.read(buf, { at: 0 }) === 1 && buf[0] === 71;
  } catch {
    ok = false;
  } finally {
    try { file?.close(); } catch { ok = false; }
    try { await root?.removeEntry(name); } catch { /* best effort */ }
  }
  self.postMessage(ok);
};
