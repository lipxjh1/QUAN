# Brief-QPAY — QuánPay
### Quét QR trả tiền số cho tiểu thương — phí gần 0, biên lai on-chain lưu vĩnh viễn
> **Stellar APAC Hackathon 2026** · Track: **Payments** · Mã dự án: `QPAY`
>
> Tài liệu này gồm 3 phần:
> **PHẦN 1** — Mô tả sản phẩm (dễ hiểu, cho người & giám khảo đọc)
> **PHẦN 2** — Brief kỹ thuật đầy đủ (spec để build MVP)
> **PHẦN 3** — Prompt cho Claude Code tự vận hành
>
> Claude Code chỉ cần đọc PHẦN 2 là đủ để build. PHẦN 1 để đội hiểu sản phẩm và làm slide/pitch.

---

# 📖 PHẦN 1 — MÔ TẢ SẢN PHẨM

## 1.1 Vấn đề (Problem)

Việt Nam có hàng triệu **tiểu thương** — quán ăn, tạp hoá, hàng chợ, xe cà phê. Cách họ nhận tiền hiện tại đều có điểm đau:

- **Tiền mặt:** không có sổ sách, cuối ngày đếm tay, dễ nhầm, không biết doanh thu thật, khó vay vốn vì không chứng minh được dòng tiền.
- **Chuyển khoản / QR ngân hàng:** phụ thuộc ngân hàng, có phí ẩn với đơn nhỏ, tiền về chậm/cắt theo lô, và với khách nước ngoài (du lịch) thì gần như bó tay.
- **Máy POS thẻ:** phí 1.5–3%/giao dịch, cần thiết bị, thủ tục — quá sức với quán nhỏ.

Nói ngắn: tiểu thương nhận tiền theo kiểu **không minh bạch, tốn phí, và không có "sổ" đáng tin**.

## 1.2 Giải pháp (Solution)

**QuánPay** cho tiểu thương một cách nhận tiền số **cực đơn giản: dán một mã QR**.

- Chủ quán tạo cửa hàng trong app, nhập số tiền cần thu → sinh **mã QR**.
- Khách **quét QR**, thấy tên quán + số tiền, bấm xác nhận → trả bằng **stablecoin** (tiền số giá cố định, 1 USDC ≈ 1 USD).
- Tiền về **thẳng ví chủ quán trong vài giây**, phí gần như **bằng 0**.
- Mỗi lần thanh toán tự sinh một **biên lai on-chain** — ghi vĩnh viễn, không sửa được, làm thành **sổ doanh thu minh bạch**.
- Cuối ngày chủ quán mở **dashboard** thấy doanh thu real-time, và **đổi ra tiền Việt (VND)** khi cần.

## 1.3 Cách hoạt động — kể như một câu chuyện

> Chị Hoa bán bún ở chợ. Một khách Tây tới ăn.

1. **Tạo mã:** Chị Hoa mở QuánPay, gõ **45.000₫** (≈ số USDC tương ứng) → màn hình hiện **QR**.
2. **Khách quét:** Khách mở ví trên điện thoại, quét QR → thấy **"Bún chị Hoa — 1.85 USDC"** → bấm **Trả**.
3. **Tiền về:** Trong vài giây, stablecoin về ví chị Hoa. Điện thoại chị **kêu "cạch" báo đã nhận**.
4. **Biên lai:** Giao dịch tự ghi thành **biên lai on-chain** — có mã tra cứu, không ai sửa được.
5. **Cuối ngày:** Chị mở dashboard: hôm nay bán **62 tô**, thu **2.8 triệu**. Cần tiền mặt thì bấm **"Đổi ra VND"**.

Chị Hoa giờ có **sổ doanh thu thật** — sau này còn dùng để chứng minh thu nhập mà vay vốn.

## 1.4 Vì sao chọn Stellar

