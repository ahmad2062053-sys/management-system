// Replaces the Claude artifact runtime (claude.use) with this app's own server API.
// index.html calls claude.use("user" | "db" | "assets" | "downloads") exactly as before.
(function () {
  var me = null, mePromise = null, cache = {}, listeners = {}, es = null;

  function getMe() {
    if (!mePromise) mePromise = fetch("/api/me", { credentials: "same-origin" })
      .then(function (r) { if (r.status === 401) { location.href = "/login"; throw new Error("login"); } return r.json(); })
      .then(function (j) { me = j; return j; });
    return mePromise;
  }

  function snap(col, order) {
    var docs = Object.keys(cache[col] || {}).map(function (id) {
      var d = cache[col][id];
      return { id: id, exists: true, data: function () { return JSON.parse(JSON.stringify(d)); } };
    });
    if (order) docs.sort(function (a, b) {
      var x = a.data()[order.f], y = b.data()[order.f];
      if (x === y) return 0;
      var r = (x === undefined) ? -1 : (y === undefined) ? 1 : (x < y ? -1 : 1);
      return order.dir === "desc" ? -r : r;
    });
    return { docs: docs, size: docs.length, empty: !docs.length, forEach: function (f) { docs.forEach(f); } };
  }

  function connect() {
    if (es) return;
    es = new EventSource("/api/stream");
    es.onmessage = function (e) {
      var m = JSON.parse(e.data);
      cache[m.col] = m.docs || {};
      (listeners[m.col] || []).forEach(function (l) { try { l.cb(snap(m.col, l.order)); } catch (x) { console.error(x); } });
    };
    es.onerror = function () { /* EventSource reconnects by itself */ };
  }

  function api(method, col, id, body) {
    return fetch("/api/doc/" + col + "/" + encodeURIComponent(id), {
      method: method, credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) { var e = new Error(j.error || ("HTTP " + r.status)); e.code = j.code || j.error; throw e; }
        return j;
      });
    });
  }

  function newId() {
    var s = "abcdefghijklmnopqrstuvwxyz0123456789", o = "";
    var a = new Uint8Array(20); crypto.getRandomValues(a);
    for (var i = 0; i < 20; i++) o += s[a[i] % s.length];
    return o;
  }

  function docRef(col, id) {
    return {
      id: id,
      set: function (d) { return api("PUT", col, id, d); },
      update: function (d) { return api("PATCH", col, id, d); },
      delete: function () { return api("DELETE", col, id); },
      get: function () { return api("GET", col, id).then(function (d) { return { id: id, exists: !!d, data: function () { return d; } }; }); }
    };
  }

  function query(col, order) {
    return {
      orderBy: function (f, dir) { return query(col, { f: f, dir: dir || "asc" }); },
      doc: function (id) { return docRef(col, id || newId()); },
      onSnapshot: function (cb, err) {
        var l = { cb: cb, order: order };
        (listeners[col] = listeners[col] || []).push(l);
        connect();
        if (cache[col]) setTimeout(function () { cb(snap(col, order)); }, 0);
        return function () { listeners[col] = (listeners[col] || []).filter(function (x) { return x !== l; }); };
      }
    };
  }

  var dbApi = {
    collection: function (c) { return query(c, null); },
    doc: function (p) { var i = p.indexOf("/"); return docRef(p.slice(0, i), p.slice(i + 1)); }
  };

  var assetsApi = {
    upload: function (file) {
      return fetch("/api/upload", { method: "POST", credentials: "same-origin", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file })
        .then(function (r) { if (!r.ok) throw new Error("upload failed"); return r.json(); });
    }
  };

  var downloadsApi = {
    save: function (o) {
      var data = o.data, blob;
      if (data instanceof Blob) blob = data;
      else if (typeof data === "string") blob = new Blob([data], { type: /\.csv$/i.test(o.filename) ? "text/csv;charset=utf-8" : "text/plain;charset=utf-8" });
      else blob = new Blob([data], { type: /\.pdf$/i.test(o.filename) ? "application/pdf" : "application/octet-stream" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = o.filename || "download";
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
      return Promise.resolve();
    }
  };

  window.claude = {
    use: function (name) {
      return getMe().then(function (m) {
        if (name === "user") return { canEdit: function () { return Promise.resolve(!!m.canEdit); } };
        if (name === "db") return dbApi;
        if (name === "assets") return m.canEdit ? assetsApi : null;
        if (name === "downloads") return downloadsApi;
        return null;
      });
    }
  };

  // Small login / logout button in the corner
  getMe().then(function (m) {
    function add() {
      var a = document.createElement("a");
      a.href = m.canEdit ? "/api/logout" : "/login";
      a.textContent = m.canEdit ? "⎋ Logout · دەرچوون" : "🔑 Login · چوونەژوورەوە";
      a.style.cssText = "position:fixed;bottom:12px;left:12px;z-index:9999;padding:8px 12px;border-radius:99px;background:var(--card,#fff);color:var(--mut,#555);border:1px solid var(--line,#ddd);font:600 12px Inter,'Noto Sans Arabic',sans-serif;text-decoration:none;opacity:.85";
      document.body.appendChild(a);
    }
    if (document.body) add(); else document.addEventListener("DOMContentLoaded", add);
  }).catch(function () {});
})();
