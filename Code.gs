/**
 * =========================================================
 *  متابعة دليل حل واجب الهدف (أ) — الوحدة 7: تطوير تطبيقات الأجهزة المحمولة
 *  Google Apps Script (يُلصق داخل Google Sheets)
 * =========================================================
 *
 *  التركيب (مرة واحدة):
 *  1) أنشئي جدول Google Sheets جديدًا.
 *  2) الإضافات (Extensions) ← Apps Script. احذفي أي كود، والصقي هذا الملف، واحفظي (Ctrl + S).
 *  3) اختاري الدالة setup من أعلى المحرر واضغطي «تشغيل» (Run)، ووافقي على الأذونات
 *     (Review permissions ← حسابك ← Advanced ← Go to ... ← Allow).
 *     تُنشأ أربع أوراق: «رموز الصفوف» و«تقدم الطلاب» و«الأجهزة» و«سجل الدخول».
 *  4) في ورقة «رموز الصفوف» اكتبي رمز كل صف واسمه، مثل: 4821 | الثاني عشر أ
 *     (تقدرين تغيّري الرموز أو تضيفي صفوفًا أي وقت، بدون نشر جديد.)
 *  5) Deploy ← New deployment ← النوع: Web app
 *     - Execute as: Me
 *     - Who has access: Anyone
 *  6) انسخي رابط /exec وأرسليه، أو ضعيه في js/config.js عند SCRIPT_URL.
 *
 *  عند تعديل هذا الكود لاحقًا: Deploy ← Manage deployments ← ✏️ ← Version: New version ← Deploy.
 *  للتأكد: افتحي رابط /exec في المتصفح، يجب أن يظهر {"status":"ok", ...}
 *
 *  القراءة:
 *  - «تقدم الطلاب»: صف لكل طالب: النسبة، والمرحلة، وعدد أجهزته. الصف الأحمر = دخل بلا رمز صف صحيح (ليس من صفك).
 *  - «الأجهزة»: صف لكل جهاز فتح منه الطالب. البرتقالي = الجهاز نفسه دخل منه أكثر من اسم.
 *  - «سجل الدخول»: كل مرة دخل فيها أحد، مع الرمز الذي كتبه.
 *  - لا تعدّلي عمودي «المفتاح» و«البيانات».
 *  - للتنزيل كملف Excel: File ← Download ← Microsoft Excel (.xlsx).
 */

const SERVICE = 'unit7-aim-a-guide';
const CODES_SHEET = 'رموز الصفوف';
const PROGRESS_SHEET = 'تقدم الطلاب';
const DEVICES_SHEET = 'الأجهزة';
const LOG_SHEET = 'سجل الدخول';
const OUTSIDE = 'ليس من صفي';
const RED = '#fde2e4';
const ORANGE = '#ffe8cc';

const P_HEAD = ['المفتاح', 'الاسم', 'الصف', 'من صفي؟', 'النسبة %', 'خطوات منجزة', 'من أصل',
  'المرحلة الحالية', 'التطبيق الأول', 'التطبيق الثاني', 'عدد الأجهزة', 'الأجهزة',
  'أول دخول', 'آخر ظهور', 'مدة الاستخدام (دقيقة)', 'الحالة', 'البيانات (لا تعدّلي)'];
const P = { KEY: 1, NAME: 2, CLASS: 3, IN: 4, PCT: 5, DONE: 6, TOTAL: 7, STAGE: 8, APP1: 9, APP2: 10,
  NDEV: 11, DEVS: 12, FIRST: 13, LAST: 14, MIN: 15, STATUS: 16, DATA: 17 };

const D_HEAD = ['المفتاح', 'الاسم', 'الصف', 'من صفي؟', 'رقم الجهاز', 'الجهاز', 'الشاشة',
  'أول ظهور', 'آخر ظهور', 'مرات الدخول', 'أسماء أخرى على نفس الجهاز'];
const DV = { KEY: 1, NAME: 2, CLASS: 3, IN: 4, ID: 5, LABEL: 6, SCREEN: 7, FIRST: 8, LAST: 9, VISITS: 10, OTHERS: 11 };

const L_HEAD = ['الوقت', 'الاسم المكتوب', 'الرمز المكتوب', 'النتيجة', 'الجهاز', 'رقم الجهاز'];

function setup() {
  const c = codes_();
  if (c.getLastRow() < 2) c.appendRow(['1234', 'مثال: الثاني عشر أ (غيّري الرمز والاسم)']);
  progress_();
  devices_();
  log_();
}