Stellar hợp thanh toán tiểu thương ở điểm cốt lõi:
- **Phí gần 0** → nhận được cả đơn 10.000₫ mà không mất phí, khác hẳn POS thẻ.
- **Settle vài giây** → khách trả xong tiền về ngay, không giam vốn.
- Có sẵn **stablecoin (USDC)** để giữ giá ổn định + mạng **anchor** để đổi ra **VND** — đúng "payments + off-ramp".
- Giao dịch **on-chain bất biến** → biên lai không thể sửa, làm nền cho sổ sách minh bạch & tín dụng vi mô.

## 1.5 Tính bản địa & Composability (điểm cộng của cuộc thi)

- **Bản địa APAC:** đánh trúng kinh tế tiểu thương/chợ truyền thống của Việt Nam & Đông Nam Á — nơi tiền mặt vẫn thống trị và người bán thiếu công cụ tài chính.
- **Composability:** QuánPay **không xây lại từ đầu**, cắm vào:
  - **Stablecoin chuẩn** (USDC trên Stellar) làm phương tiện thanh toán.
  - **Ví Freighter** (và mọi ví Stellar) để khách ký giao dịch.
  - **Stellar Asset Contract (SAC)** để thao tác token trong contract.
  - **Chuẩn SEP-24 (anchor)** để off-ramp doanh thu ra VND.

---

# 🛠️ PHẦN 2 — BRIEF KỸ THUẬT (spec để build MVP)

> **Nguyên tắc:** tầm sinh viên, không over-engineer. **Phase 1 phải chạy end-to-end thật trên Testnet trước.** Phase 2 là phần "ăn điểm".
>
> ⚠️ **Bắt buộc:** verify docs Stellar mới nhất trước khi code — toolchain (stellar-cli, soroban-sdk, @stellar/stellar-sdk, freighter-api) đổi tên hàm/API liên tục. **KHÔNG dùng cú pháp cũ trong trí nhớ.** Chi tiết ở PHẦN 3.

## 2.1 Kiến trúc tổng thể

```
CHỦ QUÁN (merchant)                          KHÁCH (payer)
  │ register_merchant                          │ quét QR → mở trang trả tiền
  │ tạo QR động (nhập số tiền)                 │ Connect ví Freighter
  ▼                                            ▼ pay(merchant_id, order_id, amount)
┌──────────────────────────────────────────────────────────┐
│  QuánPay Soroban Contract (Rust + soroban-sdk)            │
│  • giữ danh bạ merchant                                   │
│  • nhận pay → transfer token cho merchant qua SAC        │
│  • ghi Receipt BẤT BIẾN + emit event                     │
└───────────────┬──────────────────────────────────────────┘
                │
        [USDC / test token]  ──►  ví chủ quán
                │
   Dashboard chủ quán (React): doanh thu real-time + danh sách biên lai
                │
   Off-ramp: mock/real SEP-24 anchor → VND
```

**Ý tưởng cốt lõi:** một contract vừa là **cổng thanh toán** vừa là **sổ biên lai**. Khách gọi `pay`, contract chuyển token cho merchant **và** ghi một `Receipt` không sửa được. Dashboard đọc receipts để dựng sổ doanh thu.

## 2.2 Smart Contract (Soroban / Rust)

### Data model

```rust
struct Merchant {
    id: u64,
    owner: Address,      // ví chủ quán (tiền về đây)
    name: String,        // "Bún chị Hoa"
    token: Address,      // token nhận (USDC/test token SAC)
    created_at: u64,
}

struct Receipt {
    id: u64,
    merchant_id: u64,
    order_id: String,    // mã đơn do merchant sinh (chống trùng)
    payer: Address,      // ví khách
    amount: i128,
    timestamp: u64,      // ledger time — biên lai bất biến
}
```

Lưu trữ: `persistent` storage; counter `next_merchant_id`, `next_receipt_id`; map id→Merchant, id→Receipt; và một list `receipt_ids` theo `merchant_id` để tra cứu.

### Contract interface (functions)

