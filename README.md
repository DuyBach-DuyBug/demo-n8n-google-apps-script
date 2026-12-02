# Task Intake Automation — n8n + Google Apps Script

Receives task submissions from any system via a webhook, validates and cleans the data in **n8n**, and stores it in a **Google Sheet** through a secured **Google Apps Script** endpoint. A scheduled script then emails reminders to the people assigned.

**Problem it solves:** staff were copying task requests from emails and forms into a spreadsheet by hand, then emailing reminders one by one. This workflow removes both manual steps.

## How it works

```
[Form / App / Other system]
          │  POST JSON
          ▼
   n8n: Webhook ──► Clean Data ──► Is Valid? ──no──► 400 Invalid Input
                                       │yes
                                       ▼
                    HTTP Request ──► Apps Script doPost()
                                       │  (secret check, validation,
                                       │   formula-injection guard, lock)
                                       ▼
                                 Google Sheet "DanhSach"
                                       │
                                       ▼
                    Saved OK? ──yes──► 200 {status: saved, row}
                         └─────no───► 502 {status: error}

Time-driven trigger (daily 8am) ──► guiEmailNhacViec() ──► reminder emails
```

## Repository structure

| Path | Purpose |
| --- | --- |
| `n8n/workflow.json` | n8n workflow — import via *Workflows → Import from File* |
| `apps-script/Code.gs` | Apps Script: web endpoint, reminder emails, custom menu |
| `apps-script/appsscript.json` | Apps Script manifest (time zone, web app settings) |
| `apps-script/.clasp.json.example` | Template for deploying with [clasp](https://github.com/google/clasp) |
| `test/test-requests.sh` | curl test cases (valid, invalid, injection attempt) |
| `test/mock-apps-script.js` | Local mock of the Apps Script endpoint for offline testing |
| `docs/user-guide.md` | Guide for non-technical staff |
| `docs/huong-dan-cai-dat.md` | Step-by-step setup guide (Vietnamese) |

## Setup (short version)

**1. Google Sheet + Apps Script**
1. Create a Google Sheet → *Extensions → Apps Script*.
2. Paste `apps-script/Code.gs` (and replace the manifest with `appsscript.json` if you show it via *Project Settings → Show manifest*).
3. *Project Settings → Script Properties* → add `SECRET_KEY` with a long random value.
4. Run `setup()` once and accept the permission prompt.
5. *Deploy → New deployment → Web app* — Execute as **Me**, access **Anyone**. Copy the `/exec` URL.

**2. n8n**
1. Run n8n: `npx n8n` (or Docker), open http://localhost:5678.
2. *Import from File* → `n8n/workflow.json`.
3. In **Save to Google Sheet (Apps Script)**: paste the Web App URL and replace `REPLACE_WITH_SECRET_KEY`.

**3. Test**
```bash
chmod +x test/test-requests.sh
./test/test-requests.sh
```

**4. Reminder emails (optional)** — In Apps Script: *Triggers → Add Trigger* → `guiEmailNhacViec`, time-driven, daily.

### Testing without Google
```bash
SECRET_KEY=test-secret node test/mock-apps-script.js
```
Point the n8n HTTP Request node to `http://localhost:3000/exec` (or `http://host.docker.internal:3000/exec` from Docker) with secret `test-secret`.

## API

`POST /webhook/cong-viec-moi`

```json
{ "ten": "Hoa", "email": "hoa@example.com", "congViec": "Điểm danh lớp học" }
```

| Response | When |
| --- | --- |
| `200 {"status":"saved","row":5}` | Saved to the sheet |
| `400 {"status":"error","message":"..."}` | Missing/invalid email or empty task |
| `502 {"status":"error","message":"..."}` | Apps Script rejected the request (e.g. wrong secret) |

## Security notes

- **Shared secret:** the Apps Script Web App must allow "Anyone" so n8n can call it, so every request must carry `SECRET_KEY`. Apps Script cannot read HTTP headers, so the secret travels in the JSON body over HTTPS.
- **No secrets in Git:** `workflow.json` ships with placeholders. In production store the secret in an n8n credential or environment variable, and re-check exported workflows before committing. `.env` and `.clasp.json` are git-ignored.
- **Input validation in two places:** n8n rejects bad input early; Apps Script validates again so it is safe even if called directly.
- **Formula injection:** values starting with `= + - @` are prefixed with `'` so they are stored as text, not executed as spreadsheet formulas.
- **Concurrency:** `LockService` prevents two simultaneous requests from overwriting each other.
- **Personal data:** the sheet holds names and emails — share it only with staff who need it, and delete rows that are no longer needed.

## Limits

- Apps Script `MailApp` daily quota (lower for free Gmail accounts than for Google Workspace); the script checks remaining quota before sending.
- Apps Script executions are limited to 6 minutes; batch reads/writes keep the reminder job well under that.

## Possible extensions

- Replace the webhook source with a Google Form trigger or a Telegram/Slack command.
- Send the reminder via Slack/Telegram instead of email.
- Add an error-notification workflow in n8n (Error Trigger → email the admin).
