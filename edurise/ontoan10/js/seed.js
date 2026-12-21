/* ===================== js/seed.js ===================== */
// Bộ bài mẫu – nạp lần đầu khi trình duyệt chưa có dữ liệu.
// DANG_MAC_DINH liệt kê dạng bài. load() dùng SEED_PROBLEMS khi tạo kho bài cục bộ lần đầu.
window.DANG_MAC_DINH = [
  'Rút gọn biểu thức chứa căn',
  'Hệ phương trình bậc nhất hai ẩn',
  'Hàm số y = ax² và đường thẳng',
  'Hệ thức Vi-ét',
  'Giải bài toán bằng cách lập phương trình',
  'Đường tròn',
  'Tứ giác nội tiếp',
  'GTLN – GTNN, bất đẳng thức'
];

window.SEED_CONTESTS = [
  { id: 'C001', ten: 'Thi thử Toán vào 10 – Tuần 4', phut: 15, pids: ['T003', 'T004', 'T007', 'T009', 'T010', 'T012'] }
];

window.SEED_PROBLEMS = [
  {
    id: 'T001', tieu_de: 'Rút gọn tổng ba căn', dang: 'Rút gọn biểu thức chứa căn', do_kho: 1, loai: 'dien_so',
    de: 'Tính giá trị của biểu thức\n$$A = \\sqrt{12} + \\sqrt{27} - \\sqrt{48}.$$',
    dap_an: 'sqrt(3)',
    goi_y: 'Đưa thừa số ra ngoài dấu căn: $\\sqrt{12} = 2\\sqrt{3}$.',
    loi_giai: '$A = 2\\sqrt{3} + 3\\sqrt{3} - 4\\sqrt{3} = \\sqrt{3}$.'
  },
  {
    id: 'T002', tieu_de: 'Trục căn thức ở mẫu', dang: 'Rút gọn biểu thức chứa căn', do_kho: 2, loai: 'dien_so',
    de: 'Rút gọn biểu thức\n$$B = \\dfrac{1}{\\sqrt{3} - \\sqrt{2}} - \\sqrt{3}.$$',
    dap_an: 'sqrt(2)',
    goi_y: 'Nhân cả tử và mẫu với biểu thức liên hợp $\\sqrt{3} + \\sqrt{2}$.',
    loi_giai: '$\\dfrac{1}{\\sqrt{3} - \\sqrt{2}} = \\dfrac{\\sqrt{3} + \\sqrt{2}}{3 - 2} = \\sqrt{3} + \\sqrt{2}$.\n\nVậy $B = \\sqrt{3} + \\sqrt{2} - \\sqrt{3} = \\sqrt{2}$.'
  },
  {
    id: 'T003', tieu_de: 'Điều kiện xác định của căn', dang: 'Rút gọn biểu thức chứa căn', do_kho: 1, loai: 'trac_nghiem',
    de: 'Biểu thức $\\sqrt{2x - 6}$ xác định khi và chỉ khi',
    lua_chon: ['$x \\ge 3$', '$x > 3$', '$x \\le 3$', '$x \\ge -3$'],
    dap_an: 0,
    goi_y: 'Biểu thức dưới dấu căn phải không âm.',
    loi_giai: '$2x - 6 \\ge 0 \\iff x \\ge 3$.'
  },
  {
    id: 'T004', tieu_de: 'Giải hệ phương trình', dang: 'Hệ phương trình bậc nhất hai ẩn', do_kho: 1, loai: 'trac_nghiem',
    de: 'Nghiệm $(x; y)$ của hệ phương trình\n$$\\begin{cases} 2x + y = 7 \\\\ x - y = 2 \\end{cases}$$\nlà',
    lua_chon: ['$(1; 3)$', '$(3; 1)$', '$(2; 3)$', '$(3; -1)$'],
    dap_an: 1,
    goi_y: 'Cộng vế theo vế hai phương trình để khử $y$.',
    loi_giai: 'Cộng hai phương trình: $3x = 9 \\Rightarrow x = 3$, suy ra $y = x - 2 = 1$.'
  },
  {
    id: 'T005', tieu_de: 'Parabol đi qua một điểm', dang: 'Hàm số y = ax² và đường thẳng', do_kho: 1, loai: 'dien_so',
    de: 'Biết đồ thị hàm số $y = ax^2$ đi qua điểm $A(2; 8)$. Tìm $a$.',
    dap_an: '2',
    goi_y: 'Thay tọa độ của $A$ vào công thức hàm số.',
    loi_giai: '$8 = a \\cdot 2^2 \\Rightarrow a = 2$.'
  },
  {
    id: 'T006', tieu_de: 'Giao điểm parabol và đường thẳng', dang: 'Hàm số y = ax² và đường thẳng', do_kho: 2, loai: 'dien_so',
    de: 'Tìm hoành độ các giao điểm của parabol $(P): y = x^2$ và đường thẳng $(d): y = x + 2$.\n\nNhập các hoành độ, cách nhau bởi dấu **;**',
    dap_an: '-1; 2',
    goi_y: 'Lập phương trình hoành độ giao điểm $x^2 = x + 2$.',
    loi_giai: '$x^2 - x - 2 = 0 \\iff (x + 1)(x - 2) = 0 \\iff x = -1$ hoặc $x = 2$.'
  },
  {
    id: 'T007', tieu_de: 'Tổng bình phương hai nghiệm', dang: 'Hệ thức Vi-ét', do_kho: 1, loai: 'dien_so',
    de: 'Phương trình $x^2 - 7x + 10 = 0$ có hai nghiệm $x_1, x_2$. Tính $x_1^2 + x_2^2$.',
    dap_an: '29',
    goi_y: '$x_1^2 + x_2^2 = (x_1 + x_2)^2 - 2x_1x_2$.',
    loi_giai: 'Theo Vi-ét: $x_1 + x_2 = 7$, $x_1x_2 = 10$.\n\n$x_1^2 + x_2^2 = 7^2 - 2 \\cdot 10 = 29$.'
  },
  {
    id: 'T008', tieu_de: 'Vi-ét có tham số', dang: 'Hệ thức Vi-ét', do_kho: 3, loai: 'dien_so',
    de: 'Cho phương trình $x^2 - 2(m + 1)x + m^2 + 3 = 0$ ($m$ là tham số).\n\nTìm $m$ để phương trình có hai nghiệm $x_1, x_2$ thỏa mãn $x_1^2 + x_2^2 = 22$.',
    dap_an: '2',
    goi_y: 'Đừng quên điều kiện để phương trình có nghiệm: $\\Delta\' \\ge 0$.',
    loi_giai: '$\\Delta\' = (m + 1)^2 - (m^2 + 3) = 2m - 2 \\ge 0 \\iff m \\ge 1$.\n\nTheo Vi-ét: $x_1 + x_2 = 2(m + 1)$, $x_1x_2 = m^2 + 3$.\n\n$x_1^2 + x_2^2 = 4(m + 1)^2 - 2(m^2 + 3) = 2m^2 + 8m - 2 = 22$\n$\\iff m^2 + 4m - 12 = 0 \\iff m = 2$ hoặc $m = -6$.\n\nĐối chiếu $m \\ge 1$: $m = 2$.'
  },
  {
    id: 'T009', tieu_de: 'Vi-ét – chọn giá trị tham số', dang: 'Hệ thức Vi-ét', do_kho: 2, loai: 'trac_nghiem',
    de: 'Cho phương trình $x^2 - 5x + m = 0$. Tìm $m$ để phương trình có hai nghiệm $x_1, x_2$ thỏa mãn $x_1^2 + x_2^2 = 13$.',
    lua_chon: ['$m = -6$', '$m = 12$', '$m = 6$', '$m = 6{,}5$'],
    dap_an: 2,
    goi_y: 'Biến đổi $x_1^2 + x_2^2$ theo tổng và tích hai nghiệm.',
    loi_giai: '$x_1^2 + x_2^2 = 25 - 2m = 13 \\Rightarrow m = 6$.\n\nĐiều kiện $\\Delta = 25 - 4m \\ge 0 \\iff m \\le 6{,}25$: thỏa mãn.'
  },
  {
    id: 'T010', tieu_de: 'Mảnh vườn hình chữ nhật', dang: 'Giải bài toán bằng cách lập phương trình', do_kho: 2, loai: 'dien_so',
    de: 'Một mảnh vườn hình chữ nhật có chu vi $34$ m và diện tích $60\\ \\text{m}^2$. Tính chiều dài mảnh vườn (đơn vị: m).',
    dap_an: '12',
    goi_y: 'Gọi chiều dài là $x$ thì chiều rộng là $17 - x$.',
    loi_giai: '$x(17 - x) = 60 \\iff x^2 - 17x + 60 = 0 \\iff x = 12$ hoặc $x = 5$.\n\nChiều dài lớn hơn chiều rộng nên chiều dài là $12$ m.'
  },
  {
    id: 'T011', tieu_de: 'Khoảng cách từ tâm đến dây', dang: 'Đường tròn', do_kho: 1, loai: 'dien_so',
    de: 'Cho đường tròn $(O; 5\\ \\text{cm})$ và dây $AB = 8$ cm. Tính khoảng cách từ $O$ đến $AB$ (đơn vị: cm).',
    dap_an: '3',
    goi_y: 'Đường kính vuông góc với dây thì đi qua trung điểm của dây.',
    loi_giai: 'Gọi $H$ là trung điểm $AB$ thì $OH \\perp AB$, $AH = 4$.\n\n$OH = \\sqrt{5^2 - 4^2} = 3$ cm.'
  },
  {
    id: 'T012', tieu_de: 'Góc đối của tứ giác nội tiếp', dang: 'Tứ giác nội tiếp', do_kho: 1, loai: 'trac_nghiem',
    de: 'Tứ giác $ABCD$ nội tiếp đường tròn và $\\widehat{A} = 70^\\circ$. Số đo góc $\\widehat{C}$ là',
    lua_chon: ['$70^\\circ$', '$110^\\circ$', '$90^\\circ$', '$20^\\circ$'],
    dap_an: 1,
    goi_y: 'Tổng hai góc đối của tứ giác nội tiếp bằng bao nhiêu?',
    loi_giai: '$\\widehat{A} + \\widehat{C} = 180^\\circ \\Rightarrow \\widehat{C} = 110^\\circ$.'
  },
  {
    id: 'T013', tieu_de: 'Giá trị nhỏ nhất của tam thức', dang: 'GTLN – GTNN, bất đẳng thức', do_kho: 2, loai: 'dien_so',
    de: 'Tìm giá trị nhỏ nhất của biểu thức $P = x^2 - 4x + 7$.',
    dap_an: '3',
    goi_y: 'Viết $P$ thành tổng của một bình phương và một hằng số.',
    loi_giai: '$P = (x - 2)^2 + 3 \\ge 3$, dấu bằng khi $x = 2$. Vậy $P_{\\min} = 3$.'
  },
  {
    id: 'T014', tieu_de: 'Số nghiệm của phương trình bậc hai', dang: 'Hệ thức Vi-ét', do_kho: 1, loai: 'dien_so',
    de: 'Phương trình $x^2 + 2x + 5 = 0$ có bao nhiêu nghiệm?',
    dap_an: '0',
    goi_y: 'Tính $\\Delta\'$.',
    loi_giai: '$\\Delta\' = 1 - 5 = -4 < 0$ nên phương trình vô nghiệm: có $0$ nghiệm.'
  }
];