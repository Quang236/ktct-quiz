"""Textbook sections and question-specific decisions from the last review."""

import re

TEXTBOOK = 'Giáo trình Kinh tế chính trị Mác – Lênin (2021)'

SECTIONS = {
    1: (
        ('trừu tượng|phương pháp.*nghiên cứu', 'II.2, Phương pháp nghiên cứu'),
        ('chức năng|phương pháp luận', 'III, Chức năng của kinh tế chính trị Mác – Lênin'),
        ('đối tượng nghiên cứu|quy luật kinh tế|lực lượng sản xuất|chính sách kinh tế', 'II.1, Đối tượng và mục đích nghiên cứu'),
        ('', 'I, Khái quát sự hình thành và phát triển'),
    ),
    2: (
        ('tiền tệ|vật ngang giá|chức năng.*tiền|hình thái giá trị|cất trữ', 'I.3, Tiền tệ'),
        ('dịch vụ là|đặc điểm.*dịch vụ|thương hiệu|quyền sử dụng đất', 'I, Dịch vụ và một số hàng hóa đặc biệt'),
        ('trung gian|chủ thể.*thị trường|người tiêu dùng|vai trò.*nhà nước', 'III, Vai trò của các chủ thể tham gia thị trường'),
        ('quy luật giá trị|cung.*cầu|lưu thông tiền|quy luật cạnh tranh|giá cả thị trường', 'II, Các quy luật chủ yếu của nền kinh tế thị trường'),
        ('điều kiện.*sản xuất hàng hóa|sản xuất hàng hóa.*ra đời|tách biệt|phân công lao động xã hội|mục đích.*sản xuất|tự cấp', 'I.1, Sản xuất hàng hóa'),
        ('giá trị|lao động cụ thể|lao động trừu tượng|cường độ|năng suất|lao động giản đơn', 'I.2, Hàng hóa, tính hai mặt của lao động và lượng giá trị'),
        ('thị trường|cạnh tranh', 'II, Thị trường và nền kinh tế thị trường'),
        ('', 'I, Lý luận của C. Mác về sản xuất hàng hóa và hàng hóa'),
    ),
    3: (
        ('địa tô|chênh lệch.*đất', 'III, Địa tô tư bản chủ nghĩa'),
        ('lợi tức|cho vay|tư bản giả|cổ phiếu|trái phiếu', 'III, Lợi tức và tư bản cho vay'),
        ('thương mại|thương nghiệp', 'III, Lợi nhuận thương nghiệp'),
        ('lợi nhuận|giá cả sản xuất|chi phí sản xuất|cạnh tranh.*ngành', 'III, Các hình thức biểu hiện của giá trị thặng dư'),
        ('tích lũy|tích tụ|tập trung|cấu tạo hữu cơ|tái sản xuất mở rộng', 'II, Tích lũy tư bản và các hệ quả'),
        ('tỷ suất giá trị thặng dư|tỉ suất giá trị thặng dư|khối lượng giá trị thặng dư', 'I.2, Tỷ suất và khối lượng giá trị thặng dư'),
        ('tuyệt đối|tương đối|siêu ngạch', 'I.3, Các phương pháp sản xuất giá trị thặng dư'),
        ('tuần hoàn|chu chuyển|cố định|lưu động|hao mòn|khấu hao', 'I.1, Tuần hoàn và chu chuyển của tư bản'),
        ('tiền công|tiền lương', 'I.1, Tiền công'),
        ('bất biến|khả biến|tất yếu|lao động thặng dư', 'I.1, Quá trình sản xuất giá trị thặng dư, tư bản bất biến và khả biến'),
        ('sức lao động', 'I.1, Hàng hóa sức lao động'),
        ('công thức chung|lưu thông|t - h - t', 'I.1, Công thức chung của tư bản'),
        ('', 'I, Lý luận của C. Mác về giá trị thặng dư'),
    ),
    4: (
        ('độc quyền nhà nước|nhà nước.*tư sản|nhân sự|sở hữu nhà nước|điều tiết', 'II.2, Đặc điểm kinh tế của độc quyền nhà nước'),
        ('phân chia thế giới|xuất khẩu tư bản|tư bản tài chính|tập đoàn|liên kết|các ten|xanh.*ca|tờ rớt|công.*x.*om|conglomer|chế độ tham dự|đầu sỏ|ngân hàng', 'II.1, Các đặc điểm kinh tế của độc quyền'),
        ('giá cả độc quyền|lợi nhuận độc quyền|tác động.*độc quyền|quy luật.*độc quyền', 'I, Cạnh tranh ở cấp độ độc quyền'),
        ('cạnh tranh|ra đời|hình thành|nguyên nhân|tập trung sản xuất', 'I, Cạnh tranh, nguyên nhân hình thành và quan hệ với độc quyền'),
        ('', 'II–III, Đặc điểm và biểu hiện của độc quyền và độc quyền nhà nước'),
    ),
    5: (
        ('lợi ích', 'III, Quan hệ lợi ích kinh tế và bảo đảm hài hòa lợi ích'),
        ('thể chế|hoàn thiện', 'II, Hoàn thiện thể chế kinh tế thị trường định hướng xã hội chủ nghĩa'),
        ('sở hữu|thành phần kinh tế|phân phối|chủ đạo|công bằng|an sinh|quản lý', 'I.3, Đặc trưng của kinh tế thị trường định hướng xã hội chủ nghĩa ở Việt Nam'),
        ('tất yếu|cần thiết|phù hợp', 'I.2, Tính tất yếu khách quan của phát triển kinh tế thị trường định hướng xã hội chủ nghĩa'),
        ('', 'I, Khái niệm và đặc trưng của kinh tế thị trường định hướng xã hội chủ nghĩa ở Việt Nam'),
    ),
    6: (
        ('hội nhập|kinh tế đối ngoại|wto|asean|toàn cầu hóa|độc lập.*tự chủ', 'II, Hội nhập kinh tế quốc tế của Việt Nam'),
        ('cách mạng công nghiệp|hơi nước|điện năng|kỹ thuật số|cách mạng số|4.0', 'I.1, Cách mạng công nghiệp và các mô hình công nghiệp hóa'),
        ('mô hình|liên xô|cổ điển', 'I.1, Các mô hình công nghiệp hóa tiêu biểu'),
        ('cơ cấu|kinh tế tri thức|thích ứng', 'I.2, Công nghiệp hóa, hiện đại hóa của Việt Nam'),
        ('', 'I, Công nghiệp hóa, hiện đại hóa ở Việt Nam'),
    ),
}


def textbook_reference(question, normalize):
    stem = normalize(question['text'])
    note = normalize(question['explanation'] or '')
    sections = SECTIONS[question['chapter']]
    for term, title in sections[:-1]:
        if re.search(term, stem):
            break
    else:
        title = next(title for term, title in sections if re.search(term, note))
    return f"{TEXTBOOK}, Chương {question['chapter']}, mục {title}"
