import type { SubjectOption } from '../shared/types.ts';

export interface MiniQuizQuestion {
  id: string;
  subject: SubjectOption;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const THINKING_QUIZ_BANK: MiniQuizQuestion[] = [
  {
    id: 'q_math_1',
    subject: 'Toán',
    prompt: 'Khi gặp phương trình bậc hai ax² + bx + c = 0 (a ≠ 0), bước đầu tiên nên kiểm tra điều gì trước khi áp dụng công thức nghiệm?',
    options: [
      'Kiểm tra hệ số a + b + c hoặc tính biệt thức Δ = b² - 4ac',
      'Thay x = 100 vào thử ngay',
      'Chia cả hai vế cho x',
      'Bỏ qua hệ số c',
    ],
    correctIndex: 0,
    explanation: 'Kiểm tra nhẩm nghiệm đặc biệt (a+b+c=0 hoặc a-b+c=0) và tính Δ giúp chọn cách giải nhanh và chính xác nhất.',
  },
  {
    id: 'q_math_2',
    subject: 'Toán',
    prompt: 'Trong bài toán hình học chứng minh hai tam giác bằng nhau, nếu đã có 2 cặp cạnh bằng nhau, em cần tìm thêm yếu tố nào để dùng trường hợp c.g.c?',
    options: [
      'Góc bất kỳ của mỗi tam giác',
      'Góc xen giữa hai cặp cạnh đó bằng nhau',
      'Chu vi bằng nhau',
      'Đường cao bất kỳ',
    ],
    correctIndex: 1,
    explanation: 'Trường hợp cạnh-góc-cạnh (c.g.c) yêu cầu góc bằng nhau phải nằm xen giữa hai cạnh tương ứng.',
  },
  {
    id: 'q_phys_1',
    subject: 'Vật lý',
    prompt: 'Khi giải bài tập định luật Ôm (I = U / R), nếu giữ nguyên hiệu điện thế U và tăng điện trở R lên 2 lần thì cường độ dòng điện I thay đổi thế nào?',
    options: [
      'Tăng lên 2 lần',
      'Không đổi',
      'Giảm đi 2 lần',
      'Tăng lên 4 lần',
    ],
    correctIndex: 2,
    explanation: 'Cường độ dòng điện tỉ lệ nghịch với điện trở khi U không đổi, nên R tăng 2 lần thì I giảm 2 lần.',
  },
  {
    id: 'q_chem_1',
    subject: 'Hóa học',
    prompt: 'Trước khi tính số mol chất tham gia phản ứng theo phương trình hóa học, bước bắt buộc đầu tiên là gì?',
    options: [
      'Đo thể tích bình phản ứng',
      'Cân bằng phương trình hóa học đúng hệ số',
      'Cộng tất cả khối lượng mol lại',
      'Lấy kết quả chia cho 22,4',
    ],
    correctIndex: 1,
    explanation: 'Hệ số cân bằng xác định đúng tỉ lệ số mol giữa các chất phản ứng và sản phẩm.',
  },
  {
    id: 'q_lit_1',
    subject: 'Ngữ văn',
    prompt: 'Để viết đoạn văn nghị luận xã hội thuyết phục, sau khi nêu luận điểm chính em nên làm gì tiếp theo?',
    options: [
      'Kết thúc ngay đoạn văn',
      'Giải thích khái niệm, phân tích lý lẽ và đưa dẫn chứng tiêu biểu',
      'Chép lại đề bài hai lần',
      'Chỉ viết các câu hỏi tu từ',
    ],
    correctIndex: 1,
    explanation: 'Một đoạn nghị luận chặt chẽ cần kết hợp giải thích, phân tích lý lẽ và dẫn chứng cụ thể.',
  },
  {
    id: 'q_eng_1',
    subject: 'Tiếng Anh',
    prompt: 'Trong câu "If she studies hard, she ___ pass the exam", nên điền từ nào để đúng cấu trúc câu điều kiện loại 1?',
    options: [
      'would',
      'will',
      'had',
      'was',
    ],
    correctIndex: 1,
    explanation: 'Câu điều kiện loại 1 diễn tả khả năng có thật ở hiện tại/tương lai: If + S + V(s/es), S + will + V-inf.',
  },
  {
    id: 'q_cs_1',
    subject: 'Tin học',
    prompt: 'Khi thuật toán lặp vô tận không dừng, nguyên nhân phổ biến nhất cần kiểm tra là gì?',
    options: [
      'Màn hình bị tắt',
      'Điều kiện dừng vòng lặp không bao giờ đúng hoặc biến đếm không cập nhật',
      'Tên biến viết hoa',
      'Thiếu dấu chấm câu cuối chú thích',
    ],
    correctIndex: 1,
    explanation: 'Mọi vòng lặp cần biến điều kiện thay đổi tiến tới trạng thái dừng để tránh treo chương trình.',
  },
  {
    id: 'q_bio_1',
    subject: 'Sinh học',
    prompt: 'Trong quá trình quang hợp ở cây xanh, khí nào được cây hấp thụ làm nguyên liệu?',
    options: [
      'Khí Nitơ (N₂)',
      'Khí Cacbon đioxit (CO₂)',
      'Khí Hiđro (H₂)',
      'Khí Oxi (O₂)',
    ],
    correctIndex: 1,
    explanation: 'Cây xanh sử dụng CO₂ và nước dưới tác dụng của ánh sáng và chất diệp lục để tạo chất hữu cơ và giải phóng O₂.',
  },
];