function sheet_(name, headers, widths, color) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight('bold').setFontColor('#ffffff').setBackground(color || '#3a2ca8')
      .setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
    (widths || []).forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  }
  return sh;
}
function codes_() { return sheet_(CODES_SHEET, ['رمز الصف', 'اسم الصف'], [120, 260], '#0e9f8a'); }
function progress_() {
  const sh = sheet_(PROGRESS_SHEET, P_HEAD, [150, 180, 130, 90, 80, 90, 70, 230, 130, 130, 90, 300, 140, 140, 110, 90, 200]);
  sh.setFrozenColumns(2);
  return sh;
}
function devices_() { return sheet_(DEVICES_SHEET, D_HEAD, [150, 180, 130, 90, 130, 170, 100, 140, 140, 90, 240], '#1971c2'); }
function log_() { return sheet_(LOG_SHEET, L_HEAD, [140, 180, 110, 160, 170, 130], '#646179'); }

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return json_({ status: 'ok', service: SERVICE, time: new Date().toISOString() });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ status: 'error', message: 'طلب غير صالح' }); }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    if (req.action === 'check') return json_({ status: 'ok', inClass: !!classFor_(req.code) });
    if (req.action === 'login') return json_(login_(req));
    if (req.action === 'save') return json_(save_(req));
    return json_({ status: 'error', message: 'إجراء غير معروف' });
  } catch (err) {
    return json_({ status: 'error', message: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

/* ---------- helpers ---------- */
function clean_(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n || 80); }
function norm_(s) {
  return clean_(s).replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي').replace(/\s+/g, ' ').toLowerCase();
}
function classFor_(code) {
  const c = clean_(code, 20);
  if (!c) return '';
  const rows = codes_().getDataRange().getValues().slice(1);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === c) return clean_(rows[i][1], 80) || c;
  }
  return '';
}
function keyOf_(name, klass) { return norm_(name) + '|' + (klass || OUTSIDE); }
function findRow_(sh, col, value) {
  if (sh.getLastRow() < 2) return 0;
  const hit = sh.getRange(2, col, sh.getLastRow() - 1, 1).createTextFinder(String(value)).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : 0;
}
function dev_(req) {
  const d = req.device || {};
  return { id: clean_(d.id, 40), label: clean_(d.label, 60), screen: clean_(d.screen, 20) };
}

/* ---------- login ---------- */
function login_(req) {
  const name = clean_(req.name, 80);
  if (name.length < 2) return { status: 'error', message: 'الاسم قصير' };
  const klass = classFor_(req.code);
  const inClass = !!klass;
  const key = keyOf_(name, klass);
  const d = dev_(req);
  const now = new Date();

  log_().appendRow([now, name, clean_(req.code, 20) || '(فارغ)', inClass ? 'دخل · ' + klass : 'رمز غير صحيح · ' + OUTSIDE, d.label, d.id]);
  if (!inClass) log_().getRange(log_().getLastRow(), 1, 1, L_HEAD.length).setBackground(RED);

  const sh = progress_();
  let row = findRow_(sh, P.KEY, key);
  let data = null, rev = 0;
  if (row) {
    try { data = JSON.parse(sh.getRange(row, P.DATA).getValue() || 'null'); } catch (e) { data = null; }
    rev = (data && data.rev) || 0;
    sh.getRange(row, P.LAST).setValue(now);
  } else {
    const r = new Array(P_HEAD.length).fill('');
    r[P.KEY - 1] = key; r[P.NAME - 1] = name; r[P.CLASS - 1] = klass || OUTSIDE; r[P.IN - 1] = inClass ? 'نعم' : 'لا';
    r[P.PCT - 1] = 0; r[P.DONE - 1] = 0; r[P.FIRST - 1] = now; r[P.LAST - 1] = now; r[P.MIN - 1] = 0; r[P.STATUS - 1] = 'بدأ';
    r[P.DATA - 1] = JSON.stringify({ rev: 0 });
    sh.appendRow(r);
    row = sh.getLastRow();
    if (!inClass) sh.getRange(row, 1, 1, P_HEAD.length).setBackground(RED);
  }
  touchDevice_(key, name, klass, inClass, d, true);
  refreshDevices_(sh, row, key);
  return { status: 'ok', key: key, inClass: inClass, klass: klass, data: data && data.checks ? data : null, rev: rev };
}