| Function | Ai gọi | Mô tả |
|---|---|---|
| `register_merchant(owner, name, token) -> u64` | Chủ quán | `require_auth(owner)`. Tạo Merchant, trả `merchant_id`. |
| `pay(merchant_id, order_id, amount, payer)` | Khách | `require_auth(payer)`. Kiểm tra merchant tồn tại & `order_id` chưa dùng (chống double-charge). `token.transfer(payer, merchant.owner, amount)`. Ghi Receipt bất biến, tăng doanh thu, **emit event `paid`**. |
| `get_merchant(merchant_id) -> Merchant` | Ai cũng | Cho trang thanh toán hiển thị tên quán. |
| `get_receipt(receipt_id) -> Receipt` | Ai cũng | Tra cứu 1 biên lai. |
| `get_merchant_receipts(merchant_id) -> Vec<u64>` | Chủ quán | Dựng dashboard doanh thu. |
| `get_merchant_total(merchant_id) -> i128` | Chủ quán | Tổng doanh thu (tính sẵn cho nhanh). |

**Quy tắc quan trọng:**
- `order_id` **duy nhất per merchant** → chặn trả trùng / replay.
- Receipt **chỉ ghi, không sửa/xoá** → tính bất biến là điểm bán hàng chính.
- `register_merchant` & `pay` bắt buộc `require_auth` đúng chủ thể.
- **Emit event** khi `pay` để frontend cập nhật real-time (dashboard "cạch" báo tiền về).

### Test (bắt buộc pass trước Phase 2)

1. `register_merchant` → merchant lưu đúng, trả id.
2. `pay` hợp lệ → token rời ví payer sang owner, Receipt ghi đúng, total tăng, event phát ra.
3. `pay` với `order_id` **trùng** → panic (chống double-charge).
4. `pay` merchant không tồn tại → panic.
5. `get_merchant_receipts` / `get_merchant_total` trả đúng sau nhiều lần pay.

## 2.3 Frontend (React + Vite)

### Hai vai, một web app

**A. Chủ quán (Merchant)**
| Màn hình | Nội dung |
|---|---|
| **Tạo/vào quán** | Connect Freighter → `register_merchant` (hoặc chọn quán đã có). Lưu `merchant_id`. |
| **Bàn thu tiền (POS)** | Nhập số tiền (₫ → quy đổi ra token, hiển thị cả hai) → sinh `order_id` → hiện **QR** chứa link `?m=<merchant_id>&o=<order_id>&amt=<amount>`. Chờ khách trả. |
| **Dashboard** | Đọc `get_merchant_receipts` + lắng nghe event → **doanh thu hôm nay, số đơn, danh sách biên lai** real-time. Nút **"Đổi ra VND"** (off-ramp). |

**B. Khách (Payer)** — mở từ QR
| Màn hình | Nội dung |
|---|---|
| **Trang trả tiền** | Đọc query → `get_merchant` hiển thị **tên quán + số tiền**. Connect Freighter → bấm **Trả** → gọi `pay(...)`. |
| **Trả thành công** | "Đã trả 1.85 USDC cho Bún chị Hoa 🎉" + link **biên lai** tra cứu được (`get_receipt`). |

### Tương tác chain
- Ví: `@stellar/freighter-api` (connect, getPublicKey, signTransaction).
- Build & submit tx qua `@stellar/stellar-sdk` tới **Testnet**.
- Real-time: lắng nghe contract **event `paid`** (qua RPC getEvents/polling) để dashboard tự cập nhật.
- Quy đổi ₫ ↔ token: MVP dùng **tỷ giá cấu hình cứng** (ghi rõ "demo rate"), Phase 2 mới lấy tỷ giá thật.
- Ví mới chưa có XLM → hướng dẫn fund qua **Friendbot**.

## 2.4 Tech stack

- **Contract:** Rust + `soroban-sdk`, build & deploy bằng `stellar-cli` (verify tên lệnh mới nhất).
- **Frontend:** React 19 + Vite + TypeScript + TailwindCSS; `@stellar/stellar-sdk`, `@stellar/freighter-api`; thư viện QR (VD `qrcode`), state đơn giản. Chạy `npm` hoặc `bun` — chọn cái ổn định.
- **Token test:** USDC Testnet nếu lấy được; nếu không, **tự deploy test token qua SAC** rồi mint cho keypair test. Ghi rõ token dùng gì.
- **Network:** Stellar **Testnet** (Friendbot fund).

