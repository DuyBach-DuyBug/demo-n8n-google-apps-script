// Local mock of the Apps Script Web App, so you can test the n8n workflow
// before deploying to Google. It mimics doPost(): same secret check, same
// validation, same JSON responses. Rows are kept in memory and printed.
//
// Usage:
//   SECRET_KEY=test-secret node test/mock-apps-script.js
// Then in n8n set the HTTP Request URL to  http://localhost:3000/exec
// (if n8n runs in Docker, use http://host.docker.internal:3000/exec)
// and the "secret" in the JSON body to  test-secret

const http = require('http');

const PORT = process.env.PORT || 3000;
const SECRET_KEY = process.env.SECRET_KEY || 'test-secret';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const rows = [['Tên', 'Email', 'Công việc', 'Trạng thái', 'Thời gian nhận']];

const clean = v => {
  let s = String(v ?? '').trim().slice(0, 500);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
};

const send = (res, obj) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
};

http.createServer((req, res) => {
  if (req.method === 'GET') return send(res, { ok: true, service: 'task-intake (mock)' });
  if (req.method !== 'POST') return send(res, { ok: false, error: 'Method not allowed' });

  let raw = '';
  req.on('data', chunk => (raw += chunk));
  req.on('end', () => {
    let body;
    try { body = JSON.parse(raw); } catch { return send(res, { ok: false, error: 'Invalid JSON' }); }

    if (body.secret !== SECRET_KEY) return send(res, { ok: false, error: 'Unauthorized' });

    const ten = clean(body.ten);
    const email = clean(body.email).toLowerCase();
    const congViec = clean(body.congViec);
    if (!EMAIL_REGEX.test(email)) return send(res, { ok: false, error: 'Invalid email' });
    if (!congViec) return send(res, { ok: false, error: 'Missing congViec' });

    rows.push([ten, email, congViec, '', new Date().toISOString()]);
    console.table(rows.slice(1));
    send(res, { ok: true, row: rows.length });
  });
}).listen(PORT, () => {
  console.log(`Mock Apps Script listening on http://localhost:${PORT}/exec (secret: ${SECRET_KEY})`);
});
