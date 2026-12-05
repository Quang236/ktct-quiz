# KTCT Quiz

Mở [localhost:5173](http://localhost:5173/) khi máy chủ Vite đang chạy.

```sh
npm ci
npm run dev -- --host localhost --port 5173 --strictPort
npm run build
```

Tiến độ và ngân hàng câu sai được lưu trong trình duyệt. Điểm tính trên tổng số câu trong đề. Tỷ lệ chính xác tính trên các câu đã trả lời.

## Ngân hàng câu hỏi

Mục **Tra cứu câu hỏi** có toàn bộ câu đã gộp trùng, với bộ lọc theo chương, trạng thái và ô tìm theo nội dung hoặc mã câu. Mở một câu để xem lời giải, căn cứ hoặc lý do cần xác minh.

- `src/data/questions.json` chứa câu hợp lệ, đáp án, giải thích và thông tin tài liệu, trang PDF, số câu gốc. Nhãn dưới lời giải cho biết đáp án theo nguồn, do AI suy luận hoặc đã qua vòng đối chiếu. Nếu khóa gốc khác đáp án đã đối chiếu, website hiển thị cả chữ cái trong khóa gốc và tài liệu tham chiếu.
- `materials-review.json` chứa câu chờ xác minh cùng lý do và đáp án gốc nếu xác định được. Bài luyện tập và đề thi lấy câu từ ngân hàng hợp lệ.
- `src/data/status.json` ghi số lượng trích xuất, câu trùng, câu chờ xác minh và phân bố theo chương.

Bảng đáp án và các phương án được gạch chân trong PDF là căn cứ ghi đáp án nguồn. Các câu từng dùng đáp án suy luận đã được rà lại và ghi kết luận theo từng câu. Ngân hàng ưu tiên chương ghi trong PDF 840 câu, kể cả khi câu được gộp với bản từ nguồn khác. PDF 689 câu và PDF 700 câu đánh số liên tục và không ghi chương. Các câu chỉ có trong hai PDF này được xếp theo chủ đề và nhóm câu liền kề, đối chiếu với sáu chương của giáo trình. Các điều chỉnh sau rà soát được lưu trong `scripts/chapter-review.tsv`. Một số lời giải dùng chung cho các câu cùng kiểm tra một khái niệm. Khi xem lời giải ở chế độ luyện tập, kết quả hoặc tra cứu, phần giải thích liệt kê từng phương án còn lại. Các ghi chú riêng và định nghĩa dùng để đối chiếu được lưu trong `src/data/option-feedback.json`. Các câu chưa có ghi chú riêng dùng lời giải hiện có để chỉ ra điểm khác với phương án được chọn.

Có thể tái tạo và kiểm tra dữ liệu bằng Python với gói `pdfplumber`.

```sh
python3 scripts/extract.py
python3 scripts/build_bank.py
python3 scripts/check_bank.py
```

Tài liệu đối chiếu gồm [giáo trình của Bộ GD&ĐT](https://www.nxbctqg.org.vn/giao-trinh-kinh-te-chinh-tri-mac-lenin-danh-cho-bac-dai-hoc-he-khong-chuyen-ly-luan-chinh-tri-.html), [phương pháp HDI của UNDP](https://hdr.undp.org/data-center/human-development-index), [các mốc ASEAN](https://asean.org/asean-milestone/), [hồ sơ Việt Nam gia nhập WTO](https://www.wto.org/english/thewto_e/acc_e/a1_vietnam_e.htm) và [lịch sử Internet của Internet Society](https://www.internetsociety.org/internet/history-internet/brief-history-internet/).


Vòng rà soát toàn bộ bổ sung mục giáo trình liên quan cho từng câu theo đề mục và lưu các quyết định chi tiết tại `scripts/final-review.tsv`. Vòng rà soát đáp án suy luận ghi căn cứ và lý do theo từng số câu trong `scripts/review-435.tsv`. Các câu có đề hoặc phương án chưa đủ rõ được chuyển sang danh sách xác minh. Nếu một bài đã lưu chứa câu chuyển khỏi ngân hàng, website giữ các câu, lựa chọn và dấu xem lại còn hợp lệ. Đề tổng hợp mới vẫn tạo đủ 40 câu.

Bộ 700 câu được đối chiếu với ngân hàng trước khi ghép nguồn. 666 câu đầu có bản tương ứng cùng số trong PDF 689 câu. Các nhóm trùng và các điều chỉnh khác được ghi tại `scripts/aliases-700.tsv` và `scripts/review-700.tsv`. Có thể tra cứu theo mã như `700-287` kể cả khi website hiển thị bản đại diện mang mã khác. Mục **Nguồn câu hỏi** hiển thị khóa từng PDF theo thứ tự phương án riêng.

Một số câu dùng thêm nguồn gốc ngoài giáo trình, như [Tư bản, Quyển I](https://www.marxists.org/archive/marx/works/1867-c1/index-l.htm), [các khâu sản xuất, phân phối, trao đổi và tiêu dùng](https://www.marxists.org/archive/marx/works/1859/critique-pol-economy/appx1.htm), [Nhà nước và cách mạng, Chương V](https://www.marxists.org/archive/lenin/works/1917/staterev/ch05.htm) và [tác phẩm năm 1918 của V.I. Lênin về thời kỳ quá độ](https://www.marxists.org/archive/lenin/works/1918/may/09.htm).