/* ---------- save ---------- */
function save_(req) {
  const key = clean_(req.key, 200);
  const sh = progress_();
  const row = findRow_(sh, P.KEY, key);
  if (!row) return { status: 'nokey' };
  let stored = {};
  try { stored = JSON.parse(sh.getRange(row, P.DATA).getValue() || '{}') || {}; } catch (e) { stored = {}; }
  const rev = stored.rev || 0;
  const now = new Date();
  const d = dev_(req);
  const inc = req.data || {};
  const changed = JSON.stringify(inc.checks || {}) !== JSON.stringify(stored.checks || {}) ||
    JSON.stringify(inc.apps || {}) !== JSON.stringify(stored.apps || {});

  if (changed && Number(req.baseRev || 0) !== rev) {
    sh.getRange(row, P.LAST).setValue(now);
    return { status: 'stale', data: stored, rev: rev };
  }

  const activeMs = Math.max(Number(stored.activeMs || 0), Number(inc.activeMs || 0));
  const next = {
    rev: changed ? rev + 1 : rev,
    checks: inc.checks || {},
    apps: { 1: clean_((inc.apps || {})[1], 40), 2: clean_((inc.apps || {})[2], 40) },
    currentId: clean_(inc.currentId, 40),
    activeMs: activeMs,
    updatedAt: changed ? now.getTime() : (stored.updatedAt || now.getTime())
  };
  const pct = Math.max(0, Math.min(100, Number(req.pct || 0)));
  sh.getRange(row, P.PCT, 1, 4).setValues([[pct, Number(req.done || 0), Number(req.total || 0), clean_(req.stage, 120)]]);
  sh.getRange(row, P.APP1, 1, 2).setValues([[next.apps[1], next.apps[2]]]);
  sh.getRange(row, P.LAST).setValue(now);
  sh.getRange(row, P.MIN).setValue(Math.round(activeMs / 60000));
  sh.getRange(row, P.STATUS).setValue(pct >= 100 ? 'أنهى' : 'يعمل');
  sh.getRange(row, P.DATA).setValue(JSON.stringify(next));

  const klass = String(sh.getRange(row, P.CLASS).getValue());
  const inClass = String(sh.getRange(row, P.IN).getValue()) === 'نعم';
  touchDevice_(key, String(sh.getRange(row, P.NAME).getValue()), inClass ? klass : '', inClass, d, false);
  refreshDevices_(sh, row, key);
  return { status: 'ok', rev: next.rev };
}

/* ---------- devices ---------- */
function touchDevice_(key, name, klass, inClass, d, isLogin) {
  if (!d.id) return;
  const sh = devices_();
  const now = new Date();
  const last = sh.getLastRow();
  const rows = last > 1 ? sh.getRange(2, 1, last - 1, D_HEAD.length).getValues() : [];
  let at = 0;
  const others = {};
  rows.forEach(function (r, i) {
    if (String(r[DV.ID - 1]) !== d.id) return;
    if (String(r[DV.KEY - 1]) === key) at = i + 2;
    else others[String(r[DV.NAME - 1])] = true;
  });
  if (!at) {
    const r = new Array(D_HEAD.length).fill('');
    r[DV.KEY - 1] = key; r[DV.NAME - 1] = name; r[DV.CLASS - 1] = klass || OUTSIDE; r[DV.IN - 1] = inClass ? 'نعم' : 'لا';
    r[DV.ID - 1] = d.id; r[DV.LABEL - 1] = d.label; r[DV.SCREEN - 1] = d.screen;
    r[DV.FIRST - 1] = now; r[DV.LAST - 1] = now; r[DV.VISITS - 1] = 1;
    sh.appendRow(r);
    at = sh.getLastRow();
    if (!inClass) sh.getRange(at, 1, 1, D_HEAD.length).setBackground(RED);
  } else {
    sh.getRange(at, DV.LAST).setValue(now);
    if (isLogin) sh.getRange(at, DV.VISITS).setValue(Number(sh.getRange(at, DV.VISITS).getValue() || 0) + 1);
  }
  const names = Object.keys(others);
  if (names.length) {
    // علّمي كل صفوف هذا الجهاز
    const all = sh.getRange(2, 1, sh.getLastRow() - 1, D_HEAD.length).getValues();
    all.forEach(function (r, i) {
      if (String(r[DV.ID - 1]) !== d.id) return;
      const mine = String(r[DV.NAME - 1]);
      const list = all.filter(function (x) { return String(x[DV.ID - 1]) === d.id && String(x[DV.NAME - 1]) !== mine; })
        .map(function (x) { return String(x[DV.NAME - 1]); });
      sh.getRange(i + 2, DV.OTHERS).setValue(list.join('، '));
      if (String(r[DV.IN - 1]) === 'نعم') sh.getRange(i + 2, 1, 1, D_HEAD.length).setBackground(ORANGE);
    });
  }
}

function refreshDevices_(psh, prow, key) {
  const sh = devices_();
  const last = sh.getLastRow();
  if (last < 2) return;
  const mine = sh.getRange(2, 1, last - 1, D_HEAD.length).getValues()
    .filter(function (r) { return String(r[DV.KEY - 1]) === key; });
  const text = mine.map(function (r) {
    return r[DV.LABEL - 1] + (r[DV.SCREEN - 1] ? ' (' + r[DV.SCREEN - 1] + ')' : '');
  }).join(' · ');
  psh.getRange(prow, P.NDEV, 1, 2).setValues([[mine.length, text]]);
}
