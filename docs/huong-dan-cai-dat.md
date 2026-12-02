# Hướng dẫn cài đặt chi tiết (tiếng Việt)

Thời gian làm khoảng 30–45 phút. Làm theo thứ tự từ trên xuống.

---

## Phần A: Google Sheet và Apps Script

1. Vào https://sheets.new để tạo Google Sheet mới, đặt tên `Task Intake`.
2. Chọn **Extensions → Apps Script**.
3. Xoá code mẫu, dán toàn bộ nội dung file `apps-script/Code.gs` vào, rồi bấm 💾 **Save**.
4. *(Tuỳ chọn)* Vào ⚙️ **Project Settings**, tick **Show "appsscript.json" manifest file in editor**, mở file `appsscript.json` và dán nội dung file cùng tên trong repo vào.
5. Vẫn ở ⚙️ **Project Settings**, kéo xuống mục **Script Properties → Add script property**:
   - Property: `SECRET_KEY`
   - Value: một chuỗi ngẫu nhiên dài. Có thể tạo bằng lệnh `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`
6. Quay lại Editor, chọn hàm `setup` trên thanh công cụ rồi bấm **Run**.
   - Google sẽ hỏi cấp quyền: chọn tài khoản → **Advanced → Go to ... (unsafe) → Allow**. Màn hình này hiện ra vì script là của chính bạn và chưa được Google xác minh, đây là chuyện bình thường.
   - Quay lại Sheet sẽ thấy tab `DanhSach` đã có sẵn dòng tiêu đề.
7. Chọn **Deploy → New deployment →** ⚙️ chọn **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Bấm **Deploy** và copy **Web app URL** (đuôi `/exec`).
8. Kiểm tra: dán URL vào trình duyệt, phải thấy `{"ok":true,"service":"task-intake"}`.

> ⚠️ Mỗi lần sửa `Code.gs`, bạn phải vào **Deploy → Manage deployments → ✏️ → Version: New version → Deploy** thì URL mới chạy code mới.

---

## Phần B: n8n

1. Chạy n8n bằng một trong hai cách:
   ```bash
   npx n8n
   # hoặc
   docker run -it --rm --name n8n -p 5678:5678 -v n8n_data:/home/node/.n8n docker.n8n.io/n8nio/n8n
   ```
2. Mở http://localhost:5678 và tạo tài khoản owner.
3. Chọn **Create Workflow → ⋯ (góc phải) → Import from File**, rồi chọn `n8n/workflow.json`.
4. Mở node **Save to Google Sheet (Apps Script)**:
   - **URL**: dán Web app URL ở bước A7
   - **JSON body**: thay `REPLACE_WITH_SECRET_KEY` bằng secret ở bước A5
5. Bấm **Save**.

---

## Phần C: Chạy thử

1. Trong n8n bấm **Test workflow**. Node Webhook sẽ chuyển sang chờ.
2. Mở terminal ở thư mục project và chạy:
   ```bash
   chmod +x test/test-requests.sh
   ./test/test-requests.sh
   ```
   Lưu ý: Test URL chỉ nhận **1 request mỗi lần bấm** "Test workflow". Để chạy cả 5 case một lượt, bạn bật **Active** cho workflow rồi chạy:
   ```bash
   WEBHOOK_URL=http://localhost:5678/webhook/cong-viec-moi ./test/test-requests.sh
   ```
3. Kết quả mong đợi:

   | Case | HTTP | Google Sheet |
   |---|---|---|
   | 1. Hợp lệ | 200 | Có thêm dòng `Hoa`, `hoa@example.com` |
   | 2–4. Thiếu hoặc sai dữ liệu | 400 | Không thay đổi |
   | 5. Thử chèn công thức | 200 | Tên hiện dạng chữ `'=HYPERLINK(...)`, không chạy thành công thức |

4. Bấm vào **Executions** trong n8n để xem dữ liệu đi qua từng node.

### Muốn test trước khi có Google?

```bash
SECRET_KEY=test-secret node test/mock-apps-script.js
```

Sau đó trong n8n đổi URL thành `http://localhost:3000/exec` (nếu chạy n8n bằng Docker thì dùng `http://host.docker.internal:3000/exec`) và secret thành `test-secret`.

---

## Phần D: Email nhắc việc tự động

1. Trong Apps Script, vào ⏰ **Triggers → + Add Trigger**:
   - Function: `guiEmailNhacViec`
   - Event source: **Time-driven** → **Day timer** → **8am to 9am**
2. Muốn thử ngay: mở Sheet, chọn menu **Tự động hoá → Gửi email nhắc việc**.

---

## Phần E: Đưa lên GitHub

```bash
cd n8n-apps-script-task-intake
git init
git add .
git status          # kiểm tra KHÔNG có .env, .clasp.json
grep -rn "script.google.com/macros/s/" n8n/ || echo "OK: không lộ URL thật"
git commit -m "Task intake automation: n8n webhook + Google Apps Script"
git branch -M main
git remote add origin https://github.com/<username>/n8n-apps-script-task-intake.git
git push -u origin main
```

**Trước khi push:**
- [ ] `n8n/workflow.json` vẫn còn placeholder, không có URL hay secret thật. Nếu bạn export lại từ n8n, phải xoá secret trước khi commit.
- [ ] Chụp 2–3 ảnh màn hình (workflow trong n8n, Google Sheet, một execution chạy thành công), lưu vào `docs/screenshots/` và chèn vào README.
- [ ] Sửa mục `[name / email]` trong `docs/user-guide.md`.

---

## Lỗi hay gặp

| Triệu chứng | Cách sửa |
|---|---|
| HTTP Request nhận về trang HTML | Kiểm tra Web App để quyền **Anyone** và URL có đuôi `/exec`, không phải `/dev` |
| Response 502 kèm `Unauthorized` | Secret trong n8n khác với Script Properties |
| Sửa code nhưng không thấy thay đổi | Chưa deploy **New version** |
| Gọi Test URL bị 404 | Chưa bấm **Test workflow**, hoặc mỗi lần bấm chỉ nhận 1 request |
| Docker n8n không gọi được mock | Dùng `host.docker.internal` thay cho `localhost` |