## 2.5 Definition of Done (MVP đạt điều kiện thi)

**Phase 1 — BẮT BUỘC (mức "đạt"):**
- [ ] Contract compile, **deploy Testnet**, có `CONTRACT_ID` trong README + config FE.
- [ ] Unit test contract **pass hết** (5 case ở 2.2).
- [ ] Script mô phỏng full flow (keypair merchant + payer → Friendbot fund → token → register → pay) chạy thật, **tiền về đúng ví merchant, receipt ghi đúng**.
- [ ] Frontend chạy end-to-end: chủ quán **nhập tiền → sinh QR**; khách **mở link QR → Connect Freighter → Trả** → transaction thật lên Testnet; **dashboard chủ quán cập nhật doanh thu + biên lai**.
- [ ] README chuẩn: problem/solution, `CONTRACT_ID`, `TOKEN_ID`, lệnh chạy, **demo script từng bước**.

**Phase 2 — ĂN ĐIỂM:**
- [ ] Off-ramp SEP-24 ra VND (thật nếu có anchor testnet, không thì mock UI rõ ràng).
- [ ] Biên lai đẹp có QR tra cứu (trang public xem 1 biên lai) + xuất PDF.
- [ ] Thống kê theo ngày/tuần (biểu đồ doanh thu).
- [ ] QR tĩnh (khách tự nhập số tiền) cho quán để bàn cố định.
- [ ] Thông báo real-time "cạch" khi có tiền về (âm thanh + toast).

## 2.6 Demo script (để pitch — quan trọng nhất khi chấm)

1. Mở FE vai **Chủ quán**, Connect Freighter A → tạo quán "Bún chị Hoa".
2. Nhập **45.000₫** → hiện QR.
3. Mở link QR ở tab ẩn danh (vai **Khách**, Freighter B) → thấy "Bún chị Hoa — 1.85 USDC" → bấm **Trả** → tx lên Testnet.
4. Quay lại tab Chủ quán → **dashboard tự cập nhật**: +1 đơn, doanh thu tăng, biên lai mới hiện ra.
5. Bấm vào biên lai → mở trang tra cứu on-chain (bất biến).
6. Bấm **"Đổi ra VND"** → show luồng off-ramp.
7. (Tuỳ chọn) Thử trả lại cùng `order_id` → báo lỗi (chống trả trùng).

---

# 🤖 PHẦN 3 — PROMPT CHO CLAUDE CODE (paste nguyên văn)

> Đặt file `Brief-QPAY.md` này vào thư mục dự án rỗng, mở Claude Code trong thư mục đó, rồi paste đúng đoạn dưới đây. Không cần nói gì thêm.

