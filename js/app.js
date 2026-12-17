(function () {
  "use strict";
  var stages = window.U7_GUIDE || [];
  var groups = window.U7_GROUPS || [];
  var STORE = "u7-aim-a-guide-v1";

  var ICONS = {
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    phone2: '<rect x="4" y="4" width="8" height="15" rx="2"/><rect x="13" y="6" width="7" height="13" rx="2"/>',
    scale: '<path d="M12 4v16M6 20h12M5 8h14"/><path d="M5 8l-2.5 6h5zM19 8l-2.5 6h5z"/>',
    send: '<path d="M20 4L3 11l7 2.5L12.5 21z"/><path d="M10 13.5L20 4"/>'
  };

  var state = load();
  var current = 0;
  var onlyLeft = false;
  var finishShown = false;

  var $ = function (id) { return document.getElementById(id); };
  var stageEl = $("stage"), navEl = $("nav"), dockEl = $("dock");

  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(STORE) || "null");
      if (s && s.checks) {
        s.apps = s.apps || { 1: "", 2: "" };
        return s;
      }
    } catch (e) {}
    return blankState();
  }
  function blankState() {
    return { name: "", code: "", key: "", klass: "", inClass: false, rev: 0, pending: { checks: {}, apps: false },
      activeMs: 0, checks: {}, apps: { 1: "", 2: "" }, currentId: "", finished: false };
  }
  function save() { localStorage.setItem(STORE, JSON.stringify(state)); }

  /* ---------- cloud (Google Sheet) ---------- */
  var CFG = window.U7_CONFIG || {};
  var syncTimer = 0, retryTimer = 0, syncing = false, again = false, anchor = 0;
  function hasUrl() { return /^https:\/\/script\.google\.com\//.test(String(CFG.SCRIPT_URL || "").trim()); }
  function deviceId() {
    var id = localStorage.getItem("u7-device-id");
    if (!id) {
      id = "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      localStorage.setItem("u7-device-id", id);
    }
    return id;
  }
  function deviceInfo() {
    var ua = navigator.userAgent || "";
    var os = /iPad|Macintosh.*Mobile|Macintosh.*Touch/.test(ua) && "ontouchend" in document ? "iPad"
      : /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? (/Mobile/.test(ua) ? "Android هاتف" : "Android لوحي")
      : /CrOS/.test(ua) ? "Chromebook" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "جهاز آخر";
    var br = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /OPR\//.test(ua) ? "Opera"
      : /Firefox|FxiOS/.test(ua) ? "Firefox" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "متصفح آخر";
    return { id: deviceId(), label: os + " · " + br, screen: (screen.width || 0) + "×" + (screen.height || 0) };
  }
  function api(body) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, CFG.REQUEST_TIMEOUT || 20000);
    return fetch(String(CFG.SCRIPT_URL).trim(), {
      method: "POST", redirect: "follow", signal: ctrl ? ctrl.signal : undefined,
      headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body)
    }).then(function (r) { return r.json(); }).finally(function () { clearTimeout(t); });
  }
  function hhmm() { var d = new Date(); return d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0"); }
  function setSync(kind, msg) {
    var el = $("sync");
    if (!el) return;
    el.className = "sync " + (kind || "");
    el.textContent = msg;
  }
  function flushActive() {
    if (anchor && document.visibilityState === "visible") {
      state.activeMs = (state.activeMs || 0) + (Date.now() - anchor);
      anchor = Date.now();
    }
  }
  function applyPending() {
    Object.keys(state.pending.checks).forEach(function (k) {
      if (state.pending.checks[k]) state.checks[k] = true; else delete state.checks[k];
    });
  }
  function adopt(data, rev, keepPending) {
    var localApps = state.apps;
    state.checks = (data && data.checks) || {};
    state.apps = (data && data.apps) || { 1: "", 2: "" };
    state.activeMs = Math.max(state.activeMs || 0, (data && data.activeMs) || 0);
    if (data && data.currentId) state.currentId = data.currentId;
    state.rev = rev || 0;
    if (keepPending) {
      applyPending();
      if (state.pending.apps) state.apps = localApps;
    } else {
      state.pending = { checks: {}, apps: false };
    }
  }
  function hasPending() { return Object.keys(state.pending.checks).length > 0 || state.pending.apps; }
  function queueSync(ms) {
    if (!hasUrl() || !state.key) {
      if (!hasUrl()) setSync("warn", "محفوظ على هذا الجهاز فقط");
      return;
    }
    clearTimeout(syncTimer);
    syncTimer = setTimeout(sync, ms == null ? 2500 : ms);
  }
  function sync() {
    clearTimeout(syncTimer);
    if (!hasUrl() || !state.key) return;
    if (syncing) { again = true; return; }
    syncing = true;
    flushActive();
    var sent = JSON.parse(JSON.stringify(state.pending));
    var t = totals();
    var s = stages[current] || stages[0];
    if (hasPending()) setSync("", "جاري الحفظ…");
    api({
      action: "save", key: state.key, baseRev: state.rev, device: deviceInfo(),
      data: { checks: state.checks, apps: state.apps, currentId: state.currentId, activeMs: state.activeMs },
      pct: t.pct, done: t.done, total: t.all, stage: s ? s.title : ""
    }).then(function (res) {
      if (res.status === "ok") {
        state.rev = res.rev;
        Object.keys(sent.checks).forEach(function (k) {
          if (state.pending.checks[k] === sent.checks[k]) delete state.pending.checks[k];
        });
        if (sent.apps) state.pending.apps = false;
        save();
        setSync("ok", "✓ تقدّمك محفوظ عند المعلمة " + hhmm());
      } else if (res.status === "stale") {
        adopt(res.data, res.rev, true);
        save();
        renderStage();
        again = true;
      } else if (res.status === "nokey") {
        state.key = "";
        save();
        login(state.name, state.code, true);
      } else {
        throw new Error(res.message || res.status);
      }
    }).catch(function () {
      save();
      setSync("warn", "محفوظ على جهازك، رح ينرفع لما يرجع النت");
      clearTimeout(retryTimer);
      retryTimer = setTimeout(sync, 30000);
    }).finally(function () {
      syncing = false;
      if (again) { again = false; queueSync(300); }
    });
  }
  function login(name, code, quiet) {
    if (!hasUrl()) return Promise.resolve({ status: "offline" });
    if (!quiet) setSync("", "جاري الاتصال…");
    return api({ action: "login", name: name, code: code, device: deviceInfo() }).then(function (res) {
      if (res.status !== "ok") throw new Error(res.message || res.status);
      var same = state.key === res.key;
      var fresh = !state.key && state.name === name && Object.keys(state.checks).length && !res.data;
      if (same) {
        if (res.data) adopt(res.data, res.rev, true);
        else { Object.keys(state.checks).forEach(function (k) { state.pending.checks[k] = true; }); state.pending.apps = true; }
      } else if (fresh) {
        Object.keys(state.checks).forEach(function (k) { state.pending.checks[k] = true; });
        state.pending.apps = true;
        state.rev = res.rev || 0;
      } else {
        state = blankState();
        if (res.data) adopt(res.data, res.rev, false);
        state.rev = res.rev || 0;
      }
      state.name = name;
      state.code = code;
      state.key = res.key;
      state.klass = res.klass || "";
      state.inClass = !!res.inClass;
      save();
      setSync("ok", "✓ متصل بجدول المعلمة");
      queueSync(hasPending() ? 200 : 1500);
      return res;
    }).catch(function () {
      setSync("warn", "ما في اتصال. تقدّمك محفوظ على جهازك");
      clearTimeout(retryTimer);
      retryTimer = setTimeout(function () { if (!state.key) login(state.name, state.code, true).then(function (r) { if (r && r.status === "ok") renderStage(); }); }, 30000);
      return { status: "offline" };
    });
  }

  function groupOf(key) { return groups.filter(function (g) { return g.key === key; })[0] || {}; }
  function svg(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || "") + "</svg>";
  }
  function groupLabel(g) {
    var n = g.app ? (state.apps[g.app] || "").trim() : "";
    return n ? g.name + ": " + n : g.name;
  }

  /* ---------- counting ---------- */
  function tasks(stage) {
    var out = [];
    stage.blocks.forEach(function (b, i) { if (b.t === "do") out.push(stage.id + ":" + i); });
    return out;
  }
  function doneIn(stage) { return tasks(stage).filter(function (k) { return state.checks[k]; }).length; }
  function stageDone(stage) { var t = tasks(stage); return t.length > 0 && doneIn(stage) === t.length; }
  function totals(list) {
    var all = 0, done = 0;
    (list || stages).forEach(function (s) { all += tasks(s).length; done += doneIn(s); });
    return { all: all, done: done, pct: all ? Math.round((done / all) * 100) : 0 };
  }

  /* ---------- text helpers ---------- */
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  function rich(s) {
    return esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  }
  function plain(s) { return String(s).replace(/\*\*/g, ""); }

  /* ---------- progress paint ---------- */
  function paint() {
    var t = totals();
    var left = 100 - t.pct;
    $("pct").textContent = t.pct + "%";
    $("done-line").innerHTML = "أنجزت <bdi class=\"en\">" + t.pct + "%</bdi>";
    $("left-line").innerHTML = t.pct === 100
      ? "خلّصت كل الخطوات"
      : "باقي <bdi class=\"en\">" + left + "%</bdi> · " + (t.all - t.done) + " خطوة من " + t.all;
    $("meter").style.width = t.pct + "%";
    var C = 2 * Math.PI * 19;
    var fg = $("ring-fg");
    fg.style.strokeDasharray = C;
    fg.style.strokeDashoffset = C * (1 - t.pct / 100);
    $("ring").setAttribute("aria-label", "أنجزت " + t.pct + "%، باقي " + left + "%");

    dockEl.innerHTML = "";
    groups.forEach(function (g) {
      var list = stages.filter(function (s) { return s.g === g.key; });
      var gt = totals(list);
      var b = document.createElement("button");
      b.type = "button";
      b.className = "dock-app" + (stages[current].g === g.key ? " on" : "") + (gt.pct === 100 ? " full" : "");
      b.style.setProperty("--c", g.color);
      b.innerHTML = '<span class="app-icon">' + svg(g.icon) + '<i class="badge">' + (gt.pct === 100 ? "✓" : gt.pct + "%") + "</i></span>" +
        '<span class="dock-name">' + esc(groupLabel(g)) + "</span>" +
        '<span class="dock-bar"><i style="width:' + gt.pct + '%"></i></span>';
      b.addEventListener("click", function () {
        var first = stages.findIndex(function (s) { return s.g === g.key && !stageDone(s); });
        if (first < 0) first = stages.findIndex(function (s) { return s.g === g.key; });
        show(first);
      });
      dockEl.appendChild(b);
    });

    navEl.querySelectorAll(".nav-item").forEach(function (btn, i) {
      var s = stages[i];
      var d = doneIn(s), all = tasks(s).length;
      btn.classList.toggle("current", i === current);
      btn.classList.toggle("done", stageDone(s));
      btn.classList.toggle("hidden-row", onlyLeft && stageDone(s) && i !== current);
      btn.querySelector(".cnt").textContent = stageDone(s) ? "✓" : d + "/" + all;
    });
    navEl.querySelectorAll(".nav-group").forEach(function (el) {
      var g = groupOf(el.dataset.g);
      var list = stages.filter(function (s) { return s.g === g.key; });
      el.querySelector(".ng-name").textContent = groupLabel(g);
      el.querySelector(".ng-pct").textContent = totals(list).pct + "%";
      var any = list.some(function (s) { return !(onlyLeft && stageDone(s) && stages[current] !== s); });
      el.hidden = !any;
    });
    $("pos").textContent = (current + 1) + " / " + stages.length;
  }

  function renderNav() {
    navEl.innerHTML = "";
    var last = "";
    stages.forEach(function (s, i) {
      if (s.g !== last) {
        last = s.g;
        var g = groupOf(s.g);
        var h = document.createElement("div");
        h.className = "nav-group";
        h.dataset.g = g.key;
        h.style.setProperty("--c", g.color);
        h.innerHTML = '<span class="mini-icon">' + svg(g.icon) + '</span><span class="ng-name"></span><span class="ng-pct"></span>';
        navEl.appendChild(h);
      }
      var b = document.createElement("button");
      b.type = "button";
      b.className = "nav-item";
      b.style.setProperty("--c", groupOf(s.g).color);
      b.innerHTML = '<span class="dot"></span><span class="title">' + esc(s.nav) + '</span><span class="cnt"></span>';
      b.addEventListener("click", function () { show(i); closeSide(); });
      navEl.appendChild(b);
    });
  }

  /* ---------- copy tables ---------- */
  function latinWrap(s) {
    return esc(s).replace(/[A-Za-z][A-Za-z0-9.\-‑\/ ]*[A-Za-z0-9]|[A-Za-z]/g, function (m) {
      return '<span lang="EN-US" style="font-family:\'Times New Roman\',serif;font-size:12pt">' + m + "</span>";
    });
  }
  function appName(n) {
    var v = (state.apps[n] || "").trim();
    return v || (n === 1 ? "التطبيق الأول" : "التطبيق الثاني");
  }
  function fillTokens(x) {
    return String(x).replace("{app1}", appName(1)).replace("{app2}", appName(2));
  }
  /* the empty table that goes into the student's report */
  function reportSpec(b, stage) {
    if (!b.rep) return { cap: "", h: b.h, r: b.r, side: false };
    var cap = b.cap;
    var g = groupOf(stage.g);
    if (g.app) cap += " – " + appName(g.app);
    var h = b.rep.h.map(fillTokens);
    var r = b.rep.r.map(function (row) {
      var out = [fillTokens(row[0] || "")];
      for (var i = 1; i < h.length; i++) out.push("");
      return out;
    });
    return { cap: cap, h: h, r: r, side: true, blank: true };
  }
  function tableHtml(b) {
    var cell = "border:1px solid #000;padding:4pt 6pt;vertical-align:top;text-align:right;font-family:'Simplified Arabic',serif;font-size:12pt;";
    var h = "";
    if (b.cap) {
      h += '<p dir="rtl" style="text-align:right;font-family:\'Simplified Arabic\',serif;font-size:12pt;font-weight:bold;margin:0 0 4pt">' + latinWrap(b.cap) + "</p>";
    }
    var n = b.h.length;
    var first = n === 2 ? 30 : n === 3 ? 28 : 22;
    var widths = b.h.map(function (_, i) { return i === 0 ? first : (100 - first) / (n - 1); });
    h += '<table dir="rtl" style="border-collapse:collapse;width:100%;direction:rtl;table-layout:fixed">';
    h += "<colgroup>" + widths.map(function (w) { return '<col style="width:' + w.toFixed(1) + '%">'; }).join("") + "</colgroup>";
    h += "<tr>" + b.h.map(function (c, i) {
      return '<th width="' + Math.round(widths[i]) + '%" style="' + cell + 'width:' + widths[i].toFixed(1) + '%;background:#E7E3FA;font-weight:bold">' + latinWrap(c) + "</th>";
    }).join("") + "</tr>";
    b.r.forEach(function (row) {
      h += "<tr>" + row.map(function (c, ci) {
        var side = b.side && ci === 0 && c;
        var st = cell + (b.blank ? "height:42pt;" : "") + (side ? "background:#F3F1FC;font-weight:bold;" : "");
        return '<td style="' + st + '">' + (c ? latinWrap(c) : "&nbsp;") + "</td>";
      }).join("") + "</tr>";
    });
    return '<div dir="rtl">' + h + "</table></div>";
  }
  function tableText(b) {
    return [b.h].concat(b.r).map(function (r) { return r.join("\t"); }).join("\n");
  }
  function copyTable(b, btn, stage) {
    var spec = reportSpec(b, stage);
    var html = tableHtml(spec), text = tableText(spec);
    function ok() { flash(btn); toast("نُسخ الجدول. الصقه في تقريرك (Ctrl + V)."); }
    function fallback() {
      var box = document.createElement("div");
      box.contentEditable = "true";
      box.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
      box.innerHTML = html;
      document.body.appendChild(box);
      var r = document.createRange();
      r.selectNodeContents(box);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      var good = false;
      try { good = document.execCommand("copy"); } catch (e) {}
      sel.removeAllRanges();
      box.remove();
      if (good) ok(); else toast("ما زبط النسخ. ظلّل الجدول بالماوس وانسخه.");
    }
    if (navigator.clipboard && window.ClipboardItem) {
      navigator.clipboard.write([new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([text], { type: "text/plain" })
      })]).then(ok, fallback);
    } else {
      fallback();
    }
  }
  function flash(btn) {
    btn.classList.add("copied");
    var t = btn.querySelector(".lbl");
    var old = t.textContent;
    t.textContent = "تم النسخ ✓";
    setTimeout(function () { btn.classList.remove("copied"); t.textContent = old; }, 1800);
  }
  var toastTimer = 0;
  function toast(msg) {
    var el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2600);
  }

  /* ---------- blocks ---------- */
  function blockEl(stage, b, i) {
    var el;
    if (b.t === "p") {
      el = document.createElement("p");
      el.className = "b-p";
      el.innerHTML = rich(b.x);
    } else if (b.t === "list" || b.t === "step") {
      el = document.createElement(b.t === "step" ? "ol" : "ul");
      el.className = "b-" + b.t;
      b.x.forEach(function (x) {
        var li = document.createElement("li");
        li.innerHTML = rich(x);
        el.appendChild(li);
      });
    } else if (b.t === "model" || b.t === "ex" || b.t === "warn") {
      el = document.createElement("div");
      el.className = "note note-" + b.t;
      var tag = { model: "نموذج للصياغة فقط", ex: "مثال للتوضيح فقط وليس للنسخ", warn: "انتبه" }[b.t];
      el.innerHTML = '<span class="note-tag">' + tag + "</span><p>" + rich(b.x) + "</p>";
    } else if (b.t === "table") {
      el = document.createElement("figure");
      el.className = "b-table" + (b.tpl ? " tpl" : "");
      var head = document.createElement("figcaption");
      head.innerHTML = '<span class="cap">' + esc(b.cap || "") + (b.tpl ? ' <em>قالب لتقريرك</em>' : "") + "</span>";
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "copy-btn";
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg><span class="lbl">نسخ الجدول</span>';
      if (b.rep) btn.querySelector(".lbl").textContent = "نسخ الجدول لتقريري";
      btn.addEventListener("click", function () { copyTable(b, btn, stage); });
      head.appendChild(btn);
      el.appendChild(head);
      var wrap = document.createElement("div");
      wrap.className = "tbl-wrap";
      var t = document.createElement("table");
      var tr = document.createElement("tr");
      b.h.forEach(function (c) { var th = document.createElement("th"); th.textContent = c; tr.appendChild(th); });
      var thead = document.createElement("thead");
      thead.appendChild(tr);
      t.appendChild(thead);
      var tbody = document.createElement("tbody");
      b.r.forEach(function (row) {
        var r = document.createElement("tr");
        row.forEach(function (c, ci) {
          var td = document.createElement("td");
          td.textContent = c;
          td.setAttribute("data-h", b.h[ci]);
          if (c === "…") td.className = "fill";
          r.appendChild(td);
        });
        tbody.appendChild(r);
      });
      t.appendChild(tbody);
      wrap.appendChild(t);
      el.appendChild(wrap);
      if (b.rep) {
        var det = document.createElement("details");
        det.className = "rep-preview";
        var sum = document.createElement("summary");
        sum.textContent = "شوف شكل الجدول اللي بينلصق بتقريرك (عناوين صحيحة وخلايا فاضية)";
        det.appendChild(sum);
        det.addEventListener("toggle", function () {
          if (!det.open) return;
          var old = det.querySelector(".rep-box");
          if (old) old.remove();
          var box = document.createElement("div");
          box.className = "rep-box";
          box.innerHTML = tableHtml(reportSpec(b, stage));
          det.appendChild(box);
        });
        el.appendChild(det);
      }
    } else if (b.t === "do") {
      var key = stage.id + ":" + i;
      el = document.createElement("label");
      el.className = "task" + (state.checks[key] ? " is-done" : "");
      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = !!state.checks[key];
      var box = document.createElement("span");
      box.className = "box";
      box.setAttribute("aria-hidden", "true");
      var txt = document.createElement("span");
      txt.className = "task-text";
      txt.innerHTML = rich(b.x);
      cb.addEventListener("change", function () {
        state.checks[key] = cb.checked;
        if (!cb.checked) delete state.checks[key];
        state.pending.checks[key] = cb.checked;
        queueSync();
        el.classList.toggle("is-done", cb.checked);
        save();
        paint();
        paintStageHead();
        maybeFinish();
      });
      el.appendChild(cb);
      el.appendChild(box);
      el.appendChild(txt);
    }
    return el;
  }

  function paintStageHead() {
    var s = stages[current];
    var d = doneIn(s), all = tasks(s).length;
    var el = $("stage-count");
    if (!el) return;
    el.textContent = d === all ? "خلّصت هاي المرحلة ✓" : "علّمت " + d + " من " + all;
    el.classList.toggle("ok", d === all);
    var m = $("stage-meter");
    if (m) m.style.width = (all ? (d / all) * 100 : 0) + "%";
    $("next").classList.toggle("pulse", d === all && current < stages.length - 1);
  }

  function renderStage() {
    var s = stages[current];
    var g = groupOf(s.g);
    if (state.currentId !== s.id) { state.currentId = s.id; queueSync(4000); }
    save();
    stageEl.innerHTML = "";
    stageEl.style.setProperty("--c", g.color);

    var head = document.createElement("header");
    head.className = "stage-head";
    var inGroup = stages.filter(function (x) { return x.g === s.g; });
    var pos = inGroup.indexOf(s) + 1;
    head.innerHTML =
      '<span class="app-icon lg">' + svg(g.icon) + "</span>" +
      '<div class="sh-text"><p class="sh-group">' + esc(groupLabel(g)) + " · " + pos + " من " + inGroup.length + "</p>" +
      "<h1>" + esc(s.title) + "</h1></div>" +
      (s.crit ? '<span class="crit en">' + esc(s.crit) + "</span>" : "");
    stageEl.appendChild(head);

    var prog = document.createElement("div");
    prog.className = "stage-prog";
    prog.innerHTML = '<span id="stage-count"></span><span class="sp-bar"><i id="stage-meter"></i></span>';
    stageEl.appendChild(prog);

    if (s.appField) {
      var f = document.createElement("label");
      f.className = "app-field";
      f.innerHTML = "<span>اسم " + (s.appField === 1 ? "التطبيق الأول" : "التطبيق الثاني") + " (يظهر في القائمة)</span>";
      var inp = document.createElement("input");
      inp.type = "text";
      inp.maxLength = 40;
      inp.placeholder = "مثال: اسم التطبيق الذي اخترته";
      inp.value = state.apps[s.appField] || "";
      inp.addEventListener("input", function () {
        state.apps[s.appField] = inp.value;
        state.pending.apps = true;
        save();
        queueSync(3000);
        paint();
        head.querySelector(".sh-group").textContent = groupLabel(g) + " · " + pos + " من " + inGroup.length;
      });
      f.appendChild(inp);
      stageEl.appendChild(f);
    }

    if (s.lead) {
      var lead = document.createElement("p");
      lead.className = "lead";
      lead.innerHTML = rich(s.lead);
      stageEl.appendChild(lead);
    }

    s.blocks.forEach(function (b, i) {
      var el = blockEl(s, b, i);
      if (el) stageEl.appendChild(el);
    });

    paintStageHead();
    $("prev").disabled = current === 0;
    $("next").disabled = current === stages.length - 1;
    paint();
    var active = navEl.querySelectorAll(".nav-item")[current];
    if (active && active.scrollIntoView) active.scrollIntoView({ block: "nearest" });
    if (history.replaceState) history.replaceState(null, "", "#" + s.id);
  }

  function show(i) {
    current = Math.max(0, Math.min(stages.length - 1, i));
    renderStage();
    window.scrollTo(0, 0);
  }

  function maybeFinish() {
    var t = totals();
    if (t.pct < 100) { state.finished = false; save(); return; }
    if (state.finished || finishShown) return;
    state.finished = true;
    finishShown = true;
    save();
    var box = document.createElement("div");
    box.className = "done-screen";
    box.innerHTML = '<div class="done-card"><div class="done-icon">✓</div><p class="kicker en">Unit 7 · Aim A</p>' +
      "<h2>خلّصت كل خطوات الدليل يا " + esc(state.name) + "!</h2>" +
      "<p>راجع تقريرك مرة أخيرة: عدد الصفحات لا يتجاوز 20، والخط Simplified Arabic وTimes New Roman بحجم 12، والصفحات مرقمة. بالتوفيق.</p>" +
      '<button type="button" class="primary">تمام</button></div>';
    box.querySelector("button").addEventListener("click", function () { box.remove(); });
    document.body.appendChild(box);
  }

  /* ---------- side drawer ---------- */
  function openSide() { $("side").classList.add("open"); $("scrim").classList.add("on"); }
  function closeSide() { $("side").classList.remove("open"); $("scrim").classList.remove("on"); }

  /* ---------- gate ---------- */
  function gateArt() {
    var grid = $("gate-grid");
    var all = totals().all;
    var w0 = document.createElement("div");
    w0.className = "gate-widget";
    w0.innerHTML = '<small class="en">Aim A · Unit 7</small><b>واجب دراسة تطبيقين</b><span>' + stages.length + " مرحلة · " + all + " خطوة</span><i></i>";
    grid.parentNode.insertBefore(w0, grid);
    groups.forEach(function (g) {
      var a = document.createElement("span");
      a.className = "app-icon";
      a.style.setProperty("--c", g.color);
      a.innerHTML = svg(g.icon);
      var w = document.createElement("span");
      w.className = "gate-app";
      w.appendChild(a);
      var n = document.createElement("small");
      n.textContent = g.name;
      w.appendChild(n);
      grid.appendChild(w);
    });
  }

  function start() {
    save();
    document.body.classList.add("ready");
    $("who").textContent = state.name + (state.klass ? " · " + state.klass : "");
    anchor = Date.now();
    renderNav();
    var fromHash = stages.findIndex(function (s) { return "#" + s.id === location.hash; });
    var found = fromHash >= 0 ? fromHash : stages.findIndex(function (s) { return s.id === state.currentId; });
    finishShown = state.finished;
    show(found >= 0 ? found : 0);
  }

  $("gate-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = $("student-name").value.trim();
    if (name.length < 2) {
      $("gate-hint").textContent = "اكتب اسمك حتى نبدأ.";
      $("student-name").focus();
      return;
    }
    var code = $("student-code").value.trim();
    var btn = this.querySelector("button[type=submit]");
    $("gate-hint").textContent = "";
    if (!hasUrl()) {
      if (state.name !== name) { state = blankState(); }
      state.name = name; state.code = code;
      start();
      return;
    }
    btn.disabled = true;
    btn.textContent = "جاري الدخول…";
    login(name, code).then(function (res) {
      btn.disabled = false;
      btn.textContent = "ابدأ الدليل";
      if (res.status !== "ok") {
        if (state.name !== name) state = blankState();
        state.name = name; state.code = code;
      }
      start();
    });
  });

  $("edit-name").addEventListener("click", function () {
    $("student-name").value = state.name || "";
    $("student-code").value = state.code || "";
    document.body.classList.remove("ready");
    closeSide();
    $("student-name").focus();
  });
  $("only-left").addEventListener("click", function () {
    onlyLeft = !onlyLeft;
    this.textContent = onlyLeft ? "كل المراحل" : "المتبقي فقط";
    this.classList.toggle("on", onlyLeft);
    paint();
  });
  $("reset").addEventListener("click", function () {
    if (!window.confirm("بدك تمسح كل التعليمات وترجع من الأول؟ الاسم وأسماء التطبيقين بضلّوا.")) return;
    Object.keys(state.checks).forEach(function (k) { state.pending.checks[k] = false; });
    state.checks = {};
    queueSync(500);
    state.finished = false;
    finishShown = false;
    save();
    show(0);
  });
  $("menu").addEventListener("click", openSide);
  $("close-side").addEventListener("click", closeSide);
  $("scrim").addEventListener("click", closeSide);
  $("prev").addEventListener("click", function () { show(current - 1); });
  $("next").addEventListener("click", function () { show(current + 1); });
  document.addEventListener("keydown", function (e) {
    if (!document.body.classList.contains("ready")) return;
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === "ArrowLeft") show(current + 1);
    if (e.key === "ArrowRight") show(current - 1);
  });

  gateArt();
  document.addEventListener("visibilitychange", function () {
    if (!document.body.classList.contains("ready")) return;
    if (document.visibilityState === "hidden") {
      flushActive();
      anchor = 0;
      save();
      if (hasUrl() && state.key && navigator.sendBeacon) {
        var t = totals(), s = stages[current];
        navigator.sendBeacon(String(CFG.SCRIPT_URL).trim(), new Blob([JSON.stringify({
          action: "save", key: state.key, baseRev: state.rev, device: deviceInfo(),
          data: { checks: state.checks, apps: state.apps, currentId: state.currentId, activeMs: state.activeMs },
          pct: t.pct, done: t.done, total: t.all, stage: s ? s.title : ""
        })], { type: "text/plain;charset=utf-8" }));
      }
    } else {
      anchor = Date.now();
    }
  });
  setInterval(function () {
    if (document.body.classList.contains("ready") && document.visibilityState === "visible") queueSync(0);
  }, CFG.HEARTBEAT_MS || 90000);

  if (!state.pending) state.pending = { checks: {}, apps: false };
  if (state.name) {
    $("student-name").value = state.name;
    $("student-code").value = state.code || "";
    start();
    if (hasUrl()) login(state.name, state.code || "", true).then(function (r) {
      if (r && r.status === "ok") { $("who").textContent = state.name + (state.klass ? " · " + state.klass : ""); renderStage(); }
    });
    else setSync("warn", "محفوظ على هذا الجهاز فقط");
  }
})();
