/**
 * Task Intake – Google Apps Script backend
 *
 * - doPost(e): secured endpoint called by n8n. Validates a shared secret and
 *   the payload, then appends a row to the "DanhSach" sheet.
 * - doGet(e): simple health check (no data exposed).
 * - guiEmailNhacViec(): sends reminder emails for rows not yet notified.
 * - onOpen(): adds a custom "Tự động hoá" menu to the spreadsheet.
 * - setup(): one-time helper that creates the sheet and header row.
 *
 * Required Script Property (Project Settings → Script Properties):
 *   SECRET_KEY = <random string, must match the value used in n8n>
 */

const SHEET_NAME = 'DanhSach';
const HEADERS = ['Tên', 'Email', 'Công việc', 'Trạng thái', 'Thời gian nhận'];
const COL = { TEN: 0, EMAIL: 1, CONG_VIEC: 2, TRANG_THAI: 3, THOI_GIAN: 4 };
const STATUS_SENT = 'Đã gửi';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_FIELD_LENGTH = 500;

/* ------------------------------------------------------------------ */
/* Spreadsheet UI                                                      */
/* ------------------------------------------------------------------ */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Tự động hoá')
    .addItem('Gửi email nhắc việc', 'guiEmailNhacViec')
    .addSeparator()
    .addItem('Khởi tạo sheet (chạy 1 lần)', 'setup')
    .addToUi();
}

/** Creates the sheet and header row if they don't exist yet. */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SHEET_NAME);

  sheet.getRange(1, 1, 1, HEADERS.length)
    .setValues([HEADERS])
    .setFontWeight('bold');
  sheet.setFrozenRows(1);

  if (!PropertiesService.getScriptProperties().getProperty('SECRET_KEY')) {
    Logger.log('⚠️ SECRET_KEY chưa được đặt trong Script Properties.');
  }
}

/* ------------------------------------------------------------------ */
/* Reminder emails                                                     */
/* ------------------------------------------------------------------ */

/**
 * Sends one reminder email per row whose status is not "Đã gửi",
 * then writes the status back in a single batch.
 * Can be run from the menu or by a time-driven trigger.
 */
function guiEmailNhacViec() {
  const sheet = getSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return notify_('Không có dữ liệu để gửi.');

  const range = sheet.getRange(2, 1, lastRow - 1, HEADERS.length);
  const rows = range.getValues();
  const statuses = rows.map(r => [r[COL.TRANG_THAI]]);
  let sent = 0;
  let skipped = 0;

  rows.forEach((r, i) => {
    const ten = String(r[COL.TEN]).trim();
    const email = String(r[COL.EMAIL]).trim();
    const congViec = String(r[COL.CONG_VIEC]).trim();

    if (r[COL.TRANG_THAI] === STATUS_SENT) return;
    if (!EMAIL_REGEX.test(email) || !congViec) { skipped++; return; }
    if (MailApp.getRemainingDailyQuota() < 1) { skipped++; return; }

    MailApp.sendEmail({
      to: email,
      subject: 'Nhắc việc: ' + congViec,
      body: `Chào ${ten || 'bạn'},\n\nBạn có việc cần hoàn thành: ${congViec}.\n\nCảm ơn!`
    });
    statuses[i][0] = STATUS_SENT;
    sent++;
  });

  // One write instead of one write per row (much faster).
  sheet.getRange(2, COL.TRANG_THAI + 1, statuses.length, 1).setValues(statuses);
  notify_(`Đã gửi ${sent} email. Bỏ qua ${skipped} dòng (thiếu dữ liệu hoặc hết quota).`);
}

/* ------------------------------------------------------------------ */
/* Web App endpoints                                                   */
/* ------------------------------------------------------------------ */

/** Health check: GET <web app url> → {"ok":true,"service":"task-intake"} */
function doGet() {
  return json_({ ok: true, service: 'task-intake' });
}

/**
 * Called by n8n.
 * Body: {"secret":"...","ten":"...","email":"...","congViec":"..."}
 * Returns: {"ok":true,"row":N} or {"ok":false,"error":"..."}
 *
 * Note: Apps Script cannot set HTTP status codes; the status is in the JSON.
 */
function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Invalid JSON' });
  }

  const secret = PropertiesService.getScriptProperties().getProperty('SECRET_KEY');
  if (!secret || body.secret !== secret) {
    return json_({ ok: false, error: 'Unauthorized' });
  }

  const ten = clean_(body.ten);
  const email = clean_(body.email).toLowerCase();
  const congViec = clean_(body.congViec);

  if (!EMAIL_REGEX.test(email)) return json_({ ok: false, error: 'Invalid email' });
  if (!congViec) return json_({ ok: false, error: 'Missing congViec' });

  // Prevent two simultaneous requests from writing to the same row.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return json_({ ok: false, error: 'Busy, try again' });
  try {
    const sheet = getSheet_();
    sheet.appendRow([ten, email, congViec, '', new Date()]);
    return json_({ ok: true, row: sheet.getLastRow() });
  } finally {
    lock.releaseLock();
  }
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function getSheet_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error(`Không tìm thấy sheet "${SHEET_NAME}". Hãy chạy setup().`);
  return sheet;
}

/** Trims, caps length and blocks spreadsheet formula injection (=, +, -, @). */
function clean_(value) {
  let s = String(value == null ? '' : value).trim().slice(0, MAX_FIELD_LENGTH);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Shows an alert when run from the UI; logs when run by a trigger. */
function notify_(msg) {
  try {
    SpreadsheetApp.getUi().alert(msg);
  } catch (err) {
    Logger.log(msg);
  }
}