```
Đọc file Brief-QPAY.md trong thư mục này — đó là spec đầy đủ của dự án QuánPay (Stellar APAC
Hackathon, track Payments). Nhiệm vụ: build hoàn chỉnh MVP từ A→Z, TỰ CHỦ HOÀN TOÀN, cày tới khi
đạt Definition of Done (mục 2.5) trong brief. KHÔNG hỏi lại tao bất cứ điều gì.

QUY TẮC BẮT BUỘC:

1. TỰ QUYẾT MỌI THỨ. Gặp lựa chọn mơ hồ → chọn phương án đơn giản/an toàn/dễ demo nhất, ghi lý do
   vào DECISIONS.md, làm tiếp. KHÔNG dừng chờ tao xác nhận.

2. VERIFY DOCS TRƯỚC KHI CODE (cực quan trọng — toolchain Stellar đổi liên tục, ĐỪNG tin trí nhớ).
   Trước khi viết dòng code nào, tra tài liệu mới nhất tại developers.stellar.org và crate/npm
   registry cho: stellar-cli (tên lệnh init/build/deploy/invoke hiện tại), soroban-sdk (version +
   cú pháp storage/auth/token client/events mới nhất), @stellar/stellar-sdk (build tx + đọc
   events), và @stellar/freighter-api. Ghi version thật đã dùng vào README. Nếu một API tao mô tả
   trong brief khác docs mới → LÀM THEO DOCS, ghi chú vào DECISIONS.md.

3. THỨ TỰ THI CÔNG:
   a. Contract trước: register_merchant / pay / get_merchant / get_receipt / get_merchant_receipts
      / get_merchant_total theo mục 2.2. Nhớ EMIT EVENT khi pay và chống order_id trùng.
   b. Viết unit test 5 case ở 2.2, chạy tới khi PASS HẾT.
   c. Deploy Testnet, lấy CONTRACT_ID. Token test: thử USDC testnet; nếu vướng thì tự deploy test
      token qua Stellar Asset Contract và mint cho keypair test.
   d. Viết script mô phỏng full flow (merchant + payer keypair → Friendbot → token → register →
      pay), xác nhận tiền về đúng ví merchant và receipt/total đúng, end-to-end trên Testnet.
   e. Frontend: build Phase 1 ở 2.3 — vai Chủ quán (tạo quán, bàn thu tiền sinh QR động, dashboard
      real-time) và vai Khách (mở link QR → Connect Freighter → Trả). Dashboard phải cập nhật qua
      contract event (getEvents/polling). Test kỹ quy đổi ₫↔token dùng tỷ giá cấu hình cứng (ghi rõ
      demo rate).
   f. CHỈ sang Phase 2 (off-ramp SEP-24/mock, biên lai PDF+QR tra cứu, biểu đồ doanh thu, QR tĩnh,
      thông báo âm thanh) khi Phase 1 chạy end-to-end thật.

4. TỰ TEST TỰ SỬA. Lỗi thì tự debug tới khi pass. Đặc biệt kiểm tra: chống double-charge theo
   order_id, event đọc được ở frontend, auth đúng chủ thể, số tiền/decimals token đúng.

5. DEPLOY THẬT LÊN TESTNET. Lưu CONTRACT_ID (+ TOKEN_ID nếu tự deploy) vào README và config
   frontend (VD .env / config.ts). Frontend phải trỏ đúng contract đã deploy.

6. GIT: init repo, commit theo mốc (contract done → tests pass → deploy done → e2e script pass →
   FE done → phase 2). Viết README theo Template README của hackathon: Problem, Solution, How it
   works on Stellar, Demo, Run locally, Deployment (Network/CONTRACT_ID/TOKEN_ID), Team, License MIT.

7. BLOCKER thật sự không tự giải được (VD anchor SEP-24 testnet không tồn tại) → ghi BLOCKERS.md,
   MOCK phần đó rõ ràng trong UI, làm tiếp phần khác. ĐỪNG dừng cả pipeline vì một mảnh.

8. ƯU TIÊN: working demo > code hoàn hảo. Không over-engineer, không làm ngoài scope brief. Mục
   tiêu tối thượng là mục 2.5 Definition of Done + demo script 2.6 chạy được để đem đi thi.

KHI XONG để lại STATUS.md ghi: đã tới Phase mấy, CONTRACT_ID/TOKEN_ID, lệnh chạy frontend, demo
script từng bước (khớp mục 2.6), test nào pass, phần nào mock/chưa làm + lý do.

Bắt đầu luôn. Verify docs, rồi cày tới khi xong.
```

---

## 📎 Ghi chú vận hành (cho đội, không phải cho Claude Code)

- **Cài Claude Code** trước: search "Claude Code install" tại docs.claude.com.
- Chuẩn bị sẵn: **Rust + cargo**, **Node/npm hoặc Bun**, và **extension ví Freighter** (cần 2 tài khoản test: 1 chủ quán, 1 khách — để demo).
- Sau khi Claude Code chạy xong, đọc **STATUS.md** để biết MVP tới đâu, rồi làm nốt **Slide (8 slide)** + **bộ 5 Q&A**.
- Điểm nhấn khi pitch: **phí gần 0 cho tiểu thương + biên lai on-chain bất biến làm sổ minh bạch + off-ramp ra VND** — và nhấn **composability** (USDC, Freighter, SAC, SEP-24 anchor). Câu chuyện "chị Hoa bán bún có sổ doanh thu thật để vay vốn" rất dễ ăn điểm impact.
```
