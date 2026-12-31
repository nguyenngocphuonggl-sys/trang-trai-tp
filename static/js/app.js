// ============================================================================
// MAIN FRONTEND CONTROLLER v4.0 — TRANG TRẠI T&P (Mùa vụ 2027)
// - Khởi đầu sạch (0₫ Doanh thu & 0₫ Chi phí) để người dùng tự nhập từ đầu
// - Quản lý Danh mục động (Chi phí & Doanh thu) đồng bộ toàn hệ thống
// - Bỏ chữ "Riêng cho", chỉ để gọn tên cây (Cà phê, Hồ tiêu, Sầu riêng...)
// - Hỗ trợ chọn lịch Ngày/Tháng/Năm trực quan (color-scheme: dark + showPicker)
// - Hỗ trợ chọn đơn vị tính kg / yến / tạ / tấn & tách riêng ô Tươi / Nhân / Khô
// ============================================================================

import { Farm3DEngine } from '/static/js/farm3d.js?v=6.29.1';

function parseMoney(val) {
  const digits = String(val ?? '').replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
}

function formatMoneyDots(val) {
  const n = Math.round(parseMoney(val));
  return n === 0 && String(val ?? '').trim() === '' ? '' : new Intl.NumberFormat('vi-VN').format(n);
}

function setMoneyValue(el, num) {
  if (!el) return;
  el.value = new Intl.NumberFormat('vi-VN').format(Math.max(0, Math.round(Number(num || 0))));
}

function bindMoneyInputs() {
  document.querySelectorAll('[data-money-input]').forEach(inp => {
    if (inp.dataset.moneyBound) return;
    inp.dataset.moneyBound = '1';
    if (inp.value && inp.value.trim() !== '') {
      inp.value = formatMoneyDots(inp.value);
    }
    inp.addEventListener('input', () => {
      const raw = inp.value;
      const selEnd = inp.selectionStart ?? raw.length;
      const digitsBefore = raw.slice(0, selEnd).replace(/[^\d]/g, '').length;
      const digits = raw.replace(/[^\d]/g, '');
      const formatted = digits ? new Intl.NumberFormat('vi-VN').format(Number(digits)) : '';
      inp.value = formatted;
      // Giữ đúng vị trí con trỏ ngay sau chữ số người dùng vừa gõ
      let pos = 0;
      let count = 0;
      while (pos < formatted.length && count < digitsBefore) {
        if (/\d/.test(formatted[pos])) count++;
        pos++;
      }
      try { inp.setSelectionRange(pos, pos); } catch (_) {}
    });
  });
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const PIN_TREE_ICONS = {
  ORANGE: '🍊', MANGO: '🥭', AVOCADO: '🥑', JACKFRUIT: '🌿', DURIAN: '🌳',
  GUAVA: '🍈', COFFEE: '☕', PEPPER: '🌶️', ARECA: '🌴', OTHER: '🌱',
};

const ICON_GROUPS = [
  {
    id: 'water',
    short: '💧 Nước & Tưới',
    title: '💧 Nước • Ống tưới tiêu • Béc phun',
    keywords: 'nuoc tuoi ong bec bom mua ho ao gieng water pipe irrigation',
    icons: [
      { e: '💧', k: 'giọt nước tưới' }, { e: '🚿', k: 'vòi béc phun mưa' }, { e: '🚰', k: 'ống nước vòi khóa' },
      { e: '💦', k: 'tia nước phun' }, { e: '🌊', k: 'hồ ao suối nước' }, { e: '🌧️', k: 'mưa tưới' },
      { e: '☔', k: 'mùa mưa' }, { e: '🌦️', k: 'nắng mưa' }, { e: '🪣', k: 'xô nước' },
      { e: '🫧', k: 'bọt khí sục' }, { e: '🧊', k: 'lạnh mát' }, { e: '🥤', k: 'ống hút ống' },
      { e: '➰', k: 'cuộn dây ống PE' }, { e: '〰️', k: 'đường ống dẫn' }, { e: '🔗', k: 'khớp nối co tê' },
      { e: '⛲', k: 'béc tưới phun' }, { e: '🌀', k: 'máy bơm áp lực' }, { e: '🔄', k: 'tuần hoàn tưới' },
      { e: '🌡️', k: 'nhiệt độ ẩm' }, { e: '💨', k: 'áp suất gió' }, { e: '🧭', k: 'đồng hồ áp' },
      { e: '🕳️', k: 'giếng khoan hố ga' }, { e: '🛁', k: 'bể chứa nước' }, { e: '🛟', k: 'phao van tự ngắt' },
    ],
  },
  {
    id: 'energy',
    short: '⚡ Điện & Xăng',
    title: '⚡ Điện • Năng lượng • Nhiên liệu',
    keywords: 'dien xang dau gas pin den mat troi nang luong electric fuel oil',
    icons: [
      { e: '⚡', k: 'điện' }, { e: '🔌', k: 'ổ cắm phích điện' }, { e: '🔋', k: 'ắc quy pin' },
      { e: '🪫', k: 'hết pin yếu điện' }, { e: '💡', k: 'bóng đèn chiếu sáng' }, { e: '🔦', k: 'đèn pin soi vườn' },
      { e: '🕯️', k: 'nến sưởi' }, { e: '⛽', k: 'xăng dầu cây xăng' }, { e: '🛢️', k: 'phuy dầu nhớt' },
      { e: '🔥', k: 'đốt ga củi lửa' }, { e: '☀️', k: 'năng lượng mặt trời' }, { e: '🌤️', k: 'nắng nhẹ' },
      { e: '🌞', k: 'phơi nắng sấy' }, { e: '🌙', k: 'điện ban đêm' }, { e: '🎚️', k: 'biến tần điều áp' },
      { e: '🧲', k: 'cuộn từ máy phát' }, { e: '📡', k: 'cảm biến iot wifi' }, { e: '📶', k: 'tín hiệu mạng' },
      { e: '🧯', k: 'bình chữa cháy an toàn' }, { e: '🚨', k: 'cảnh báo sự cố' },
    ],
  },
  {
    id: 'chem',
    short: '🧪 Phân & Thuốc',
    title: '🧪 Phân bón • Thuốc BVTV • Cải tạo đất',
    keywords: 'phan bon thuoc tru sau bvtv huu co voi dat sinh hoc fertilizer pesticide',
    icons: [
      { e: '🧪', k: 'thuốc trừ sâu hóa chất' }, { e: '🧬', k: 'sinh học chế phẩm' }, { e: '🧴', k: 'chai thuốc phân nước' },
      { e: '💊', k: 'viên thuốc dinh dưỡng' }, { e: '🧫', k: 'vi sinh nấm đối kháng' }, { e: '🦠', k: 'vi khuẩn sâu bệnh' },
      { e: '🛡️', k: 'bảo vệ thực vật' }, { e: '⚠️', k: 'cảnh báo độc hại' }, { e: '☣️', k: 'hóa chất cẩn thận' },
      { e: '🌱', k: 'mầm phân bón' }, { e: '🌿', k: 'hữu cơ lá xanh' }, { e: '🍃', k: 'dưỡng lá' },
      { e: '🍂', k: 'ủ phân lá mục' }, { e: '🌾', k: 'rơm rạ NPK' }, { e: '🪴', k: 'chậu cây giống' },
      { e: '🪨', k: 'đất đá vôi bột' }, { e: '🧱', k: 'vôi nông nghiệp' }, { e: '💩', k: 'phân chuồng hữu cơ' },
      { e: '🧂', k: 'khoáng muối kali ure' }, { e: '🔬', k: 'kiểm tra pH đất' }, { e: '🐛', k: 'sâu rệp' },
      { e: '🐜', k: 'kiến mối' }, { e: '🦟', k: 'muỗi côn trùng' }, { e: '🪰', k: 'ruồi đục quả' },
    ],
  },
  {
    id: 'crops',
    short: '☕ Cây & Trái',
    title: '☕ Cây công nghiệp • Cây ăn trái • Nông sản',
    keywords: 'ca phe tieu sau rieng cau cam oi bo mit xoai trai cay thu hoach coffee pepper durian',
    icons: [
      { e: '☕', k: 'cà phê' }, { e: '🫘', k: 'hạt cà phê nhân' }, { e: '🌶️', k: 'hồ tiêu ớt' },
      { e: '🌳', k: 'sầu riêng cây lớn' }, { e: '🌲', k: 'cây rừng che bóng' }, { e: '🌴', k: 'cây cau dừa' },
      { e: '🪵', k: 'trụ tiêu gỗ' }, { e: '🥑', k: 'quả bơ' }, { e: '🍊', k: 'cam quýt' },
      { e: '🍋', k: 'chanh' }, { e: '🥭', k: 'xoài mít' }, { e: '🍌', k: 'chuối' },
      { e: '🍍', k: 'thơm dứa' }, { e: '🍈', k: 'ổi dưa lưới' }, { e: '🍇', k: 'nho tiêu chuỗi' },
      { e: '🍉', k: 'dưa hấu' }, { e: '🍎', k: 'táo đỏ' }, { e: '🍏', k: 'táo xanh' },
      { e: '🍐', k: 'lê' }, { e: '🍑', k: 'đào' }, { e: '🍒', k: 'chín đỏ cà phê' },
      { e: '🥝', k: 'kiwi' }, { e: '🥥', k: 'dừa cau khô' }, { e: '🍓', k: 'dâu' },
      { e: '🫐', k: 'việt quất' }, { e: '🌰', k: 'mắc ca hạt điều' }, { e: '🥜', k: 'đậu phộng lạc' },
      { e: '🌽', k: 'bắp ngô' }, { e: '🥕', k: 'cà rốt rau củ' }, { e: '🍅', k: 'cà chua' },
      { e: '🥔', k: 'khoai' }, { e: '🍆', k: 'cà tím' }, { e: '🧄', k: 'tỏi gừng' },
      { e: '🧅', k: 'hành' }, { e: '🥒', k: 'dưa leo' }, { e: '🥦', k: 'rau xanh' },
      { e: '🥬', k: 'cải rau' }, { e: '🌻', k: 'hoa thụ phấn' }, { e: '🌼', k: 'bông cà phê' },
      { e: '🐝', k: 'ong thụ phấn' },
    ],
  },
  {
    id: 'work',
    short: '👷 Công & Máy',
    title: '👷 Nhân công • Máy móc • Dụng cụ • Hạ tầng',
    keywords: 'nhan cong thue nguoi may moc xe tai sua chua dung cu nha kho hang rao labor tool',
    icons: [
      { e: '👷', k: 'nhân công thợ' }, { e: '🧑‍🌾', k: 'nông dân chăm vườn' }, { e: '👨‍🌾', k: 'nam công nhân' },
      { e: '👩‍🌾', k: 'nữ công nhân' }, { e: '👥', k: 'nhóm đội nhân công' }, { e: '🤝', k: 'hợp đồng thuê' },
      { e: '🚜', k: 'máy cày máy nông nghiệp' }, { e: '🚚', k: 'xe tải vận chuyển' }, { e: '🚛', k: 'xe chở phân' },
      { e: '🛻', k: 'xe bán tải' }, { e: '🛵', k: 'xe máy đi vườn' }, { e: '🚲', k: 'xe đạp' },
      { e: '🔧', k: 'cờ lê sửa chữa' }, { e: '🛠️', k: 'dụng cụ bảo trì' }, { e: '⚙️', k: 'phụ tùng máy móc' },
      { e: '🔨', k: 'búa' }, { e: '🪚', k: 'cưa tỉa cành' }, { e: '⛏️', k: 'cuốc đào hố' },
      { e: '🪓', k: 'rìu phát quang' }, { e: '✂️', k: 'kéo cắt cành' }, { e: '🪝', k: 'móc hái' },
      { e: '🪛', k: 'tua vít' }, { e: '🔩', k: 'ốc vít bulong' }, { e: '🧰', k: 'hộp đồ nghề' },
      { e: '🪜', k: 'thang hái trái' }, { e: '🏠', k: 'nhà kho sân phơi' }, { e: '🏚️', k: 'chòi rẫy' },
      { e: '🏗️', k: 'xây dựng bồn nước' }, { e: '🚧', k: 'hàng rào ranh giới' }, { e: '🚪', k: 'cổng chính' },
      { e: '🛣️', k: 'đường nội bộ' }, { e: '🧤', k: 'găng tay bảo hộ' }, { e: '🥾', k: 'ủng đi vườn' },
      { e: '👒', k: 'mũ nón lao động' }, { e: '🧹', k: 'vệ sinh quét sân' },
    ],
  },
  {
    id: 'money',
    short: '💰 Tài chính',
    title: '💰 Chi phí • Tài chính • Hóa đơn • Quản lý',
    keywords: 'tien chi phi doanh thu lai lo ngan hang the hoa don thue vay finance cost money',
    icons: [
      { e: '💰', k: 'túi tiền vốn doanh thu' }, { e: '💵', k: 'tiền mặt vnđ' }, { e: '💸', k: 'chi phí chi tiền' },
      { e: '💳', k: 'thẻ thanh toán' }, { e: '🏦', k: 'ngân hàng vay vốn' }, { e: '🪙', k: 'đồng xu' },
      { e: '🧾', k: 'hóa đơn biên lai' }, { e: '📊', k: 'biểu đồ thống kê' }, { e: '📈', k: 'lãi tăng trưởng' },
      { e: '📉', k: 'lỗ giảm' }, { e: '🧮', k: 'dự trù tính toán' }, { e: '🏷️', k: 'giá bán nhãn mác' },
      { e: '🔖', k: 'đánh dấu' }, { e: '📋', k: 'danh sách nhật ký' }, { e: '📝', k: 'ghi chú hợp đồng' },
      { e: '📁', k: 'thư mục hồ sơ' }, { e: '🗂️', k: 'phân loại danh mục' }, { e: '💼', k: 'kinh doanh' },
      { e: '🏛️', k: 'thuế phí nhà nước' }, { e: '📞', k: 'điện thoại mạng' }, { e: '🌐', k: 'dùng chung toàn vườn' },
      { e: '✅', k: 'hoàn thành tốt' }, { e: '⭐', k: 'ưu tiên loại 1' }, { e: '🎯', k: 'mục tiêu sản lượng' },
      { e: '📌', k: 'ghim khác' }, { e: '✨', k: 'mới đặc biệt' },
    ],
  },
  {
    id: 'unit',
    short: '⚖️ Đơn vị',
    title: '⚖️ Đơn vị tính • Bao bì • Cân đo • Thời gian',
    keywords: 'don vi kg yen ta tan bao lit chai goi thung sot cong gio met ngay thang unit',
    icons: [
      { e: '⚖️', k: 'cân kg yến tạ tấn' }, { e: '📏', k: 'mét thước chiều dài' }, { e: '📐', k: 'diện tích đo đạc' },
      { e: '📦', k: 'thùng gói hộp bao' }, { e: '🛍️', k: 'túi bịch' }, { e: '🧺', k: 'sọt rổ giỏ hái' },
      { e: '🏺', k: 'chum bình can' }, { e: '🫙', k: 'hũ lọ' }, { e: '🥫', k: 'lon hộp' },
      { e: '🍶', k: 'chai lít' }, { e: '🍾', k: 'chai lớn' }, { e: '🥣', k: 'g g/cây gram' },
      { e: '🥄', k: 'muỗng liều lượng' }, { e: '🎒', k: 'bao tải 50kg' }, { e: '🎁', k: 'kiện hàng đóng gói' },
      { e: '⏱️', k: 'giờ phút' }, { e: '⏰', k: 'hẹn lịch' }, { e: '📅', k: 'ngày lịch' },
      { e: '📆', k: 'tháng mùa vụ' }, { e: '🗓️', k: 'kế hoạch năm' }, { e: '⏳', k: 'thời gian đợt' },
      { e: '🔁', k: 'lần đợt chuyến' }, { e: '🔢', k: 'số lượng đếm' }, { e: '💯', k: 'phần trăm' },
      { e: '➕', k: 'cộng thêm' }, { e: '🧵', k: 'cuộn dây mét' },
    ],
  },
];

let pendingIconCallback = null;
let activeIconGroup = 'ALL';

function getAutoThemeMode() {
  const hour = new Date().getHours();
  return (hour >= 6 && hour < 18) ? 'light' : 'dark';
}

function applyTheme(preference = null) {
  const pref = preference || localStorage.getItem('tp_theme_pref') || 'auto';
  const effective = pref === 'auto' ? getAutoThemeMode() : pref;
  document.documentElement.setAttribute('data-theme', effective);
  if (state.farm3d?.setTheme) state.farm3d.setTheme(effective);

  const btn = document.getElementById('btn-theme-toggle');
  if (btn) {
    if (pref === 'auto') {
      btn.textContent = effective === 'light' ? '☀️ Sáng (Tự động)' : '🌙 Tối (Tự động)';
    } else {
      btn.textContent = effective === 'light' ? '☀️ Sáng' : '🌙 Tối';
    }
  }
  if (state.activeTab === 'tab-harvest' && state.data) renderCharts();
}

function cycleThemePreference() {
  const cur = localStorage.getItem('tp_theme_pref') || 'auto';
  const next = cur === 'auto' ? (getAutoThemeMode() === 'light' ? 'dark' : 'light') : (cur === 'dark' ? 'light' : 'auto');
  localStorage.setItem('tp_theme_pref', next);
  applyTheme(next);
}

function renderIconPickerContents() {
  const container = document.getElementById('icon-picker-grid');
  const countEl = document.getElementById('icon-picker-count');
  const q = (document.getElementById('icon-picker-search')?.value || '').trim().toLowerCase();
  if (!container) return;

  const stripVn = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  const qNorm = stripVn(q);
  const hasDiacritic = q !== qNorm;

  let totalShown = 0;
  const html = ICON_GROUPS.filter(g => activeIconGroup === 'ALL' || g.id === activeIconGroup).map(g => {
    const matchText = (txt) => {
      const low = String(txt || '').toLowerCase();
      return hasDiacritic ? low.includes(q) : stripVn(low).includes(qNorm);
    };
    const groupMatch = q && (matchText(g.title) || (hasDiacritic ? false : stripVn(g.keywords).includes(qNorm)));
    const filtered = !q || groupMatch
      ? g.icons
      : g.icons.filter(it => matchText(it.k) || it.e.includes(q));
    if (!filtered.length) return '';
    totalShown += filtered.length;
    return `
      <div>
        <div class="icon-group-title">${escapeHtml(g.title)} <span style="opacity:0.65;font-weight:500;">(${filtered.length})</span></div>
        <div class="icon-picker-grid">
          ${filtered.map(it => `<button type="button" class="icon-grid-choice" data-icon-val="${it.e}" title="${escapeHtml(it.k)}">${it.e}</button>`).join('')}
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = html || `<div style="text-align:center;color:var(--text-dim);padding:24px;">Không tìm thấy icon khớp "${escapeHtml(q)}". Thử gõ: <em>nước, ống, phân, thuốc, cà phê, sầu riêng, công, bao...</em></div>`;
  if (countEl) {
    const allCount = ICON_GROUPS.reduce((a, g) => a + g.icons.length, 0);
    countEl.textContent = qNorm
      ? `Tìm thấy ${totalShown} / ${allCount} biểu tượng phù hợp`
      : `Đang hiển thị ${totalShown} / ${allCount} biểu tượng theo ${activeIconGroup === 'ALL' ? ICON_GROUPS.length + ' chủ đề' : 'chủ đề đang chọn'}`;
  }
  container.querySelectorAll('[data-icon-val]').forEach(btn => {
    btn.addEventListener('click', () => {
      const chosen = btn.dataset.iconVal;
      closeModal('modal-icon-picker');
      if (pendingIconCallback) pendingIconCallback(chosen);
    });
  });
}

function openIconPicker(onSelect) {
  pendingIconCallback = onSelect;
  const tabs = document.getElementById('icon-picker-tabs');
  if (tabs && !tabs.dataset.built) {
    tabs.innerHTML = `<button type="button" class="icon-topic-pill active" data-icon-group="ALL">✨ Tất cả</button>` +
      ICON_GROUPS.map(g => `<button type="button" class="icon-topic-pill" data-icon-group="${g.id}">${g.short}</button>`).join('');
    tabs.querySelectorAll('[data-icon-group]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeIconGroup = btn.dataset.iconGroup;
        tabs.querySelectorAll('[data-icon-group]').forEach(b => b.classList.toggle('active', b === btn));
        renderIconPickerContents();
      });
    });
    document.getElementById('icon-picker-search')?.addEventListener('input', renderIconPickerContents);
    tabs.dataset.built = '1';
  }
  const searchEl = document.getElementById('icon-picker-search');
  if (searchEl) searchEl.value = '';
  activeIconGroup = 'ALL';
  tabs?.querySelectorAll('[data-icon-group]').forEach(b => b.classList.toggle('active', b.dataset.iconGroup === 'ALL'));
  renderIconPickerContents();
  openModal('modal-icon-picker');
}

const UNIT_TO_KG = { kg: 1, 'yến': 10, 'tạ': 100, 'tấn': 1000 };

const STATUS_LABELS = {
  HEALTHY: 'Đang phát triển tốt',
  NEEDS_CARE: 'Cần tưới / Bón phân',
  HARVESTING: 'Đang thu hoạch',
  PEST_ALERT: 'Cảnh báo sâu bệnh',
};

const ACTIVITY_LABELS = {
  IRRIGATION: '💧 Tưới nước',
  FERTILIZING: '🌱 Bón phân',
  PEST_CONTROL: '🛡️ Phun BVTV',
  PRUNING: '✂️ Cắt tỉa cành',
  WEEDING: '🌿 Làm cỏ',
};

const CROP_TYPE_LABELS = {
  COFFEE_OLD: '☕ Khu cà già (31 hàng ngang)',
  COFFEE_MID: '☕ Khu cà trung (dưới 10 năm)',
  COFFEE_YOUNG: '🌱 Khu cà nhỏ (19 hàng dọc)',
};

const TAB_TITLES = {
  'tab-overview': 'Trang trại T&P',
  'tab-plots': 'Trang trại T&P — Khu Cà Phê & Hàng Cây',
  'tab-care': 'Trang trại T&P — Chi phí',
  'tab-harvest': 'Trang trại T&P — Thu Hoạch & Bảng Lãi / Lỗ',
  'tab-pests': 'Trang trại T&P — Cảnh Báo Sâu Bệnh',
  'tab-categories': 'Trang trại T&P — Danh Mục Chi Phí, Doanh Thu & Đơn Vị',
  'tab-guide': 'Trang trại T&P — Hướng Dẫn Sử Dụng',
  'tab-snapshots': 'Trang trại T&P — Lịch Sử Phiên Bản & Sao Lưu',
};

const DEFAULT_EST_NORMS = {
  lateral_m_per_row_m: 1.0,
  main_m_per_100m_lateral: 10.0,
  pipe_slack_pct: 10.0,
  main_feed_per_plot_m: 0.0,
  emitters_per_tree: 1.0,
  coil_length_m: 200.0,
  lateral_pipe_price_vnd: 3500,
  main_pipe_price_vnd: 18000,
  emitter_price_vnd: 8500,
  coffee_npk_dose: 1.2,
  coffee_npk_unit: 'kg',
  npk_price_vnd: 16500,
  coffee_org_dose: 3.0,
  coffee_org_unit: 'kg',
  organic_price_vnd: 5200,
  coffee_kali_dose: 0.4,
  coffee_kali_unit: 'kg',
  kali_price_vnd: 19500,
  coffee_lime_dose: 0.5,
  coffee_lime_unit: 'kg',
  lime_price_vnd: 2500,
  pepper_fert_dose: 1.5,
  pepper_fert_unit: 'kg',
  pepper_fert_price_vnd: 16500,
  durian_fert_dose: 4.0,
  durian_fert_unit: 'kg',
  durian_fert_price_vnd: 18500,
  areca_fert_dose: 1.0,
  areca_fert_unit: 'kg',
  areca_fert_price_vnd: 15000,
  other_fert_dose: 2.0,
  other_fert_unit: 'kg',
  other_fert_price_vnd: 16500,
  pesticide_liter_per_ha_round: 4.0,
  pesticide_rounds_per_year: 3,
  pesticide_price_vnd: 220000,
  labor_days_per_ha: 35,
  labor_price_vnd: 280000,
  irr_scope: 'WHOLE_FARM',
  irr_plot: 'ALL',
  coffee_fert_scope: 'COFFEE',
  coffee_fert_plot: 'ALL',
  other_fert_scope: 'WHOLE_FARM',
  other_fert_plot: 'ALL',
  ops_scope: 'WHOLE_FARM',
  ops_plot: 'ALL',
};

const state = {
  season: '2027',
  month: 'ALL',
  activeTab: 'tab-overview',
  costSubTab: 'sub-overview',
  invView: 'ledger',
  ledgerPeriod: 'MONTH',
  expenseScopeFilter: 'ALL',
  carePlotFilter: 'ALL',
  estPlotFilter: 'ALL',
  estCropFilter: 'ALL',
  estViewMode: 'summary',
  assetSearch: '',
  assetStatusFilter: 'ALL',
  assetDetailTab: 'schedule',
  hvRevDetailOpen: false,
  hvCostDetailOpen: false,
  hvShowAllCrops: false,
  hvChartMode: 'crop',
  hvSeasonsCache: [],
  pendingDelHarvestId: null,
  estNorms: { ...DEFAULT_EST_NORMS },
  estNormsLoaded: false,
  selectedPlotId: null,
  activeRowsPlotId: null,
  data: null,
  farm3d: null,
  profitChart: null,
  yieldChart: null,
};

function fmtVnd(val) {
  return new Intl.NumberFormat('vi-VN').format(Math.round(Number(val || 0))) + ' ₫';
}

function fmtNum(val) {
  return new Intl.NumberFormat('vi-VN').format(Number(val || 0));
}

function fmtTons(tons) {
  return Number(tons || 0).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' tấn';
}

function getCatLabel(code, type = null) {
  if (code === 'WHOLE_FARM') return '🌐 Dùng chung toàn trang trại';
  const list = type === 'EXPENSE'
    ? (state.data?.expense_categories || [])
    : type === 'REVENUE'
      ? (state.data?.revenue_categories || [])
      : (state.data?.categories || []);
  const found = list.find(c => c.code === code);
  return found ? `${escapeHtml(found.icon || '📌')} ${escapeHtml(found.name)}` : escapeHtml(code);
}

function showToast(msg, isError = false) {
  const box = document.getElementById('toast-container');
  if (!box) return;
  const el = document.createElement('div');
  el.className = `toast ${isError ? 'error' : ''}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

async function apiCall(path, method = 'GET', body = null) {
  const opts = { method, headers: { 'Content-Type': 'application/json', 'X-TP-Fresh': '6.29.1' } };
  if (body !== null) opts.body = JSON.stringify(body);
  let res;
  try {
    res = await fetch(path, opts);
  } catch (netErr) {
    throw new Error('Mất kết nối mạng hoặc máy chủ đang tạm nghỉ. Dữ liệu CHƯA được lưu — vui lòng thử lại khi có mạng!');
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const det = json.detail;
    const msg = typeof det === 'string' ? det : (det?.message || json.message || `Lỗi HTTP ${res.status}`);
    const err = new Error(msg);
    err.status = res.status;
    err.detail = det;
    throw err;
  }
  return json;
}

// Ngưỡng cảnh báo trồng trùng (đơn vị: mét) — khớp hằng số ở app.py
// TREE_PROXIMITY_THRESHOLD_M: kiểm tra toàn bộ cây ghim (custom_trees)
// ROW_TREE_PROXIMITY_THRESHOLD_M: chỉ cảnh báo khi đè sát gốc cây cà phê/cau/trụ tiêu (tránh báo nhầm giữa hàng 3m x 3m)
const TREE_PROXIMITY_THRESHOLD_M = 3.0;
const ROW_TREE_PROXIMITY_THRESHOLD_M = 1.2;

function confirmProximityModal(info = {}) {
  return new Promise((resolve) => {
    const modal = document.getElementById('modal-proximity-confirm');
    const msgEl = document.getElementById('prox-confirm-msg');
    const detEl = document.getElementById('prox-confirm-detail');
    const btnOk = document.getElementById('btn-prox-continue');
    const btnCancel = document.getElementById('btn-prox-cancel');
    const btnClose = document.getElementById('btn-prox-close');
    if (!modal || !btnOk || !btnCancel) {
      resolve(window.confirm(info.message || 'Vị trí này quá gần cây đã có (nguy cơ trồng trùng). Bạn có muốn tiếp tục trồng không?'));
      return;
    }
    if (msgEl) msgEl.textContent = info.message || 'Vị trí này quá gần cây đã có (nguy cơ trồng trùng). Bạn có muốn tiếp tục trồng không?';
    const items = Array.isArray(info.nearby_trees) && info.nearby_trees.length
      ? info.nearby_trees
      : (info.nearest ? [info.nearest] : []);
    const thresh = Number(info.threshold_m || TREE_PROXIMITY_THRESHOLD_M).toFixed(1).replace('.', ',');
    if (detEl) {
      detEl.innerHTML = items.map(it => {
        const dStr = Number(it.distance_m ?? 0).toFixed(2).replace('.', ',');
        return `<div>• <strong>${escapeHtml(it.name || 'Cây đã có')}</strong> — cách <strong>${dStr} m</strong></div>`;
      }).join('') + `<div style="margin-top:4px;font-size:12.5px;opacity:0.9;">Ngưỡng cảnh báo đang dùng: <strong>${thresh} m</strong></div>`;
    }
    const finish = (choice) => {
      modal.classList.remove('open');
      btnOk.removeEventListener('click', onOk);
      btnCancel.removeEventListener('click', onCancel);
      btnClose?.removeEventListener('click', onCancel);
      modal.removeEventListener('click', onBackdrop);
      resolve(choice);
    };
    const onOk = () => finish(true);
    const onCancel = () => finish(false);
    const onBackdrop = (ev) => { if (ev.target === modal) finish(false); };
    btnOk.addEventListener('click', onOk);
    btnCancel.addEventListener('click', onCancel);
    btnClose?.addEventListener('click', onCancel);
    modal.addEventListener('click', onBackdrop);
    modal.classList.add('open');
  });
}

function findNearbyPlotCropTree(x, z, thresholdM = ROW_TREE_PROXIMITY_THRESHOLD_M) {
  const f3d = state.farm3d;
  if (!f3d) return null;
  let best = null;
  const check = (px, pz, label) => {
    const d = Math.hypot(Number(x) - Number(px), Number(z) - Number(pz));
    if (d <= thresholdM && (!best || d < best.distance_m)) {
      best = { name: label, distance_m: Math.round(d * 100) / 100, x: px, z: pz };
    }
  };
  if (f3d.plotCropPoints && typeof f3d.plotCropPoints.forEach === 'function') {
    f3d.plotCropPoints.forEach((pts, plotId) => {
      const plot = (state.data?.plots || []).find(p => p.id === plotId);
      const lbl = `Cây cà phê (${plot?.code || plotId})`;
      (pts || []).forEach(p => { if (Array.isArray(p) && p.length >= 2) check(p[0], p[1], lbl); });
    });
  }
  if (Array.isArray(f3d.pepperTreeMeshes)) {
    f3d.pepperTreeMeshes.forEach(pm => {
      const ud = pm?.userData?.pepperInfo || pm?.userData;
      if (ud && typeof ud.x === 'number' && typeof ud.z === 'number') check(ud.x, ud.z, 'Trụ tiêu');
    });
  }
  return best;
}

async function saveCustomTreeWithProximityCheck(url, method, payload, opts = {}) {
  const body = { ...payload };
  const role = state.auth?.role || 'ADMIN';
  // Chặn sớm VIEWER / AI chỉ đọc ở backend (luôn để backend trả 403 chuẩn + audit_log nếu không có quyền)
  const canWarnClient = role !== 'VIEWER' && !state.auth?.ai_readonly;
  if (canWarnClient && opts.checkCropOverlap !== false && !body.confirm_overlap) {
    const oldDist = opts.oldPos ? Math.hypot(Number(body.x) - opts.oldPos.x, Number(body.z) - opts.oldPos.z) : 999;
    if (oldDist > 0.05) {
      const list = state.data?.custom_trees || [];
      const nearCustom = list.some(t => t.id !== opts.excludeId && Math.hypot(Number(body.x) - Number(t.x), Number(body.z) - Number(t.z)) <= TREE_PROXIMITY_THRESHOLD_M);
      if (!nearCustom) {
        const cropHit = findNearbyPlotCropTree(body.x, body.z);
        if (cropHit) {
          const ok = await confirmProximityModal({
            threshold_m: ROW_TREE_PROXIMITY_THRESHOLD_M,
            nearest: cropHit,
            nearby_trees: [cropHit],
            message: 'Vị trí này quá gần cây đã có (nguy cơ trồng trùng). Bạn có muốn tiếp tục trồng không?',
          });
          if (!ok) return null;
        }
      }
    }
  }
  try {
    return await apiCall(url, method, body);
  } catch (err) {
    if (err?.status === 409 && err?.detail?.code === 'PROXIMITY_WARNING') {
      const ok = await confirmProximityModal(err.detail);
      if (!ok) return null;
      return await apiCall(url, method, { ...body, confirm_overlap: true });
    }
    throw err;
  }
}

// Khóa nút submit chống bấm trùng khi 4G chậm + báo lỗi rõ khi mất mạng
async function withSubmitLock(formEl, fn) {
  if (!formEl || formEl.dataset.submitting === '1') return;
  formEl.dataset.submitting = '1';
  const btn = formEl.querySelector('button[type="submit"]');
  const oldTxt = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Đang lưu...'; }
  try {
    await fn();
  } catch (err) {
    showToast(err?.message || 'Không thể lưu dữ liệu. Vui lòng kiểm tra kết nối mạng!', true);
  } finally {
    delete formEl.dataset.submitting;
    if (btn) { btn.disabled = false; btn.textContent = oldTxt; }
  }
}

window.addEventListener('offline', () => showToast('⚠️ Đã mất kết nối mạng — các thay đổi chưa thể lưu lên máy chủ!', true));
window.addEventListener('online', () => showToast('✅ Đã có mạng trở lại!'));
window.addEventListener('unhandledrejection', (ev) => {
  const msg = String(ev?.reason?.message || ev?.reason || '');
  if (msg) showToast(msg, true);
});

function openModal(id) { document.getElementById(id)?.classList.add('open'); }
function closeModal(id) { document.getElementById(id)?.classList.remove('open'); }

function openDatePicker(inputId) {
  const el = document.getElementById(inputId);
  if (!el) return;
  el.focus();
  if (typeof el.showPicker === 'function') {
    try { el.showPicker(); } catch (_) {}
  }
}

function closeMobileSidebar() {
  document.getElementById('app-sidebar')?.classList.remove('mobile-open');
  document.getElementById('sidebar-backdrop')?.classList.remove('open');
}

function openMobileSidebar() {
  document.getElementById('app-sidebar')?.classList.add('mobile-open');
  document.getElementById('sidebar-backdrop')?.classList.add('open');
}

function showPinOverlay(errorMsg = '') {
  const ov = document.getElementById('pin-overlay');
  if (!ov) return;
  ov.classList.add('open');
  ov.setAttribute('aria-hidden', 'false');
  const errEl = document.getElementById('pin-error-msg');
  if (errEl) {
    errEl.textContent = errorMsg;
    errEl.style.display = errorMsg ? 'block' : 'none';
  }
  setTimeout(() => document.getElementById('pin-input')?.focus(), 60);
}

function hidePinOverlay() {
  const ov = document.getElementById('pin-overlay');
  if (!ov) return;
  ov.classList.remove('open');
  ov.setAttribute('aria-hidden', 'true');
  const errEl = document.getElementById('pin-error-msg');
  if (errEl) errEl.style.display = 'none';
}

function switchTab(tabId) {
  state.activeTab = tabId;
  closeMobileSidebar();
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabId));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === tabId));
  const h = document.getElementById('page-heading');
  if (h && TAB_TITLES[tabId]) h.textContent = TAB_TITLES[tabId];
  const isHv = tabId === 'tab-harvest';
  const kpiStrip = document.getElementById('kpi-strip');
  const kpiToggle = document.getElementById('btn-mobile-kpi-toggle');
  if (kpiStrip) kpiStrip.style.display = isHv ? 'none' : '';
  if (kpiToggle) kpiToggle.style.display = isHv ? 'none' : '';
  if (tabId === 'tab-overview' && state.farm3d) setTimeout(() => state.farm3d.handleResize(), 40);
  if (tabId === 'tab-harvest') setTimeout(() => renderCharts(), 50);
}

function switchCostSubTab(subId) {
  state.costSubTab = subId;
  ['sub-overview', 'sub-ledger', 'sub-expenses', 'sub-carelogs', 'sub-estimate'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = id === subId ? '' : 'none';
  });
  document.querySelectorAll('[data-cost-subtab]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.costSubtab === subId);
  });
  if (subId === 'sub-estimate' && state.data) renderMaterialEstimateTab();
}

function switchInventoryView(view) {
  state.invView = view;
  ['ledger', 'purchases', 'issues', 'alerts'].forEach(v => {
    const el = document.getElementById(`inv-view-${v}`);
    if (el) el.style.display = v === view ? '' : 'none';
  });
  document.querySelectorAll('#inv-sub-toggle [data-inv-view]').forEach(b => {
    b.classList.toggle('active', b.dataset.invView === view);
  });
  const pWrap = document.getElementById('inv-period-wrap');
  if (pWrap) pWrap.style.display = view === 'ledger' ? 'flex' : 'none';
}

function openCostDrawer(title, pairs, note = '', extraFooterHtml = '') {
  const ov = document.getElementById('cost-detail-drawer');
  if (!ov) return;
  ov.querySelector('.cost-drawer-panel')?.classList.remove('wide');
  document.getElementById('cost-drawer-title').textContent = title;
  const body = document.getElementById('cost-drawer-body');
  if (body) {
    body.innerHTML =
      `<div class="cost-drawer-kv">${pairs.map(([k, v]) => `<div class="k">${escapeHtml(k)}</div><div class="v">${escapeHtml(String(v ?? '—'))}</div>`).join('')}</div>` +
      (note ? `<div class="cost-callout-note" style="margin:0;">${escapeHtml(note)}</div>` : '');
  }
  const footer = document.getElementById('cost-drawer-footer');
  if (footer) {
    footer.innerHTML = `${extraFooterHtml}<button type="button" class="btn btn-secondary" id="btn-cost-drawer-ok">Đóng</button>`;
    document.getElementById('btn-cost-drawer-ok')?.addEventListener('click', closeCostDrawer);
  }
  ov.classList.add('open');
}

function closeCostDrawer() {
  const ov = document.getElementById('cost-detail-drawer');
  ov?.querySelector('.cost-drawer-panel')?.classList.remove('wide');
  ov?.classList.remove('open');
}

const ASSET_STATUS_META = {
  ACTIVE: { label: 'Đang dùng', cls: 'ACTIVE' },
  BROKEN: { label: 'Đang hỏng', cls: 'BROKEN' },
  DONE: { label: 'Đã khấu hao hết', cls: 'DONE' },
  DISPOSED: { label: 'Đã thanh lý', cls: 'DISPOSED' },
};

function renderAssetDetailBody(fa) {
  const stKey = fa.asset_status || ((Number(fa.active_quantity ?? fa.quantity ?? 1) <= 0) ? 'DISPOSED' : 'ACTIVE');
  const stMeta = ASSET_STATUS_META[stKey] || ASSET_STATUS_META.ACTIVE;
  const monthsTotal = Number(fa.useful_life_months || (Number(fa.useful_life_years || 1) * 12));
  const monthsDone = Number(fa.months_depreciated || 0);
  const monthsRem = Number(fa.months_remaining ?? Math.max(0, monthsTotal - monthsDone));
  const pct = Number(fa.depreciated_pct ?? (monthsTotal > 0 ? Math.min(100, Math.round((monthsDone / monthsTotal) * 100)) : 0));
  const periodStr = fa.depreciation_start_ym && fa.depreciation_end_ym
    ? `${fa.depreciation_start_ym} → ${fa.depreciation_end_ym}`
    : `${fa.depreciation_start_year}–${fa.depreciation_end_year}`;
  const repairs = (fa.events || []).filter(e => e.event_type === 'REPAIR');
  const damages = (fa.events || []).filter(e => e.event_type === 'DAMAGE' || e.event_type === 'HOLD_BROKEN');
  const totalRepSpent = Number(fa.total_repair_spent_vnd ?? repairs.reduce((a, r) => a + Number(r.repair_cost_vnd || 0), 0));
  const sched = fa.monthly_schedule || [];

  const kvHtml = `
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
      <span class="asset-status-badge ${stMeta.cls}">${stMeta.label}</span>
      <span style="font-size:13.5px;color:var(--text-dim);">SL: <strong>${fmtNum(fa.active_quantity ?? fa.quantity ?? 1)} / ${fmtNum(fa.orig_quantity ?? fa.quantity ?? 1)}</strong> • ${escapeHtml(periodStr)}</span>
    </div>
    <div class="asset-prog-wrap" style="margin-bottom:12px;">
      <div class="asset-prog-bar"><div class="asset-prog-fill ${stMeta.cls}" style="width:${pct}%"></div></div>
      <span class="asset-prog-pct">${pct}%</span>
    </div>
    <div class="cost-drawer-kv" style="margin-bottom:12px;">
      <div class="k">Nguyên giá</div><div class="v">${fmtVnd(fa.total_amount_vnd)}</div>
      <div class="k">Thời gian khấu hao</div><div class="v">${monthsTotal} tháng</div>
      <div class="k">Khấu hao / tháng</div><div class="v">${fmtVnd(fa.monthly_depreciation_vnd || 0)}</div>
      <div class="k">Đã khấu hao</div><div class="v">${fmtVnd(fa.accumulated_depreciation_vnd)} (${monthsDone} th)</div>
      <div class="k">Còn lại</div><div class="v" style="color:var(--tp-accent);">${fmtVnd(fa.remaining_value_vnd)} (${monthsRem} th)</div>
      <div class="k">Tổng đã sửa chữa</div><div class="v" style="color:var(--tp-warn);">${fmtVnd(totalRepSpent)}</div>
      <div class="k">Phạm vi</div><div class="v">${escapeHtml(getCatLabel(fa.target_scope, 'REVENUE').replace(/<[^>]+>/g, ''))}</div>
      <div class="k">Nguồn</div><div class="v">${fa.source_issue_id ? `Phiếu xuất ${escapeHtml(fa.source_issue_id)}` : 'Khai báo trực tiếp'}</div>
    </div>
    <div class="drawer-subtabs" id="asset-detail-subtabs">
      <button type="button" class="drawer-subtab ${state.assetDetailTab === 'schedule' ? 'active' : ''}" data-ad-tab="schedule">Khấu hao từng tháng (${sched.length})</button>
      <button type="button" class="drawer-subtab ${state.assetDetailTab === 'history' ? 'active' : ''}" data-ad-tab="history">Hỏng &amp; sửa chữa (${(fa.events || []).length})</button>
    </div>
  `;

  let tabHtml = '';
  if (state.assetDetailTab === 'schedule') {
    const rowsHtml = sched.map(row => `
      <tr class="${row.stopped ? 'sched-stopped' : (row.is_current ? 'sched-cur' : '')}">
        <td style="white-space:nowrap;"><strong>${escapeHtml(row.ym)}</strong> <span style="font-size:12px;color:var(--text-dim);">(#${row.index})</span>${row.is_current ? ' <span class="asset-status-badge ACTIVE" style="font-size:11px;padding:1px 6px;">Kỳ xem</span>' : ''}${row.stopped ? ' <span style="font-size:12px;">(Đã dừng)</span>' : ''}</td>
        <td class="num-col">${fmtVnd(row.charge_vnd)}</td>
        <td class="num-col">${fmtVnd(row.accumulated_vnd)}</td>
        <td class="num-col"><strong>${fmtVnd(row.remaining_vnd)}</strong></td>
      </tr>
    `).join('') || `<tr><td colspan="4" style="text-align:center;color:var(--text-dim);padding:16px;">Chưa có lịch khấu hao.</td></tr>`;
    const capNote = monthsTotal > sched.length ? `<p class="cost-row-hint">Hiển thị ${sched.length}/${monthsTotal} tháng đầu tiên.</p>` : '';
    tabHtml = `<div class="data-table-wrap" style="max-height:320px;overflow-y:auto;">
      <table class="data-table cost-table-clean">
        <thead><tr><th>Tháng</th><th class="num-col">Số trích</th><th class="num-col">Lũy kế</th><th class="num-col">Còn lại</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>${capNote}`;
  } else {
    const repHtml = repairs.length ? repairs.map(r => `
      <div class="cost-callout-note" style="margin:0 0 8px;">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <strong>${escapeHtml(r.repair_content || r.reason || 'Sửa chữa')}</strong>
          <strong style="color:var(--tp-warn);">${fmtVnd(r.repair_cost_vnd)}</strong>
        </div>
        <div style="font-size:13px;color:var(--text-dim);margin-top:3px;">Ngày sửa: ${escapeHtml(r.repair_date || r.event_date)} • Phân bổ: ${r.allocation_months || 1} tháng (${fmtVnd(r.monthly_amortization_vnd || r.repair_cost_vnd)}/tháng)</div>
        <div style="font-size:13px;margin-top:2px;">Đã phân bổ: <strong>${fmtVnd(r.accumulated_amortized_vnd || 0)}</strong> • Còn lại: <strong>${fmtVnd(r.remaining_value_vnd || 0)}</strong></div>
        ${r.note ? `<div style="font-size:12.5px;color:var(--text-dim);margin-top:2px;">Ghi chú: ${escapeHtml(r.note)}</div>` : ''}
      </div>
    `).join('') : `<div style="font-size:13.5px;color:var(--text-dim);margin-bottom:10px;">Chưa có lịch sử sửa chữa nào.</div>`;

    const dmgHtml = damages.length ? damages.map(d => {
      const isHold = d.event_type === 'HOLD_BROKEN';
      return `<div class="cost-callout-note ${isHold ? 'warn' : ''}" style="margin:0 0 8px;">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <strong>${isHold ? 'Đang hỏng (chờ sửa)' : 'Thanh lý tài sản'} — ${escapeHtml(d.event_date)}</strong>
          <span>${isHold ? '' : (d.loss_vnd > 0 ? `<strong class="loss-text-clean">Lỗ ${fmtVnd(d.loss_vnd)}</strong>` : (d.gain_vnd > 0 ? `<strong class="primary-text-clean">TN khác +${fmtVnd(d.gain_vnd)}</strong>` : 'Hòa vốn'))}</span>
        </div>
        <div style="font-size:13px;color:var(--text-dim);margin-top:3px;">Lý do: ${escapeHtml(d.reason || '—')}${isHold ? '' : ` • SL thanh lý: ${fmtNum(d.quantity_damaged)} • Thu hồi: ${fmtVnd(d.recovery_amount_vnd)}`}</div>
      </div>`;
    }).join('') : `<div style="font-size:13.5px;color:var(--text-dim);">Chưa có ghi nhận báo hỏng / thanh lý nào.</div>`;

    tabHtml = `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:8px;background:var(--tp-warn-bg);border:1px solid var(--tp-warn-border);margin-bottom:12px;">
        <span style="font-size:14px;font-weight:600;color:var(--tp-warn);">Tổng chi phí đã sửa chữa</span>
        <strong style="font-size:16px;color:var(--tp-warn);font-variant-numeric:tabular-nums;">${fmtVnd(totalRepSpent)}</strong>
      </div>
      <div style="font-size:13.5px;font-weight:700;margin-bottom:6px;">Lịch sử sửa chữa (${repairs.length})</div>
      ${repHtml}
      <div style="font-size:13.5px;font-weight:700;margin:12px 0 6px;">Lịch sử báo hỏng &amp; thanh lý (${damages.length})</div>
      ${dmgHtml}
    `;
  }
  return kvHtml + tabHtml;
}

function openAssetDetailDrawer(fa) {
  const ov = document.getElementById('cost-detail-drawer');
  if (!ov || !fa) return;
  ov.querySelector('.cost-drawer-panel')?.classList.add('wide');
  document.getElementById('cost-drawer-title').textContent = fa.item_name;
  state.assetDetailTab = 'schedule';
  const body = document.getElementById('cost-drawer-body');
  const redraw = () => {
    if (!body) return;
    body.innerHTML = renderAssetDetailBody(fa);
    body.querySelectorAll('[data-ad-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.assetDetailTab = btn.dataset.adTab;
        redraw();
      });
    });
  };
  redraw();

  const stKey = fa.asset_status || ((Number(fa.active_quantity ?? fa.quantity ?? 1) <= 0) ? 'DISPOSED' : 'ACTIVE');
  const isDisposed = stKey === 'DISPOSED';
  const footer = document.getElementById('cost-drawer-footer');
  if (footer) {
    footer.innerHTML = `
      ${!isDisposed ? `<button type="button" class="btn btn-primary" id="cd-rep">Sửa chữa</button><button type="button" class="btn btn-secondary" id="cd-dmg">Báo hỏng</button>` : ''}
      <button type="button" class="btn btn-secondary" id="cd-edit-dep">Sửa TS</button>
      <button type="button" class="btn btn-danger" id="cd-del-dep">Xóa</button>
      <button type="button" class="btn btn-secondary" id="btn-cost-drawer-ok">Đóng</button>
    `;
    document.getElementById('btn-cost-drawer-ok')?.addEventListener('click', closeCostDrawer);
    document.getElementById('cd-rep')?.addEventListener('click', () => { closeCostDrawer(); openAssetEventModal(fa.id, 'REPAIR'); });
    document.getElementById('cd-dmg')?.addEventListener('click', () => { closeCostDrawer(); openAssetEventModal(fa.id, 'HOLD_BROKEN'); });
    document.getElementById('cd-edit-dep')?.addEventListener('click', () => { closeCostDrawer(); openEditExpenseModal(fa.id); });
    document.getElementById('cd-del-dep')?.addEventListener('click', async () => {
      if (!confirm('Xóa tài sản cố định này và lịch khấu hao đi kèm?')) return;
      const res = await apiCall(`/api/expenses/${fa.id}`, 'DELETE');
      closeCostDrawer(); showToast(res.message); await loadBootstrapData();
    });
  }
  ov.classList.add('open');
}

async function loadBootstrapData(preserveSelection = true) {
  try {
    const url = `/api/bootstrap?season=${encodeURIComponent(state.season)}&month=${encodeURIComponent(state.month)}`;
    const data = await apiCall(url);
    state.data = data;
    if (data.estimation_norms && !state.estNormsLoaded) {
      state.estNorms = { ...DEFAULT_EST_NORMS, ...data.estimation_norms };
      state.estNormsLoaded = true;
      syncEstNormInputs();
    }

    renderKpisAndBadges();
    populateFormSelects();
    renderHudPlotPills();
    renderPlotsTab();
    renderCostTab();
    renderMaterialEstimateTab();
    renderHarvestAndPnlTab();
    renderPestsTab();
    renderCategoriesTab();
    renderSnapshotsTab();

    if (state.farm3d) {
      state.farm3d.buildFarmScene(data);
      if (preserveSelection && state.selectedPlotId) {
        const exists = data.plots.find(p => p.id === state.selectedPlotId);
        if (exists) state.farm3d.selectPlot(state.selectedPlotId, false);
      }
    }

    if (state.activeRowsPlotId) renderRowsEditorModalContent(state.activeRowsPlotId);
    if (document.getElementById('modal-pin-tree')?.classList.contains('open')) renderPinnedTreesList();
    if (state.activeTab === 'tab-harvest') renderCharts();
    window.__APP_READY__ = true;
    window.dispatchEvent(new CustomEvent('tp:bootstrap-loaded'));
  } catch (err) {
    if (String(err.message || '').includes('PIN') || String(err.message || '').includes('401')) {
      showPinOverlay('Vui lòng nhập mã PIN để tiếp tục.');
      return;
    }
    console.error('Lỗi tải dữ liệu:', err);
    showToast(`Không thể tải dữ liệu: ${err.message}`, true);
  }
}

function renderKpisAndBadges() {
  const { kpis, pnl_summary, snapshots, categories } = state.data;
  document.getElementById('sidebar-total-area').textContent = `${kpis.farm_total_area_ha} ha`;
  document.getElementById('badge-plots-count').textContent = `${kpis.total_rows} hàng`;
  const snapBadge = document.getElementById('badge-snapshots-count');
  if (snapBadge) snapBadge.textContent = String(snapshots.length);
  const verLabel = document.getElementById('sidebar-version-label');
  const verSub = document.getElementById('sidebar-version-sub');
  if (verLabel) verLabel.textContent = `v${state.data?.version || '6.29.1'}`;
  const pondBadge = document.getElementById('kpi-pond-area-badge');
  if (pondBadge && state.data?.pond_areas) {
    const pa = state.data.pond_areas;
    pondBadge.textContent = `Ao 1: ${pa.pond_1.width_m}×${pa.pond_1.length_m}m = ${pa.pond_1.area_m2} m² • Ao 2: ${pa.pond_2.width_m}×${pa.pond_2.length_m}m = ${pa.pond_2.area_m2} m² • Tổng: ${pa.total_m2} m²`;
  }
  if (verSub) verSub.textContent = `${snapshots.length} bản lưu`;
  const catBadge = document.getElementById('badge-categories-count');
  if (catBadge) catBadge.textContent = String((categories || []).length);

  const pestBadge = document.getElementById('badge-pests-count');
  pestBadge.textContent = String(kpis.open_pest_alerts);
  pestBadge.style.display = kpis.open_pest_alerts > 0 ? '' : 'none';

  const stockBadge = document.getElementById('badge-low-stock');
  const subtabStockBadge = document.getElementById('badge-subtab-low-stock');
  const invAlertTag = document.getElementById('inv-alerts-count-tag');
  if (kpis.low_stock_supplies > 0) {
    stockBadge.style.display = '';
    stockBadge.className = 'nav-badge warn-badge';
    stockBadge.textContent = `${kpis.low_stock_supplies} sắp hết`;
    stockBadge.title = 'Bấm để mở ngay Kho vật tư → Mức cảnh báo';
    if (subtabStockBadge) {
      subtabStockBadge.style.display = '';
      subtabStockBadge.textContent = String(kpis.low_stock_supplies);
    }
    if (invAlertTag) invAlertTag.textContent = `(${kpis.low_stock_supplies})`;
  } else {
    stockBadge.style.display = 'none';
    if (subtabStockBadge) subtabStockBadge.style.display = 'none';
    if (invAlertTag) invAlertTag.textContent = '';
  }

  document.getElementById('kpi-area-trees').textContent = `${kpis.farm_total_area_ha} ha (${fmtNum(kpis.total_trees)} cây)`;
  document.getElementById('kpi-trees-sub').textContent =
    `${fmtNum(kpis.main_trees)} cà phê • ${kpis.total_pepper} tiêu • ${kpis.total_durian} sầu riêng • ${kpis.total_areca} cau`;

  document.getElementById('kpi-revenue').textContent = fmtVnd(kpis.season_revenue_vnd);
  const fmtCropYield = (dry, fresh) => {
    const d = Number(dry || 0);
    const f = Number(fresh || 0);
    if (d > 0) return `${d}t nhân`;
    if (f > 0) return `${f}t tươi`;
    return '0t';
  };
  document.getElementById('kpi-yield-sub').textContent =
    `CF ${fmtCropYield(kpis.coffee_dry_tons, kpis.coffee_fresh_tons)} • Tiêu ${fmtCropYield(kpis.pepper_dry_tons, kpis.pepper_fresh_tons)} • SR ${kpis.durian_tons || 0}t`;

  document.getElementById('kpi-cost').textContent = fmtVnd(kpis.season_cost_vnd);
  document.getElementById('kpi-cost-sub').textContent =
    (pnl_summary.depreciation_cost_vnd || 0) > 0
      ? `TX: ${fmtVnd(pnl_summary.operating_expenses_vnd || 0)} • KH: ${fmtVnd(pnl_summary.depreciation_cost_vnd)}`
      : `Xuất dùng + CP trực tiếp + Nhật ký`;

  const profitEl = document.getElementById('kpi-profit');
  const isProfit = pnl_summary.is_profit;
  profitEl.textContent = (pnl_summary.net_profit_vnd > 0 ? '+' : '') + fmtVnd(pnl_summary.net_profit_vnd);
  profitEl.className = `kpi-value kpi-num-right ${isProfit ? 'emerald' : 'danger'}`;
  document.getElementById('kpi-margin-sub').textContent =
    `${isProfit ? 'LÃI RÒNG' : 'LỖ RÒNG'} ${pnl_summary.margin_percent}% (Vụ ${state.season === 'ALL' ? 'từ 2027' : state.season})`;

  const totalAlerts = kpis.open_pest_alerts + kpis.low_stock_supplies;
  const alertEl = document.getElementById('kpi-alerts');
  const alertCard = document.getElementById('kpi-card-alerts');
  alertEl.textContent = totalAlerts > 0 ? `${totalAlerts} cần chú ý` : 'An toàn 100%';
  alertEl.className = `kpi-value ${kpis.open_pest_alerts > 0 ? 'danger' : (totalAlerts > 0 ? 'amber' : 'emerald')}`;
  if (alertCard) {
    alertCard.classList.toggle('has-danger', kpis.open_pest_alerts > 0);
    alertCard.classList.toggle('has-warning', kpis.open_pest_alerts === 0 && kpis.low_stock_supplies > 0);
  }
  const clickHint = totalAlerts > 0 ? ' • Bấm để xem →' : '';
  document.getElementById('kpi-alerts-sub').textContent =
    `${kpis.open_pest_alerts} sâu bệnh mở • ${kpis.low_stock_supplies} vật tư sắp hết${clickHint}`;

  const sl = document.getElementById('cost-season-label');
  if (sl) sl.textContent = state.season === 'ALL' ? 'Tất cả từ 2027' : state.season;
}

function populateFormSelects() {
  const plots = state.data.plots || [];
  const supplies = state.data.supplies || [];
  const revCats = state.data.revenue_categories || [];
  const expCats = state.data.expense_categories || [];

  const plotOpts = plots.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.code)} — ${escapeHtml(p.name)}</option>`).join('');
  ['care-plot-select', 'harvest-plot-select', 'pest-plot-select'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.innerHTML = plotOpts; if (state.selectedPlotId) el.value = state.selectedPlotId; }
  });

  const expPlotEl = document.getElementById('expense-plot-select');
  if (expPlotEl) expPlotEl.innerHTML = `<option value="">-- Không chỉ định khu cụ thể --</option>` + plotOpts;

  const filterPlotEl = document.getElementById('care-filter-plot');
  if (filterPlotEl) {
    filterPlotEl.innerHTML = `<option value="ALL">Tất cả khu cà</option>` + plotOpts;
    filterPlotEl.value = state.carePlotFilter;
  }

  const estPlotEl = document.getElementById('est-filter-plot');
  if (estPlotEl) {
    const totalHa = state.data.kpis?.farm_total_area_ha || 2.87;
    estPlotEl.innerHTML = `<option value="ALL">Tất cả khu cà (${totalHa} ha)</option>` + plotOpts;
    estPlotEl.value = state.estPlotFilter;
  }

  // Phạm vi chi phí: BỎ chữ "Riêng cho", chỉ để gọn tên loại cây + Dùng chung toàn trang trại!
  const scopeOptsHtml = revCats.map(c => `<option value="${escapeHtml(c.code)}">${c.icon || '🌱'} ${escapeHtml(c.name)}</option>`).join('') +
    `<option value="WHOLE_FARM">🌐 Dùng chung toàn trang trại</option>`;
  const estCropEl = document.getElementById('est-filter-crop');
  if (estCropEl) {
    estCropEl.innerHTML = `<option value="ALL">Tất cả loại cây</option>` + scopeOptsHtml;
    if ([...estCropEl.options].some(o => o.value === state.estCropFilter)) estCropEl.value = state.estCropFilter;
  }
  document.querySelectorAll('[data-est-scope-select]').forEach(sel => {
    sel.innerHTML = scopeOptsHtml;
    const k = sel.dataset.estNormStr;
    if (k && k in state.estNorms && [...sel.options].some(o => o.value === state.estNorms[k])) {
      sel.value = state.estNorms[k];
    }
  });
  document.querySelectorAll('[data-est-plot-select]').forEach(sel => {
    sel.innerHTML = `<option value="ALL">Tất cả khu cà</option>` + plotOpts;
    const k = sel.dataset.estNormStr;
    if (k && k in state.estNorms && [...sel.options].some(o => o.value === state.estNorms[k])) {
      sel.value = state.estNorms[k];
    }
  });
  const expScopeSel = document.getElementById('expense-scope-select');
  if (expScopeSel) expScopeSel.innerHTML = scopeOptsHtml;

  const expFilterSel = document.getElementById('expense-filter-scope');
  if (expFilterSel) {
    const prev = state.expenseScopeFilter;
    expFilterSel.innerHTML = `<option value="ALL">Tất cả đối tượng chi</option>` + scopeOptsHtml;
    expFilterSel.value = prev;
  }

  // Loại chi phí động từ Danh mục Chi phí
  const expCatSel = document.getElementById('expense-category-select');
  if (expCatSel) {
    expCatSel.innerHTML = expCats.map(c => `<option value="${escapeHtml(c.code)}">${c.icon || '🧾'} ${escapeHtml(c.name)}</option>`).join('');
  }

  // Loại cây thu hoạch động từ Danh mục Doanh thu (không kèm chữ Tươi/Nhân!)
  const harvCatSel = document.getElementById('harv-crop-category');
  if (harvCatSel) {
    harvCatSel.innerHTML = revCats.map(c => `<option value="${escapeHtml(c.code)}">${c.icon || '🌱'} ${escapeHtml(c.name)}</option>`).join('');
  }

  // Đơn vị tính động từ Danh mục Đơn vị tính (UNIT)
  const unitCats = state.data.unit_categories || [];
  const expUnitSel = document.getElementById('exp-unit-select');
  if (expUnitSel && unitCats.length) {
    const prevU = expUnitSel.value || 'kg';
    expUnitSel.innerHTML = unitCats.map(u => `<option value="${escapeHtml(u.name)}">${escapeHtml(u.name)}</option>`).join('');
    if ([...expUnitSel.options].some(o => o.value === prevU)) expUnitSel.value = prevU;
  }

  const supEl = document.getElementById('care-supply-select');
  if (supEl) {
    supEl.innerHTML = `<option value="">-- Không dùng vật tư kho --</option>` +
      supplies.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} (Tồn: ${fmtNum(s.stock_quantity)} ${escapeHtml(s.unit)})</option>`).join('');
  }

  // Bộ chọn Khu & Hàng cây cho bản đồ 5D Street View
  const navPlotEl = document.getElementById('nav5d-plot');
  if (navPlotEl && plots.length) {
    const prevPlot = navPlotEl.value || plots[0].id;
    navPlotEl.innerHTML = plots.map(p => `<option value="${p.id}">${p.code} (${p.row_count || (p.plot_rows || []).length} hàng)</option>`).join('');
    if ([...navPlotEl.options].some(o => o.value === prevPlot)) navPlotEl.value = prevPlot;
    syncNav5dRowOptions(navPlotEl.value);
  }
}

function syncNav5dRowOptions(plotId, keepRow = null) {
  const rowEl = document.getElementById('nav5d-row');
  if (!rowEl) return;
  const plot = (state.data?.plots || []).find(p => p.id === plotId);
  const total = Math.max(1, Number(plot?.row_count || (plot?.plot_rows || []).length || 1));
  const cur = keepRow !== null ? Number(keepRow) : (Number(rowEl.value) || 1);
  const rows = [];
  for (let r = 1; r <= total; r++) {
    rows.push(`<option value="${r}">Hàng ${r}/${total}</option>`);
  }
  rowEl.innerHTML = rows.join('');
  rowEl.value = String(Math.max(1, Math.min(total, cur)));
}

function renderHudPlotPills() {
  const box = document.getElementById('hud-plot-pills');
  if (!box) return;
  box.innerHTML = (state.data.plots || []).map(p => `
    <button class="plot-pill-btn ${state.selectedPlotId === p.id ? 'active' : ''}" data-pill-plot="${escapeHtml(p.id)}">
      <span class="status-dot ${escapeHtml(p.status)}"></span>
      <span>${escapeHtml(p.name)} (${p.row_totals?.rows || p.row_count} hàng)</span>
    </button>
  `).join('');
  box.querySelectorAll('[data-pill-plot]').forEach(btn => {
    btn.addEventListener('click', () => state.farm3d?.selectPlot(btn.dataset.pillPlot, true));
  });
}

function renderPlotInspectorDrawer(plot) {
  const drawer = document.getElementById('plot-inspector-drawer');
  if (!drawer) return;
  if (!plot) {
    state.selectedPlotId = null;
    drawer.classList.remove('open');
    renderHudPlotPills();
    return;
  }
  state.selectedPlotId = plot.id;
  renderHudPlotPills();
  const rt = plot.row_totals || {};
  const rs = Number(plot.row_spacing_m || 3.0);
  const ts = Number(plot.tree_spacing_m || 3.0);
  const orientLbl = (plot.row_orientation || 'HORIZONTAL') === 'HORIZONTAL' ? 'Hàng ngang' : 'Hàng dọc';
  const theoDensity = (rs > 0 && ts > 0) ? Math.round(10000 / (rs * ts)) : 0;

  document.getElementById('drawer-plot-badge').innerHTML =
    `<span class="badge ${plot.status}"><span class="status-dot ${plot.status}"></span>${STATUS_LABELS[plot.status] || plot.status}</span>`;
  document.getElementById('drawer-plot-name').textContent = `${plot.name}`;
  document.getElementById('drawer-plot-variety').textContent = plot.variety;

  document.getElementById('drawer-body-content').innerHTML = `
    <div class="drawer-metrics-grid">
      <div class="metric-mini"><span>Số hàng / Diện tích</span><strong>${rt.rows || plot.row_count} hàng • ${plot.area_ha} ha</strong></div>
      <div class="metric-mini"><span>Cao độ / Độ dốc</span><strong>${Math.round(plot.elevation_m || 695)} m • Dốc ${plot.slope_percent || 11.5}%</strong></div>
      <div class="metric-mini"><span>📏 Khoảng cách (${orientLbl})</span><strong>${rs.toFixed(1)}m hàng × ${ts.toFixed(1)}m cây</strong></div>
      <div class="metric-mini"><span>Mật độ lý thuyết</span><strong>~${fmtNum(theoDensity)} cây/ha</strong></div>
      <div class="metric-mini"><span>☕ Cây cà phê</span><strong>${fmtNum(rt.coffee ?? plot.tree_count)} cây</strong></div>
      <div class="metric-mini"><span>Cây xen (Tiêu/SR/Cau)</span><strong>${rt.pepper || 0} tiêu • ${rt.durian || 0} SR • ${rt.areca || 0} cau</strong></div>
      <div class="metric-mini"><span>Độ ẩm / pH đất</span><strong>${plot.moisture_percent}% • pH ${plot.soil_ph}</strong></div>
      <div class="metric-mini"><span>Doanh thu vụ</span><strong style="color:var(--emerald-400);">${fmtVnd(plot.season_revenue_vnd)}</strong></div>
    </div>
    <div style="font-size:12px;color:var(--text-dim);background:rgba(255,255,255,0.03);padding:8px 10px;border-radius:8px;">
      <strong>Ghi chú sơ đồ:</strong> ${escapeHtml(plot.notes || '')}
    </div>
  `;
  drawer.classList.add('open');
}

function renderPlotsTab() {
  const box = document.getElementById('plots-cards-container');
  if (!box) return;
  box.innerHTML = (state.data.plots || []).map(p => {
    const rt = p.row_totals || {};
    return `
      <div class="plot-manage-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
          <div>
            <div style="font-size:11.5px;color:var(--emerald-400);font-weight:700;">${CROP_TYPE_LABELS[p.crop_type] || p.crop_type}</div>
            <h3 style="font-size:16px;margin-top:2px;">${escapeHtml(p.name)}</h3>
            <div style="font-size:12px;color:var(--text-dim);">${escapeHtml(p.variety)}</div>
          </div>
          <span class="badge ${p.status}">${STATUS_LABELS[p.status] || p.status}</span>
        </div>
        <div class="drawer-metrics-grid" style="grid-template-columns: repeat(4, 1fr);">
          <div class="metric-mini"><span>Tổng số hàng</span><strong>${rt.rows || p.row_count} hàng</strong></div>
          <div class="metric-mini"><span>☕ Cà phê</span><strong>${fmtNum(rt.coffee ?? p.tree_count)} cây</strong></div>
          <div class="metric-mini"><span>🌶️ Tiêu / 🌳 SR</span><strong>${rt.pepper || 0} / ${rt.durian || 0}</strong></div>
          <div class="metric-mini"><span>🌴 Cau / 🍊 Khác</span><strong>${rt.areca || 0} / ${rt.other_fruit || 0}</strong></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding-top:6px;border-top:1px solid rgba(16,185,129,0.12);flex-wrap:wrap;gap:6px;">
          <span style="font-size:12px;color:var(--text-dim);">Diện tích ${p.area_ha} ha • 📏 <strong>${Number(p.row_spacing_m || 3).toFixed(1)}m × ${Number(p.tree_spacing_m || 3).toFixed(1)}m</strong> (${(p.row_orientation || 'HORIZONTAL') === 'HORIZONTAL' ? 'ngang' : 'dọc'}) • ${Math.round(p.elevation_m || 695)}m (dốc ${p.slope_percent || 11}%)</span>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-primary btn-sm" data-open-rows="${p.id}">🌿 Thêm / Bớt cây từng hàng</button>
            <button class="btn btn-secondary btn-sm" data-focus-3d="${p.id}">🗺️ Xem 3D</button>
            <button class="btn btn-amber btn-sm" data-edit-plot="${p.id}">✏️</button>
          </div>
        </div>
      </div>
    `;
  }).join('');
  box.querySelectorAll('[data-open-rows]').forEach(btn => btn.addEventListener('click', () => openRowsEditorModal(btn.dataset.openRows)));
  box.querySelectorAll('[data-focus-3d]').forEach(btn => btn.addEventListener('click', () => {
    switchTab('tab-overview');
    setTimeout(() => state.farm3d?.selectPlot(btn.dataset.focus3d, true), 80);
  }));
  box.querySelectorAll('[data-edit-plot]').forEach(btn => btn.addEventListener('click', () => openEditPlotModal(btn.dataset.editPlot)));
}

// ==================== ROW EDITOR ====================

function openRowsEditorModal(plotId) {
  state.activeRowsPlotId = plotId;
  renderRowsEditorModalContent(plotId);
  openModal('modal-rows');
}

function renderRowsEditorModalContent(plotId) {
  const plot = (state.data?.plots || []).find(p => p.id === plotId);
  if (!plot) return;
  const rowsArr = plot.plot_rows || [];
  const rt = plot.row_totals || {};
  document.getElementById('rows-modal-title').textContent = `🌿 Quản Lý Hàng Cây — ${plot.name}`;
  const setTotalsText = (totalsObj) => {
    document.getElementById('rows-modal-totals').textContent =
      `Tổng: ${totalsObj.rows || 0} hàng • ☕ ${fmtNum(totalsObj.coffee)} cà phê • 🌶️ ${fmtNum(totalsObj.pepper)} tiêu • 🌳 ${fmtNum(totalsObj.durian)} sầu riêng • 🌴 ${fmtNum(totalsObj.areca)} cau • 🍊 ${fmtNum(totalsObj.other_fruit)} cam/ổi`;
  };
  setTotalsText(rt);

  const bulkFrom = document.getElementById('rows-bulk-from');
  const bulkTo = document.getElementById('rows-bulk-to');
  if (bulkFrom && bulkTo && rowsArr.length) {
    const nums = rowsArr.map(r => Number(r.row_number || 1));
    bulkFrom.value = String(Math.min(...nums));
    bulkTo.value = String(Math.max(...nums));
  }

  const dirtyIds = new Set();
  const tbody = document.getElementById('rows-editor-tbody');
  const saveAllBtn = document.getElementById('btn-save-all-rows');
  const syncDirtyUi = () => {
    if (saveAllBtn) {
      saveAllBtn.style.display = dirtyIds.size ? '' : 'none';
      saveAllBtn.textContent = `💾 Lưu tất cả (${dirtyIds.size} hàng)`;
    }
    // Tính tổng tức thì 0 ms ngay trên giao diện không cần đợi máy chủ!
    const sum = { rows: 0, coffee: 0, pepper: 0, durian: 0, areca: 0, other_fruit: 0 };
    tbody.querySelectorAll('tr[data-row-id]').forEach(tr => {
      const id = tr.dataset.rowId;
      const v = (f) => Number(tr.querySelector(`input[data-row-id="${id}"][data-field="${f}"]`)?.value || 0);
      sum.rows++;
      sum.coffee += v('coffee_count');
      sum.pepper += v('pepper_count');
      sum.durian += v('durian_count');
      sum.areca += v('areca_count');
      sum.other_fruit += v('other_fruit_count');
    });
    setTotalsText(sum);
  };
  const markDirty = (rowId) => {
    dirtyIds.add(Number(rowId));
    tbody.querySelector(`tr[data-row-id="${rowId}"]`)?.classList.add('row-dirty');
    syncDirtyUi();
  };
  const collectRowPayload = (rowId) => {
    const g = (f) => Math.max(0, Number(tbody.querySelector(`input[data-row-id="${rowId}"][data-field="${f}"]`)?.value || 0));
    return {
      id: Number(rowId),
      coffee_count: g('coffee_count'), pepper_count: g('pepper_count'), durian_count: g('durian_count'),
      areca_count: g('areca_count'), other_fruit_count: g('other_fruit_count'),
      note: tbody.querySelector(`input[data-row-note="${rowId}"]`)?.value || '',
    };
  };
  const saveAllDirty = async (idsToSave = null) => {
    const ids = idsToSave || Array.from(dirtyIds);
    if (!ids.length) return showToast('Chưa có thay đổi nào cần lưu.');
    const payloadRows = ids.map(id => collectRowPayload(id));
    try {
      if (saveAllBtn) { saveAllBtn.disabled = true; saveAllBtn.textContent = 'Đang lưu...'; }
      const res = await apiCall(`/api/plots/${encodeURIComponent(plotId)}/rows/bulk`, 'PUT', { rows: payloadRows });
      ids.forEach(id => {
        dirtyIds.delete(id);
        tbody.querySelector(`tr[data-row-id="${id}"]`)?.classList.remove('row-dirty');
      });
      syncDirtyUi();
      showToast(res.message || `Đã lưu nhanh ${payloadRows.length} hàng cây!`);
      await loadBootstrapData();
    } catch (err) {
      showToast(err.message || 'Không lưu được hàng cây!', true);
    } finally {
      if (saveAllBtn) saveAllBtn.disabled = false;
    }
  };
  if (saveAllBtn) {
    saveAllBtn.onclick = () => saveAllDirty();
  }

  const applyBulk = async (saveNow = false) => {
    const field = document.getElementById('rows-bulk-field')?.value || 'pepper_count';
    const qty = Math.max(0, Number(document.getElementById('rows-bulk-qty')?.value || 0));
    const fromN = Math.max(1, Number(document.getElementById('rows-bulk-from')?.value || 1));
    const toN = Math.max(fromN, Number(document.getElementById('rows-bulk-to')?.value || 999));
    const matchedIds = [];
    tbody.querySelectorAll('tr[data-row-id]').forEach(tr => {
      const rn = Number(tr.dataset.rowNumber || 0);
      if (rn < fromN || rn > toN) return;
      const rid = Number(tr.dataset.rowId);
      const inp = tr.querySelector(`input[data-row-id="${rid}"][data-field="${field}"]`);
      if (inp) {
        inp.value = String(qty);
        dirtyIds.add(rid);
        tr.classList.add('row-dirty');
        matchedIds.push(rid);
      }
    });
    if (!matchedIds.length) return showToast(`Không có hàng nào trong khoảng ${fromN}–${toN}!`, true);
    syncDirtyUi();
    if (saveNow) await saveAllDirty(matchedIds);
    else showToast(`Đã điền ${qty} cho ${matchedIds.length} hàng — bấm "Lưu tất cả" để ghi nhận!`);
  };
  const bApply = document.getElementById('btn-rows-bulk-apply');
  const bSave = document.getElementById('btn-rows-bulk-save');
  if (bApply) bApply.onclick = () => applyBulk(false);
  if (bSave) bSave.onclick = () => applyBulk(true);

  tbody.innerHTML = rowsArr.map(rw => `
    <tr data-row-id="${rw.id}" data-row-number="${rw.row_number}">
      <td style="white-space:nowrap;"><strong>${escapeHtml(rw.row_label)}</strong></td>
      <td>${makeQtyControl('coffee_count', rw.coffee_count, rw.id)}</td>
      <td>${makeQtyControl('pepper_count', rw.pepper_count, rw.id)}</td>
      <td>${makeQtyControl('durian_count', rw.durian_count, rw.id)}</td>
      <td>${makeQtyControl('areca_count', rw.areca_count, rw.id)}</td>
      <td>${makeQtyControl('other_fruit_count', rw.other_fruit_count, rw.id)}</td>
      <td><input type="text" class="form-control" data-row-note="${rw.id}" value="${(rw.note || '').replace(/"/g, '&quot;')}" style="padding:3px 6px;font-size:12px;min-width:120px;" /></td>
      <td style="white-space:nowrap;" data-row-actions="${rw.id}">
        <span class="row-act-main">
          <button class="btn btn-secondary btn-sm" data-walk-row="${rw.row_number}" title="Đi tới hàng này trên bản đồ 5D">🚶</button>
          <button class="btn btn-primary btn-sm" data-save-row="${rw.id}" title="Lưu hàng này">💾</button>
          <button class="btn btn-danger btn-sm" data-del-row="${rw.id}" title="Xóa hàng này">✕</button>
        </span>
        <span class="row-act-confirm" style="display:none;gap:4px;align-items:center;">
          <button class="btn btn-danger btn-sm" data-del-ok="${rw.id}" style="padding:2px 7px;font-size:11.5px;">OK</button>
          <button class="btn btn-secondary btn-sm" data-del-cancel="${rw.id}" style="padding:2px 7px;font-size:11.5px;">Huỷ</button>
        </span>
      </td>
    </tr>
  `).join('');
  syncDirtyUi();

  // Bấm −/+ cập nhật tức thì 0 ms (không giật/chậm mạng); giữ Shift để tăng/giảm 5 cây!
  tbody.querySelectorAll('[data-step-btn]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const rowId = Number(btn.dataset.rowId);
      const input = tbody.querySelector(`input[data-row-id="${rowId}"][data-field="${btn.dataset.field}"]`);
      if (input) {
        const mult = e.shiftKey ? 5 : 1;
        input.value = String(Math.max(0, Number(input.value || 0) + Number(btn.dataset.delta) * mult));
        markDirty(rowId);
      }
    });
  });
  tbody.querySelectorAll('input.row-qty-input, input[data-row-note]').forEach(inp => {
    inp.addEventListener('input', () => {
      const rid = Number(inp.dataset.rowId || inp.dataset.rowNote);
      if (rid) markDirty(rid);
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveAllDirty();
      }
    });
  });
  tbody.querySelectorAll('[data-walk-row]').forEach(btn => btn.addEventListener('click', () => {
    const rowNo = Number(btn.dataset.walkRow || 1);
    closeModal('modal-rows');
    state.activeRowsPlotId = null;
    switchTab('tab-overview');
    const navPlot = document.getElementById('nav5d-plot');
    if (navPlot) navPlot.value = plotId;
    syncNav5dRowOptions(plotId, rowNo);
    setTimeout(() => state.farm3d?.goToTreeRow(plotId, rowNo), 80);
  }));
  tbody.querySelectorAll('[data-save-row]').forEach(btn => btn.addEventListener('click', () => saveAllDirty([Number(btn.dataset.saveRow)])));
  // Xác nhận xóa hàng ngay TẠI DÒNG (KHÔNG tạo popup trên đầu trình duyệt!)
  tbody.querySelectorAll('[data-del-row]').forEach(btn => btn.addEventListener('click', () => {
    const cell = tbody.querySelector(`[data-row-actions="${btn.dataset.delRow}"]`);
    if (!cell) return;
    cell.querySelector('.row-act-main').style.display = 'none';
    cell.querySelector('.row-act-confirm').style.display = 'inline-flex';
  }));
  tbody.querySelectorAll('[data-del-cancel]').forEach(btn => btn.addEventListener('click', () => {
    const cell = tbody.querySelector(`[data-row-actions="${btn.dataset.delCancel}"]`);
    if (!cell) return;
    cell.querySelector('.row-act-confirm').style.display = 'none';
    cell.querySelector('.row-act-main').style.display = '';
  }));
  tbody.querySelectorAll('[data-del-ok]').forEach(btn => btn.addEventListener('click', async () => {
    const res = await apiCall(`/api/rows/${btn.dataset.delOk}`, 'DELETE');
    showToast(res.message);
    await loadBootstrapData();
  }));
}

function makeQtyControl(field, val, rowId) {
  return `<div class="row-qty-box">
    <button type="button" class="row-qty-btn" data-step-btn="1" data-row-id="${rowId}" data-field="${field}" data-delta="-1">−</button>
    <input type="number" min="0" class="row-qty-input" data-row-id="${rowId}" data-field="${field}" value="${val || 0}" />
    <button type="button" class="row-qty-btn" data-step-btn="1" data-row-id="${rowId}" data-field="${field}" data-delta="1">+</button>
  </div>`;
}

async function saveRowChanges(rowId, tbody) {
  const g = (f) => Number(tbody.querySelector(`input[data-row-id="${rowId}"][data-field="${f}"]`)?.value || 0);
  await apiCall(`/api/rows/${rowId}`, 'PUT', {
    coffee_count: g('coffee_count'), pepper_count: g('pepper_count'), durian_count: g('durian_count'),
    areca_count: g('areca_count'), other_fruit_count: g('other_fruit_count'),
    note: tbody.querySelector(`input[data-row-note="${rowId}"]`)?.value || '',
  });
  showToast('Đã cập nhật số lượng cây trên hàng!');
  await loadBootstrapData();
}

// ==================== TAB CHI PHÍ ====================

function renderCostTab() {
  const es = state.data.expense_summary || {};
  const pnl = state.data.pnl_summary || {};
  const dep = state.data.depreciation_summary || { items: [], total_allocated_season_vnd: 0, total_original_cost_vnd: 0, total_remaining_value_vnd: 0 };
  const led = state.data.inventory_ledger || { total_stock_value_vnd: 0 };
  const totalCost = Number(pnl.total_all_cost_vnd || 0);

  // Tab 1: TỔNG QUAN (4 nhóm: Cà phê, Hồ tiêu, Sầu riêng, Dùng chung)
  const overviewPill = document.getElementById('cost-overview-total-pill');
  if (overviewPill) overviewPill.textContent = `Tổng: ${fmtVnd(totalCost)}`;

  // Tính chi tiết tách 3 khu cà phê + cà phê chung
  const coffeeSub = { SHARED: 0, 'LOT-CF-GIA': 0, 'LOT-CF-TRUNG': 0, 'LOT-CF-NHO': 0 };
  const addCoffeePart = (plotId, amt) => {
    const v = Number(amt || 0);
    if (plotId && Object.prototype.hasOwnProperty.call(coffeeSub, plotId)) coffeeSub[plotId] += v;
    else coffeeSub.SHARED += v;
  };
  (state.data.material_issues || []).forEach(i => {
    const tt = String(i.target_type || '').toUpperCase();
    if (tt === 'PLOT') addCoffeePart(i.target_ref, i.total_cost_vnd);
    else if (tt === 'CROP' && i.target_ref === 'COFFEE') addCoffeePart('SHARED', i.total_cost_vnd);
  });
  (state.data.expenses || []).forEach(e => {
    if (Number(e.migrated_to_inventory || 0) === 1 || Number(e.is_fixed_asset || 0) === 1) return;
    if (e.target_scope === 'COFFEE') addCoffeePart(e.plot_id, e.total_amount_vnd);
  });
  (state.data.care_logs || []).forEach(c => {
    if (!c.target_scope || c.target_scope === 'COFFEE') addCoffeePart(c.plot_id, c.total_cost_vnd);
  });

  const scopeGroups = [
    { key: 'COFFEE', label: 'Cà phê', amount: Number(es.COFFEE || 0) + Number(pnl.total_care_logs_cost_vnd || 0), targetSub: 'sub-expenses', scopeFilter: 'COFFEE' },
    { key: 'PEPPER', label: 'Hồ tiêu', amount: Number(es.PEPPER || 0), targetSub: 'sub-expenses', scopeFilter: 'PEPPER' },
    { key: 'DURIAN', label: 'Sầu riêng', amount: Number(es.DURIAN || 0), targetSub: 'sub-expenses', scopeFilter: 'DURIAN' },
    { key: 'WHOLE_FARM', label: 'Dùng chung toàn trang trại', amount: Number(es.WHOLE_FARM || 0), targetSub: 'sub-expenses', scopeFilter: 'WHOLE_FARM' },
  ];
  const cardsBox = document.getElementById('expense-summary-cards');
  if (cardsBox) {
    cardsBox.innerHTML = scopeGroups.map(g => {
      const pct = totalCost > 0 ? Math.round((g.amount / totalCost) * 100) : 0;
      let subMeta = `${pct}% tổng chi phí tính lãi / lỗ`;
      if (g.key === 'COFFEE') {
        const cfParts = [
          coffeeSub.SHARED > 0 ? `Chung: ${fmtVnd(coffeeSub.SHARED)}` : '',
          coffeeSub['LOT-CF-GIA'] > 0 ? `Cà già: ${fmtVnd(coffeeSub['LOT-CF-GIA'])}` : '',
          coffeeSub['LOT-CF-TRUNG'] > 0 ? `Cà trung: ${fmtVnd(coffeeSub['LOT-CF-TRUNG'])}` : '',
          coffeeSub['LOT-CF-NHO'] > 0 ? `Cà nhỏ: ${fmtVnd(coffeeSub['LOT-CF-NHO'])}` : '',
        ].filter(Boolean);
        if (cfParts.length) subMeta += ` • ${cfParts.join(' • ')}`;
      }
      return `<button type="button" class="cost-scope-card" data-jump-scope="${g.scopeFilter}">
        <div class="cost-scope-row"><span class="cost-scope-name">${escapeHtml(g.label)}</span><span class="cost-scope-val">${fmtVnd(g.amount)}</span></div>
        <div class="cost-bar-track"><div class="cost-bar-fill" style="width:${pct}%"></div></div>
        <div class="cost-scope-meta">${escapeHtml(subMeta)}</div>
      </button>`;
    }).join('');
    cardsBox.querySelectorAll('[data-jump-scope]').forEach(btn => btn.addEventListener('click', () => {
      state.expenseScopeFilter = btn.dataset.jumpScope;
      const sel = document.getElementById('expense-filter-scope');
      if (sel) sel.value = btn.dataset.jumpScope;
      switchCostSubTab('sub-expenses');
      renderCostTab();
    }));
  }

  const ovBreakdown = document.getElementById('cost-overview-breakdown');
  if (ovBreakdown) {
    const bRows = [
      ['Xuất dùng vật tư tiêu hao', 'Tính theo bình quân gia quyền', pnl.issued_material_cost_vnd || 0],
      ['Khấu hao tài sản cố định', `${dep.count || 0} tài sản (còn lại ${fmtVnd(dep.total_remaining_value_vnd || 0)})`, dep.total_allocated_season_vnd || 0],
      ['Khấu hao sửa chữa MMTB', `${(dep.repair_items || []).length} lần sửa chữa`, dep.total_repair_cost_vnd || 0],
      ['Lỗ báo hỏng / thanh lý TS', 'GTCL trừ tiền thu hồi', pnl.total_damage_loss_vnd || 0],
      ['Chi phí dùng ngay', 'Không qua kho, không khấu hao', pnl.direct_operating_expenses_vnd || 0],
      ['Nhật ký canh tác', 'Công chăm sóc theo từng khu', pnl.total_care_logs_cost_vnd || 0],
    ];
    const ovSum = bRows.reduce((a, [, , v]) => a + Number(v || 0), 0);
    ovBreakdown.innerHTML = bRows.map(([lbl, note, v]) => `
      <tr>
        <td><strong>${escapeHtml(lbl)}</strong></td>
        <td class="col-hide-sm" style="color:var(--text-dim);">${escapeHtml(note)}</td>
        <td class="num-col">${fmtVnd(v)}</td>
      </tr>
    `).join('') + `
      <tr class="tp-total-row">
        <td>Tổng cộng chi phí tính lãi / lỗ</td>
        <td class="col-hide-sm">Cộng 6 nguồn chi phí</td>
        <td class="num-col">${fmtVnd(ovSum)}</td>
      </tr>
    `;
  }
  const stockNote = document.getElementById('cost-overview-stock-note');
  if (stockNote) {
    stockNote.innerHTML = `Giá trị vật tư đang còn tồn kho: <strong>${fmtVnd(led.total_stock_value_vnd || 0)}</strong> (chưa tính vào chi phí cho tới khi xuất dùng).`;
  }

  // Tab 3: CHI PHÍ DÙNG NGAY (lược cột phụ, bấm dòng mở Detail Drawer)
  const expTbody = document.getElementById('expenses-tbody');
  const expList = (state.data.expenses || []).filter(e => {
    const isFixed = Number(e.is_fixed_asset || 0) === 1 && Number(e.useful_life_years || 1) >= 2;
    const isMigrated = Number(e.migrated_to_inventory || 0) === 1;
    if (isFixed || isMigrated) return false;
    return state.expenseScopeFilter === 'ALL' || e.target_scope === state.expenseScopeFilter;
  });
  if (expTbody) {
    const expSum = expList.reduce((a, e) => a + Number(e.total_amount_vnd || 0), 0);
    expTbody.innerHTML = expList.length
      ? expList.map(e => `
          <tr class="cost-row-clickable" data-exp-row="${escapeHtml(e.id)}">
            <td style="white-space:nowrap;">${escapeHtml(e.expense_date)}</td>
            <td><strong>${escapeHtml(e.item_name)}</strong></td>
            <td class="col-hide-sm">${getCatLabel(e.target_scope, 'REVENUE')}</td>
            <td class="num-col"><strong>${fmtVnd(e.total_amount_vnd)}</strong></td>
          </tr>
        `).join('') + `
          <tr class="tp-total-row">
            <td colspan="2">Tổng cộng chi phí dùng ngay (${expList.length} khoản)</td>
            <td class="col-hide-sm"></td>
            <td class="num-col">${fmtVnd(expSum)}</td>
          </tr>`
      : `<tr><td colspan="4" style="text-align:center;color:var(--text-dim);padding:20px;">Chưa có chi phí dùng ngay nào. Bấm <strong>"+ Thêm"</strong> để ghi nhận.</td></tr>`;

    expTbody.querySelectorAll('[data-exp-row]').forEach(tr => tr.addEventListener('click', () => {
      const e = expList.find(x => x.id === tr.dataset.expRow);
      if (!e) return;
      openCostDrawer(e.item_name, [
        ['Ngày chi', e.expense_date],
        ['Nhóm chi phí', getCatLabel(e.target_scope, 'REVENUE').replace(/<[^>]+>/g, '')],
        ['Hạng mục', getCatLabel(e.category, 'EXPENSE').replace(/<[^>]+>/g, '')],
        ['Số lượng × Đơn giá', `${fmtNum(e.quantity)} ${e.unit} × ${fmtVnd(e.unit_price_vnd)}/${e.price_unit || e.unit}`],
        ['Thành tiền', fmtVnd(e.total_amount_vnd)],
        ['Ghi chú', e.note || '—'],
      ], '', `<button type="button" class="btn btn-secondary" id="cd-edit-exp">Sửa</button><button type="button" class="btn btn-danger" id="cd-del-exp">Xóa</button>`);
      document.getElementById('cd-edit-exp')?.addEventListener('click', () => { closeCostDrawer(); openEditExpenseModal(e.id); });
      document.getElementById('cd-del-exp')?.addEventListener('click', async () => {
        if (!confirm(`Chuyển "${e.item_name}" (${fmtVnd(e.total_amount_vnd)}) vào Thùng rác?`)) return;
        const res = await apiCall(`/api/expenses/${e.id}`, 'DELETE');
        closeCostDrawer(); showToast(res.message); await loadBootstrapData();
      });
    }));
  }

  // Render 4 thẻ KPI & danh sách Tài sản cố định (v6.14.0)
  const allDepItems = (dep.items || []).filter(fa => state.expenseScopeFilter === 'ALL' || fa.target_scope === state.expenseScopeFilter);
  const allRepItems = (dep.repair_items || []).filter(r => state.expenseScopeFilter === 'ALL' || r.target_scope === state.expenseScopeFilter);

  const sumOrig = allDepItems.reduce((a, x) => a + Number(x.total_amount_vnd || 0), 0);
  const sumAcc = allDepItems.reduce((a, x) => a + Number(x.accumulated_depreciation_vnd || 0), 0);
  const sumRem = allDepItems.reduce((a, x) => a + Number(x.remaining_value_vnd || 0), 0);
  const isMonthView = state.month && state.month !== 'ALL';
  const monthAssetCharge = isMonthView
    ? allDepItems.reduce((a, x) => a + Number(x.allocated_season_vnd || 0), 0)
    : allDepItems.reduce((a, x) => a + ((x.asset_status === 'DISPOSED' || x.asset_status === 'DONE') ? 0 : Number(x.monthly_depreciation_vnd || 0)), 0);
  const monthRepairCharge = isMonthView
    ? allRepItems.reduce((a, r) => a + Number(r.allocated_season_vnd || 0), 0)
    : allRepItems.reduce((a, r) => a + (r.is_fully_amortized ? 0 : Number(r.monthly_amortization_vnd || 0)), 0);

  const akOrig = document.getElementById('akpi-orig');
  const akOrigSub = document.getElementById('akpi-orig-sub');
  const akAcc = document.getElementById('akpi-acc');
  const akAccSub = document.getElementById('akpi-acc-sub');
  const akRem = document.getElementById('akpi-rem');
  const akMonth = document.getElementById('akpi-month');
  const akMonthSub = document.getElementById('akpi-month-sub');
  if (akOrig) akOrig.textContent = fmtVnd(sumOrig);
  if (akOrigSub) akOrigSub.textContent = `${allDepItems.length} tài sản`;
  if (akAcc) akAcc.textContent = fmtVnd(sumAcc);
  if (akAccSub) akAccSub.textContent = sumOrig > 0 ? `${Math.min(100, Math.round((sumAcc / sumOrig) * 100))}% tổng nguyên giá` : 'Lũy kế đến kỳ xem';
  if (akRem) akRem.textContent = fmtVnd(sumRem);
  if (akMonth) akMonth.textContent = fmtVnd(monthAssetCharge + monthRepairCharge);
  if (akMonthSub) akMonthSub.textContent = `TS ${fmtVnd(monthAssetCharge)} + SC ${fmtVnd(monthRepairCharge)}`;

  const depPill = document.getElementById('depreciation-total-pill');
  if (depPill) depPill.textContent = `Khấu hao kỳ này: ${fmtVnd(dep.total_allocated_season_vnd || 0)}`;

  // Lọc theo tìm kiếm & trạng thái
  const qAsset = (state.assetSearch || '').trim().toLowerCase();
  const stFilter = state.assetStatusFilter || 'ALL';
  const filteredDepItems = allDepItems.filter(fa => {
    const stKey = fa.asset_status || ((Number(fa.active_quantity ?? fa.quantity ?? 1) <= 0) ? 'DISPOSED' : 'ACTIVE');
    if (stFilter !== 'ALL' && stKey !== stFilter) return false;
    if (qAsset && !String(fa.item_name || '').toLowerCase().includes(qAsset)) return false;
    return true;
  });

  // Cập nhật pill active
  document.querySelectorAll('#asset-status-filter [data-ast-st]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.astSt === stFilter);
  });

  const depTbody = document.getElementById('depreciation-tbody');
  const depMobile = document.getElementById('depreciation-mobile-list');
  const emptyMsg = allDepItems.length
    ? 'Không tìm thấy tài sản phù hợp bộ lọc.'
    : 'Chưa có tài sản cố định nào. Xuất kho <strong>"Tài sản dùng lâu"</strong> hoặc chọn <strong>"+ Thêm" → "Chi phí / Tài sản"</strong>.';

  if (depTbody) {
    const depTotM = filteredDepItems.reduce((a, x) => a + Number(x.monthly_depreciation_vnd || 0), 0);
    const depTotAcc = filteredDepItems.reduce((a, x) => a + Number(x.accumulated_depreciation_vnd || 0), 0);
    const depTotRem = filteredDepItems.reduce((a, x) => a + Number(x.remaining_value_vnd || 0), 0);
    depTbody.innerHTML = filteredDepItems.length
      ? filteredDepItems.map(fa => {
          const stKey = fa.asset_status || ((Number(fa.active_quantity ?? fa.quantity ?? 1) <= 0) ? 'DISPOSED' : 'ACTIVE');
          const stMeta = ASSET_STATUS_META[stKey] || ASSET_STATUS_META.ACTIVE;
          const isDisposed = stKey === 'DISPOSED';
          const monthsTotal = Number(fa.useful_life_months || (Number(fa.useful_life_years || 1) * 12));
          const monthsDone = Number(fa.months_depreciated || 0);
          const monthsRem = Number(fa.months_remaining ?? Math.max(0, monthsTotal - monthsDone));
          const pct = Number(fa.depreciated_pct ?? (monthsTotal > 0 ? Math.min(100, Math.round((monthsDone / monthsTotal) * 100)) : 0));
          const startStr = fa.depreciation_start_ym || fa.expense_date || String(fa.depreciation_start_year || '');
          const repSpent = Number(fa.total_repair_spent_vnd || 0);
          return `
          <tr class="cost-row-clickable" data-dep-row="${escapeHtml(fa.id)}">
            <td><strong>${escapeHtml(fa.item_name)}</strong> <span class="tp-row-cue">Xem ›</span><span class="cell-sub-clean">NG ${fmtVnd(fa.total_amount_vnd)}${repSpent > 0 ? ` • Đã sửa ${fmtVnd(repSpent)}` : ''}</span></td>
            <td style="white-space:nowrap;">${escapeHtml(startStr)}</td>
            <td class="num-col" style="white-space:nowrap;">${monthsTotal} tháng</td>
            <td class="num-col" style="white-space:nowrap;">${fmtVnd(fa.monthly_depreciation_vnd || 0)}</td>
            <td class="num-col" style="min-width:145px;">
              <div><strong>${fmtVnd(fa.accumulated_depreciation_vnd)}</strong></div>
              <div class="cell-sub-clean">${monthsDone} tháng</div>
              <div class="asset-prog-wrap">
                <div class="asset-prog-bar"><div class="asset-prog-fill ${stMeta.cls}" style="width:${pct}%"></div></div>
                <span class="asset-prog-pct">${pct}%</span>
              </div>
            </td>
            <td class="num-col" style="white-space:nowrap;">
              <div><strong>${fmtVnd(fa.remaining_value_vnd)}</strong></div>
              <div class="cell-sub-clean">${monthsRem} tháng</div>
            </td>
            <td><span class="asset-status-badge ${stMeta.cls}">${stMeta.label}</span></td>
            <td class="num-col" style="white-space:nowrap;">
              <div class="asset-row-actions">
                <button type="button" class="btn btn-primary btn-sm" data-ae-repair="${escapeHtml(fa.id)}" ${isDisposed ? 'disabled' : ''}>Sửa chữa</button>
                <button type="button" class="btn btn-secondary btn-sm" data-ae-damage="${escapeHtml(fa.id)}" ${isDisposed ? 'disabled' : ''}>Báo hỏng</button>
              </div>
            </td>
          </tr>
        `;
        }).join('') + `
          <tr class="tp-total-row">
            <td colspan="3">Tổng cộng (${filteredDepItems.length} tài sản)</td>
            <td class="num-col">${fmtVnd(depTotM)}</td>
            <td class="num-col">${fmtVnd(depTotAcc)}</td>
            <td class="num-col">${fmtVnd(depTotRem)}</td>
            <td colspan="2"></td>
          </tr>`
      : `<tr><td colspan="8" style="text-align:center;color:var(--text-dim);padding:20px;">${emptyMsg}</td></tr>`;

    depTbody.querySelectorAll('[data-ae-repair]').forEach(btn => btn.addEventListener('click', (ev) => { ev.stopPropagation(); openAssetEventModal(btn.dataset.aeRepair, 'REPAIR'); }));
    depTbody.querySelectorAll('[data-ae-damage]').forEach(btn => btn.addEventListener('click', (ev) => { ev.stopPropagation(); openAssetEventModal(btn.dataset.aeDamage, 'HOLD_BROKEN'); }));
    depTbody.querySelectorAll('[data-dep-row]').forEach(tr => tr.addEventListener('click', () => {
      const fa = filteredDepItems.find(x => x.id === tr.dataset.depRow);
      if (fa) openAssetDetailDrawer(fa);
    }));
  }

  if (depMobile) {
    depMobile.innerHTML = filteredDepItems.map(fa => {
      const stKey = fa.asset_status || ((Number(fa.active_quantity ?? fa.quantity ?? 1) <= 0) ? 'DISPOSED' : 'ACTIVE');
      const stMeta = ASSET_STATUS_META[stKey] || ASSET_STATUS_META.ACTIVE;
      const isDisposed = stKey === 'DISPOSED';
      const monthsTotal = Number(fa.useful_life_months || (Number(fa.useful_life_years || 1) * 12));
      const monthsDone = Number(fa.months_depreciated || 0);
      const monthsRem = Number(fa.months_remaining ?? Math.max(0, monthsTotal - monthsDone));
      const pct = Number(fa.depreciated_pct ?? (monthsTotal > 0 ? Math.min(100, Math.round((monthsDone / monthsTotal) * 100)) : 0));
      const startStr = fa.depreciation_start_ym || fa.expense_date || String(fa.depreciation_start_year || '');
      return `
      <div class="asset-m-card" data-dep-mcard="${escapeHtml(fa.id)}">
        <div class="asset-m-top">
          <div>
            <strong>${escapeHtml(fa.item_name)}</strong> <span class="tp-row-cue">Xem ›</span>
            <div class="cell-sub-clean">Bắt đầu ${escapeHtml(startStr)} • ${monthsTotal} tháng • ${fmtVnd(fa.monthly_depreciation_vnd || 0)}/tháng</div>
          </div>
          <span class="asset-status-badge ${stMeta.cls}">${stMeta.label}</span>
        </div>
        <div class="asset-m-grid">
          <div><div class="asset-m-lbl">Đã khấu hao</div><strong>${fmtVnd(fa.accumulated_depreciation_vnd)}</strong> <span class="cell-sub-clean">(${monthsDone} th)</span></div>
          <div style="text-align:right;"><div class="asset-m-lbl">Còn lại</div><strong>${fmtVnd(fa.remaining_value_vnd)}</strong> <span class="cell-sub-clean">(${monthsRem} th)</span></div>
        </div>
        <div class="asset-prog-wrap">
          <div class="asset-prog-bar"><div class="asset-prog-fill ${stMeta.cls}" style="width:${pct}%"></div></div>
          <span class="asset-prog-pct">${pct}%</span>
        </div>
        <div class="asset-m-actions">
          <button type="button" class="btn btn-primary btn-sm" data-ae-repair="${escapeHtml(fa.id)}" ${isDisposed ? 'disabled' : ''}>Sửa chữa</button>
          <button type="button" class="btn btn-secondary btn-sm" data-ae-damage="${escapeHtml(fa.id)}" ${isDisposed ? 'disabled' : ''}>Báo hỏng</button>
        </div>
      </div>
    `;
    }).join('') || `<div style="text-align:center;color:var(--text-dim);padding:18px;border:1px dashed var(--border-subtle);border-radius:10px;">${emptyMsg}</div>`;

    depMobile.querySelectorAll('[data-ae-repair]').forEach(btn => btn.addEventListener('click', (ev) => { ev.stopPropagation(); openAssetEventModal(btn.dataset.aeRepair, 'REPAIR'); }));
    depMobile.querySelectorAll('[data-ae-damage]').forEach(btn => btn.addEventListener('click', (ev) => { ev.stopPropagation(); openAssetEventModal(btn.dataset.aeDamage, 'HOLD_BROKEN'); }));
    depMobile.querySelectorAll('[data-dep-mcard]').forEach(card => card.addEventListener('click', () => {
      const fa = filteredDepItems.find(x => x.id === card.dataset.depMcard);
      if (fa) openAssetDetailDrawer(fa);
    }));
  }

  // Render mục riêng: Khấu hao sửa chữa máy móc thiết bị (v6.14.0: 6 cột có Đã phân bổ & Còn lại)
  const repPill = document.getElementById('repair-amort-total-pill');
  const repTbody = document.getElementById('repair-amort-tbody');
  if (repPill) repPill.textContent = `Phân bổ kỳ này: ${fmtVnd(dep.total_repair_cost_vnd || 0)}`;
  if (repTbody) {
    const repTotCost = allRepItems.reduce((a, r) => a + Number(r.repair_cost_vnd || 0), 0);
    const repTotM = allRepItems.reduce((a, r) => a + Number(r.monthly_amortization_vnd || 0), 0);
    const repTotAcc = allRepItems.reduce((a, r) => a + Number(r.accumulated_amortized_vnd || 0), 0);
    const repTotRem = allRepItems.reduce((a, r) => a + Number(r.remaining_value_vnd || 0), 0);
    repTbody.innerHTML = allRepItems.length
      ? allRepItems.map((r, idx) => `
          <tr class="cost-row-clickable" data-rep-idx="${idx}">
            <td><strong>${escapeHtml(r.asset_name)}</strong><span class="cell-sub-clean">${escapeHtml(r.repair_content || r.reason || 'Sửa chữa')}</span></td>
            <td class="col-hide-sm" style="white-space:nowrap;">${escapeHtml(r.repair_date)}<span class="cell-sub-clean">${r.allocation_months} tháng</span></td>
            <td class="num-col col-hide-sm" style="white-space:nowrap;">${fmtVnd(r.repair_cost_vnd)}</td>
            <td class="num-col col-hide-sm" style="white-space:nowrap;">${fmtVnd(r.monthly_amortization_vnd)}</td>
            <td class="num-col" style="white-space:nowrap;"><strong>${fmtVnd(r.accumulated_amortized_vnd)}</strong><span class="cell-sub-clean">${r.months_amortized ?? 0}/${r.allocation_months} tháng</span></td>
            <td class="num-col" style="white-space:nowrap;"><strong>${fmtVnd(r.remaining_value_vnd)}</strong></td>
          </tr>
        `).join('') + `
          <tr class="tp-total-row">
            <td colspan="2">Tổng cộng (${allRepItems.length} lần sửa chữa)</td>
            <td class="num-col col-hide-sm">${fmtVnd(repTotCost)}</td>
            <td class="num-col col-hide-sm">${fmtVnd(repTotM)}</td>
            <td class="num-col">${fmtVnd(repTotAcc)}</td>
            <td class="num-col">${fmtVnd(repTotRem)}</td>
          </tr>`
      : `<tr><td colspan="6" style="text-align:center;color:var(--text-dim);padding:16px;">Chưa có khoản khấu hao sửa chữa máy móc thiết bị nào.</td></tr>`;
    repTbody.querySelectorAll('[data-rep-idx]').forEach(tr => tr.addEventListener('click', () => {
      const r = allRepItems[Number(tr.dataset.repIdx)];
      if (!r) return;
      openCostDrawer(`Khấu hao sửa chữa — ${r.asset_name}`, [
        ['Tài sản được sửa', r.asset_name],
        ['Ngày hỏng / Ngày sửa', `${r.damage_date} / ${r.repair_date}`],
        ['Nội dung sửa chữa', r.repair_content || '—'],
        ['Lý do hỏng', r.reason || '—'],
        ['Tổng chi phí sửa', fmtVnd(r.repair_cost_vnd)],
        ['Số tháng phân bổ', `${r.allocation_months} tháng (${r.start_ym} → ${r.end_ym})`],
        ['Mức phân bổ / tháng', fmtVnd(r.monthly_amortization_vnd)],
        ['Phân bổ kỳ này', fmtVnd(r.allocated_season_vnd)],
        ['Đã phân bổ lũy kế', `${fmtVnd(r.accumulated_amortized_vnd)} (${r.months_amortized ?? 0}/${r.allocation_months} th)`],
        ['Còn lại', fmtVnd(r.remaining_value_vnd)],
      ], 'Tài sản gốc vẫn tiếp tục khấu hao bình thường song song với khoản sửa chữa này.');
    }));
  }

  // Render lịch sử Báo hỏng & Sửa chữa TSCĐ (v6.14.0: hỗ trợ HOLD_BROKEN | REPAIR | DAMAGE)
  const aeTbody = document.getElementById('asset-events-tbody');
  if (aeTbody) {
    const evs = state.data.asset_events || [];
    const aeTotLoss = evs.reduce((a, ev) => a + (ev.event_type === 'DAMAGE' ? Number(ev.loss_vnd || 0) : 0), 0);
    const aeTotRep = evs.reduce((a, ev) => a + (ev.event_type === 'REPAIR' ? Number(ev.repair_cost_vnd || 0) : 0), 0);
    const aeTotGain = evs.reduce((a, ev) => a + (ev.event_type === 'DAMAGE' ? Number(ev.gain_vnd || 0) : 0), 0);
    const aeSummaryTxt = [
      aeTotLoss > 0 ? `Lỗ ${fmtVnd(aeTotLoss)}` : '',
      aeTotRep > 0 ? `Sửa ${fmtVnd(aeTotRep)}` : '',
      aeTotGain > 0 ? `TN khác +${fmtVnd(aeTotGain)}` : '',
    ].filter(Boolean).join(' • ') || '0 ₫';
    aeTbody.innerHTML = evs.length
      ? evs.map(ev => {
          const isDmg = ev.event_type === 'DAMAGE';
          const isHold = ev.event_type === 'HOLD_BROKEN';
          const badgeCls = isDmg ? 'PEST_ALERT' : (isHold ? 'HARVESTING' : 'NEEDS_CARE');
          const badgeTxt = isDmg ? 'Thanh lý' : (isHold ? 'Đang hỏng (chờ sửa)' : 'Sửa dùng tiếp');
          const impact = isDmg
            ? (ev.loss_vnd > 0 ? `<span class="loss-text-clean">Lỗ ${fmtVnd(ev.loss_vnd)}</span>` : (ev.gain_vnd > 0 ? `<span class="primary-text-clean">TN khác +${fmtVnd(ev.gain_vnd)}</span>` : 'Hòa vốn'))
            : (isHold ? '<span style="color:var(--tp-warn);">Chờ sửa</span>' : `Sửa ${fmtVnd(ev.repair_cost_vnd)} (${ev.allocation_months || 1} th)`);
          return `<tr class="cost-row-clickable" data-ae-row="${escapeHtml(ev.id)}">
            <td style="white-space:nowrap;">${escapeHtml(ev.event_date)}</td>
            <td><strong>${escapeHtml(ev.asset_name || ev.asset_expense_id)}</strong><span class="cell-sub-clean">${escapeHtml(ev.repair_content || ev.reason || '')}</span></td>
            <td class="col-hide-sm"><span class="badge ${badgeCls}">${badgeTxt}</span></td>
            <td class="num-col">${impact}</td>
          </tr>`;
        }).join('') + `
          <tr class="tp-total-row">
            <td colspan="3">Tổng cộng (${evs.length} sự kiện)</td>
            <td class="num-col">${aeSummaryTxt}</td>
          </tr>`
      : `<tr><td colspan="4" style="text-align:center;color:var(--text-dim);padding:16px;">Chưa có sự kiện báo hỏng hay sửa chữa nào.</td></tr>`;
    aeTbody.querySelectorAll('[data-ae-row]').forEach(tr => tr.addEventListener('click', () => {
      const ev = evs.find(x => x.id === tr.dataset.aeRow);
      if (!ev) return;
      const isDmg = ev.event_type === 'DAMAGE';
      const isHold = ev.event_type === 'HOLD_BROKEN';
      const title = isDmg ? 'Chi tiết thanh lý tài sản' : (isHold ? 'Chi tiết báo hỏng (chờ sửa)' : 'Chi tiết sửa chữa dùng tiếp');
      const pairs = isDmg
        ? [['Ngày hỏng', ev.event_date], ['Tài sản', ev.asset_name || ev.asset_expense_id], ['Số lượng thanh lý', fmtNum(ev.quantity_damaged)], ['GTCL tại ngày hỏng', fmtVnd(ev.book_value_at_event_vnd)], ['Tiền thu hồi', fmtVnd(ev.recovery_amount_vnd)], [ev.loss_vnd > 0 ? 'Lỗ ghi chi phí' : 'Thu nhập khác', fmtVnd(ev.loss_vnd || ev.gain_vnd || 0)], ['Lý do', ev.reason || '—']]
        : (isHold
          ? [['Ngày hỏng', ev.event_date], ['Tài sản', ev.asset_name || ev.asset_expense_id], ['Số lượng hỏng', fmtNum(ev.quantity_damaged || 1)], ['Lý do', ev.reason || '—']]
          : [['Ngày hỏng / sửa', `${ev.event_date} / ${ev.repair_date || ev.event_date}`], ['Tài sản', ev.asset_name || ev.asset_expense_id], ['Nội dung sửa', ev.repair_content || '—'], ['Tổng tiền sửa', fmtVnd(ev.repair_cost_vnd)], ['Phân bổ', `${ev.allocation_months || 1} tháng (${fmtVnd(ev.monthly_amortization_vnd || ev.repair_cost_vnd)}/tháng)`], ['Ghi chú', ev.note || '—'], ['Lý do', ev.reason || '—']]);
      const note = isDmg ? 'Ngừng trích khấu hao phần đã thanh lý từ tháng sau.' : (isHold ? 'Tài sản đang chờ sửa. Bấm "Sửa chữa" khi hoàn tất để chuyển lại trạng thái Đang dùng.' : 'Đã chuyển sang mục Khấu hao sửa chữa máy móc thiết bị; tài sản gốc vẫn khấu hao như cũ.');
      openCostDrawer(title, pairs, note, `<button type="button" class="btn btn-danger" id="cd-del-ae">Xóa</button>`);
      document.getElementById('cd-del-ae')?.addEventListener('click', async () => {
        if (!confirm('Chuyển sự kiện này vào Thùng rác?')) return;
        const res = await apiCall(`/api/asset-events/${encodeURIComponent(ev.id)}`, 'DELETE');
        closeCostDrawer(); showToast(res.message); await loadBootstrapData();
      });
    }));
  }

  renderInventoryLedgerTab();

  // Tab 4: NHẬT KÝ CANH TÁC
  const logsTbody = document.getElementById('care-logs-tbody');
  const logs = (state.data.care_logs || []).filter(l => state.carePlotFilter === 'ALL' || l.plot_id === state.carePlotFilter);
  if (logsTbody) {
    const logSum = logs.reduce((a, l) => a + Number(l.total_cost_vnd || 0), 0);
    logsTbody.innerHTML = logs.length
      ? logs.map(l => `
          <tr class="cost-row-clickable" data-care-row="${escapeHtml(l.id)}">
            <td style="white-space:nowrap;">${escapeHtml(l.log_date)}</td>
            <td><strong>${escapeHtml(l.plot_code)}</strong></td>
            <td class="col-hide-sm">${escapeHtml(ACTIVITY_LABELS[l.activity_type] || l.activity_type)} — ${escapeHtml(l.title)}</td>
            <td class="num-col"><strong>${fmtVnd(l.total_cost_vnd)}</strong></td>
          </tr>
        `).join('') + `
          <tr class="tp-total-row">
            <td colspan="2">Tổng cộng nhật ký canh tác (${logs.length} dòng)</td>
            <td class="col-hide-sm"></td>
            <td class="num-col">${fmtVnd(logSum)}</td>
          </tr>`
      : `<tr><td colspan="4" style="text-align:center;color:var(--text-dim);padding:20px;">Chưa có nhật ký canh tác nào.</td></tr>`;
    logsTbody.querySelectorAll('[data-care-row]').forEach(tr => tr.addEventListener('click', () => {
      const l = logs.find(x => x.id === tr.dataset.careRow);
      if (!l) return;
      openCostDrawer(l.title || 'Nhật ký canh tác', [
        ['Ngày', l.log_date],
        ['Khu đất', l.plot_code],
        ['Hạng mục', ACTIVITY_LABELS[l.activity_type] || l.activity_type],
        ['Vật tư xuất kho', l.supply_name ? `${l.supply_name} (${l.supply_qty} ${l.supply_unit})` : 'Nhân công'],
        ['Tổng chi phí', fmtVnd(l.total_cost_vnd)],
      ], '', `<button type="button" class="btn btn-danger" id="cd-del-care">Xóa (hoàn tồn)</button>`);
      document.getElementById('cd-del-care')?.addEventListener('click', async () => {
        if (!confirm('Chuyển nhật ký chăm sóc này vào Thùng rác? (Vật tư đã xuất sẽ được hoàn kho)')) return;
        const res = await apiCall(`/api/care-logs/${l.id}`, 'DELETE');
        closeCostDrawer(); showToast(res.message); await loadBootstrapData();
      });
    }));
  }

  const supBanner = document.getElementById('supplies-alert-banner');
  const supBox = document.getElementById('supplies-list-container');
  const suppliesList = state.data.supplies || [];
  const lowSupplies = suppliesList.filter(s => s.is_low_stock);
  if (supBanner) {
    if (lowSupplies.length > 0) {
      supBanner.style.display = '';
      supBanner.className = 'supply-alert-banner';
      supBanner.innerHTML = `
        <div><strong>⚠️ Có ${lowSupplies.length} vật tư sắp hết (dưới ngưỡng cảnh báo):</strong>
          ${lowSupplies.map(s => `<span style="font-weight:700;">${escapeHtml(s.name)}</span> (${fmtNum(s.stock_quantity)} / ${fmtNum(s.min_threshold)} ${escapeHtml(s.unit)})`).join(', ')}
        </div>
        <span style="font-size:12px;opacity:0.9;">Bấm <strong>+ Nhập</strong> để bổ sung kho hoặc <strong>Xóa</strong> nếu không dùng.</span>
      `;
    } else {
      supBanner.style.display = 'none';
      supBanner.innerHTML = '';
    }
  }
  if (supBox) {
    // Ưu tiên đưa vật tư sắp hết lên đầu danh sách để dễ thấy ngay!
    const sortedSupplies = [...suppliesList].sort((a, b) => Number(b.is_low_stock) - Number(a.is_low_stock));
    supBox.innerHTML = sortedSupplies.map(s => {
      const ratio = Math.min(100, Math.round((s.stock_quantity / Math.max(s.min_threshold * 3, 1)) * 100));
      return `<div class="supply-card-item ${s.is_low_stock ? 'low-stock' : ''}" data-supply-card="${s.id}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
          <div style="min-width:0;flex:1 1 auto;">
            <strong>${escapeHtml(s.name)}</strong>${s.is_low_stock ? '<span class="supply-low-pill">⚠️ SẮP HẾT</span>' : ''}
            <div style="font-size:11.5px;color:var(--text-dim);margin-top:2px;">${fmtVnd(s.unit_price_vnd)}/${escapeHtml(s.unit)} • Ngưỡng cảnh báo: ${fmtNum(s.min_threshold)} ${escapeHtml(s.unit)}</div>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0;">
            <button class="btn btn-secondary btn-sm" data-restock-id="${s.id}" data-restock-step="${s.unit === 'kg' ? 200 : 20}">+ Nhập</button>
            <button class="btn btn-danger btn-sm" data-del-supply="${s.id}" data-del-name="${s.name.replace(/"/g, '&quot;')}" title="Xóa vật tư này khỏi kho">✕</button>
          </div>
        </div>
        <div style="font-size:12.5px;margin-top:6px;">Tồn kho hiện tại: <strong style="color:${s.is_low_stock ? '#ef4444' : 'var(--emerald-400)'};">${fmtNum(s.stock_quantity)} ${escapeHtml(s.unit)}</strong></div>
        <div class="stock-bar-bg"><div class="stock-bar-fill ${s.is_low_stock ? 'low' : ''}" style="width:${Math.max(6, ratio)}%;"></div></div>
      </div>`;
    }).join('') || `<div style="color:var(--text-dim);font-size:13px;">Chưa có vật tư nào trong kho.</div>`;
    supBox.querySelectorAll('[data-restock-id]').forEach(btn => btn.addEventListener('click', async () => {
      const res = await apiCall(`/api/supplies/${btn.dataset.restockId}/restock`, 'POST', { added_quantity: Number(btn.dataset.restockStep || 100) });
      showToast(res.message);
      await loadBootstrapData();
    }));
    supBox.querySelectorAll('[data-del-supply]').forEach(btn => btn.addEventListener('click', async () => {
      if (!confirm(`Xóa vật tư "${btn.dataset.delName}" khỏi kho?`)) return;
      const res = await apiCall(`/api/supplies/${btn.dataset.delSupply}`, 'DELETE');
      showToast(res.message);
      await loadBootstrapData();
    }));
  }
}

// ==================== TAB THU HOẠCH & LÃI / LỖ (v6.15.0 — ĐÃ DUYỆT) ====================

function fmtSignedVnd(val) {
  const n = Math.round(Number(val || 0));
  return (n > 0 ? '+' : '') + new Intl.NumberFormat('vi-VN').format(n) + ' ₫';
}

function fmtShortM(val) {
  const m = Number(val || 0) / 1e6;
  if (Math.abs(m) >= 100) return Math.round(m).toLocaleString('vi-VN');
  if (Math.abs(m) >= 10) return m.toFixed(1).replace('.', ',');
  if (m === 0) return '0';
  return m.toFixed(2).replace('.', ',').replace(/,00$/, '').replace(/(,\d)0$/, '$1');
}

function buildHvCostBreakdownGroups() {
  const d = state.data || {};
  const pnl = d.pnl_summary || {};
  const dep = d.depreciation_summary || {};

  const issuedRows = (d.material_issues || [])
    .filter(i => i.item_type !== 'LONG_TERM_ASSET')
    .map(i => ({
      date: i.issue_date || '—',
      title: i.item_name || 'Vật tư xuất dùng',
      target: i.target_label || 'Dùng chung',
      basis: `${fmtNum(i.quantity)} ${i.unit || ''} × ${fmtVnd(i.unit_cost_vnd || 0)} BQ`,
      amount: Number(i.total_cost_vnd || 0),
    }));

  const directRows = (d.expenses || [])
    .filter(e => !(Number(e.is_fixed_asset || 0) === 1 && Number(e.useful_life_years || 1) >= 2) && Number(e.migrated_to_inventory || 0) !== 1)
    .map(e => ({
      date: e.expense_date || '—',
      title: e.item_name || 'Chi phí trực tiếp',
      target: String(getCatLabel(e.target_scope, 'REVENUE')).replace(/<[^>]+>/g, ''),
      basis: `${fmtNum(e.quantity || 1)} ${e.unit || ''} × ${fmtVnd(e.unit_price_vnd || 0)}`,
      amount: Number(e.total_amount_vnd || 0),
    }));

  const depRows = (dep.items || []).map(fa => {
    const monthsTotal = Number(fa.useful_life_months || (Number(fa.useful_life_years || 1) * 12));
    return {
      date: fa.depreciation_start_ym || fa.expense_date || String(fa.depreciation_start_year || '—'),
      title: fa.item_name || 'Tài sản cố định',
      target: String(getCatLabel(fa.target_scope, 'REVENUE')).replace(/<[^>]+>/g, ''),
      basis: `${fmtVnd(fa.total_amount_vnd)} ÷ ${monthsTotal} th (${fmtVnd(fa.monthly_depreciation_vnd || 0)}/th)`,
      amount: Number(fa.allocated_season_vnd || 0),
    };
  });

  const damageRows = (d.asset_events || [])
    .filter(ev => ev.event_type === 'DAMAGE')
    .map(ev => ({
      date: ev.event_date || '—',
      title: ev.asset_name || ev.asset_expense_id || 'Thanh lý tài sản',
      target: String(getCatLabel(ev.target_scope, 'REVENUE')).replace(/<[^>]+>/g, ''),
      basis: `GTCL ${fmtVnd(ev.book_value_at_event_vnd || 0)} − Thu hồi ${fmtVnd(ev.recovery_amount_vnd || 0)}`,
      amount: Number(ev.loss_vnd || 0),
    }));

  const repairRows = (dep.repair_items || []).map(r => ({
    date: r.repair_date || '—',
    title: `${r.asset_name || 'Thiết bị'} — ${r.repair_content || r.reason || 'Sửa chữa'}`,
    target: String(getCatLabel(r.target_scope, 'REVENUE')).replace(/<[^>]+>/g, ''),
    basis: `${fmtVnd(r.repair_cost_vnd)} phân bổ ${r.allocation_months || 1} th (${fmtVnd(r.monthly_amortization_vnd || 0)}/th)`,
    amount: Number(r.allocated_season_vnd || 0),
  }));

  const careRows = (d.care_logs || []).map(l => ({
    date: l.log_date || '—',
    title: l.title || ACTIVITY_LABELS[l.activity_type] || 'Nhật ký canh tác',
    target: l.plot_code || '—',
    basis: l.supply_name ? `${l.supply_name} (${fmtNum(l.supply_qty)} ${l.supply_unit || ''})` : 'Nhân công',
    amount: Number(l.total_cost_vnd || 0),
  }));

  return [
    { key: 'issued', name: 'Xuất dùng vật tư', note: 'Bình quân gia quyền', amount: Number(pnl.issued_material_cost_vnd || 0), items: issuedRows },
    { key: 'direct', name: 'Chi phí trực tiếp', note: 'Khoản chi dùng ngay', amount: Number(pnl.direct_operating_expenses_vnd || 0), items: directRows },
    { key: 'dep', name: 'Khấu hao tài sản', note: 'Đường thẳng theo tháng', amount: Number(pnl.depreciation_cost_vnd || 0), items: depRows },
    { key: 'damage', name: 'Lỗ hỏng / thanh lý', note: 'GTCL trừ tiền thu hồi', amount: Number(pnl.asset_damage_loss_vnd || 0), items: damageRows },
    { key: 'repair', name: 'Sửa chữa MMTB', note: 'Phân bổ theo số tháng', amount: Number(pnl.asset_repair_cost_vnd || 0), items: repairRows },
    { key: 'care', name: 'Nhật ký canh tác', note: 'Công chăm sóc các khu', amount: Number(pnl.total_care_logs_cost_vnd || 0), items: careRows },
  ];
}

function openHvCostItemModal(key) {
  const groups = buildHvCostBreakdownGroups();
  const sel = groups.find(g => g.key === key);
  if (!sel) return;
  const titleEl = document.getElementById('hv-cid-modal-title');
  const bodyEl = document.getElementById('hv-cid-modal-body');
  if (titleEl) titleEl.textContent = `${sel.name} — ${sel.items.length} chứng từ (${fmtVnd(sel.amount)})`;
  if (bodyEl) {
    const rowsHtml = sel.items.length
      ? sel.items.map(row => `
          <tr>
            <td style="white-space:nowrap;">${escapeHtml(row.date)}</td>
            <td><strong>${escapeHtml(row.title)}</strong></td>
            <td>${escapeHtml(row.target)}</td>
            <td>${escapeHtml(row.basis)}</td>
            <td class="num hv-val-cost">${fmtVnd(row.amount)}</td>
          </tr>
        `).join('') + `
          <tr class="hv-row-total">
            <td colspan="4">Tổng cộng ${escapeHtml(sel.name.toLowerCase())}</td>
            <td class="num hv-val-cost">${fmtVnd(sel.amount)}</td>
          </tr>`
      : `<tr><td colspan="5" style="text-align:center;color:var(--hv-muted);padding:20px;">Chưa có chứng từ nào trong mục này ở kỳ đang xem.</td></tr>`;
    bodyEl.innerHTML = `<div class="hv-tbl-wrap" style="border-color:var(--hv-cost-border);">
      <table class="hv-table">
        <thead><tr><th>Ngày / Kỳ</th><th>Nội dung</th><th>Dùng cho</th><th>Diễn giải</th><th class="num">Số tiền</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>`;
  }
  openModal('modal-pnl-cost-detail');
}

function askDeleteHarvest(harvId) {
  const hv = (state.data?.harvests || []).find(x => x.id === harvId);
  if (!hv) return;
  state.pendingDelHarvestId = harvId;
  const msgEl = document.getElementById('hv-del-confirm-msg');
  const cropName = String(getCatLabel(hv.crop_category, 'REVENUE')).replace(/<[^>]+>/g, '').trim();
  if (msgEl) {
    msgEl.innerHTML = `Bạn có chắc muốn xóa phiếu <strong>${escapeHtml(cropName)}</strong> ngày <strong>${escapeHtml(hv.harvest_date)}</strong> (${fmtVnd(hv.revenue_vnd)})?`;
  }
  openModal('modal-confirm-delete-harvest');
}

function formatHarvestQty(h) {
  if (Number(h.quantity || 0) > 0) return `${fmtNum(h.quantity)} ${escapeHtml(h.unit || 'kg')}`;
  if (Number(h.dry_weight_kg || 0) > 0) return fmtTons(Number(h.dry_weight_kg) / 1000);
  return fmtTons(Number(h.fresh_weight_kg || 0) / 1000);
}

function renderHarvestAndPnlTab() {
  const pnl = state.data.pnl_summary || { rows: [] };
  const harvests = state.data.harvests || [];
  const totalRev = Number(pnl.total_income_vnd ?? pnl.total_revenue_vnd ?? 0);
  const totalCost = Number(pnl.total_all_cost_vnd || 0);
  const netProfit = Number(pnl.net_profit_vnd || 0);
  const isLoss = netProfit < 0;
  const marginPct = Number(pnl.margin_percent || 0);

  const seasonChip = document.getElementById('hv-season-label');
  if (seasonChip) {
    seasonChip.textContent = state.season === 'ALL'
      ? 'Tất cả mùa vụ'
      : (state.month && state.month !== 'ALL' ? `Tháng ${state.month}` : `Mùa vụ ${state.season}`);
  }

  // 1. 3 THẺ LỚN
  const revValEl = document.getElementById('hv-kpi-rev-val');
  const revCntEl = document.getElementById('hv-kpi-rev-count');
  const btnRev = document.getElementById('btn-hv-rev-card');
  if (revValEl) revValEl.textContent = fmtVnd(totalRev);
  if (revCntEl) revCntEl.textContent = state.hvRevDetailOpen ? `${harvests.length} phiếu • Thu gọn ▴` : `${harvests.length} phiếu • Xem chi tiết ›`;
  if (btnRev) btnRev.setAttribute('aria-expanded', String(state.hvRevDetailOpen));

  const costValEl = document.getElementById('hv-kpi-cost-val');
  const costExpEl = document.getElementById('hv-cost-expand-lbl');
  const btnCost = document.getElementById('btn-hv-cost-card');
  if (costValEl) costValEl.textContent = fmtVnd(totalCost);
  if (costExpEl) costExpEl.textContent = state.hvCostDetailOpen ? 'Thu gọn ▴' : 'Xem chi tiết ›';
  if (btnCost) btnCost.setAttribute('aria-expanded', String(state.hvCostDetailOpen));

  const netCard = document.getElementById('hv-kpi-net-card');
  if (netCard) {
    netCard.classList.toggle('is-profit', !isLoss);
    netCard.classList.toggle('is-loss', isLoss);
  }
  const netTitle = document.getElementById('hv-kpi-net-title');
  const netVal = document.getElementById('hv-kpi-net-val');
  const marginPill = document.getElementById('hv-kpi-margin-pill');
  const netSub = document.getElementById('hv-kpi-net-sub');
  if (netTitle) netTitle.textContent = isLoss ? 'Lỗ ròng' : 'Lãi ròng';
  if (netVal) netVal.textContent = fmtSignedVnd(netProfit);
  if (marginPill) marginPill.textContent = `Biên ${marginPct.toFixed(1).replace('.', ',')}%`;
  if (netSub) {
    const otherInc = Number(pnl.other_income_vnd || 0);
    netSub.textContent = otherInc > 0
      ? `Gồm thu nhập khác (lãi thanh lý): +${fmtVnd(otherInc)}`
      : (isLoss ? 'Chi phí đang cao hơn doanh thu' : 'Doanh thu trừ chi phí');
  }

  // Drawer Doanh thu
  const revDrawer = document.getElementById('hv-rev-detail-drawer');
  if (revDrawer) revDrawer.classList.toggle('open', state.hvRevDetailOpen);
  const revTitle = document.getElementById('hv-rev-detail-title');
  if (revTitle) revTitle.textContent = `Chi tiết doanh thu (${harvests.length} phiếu thu hoạch)`;
  const revBody = document.getElementById('hv-rev-detail-tbody');
  if (revBody) {
    revBody.innerHTML = harvests.length
      ? harvests.map(h => {
          const pState = String(h.product_state || 'Nhân').trim();
          const cropName = String(getCatLabel(h.crop_category, 'REVENUE')).replace(/<[^>]+>/g, '').trim();
          return `<tr>
            <td style="white-space:nowrap;">${escapeHtml(h.harvest_date)}</td>
            <td><strong>${escapeHtml(cropName)}</strong></td>
            <td>${escapeHtml(h.plot_code)}</td>
            <td><span class="hv-badge-state">${escapeHtml(pState)}</span></td>
            <td class="num">${formatHarvestQty(h)} × ${fmtVnd(h.unit_price_vnd)}/kg</td>
            <td class="num hv-val-rev">${fmtVnd(h.revenue_vnd)}</td>
            <td class="num" style="white-space:nowrap;"><button type="button" class="hv-btn-edit" data-edit-harv="${escapeHtml(h.id)}">Sửa</button></td>
          </tr>`;
        }).join('') + `
          <tr class="hv-row-total">
            <td colspan="5">Tổng cộng doanh thu</td>
            <td class="num hv-val-rev">${fmtVnd(totalRev)}</td>
            <td></td>
          </tr>`
      : `<tr><td colspan="7" style="text-align:center;color:var(--hv-muted);padding:18px;">Chưa có phiếu thu hoạch nào trong kỳ này.</td></tr>`;
    revBody.querySelectorAll('[data-edit-harv]').forEach(btn => btn.addEventListener('click', () => openEditHarvestModal(btn.dataset.editHarv)));
  }

  // Drawer 6 ô Chi phí (bấm ô mở popup modal #modal-pnl-cost-detail)
  const costDrawer = document.getElementById('hv-cost-detail-drawer');
  if (costDrawer) costDrawer.classList.toggle('open', state.hvCostDetailOpen);
  const costGrid = document.getElementById('hv-cost-6-grid');
  if (costGrid) {
    const groups = buildHvCostBreakdownGroups();
    costGrid.innerHTML = groups.map(g => `
      <button type="button" class="hv-cost-6-item" data-hv-cost-key="${escapeHtml(g.key)}">
        <div class="hv-cost-6-name">
          <span>${escapeHtml(g.name)}</span>
          <span class="hv-cost-6-hint">${g.items.length} dòng ›</span>
        </div>
        <div class="hv-cost-6-val">${fmtVnd(g.amount)}</div>
        <div class="hv-cost-6-note">${escapeHtml(g.note)}</div>
      </button>
    `).join('');
    costGrid.querySelectorAll('[data-hv-cost-key]').forEach(btn => {
      btn.addEventListener('click', () => openHvCostItemModal(btn.dataset.hvCostKey));
    });
  }
  const costFoot = document.getElementById('hv-cost-detail-foot');
  if (costFoot) {
    costFoot.innerHTML = `<span>Tổng 6 khoản: <strong>${fmtVnd(totalCost)}</strong></span><span>Tồn kho cuối (chưa tính vào chi phí): <strong>${fmtVnd(pnl.ending_inventory_value_vnd || 0)}</strong></span>`;
  }

  // 2. BẢNG LÃI / LỖ THEO LOẠI CÂY (ẩn cây chưa có số liệu mặc định)
  const allRows = pnl.rows || [];
  const hasRowData = (r) => Number(r.tons_saleable || 0) > 0 || Number(r.revenue_vnd || 0) > 0 || Number(r.cost_vnd || 0) > 0;
  const hiddenCount = allRows.filter(r => !hasRowData(r)).length;
  const shownRows = state.hvShowAllCrops ? allRows : allRows.filter(hasRowData);
  const totalTons = allRows.reduce((a, r) => a + Number(r.tons_saleable || 0), 0);

  const btnToggleAll = document.getElementById('btn-hv-toggle-all-crops');
  const descEl = document.getElementById('hv-pnl-filter-desc');
  if (btnToggleAll) {
    btnToggleAll.style.display = hiddenCount > 0 ? '' : 'none';
    btnToggleAll.textContent = state.hvShowAllCrops ? 'Ẩn cây chưa có số liệu' : `Hiện tất cả (${hiddenCount} chưa có số liệu)`;
  }
  if (descEl) {
    descEl.textContent = state.hvShowAllCrops || hiddenCount === 0
      ? 'Đang hiển thị đầy đủ các loại cây và chi phí dùng chung.'
      : `Đang ẩn ${hiddenCount} loại cây chưa có số liệu để bảng gọn hơn.`;
  }

  const pnlTbody = document.getElementById('pnl-tbody');
  if (pnlTbody) {
    const bodyRows = shownRows.map(r => {
      const label = r.key === 'WHOLE_FARM' ? 'Dùng chung toàn trang trại' : (r.label || r.key);
      const pv = Number(r.profit_vnd || 0);
      return `<tr class="${hasRowData(r) ? '' : 'hv-row-empty'}">
        <td><strong>${escapeHtml(label)}</strong></td>
        <td class="num">${Number(r.tons_saleable || 0) > 0 ? fmtTons(r.tons_saleable) : '—'}</td>
        <td class="num">${Number(r.avg_price_per_kg || 0) > 0 ? `${fmtVnd(r.avg_price_per_kg)}/kg` : '—'}</td>
        <td class="num ${Number(r.revenue_vnd || 0) > 0 ? 'hv-val-rev' : ''}">${fmtVnd(r.revenue_vnd)}</td>
        <td class="num ${Number(r.cost_vnd || 0) > 0 ? 'hv-val-cost' : ''}">${fmtVnd(r.cost_vnd)}</td>
        <td class="num ${pv > 0 ? 'hv-val-profit' : (pv < 0 ? 'hv-val-loss' : '')}">${fmtSignedVnd(pv)}</td>
      </tr>`;
    }).join('');
    pnlTbody.innerHTML = (bodyRows || `<tr><td colspan="6" style="text-align:center;color:var(--hv-muted);padding:18px;">Chưa có số liệu nào trong kỳ này.</td></tr>`) + `
      <tr class="hv-row-total">
        <td>Tổng cộng toàn trang trại</td>
        <td class="num">${totalTons > 0 ? fmtTons(totalTons) : '—'}</td>
        <td class="num">—</td>
        <td class="num hv-val-rev">${fmtVnd(totalRev)}</td>
        <td class="num hv-val-cost">${fmtVnd(totalCost)}</td>
        <td class="num ${isLoss ? 'hv-val-loss' : 'hv-val-profit'}">${fmtSignedVnd(netProfit)}</td>
      </tr>
    `;
  }

  const pnlMobile = document.getElementById('pnl-mobile');
  if (pnlMobile) {
    pnlMobile.innerHTML = shownRows.map(r => {
      const label = r.key === 'WHOLE_FARM' ? 'Dùng chung toàn trang trại' : (r.label || r.key);
      const pv = Number(r.profit_vnd || 0);
      return `<div class="hv-m-card">
        <div class="hv-m-top">
          <span>${escapeHtml(label)}</span>
          <span class="${pv > 0 ? 'hv-val-profit' : (pv < 0 ? 'hv-val-loss' : '')}">${fmtSignedVnd(pv)}</span>
        </div>
        <div class="hv-m-kv">
          <span class="k">Sản lượng</span><span class="v">${Number(r.tons_saleable || 0) > 0 ? fmtTons(r.tons_saleable) : '—'}</span>
          <span class="k">Đơn giá TB</span><span class="v">${Number(r.avg_price_per_kg || 0) > 0 ? `${fmtVnd(r.avg_price_per_kg)}/kg` : '—'}</span>
          <span class="k">Doanh thu</span><span class="v hv-val-rev">${fmtVnd(r.revenue_vnd)}</span>
          <span class="k">Chi phí</span><span class="v hv-val-cost">${fmtVnd(r.cost_vnd)}</span>
        </div>
      </div>`;
    }).join('') + `
      <div class="hv-m-card" style="background:var(--hv-pnl-total-bg);border-width:2px;">
        <div class="hv-m-top">
          <span>Tổng cộng</span>
          <span class="${isLoss ? 'hv-val-loss' : 'hv-val-profit'}">${fmtSignedVnd(netProfit)}</span>
        </div>
        <div class="hv-m-kv">
          <span class="k">Doanh thu</span><span class="v hv-val-rev">${fmtVnd(totalRev)}</span>
          <span class="k">Chi phí</span><span class="v hv-val-cost">${fmtVnd(totalCost)}</span>
        </div>
      </div>
    `;
  }

  // 5. SỔ THU HOẠCH
  const tbody = document.getElementById('harvest-tbody');
  if (tbody) {
    tbody.innerHTML = harvests.map(h => {
      const pState = String(h.product_state || 'Nhân').trim();
      const cropName = String(getCatLabel(h.crop_category, 'REVENUE')).replace(/<[^>]+>/g, '').trim();
      return `<tr>
        <td style="white-space:nowrap;">${escapeHtml(h.harvest_date)}</td>
        <td><strong>${escapeHtml(cropName)}</strong></td>
        <td>${escapeHtml(h.plot_code)}</td>
        <td><span class="hv-badge-state">${escapeHtml(pState)}</span></td>
        <td class="num">${formatHarvestQty(h)}</td>
        <td class="num">${fmtVnd(h.unit_price_vnd)}/kg</td>
        <td class="num hv-val-rev">${fmtVnd(h.revenue_vnd)}</td>
        <td class="num" style="white-space:nowrap;">
          <button type="button" class="hv-btn-edit" data-edit-harv="${escapeHtml(h.id)}">Sửa</button>
          <button type="button" class="hv-btn-del" data-del-harv="${escapeHtml(h.id)}">Xóa</button>
        </td>
      </tr>`;
    }).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--hv-muted);padding:22px;">Chưa có dữ liệu thu hoạch nào. Bấm <strong>"+ Ghi nhận thu hoạch"</strong> để nhập.</td></tr>`;

    tbody.querySelectorAll('[data-edit-harv]').forEach(btn => btn.addEventListener('click', () => openEditHarvestModal(btn.dataset.editHarv)));
    tbody.querySelectorAll('[data-del-harv]').forEach(btn => btn.addEventListener('click', () => askDeleteHarvest(btn.dataset.delHarv)));
  }

  const hvMobile = document.getElementById('harvest-mobile');
  if (hvMobile) {
    hvMobile.innerHTML = harvests.map(h => {
      const pState = String(h.product_state || 'Nhân').trim();
      const cropName = String(getCatLabel(h.crop_category, 'REVENUE')).replace(/<[^>]+>/g, '').trim();
      return `<div class="hv-m-card">
        <div class="hv-m-top">
          <span>${escapeHtml(cropName)} • ${escapeHtml(h.harvest_date)}</span>
          <span class="hv-val-rev">${fmtVnd(h.revenue_vnd)}</span>
        </div>
        <div class="hv-m-kv">
          <span class="k">Khu cà</span><span class="v">${escapeHtml(h.plot_code)}</span>
          <span class="k">Quy cách</span><span class="v">${escapeHtml(pState)}</span>
          <span class="k">Số lượng</span><span class="v">${formatHarvestQty(h)}</span>
          <span class="k">Đơn giá</span><span class="v">${fmtVnd(h.unit_price_vnd)}/kg</span>
        </div>
        <div class="hv-m-actions">
          <button type="button" class="hv-btn-edit" data-edit-harv="${escapeHtml(h.id)}">Sửa</button>
          <button type="button" class="hv-btn-del" data-del-harv="${escapeHtml(h.id)}">Xóa</button>
        </div>
      </div>`;
    }).join('') || `<div class="hv-m-card" style="text-align:center;color:var(--hv-muted);">Chưa có dữ liệu thu hoạch nào.</div>`;

    hvMobile.querySelectorAll('[data-edit-harv]').forEach(btn => btn.addEventListener('click', () => openEditHarvestModal(btn.dataset.editHarv)));
    hvMobile.querySelectorAll('[data-del-harv]').forEach(btn => btn.addEventListener('click', () => askDeleteHarvest(btn.dataset.delHarv)));
  }

  renderCharts();
  loadMultiSeasonAndVariance();
}

async function loadMultiSeasonAndVariance() {
  const msBody = document.getElementById('multi-season-tbody');
  const msMobile = document.getElementById('multi-season-mobile');
  const bvBox = document.getElementById('budget-variance-box');
  if (msBody || msMobile) {
    try {
      const data = await apiCall('/api/analytics/multi-season');
      const seasons = data.seasons || [];
      state.hvSeasonsCache = seasons;
      if (msBody) {
        msBody.innerHTML = seasons.map((s, idx) => {
          const isCur = String(s.season) === String(state.season);
          let deltaHtml = '—';
          if (idx > 0) {
            const diff = Number(s.net_profit_vnd || 0) - Number(seasons[idx - 1].net_profit_vnd || 0);
            deltaHtml = `<span class="${diff >= 0 ? 'hv-val-profit' : 'hv-val-loss'}">${fmtSignedVnd(diff)}</span>`;
          }
          const pv = Number(s.net_profit_vnd || 0);
          return `<tr class="${isCur ? 'hv-row-cur' : ''}">
            <td>Vụ ${escapeHtml(s.season)}${isCur ? '<span class="hv-badge-cur">Đang xem</span>' : ''}</td>
            <td class="num hv-val-rev">${fmtVnd(s.revenue_vnd)}</td>
            <td class="num hv-val-cost">${fmtVnd(s.total_cost_vnd)}</td>
            <td class="num ${pv >= 0 ? 'hv-val-profit' : 'hv-val-loss'}">${fmtSignedVnd(pv)}</td>
            <td class="num">${s.margin_percent}%</td>
            <td class="num">${deltaHtml}</td>
          </tr>`;
        }).join('') || `<tr><td colspan="6" style="text-align:center;color:var(--hv-muted);padding:16px;">Chưa có dữ liệu nhiều mùa vụ.</td></tr>`;
      }
      if (msMobile) {
        msMobile.innerHTML = seasons.map((s, idx) => {
          const isCur = String(s.season) === String(state.season);
          const pv = Number(s.net_profit_vnd || 0);
          const diff = idx > 0 ? pv - Number(seasons[idx - 1].net_profit_vnd || 0) : null;
          return `<div class="hv-m-card" style="${isCur ? 'background:var(--hv-season-cur-bg);border-width:2px;' : ''}">
            <div class="hv-m-top">
              <span>Vụ ${escapeHtml(s.season)}${isCur ? '<span class="hv-badge-cur">Đang xem</span>' : ''}</span>
              <span class="${pv >= 0 ? 'hv-val-profit' : 'hv-val-loss'}">${fmtSignedVnd(pv)}</span>
            </div>
            <div class="hv-m-kv">
              <span class="k">Doanh thu</span><span class="v hv-val-rev">${fmtVnd(s.revenue_vnd)}</span>
              <span class="k">Chi phí</span><span class="v hv-val-cost">${fmtVnd(s.total_cost_vnd)}</span>
              <span class="k">Biên lãi</span><span class="v">${s.margin_percent}%</span>
              ${diff !== null ? `<span class="k">So vụ trước</span><span class="v ${diff >= 0 ? 'hv-val-profit' : 'hv-val-loss'}">${fmtSignedVnd(diff)}</span>` : ''}
            </div>
          </div>`;
        }).join('');
      }
      if (state.hvChartMode === 'season') renderCharts();
    } catch (_) {}
  }
  if (bvBox && state.data) {
    const actualCost = Number(state.data.pnl_summary?.total_all_cost_vnd || 0);
    const estEl = document.getElementById('est-kpi-total');
    let estTotal = parseMoney(estEl?.textContent || '');
    if (!estTotal && typeof computeEstimationSummary === 'function') {
      try { estTotal = Number(computeEstimationSummary()?.grandTotal || 0); } catch (_) {}
    }
    if (estTotal > 0) {
      const diff = actualCost - estTotal;
      const pct = Math.round((diff / estTotal) * 1000) / 10;
      const cls = diff <= 0 ? 'hv-val-profit' : 'hv-val-loss';
      bvBox.innerHTML = `Đối chiếu ngân sách: Dự trù <strong>${fmtVnd(estTotal)}</strong> • Thực chi <strong class="hv-val-cost">${fmtVnd(actualCost)}</strong> • Chênh lệch <strong class="${cls}">${diff > 0 ? '+' : ''}${fmtVnd(diff)} (${pct > 0 ? '+' : ''}${pct}%)</strong> — ${diff <= 0 ? 'Trong ngân sách dự trù.' : 'Vượt ngân sách dự trù!'}`;
    } else {
      bvBox.innerHTML = `Thực chi mùa vụ hiện tại: <strong class="hv-val-cost">${fmtVnd(actualCost)}</strong>. Mở tab <strong>Chi phí → Dự trù</strong> để đối chiếu ngân sách.`;
    }
  }
}

function buildHvGroupedBarSvg(groups, series) {
  const W = 580, H = 285;
  const padL = 48, padR = 16, padT = 36, padB = 46;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const safeGroups = groups.length ? groups : [{ label: 'Chưa có số liệu', values: [0, 0, 0] }];
  const allVals = safeGroups.flatMap(g => g.values);
  const maxPos = Math.max(10, ...allVals, 0);
  const minNeg = Math.min(0, ...allVals);
  const span = Math.max(1, maxPos - minNeg);
  const yOf = (v) => padT + ((maxPos - v) / span) * plotH;
  const y0 = yOf(0);

  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const val = minNeg + (span * i) / 4;
    const y = yOf(val);
    grid += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--hv-chart-grid)" stroke-width="1" />`;
    grid += `<text x="${padL - 8}" y="${(y + 5).toFixed(1)}" text-anchor="end" fill="var(--hv-chart-axis)" font-size="14">${fmtShortM(val * 1e6)}</text>`;
  }
  grid += `<line x1="${padL}" y1="${y0.toFixed(1)}" x2="${W - padR}" y2="${y0.toFixed(1)}" stroke="var(--hv-chart-axis)" stroke-width="1.5" />`;

  const gW = plotW / Math.max(1, safeGroups.length);
  const bW = Math.min(34, (gW * 0.74) / series.length);
  const gap = 4;

  let bars = '';
  safeGroups.forEach((g, gi) => {
    const totalGW = series.length * bW + (series.length - 1) * gap;
    const startX = padL + gi * gW + (gW - totalGW) / 2;
    g.values.forEach((v, si) => {
      const x = startX + si * (bW + gap);
      const absV = Math.abs(v);
      const isNeg = v < 0;
      let rawH = (absV / span) * plotH;
      if (absV > 0 && rawH < 5) rawH = 5;
      const y = isNeg ? y0 : y0 - rawH;
      const fill = (isNeg && series[si].negColor) ? series[si].negColor : series[si].color;
      const lblY = isNeg ? Math.min(H - padB - 4, y0 + rawH + 16) : Math.max(15, y - 6);
      bars += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bW.toFixed(1)}" height="${Math.max(1, rawH).toFixed(1)}" rx="4" fill="${fill}" />`;
      bars += `<text x="${(x + bW / 2).toFixed(1)}" y="${lblY.toFixed(1)}" text-anchor="middle" fill="var(--hv-text)" font-size="14" font-weight="700">${fmtShortM(v * 1e6)}</text>`;
    });
    bars += `<text x="${(padL + gi * gW + gW / 2).toFixed(1)}" y="${H - 14}" text-anchor="middle" fill="var(--hv-text)" font-size="14" font-weight="600">${escapeHtml(g.label)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ Doanh thu Chi phí Lãi Lỗ">${grid}${bars}</svg>`;
}

function buildHvQtyBarSvg(items) {
  const W = 420, H = 285;
  const padL = 44, padR = 16, padT = 36, padB = 46;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const safeItems = items.length ? items : [{ label: 'Chưa có sản lượng', value: 0 }];
  const maxV = Math.max(1, ...safeItems.map(i => i.value)) * 1.15;
  const yOf = (v) => padT + ((maxV - v) / maxV) * plotH;

  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const val = (maxV * i) / 4;
    const y = yOf(val);
    grid += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--hv-chart-grid)" stroke-width="1" />`;
    grid += `<text x="${padL - 8}" y="${(y + 5).toFixed(1)}" text-anchor="end" fill="var(--hv-chart-axis)" font-size="14">${Number(val).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}</text>`;
  }
  grid += `<line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="var(--hv-chart-axis)" stroke-width="1.5" />`;

  const gW = plotW / Math.max(1, safeItems.length);
  const bW = Math.min(62, gW * 0.52);
  let bars = '';
  safeItems.forEach((it, i) => {
    const x = padL + i * gW + (gW - bW) / 2;
    let h = (it.value / maxV) * plotH;
    if (it.value > 0 && h < 8) h = 8;
    const y = padT + plotH - h;
    const txt = it.value > 0 ? `${Number(it.value).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} t` : '0';
    bars += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bW.toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" rx="5" fill="var(--hv-bar-qty)" />`;
    bars += `<text x="${(x + bW / 2).toFixed(1)}" y="${Math.max(15, y - 8).toFixed(1)}" text-anchor="middle" fill="var(--hv-text)" font-size="14" font-weight="700">${txt}</text>`;
    bars += `<text x="${(padL + i * gW + gW / 2).toFixed(1)}" y="${H - 14}" text-anchor="middle" fill="var(--hv-text)" font-size="14" font-weight="600">${escapeHtml(it.label)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ sản lượng theo loại cây">${grid}${bars}</svg>`;
}

function renderCharts() {
  if (!state.data) return;
  document.querySelectorAll('#hv-chart-mode-toggle [data-hv-chart-mode]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.hvChartMode === state.hvChartMode);
  });

  const pnlRows = state.data.pnl_summary?.rows || [];
  const hasData = (r) => Number(r.tons_saleable || 0) > 0 || Number(r.revenue_vnd || 0) > 0 || Number(r.cost_vnd || 0) > 0;
  const isSeason = state.hvChartMode === 'season';

  const t1 = document.getElementById('hv-chart1-title');
  if (t1) t1.textContent = isSeason ? 'Doanh thu, Chi phí, Lãi / Lỗ theo mùa vụ (triệu ₫)' : 'Doanh thu, Chi phí, Lãi / Lỗ theo loại cây (triệu ₫)';

  const w1 = document.getElementById('chart-pnl-svg-wrap');
  if (w1) {
    const groups = isSeason
      ? (state.hvSeasonsCache || []).map(s => ({
          label: `Vụ ${s.season}`,
          values: [Number(s.revenue_vnd || 0) / 1e6, Number(s.total_cost_vnd || 0) / 1e6, Number(s.net_profit_vnd || 0) / 1e6],
        }))
      : pnlRows.filter(r => state.hvShowAllCrops || hasData(r)).map(r => ({
          label: r.key === 'WHOLE_FARM' ? 'Dùng chung' : (r.label || r.key),
          values: [Number(r.revenue_vnd || 0) / 1e6, Number(r.cost_vnd || 0) / 1e6, Number(r.profit_vnd || 0) / 1e6],
        }));
    w1.innerHTML = buildHvGroupedBarSvg(groups, [
      { name: 'Doanh thu', color: 'var(--hv-bar-rev)' },
      { name: 'Chi phí', color: 'var(--hv-bar-cost)' },
      { name: 'Lãi / Lỗ', color: 'var(--hv-bar-profit)', negColor: 'var(--hv-bar-loss)' },
    ]);
  }
  const leg1 = document.getElementById('hv-chart-pnl-legend');
  if (leg1) {
    leg1.innerHTML = `
      <span class="hv-leg-item"><span class="hv-leg-dot" style="background:var(--hv-bar-rev);"></span>Doanh thu</span>
      <span class="hv-leg-item"><span class="hv-leg-dot" style="background:var(--hv-bar-cost);"></span>Chi phí</span>
      <span class="hv-leg-item"><span class="hv-leg-dot" style="background:var(--hv-bar-profit);"></span>Lãi</span>
      <span class="hv-leg-item"><span class="hv-leg-dot" style="background:var(--hv-bar-loss);"></span>Lỗ</span>
    `;
  }

  const w2 = document.getElementById('chart-qty-svg-wrap');
  if (w2) {
    const qtyItems = pnlRows
      .filter(r => r.key !== 'WHOLE_FARM' && (state.hvShowAllCrops || Number(r.tons_saleable || 0) > 0))
      .map(r => ({ label: r.label || r.key, value: Number(r.tons_saleable || 0) }));
    w2.innerHTML = buildHvQtyBarSvg(qtyItems);
  }
}

// ==================== TAB DANH MỤC (CHI PHÍ, DOANH THU, ĐƠN VỊ TÍNH + ĐỔI ICON ĐẸP) ====================

function renderCategoryTable(tbodyId, items, btnWidth = 96) {
  const body = document.getElementById(tbodyId);
  if (!body) return;
  body.innerHTML = (items || []).map(c => `
    <tr>
      <td style="text-align:center;width:60px;">
        <button type="button" class="icon-cell-btn" data-change-icon-code="${escapeHtml(c.code)}" data-change-icon-name="${escapeHtml(c.name || '')}" title="Bấm để đổi icon">${escapeHtml(c.icon || '📌')}</button>
      </td>
      <td><strong>${escapeHtml(c.name)}</strong></td>
      <td style="width:${btnWidth}px;white-space:nowrap;"><button class="btn btn-danger btn-sm" style="white-space:nowrap;" data-del-cat="${escapeHtml(c.code)}" data-del-cat-name="${escapeHtml(c.name || '')}">✕ Xóa</button></td>
    </tr>
  `).join('');

  body.querySelectorAll('[data-change-icon-code]').forEach(btn => {
    btn.addEventListener('click', () => {
      const code = btn.dataset.changeIconCode;
      const name = btn.dataset.changeIconName;
      openIconPicker(async (newIcon) => {
        const res = await apiCall(`/api/categories/${encodeURIComponent(code)}`, 'PUT', { name, icon: newIcon });
        showToast(res.message);
        await loadBootstrapData();
      });
    });
  });

  body.querySelectorAll('[data-del-cat]').forEach(btn => btn.addEventListener('click', async () => {
    if (!confirm(`Xóa danh mục "${btn.dataset.delCatName || btn.dataset.delCat}"?`)) return;
    const res = await apiCall(`/api/categories/${encodeURIComponent(btn.dataset.delCat)}`, 'DELETE');
    showToast(res.message);
    await loadBootstrapData();
  }));
}

function renderCategoriesTab() {
  renderCategoryTable('cat-expense-tbody', state.data.expense_categories, 96);
  renderCategoryTable('cat-revenue-tbody', state.data.revenue_categories, 96);
  renderCategoryTable('cat-unit-tbody', state.data.unit_categories, 88);
}

function renderPestsTab() {
  const tbody = document.getElementById('pests-tbody');
  if (!tbody) return;
  tbody.innerHTML = (state.data.pest_reports || []).map(pr => `
    <tr>
      <td>${escapeHtml(pr.report_date)}</td><td><strong>${escapeHtml(pr.plot_code)}</strong></td><td><strong>${escapeHtml(pr.pest_name)}</strong></td>
      <td><span class="badge ${pr.severity === 'HIGH' ? 'PEST_ALERT' : 'NEEDS_CARE'}">${escapeHtml(pr.severity)}</span></td>
      <td>${pr.affected_trees} cây</td><td>${escapeHtml(pr.treatment_plan)}</td>
      <td>${pr.status === 'OPEN' ? '<span class="badge PEST_ALERT">Đang mở</span>' : '<span class="badge HEALTHY">Đã xử lý</span>'}</td>
      <td>${pr.status === 'OPEN' ? `<button class="btn btn-primary btn-sm" data-resolve-pest="${pr.id}">✔ Xử lý</button>` : '—'}</td>
    </tr>
  `).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--text-dim);padding:22px;">Không có cảnh báo sâu bệnh nào.</td></tr>`;
  tbody.querySelectorAll('[data-resolve-pest]').forEach(btn => btn.addEventListener('click', async () => {
    const res = await apiCall(`/api/pest-reports/${btn.dataset.resolvePest}/resolve`, 'PUT');
    showToast(res.message);
    await loadBootstrapData();
  }));
}

function renderSnapshotsTab() {
  const tbody = document.getElementById('snapshots-tbody');
  if (tbody) {
    tbody.innerHTML = (state.data.snapshots || []).map(sn => {
      const s = sn.summary || {};
      return `<tr>
        <td><strong style="color:var(--emerald-400);">${escapeHtml(sn.version_tag)}</strong></td>
        <td><code>${escapeHtml(sn.period_code)}</code></td><td>${escapeHtml(sn.created_at)}</td><td>${escapeHtml(sn.note)}</td>
        <td style="font-size:12px;color:var(--text-dim);">${s.plots_count || 3} khu • ${s.rows_count || 0} hàng${s.custom_trees_count !== undefined ? ` • ${s.custom_trees_count} cây ghim` : ''} • DT ${fmtVnd(s.total_revenue_vnd)}</td>
        <td style="white-space:nowrap;">
          <button class="btn btn-amber btn-sm" data-restore-snap="${sn.id}">↺ Khôi phục</button>
          <a class="btn btn-secondary btn-sm" href="/api/snapshots/${sn.id}/download" style="text-decoration:none;">⬇ JSON</a>
        </td>
      </tr>`;
    }).join('');
    tbody.querySelectorAll('[data-restore-snap]').forEach(btn => btn.addEventListener('click', async () => {
      if (!confirm('Khôi phục toàn bộ dữ liệu về bản sao lưu này? (Hệ thống sẽ tự tạo 1 bản sao lưu an toàn pre_restore trước khi ghi đè)')) return;
      const res = await apiCall(`/api/snapshots/${btn.dataset.restoreSnap}/restore`, 'POST');
      showToast(res.message);
      await loadBootstrapData();
    }));
  }
  loadDocsLazily();
  loadSecurityAndAuditPanel();
  loadTrashPanel();
  renderClosedPeriodsPanel();
}

async function loadDocsLazily() {
  const cl = document.getElementById('changelog-viewer');
  const ag = document.getElementById('agents-viewer');
  if (!cl && !ag) return;
  if (cl && cl.dataset.loaded === '1' && ag && ag.dataset.loaded === '1') return;
  // Chỉ vai trò ADMIN mới gọi /api/docs — vai trò khác hiện thông báo gọn gàng, không báo lỗi đỏ
  if (state.auth && state.auth.role && state.auth.role !== 'ADMIN') {
    const notice = 'Tài liệu kỹ thuật nội bộ (CHANGELOG.md & AGENTS.md) chỉ dành cho vai trò Chủ trang trại (ADMIN).';
    if (cl) { cl.textContent = notice; cl.dataset.loaded = '1'; }
    if (ag) { ag.textContent = notice; ag.dataset.loaded = '1'; }
    return;
  }
  try {
    const docs = await apiCall('/api/docs');
    if (cl) { cl.textContent = docs.changelog_md || ''; cl.dataset.loaded = '1'; }
    if (ag) { ag.textContent = docs.agents_md || ''; ag.dataset.loaded = '1'; }
  } catch (err) {
    const notice = String(err.message || '').includes('ADMIN')
      ? 'Tài liệu kỹ thuật nội bộ chỉ dành cho vai trò Chủ trang trại (ADMIN).'
      : `Chưa tải được tài liệu: ${err.message || 'Lỗi kết nối'}`;
    if (cl) cl.textContent = notice;
    if (ag) ag.textContent = notice;
  }
}

function renderClosedPeriodsPanel() {
  const tbody = document.getElementById('closed-periods-tbody');
  if (!tbody) return;
  const items = state.data?.closed_periods || [];
  tbody.innerHTML = items.map(cp => `
    <tr>
      <td><strong><code>${escapeHtml(cp.period_key)}</code></strong></td>
      <td style="font-size:12px;">${escapeHtml(cp.reason || '—')}</td>
      <td style="font-size:11.5px;color:var(--text-dim);white-space:nowrap;">${escapeHtml(cp.locked_at)}</td>
      <td style="white-space:nowrap;"><button type="button" class="btn btn-secondary btn-sm" data-unlock-period="${escapeHtml(cp.period_key)}">🔓 Mở</button></td>
    </tr>
  `).join('') || `<tr><td colspan="4" style="text-align:center;color:var(--text-dim);padding:12px;">Chưa khóa sổ kỳ nào.</td></tr>`;
  tbody.querySelectorAll('[data-unlock-period]').forEach(btn => btn.addEventListener('click', async () => {
    const pkey = btn.dataset.unlockPeriod;
    if (!confirm(`Mở khóa kỳ '${pkey}'? Sau khi mở có thể thêm/sửa/xóa lại.`)) return;
    const res = await apiCall(`/api/closed-periods/${encodeURIComponent(pkey)}`, 'DELETE');
    showToast(res.message);
    await loadBootstrapData();
  }));
}

async function loadTrashPanel() {
  const tbody = document.getElementById('trash-tbody');
  const badge = document.getElementById('trash-count-badge');
  if (!tbody) return;
  try {
    const res = await apiCall('/api/trash');
    if (badge) badge.textContent = String(res.count || 0);
    const typeNames = { expenses: 'Chi phí', harvests: 'Thu hoạch', care_logs: 'Nhật ký', plot_rows: 'Hàng cây' };
    tbody.innerHTML = (res.items || []).map(it => `
      <tr>
        <td style="white-space:nowrap;"><span class="badge NEEDS_CARE" style="font-size:10.5px;">${escapeHtml(typeNames[it.entity] || it.entity)}</span></td>
        <td style="font-size:12px;"><strong>${escapeHtml(it.label)}</strong><div style="font-size:10.5px;color:var(--text-dim);">${escapeHtml(it.deleted_at)}</div></td>
        <td style="white-space:nowrap;font-size:12px;">${it.entity === 'plot_rows' ? `${fmtNum(it.amount)} cây` : fmtVnd(it.amount)}</td>
        <td style="white-space:nowrap;">
          <button type="button" class="btn btn-primary btn-sm" data-restore-trash-ent="${escapeHtml(it.entity)}" data-restore-trash-id="${escapeHtml(it.id)}" title="Khôi phục">↺</button>
          <button type="button" class="btn btn-danger btn-sm" data-purge-trash-ent="${escapeHtml(it.entity)}" data-purge-trash-id="${escapeHtml(it.id)}" title="Xóa vĩnh viễn (ADMIN)">✕</button>
        </td>
      </tr>
    `).join('') || `<tr><td colspan="4" style="text-align:center;color:var(--text-dim);padding:12px;">Thùng rác trống.</td></tr>`;
    tbody.querySelectorAll('[data-restore-trash-id]').forEach(btn => btn.addEventListener('click', async () => {
      const r = await apiCall(`/api/trash/${encodeURIComponent(btn.dataset.restoreTrashEnt)}/${encodeURIComponent(btn.dataset.restoreTrashId)}/restore`, 'POST');
      showToast(r.message);
      await loadBootstrapData();
    }));
    tbody.querySelectorAll('[data-purge-trash-id]').forEach(btn => btn.addEventListener('click', async () => {
      if (!confirm('Xóa VĨNH VIỄN mục này khỏi cơ sở dữ liệu? Không thể hoàn tác!')) return;
      const r = await apiCall(`/api/trash/${encodeURIComponent(btn.dataset.purgeTrashEnt)}/${encodeURIComponent(btn.dataset.purgeTrashId)}`, 'DELETE');
      showToast(r.message);
      await loadTrashPanel();
    }));
  } catch (_) {}
}

async function loadSecurityAndAuditPanel() {
  const pillsEl = document.getElementById('security-status-pills');
  const tbody = document.getElementById('audit-log-tbody');
  if (!pillsEl && !tbody) return;
  try {
    const [sec, logs] = await Promise.all([
      apiCall('/api/security/status'),
      apiCall('/api/audit-logs?limit=50'),
    ]);
    if (pillsEl) {
      const p = (txt, ok = true) => `<span class="badge ${ok ? 'HEALTHY' : 'NEEDS_CARE'}" style="font-size:11px;">${escapeHtml(txt)}</span>`;
      pillsEl.innerHTML =
        p(`Vai trò: ${sec.current_role}`) +
        p(sec.rbac_enabled ? 'RBAC: Đang bật' : 'RBAC: Chế độ máy cá nhân', sec.rbac_enabled) +
        p(sec.rate_limit_enabled ? 'Chống dò PIN: Bật' : 'Chống dò PIN: Tắt', Boolean(sec.rate_limit_enabled)) +
        p(sec.tls_enabled ? 'TLS/HTTPS: Bật' : 'TLS: Local HTTP', sec.tls_enabled) +
        p(`Kỳ đã khóa: ${sec.closed_periods_count || 0}`) +
        p(`Bản mã hóa: ${sec.encrypted_snapshots_count || 0}`, (sec.encrypted_snapshots_count || 0) > 0) +
        p(`Nhật ký: ${sec.audit_log_count || 0} dòng`);
    }
    if (tbody) {
      tbody.innerHTML = (logs.items || []).map(row => `
        <tr>
          <td style="white-space:nowrap;font-size:11.5px;">${escapeHtml(row.created_at)}</td>
          <td><span class="badge ${row.status_code >= 400 ? 'PEST_ALERT' : 'HEALTHY'}" style="font-size:11px;">${escapeHtml(row.actor_role)}</span></td>
          <td><code>${escapeHtml(row.method)}</code></td>
          <td style="font-size:11.5px;">${escapeHtml(row.summary || row.path)}${row.before_json ? ' <span title="Có lưu bản chụp trước sửa/xóa" style="color:var(--emerald-400);">📸</span>' : ''}</td>
          <td style="color:${row.status_code >= 400 ? 'var(--tp-danger)' : 'var(--emerald-400)'};font-weight:700;">${row.status_code}</td>
          <td style="font-size:11.5px;color:var(--text-dim);">${escapeHtml(row.client_ip || '')}</td>
        </tr>
      `).join('') || `<tr><td colspan="6" style="text-align:center;color:var(--text-dim);padding:14px;">Chưa có thao tác ghi/sửa/xóa nào được ghi nhận.</td></tr>`;
    }
  } catch (err) {
    if (tbody) tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-dim);padding:14px;">${escapeHtml(err.message || 'Cần quyền ADMIN để xem nhật ký bảo mật.')}</td></tr>`;
  }
}

function syncEstNormInputs() {
  document.querySelectorAll('[data-est-norm]').forEach(inp => {
    const key = inp.dataset.estNorm;
    if (key in state.estNorms) {
      if (inp.dataset.moneyInput) setMoneyValue(inp, state.estNorms[key]);
      else inp.value = String(state.estNorms[key]);
    }
  });
  document.querySelectorAll('[data-est-norm-unit]').forEach(sel => {
    const key = sel.dataset.estNormUnit;
    if (key in state.estNorms) sel.value = state.estNorms[key] === 'g' ? 'g' : 'kg';
  });
  document.querySelectorAll('[data-est-norm-str]').forEach(sel => {
    const key = sel.dataset.estNormStr;
    if (key in state.estNorms && [...sel.options].some(o => o.value === state.estNorms[key])) {
      sel.value = state.estNorms[key];
    }
  });
}

function doseToKg(dose, unit) {
  const v = Math.max(0, Number(dose || 0));
  return unit === 'g' ? v / 1000 : v;
}

function fmtTonsFixed(kg) {
  return (Number(kg || 0) / 1000).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' tấn';
}

function fmtWeightSmart(kg) {
  const v = Math.max(0, Number(kg || 0));
  if (v === 0) return '0 g';
  if (v < 1) {
    const g = Math.round(v * 1000 * 10) / 10;
    return `${fmtNum(g)} g (${v.toLocaleString('vi-VN', { maximumFractionDigits: 3 })} kg)`;
  }
  if (v < 1000) {
    return `${v.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} kg`;
  }
  return `${fmtTonsFixed(v)} (${fmtNum(Math.round(v))} kg)`;
}

function fmtWeightShort(kg) {
  const v = Math.max(0, Number(kg || 0));
  if (v === 0) return '0 g';
  if (v < 1) return `${fmtNum(Math.round(v * 1000))} g`;
  if (v < 1000) return `${v.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} kg`;
  return `${(v / 1000).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} tấn`;
}

function fmtDoseLabel(dose, unit) {
  const v = Math.max(0, Number(dose || 0));
  return `${v.toLocaleString('vi-VN', { maximumFractionDigits: 3 })} ${unit === 'g' ? 'g' : 'kg'}/cây`;
}

function calcPlotRowLengthM(p) {
  const ts = Math.max(0.5, Number(p.tree_spacing_m || 3.0));
  const pRows = p.plot_rows || [];
  if (pRows.length > 0) {
    return pRows.reduce((sum, rw) => {
      const cnt = Number(rw.coffee_count || 0);
      return sum + (cnt > 1 ? (cnt - 1) * ts : 0);
    }, 0);
  }
  const rt = p.row_totals || {};
  const rowCnt = Number(rt.rows || p.row_count || 0);
  const coffee = Number(rt.coffee ?? p.tree_count ?? 0);
  return Math.max(0, coffee - rowCnt) * ts;
}

function updateEstimateSandbox() {
  const resEl = document.getElementById('est-sb-result');
  if (!resEl) return;
  const n = state.estNorms;
  const t = Math.max(0, Number(document.getElementById('est-sb-trees')?.value || 100));
  const rowM = Math.max(0, Number(document.getElementById('est-sb-rowm')?.value || 100));
  const g = Math.max(0, Number(document.getElementById('est-sb-gram')?.value || 5));

  const em = Math.ceil(t * Number(n.emitters_per_tree || 1));
  const latM = Math.round(rowM * Number(n.lateral_m_per_row_m || 1) * 10) / 10;
  const mainM = Math.round((latM * (Number(n.main_m_per_100m_lateral || 10) / 100)) * 10) / 10;
  const fertKg = (t * g) / 1000;
  resEl.innerHTML =
    `• <strong>${fmtNum(t)} cây</strong> × ${n.emitters_per_tree} = <strong style="color:#38bdf8;">${fmtNum(em)} béc tưới</strong><br/>` +
    `• <strong>${fmtNum(rowM)}m hàng</strong> → <strong style="color:#38bdf8;">${fmtNum(latM)}m ống nhỏ</strong> &amp; <strong style="color:#38bdf8;">${fmtNum(mainM)}m ống to</strong> <em>(${n.main_m_per_100m_lateral}m/100m, chưa +${n.pipe_slack_pct}% dư)</em><br/>` +
    `• <strong>${fmtNum(t)} cây</strong> × ${fmtNum(g)}g phân = <strong style="color:var(--emerald-400);">${fmtNum(Math.round(t * g))} g (${fertKg.toLocaleString('vi-VN', { maximumFractionDigits: 3 })} kg)</strong>`;
}

function applyEstViewMode(mode) {
  const effective = ['summary', 'plots', 'crops'].includes(mode) ? mode : 'summary';
  state.estViewMode = effective;
  document.querySelectorAll('[data-est-view]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.estView === effective);
  });
  const map = {
    'est-card-summary': effective === 'summary',
    'est-card-plots': effective === 'plots',
    'est-card-crops': effective === 'crops',
  };
  Object.entries(map).forEach(([id, show]) => {
    const el = document.getElementById(id);
    if (el) el.style.display = show ? '' : 'none';
  });
}

function openPrefilledExpense(item) {
  openExpenseModal();
  const nameEl = document.querySelector('#form-expense input[name="item_name"]');
  const qtyEl = document.getElementById('exp-qty');
  const unitEl = document.getElementById('exp-unit-select');
  const priceEl = document.getElementById('exp-unit-price');
  const totalEl = document.getElementById('exp-total');
  const scopeEl = document.getElementById('expense-scope-select');
  const catEl = document.getElementById('expense-category-select');
  const noteEl = document.querySelector('#form-expense input[name="note"]');

  if (nameEl) nameEl.value = item.name;
  if (qtyEl) qtyEl.value = String(item.qty);
  if (unitEl) {
    if (![...unitEl.options].some(o => o.value === item.unit)) {
      const opt = document.createElement('option');
      opt.value = item.unit;
      opt.textContent = item.unit;
      unitEl.appendChild(opt);
    }
    unitEl.value = item.unit;
  }
  if (priceEl) setMoneyValue(priceEl, item.price);
  syncExpensePriceUnitOptions(item.unit);
  if (totalEl) setMoneyValue(totalEl, item.total);
  updateExpenseTotalPreview();
  if (scopeEl && [...scopeEl.options].some(o => o.value === item.scope)) scopeEl.value = item.scope;
  const plotEl = document.getElementById('expense-plot-select');
  if (plotEl) {
    plotEl.value = (item.plotId && item.plotId !== 'ALL' && [...plotEl.options].some(o => o.value === item.plotId))
      ? item.plotId
      : '';
  }
  if (catEl && item.cat) {
    const expCats = state.data?.expense_categories || [];
    let matchedCode = [...catEl.options].some(o => o.value === item.cat) ? item.cat : null;
    if (!matchedCode) {
      const kwGroups = {
        IRRIGATION: [['ống tưới', 'ống nước', 'ống'], ['tưới', 'béc', 'nước', 'irrigation', 'water']],
        PESTICIDE: [['thuốc trừ sâu', 'bvtv'], ['thuốc', 'sinh học', 'pesticide']],
        FERTILIZER: [['phân bón'], ['phân', 'npk', 'fertilizer']],
        LABOR: [['nhân công'], ['thuê', 'công', 'labor']],
      };
      const groups = kwGroups[item.cat] || [];
      for (const kws of groups) {
        const found = expCats.find(c => {
          const nm = String(c.name || '').toLowerCase();
          return kws.some(kw => nm.includes(kw));
        });
        if (found) { matchedCode = found.code; break; }
      }
    }
    if (matchedCode) catEl.value = matchedCode;
  }
  if (noteEl) noteEl.value = `Lập từ bảng Dự trù vật tư (${item.basis})`;

  const fixedChk = document.getElementById('exp-is-fixed-asset');
  const lifeEl = document.getElementById('exp-useful-life');
  if (fixedChk) {
    fixedChk.checked = Boolean(item.depYears && item.depYears >= 2);
    if (lifeEl && item.depYears >= 2) lifeEl.value = String(item.depYears);
    updateDepreciationPreview();
  }
}

function renderMaterialEstimateTab() {
  if (!state.data) return;
  const n = state.estNorms;
  const allPlots = state.data.plots || [];
  const plots = state.estPlotFilter === 'ALL'
    ? allPlots
    : allPlots.filter(p => p.id === state.estPlotFilter);

  const latFactor = Math.max(0, Number(n.lateral_m_per_row_m ?? 1.0));
  const mainRatio = Math.max(0, Number(n.main_m_per_100m_lateral ?? 10.0)) / 100;
  const slackFactor = 1 + Math.max(0, Number(n.pipe_slack_pct || 0)) / 100;
  const mainFeedPerPlot = Math.max(0, Number(n.main_feed_per_plot_m || 0));
  const coilLen = Math.max(10, Number(n.coil_length_m || 200));
  const emPerTree = Math.max(0, Number(n.emitters_per_tree ?? 1));

  // Liều phân theo từng loại cây quy đổi ra kg/cây
  const cfNpkKg = doseToKg(n.coffee_npk_dose, n.coffee_npk_unit);
  const cfOrgKg = doseToKg(n.coffee_org_dose, n.coffee_org_unit);
  const cfKaliKg = doseToKg(n.coffee_kali_dose, n.coffee_kali_unit);
  const cfLimeKg = doseToKg(n.coffee_lime_dose, n.coffee_lime_unit);
  const pepKg = doseToKg(n.pepper_fert_dose, n.pepper_fert_unit);
  const durKg = doseToKg(n.durian_fert_dose, n.durian_fert_unit);
  const areKg = doseToKg(n.areca_fert_dose, n.areca_fert_unit);
  const othKg = doseToKg(n.other_fert_dose, n.other_fert_unit);

  const rowsCalc = plots.map(p => {
    const rt = p.row_totals || {};
    const rowCnt = Number(rt.rows || p.row_count || 0);
    const coffee = Number(rt.coffee ?? p.tree_count ?? 0);
    const pepper = Number(rt.pepper || 0);
    const durian = Number(rt.durian || 0);
    const areca = Number(rt.areca || 0);
    const other = Number(rt.other_fruit || 0);
    const totalTrees = coffee + pepper + durian + areca + other;
    const areaM2 = Number(p.area_m2 || 0);
    const areaHa = areaM2 / 10000;
    const rs = Number(p.row_spacing_m || 3.0);
    const ts = Number(p.tree_spacing_m || 3.0);
    const orientLabel = (p.row_orientation || 'HORIZONTAL') === 'HORIZONTAL' ? 'ngang' : 'dọc';

    const rowLengthM = Math.round(calcPlotRowLengthM(p));
    const lateralRawM = rowLengthM * latFactor;
    const lateralM = Math.ceil(lateralRawM * slackFactor);
    const mainM = Math.ceil(lateralM * mainRatio + mainFeedPerPlot);
    const emitters = Math.ceil(totalTrees * emPerTree);

    const irrCost =
      lateralM * Number(n.lateral_pipe_price_vnd || 0) +
      mainM * Number(n.main_pipe_price_vnd || 0) +
      emitters * Number(n.emitter_price_vnd || 0);

    const npkKgTot = coffee * cfNpkKg;
    const orgKgTot = coffee * cfOrgKg;
    const kaliKgTot = coffee * cfKaliKg;
    const limeKgTot = coffee * cfLimeKg;
    const pepFertKgTot = pepper * pepKg;
    const durFertKgTot = durian * durKg;
    const areFertKgTot = areca * areKg;
    const othFertKgTot = other * othKg;
    const totalFertKg = npkKgTot + orgKgTot + kaliKgTot + limeKgTot + pepFertKgTot + durFertKgTot + areFertKgTot + othFertKgTot;

    const fertCost =
      npkKgTot * Number(n.npk_price_vnd || 0) +
      orgKgTot * Number(n.organic_price_vnd || 0) +
      kaliKgTot * Number(n.kali_price_vnd || 0) +
      limeKgTot * Number(n.lime_price_vnd || 0) +
      pepFertKgTot * Number(n.pepper_fert_price_vnd || 0) +
      durFertKgTot * Number(n.durian_fert_price_vnd || 0) +
      areFertKgTot * Number(n.areca_fert_price_vnd || 0) +
      othFertKgTot * Number(n.other_fert_price_vnd || 0);

    const pestL = areaHa * Number(n.pesticide_liter_per_ha_round || 0) * Number(n.pesticide_rounds_per_year || 0);
    const laborDays = areaHa * Number(n.labor_days_per_ha || 0);
    const opsCost = pestL * Number(n.pesticide_price_vnd || 0) + laborDays * Number(n.labor_price_vnd || 0);

    const cost = irrCost + fertCost + opsCost;
    return {
      p, rowCnt, orientLabel, coffee, pepper, durian, areca, other, totalTrees,
      areaM2, areaHa, rs, ts, rowLengthM, lateralM, mainM, emitters, irrCost,
      npkKgTot, orgKgTot, kaliKgTot, limeKgTot, pepFertKgTot, durFertKgTot, areFertKgTot, othFertKgTot,
      totalFertKg, fertCost, pestL, laborDays, opsCost, cost,
    };
  });

  const sum = (f) => rowsCalc.reduce((acc, r) => acc + r[f], 0);
  const totAreaM2 = sum('areaM2');
  const totAreaHa = sum('areaHa');
  const totRows = sum('rowCnt');
  const totRowLenM = sum('rowLengthM');
  const totCoffee = sum('coffee');
  const totPepper = sum('pepper');
  const totDurian = sum('durian');
  const totAreca = sum('areca');
  const totOther = sum('other');
  const totAllTrees = sum('totalTrees');
  const totLateral = sum('lateralM');
  const totMain = sum('mainM');
  const totPipe = totLateral + totMain;
  const totEmitters = sum('emitters');
  const totIrrCost = sum('irrCost');

  const totNpk = sum('npkKgTot');
  const totOrg = sum('orgKgTot');
  const totKali = sum('kaliKgTot');
  const totLime = sum('limeKgTot');
  const totPepF = sum('pepFertKgTot');
  const totDurF = sum('durFertKgTot');
  const totAreF = sum('areFertKgTot');
  const totOthF = sum('othFertKgTot');
  const totFertKg = sum('totalFertKg');
  const totFertCost = sum('fertCost');

  const totPestL = sum('pestL');
  const totLabor = sum('laborDays');
  const totOpsCost = sum('opsCost');
  const totCost = Math.round(sum('cost'));
  const extraPinned = (state.data.custom_trees || []).filter(t => String(t.id || '').startsWith('CT-')).length;

  // KPI cards
  const kpiBox = document.getElementById('est-kpi-cards');
  if (kpiBox) {
    kpiBox.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-header"><span>Tổng dây ống tưới</span><span>💧</span></div>
        <div class="kpi-value" style="color:#38bdf8;">${fmtNum(totPipe)} m</div>
        <div class="kpi-sub">Nhỏ PE: ${fmtNum(totLateral)} m (${Math.ceil(totLateral / coilLen)} cuộn) • To: ${fmtNum(totMain)} m</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-header"><span>Béc tưới &amp; Phụ kiện</span><span>🚿</span></div>
        <div class="kpi-value">${fmtNum(totEmitters)} bộ</div>
        <div class="kpi-sub">${fmtNum(totAllTrees)} cây × ${emPerTree} béc • ${totRows} khởi thủy &amp; bịt</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-header"><span>Tổng phân bón / năm</span><span>🌱</span></div>
        <div class="kpi-value emerald">${fmtWeightShort(totFertKg)}</div>
        <div class="kpi-sub">~${fmtNum(Math.ceil(totFertKg / 50))} bao 50kg (tách đủ 5 loại cây)</div>
      </div>
      <div class="kpi-card" style="border-color:var(--amber-500);">
        <div class="kpi-header"><span>Tổng dự trù chi phí</span><span>💰</span></div>
        <div class="kpi-value amber">${fmtVnd(totCost)}</div>
        <div class="kpi-sub">Tưới: ${fmtVnd(totIrrCost)} • Phân: ${fmtVnd(totFertCost)}</div>
      </div>
    `;
  }

  const noteBox = document.getElementById('est-formula-note');
  if (noteBox) {
    noteBox.innerHTML = `📐 <strong>Công thức đang áp dụng:</strong> ` +
      `<strong>Béc</strong> = <code>${fmtNum(totAllTrees)} cây × ${emPerTree}</code> • ` +
      `<strong>Ống nhỏ PE</strong> = <code>${fmtNum(totRowLenM)}m hàng × ${latFactor} × (1 + ${n.pipe_slack_pct}%) = ${fmtNum(totLateral)}m</code> • ` +
      `<strong>Ống to chính</strong> = <code>${fmtNum(totLateral)}m × ${n.main_m_per_100m_lateral}%${mainFeedPerPlot > 0 ? ` + ${fmtNum(mainFeedPerPlot)}m/khu` : ''} = ${fmtNum(totMain)}m</code>.` +
      (extraPinned > 0 ? ` <em>(Chưa cộng ${extraPinned} cây ghim lẻ ngoài hàng.)</em>` : '');
  }

  // Bước 1: Bảng Số liệu trang trại (chỉ xem, cột chính, bấm dòng xem chi tiết)
  const fixedTbody = document.getElementById('est-fixed-tbody');
  if (fixedTbody) {
    fixedTbody.innerHTML = rowsCalc.map((r, idx) => `
      <tr class="cost-row-clickable" data-est-fixed-idx="${idx}">
        <td><strong>${escapeHtml(r.p.name)}</strong></td>
        <td class="num-col">${r.areaHa.toFixed(2).replace('.', ',')} ha</td>
        <td class="num-col col-hide-sm">${r.rowCnt}</td>
        <td class="num-col"><strong>${fmtNum(r.totalTrees)}</strong></td>
      </tr>
    `).join('');
    fixedTbody.querySelectorAll('[data-est-fixed-idx]').forEach(tr => tr.addEventListener('click', () => {
      const r = rowsCalc[Number(tr.dataset.estFixedIdx)];
      if (!r) return;
      openCostDrawer(r.p.name, [
        ['Diện tích', `${r.areaHa.toFixed(2)} ha (${fmtNum(r.areaM2)} m²)`],
        ['Số hàng & hướng', `${r.rowCnt} hàng ${r.orientLabel}`],
        ['Khoảng cách', `${r.rs.toFixed(1)}m × ${r.ts.toFixed(1)}m`],
        ['Dài hàng ước tính', `${fmtNum(r.rowLengthM)} m`],
        ['Cà phê', `${fmtNum(r.coffee)} cây`],
        ['Tiêu', `${fmtNum(r.pepper)} cây`],
        ['Sầu riêng', `${fmtNum(r.durian)} cây`],
        ['Cau', `${fmtNum(r.areca)} cây`],
        ['Cam / Ổi / Khác', `${fmtNum(r.other)} cây`],
        ['Tổng cây', `${fmtNum(r.totalTrees)} cây`],
      ], 'Số liệu tự động lấy từ tab Khu Cà & Hàng Cây.');
    }));
  }

  // Bảng 1: Tổng hợp vật tư cần mua (gắn sẵn scope + plot theo từng thẻ định mức!)
  const irrScope = n.irr_scope || 'WHOLE_FARM';
  const irrPlot = n.irr_plot || 'ALL';
  const cfScope = n.coffee_fert_scope || 'COFFEE';
  const cfPlot = n.coffee_fert_plot || 'ALL';
  const othScope = n.other_fert_scope || 'WHOLE_FARM';
  const othPlot = n.other_fert_plot || 'ALL';
  const opsScope = n.ops_scope || 'WHOLE_FARM';
  const opsPlot = n.ops_plot || 'ALL';

  const getScopeShort = (sc) => {
    if (sc === 'WHOLE_FARM') return 'Dùng chung';
    const found = (state.data?.revenue_categories || []).find(c => c.code === sc);
    return found ? `${escapeHtml(found.icon || '')} ${escapeHtml(found.name)}`.trim() : escapeHtml(sc);
  };
  const getPlotShort = (pid) => {
    if (!pid || pid === 'ALL') return 'Tất cả khu';
    const found = allPlots.find(p => p.id === pid);
    return found ? found.code : pid;
  };
  const subsetPlots = (pid) => (!pid || pid === 'ALL') ? allPlots : allPlots.filter(p => p.id === pid);

  // Tính nhanh chỉ số tạm tính riêng ngay trên từng thẻ (theo đúng Loại cây × Khu cà người dùng chọn!)
  const calcMiniPlots = (pid) => {
    const sub = subsetPlots(pid);
    return sub.reduce((acc, p) => {
      const rt = p.row_totals || {};
      const coffee = Number(rt.coffee ?? p.tree_count ?? 0);
      const pepper = Number(rt.pepper || 0);
      const durian = Number(rt.durian || 0);
      const areca = Number(rt.areca || 0);
      const other = Number(rt.other_fruit || 0);
      const areaHa = Number(p.area_m2 || 0) / 10000;
      const rowLenM = Math.round(calcPlotRowLengthM(p));
      const latM = Math.ceil(rowLenM * latFactor * slackFactor);
      const mainM = Math.ceil(latM * mainRatio + mainFeedPerPlot);
      acc.coffee += coffee;
      acc.pepper += pepper;
      acc.durian += durian;
      acc.areca += areca;
      acc.other += other;
      acc.totalTrees += coffee + pepper + durian + areca + other;
      acc.areaHa += areaHa;
      acc.latM += latM;
      acc.mainM += mainM;
      return acc;
    }, { coffee: 0, pepper: 0, durian: 0, areca: 0, other: 0, totalTrees: 0, areaHa: 0, latM: 0, mainM: 0 });
  };

  const countByScope = (agg, sc) => {
    if (sc === 'COFFEE') return agg.coffee;
    if (sc === 'PEPPER') return agg.pepper;
    if (sc === 'DURIAN') return agg.durian;
    if (sc === 'FRUIT_OTHER') return agg.other;
    if (String(sc || '').includes('CAU') || String(sc || '').includes('ARECA')) return agg.areca;
    return agg.totalTrees;
  };

  const miniIrrEl = document.getElementById('est-mini-irr');
  if (miniIrrEl) {
    const a = calcMiniPlots(irrPlot);
    const emCnt = Math.ceil(countByScope(a, irrScope) * emPerTree);
    const costIrr = a.latM * n.lateral_pipe_price_vnd + a.mainM * n.main_pipe_price_vnd + emCnt * n.emitter_price_vnd;
    miniIrrEl.innerHTML = `📌 <strong>${escapeHtml(getScopeShort(irrScope))} • ${escapeHtml(getPlotShort(irrPlot))}:</strong> ` +
      `${fmtNum(a.latM)}m ống nhỏ • ${fmtNum(a.mainM)}m ống to • ${fmtNum(emCnt)} béc → <strong style="color:var(--tp-warn);">${fmtVnd(costIrr)}</strong>`;
  }

  const miniCfEl = document.getElementById('est-mini-coffee');
  if (miniCfEl) {
    const a = calcMiniPlots(cfPlot);
    const trees = cfScope === 'WHOLE_FARM' ? a.totalTrees : countByScope(a, cfScope);
    const totKg = trees * (cfNpkKg + cfOrgKg + cfKaliKg + cfLimeKg);
    const totC = trees * (cfNpkKg * n.npk_price_vnd + cfOrgKg * n.organic_price_vnd + cfKaliKg * n.kali_price_vnd + cfLimeKg * n.lime_price_vnd);
    miniCfEl.innerHTML = `📌 <strong>${escapeHtml(getScopeShort(cfScope))} • ${escapeHtml(getPlotShort(cfPlot))}:</strong> ` +
      `${fmtNum(trees)} cây → <strong>${fmtWeightShort(totKg)}</strong> → <strong style="color:var(--tp-warn);">${fmtVnd(totC)}</strong>`;
  }

  const miniOthEl = document.getElementById('est-mini-other');
  if (miniOthEl) {
    const a = calcMiniPlots(othPlot);
    let labelOth = '';
    let kgOth = 0;
    let costOth = 0;
    if (othScope === 'PEPPER') {
      kgOth = a.pepper * pepKg; costOth = kgOth * n.pepper_fert_price_vnd; labelOth = `${fmtNum(a.pepper)} trụ tiêu`;
    } else if (othScope === 'DURIAN') {
      kgOth = a.durian * durKg; costOth = kgOth * n.durian_fert_price_vnd; labelOth = `${fmtNum(a.durian)} cây SR`;
    } else if (String(othScope || '').includes('CAU') || String(othScope || '').includes('ARECA')) {
      kgOth = a.areca * areKg; costOth = kgOth * n.areca_fert_price_vnd; labelOth = `${fmtNum(a.areca)} cây cau`;
    } else if (othScope === 'FRUIT_OTHER') {
      kgOth = a.other * othKg; costOth = kgOth * n.other_fert_price_vnd; labelOth = `${fmtNum(a.other)} cây ăn trái`;
    } else {
      kgOth = a.pepper * pepKg + a.durian * durKg + a.areca * areKg + a.other * othKg;
      costOth = a.pepper * pepKg * n.pepper_fert_price_vnd + a.durian * durKg * n.durian_fert_price_vnd + a.areca * areKg * n.areca_fert_price_vnd + a.other * othKg * n.other_fert_price_vnd;
      labelOth = `${fmtNum(a.pepper + a.durian + a.areca + a.other)} cây xen`;
    }
    miniOthEl.innerHTML = `📌 <strong>${escapeHtml(getScopeShort(othScope))} • ${escapeHtml(getPlotShort(othPlot))}:</strong> ` +
      `${labelOth} → <strong>${fmtWeightShort(kgOth)}</strong> → <strong style="color:var(--tp-warn);">${fmtVnd(costOth)}</strong>`;
  }

  const miniOpsEl = document.getElementById('est-mini-ops');
  const miniBvtvEl = document.getElementById('est-mini-bvtv');
  if (miniOpsEl || miniBvtvEl) {
    const a = calcMiniPlots(opsPlot);
    const pL = a.areaHa * n.pesticide_liter_per_ha_round * n.pesticide_rounds_per_year;
    const lD = a.areaHa * n.labor_days_per_ha;
    if (miniBvtvEl) miniBvtvEl.textContent = fmtVnd(pL * n.pesticide_price_vnd);
    if (miniOpsEl) miniOpsEl.textContent = fmtVnd(lD * n.labor_price_vnd);
  }

  const arecaCatObj = (state.data?.revenue_categories || []).find(c => String(c.code || '').includes('CAU') || String(c.name || '').toLowerCase().includes('cau'));
  const arecaScopeCode = arecaCatObj ? arecaCatObj.code : 'WHOLE_FARM';

  const allItems = [
    { name: 'Ống nhánh nhỏ PE tưới theo hàng', basis: `${fmtNum(totRowLenM)}m hàng × ${latFactor} (+${n.pipe_slack_pct}% dư)`, qty: totLateral, unit: 'mét', conv: `${Math.ceil(totLateral / coilLen)} cuộn (${coilLen}m/cuộn)`, price: n.lateral_pipe_price_vnd, total: totLateral * n.lateral_pipe_price_vnd, scope: irrScope, plotId: irrPlot, cat: 'IRRIGATION', depYears: 5 },
    { name: 'Ống chính to PVC / HDPE', basis: `${n.main_m_per_100m_lateral}m / 100m ống nhỏ${mainFeedPerPlot > 0 ? ` + ${mainFeedPerPlot}m/khu` : ''}`, qty: totMain, unit: 'mét', conv: `${Math.ceil(totMain / 4)} ống 4m`, price: n.main_pipe_price_vnd, total: totMain * n.main_pipe_price_vnd, scope: irrScope, plotId: irrPlot, cat: 'IRRIGATION', depYears: 10 },
    { name: 'Béc tưới phun mưa / nhỏ giọt + khởi thủy', basis: `${fmtNum(totAllTrees)} cây × ${emPerTree} béc/cây`, qty: totEmitters, unit: 'cái', conv: `+ ${totRows} van/khởi thủy + ${totRows} bịt cuối`, price: n.emitter_price_vnd, total: totEmitters * n.emitter_price_vnd, scope: irrScope, plotId: irrPlot, cat: 'IRRIGATION', depYears: 5 },
    { name: 'Phân NPK (Cà phê)', basis: `${fmtNum(totCoffee)} cây × ${fmtDoseLabel(n.coffee_npk_dose, n.coffee_npk_unit)}`, qty: totNpk < 1 ? Math.round(totNpk * 1000) : Math.round(totNpk * 10) / 10, unit: totNpk < 1 ? 'g' : 'kg', conv: `${fmtWeightSmart(totNpk)} • ${Math.ceil(totNpk / 50)} bao 50kg`, price: totNpk < 1 ? n.npk_price_vnd / 1000 : n.npk_price_vnd, total: totNpk * n.npk_price_vnd, scope: cfScope, plotId: cfPlot, cat: 'FERTILIZER', cropKey: 'COFFEE' },
    { name: 'Phân hữu cơ vi sinh (Cà phê)', basis: `${fmtNum(totCoffee)} cây × ${fmtDoseLabel(n.coffee_org_dose, n.coffee_org_unit)}`, qty: totOrg < 1 ? Math.round(totOrg * 1000) : Math.round(totOrg * 10) / 10, unit: totOrg < 1 ? 'g' : 'kg', conv: `${fmtWeightSmart(totOrg)} • ${Math.ceil(totOrg / 50)} bao 50kg`, price: totOrg < 1 ? n.organic_price_vnd / 1000 : n.organic_price_vnd, total: totOrg * n.organic_price_vnd, scope: cfScope, plotId: cfPlot, cat: 'FERTILIZER', cropKey: 'COFFEE' },
    { name: 'Phân Kali nuôi hạt (Cà phê)', basis: `${fmtNum(totCoffee)} cây × ${fmtDoseLabel(n.coffee_kali_dose, n.coffee_kali_unit)}`, qty: totKali < 1 ? Math.round(totKali * 1000) : Math.round(totKali * 10) / 10, unit: totKali < 1 ? 'g' : 'kg', conv: `${fmtWeightSmart(totKali)} • ${Math.ceil(totKali / 50)} bao 50kg`, price: totKali < 1 ? n.kali_price_vnd / 1000 : n.kali_price_vnd, total: totKali * n.kali_price_vnd, scope: cfScope, plotId: cfPlot, cat: 'FERTILIZER', cropKey: 'COFFEE' },
    { name: 'Vôi bột cải tạo đất (Cà phê)', basis: `${fmtNum(totCoffee)} cây × ${fmtDoseLabel(n.coffee_lime_dose, n.coffee_lime_unit)}`, qty: totLime < 1 ? Math.round(totLime * 1000) : Math.round(totLime * 10) / 10, unit: totLime < 1 ? 'g' : 'kg', conv: `${fmtWeightSmart(totLime)} • ${Math.ceil(totLime / 50)} bao 50kg`, price: totLime < 1 ? n.lime_price_vnd / 1000 : n.lime_price_vnd, total: totLime * n.lime_price_vnd, scope: cfScope, plotId: cfPlot, cat: 'FERTILIZER', cropKey: 'COFFEE' },
    { name: 'Phân bón Hồ tiêu', basis: `${fmtNum(totPepper)} cây × ${fmtDoseLabel(n.pepper_fert_dose, n.pepper_fert_unit)}`, qty: totPepF < 1 ? Math.round(totPepF * 1000) : Math.round(totPepF * 10) / 10, unit: totPepF < 1 ? 'g' : 'kg', conv: totPepF > 0 ? `${fmtWeightSmart(totPepF)} • ${Math.ceil(totPepF / 50)} bao 50kg` : '—', price: totPepF < 1 ? n.pepper_fert_price_vnd / 1000 : n.pepper_fert_price_vnd, total: totPepF * n.pepper_fert_price_vnd, scope: othScope === 'WHOLE_FARM' ? 'PEPPER' : othScope, plotId: othPlot, cat: 'FERTILIZER', cropKey: 'PEPPER' },
    { name: 'Phân bón Sầu riêng', basis: `${fmtNum(totDurian)} cây × ${fmtDoseLabel(n.durian_fert_dose, n.durian_fert_unit)}`, qty: totDurF < 1 ? Math.round(totDurF * 1000) : Math.round(totDurF * 10) / 10, unit: totDurF < 1 ? 'g' : 'kg', conv: totDurF > 0 ? `${fmtWeightSmart(totDurF)} • ${Math.ceil(totDurF / 50)} bao 50kg` : '—', price: totDurF < 1 ? n.durian_fert_price_vnd / 1000 : n.durian_fert_price_vnd, total: totDurF * n.durian_fert_price_vnd, scope: othScope === 'WHOLE_FARM' ? 'DURIAN' : othScope, plotId: othPlot, cat: 'FERTILIZER', cropKey: 'DURIAN' },
    { name: 'Phân bón Cau', basis: `${fmtNum(totAreca)} cây × ${fmtDoseLabel(n.areca_fert_dose, n.areca_fert_unit)}`, qty: totAreF < 1 ? Math.round(totAreF * 1000) : Math.round(totAreF * 10) / 10, unit: totAreF < 1 ? 'g' : 'kg', conv: totAreF > 0 ? `${fmtWeightSmart(totAreF)} • ${Math.ceil(totAreF / 50)} bao 50kg` : '—', price: totAreF < 1 ? n.areca_fert_price_vnd / 1000 : n.areca_fert_price_vnd, total: totAreF * n.areca_fert_price_vnd, scope: othScope === 'WHOLE_FARM' ? arecaScopeCode : othScope, plotId: othPlot, cat: 'FERTILIZER', cropKey: arecaScopeCode },
    { name: 'Phân bón Cam / Ổi / Khác', basis: `${fmtNum(totOther)} cây × ${fmtDoseLabel(n.other_fert_dose, n.other_fert_unit)}`, qty: totOthF < 1 ? Math.round(totOthF * 1000) : Math.round(totOthF * 10) / 10, unit: totOthF < 1 ? 'g' : 'kg', conv: totOthF > 0 ? `${fmtWeightSmart(totOthF)} • ${Math.ceil(totOthF / 50)} bao 50kg` : '—', price: totOthF < 1 ? n.other_fert_price_vnd / 1000 : n.other_fert_price_vnd, total: totOthF * n.other_fert_price_vnd, scope: othScope === 'WHOLE_FARM' ? 'FRUIT_OTHER' : othScope, plotId: othPlot, cat: 'FERTILIZER', cropKey: 'FRUIT_OTHER' },
    { name: 'Thuốc BVTV / Chế phẩm sinh học', basis: `${totAreaHa.toFixed(2)} ha × ${n.pesticide_liter_per_ha_round} lít × ${n.pesticide_rounds_per_year} đợt`, qty: Math.round(totPestL * 100) / 100, unit: 'lít', conv: `~${Math.ceil(totPestL)} chai/lít`, price: n.pesticide_price_vnd, total: totPestL * n.pesticide_price_vnd, scope: opsScope, plotId: opsPlot, cat: 'PESTICIDE' },
    { name: 'Nhân công dự trù cả năm', basis: `${totAreaHa.toFixed(2)} ha × ${n.labor_days_per_ha} công/ha`, qty: Math.round(totLabor * 100) / 100, unit: 'công', conv: `~${Math.ceil(totLabor)} công (~${Math.ceil(totLabor / 12)}/tháng)`, price: n.labor_price_vnd, total: totLabor * n.labor_price_vnd, scope: opsScope, plotId: opsPlot, cat: 'LABOR' },
  ];

  // Lọc bảng Tổng hợp theo dropdown #est-filter-crop ở đầu trang (nếu chọn 1 loại cây cụ thể)
  const items = state.estCropFilter === 'ALL'
    ? allItems
    : allItems.filter(it => it.cropKey ? (it.cropKey === state.estCropFilter) : (it.scope === state.estCropFilter));
  const filteredItemsTotal = items.reduce((acc, it) => acc + it.total, 0);

  const sumTbody = document.getElementById('est-summary-tbody');
  if (sumTbody) {
    sumTbody.innerHTML = items.map((it, idx) => `
      <tr class="cost-row-clickable" data-est-sum-idx="${idx}">
        <td><strong>${escapeHtml(it.name)}</strong><span class="cell-sub-clean">${escapeHtml(getScopeShort(it.scope).replace(/<[^>]+>/g, ''))} • ${escapeHtml(getPlotShort(it.plotId))}</span></td>
        <td class="num-col col-hide-sm">${it.qty.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} ${escapeHtml(it.unit)}</td>
        <td class="num-col"><strong>${fmtVnd(it.total)}</strong></td>
      </tr>
    `).join('') + `
      <tr class="est-total-row">
        <td colspan="2">${state.estCropFilter === 'ALL' ? 'Tổng dự trù cần mua' : `Tổng dự trù (${escapeHtml(getScopeShort(state.estCropFilter).replace(/<[^>]+>/g, ''))})`}</td>
        <td class="num-col">${fmtVnd(filteredItemsTotal)}</td>
      </tr>
    `;
    sumTbody.querySelectorAll('[data-est-sum-idx]').forEach(tr => tr.addEventListener('click', () => {
      const it = items[Number(tr.dataset.estSumIdx)];
      if (!it) return;
      openCostDrawer(it.name, [
        ['Cơ sở tính', it.basis],
        ['Số lượng', `${it.qty.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} ${it.unit}`],
        ['Quy đổi', it.conv],
        ['Đơn giá dự kiến', `${fmtVnd(it.price)}/${it.unit}`],
        ['Thành tiền', fmtVnd(it.total)],
      ], '', `<button type="button" class="btn btn-primary" id="cd-est-to-exp">Ghi chi phí</button>`);
      document.getElementById('cd-est-to-exp')?.addEventListener('click', () => { closeCostDrawer(); openPrefilledExpense(it); });
    }));
  }

  // Bảng 2: Dự trù theo khu (gọn cột, bấm dòng xem chi tiết)
  const plotTbody = document.getElementById('est-plots-tbody');
  if (plotTbody) {
    plotTbody.innerHTML = rowsCalc.map((r, idx) => `
      <tr class="cost-row-clickable" data-est-plot-idx="${idx}">
        <td><strong>${escapeHtml(r.p.name)}</strong><span class="cell-sub-clean">${fmtNum(r.totalTrees)} cây • ${r.areaHa.toFixed(2)} ha</span></td>
        <td class="num-col col-hide-sm">${fmtVnd(r.irrCost)}</td>
        <td class="num-col col-hide-sm">${fmtVnd(r.fertCost)}</td>
        <td class="num-col"><strong>${fmtVnd(r.cost)}</strong></td>
      </tr>
    `).join('') + `
      <tr class="est-total-row">
        <td>Tổng ${rowsCalc.length} khu</td>
        <td class="num-col col-hide-sm">${fmtVnd(totIrrCost)}</td>
        <td class="num-col col-hide-sm">${fmtVnd(totFertCost)}</td>
        <td class="num-col">${fmtVnd(totCost)}</td>
      </tr>
    `;
    plotTbody.querySelectorAll('[data-est-plot-idx]').forEach(tr => tr.addEventListener('click', () => {
      const r = rowsCalc[Number(tr.dataset.estPlotIdx)];
      if (!r) return;
      openCostDrawer(`Dự trù — ${r.p.name}`, [
        ['Số hàng & cây', `${r.rowCnt} hàng • ${fmtNum(r.totalTrees)} cây`],
        ['Chiều dài hàng', `${fmtNum(r.rowLengthM)} m`],
        ['Béc tưới', `${fmtNum(r.emitters)} bộ`],
        ['Ống nhỏ / Ống to', `${fmtNum(r.lateralM)} m / ${fmtNum(r.mainM)} m`],
        ['Tiền tưới', fmtVnd(r.irrCost)],
        ['Phân bón', `${fmtWeightShort(r.totalFertKg)} (${fmtVnd(r.fertCost)})`],
        ['BVTV + Nhân công', fmtVnd(r.opsCost)],
        ['Tổng dự trù khu', fmtVnd(r.cost)],
      ]);
    }));
  }

  // Bảng 3: Dự trù chi phí theo từng loại cây trồng
  const cropRows = [
    {
      label: '☕ Cà phê',
      sub: 'Gồm NPK + Hữu cơ + Kali + Vôi',
      trees: totCoffee,
      doseText: `${fmtDoseLabel(n.coffee_npk_dose, n.coffee_npk_unit)} NPK • ${fmtDoseLabel(n.coffee_org_dose, n.coffee_org_unit)} HC`,
      fertKg: totNpk + totOrg + totKali + totLime,
      fertCost: totNpk * n.npk_price_vnd + totOrg * n.organic_price_vnd + totKali * n.kali_price_vnd + totLime * n.lime_price_vnd,
    },
    {
      label: '🌶️ Hồ tiêu',
      sub: 'Phân chuyên dùng tiêu',
      trees: totPepper,
      doseText: fmtDoseLabel(n.pepper_fert_dose, n.pepper_fert_unit),
      fertKg: totPepF,
      fertCost: totPepF * n.pepper_fert_price_vnd,
    },
    {
      label: '🌳 Sầu riêng',
      sub: 'Phân chuyên dùng sầu riêng',
      trees: totDurian,
      doseText: fmtDoseLabel(n.durian_fert_dose, n.durian_fert_unit),
      fertKg: totDurF,
      fertCost: totDurF * n.durian_fert_price_vnd,
    },
    {
      label: '🌴 Cau',
      sub: 'Phân bón cho cây cau',
      trees: totAreca,
      doseText: fmtDoseLabel(n.areca_fert_dose, n.areca_fert_unit),
      fertKg: totAreF,
      fertCost: totAreF * n.areca_fert_price_vnd,
    },
    {
      label: '🍊 Cam / Ổi / Khác',
      sub: 'Phân bón cây ăn trái xen',
      trees: totOther,
      doseText: fmtDoseLabel(n.other_fert_dose, n.other_fert_unit),
      fertKg: totOthF,
      fertCost: totOthF * n.other_fert_price_vnd,
    },
  ].map(cr => {
    const emitters = Math.ceil(cr.trees * emPerTree);
    const emCost = emitters * Number(n.emitter_price_vnd || 0);
    return { ...cr, emitters, emCost, total: cr.fertCost + emCost };
  });

  const cropsTbody = document.getElementById('est-crops-tbody');
  if (cropsTbody) {
    const totCropCost = cropRows.reduce((a, c) => a + c.total, 0);
    cropsTbody.innerHTML = cropRows.map((c, idx) => `
      <tr class="cost-row-clickable" data-est-crop-idx="${idx}">
        <td><strong>${escapeHtml(c.label.replace(/^[\p{Emoji}\u200d\ufe0f\s]+/u, ''))}</strong><span class="cell-sub-clean">${escapeHtml(c.sub)}</span></td>
        <td class="num-col col-hide-sm">${fmtNum(c.trees)}</td>
        <td class="num-col"><strong>${fmtVnd(c.total)}</strong></td>
      </tr>
    `).join('') + `
      <tr class="est-total-row">
        <td colspan="2">Tổng theo loại cây</td>
        <td class="num-col">${fmtVnd(totCropCost)}</td>
      </tr>
    `;
    cropsTbody.querySelectorAll('[data-est-crop-idx]').forEach(tr => tr.addEventListener('click', () => {
      const c = cropRows[Number(tr.dataset.estCropIdx)];
      if (!c) return;
      openCostDrawer(`Dự trù — ${c.label.replace(/^[\p{Emoji}\u200d\ufe0f\s]+/u, '')}`, [
        ['Số cây', `${fmtNum(c.trees)} cây`],
        ['Béc tưới cần', `${fmtNum(c.emitters)} bộ (${fmtVnd(c.emCost)})`],
        ['Liều phân / cây', c.doseText],
        ['Tổng lượng phân', fmtWeightSmart(c.fertKg)],
        ['Tiền phân', fmtVnd(c.fertCost)],
        ['Tổng theo cây', fmtVnd(c.total)],
      ], `Chi phí dùng chung toàn vườn (ống dẫn + BVTV + công): ${fmtVnd(totLateral * n.lateral_pipe_price_vnd + totMain * n.main_pipe_price_vnd + totOpsCost)}.`);
    }));
  }

  applyEstViewMode(state.estViewMode);
  updateEstimateSandbox();
}

function updateEditPlotDensityPreview() {
  const rs = Number(document.getElementById('edit-plot-row-spacing')?.value || 0);
  const ts = Number(document.getElementById('edit-plot-tree-spacing')?.value || 0);
  const area = Number(document.getElementById('edit-plot-area')?.value || 0);
  const el = document.getElementById('edit-plot-density-preview');
  if (!el) return;
  if (rs > 0 && ts > 0) {
    const perHa = Math.round(10000 / (rs * ts));
    const estForArea = area > 0 ? Math.round(area / (rs * ts)) : 0;
    el.textContent = `📏 Mật độ lý thuyết: ~${fmtNum(perHa)} cây/ha • Với ${fmtNum(area)} m² ≈ ${fmtNum(estForArea)} cây (tự động đồng bộ sang tab Dự trù vật tư).`;
  } else {
    el.textContent = 'Nhập khoảng cách hàng & cây lớn hơn 0m để tính mật độ.';
  }
}

function openEditPlotModal(plotId) {
  const p = (state.data?.plots || []).find(x => x.id === plotId);
  if (!p) return;
  state.editPlotUpdatedAt = p.updated_at ?? '';
  document.getElementById('edit-plot-id').value = p.id;
  document.getElementById('edit-plot-name').value = p.name;
  document.getElementById('edit-plot-status').value = p.status;
  document.getElementById('edit-plot-variety').value = p.variety;
  document.getElementById('edit-plot-intercrop').value = p.intercrop_variety || '';
  document.getElementById('edit-plot-area').value = p.area_m2;
  document.getElementById('edit-plot-year').value = p.planted_year;
  document.getElementById('edit-plot-trees').value = p.tree_count;
  document.getElementById('edit-plot-intercrop-count').value = p.intercrop_count || 0;
  document.getElementById('edit-plot-orientation').value = p.row_orientation || 'HORIZONTAL';
  document.getElementById('edit-plot-row-spacing').value = p.row_spacing_m ?? 3.0;
  document.getElementById('edit-plot-tree-spacing').value = p.tree_spacing_m ?? 3.0;
  document.getElementById('edit-plot-moisture').value = p.moisture_percent;
  document.getElementById('edit-plot-ph').value = p.soil_ph;
  document.getElementById('edit-plot-notes').value = p.notes || '';
  updateEditPlotDensityPreview();
  openModal('modal-edit-plot');
}

function todayIn2027() {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const yr = (state.season && /^\d{4}$/.test(String(state.season))) ? String(state.season) : String(now.getFullYear());
  return `${yr}-${mm}-${dd}`;
}

function updateDepreciationPreview() {
  const chk = document.getElementById('exp-is-fixed-asset');
  const box = document.getElementById('exp-depreciation-fields');
  if (!chk || !box) return;
  box.style.display = chk.checked ? '' : 'none';
  if (!chk.checked) return;
  const total = parseMoney(document.getElementById('exp-total')?.value);
  const life = Math.max(2, Number(document.getElementById('exp-useful-life')?.value || 5));
  const salvage = Math.max(0, Math.min(total, parseMoney(document.getElementById('exp-salvage-val')?.value)));
  const startYr = Number(document.getElementById('exp-dep-start-year')?.value || 2027);
  const annual = Math.round(Math.max(0, total - salvage) / life);
  const endYr = startYr + life - 1;
  const prev = document.getElementById('exp-dep-preview');
  if (prev) {
    prev.innerHTML = `🔄 <strong>Phân bổ khấu hao đường thẳng:</strong> Mỗi năm tính vào chi phí Lãi/Lỗ <strong>${fmtVnd(annual)}/năm</strong> (từ vụ <strong>${startYr}</strong> đến hết vụ <strong>${endYr}</strong>).`;
  }
}

function syncExpensePriceUnitOptions(keepUnit = null) {
  const uEl = document.getElementById('exp-unit-select');
  const puEl = document.getElementById('exp-price-unit');
  if (!uEl || !puEl) return;
  const u = (uEl.value || 'kg').trim();
  const uLow = u.toLowerCase();
  const prev = keepUnit || puEl.value;
  if (uLow in UNIT_TO_KG) {
    puEl.innerHTML = `<option value="kg">₫/kg</option><option value="yến">₫/yến</option><option value="tạ">₫/tạ</option><option value="tấn">₫/tấn</option>`;
    puEl.value = (prev && prev.toLowerCase() in UNIT_TO_KG) ? prev : u;
  } else {
    puEl.innerHTML = `<option value="${escapeHtml(u)}">₫/${escapeHtml(u)}</option>`;
    puEl.value = u;
  }
}

function openExpenseModal() {
  populateFormSelects();
  document.getElementById('edit-expense-id').value = '';
  const titleEl = document.getElementById('modal-expense-title');
  if (titleEl) titleEl.textContent = '💸 Nhập Chi Phí Mua Vào — Trang trại T&P';
  const btnEl = document.getElementById('btn-submit-expense');
  if (btnEl) btnEl.textContent = 'Lưu Chi Phí';

  const d = todayIn2027();
  document.getElementById('expense-date-input').value = d;
  document.querySelector('#form-expense input[name="item_name"]').value = '';
  document.getElementById('exp-qty').value = '1';
  setMoneyValue(document.getElementById('exp-unit-price'), 0);
  setMoneyValue(document.getElementById('exp-total'), 0);
  document.querySelector('#form-expense input[name="note"]').value = '';
  const chk = document.getElementById('exp-is-fixed-asset');
  if (chk) chk.checked = false;
  const lifeEl = document.getElementById('exp-useful-life');
  if (lifeEl) lifeEl.value = '5';
  setMoneyValue(document.getElementById('exp-salvage-val'), 0);
  const startEl = document.getElementById('exp-dep-start-year');
  if (startEl) startEl.value = d.slice(0, 4);
  syncExpensePriceUnitOptions();
  updateExpenseTotalPreview();
  updateDepreciationPreview();
  openModal('modal-expense');
}

function openEditExpenseModal(expenseId) {
  const e = (state.data?.expenses || []).find(x => x.id === expenseId) ||
    (state.data?.depreciation_summary?.items || []).find(x => x.id === expenseId);
  if (!e) return;
  populateFormSelects();
  state.editExpenseUpdatedAt = e.updated_at ?? '';
  document.getElementById('edit-expense-id').value = e.id;
  const titleEl = document.getElementById('modal-expense-title');
  if (titleEl) titleEl.textContent = '✏️ Sửa Chi Phí Mua Vào';
  const btnEl = document.getElementById('btn-submit-expense');
  if (btnEl) btnEl.textContent = 'Lưu Thay Đổi';

  document.getElementById('expense-scope-select').value = e.target_scope || 'WHOLE_FARM';
  const catSel = document.getElementById('expense-category-select');
  if (catSel && [...catSel.options].some(o => o.value === e.category)) catSel.value = e.category;
  document.getElementById('expense-date-input').value = e.expense_date || todayIn2027();
  document.querySelector('#form-expense select[name="season"]').value = e.season || '2027';
  document.querySelector('#form-expense input[name="item_name"]').value = e.item_name || '';
  document.getElementById('exp-qty').value = String(e.quantity ?? 1);

  const unitSel = document.getElementById('exp-unit-select');
  if (unitSel && e.unit) {
    if (![...unitSel.options].some(o => o.value === e.unit)) {
      const opt = document.createElement('option');
      opt.value = e.unit;
      opt.textContent = e.unit;
      unitSel.appendChild(opt);
    }
    unitSel.value = e.unit;
  }
  syncExpensePriceUnitOptions(e.price_unit || e.unit);
  setMoneyValue(document.getElementById('exp-unit-price'), e.unit_price_vnd || 0);
  setMoneyValue(document.getElementById('exp-total'), e.total_amount_vnd || 0);
  document.getElementById('expense-plot-select').value = e.plot_id || '';
  document.querySelector('#form-expense input[name="note"]').value = e.note || '';

  const isFixed = Number(e.is_fixed_asset || 0) === 1 && Number(e.useful_life_years || 1) >= 2;
  document.getElementById('exp-is-fixed-asset').checked = isFixed;
  document.getElementById('exp-useful-life').value = String(Math.max(2, Number(e.useful_life_years || 5)));
  setMoneyValue(document.getElementById('exp-salvage-val'), e.salvage_value_vnd || 0);
  document.getElementById('exp-dep-start-year').value = String(e.depreciation_start_year || String(e.expense_date || '2027').slice(0, 4));

  updateExpenseTotalPreview();
  // Bảo toàn đúng tổng thành tiền đã lưu nếu người dùng từng nhập tay
  if (Number(e.total_amount_vnd || 0) > 0) setMoneyValue(document.getElementById('exp-total'), e.total_amount_vnd);
  updateDepreciationPreview();
  openModal('modal-expense');
}

function openHarvestModal() {
  populateFormSelects();
  document.getElementById('edit-harvest-id').value = '';
  const titleEl = document.getElementById('modal-harvest-title');
  if (titleEl) titleEl.textContent = '⚖️ Ghi Nhận Thu Hoạch — Trang trại T&P';
  const btnEl = document.getElementById('btn-submit-harvest');
  if (btnEl) btnEl.textContent = 'Lưu Sản Lượng & Doanh Thu';
  document.getElementById('harvest-date-input').value = todayIn2027();
  document.getElementById('harv-qty').value = '1';
  setMoneyValue(document.getElementById('harv-unit-price'), 0);
  document.querySelector('#form-harvest input[name="product_form"]').value = '';
  updateHarvestRevenuePreview();
  openModal('modal-harvest');
}

function openEditHarvestModal(harvestId) {
  const h = (state.data?.harvests || []).find(x => x.id === harvestId);
  if (!h) return;
  populateFormSelects();
  state.editHarvestUpdatedAt = h.updated_at ?? '';
  document.getElementById('edit-harvest-id').value = h.id;
  const titleEl = document.getElementById('modal-harvest-title');
  if (titleEl) titleEl.textContent = '✏️ Sửa Bản Ghi Thu Hoạch / Doanh Thu';
  const btnEl = document.getElementById('btn-submit-harvest');
  if (btnEl) btnEl.textContent = 'Lưu Thay Đổi';

  document.getElementById('harv-crop-category').value = h.crop_category || 'COFFEE';
  document.getElementById('harv-product-state').value = h.product_state || 'Nhân';
  document.getElementById('harvest-plot-select').value = h.plot_id;
  document.getElementById('harvest-date-input').value = h.harvest_date || todayIn2027();
  document.querySelector('#form-harvest select[name="season"]').value = h.season || '2027';

  const unit = h.unit || 'kg';
  const qty = Number(h.quantity || 0) > 0 ? Number(h.quantity) : ((Number(h.dry_weight_kg || h.fresh_weight_kg || 0)) / (UNIT_TO_KG[unit] || 1));
  document.getElementById('harv-qty').value = String(qty);
  document.getElementById('harv-unit').value = unit;
  const pUnit = h.price_unit || 'kg';
  document.getElementById('harv-price-unit').value = pUnit;
  const displayPrice = Number(h.unit_price_vnd || 0) * (UNIT_TO_KG[pUnit] || 1);
  setMoneyValue(document.getElementById('harv-unit-price'), displayPrice);
  document.querySelector('#form-harvest input[name="product_form"]').value = h.product_form || '';
  updateHarvestRevenuePreview();
  openModal('modal-harvest');
}

function updateExpenseTotalPreview() {
  const q = Number(document.getElementById('exp-qty')?.value || 0);
  const p = parseMoney(document.getElementById('exp-unit-price')?.value);
  const u = (document.getElementById('exp-unit-select')?.value || 'lần').trim();
  const puEl = document.getElementById('exp-price-unit');
  const pu = (puEl?.value || u).trim();
  const t = document.getElementById('exp-total');
  const prev = document.getElementById('exp-calc-preview');

  const uLow = u.toLowerCase();
  const puLow = pu.toLowerCase();
  let computed = 0;
  let formulaHtml = '';

  if (uLow in UNIT_TO_KG && puLow in UNIT_TO_KG) {
    const totalKg = q * UNIT_TO_KG[uLow];
    const pricePerKg = p / UNIT_TO_KG[puLow];
    computed = Math.round(totalKg * pricePerKg);
    const kgNote = uLow !== 'kg' ? ` (<strong>= ${fmtNum(totalKg)} kg</strong>)` : '';
    formulaHtml = `⚖️ <strong>${fmtNum(q)} ${escapeHtml(u)}</strong>${kgNote} × <strong>${fmtVnd(p)}/${escapeHtml(pu)}</strong> = <strong style="color:var(--emerald-400);">${fmtVnd(computed)}</strong>`;
    if (uLow !== 'kg' && puLow === uLow && p >= 1000 && pricePerKg < 1000) {
      const asPerKg = Math.round(totalKg * p);
      formulaHtml += `<div style="margin-top:4px;color:var(--tp-warn);">💡 Đang tính theo <strong>₫/${escapeHtml(u)}</strong> (${fmtVnd(pricePerKg)}/kg). Nếu giá là <strong>${fmtVnd(p)}/kg</strong>: <button type="button" id="btn-switch-exp-per-kg" style="margin-left:4px;padding:2px 8px;border-radius:6px;border:1px solid var(--tp-warn);background:var(--tp-warn-bg);color:var(--tp-warn);font-size:12px;font-weight:700;cursor:pointer;">Đổi sang ₫/kg → ${fmtVnd(asPerKg)}</button></div>`;
    }
  } else {
    computed = Math.round(q * p);
    formulaHtml = `🧮 <strong>${fmtNum(q)} ${escapeHtml(u)}</strong> × <strong>${fmtVnd(p)}/${escapeHtml(u)}</strong> = <strong style="color:var(--emerald-400);">${fmtVnd(computed)}</strong>`;
  }

  if (t && q > 0 && p > 0) setMoneyValue(t, computed);
  if (prev) {
    prev.style.display = (q > 0 && p > 0) ? '' : 'none';
    prev.innerHTML = formulaHtml;
    const swBtn = document.getElementById('btn-switch-exp-per-kg');
    if (swBtn && puEl) {
      swBtn.addEventListener('click', () => {
        puEl.value = 'kg';
        updateExpenseTotalPreview();
      });
    }
  }
  updateDepreciationPreview();
}

function updateHarvestRevenuePreview() {
  const qty = Number(document.getElementById('harv-qty')?.value || 0);
  const unit = document.getElementById('harv-unit')?.value || 'kg';
  const price = parseMoney(document.getElementById('harv-unit-price')?.value);
  const priceUnit = document.getElementById('harv-price-unit')?.value || 'kg';
  const totalKg = qty * (UNIT_TO_KG[unit] || 1);
  const pricePerKg = price / (UNIT_TO_KG[priceUnit] || 1);
  const rev = Math.round(totalKg * pricePerKg);
  const el = document.getElementById('harv-preview-revenue');
  if (el) el.textContent = `${fmtNum(totalKg)} kg (${(totalKg / 1000).toFixed(3)} tấn) → ${fmtVnd(rev)}`;
}

function setPinModeUi(enabled) {
  const banner = document.getElementById('pin-mode-banner');
  const btn = document.getElementById('btn-pin-tree');
  if (banner) banner.style.display = enabled ? 'flex' : 'none';
  if (btn) btn.classList.toggle('active', enabled);
  state.farm3d?.setPinMode(enabled);
}

function renderPinnedTreesList() {
  const box = document.getElementById('pinned-trees-list');
  const countEl = document.getElementById('pinned-trees-count');
  const list = state.data?.custom_trees || state.data?.special_trees || [];
  if (countEl) countEl.textContent = String(list.length);
  if (!box) return;
  if (!list.length) {
    box.innerHTML = `<div style="font-size:12px;color:var(--text-dim);padding:6px 2px;">Chưa có cây nào được ghim. Bấm <strong>📍 Ghim cây</strong> rồi chọn vị trí trên bản đồ!</div>`;
    return;
  }
  box.innerHTML = list.map(t => {
    const ic = PIN_TREE_ICONS[(t.type || 'OTHER').toUpperCase()] || '🌱';
    const noteHtml = t.note ? `<div style="font-size:11px;color:var(--text-dim);">${escapeHtml(t.note)}</div>` : '';
    return `<div class="pinned-tree-item">
      <div style="min-width:0;flex:1 1 auto;">
        <strong>${ic} ${escapeHtml(t.name)}</strong>
        <span style="font-size:11px;color:var(--text-dim);margin-left:6px;">(${Number(t.x).toFixed(1)}, ${Number(t.z).toFixed(1)})</span>
        ${noteHtml}
      </div>
      <div style="display:flex;gap:5px;flex-shrink:0;">
        <button type="button" class="btn btn-secondary btn-sm" data-focus-pin-x="${t.x}" data-focus-pin-z="${t.z}" title="Bay tới xem cây này trên bản đồ 5D">🎯 Xem</button>
        <button type="button" class="btn btn-amber btn-sm" data-edit-pin-id="${t.id}" title="Sửa tên, loại cây hoặc di chuyển vị trí">✏️</button>
        <button type="button" class="btn btn-danger btn-sm" data-del-pin-id="${t.id}" data-del-pin-name="${(t.name || '').replace(/"/g, '&quot;')}" title="Gỡ cây khỏi bản đồ">✕</button>
      </div>
    </div>`;
  }).join('');

  box.querySelectorAll('[data-focus-pin-x]').forEach(btn => btn.addEventListener('click', () => {
    closeModal('modal-pin-tree');
    switchTab('tab-overview');
    state.farm3d?.focusPoint3D(Number(btn.dataset.focusPinX), Number(btn.dataset.focusPinZ));
  }));
  box.querySelectorAll('[data-edit-pin-id]').forEach(btn => btn.addEventListener('click', () => {
    const found = list.find(x => x.id === btn.dataset.editPinId);
    if (found) openPinTreeModal(null, found);
  }));
  box.querySelectorAll('[data-del-pin-id]').forEach(btn => btn.addEventListener('click', async () => {
    if (!confirm(`Gỡ "${btn.dataset.delPinName}" khỏi bản đồ 5D?`)) return;
    const res = await apiCall(`/api/custom-trees/${encodeURIComponent(btn.dataset.delPinId)}`, 'DELETE');
    showToast(res.message);
    await loadBootstrapData();
  }));
}

function openPinTreeModal(pt = null, existingTree = null) {
  const editIdEl = document.getElementById('pin-tree-edit-id');
  const btnMove = document.getElementById('btn-pin-move-on-map');
  const btnDel = document.getElementById('btn-pin-delete-current');
  const btnSub = document.getElementById('btn-pin-save-submit');

  if (existingTree) {
    if (editIdEl) editIdEl.value = existingTree.id || '';
    document.getElementById('pin-tree-x').value = String(existingTree.x);
    document.getElementById('pin-tree-z').value = String(existingTree.z);
    const tType = (existingTree.type || 'OTHER').toUpperCase();
    document.getElementById('pin-tree-type').value = tType;
    document.getElementById('pin-tree-name').value = existingTree.name || '';
    document.getElementById('pin-tree-note').value = existingTree.note || '';
    document.querySelectorAll('#pin-type-grid .pin-type-btn').forEach(b => b.classList.toggle('active', b.dataset.pinType === tType));
    const elM = Math.round(684 + (state.farm3d?.getTerrainHeight(existingTree.x, existingTree.z) || 0));
    const preview = document.getElementById('pin-coord-preview');
    if (preview) preview.textContent = `X: ${Number(existingTree.x).toFixed(1)} • Z: ${Number(existingTree.z).toFixed(1)} • ${elM}m`;
    if (btnMove) btnMove.style.display = '';
    if (btnDel) btnDel.style.display = '';
    if (btnSub) btnSub.textContent = '💾 Lưu thay đổi';
  } else {
    if (editIdEl) editIdEl.value = '';
    if (btnMove) btnMove.style.display = 'none';
    if (btnDel) btnDel.style.display = 'none';
    if (btnSub) btnSub.textContent = '📍 Lưu ghim cây lên bản đồ';
    if (pt) {
      document.getElementById('pin-tree-x').value = String(pt.x);
      document.getElementById('pin-tree-z').value = String(pt.z);
      const preview = document.getElementById('pin-coord-preview');
      if (preview) preview.textContent = `X: ${Number(pt.x).toFixed(1)} • Z: ${Number(pt.z).toFixed(1)} • ${pt.elevation_m || 695}m`;
    }
  }
  renderPinnedTreesList();
  openModal('modal-pin-tree');
}

const TREE_TYPE_LABELS = {
  COFFEE: 'Cà phê', PEPPER: 'Hồ tiêu', DURIAN: 'Sầu riêng', MANGO: 'Xoài',
  ORANGE: 'Cam', GUAVA: 'Ổi', AVOCADO: 'Bơ', JACKFRUIT: 'Mít', ARECA: 'Cau', OTHER: 'Cây khác',
};

function openTreeActionModal(tree) {
  if (!tree) return;
  state.selectedTreeAction = tree;
  state.taSubMode = null;
  const sub = document.getElementById('ta-subform');
  if (sub) sub.style.display = 'none';
  const cfDel = document.getElementById('ta-confirm-delete');
  if (cfDel) cfDel.style.display = 'none';
  const cfDead = document.getElementById('ta-confirm-dead');
  if (cfDead) cfDead.style.display = 'none';
  const titleEl = document.getElementById('tree-action-title');
  const infoEl = document.getElementById('tree-action-info');
  const isDead = tree.status === 'DEAD';
  const tLabel = TREE_TYPE_LABELS[(tree.type || 'OTHER').toUpperCase()] || 'Cây';
  if (titleEl) titleEl.textContent = `🌳 ${tree.name || tLabel}`;
  const elM = Math.round(684 + (state.farm3d?.getTerrainHeight(tree.x, tree.z) || 0));
  const statusHtml = isDead
    ? '<span style="color:#991b1b;font-weight:800;">🍂 Cây chết</span>'
    : '<span style="color:#065f46;font-weight:800;">🟢 Đang sống</span>';
  const movedHtml = tree.isMoved ? ' • <span style="color:#1d4ed8;font-weight:700;">Đã di chuyển</span>' : '';
  const whereLine = tree.plotName
    ? `<div><strong>Khu vực:</strong> ${escapeHtml(tree.plotName)}${tree.rowNumber ? ` • Hàng ${tree.rowNumber}` : ''}</div>`
    : (tree.kind === 'ARECA' ? '<div><strong>Vị trí nhóm:</strong> Hàng cau dọc đường</div>' : '<div><strong>Loại bản ghi:</strong> Cây đánh dấu / tự ghim</div>');
  if (infoEl) {
    infoEl.innerHTML = `
      <div><strong>Loài cây:</strong> ${escapeHtml(tLabel)} • ${statusHtml}${movedHtml}</div>
      ${whereLine}
      <div><strong>Tọa độ:</strong> X: ${Number(tree.x).toFixed(1)} • Z: ${Number(tree.z).toFixed(1)} • Cao ${elM} m</div>
      ${tree.note ? `<div><strong>Ghi chú:</strong> ${escapeHtml(tree.note)}</div>` : ''}
    `;
  }
  const btnDead = document.getElementById('btn-ta-dead');
  const btnRevive = document.getElementById('btn-ta-revive');
  const btnReset = document.getElementById('btn-ta-reset');
  const btnEditC = document.getElementById('btn-ta-edit-custom');
  if (btnDead) btnDead.style.display = isDead ? 'none' : '';
  if (btnRevive) btnRevive.style.display = isDead ? '' : 'none';
  if (btnReset) btnReset.style.display = (tree.isMoved || isDead) ? '' : 'none';
  if (btnEditC) btnEditC.style.display = tree.kind === 'CUSTOM' ? '' : 'none';
  openModal('modal-tree-action');
}

function bindSidebarCollapse() {
  const KEY = 'tp_sidebar_collapsed';
  const apply = (collapsed) => {
    document.body.classList.toggle('sidebar-collapsed', !!collapsed);
    try { localStorage.setItem(KEY, collapsed ? '1' : '0'); } catch {}
    window.dispatchEvent(new Event('resize'));
    setTimeout(() => window.dispatchEvent(new Event('resize')), 240);
  };
  try {
    if (localStorage.getItem(KEY) === '1' && window.innerWidth > 900) {
      document.body.classList.add('sidebar-collapsed');
    }
  } catch {}
  document.getElementById('btn-sidebar-collapse')?.addEventListener('click', () => apply(true));
  document.getElementById('btn-sidebar-expand')?.addEventListener('click', () => apply(false));
}

function bindTreeActionHandlers() {
  const openSub = (mode) => {
    const tr = state.selectedTreeAction;
    if (!tr) return;
    state.taSubMode = mode;
    const sub = document.getElementById('ta-subform');
    const stTitle = document.getElementById('ta-subform-title');
    const stType = document.getElementById('ta-sub-type');
    const stName = document.getElementById('ta-sub-name');
    const stNote = document.getElementById('ta-sub-note');
    const btnPick = document.getElementById('btn-ta-sub-pickmap');
    const btnSave = document.getElementById('btn-ta-sub-save');
    if (stTitle) stTitle.textContent = mode === 'REPLACE' ? `🔄 Thay "${tr.name}" bằng cây khác` : '🌱 Trồng cây mới cạnh vị trí này';
    const defType = mode === 'REPLACE' ? ((tr.type || 'COFFEE') === 'COFFEE' ? 'DURIAN' : 'COFFEE') : 'COFFEE';
    if (stType) stType.value = defType;
    if (stName) stName.value = `Cây ${TREE_TYPE_LABELS[defType].toLowerCase()} mới`;
    if (stNote) stNote.value = mode === 'REPLACE' ? `Thay từ ${tr.name}` : 'Trồng bổ sung mới';
    if (btnPick) btnPick.style.display = mode === 'PLANT_NEW' ? '' : 'none';
    if (btnSave) btnSave.textContent = mode === 'REPLACE' ? '🔄 Xác nhận thay cây' : '🌱 Trồng ngay cạnh đây';
    if (sub) sub.style.display = 'flex';
  };
  document.getElementById('ta-sub-type')?.addEventListener('change', (e) => {
    const lbl = TREE_TYPE_LABELS[e.target.value] || 'Cây';
    const stName = document.getElementById('ta-sub-name');
    if (stName) stName.value = `Cây ${lbl.toLowerCase()} mới`;
  });
  document.getElementById('btn-ta-sub-cancel')?.addEventListener('click', () => {
    state.taSubMode = null;
    const sub = document.getElementById('ta-subform');
    if (sub) sub.style.display = 'none';
  });
  document.getElementById('btn-ta-move')?.addEventListener('click', () => {
    const tr = state.selectedTreeAction; if (!tr) return;
    state.movingActionTree = { ...tr };
    closeModal('modal-tree-action');
    setPinModeUi(true);
    showToast(`↔️ Bấm vị trí mới trên bản đồ để di chuyển "${tr.name}"!`);
  });
  document.getElementById('btn-ta-dead')?.addEventListener('click', () => {
    const tr = state.selectedTreeAction; if (!tr) return;
    const sub = document.getElementById('ta-subform'); if (sub) sub.style.display = 'none';
    const cfDel = document.getElementById('ta-confirm-delete'); if (cfDel) cfDel.style.display = 'none';
    const cfDead = document.getElementById('ta-confirm-dead');
    if (cfDead) cfDead.style.display = 'flex';
  });
  document.getElementById('btn-ta-dead-cancel')?.addEventListener('click', () => {
    const cfDead = document.getElementById('ta-confirm-dead'); if (cfDead) cfDead.style.display = 'none';
  });
  document.getElementById('btn-ta-dead-ok')?.addEventListener('click', async () => {
    const tr = state.selectedTreeAction; if (!tr) return;
    const reason = (document.getElementById('ta-dead-reason')?.value || '').trim();
    try {
      const res = await apiCall('/api/tree-overrides', 'PUT', { key: tr.key, status: 'DEAD', note: reason || 'Cây chết' });
      closeModal('modal-tree-action');
      showToast(res.message);
      await loadBootstrapData();
    } catch (err) { showToast(err.message || 'Không đánh dấu được cây chết!', true); }
  });
  document.getElementById('btn-ta-revive')?.addEventListener('click', async () => {
    const tr = state.selectedTreeAction; if (!tr) return;
    try {
      const res = await apiCall('/api/tree-overrides', 'PUT', { key: tr.key, status: 'ALIVE', note: '' });
      closeModal('modal-tree-action');
      showToast('Đã khôi phục cây về trạng thái đang sống!');
      await loadBootstrapData();
    } catch (err) { showToast(err.message || 'Không khôi phục được cây!', true); }
  });
  document.getElementById('btn-ta-replace')?.addEventListener('click', () => openSub('REPLACE'));
  document.getElementById('btn-ta-plant-new')?.addEventListener('click', () => openSub('PLANT_NEW'));
  document.getElementById('btn-ta-sub-pickmap')?.addEventListener('click', () => {
    const nType = document.getElementById('ta-sub-type')?.value || 'COFFEE';
    const nName = (document.getElementById('ta-sub-name')?.value || '').trim() || 'Cây mới';
    const nNote = (document.getElementById('ta-sub-note')?.value || '').trim();
    state.plantingDraft = { tree_type: nType, name: nName, note: nNote };
    closeModal('modal-tree-action');
    setPinModeUi(true);
    showToast(`🌱 Bấm vị trí bất kỳ trên bản đồ để trồng "${nName}"!`);
  });
  document.getElementById('btn-ta-sub-save')?.addEventListener('click', async () => {
    const tr = state.selectedTreeAction; if (!tr) return;
    const nType = document.getElementById('ta-sub-type')?.value || 'COFFEE';
    const nName = (document.getElementById('ta-sub-name')?.value || '').trim() || `Cây ${TREE_TYPE_LABELS[nType] || 'mới'}`;
    const nNote = (document.getElementById('ta-sub-note')?.value || '').trim();
    try {
      if (state.taSubMode === 'REPLACE') {
        const res = await apiCall('/api/trees/replace', 'POST', {
          source_kind: tr.kind, key: tr.key, custom_id: tr.customId || null,
          plot_id: tr.plotId || null, row_number: tr.rowNumber || null, slot_index: tr.slotIndex ?? null,
          x: tr.x, z: tr.z, new_type: nType, new_name: nName, note: nNote,
        });
        closeModal('modal-tree-action');
        showToast(res.message);
        await loadBootstrapData();
      } else {
        const nx = Math.round((Number(tr.x) + 2.5) * 100) / 100;
        const nz = Math.round((Number(tr.z) + 1.6) * 100) / 100;
        const res = await apiCall('/api/custom-trees', 'POST', { tree_type: nType, name: nName, x: nx, z: nz, note: nNote });
        closeModal('modal-tree-action');
        showToast(`Đã trồng mới '${nName}' cạnh vị trí đang xem!`);
        await loadBootstrapData();
        state.farm3d?.focusPoint3D(nx, nz);
      }
    } catch (err) { showToast(err.message || 'Không lưu được thao tác cây!', true); }
  });
  document.getElementById('btn-ta-reset')?.addEventListener('click', async () => {
    const tr = state.selectedTreeAction; if (!tr) return;
    try {
      await apiCall(`/api/tree-overrides/${encodeURIComponent(tr.key)}`, 'DELETE');
      if (tr.kind === 'PEPPER') {
        const pKey = `${tr.plotId}:${tr.rowNumber}:${tr.slotIndex ?? 0}`;
        await apiCall(`/api/pepper-positions/${encodeURIComponent(pKey)}`, 'DELETE');
      }
      closeModal('modal-tree-action');
      showToast('Đã đưa cây về trạng thái & vị trí ban đầu!');
      await loadBootstrapData();
    } catch (err) { showToast(err.message || 'Không đặt lại được cây!', true); }
  });
  document.getElementById('btn-ta-edit-custom')?.addEventListener('click', () => {
    const tr = state.selectedTreeAction;
    if (!tr?.rawTree) return;
    closeModal('modal-tree-action');
    openPinTreeModal(null, tr.rawTree);
  });
  document.getElementById('btn-ta-delete')?.addEventListener('click', () => {
    const tr = state.selectedTreeAction; if (!tr) return;
    const sub = document.getElementById('ta-subform'); if (sub) sub.style.display = 'none';
    const cfDead = document.getElementById('ta-confirm-dead'); if (cfDead) cfDead.style.display = 'none';
    const cfDel = document.getElementById('ta-confirm-delete');
    const msg = document.getElementById('ta-confirm-delete-msg');
    if (msg) msg.textContent = `Bạn chắc chắn muốn xóa "${tr.name}" khỏi bản đồ?`;
    if (cfDel) cfDel.style.display = 'flex';
  });
  document.getElementById('btn-ta-delete-cancel')?.addEventListener('click', () => {
    const cfDel = document.getElementById('ta-confirm-delete'); if (cfDel) cfDel.style.display = 'none';
  });
  document.getElementById('btn-ta-delete-ok')?.addEventListener('click', async () => {
    const tr = state.selectedTreeAction; if (!tr) return;
    try {
      if (tr.kind === 'CUSTOM' && tr.customId) {
        const res = await apiCall(`/api/custom-trees/${encodeURIComponent(tr.customId)}`, 'DELETE');
        showToast(res.message);
      } else if (tr.kind === 'PEPPER') {
        const res = await apiCall('/api/pepper-poles/delete', 'POST', { plot_id: tr.plotId, row_number: tr.rowNumber, slot_index: tr.slotIndex ?? 0 });
        showToast(res.message);
      } else {
        const res = await apiCall('/api/tree-overrides', 'PUT', { key: tr.key, status: 'REMOVED', note: 'Đã xóa khỏi bản đồ' });
        showToast(res.message);
      }
      closeModal('modal-tree-action');
      await loadBootstrapData();
    } catch (err) { showToast(err.message || 'Không xóa được cây!', true); }
  });
}

function bindUiEvents() {
  bindSidebarCollapse();
  bindTreeActionHandlers();
  document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  document.querySelectorAll('[data-cost-subtab]').forEach(b => b.addEventListener('click', () => switchCostSubTab(b.dataset.costSubtab)));
  document.querySelectorAll('[data-open-picker]').forEach(btn => btn.addEventListener('click', () => openDatePicker(btn.dataset.openPicker)));

  // Bấm thẻ "Cảnh báo vận hành" hoặc badge "sắp hết" -> mở thẳng Kho vật tư → Mức cảnh báo!
  const openAlertsTarget = (forceSupplies = false) => {
    const kpis = state.data?.kpis || {};
    if (forceSupplies || (kpis.low_stock_supplies > 0 && !(kpis.open_pest_alerts > 0))) {
      switchTab('tab-care');
      switchCostSubTab('sub-ledger');
      switchInventoryView('alerts');
      setTimeout(() => {
        const card = document.querySelector('.supply-card-item.low-stock');
        if (card) {
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          card.classList.remove('highlight-jump');
          void card.offsetWidth;
          card.classList.add('highlight-jump');
        }
      }, 60);
    } else if (kpis.open_pest_alerts > 0) {
      switchTab('tab-pests');
      if (kpis.low_stock_supplies > 0) {
        showToast(`Còn ${kpis.low_stock_supplies} vật tư sắp hết ở tab Chi phí → Kho vật tư → Mức cảnh báo.`);
      }
    } else {
      switchTab('tab-care');
      switchCostSubTab('sub-ledger');
      switchInventoryView('alerts');
      showToast('Hiện không có cảnh báo sâu bệnh hay vật tư sắp hết!');
    }
  };
  const kpiAlertsCard = document.getElementById('kpi-card-alerts');
  kpiAlertsCard?.addEventListener('click', () => openAlertsTarget(false));
  kpiAlertsCard?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openAlertsTarget(false);
    }
  });
  document.getElementById('badge-low-stock')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openAlertsTarget(true);
  });

  document.getElementById('link-quick-add-exp-cat')?.addEventListener('click', (e) => { e.preventDefault(); closeModal('modal-expense'); switchTab('tab-categories'); });
  document.getElementById('link-quick-add-rev-cat')?.addEventListener('click', (e) => { e.preventDefault(); closeModal('modal-harvest'); switchTab('tab-categories'); });

  document.getElementById('filter-season').addEventListener('change', (e) => { state.season = e.target.value; loadBootstrapData(); });
  document.getElementById('filter-month').addEventListener('change', (e) => { state.month = e.target.value; loadBootstrapData(); });
  document.getElementById('expense-filter-scope').addEventListener('change', (e) => { state.expenseScopeFilter = e.target.value; renderCostTab(); });
  document.getElementById('care-filter-plot').addEventListener('change', (e) => { state.carePlotFilter = e.target.value; renderCostTab(); });
  document.getElementById('est-filter-plot')?.addEventListener('change', (e) => { state.estPlotFilter = e.target.value; renderMaterialEstimateTab(); });
  document.getElementById('est-filter-crop')?.addEventListener('change', (e) => { state.estCropFilter = e.target.value; renderMaterialEstimateTab(); });
  document.querySelectorAll('[data-est-norm-str]').forEach(sel => {
    sel.addEventListener('change', () => {
      state.estNorms[sel.dataset.estNormStr] = sel.value;
      renderMaterialEstimateTab();
    });
  });
  document.querySelectorAll('[data-est-norm]').forEach(inp => {
    inp.addEventListener('input', () => {
      const val = inp.dataset.moneyInput ? parseMoney(inp.value) : Math.max(0, Number(inp.value || 0));
      state.estNorms[inp.dataset.estNorm] = val;
      renderMaterialEstimateTab();
    });
  });
  document.querySelectorAll('[data-est-norm-unit]').forEach(sel => {
    sel.addEventListener('change', () => {
      state.estNorms[sel.dataset.estNormUnit] = sel.value === 'g' ? 'g' : 'kg';
      renderMaterialEstimateTab();
    });
  });
  document.querySelectorAll('[data-est-view]').forEach(btn => {
    btn.addEventListener('click', () => applyEstViewMode(btn.dataset.estView));
  });
  ['est-sb-trees', 'est-sb-rowm', 'est-sb-gram'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateEstimateSandbox);
  });
  document.getElementById('btn-est-goto-plots')?.addEventListener('click', () => {
    switchTab('tab-plots');
    showToast('Cập nhật số cây trên từng hàng hoặc khoảng cách (hàng × cây) — tab Dự trù sẽ tự tính lại.');
  });
  document.getElementById('btn-est-reset')?.addEventListener('click', () => {
    state.estNorms = { ...DEFAULT_EST_NORMS };
    syncEstNormInputs();
    renderMaterialEstimateTab();
    showToast('Đã đặt lại định mức mặc định (bấm Lưu định mức để ghi vào CSDL).');
  });
  document.getElementById('btn-est-save')?.addEventListener('click', async () => {
    const res = await apiCall('/api/estimation-norms', 'PUT', state.estNorms);
    state.estNorms = { ...DEFAULT_EST_NORMS, ...res.norms };
    syncEstNormInputs();
    renderMaterialEstimateTab();
    showToast(res.message);
  });
  ['edit-plot-row-spacing', 'edit-plot-tree-spacing', 'edit-plot-area'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateEditPlotDensityPreview);
  });

  // 3D / 5D Toolbar
  const btnIso = document.getElementById('btn-view-iso');
  const btnWalk = document.getElementById('btn-view-walk');
  const btnRows = document.getElementById('btn-view-rows');
  const btnSlope = document.getElementById('btn-view-slope');
  const btnTop = document.getElementById('btn-view-top');
  const btnTerrain = document.getElementById('btn-toggle-terrain');
  const setV = (el) => [btnIso, btnWalk, btnRows, btnSlope, btnTop].forEach(b => b?.classList.toggle('active', b === el));
  btnIso.addEventListener('click', () => { setV(btnIso); state.farm3d?.setViewMode('DEFAULT'); });
  btnSlope?.addEventListener('click', () => { setV(btnSlope); state.farm3d?.setViewMode('SLOPE'); });
  btnTop.addEventListener('click', () => { setV(btnTop); state.farm3d?.setViewMode('TOP'); });
  btnWalk?.addEventListener('click', () => {
    setV(btnWalk);
    state.farm3d?.selectPlot(null);
    if (typeof window.__tpEnterWalk5D === 'function') {
      window.__tpEnterWalk5D();
    } else {
      state.farm3d?.startWalkMode('GATE');
    }
  });
  btnRows?.addEventListener('click', () => {
    setV(btnRows);
    state.farm3d?.selectPlot(null);
    const pId = document.getElementById('nav5d-plot')?.value || (state.data?.plots?.[0]?.id);
    const rNo = Number(document.getElementById('nav5d-row')?.value || 1);
    if (typeof window.__tpEnterRow5D === 'function') {
      window.__tpEnterRow5D(pId, rNo, 1);
    } else if (pId) {
      state.farm3d?.goToTreeRow(pId, rNo);
    }
  });
  btnTerrain?.addEventListener('click', (e) => {
    const n = !state.farm3d.useGoogleTerrain;
    state.farm3d.setGoogleTerrainMode(n);
    e.currentTarget.classList.toggle('active', n);
    showToast(n ? 'Đã bật lớp Địa hình Google Maps (đất đỏ Bazan).' : 'Đã chuyển về lớp màu trạng thái khu đất.');
  });
  document.getElementById('btn-exit-5d')?.addEventListener('click', () => {
    setV(btnIso);
    if (typeof window.__tpExitWalk5D === 'function') window.__tpExitWalk5D();
    else state.farm3d?.stopWalkMode(true);
  });
  document.querySelectorAll('[data-walk-spot]').forEach(btn => {
    btn.addEventListener('click', () => {
      setV(btnWalk);
      if (typeof window.__tpJump5DSpot === 'function') window.__tpJump5DSpot(btn.dataset.walkSpot);
    });
  });
  document.getElementById('nav5d-plot')?.addEventListener('change', (e) => {
    syncNav5dRowOptions(e.target.value, 1);
    setV(btnRows);
    state.farm3d?.goToTreeRow(e.target.value, 1);
  });
  document.getElementById('nav5d-row')?.addEventListener('change', (e) => {
    const pId = document.getElementById('nav5d-plot')?.value;
    if (pId) {
      setV(btnRows);
      state.farm3d?.goToTreeRow(pId, Number(e.target.value || 1));
    }
  });
  document.getElementById('nav5d-row-prev')?.addEventListener('click', () => {
    const rowEl = document.getElementById('nav5d-row');
    const pId = document.getElementById('nav5d-plot')?.value;
    if (rowEl && pId) {
      const next = Math.max(1, Number(rowEl.value || 1) - 1);
      rowEl.value = String(next);
      setV(btnRows);
      state.farm3d?.goToTreeRow(pId, next);
    }
  });
  document.getElementById('nav5d-row-next')?.addEventListener('click', () => {
    const rowEl = document.getElementById('nav5d-row');
    const pId = document.getElementById('nav5d-plot')?.value;
    if (rowEl && pId) {
      const next = Math.min(rowEl.options.length || 1, Number(rowEl.value || 1) + 1);
      rowEl.value = String(next);
      setV(btnRows);
      state.farm3d?.goToTreeRow(pId, next);
    }
  });
  document.getElementById('hud-compass')?.addEventListener('click', () => {
    setV(btnTop);
    state.farm3d?.setViewMode('TOP');
    showToast('Đã căn thẳng hướng Bắc lên trên (2D/GPS).');
  });
  document.getElementById('btn-toggle-contours')?.addEventListener('click', (e) => { const n = !state.farm3d.showContours; state.farm3d.setContoursVisible(n); e.currentTarget.classList.toggle('active', n); });
  document.getElementById('btn-toggle-gps')?.addEventListener('click', (e) => { const n = !state.farm3d.showGpsMarkers; state.farm3d.setGpsMarkersVisible(n); e.currentTarget.classList.toggle('active', n); });
  document.getElementById('btn-toggle-labels')?.addEventListener('click', (e) => { const n = !state.farm3d.showPlotLabels; state.farm3d.setPlotLabelsVisible(n); e.currentTarget.classList.toggle('active', n); });

  // Chế độ Ghim cây tự do lên bản đồ 5D
  document.getElementById('btn-pin-tree')?.addEventListener('click', () => {
    const next = !state.farm3d?.pinMode;
    setPinModeUi(next);
    if (next) {
      state.farm3d?.selectPlot(null);
      showToast('Chế độ Ghim cây: bấm vào vị trí bất kỳ trên bản đồ để ghim thêm cây (cam, xoài, bơ, mít...).');
    }
  });
  document.getElementById('btn-cancel-pin')?.addEventListener('click', () => setPinModeUi(false));
  document.getElementById('btn-open-pinned-list')?.addEventListener('click', () => {
    setPinModeUi(false);
    openPinTreeModal(null);
  });
  document.querySelectorAll('#pin-type-grid .pin-type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#pin-type-grid .pin-type-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('pin-tree-type').value = btn.dataset.pinType;
      const nameInput = document.getElementById('pin-tree-name');
      if (nameInput) nameInput.value = btn.dataset.pinName;
    });
  });
  document.getElementById('btn-pin-move-on-map')?.addEventListener('click', () => {
    const editId = (document.getElementById('pin-tree-edit-id')?.value || '').trim();
    if (!editId) return;
    const list = state.data?.custom_trees || state.data?.special_trees || [];
    const target = list.find(x => x.id === editId);
    if (!target) return;
    state.movingTree = {
      id: target.id,
      type: document.getElementById('pin-tree-type')?.value || target.type,
      name: (document.getElementById('pin-tree-name')?.value || target.name).trim(),
      note: (document.getElementById('pin-tree-note')?.value || target.note || '').trim(),
    };
    closeModal('modal-pin-tree');
    setPinModeUi(true);
    showToast(`↔️ Bấm vào vị trí mới trên bản đồ để di chuyển "${state.movingTree.name}"!`);
  });
  document.getElementById('btn-pin-delete-current')?.addEventListener('click', async () => {
    const editId = (document.getElementById('pin-tree-edit-id')?.value || '').trim();
    const nm = (document.getElementById('pin-tree-name')?.value || 'cây này').trim();
    if (!editId || !confirm(`Xóa "${nm}" khỏi bản đồ 5D?`)) return;
    const res = await apiCall(`/api/custom-trees/${encodeURIComponent(editId)}`, 'DELETE');
    showToast(res.message);
    closeModal('modal-pin-tree');
    await loadBootstrapData();
  });
  document.getElementById('form-pin-tree')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = (document.getElementById('pin-tree-edit-id')?.value || '').trim();
    const x = Number(document.getElementById('pin-tree-x')?.value || 0);
    const z = Number(document.getElementById('pin-tree-z')?.value || 0);
    const tree_type = document.getElementById('pin-tree-type')?.value || 'ORANGE';
    const name = (document.getElementById('pin-tree-name')?.value || '').trim();
    const note = (document.getElementById('pin-tree-note')?.value || '').trim();
    if (!name) {
      showToast('Vui lòng nhập tên cây!', true);
      return;
    }
    try {
      const oldTree = editId ? (state.data?.custom_trees || []).find(t => t.id === editId) : null;
      const res = editId
        ? await saveCustomTreeWithProximityCheck(`/api/custom-trees/${encodeURIComponent(editId)}`, 'PUT', { tree_type, name, x, z, note }, { excludeId: editId, oldPos: oldTree ? { x: Number(oldTree.x), z: Number(oldTree.z) } : null })
        : await saveCustomTreeWithProximityCheck('/api/custom-trees', 'POST', { tree_type, name, x, z, note });
      if (!res) {
        showToast('Đã hủy thao tác — không lưu thay đổi.');
        return;
      }
      showToast(res.message);
      document.getElementById('pin-tree-note').value = '';
      if (document.getElementById('pin-tree-edit-id')) document.getElementById('pin-tree-edit-id').value = '';
      await loadBootstrapData();
      closeModal('modal-pin-tree');
      state.farm3d?.focusPoint3D(x, z);
    } catch (err) {
      showToast(err.message || 'Không lưu được cây!', true);
    }
  });

  // Drawer
  document.getElementById('btn-close-drawer').addEventListener('click', () => state.farm3d?.selectPlot(null));
  document.getElementById('btn-drawer-rows').addEventListener('click', () => { if (state.selectedPlotId) openRowsEditorModal(state.selectedPlotId); });
  document.getElementById('btn-drawer-expense').addEventListener('click', openExpenseModal);
  document.getElementById('btn-drawer-harvest').addEventListener('click', openHarvestModal);
  document.getElementById('btn-drawer-edit').addEventListener('click', () => { if (state.selectedPlotId) openEditPlotModal(state.selectedPlotId); });

  // Global topbar dropdowns: "+ Thêm ▾" & "Khác ▾"
  const ddAdd = document.getElementById('dd-global-add');
  const ddMore = document.getElementById('dd-global-more');
  const closeAllDrop = () => {
    ddAdd?.classList.remove('open');
    ddMore?.classList.remove('open');
    document.getElementById('btn-global-add')?.setAttribute('aria-expanded', 'false');
    document.getElementById('btn-global-more')?.setAttribute('aria-expanded', 'false');
  };
  document.getElementById('btn-global-add')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = !ddAdd?.classList.contains('open');
    closeAllDrop();
    if (willOpen) { ddAdd?.classList.add('open'); e.currentTarget.setAttribute('aria-expanded', 'true'); }
  });
  document.getElementById('btn-global-more')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = !ddMore?.classList.contains('open');
    closeAllDrop();
    if (willOpen) { ddMore?.classList.add('open'); e.currentTarget.setAttribute('aria-expanded', 'true'); }
  });
  document.addEventListener('click', closeAllDrop);

  document.getElementById('dd-add-purchase')?.addEventListener('click', () => { closeAllDrop(); openPurchaseModal(); });
  document.getElementById('dd-add-issue')?.addEventListener('click', () => { closeAllDrop(); openIssueModal(); });
  document.getElementById('dd-add-expense')?.addEventListener('click', () => { closeAllDrop(); openExpenseModal(); });
  document.getElementById('dd-add-care')?.addEventListener('click', () => { closeAllDrop(); document.getElementById('care-date-input').value = todayIn2027(); openModal('modal-care'); });
  document.getElementById('dd-add-harvest')?.addEventListener('click', () => { closeAllDrop(); openHarvestModal(); });
  document.getElementById('dd-add-pest')?.addEventListener('click', () => { closeAllDrop(); document.getElementById('pest-date-input').value = todayIn2027(); openModal('modal-pest'); });
  document.getElementById('dd-more-backup')?.addEventListener('click', () => { closeAllDrop(); openModal('modal-backup'); });

  // Kho vật tư sub-view toggle + Detail drawer + Formula modal
  document.querySelectorAll('#inv-sub-toggle [data-inv-view]').forEach(b => b.addEventListener('click', () => switchInventoryView(b.dataset.invView)));
  document.getElementById('btn-open-est-formula')?.addEventListener('click', () => { updateEstimateSandbox(); openModal('modal-est-formula'); });
  document.getElementById('btn-close-cost-drawer')?.addEventListener('click', closeCostDrawer);
  document.getElementById('btn-cost-drawer-ok')?.addEventListener('click', closeCostDrawer);
  document.getElementById('cost-detail-drawer')?.addEventListener('click', (e) => { if (e.target.id === 'cost-detail-drawer') closeCostDrawer(); });

  // Tab buttons
  document.getElementById('btn-open-purchase-modal')?.addEventListener('click', openPurchaseModal);
  document.getElementById('btn-open-issue-modal')?.addEventListener('click', openIssueModal);
  document.getElementById('btn-ledger-month')?.addEventListener('click', () => { state.ledgerPeriod = 'MONTH'; renderInventoryLedgerTab(); });
  document.getElementById('btn-ledger-year')?.addEventListener('click', () => { state.ledgerPeriod = 'YEAR'; renderInventoryLedgerTab(); });
  document.getElementById('btn-open-expense-modal')?.addEventListener('click', openExpenseModal);
  ['pur-qty', 'pur-unit-price'].forEach(id => document.getElementById(id)?.addEventListener('input', () => {
    const q = Number(document.getElementById('pur-qty')?.value || 0);
    const p = parseMoney(document.getElementById('pur-unit-price')?.value);
    setMoneyValue(document.getElementById('pur-total'), q * p);
  }));
  ['iss-item-select', 'iss-qty', 'iss-item-type', 'iss-useful-life-months'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', () => {
      if (id === 'iss-item-select') {
        const val = document.getElementById('iss-item-select').value || '';
        const [name, unit] = val.split('||');
        const found = (state.data?.inventory_ledger?.items_stock || []).find(it => it.item_name === name && it.unit === unit);
        const tSel = document.getElementById('iss-item-type');
        if (found && tSel) tSel.value = found.item_type || 'CONSUMABLE';
      }
      updateIssueStockPreview();
    });
    document.getElementById(id)?.addEventListener('input', updateIssueStockPreview);
  });
  document.querySelectorAll('[data-iss-months]').forEach(btn => btn.addEventListener('click', () => {
    const inp = document.getElementById('iss-useful-life-months');
    if (inp) inp.value = btn.dataset.issMonths;
    updateIssueStockPreview();
  }));
  document.getElementById('asset-search-input')?.addEventListener('input', (e) => {
    state.assetSearch = e.target.value || '';
    renderCostTab();
  });
  document.querySelectorAll('#asset-status-filter [data-ast-st]').forEach(btn => btn.addEventListener('click', () => {
    state.assetStatusFilter = btn.dataset.astSt || 'ALL';
    renderCostTab();
  }));
  document.querySelectorAll('#ae-action-toggle [data-ae-choice]').forEach(btn => btn.addEventListener('click', () => {
    setAssetEventChoice(btn.dataset.aeChoice);
  }));
  ['ae-repair-cost', 'ae-alloc-months'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateRepairPreview);
    document.getElementById(id)?.addEventListener('change', updateRepairPreview);
  });
  document.getElementById('form-purchase')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      purchase_date: document.getElementById('pur-date').value,
      category: document.getElementById('pur-category').value || 'OTHER',
      item_name: document.getElementById('pur-item-name').value.trim(),
      item_type: document.getElementById('pur-item-type')?.value || 'CONSUMABLE',
      quantity: Number(document.getElementById('pur-qty').value || 0),
      unit: document.getElementById('pur-unit').value || 'kg',
      unit_price_vnd: parseMoney(document.getElementById('pur-unit-price').value),
      price_unit: document.getElementById('pur-unit').value || 'kg',
      total_amount_vnd: parseMoney(document.getElementById('pur-total').value),
      supplier_note: document.getElementById('pur-note').value.trim(),
    };
    const res = await apiCall('/api/inventory/purchases', 'POST', payload);
    showToast(res.message);
    closeModal('modal-purchase');
    await loadBootstrapData();
  });
  document.getElementById('form-issue')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = document.getElementById('iss-item-select').value || '';
    const [itemName, itemUnit] = val.split('||');
    const tgt = (document.getElementById('iss-target').value || 'GENERAL|').split('|');
    const itemType = document.getElementById('iss-item-type')?.value || 'CONSUMABLE';
    const payload = {
      issue_date: document.getElementById('iss-date').value,
      item_name: itemName || '',
      unit: itemUnit || 'kg',
      quantity: Number(document.getElementById('iss-qty').value || 0),
      target_type: tgt[0] || 'GENERAL',
      target_ref: tgt[1] || '',
      item_type: itemType,
      useful_life_months: itemType === 'LONG_TERM_ASSET' ? Number(document.getElementById('iss-useful-life-months')?.value || 0) : 0,
      note: document.getElementById('iss-note').value.trim(),
    };
    const res = await apiCall('/api/inventory/issues', 'POST', payload);
    showToast(res.message);
    closeModal('modal-issue');
    await loadBootstrapData();
  });
  document.getElementById('form-asset-event')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const assetId = document.getElementById('ae-asset-id').value;
    const evType = document.getElementById('ae-type').value;
    const payload = {
      event_type: evType,
      event_date: document.getElementById('ae-date').value,
      quantity_damaged: evType === 'DAMAGE' ? Number(document.getElementById('ae-qty').value || 0) : (evType === 'HOLD_BROKEN' ? Number(document.getElementById('ae-qty').value || 1) : 0),
      recovery_amount_vnd: evType === 'DAMAGE' ? parseMoney(document.getElementById('ae-recovery').value) : 0,
      repair_cost_vnd: evType === 'REPAIR' ? parseMoney(document.getElementById('ae-repair-cost').value) : 0,
      allocation_months: evType === 'REPAIR' ? Math.max(1, Number(document.getElementById('ae-alloc-months')?.value || 1)) : 1,
      repair_content: evType === 'REPAIR' ? (document.getElementById('ae-repair-content')?.value || '').trim() : '',
      repair_date: evType === 'REPAIR' ? (document.getElementById('ae-repair-date')?.value || document.getElementById('ae-date').value) : '',
      reason: document.getElementById('ae-reason').value.trim(),
      note: evType === 'REPAIR' ? (document.getElementById('ae-repair-note')?.value || '').trim() : '',
    };
    const res = await apiCall(`/api/assets/${encodeURIComponent(assetId)}/events`, 'POST', payload);
    showToast(res.message);
    closeModal('modal-asset-event');
    await loadBootstrapData();
  });
  document.getElementById('btn-export-expenses-csv')?.addEventListener('click', () => {
    window.location.href = `/api/export/csv?kind=expenses&season=${encodeURIComponent(state.season)}&month=${encodeURIComponent(state.month)}`;
  });
  document.getElementById('btn-export-harvests-csv')?.addEventListener('click', () => {
    window.location.href = `/api/export/csv?kind=harvests&season=${encodeURIComponent(state.season)}&month=${encodeURIComponent(state.month)}`;
  });
  document.getElementById('btn-export-pnl-csv')?.addEventListener('click', () => {
    window.location.href = `/api/export/csv?kind=pnl&season=${encodeURIComponent(state.season)}&month=${encodeURIComponent(state.month)}`;
  });
  document.getElementById('btn-tab-add-care')?.addEventListener('click', () => { document.getElementById('care-date-input').value = todayIn2027(); openModal('modal-care'); });
  document.getElementById('btn-add-supply')?.addEventListener('click', () => { closeAllDrop(); openModal('modal-supply'); });
  document.getElementById('btn-tab-add-harvest')?.addEventListener('click', openHarvestModal);
  document.getElementById('btn-hv-rev-card')?.addEventListener('click', () => {
    state.hvRevDetailOpen = !state.hvRevDetailOpen;
    if (state.hvRevDetailOpen) state.hvCostDetailOpen = false;
    renderHarvestAndPnlTab();
  });
  document.getElementById('btn-close-hv-rev-detail')?.addEventListener('click', () => {
    state.hvRevDetailOpen = false;
    renderHarvestAndPnlTab();
  });
  document.getElementById('btn-hv-jump-harvest')?.addEventListener('click', () => {
    document.getElementById('hv-section-harvest')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  document.getElementById('btn-hv-cost-card')?.addEventListener('click', () => {
    state.hvCostDetailOpen = !state.hvCostDetailOpen;
    if (state.hvCostDetailOpen) state.hvRevDetailOpen = false;
    renderHarvestAndPnlTab();
  });
  document.getElementById('btn-close-hv-cost-detail')?.addEventListener('click', () => {
    state.hvCostDetailOpen = false;
    renderHarvestAndPnlTab();
  });
  document.getElementById('btn-hv-toggle-all-crops')?.addEventListener('click', () => {
    state.hvShowAllCrops = !state.hvShowAllCrops;
    renderHarvestAndPnlTab();
  });
  document.querySelectorAll('#hv-chart-mode-toggle [data-hv-chart-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.hvChartMode = btn.dataset.hvChartMode || 'crop';
      renderCharts();
    });
  });
  document.getElementById('btn-confirm-del-harvest-yes')?.addEventListener('click', async () => {
    if (!state.pendingDelHarvestId) return;
    const delId = state.pendingDelHarvestId;
    state.pendingDelHarvestId = null;
    closeModal('modal-confirm-delete-harvest');
    const res = await apiCall(`/api/harvests/${encodeURIComponent(delId)}`, 'DELETE');
    showToast(res.message);
    await loadBootstrapData();
  });
  document.getElementById('btn-tab-add-pest').addEventListener('click', () => { document.getElementById('pest-date-input').value = todayIn2027(); openModal('modal-pest'); });
  document.getElementById('btn-tab-create-snapshot').addEventListener('click', () => openModal('modal-backup'));
  document.getElementById('btn-tab-enc-snapshot')?.addEventListener('click', () => {
    const inp = document.getElementById('enc-backup-pass');
    if (inp) { inp.value = ''; inp.type = 'password'; }
    const eye = document.getElementById('btn-toggle-enc-eye');
    if (eye) eye.textContent = '👁';
    openModal('modal-enc-backup');
  });
  document.getElementById('btn-toggle-enc-eye')?.addEventListener('click', (e) => {
    const inp = document.getElementById('enc-backup-pass');
    if (!inp) return;
    const isPw = inp.type === 'password';
    inp.type = isPw ? 'text' : 'password';
    e.currentTarget.textContent = isPw ? '🙈' : '👁';
  });
  document.getElementById('form-enc-backup')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = (document.getElementById('enc-backup-pass')?.value || '').trim();
    const note = (document.getElementById('enc-backup-note')?.value || '').trim() || 'Sao lưu mã hóa thủ công v6.9.0';
    if (pw.length < 6) {
      showToast('Mật khẩu phải từ 6 ký tự trở lên.', true);
      return;
    }
    const res = await apiCall('/api/snapshots/encrypted', 'POST', { passphrase: pw, note });
    showToast(res.message);
    closeModal('modal-enc-backup');
    if (res.download_url) {
      const a = document.createElement('a');
      a.href = res.download_url;
      a.download = res.filename || 'backup.tpbak.enc';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    loadSecurityAndAuditPanel();
  });
  document.getElementById('form-lock-period')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = (document.getElementById('lock-period-key')?.value || '').trim();
    const reason = (document.getElementById('lock-period-reason')?.value || '').trim();
    if (!key) return;
    const res = await apiCall('/api/closed-periods', 'POST', { period_key: key, reason });
    showToast(res.message);
    document.getElementById('lock-period-key').value = '';
    document.getElementById('lock-period-reason').value = '';
    await loadBootstrapData();
  });
  document.getElementById('btn-open-gps-photo')?.addEventListener('click', () => openModal('modal-gps-photo'));
  document.getElementById('btn-sidebar-version')?.addEventListener('click', () => switchTab('tab-snapshots'));
  document.getElementById('btn-theme-toggle')?.addEventListener('click', cycleThemePreference);
  document.getElementById('btn-mobile-menu')?.addEventListener('click', openMobileSidebar);
  document.getElementById('btn-mobile-kpi-toggle')?.addEventListener('click', (e) => {
    const strip = document.getElementById('kpi-strip');
    if (!strip) return;
    const collapsed = strip.classList.toggle('mobile-collapsed');
    e.currentTarget.setAttribute('aria-expanded', String(!collapsed));
    e.currentTarget.textContent = collapsed ? '📊 Hiện thẻ thống kê nhanh' : '📊 Ẩn thẻ thống kê nhanh';
    if (state.activeTab === 'tab-overview' && state.farm3d) setTimeout(() => state.farm3d.handleResize(), 40);
  });
  document.getElementById('btn-sidebar-close')?.addEventListener('click', closeMobileSidebar);
  document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);

  document.getElementById('btn-toggle-pin-eye')?.addEventListener('click', (e) => {
    const inp = document.getElementById('pin-input');
    if (!inp) return;
    const isPw = inp.type === 'password';
    inp.type = isPw ? 'text' : 'password';
    e.currentTarget.textContent = isPw ? '🙈' : '👁';
  });

  document.getElementById('form-pin-login')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = (document.getElementById('pin-input')?.value || '').replace(/\s+/g, '').trim();
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        showPinOverlay(json.detail || 'Mã PIN không đúng!');
        return;
      }
      document.getElementById('pin-input').value = '';
      hidePinOverlay();
      await loadBootstrapData(false);
    } catch (err) {
      showPinOverlay('Lỗi kết nối máy chủ!');
    }
  });

  document.querySelectorAll('[data-pick-target]').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.pickTarget;
      openIconPicker((chosenIcon) => {
        const hiddenInput = document.getElementById(targetId);
        if (hiddenInput) hiddenInput.value = chosenIcon;
        btn.textContent = chosenIcon;
      });
    });
  });

  document.getElementById('btn-add-new-row').addEventListener('click', async () => {
    if (!state.activeRowsPlotId) return;
    const res = await apiCall(`/api/plots/${state.activeRowsPlotId}/rows`, 'POST', { coffee_count: 35, note: 'Hàng mới' });
    showToast(res.message);
    await loadBootstrapData();
  });

  ['exp-qty', 'exp-unit-price'].forEach(id => document.getElementById(id)?.addEventListener('input', updateExpenseTotalPreview));
  document.getElementById('exp-unit-select')?.addEventListener('change', () => {
    syncExpensePriceUnitOptions();
    updateExpenseTotalPreview();
  });
  document.getElementById('exp-price-unit')?.addEventListener('change', updateExpenseTotalPreview);
  ['exp-total', 'exp-useful-life', 'exp-salvage-val', 'exp-dep-start-year'].forEach(id => document.getElementById(id)?.addEventListener('input', updateDepreciationPreview));
  document.getElementById('exp-is-fixed-asset')?.addEventListener('change', updateDepreciationPreview);
  document.getElementById('expense-date-input')?.addEventListener('change', (e) => {
    const startEl = document.getElementById('exp-dep-start-year');
    if (startEl && e.target.value && e.target.value.length >= 4) {
      startEl.value = e.target.value.slice(0, 4);
      updateDepreciationPreview();
    }
  });
  document.querySelectorAll('[data-dep-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const lifeEl = document.getElementById('exp-useful-life');
      if (lifeEl) lifeEl.value = btn.dataset.depPreset;
      updateDepreciationPreview();
    });
  });
  ['harv-qty', 'harv-unit', 'harv-unit-price', 'harv-price-unit'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateHarvestRevenuePreview);
    document.getElementById(id)?.addEventListener('change', updateHarvestRevenuePreview);
  });

  document.querySelectorAll('[data-close-modal]').forEach(btn => btn.addEventListener('click', () => {
    if (btn.dataset.closeModal === 'modal-rows') state.activeRowsPlotId = null;
    closeModal(btn.dataset.closeModal);
  }));
  document.querySelectorAll('.modal-backdrop').forEach(bd => bd.addEventListener('click', (e) => {
    if (e.target === bd) {
      if (bd.id === 'modal-rows') state.activeRowsPlotId = null;
      bd.classList.remove('open');
    }
  }));

  // Forms
  document.getElementById('form-add-exp-cat').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const res = await apiCall('/api/categories', 'POST', { type: 'EXPENSE', icon: fd.get('icon'), name: fd.get('name') });
    showToast(res.message); e.target.reset();
    document.getElementById('exp-cat-icon-val').value = '💧';
    document.querySelector('[data-pick-target="exp-cat-icon-val"]').textContent = '💧';
    await loadBootstrapData();
  });
  document.getElementById('form-add-rev-cat').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const res = await apiCall('/api/categories', 'POST', { type: 'REVENUE', icon: fd.get('icon'), name: fd.get('name') });
    showToast(res.message); e.target.reset();
    document.getElementById('rev-cat-icon-val').value = '🥑';
    document.querySelector('[data-pick-target="rev-cat-icon-val"]').textContent = '🥑';
    await loadBootstrapData();
  });
  document.getElementById('form-add-unit-cat')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const res = await apiCall('/api/categories', 'POST', { type: 'UNIT', icon: fd.get('icon'), name: fd.get('name') });
    showToast(res.message); e.target.reset();
    document.getElementById('unit-cat-icon-val').value = '📦';
    document.querySelector('[data-pick-target="unit-cat-icon-val"]').textContent = '📦';
    await loadBootstrapData();
  });

  document.getElementById('form-expense').addEventListener('submit', async (e) => {
    e.preventDefault();
    await withSubmitLock(e.target, async () => {
      const fd = new FormData(e.target);
      const editId = (document.getElementById('edit-expense-id')?.value || '').trim();
      const isFixed = Boolean(document.getElementById('exp-is-fixed-asset')?.checked);
      const payload = {
        season: fd.get('season'), expense_date: fd.get('expense_date'), target_scope: fd.get('target_scope'),
        plot_id: fd.get('plot_id') || null, category: fd.get('category'), item_name: fd.get('item_name'),
        quantity: Number(fd.get('quantity') || 1), unit: fd.get('unit') || 'lần',
        unit_price_vnd: parseMoney(fd.get('unit_price_vnd')),
        price_unit: fd.get('price_unit') || fd.get('unit') || 'lần',
        total_amount_vnd: parseMoney(fd.get('total_amount_vnd')),
        is_fixed_asset: isFixed,
        useful_life_years: isFixed ? Math.max(2, Number(fd.get('useful_life_years') || 5)) : 1,
        salvage_value_vnd: isFixed ? Math.max(0, parseMoney(fd.get('salvage_value_vnd'))) : 0,
        depreciation_start_year: isFixed ? Number(fd.get('depreciation_start_year') || String(fd.get('expense_date') || '2027').slice(0, 4)) : 0,
        note: fd.get('note') || '',
      };
      const res = editId
        ? await apiCall(`/api/expenses/${encodeURIComponent(editId)}`, 'PUT', { ...payload, expected_updated_at: state.editExpenseUpdatedAt ?? '' })
        : await apiCall('/api/expenses', 'POST', payload);
      state.editExpenseUpdatedAt = undefined;
      document.getElementById('edit-expense-id').value = '';
      showToast(res.message); closeModal('modal-expense'); e.target.reset(); await loadBootstrapData();
    });
  });

  document.getElementById('form-harvest').addEventListener('submit', async (e) => {
    e.preventDefault();
    await withSubmitLock(e.target, async () => {
      const fd = new FormData(e.target);
      const editId = (document.getElementById('edit-harvest-id')?.value || '').trim();
      const payload = {
        plot_id: fd.get('plot_id'), season: fd.get('season'), harvest_date: fd.get('harvest_date'),
        crop_category: fd.get('crop_category'), product_state: fd.get('product_state'),
        product_form: fd.get('product_form'),
        quantity: Number(document.getElementById('harv-qty').value || 0),
        unit: document.getElementById('harv-unit').value || 'kg',
        price_unit: document.getElementById('harv-price-unit').value || 'kg',
        unit_price_vnd: parseMoney(fd.get('unit_price_vnd')),
      };
      const res = editId
        ? await apiCall(`/api/harvests/${encodeURIComponent(editId)}`, 'PUT', { ...payload, expected_updated_at: state.editHarvestUpdatedAt ?? '' })
        : await apiCall('/api/harvests', 'POST', payload);
      state.editHarvestUpdatedAt = undefined;
      document.getElementById('edit-harvest-id').value = '';
      showToast(res.message); closeModal('modal-harvest'); await loadBootstrapData();
    });
  });

  document.getElementById('form-care').addEventListener('submit', async (e) => {
    e.preventDefault();
    await withSubmitLock(e.target, async () => {
      const fd = new FormData(e.target);
      const res = await apiCall('/api/care-logs', 'POST', {
        plot_id: fd.get('plot_id'), season: fd.get('season'), log_date: fd.get('log_date'),
        activity_type: fd.get('activity_type'), target_scope: fd.get('target_scope') || 'COFFEE', title: fd.get('title'),
        supply_id: fd.get('supply_id') || null, supply_qty: Number(fd.get('supply_qty') || 0),
        labor_cost_vnd: parseMoney(fd.get('labor_cost_vnd')), update_plot_status: fd.get('update_plot_status') || null,
      });
      showToast(res.message); closeModal('modal-care'); e.target.reset(); await loadBootstrapData();
    });
  });

  document.getElementById('form-pest').addEventListener('submit', async (e) => {
    e.preventDefault();
    await withSubmitLock(e.target, async () => {
      const fd = new FormData(e.target);
      const res = await apiCall('/api/pest-reports', 'POST', {
        plot_id: fd.get('plot_id'), season: state.season === 'ALL' ? '2027' : state.season,
        report_date: fd.get('report_date'), pest_name: fd.get('pest_name'),
        severity: fd.get('severity'), affected_trees: Number(fd.get('affected_trees') || 1), treatment_plan: fd.get('treatment_plan'),
      });
      showToast(res.message); closeModal('modal-pest'); e.target.reset(); await loadBootstrapData();
    });
  });

  document.getElementById('form-edit-plot').addEventListener('submit', async (e) => {
    e.preventDefault();
    await withSubmitLock(e.target, async () => {
      const fd = new FormData(e.target);
      const res = await apiCall(`/api/plots/${fd.get('plot_id')}`, 'PUT', {
        name: fd.get('name'), status: fd.get('status'), variety: fd.get('variety'), intercrop_variety: fd.get('intercrop_variety'),
        area_m2: Number(fd.get('area_m2')), planted_year: Number(fd.get('planted_year')), tree_count: Number(fd.get('tree_count')),
        intercrop_count: Number(fd.get('intercrop_count') || 0),
        row_orientation: fd.get('row_orientation') || 'HORIZONTAL',
        row_spacing_m: Number(fd.get('row_spacing_m') || 3.0),
        tree_spacing_m: Number(fd.get('tree_spacing_m') || 3.0),
        moisture_percent: Number(fd.get('moisture_percent')), soil_ph: Number(fd.get('soil_ph')), notes: fd.get('notes'),
        expected_updated_at: state.editPlotUpdatedAt ?? '',
      });
      state.editPlotUpdatedAt = undefined;
      showToast(res.message); closeModal('modal-edit-plot'); await loadBootstrapData();
    });
  });

  document.getElementById('form-supply').addEventListener('submit', async (e) => {
    e.preventDefault();
    await withSubmitLock(e.target, async () => {
      const fd = new FormData(e.target);
      const res = await apiCall('/api/supplies', 'POST', {
        name: fd.get('name'), category: fd.get('category'), unit: fd.get('unit'),
        stock_quantity: Number(fd.get('stock_quantity')), min_threshold: Number(fd.get('min_threshold')), unit_price_vnd: parseMoney(fd.get('unit_price_vnd')),
      });
      showToast(res.message); closeModal('modal-supply'); e.target.reset(); await loadBootstrapData();
    });
  });

  document.getElementById('form-backup').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const res = await apiCall('/api/snapshots', 'POST', { custom_period: fd.get('custom_period'), note: fd.get('note') });
    showToast(res.message); closeModal('modal-backup'); await loadBootstrapData();
  });
}

// ==================== SỔ NHẬP – XUẤT – TỒN (BÌNH QUÂN GIA QUYỀN) & SỰ KIỆN TSCĐ (v6.11.0) ====================

function renderInventoryLedgerTab() {
  const led = state.data?.inventory_ledger || { items_stock: [], monthly_rows: [], yearly_rows: [], total_stock_value_vnd: 0 };
  const btnM = document.getElementById('btn-ledger-month');
  const btnY = document.getElementById('btn-ledger-year');
  if (btnM) btnM.classList.toggle('active', state.ledgerPeriod !== 'YEAR');
  if (btnY) btnY.classList.toggle('active', state.ledgerPeriod === 'YEAR');

  const pill = document.getElementById('ledger-total-stock-pill');
  if (pill) pill.textContent = `Tổng tồn kho: ${fmtVnd(led.total_stock_value_vnd || 0)}`;

  const ledgerTbody = document.getElementById('ledger-tbody');
  if (ledgerTbody) {
    let rows = state.ledgerPeriod === 'YEAR' ? (led.yearly_rows || []) : (led.monthly_rows || []);
    if (state.season && state.season !== 'ALL') {
      rows = rows.filter(r => String(r.year) === String(state.season));
    }
    const ledPurSum = rows.reduce((a, r) => a + Number(r.purchased_val_vnd || 0), 0);
    const ledIssSum = rows.reduce((a, r) => a + Number(r.issued_val_vnd || 0), 0);
    const ledClsSum = rows.reduce((a, r) => a + Number(r.closing_val_vnd || 0), 0);
    ledgerTbody.innerHTML = rows.length
      ? rows.map((r, idx) => `
          <tr class="cost-row-clickable" data-led-idx="${idx}">
            <td style="white-space:nowrap;"><strong>${escapeHtml(r.period)}</strong><span class="cell-sub-clean">Đầu: ${fmtNum(r.opening_qty)} ${escapeHtml(r.unit)}</span></td>
            <td><strong>${escapeHtml(r.item_name)}</strong>${r.item_type === 'LONG_TERM_ASSET' ? `<span class="cell-sub-clean" style="color:var(--tp-accent);">Tài sản dùng lâu</span>` : ''}</td>
            <td class="num-col col-hide-sm">${fmtNum(r.purchased_qty)} ${escapeHtml(r.unit)}<span class="cell-sub-clean">${fmtVnd(r.purchased_val_vnd)}</span></td>
            <td class="num-col">${fmtNum(r.issued_qty)} ${escapeHtml(r.unit)}<span class="cell-sub-clean">${fmtVnd(r.issued_val_vnd)}</span></td>
            <td class="num-col"><strong>${fmtNum(r.closing_qty)} ${escapeHtml(r.unit)}</strong><span class="cell-sub-clean">${fmtVnd(r.closing_val_vnd)}</span></td>
          </tr>
        `).join('') + `
          <tr class="tp-total-row">
            <td colspan="2">Tổng cộng (${rows.length} dòng)</td>
            <td class="num-col col-hide-sm">${fmtVnd(ledPurSum)}</td>
            <td class="num-col">${fmtVnd(ledIssSum)}</td>
            <td class="num-col">${fmtVnd(ledClsSum)}</td>
          </tr>`
      : `<tr><td colspan="5" style="text-align:center;color:var(--text-dim);padding:20px;">Chưa có dữ liệu nhập/xuất vật tư. Bấm <strong>"+ Thêm" → "Mua vào"</strong> để bắt đầu.</td></tr>`;
    ledgerTbody.querySelectorAll('[data-led-idx]').forEach(tr => tr.addEventListener('click', () => {
      const r = rows[Number(tr.dataset.ledIdx)];
      if (!r) return;
      openCostDrawer(`Sổ tồn kho ${r.period} — ${r.item_name}`, [
        ['Kỳ theo dõi', r.period],
        ['Đơn vị tính', r.unit],
        ['Tồn đầu kỳ', `${fmtNum(r.opening_qty)} ${r.unit} (${fmtVnd(r.opening_val_vnd)})`],
        ['Mua vào', `${fmtNum(r.purchased_qty)} ${r.unit} (${fmtVnd(r.purchased_val_vnd)})`],
        ['Xuất dùng (tính chi phí)', `${fmtNum(r.issued_qty)} ${r.unit} (${fmtVnd(r.issued_val_vnd)})`],
        ['Tồn cuối chuyển kỳ sau', `${fmtNum(r.closing_qty)} ${r.unit} (${fmtVnd(r.closing_val_vnd)})`],
      ], 'Mua vào chỉ tăng tồn kho. Chỉ phần xuất sử dụng mới tính vào chi phí theo bình quân gia quyền.');
    }));
  }

  const purTbody = document.getElementById('purchases-tbody');
  if (purTbody) {
    const purs = state.data?.material_purchases || [];
    const purSum = purs.reduce((a, p) => a + Number(p.total_amount_vnd || 0), 0);
    purTbody.innerHTML = purs.length
      ? purs.map(p => `
          <tr class="cost-row-clickable" data-pur-row="${escapeHtml(p.id)}">
            <td style="white-space:nowrap;">${escapeHtml(p.purchase_date)}</td>
            <td><strong>${escapeHtml(p.item_name)}</strong>${p.item_type === 'LONG_TERM_ASSET' ? `<span class="cell-sub-clean" style="color:var(--tp-accent);">Tài sản dùng lâu</span>` : ''}</td>
            <td class="num-col col-hide-sm">${fmtNum(p.quantity)} ${escapeHtml(p.unit)} × ${fmtVnd(p.unit_price_vnd)}</td>
            <td class="num-col"><strong>${fmtVnd(p.total_amount_vnd)}</strong></td>
          </tr>
        `).join('') + `
          <tr class="tp-total-row">
            <td colspan="2">Tổng cộng phiếu mua (${purs.length} phiếu)</td>
            <td class="col-hide-sm"></td>
            <td class="num-col">${fmtVnd(purSum)}</td>
          </tr>`
      : `<tr><td colspan="4" style="text-align:center;color:var(--text-dim);padding:16px;">Chưa có phiếu mua vào nào.</td></tr>`;
    purTbody.querySelectorAll('[data-pur-row]').forEach(tr => tr.addEventListener('click', () => {
      const p = purs.find(x => x.id === tr.dataset.purRow);
      if (!p) return;
      openCostDrawer('Chi tiết phiếu mua vào', [
        ['Ngày mua', p.purchase_date],
        ['Vật tư', p.item_name],
        ['Số lượng', `${fmtNum(p.quantity)} ${p.unit}`],
        ['Đơn giá', `${fmtVnd(p.unit_price_vnd)}/${p.unit}`],
        ['Thành tiền nhập kho', fmtVnd(p.total_amount_vnd)],
        ['Ghi chú', p.supplier_note || '—'],
      ], 'Khoản này tăng tồn kho, chưa tính vào chi phí lãi / lỗ.', `<button type="button" class="btn btn-danger" id="cd-del-pur">Xóa</button>`);
      document.getElementById('cd-del-pur')?.addEventListener('click', async () => {
        if (!confirm('Chuyển phiếu mua vào này vào Thùng rác? (Không xóa được nếu đã xuất dùng vượt tồn)')) return;
        const res = await apiCall(`/api/inventory/purchases/${encodeURIComponent(p.id)}`, 'DELETE');
        closeCostDrawer(); showToast(res.message); await loadBootstrapData();
      });
    }));
  }

  const issTbody = document.getElementById('issues-tbody');
  if (issTbody) {
    const isss = state.data?.material_issues || [];
    const issSum = isss.reduce((a, i) => a + Number(i.total_cost_vnd || 0), 0);
    const issConsumableSum = isss.filter(i => i.item_type !== 'LONG_TERM_ASSET').reduce((a, i) => a + Number(i.total_cost_vnd || 0), 0);
    const issAssetSum = issSum - issConsumableSum;
    const issNote = issAssetSum > 0 ? `Tiêu hao: ${fmtVnd(issConsumableSum)} • TSCĐ: ${fmtVnd(issAssetSum)}` : '';
    issTbody.innerHTML = isss.length
      ? isss.map(i => `
          <tr class="cost-row-clickable" data-iss-row="${escapeHtml(i.id)}">
            <td style="white-space:nowrap;">${escapeHtml(i.issue_date)}</td>
            <td><strong>${escapeHtml(i.item_name)}</strong><span class="cell-sub-clean">${escapeHtml(i.target_label || 'Dùng chung')}${i.item_type === 'LONG_TERM_ASSET' ? ` • TS ${i.useful_life_months || 0} tháng` : ''}</span></td>
            <td class="num-col col-hide-sm">${fmtNum(i.quantity)} ${escapeHtml(i.unit)} × ${fmtVnd(i.unit_cost_vnd || 0)}</td>
            <td class="num-col"><strong>${i.item_type === 'LONG_TERM_ASSET' ? `TSCĐ ${fmtVnd(i.total_cost_vnd || 0)}` : fmtVnd(i.total_cost_vnd || 0)}</strong></td>
          </tr>
        `).join('') + `
          <tr class="tp-total-row">
            <td colspan="2">Tổng cộng phiếu xuất (${isss.length} phiếu)</td>
            <td class="num-col col-hide-sm" style="font-size:13px;font-weight:600;">${issNote}</td>
            <td class="num-col">${fmtVnd(issSum)}</td>
          </tr>`
      : `<tr><td colspan="4" style="text-align:center;color:var(--text-dim);padding:16px;">Chưa có phiếu xuất sử dụng nào.</td></tr>`;
    issTbody.querySelectorAll('[data-iss-row]').forEach(tr => tr.addEventListener('click', () => {
      const i = isss.find(x => x.id === tr.dataset.issRow);
      if (!i) return;
      openCostDrawer('Chi tiết phiếu xuất sử dụng', [
        ['Ngày xuất', i.issue_date],
        ['Vật tư', i.item_name],
        ['Dùng cho', i.target_label || 'Dùng chung'],
        ['Số lượng', `${fmtNum(i.quantity)} ${i.unit}`],
        ['Đơn giá bình quân', `${fmtVnd(i.unit_cost_vnd || 0)}/${i.unit}`],
        ['Chi phí tính lãi/lỗ', fmtVnd(i.total_cost_vnd || 0)],
        ['Ghi chú', i.note || '—'],
      ], '', `<button type="button" class="btn btn-danger" id="cd-del-iss">Xóa (hoàn tồn)</button>`);
      document.getElementById('cd-del-iss')?.addEventListener('click', async () => {
        if (!confirm('Chuyển phiếu xuất sử dụng này vào Thùng rác? (Tự động hoàn tồn kho)')) return;
        const res = await apiCall(`/api/inventory/issues/${encodeURIComponent(i.id)}`, 'DELETE');
        closeCostDrawer(); showToast(res.message); await loadBootstrapData();
      });
    }));
  }
}

function openPurchaseModal() {
  const expCats = state.data?.expense_categories || [];
  const unitCats = state.data?.unit_categories || [];
  const catSel = document.getElementById('pur-category');
  if (catSel) catSel.innerHTML = expCats.map(c => `<option value="${escapeHtml(c.code)}">${escapeHtml(c.icon || '📌')} ${escapeHtml(c.name)}</option>`).join('') || `<option value="OTHER">Khác</option>`;
  const uSel = document.getElementById('pur-unit');
  if (uSel) uSel.innerHTML = unitCats.map(u => `<option value="${escapeHtml(u.name)}">${escapeHtml(u.name)}</option>`).join('') || `<option value="kg">kg</option>`;
  const dl = document.getElementById('inventory-items-datalist');
  if (dl) {
    const items = state.data?.inventory_ledger?.items_stock || [];
    dl.innerHTML = items.map(it => `<option value="${escapeHtml(it.item_name)}"></option>`).join('');
  }
  document.getElementById('pur-date').value = todayIn2027();
  document.getElementById('pur-item-name').value = '';
  const ptEl = document.getElementById('pur-item-type');
  if (ptEl) ptEl.value = 'CONSUMABLE';
  document.getElementById('pur-qty').value = '100';
  setMoneyValue(document.getElementById('pur-unit-price'), 15000);
  setMoneyValue(document.getElementById('pur-total'), 1500000);
  document.getElementById('pur-note').value = '';
  openModal('modal-purchase');
}

function updateIssueStockPreview() {
  const box = document.getElementById('iss-stock-preview');
  const sel = document.getElementById('iss-item-select');
  const tSel = document.getElementById('iss-item-type');
  const depWrap = document.getElementById('iss-dep-months-wrap');
  const lifeM = Math.max(0, Number(document.getElementById('iss-useful-life-months')?.value || 0));
  const isAsset = (tSel?.value || 'CONSUMABLE') === 'LONG_TERM_ASSET';
  if (depWrap) depWrap.style.display = isAsset ? '' : 'none';
  if (!box || !sel) return;
  const val = sel.value || '';
  const [name, unit] = val.split('||');
  const items = state.data?.inventory_ledger?.items_stock || [];
  const found = items.find(it => it.item_name === name && it.unit === unit);
  const q = Number(document.getElementById('iss-qty')?.value || 0);
  if (!found) {
    box.textContent = 'Chưa có vật tư tồn kho nào. Hãy lập Phiếu mua vào trước.';
    return;
  }
  const est = Math.round(q * (found.avg_unit_price_vnd || 0));
  const warn = q > found.stock_qty ? ` <strong style="color:var(--tp-danger);">Vượt tồn kho!</strong>` : '';
  if (isAsset) {
    const mDep = lifeM > 0 ? Math.round(est / lifeM) : 0;
    box.innerHTML = `Tồn: <strong>${fmtNum(found.stock_qty)} ${escapeHtml(found.unit)}</strong> • Nguyên giá xuất: <strong>${fmtVnd(est)}</strong> → Khấu hao <strong>${lifeM} tháng</strong> (${fmtVnd(mDep)}/tháng, không tính trùng vào chi phí)${warn}`;
  } else {
    box.innerHTML = `Tồn: <strong>${fmtNum(found.stock_qty)} ${escapeHtml(found.unit)}</strong> • Giá BQ: <strong>${fmtVnd(found.avg_unit_price_vnd)}/${escapeHtml(found.unit)}</strong> • Chi phí tính ngay: <strong>${fmtVnd(est)}</strong>${warn}`;
  }
}

function openIssueModal() {
  const sel = document.getElementById('iss-item-select');
  const items = (state.data?.inventory_ledger?.items_stock || []).filter(it => it.stock_qty > 0);
  if (sel) {
    sel.innerHTML = items.map(it => `<option value="${escapeHtml(it.item_name)}||${escapeHtml(it.unit)}">${escapeHtml(it.item_name)}${it.item_type === 'LONG_TERM_ASSET' ? ' [TS dùng lâu]' : ''} (Tồn: ${fmtNum(it.stock_qty)} ${escapeHtml(it.unit)})</option>`).join('') || `<option value="">-- Kho đang trống --</option>`;
  }
  const tSel = document.getElementById('iss-item-type');
  if (tSel && items.length) tSel.value = items[0].item_type || 'CONSUMABLE';
  const mInp = document.getElementById('iss-useful-life-months');
  if (mInp) mInp.value = '60';
  const tgt = document.getElementById('iss-target');
  if (tgt) {
    const revCats = state.data?.revenue_categories || [];
    const plots = state.data?.plots || [];
    const pa = state.data?.pond_areas || { pond_1: { width_m: 7, length_m: 12, area_m2: 84 }, pond_2: { width_m: 5, length_m: 15, area_m2: 75 } };
    const coffeePlotsHtml = plots.map(p => `<option value="PLOT|${escapeHtml(p.id)}">${escapeHtml(p.name)} (${(Number(p.area_m2 || 0) / 10000).toFixed(2)} ha)</option>`).join('');
    const otherCropsHtml = revCats
      .filter(c => c.code !== 'COFFEE')
      .map(c => `<option value="CROP|${escapeHtml(c.code)}">${escapeHtml(c.name)}</option>`)
      .join('');
    tgt.innerHTML = `
      <optgroup label="Ao cá">
        <option value="POND_1|">Ao 1 (${pa.pond_1.width_m}×${pa.pond_1.length_m}m = ${pa.pond_1.area_m2} m²)</option>
        <option value="POND_2|">Ao 2 (${pa.pond_2.width_m}×${pa.pond_2.length_m}m = ${pa.pond_2.area_m2} m²)</option>
      </optgroup>
      <optgroup label="Cà phê">
        <option value="CROP|COFFEE">Cà phê (chung cả 3 khu)</option>
        ${coffeePlotsHtml}
      </optgroup>
      <optgroup label="Cây khác &amp; Dùng chung">
        ${otherCropsHtml}
        <option value="GENERAL|">Dùng chung toàn trang trại</option>
      </optgroup>
    `;
  }
  document.getElementById('iss-date').value = todayIn2027();
  document.getElementById('iss-qty').value = '1';
  document.getElementById('iss-note').value = '';
  updateIssueStockPreview();
  openModal('modal-issue');
}

function setAssetEventChoice(choice) {
  const eff = (choice === 'DAMAGE' || choice === 'HOLD_BROKEN') ? choice : 'REPAIR';
  document.getElementById('ae-type').value = eff;
  document.querySelectorAll('#ae-action-toggle [data-ae-choice]').forEach(b => b.classList.toggle('active', b.dataset.aeChoice === eff));
  const holdEl = document.getElementById('ae-hold-broken-note');
  if (holdEl) holdEl.style.display = eff === 'HOLD_BROKEN' ? '' : 'none';
  document.getElementById('ae-damage-fields').style.display = eff === 'DAMAGE' ? '' : 'none';
  document.getElementById('ae-repair-fields').style.display = eff === 'REPAIR' ? '' : 'none';
  updateRepairPreview();
}

function updateRepairPreview() {
  const box = document.getElementById('ae-repair-preview');
  if (!box) return;
  const cost = parseMoney(document.getElementById('ae-repair-cost')?.value);
  const months = Math.max(1, Number(document.getElementById('ae-alloc-months')?.value || 1));
  const perMonth = Math.round(cost / months);
  box.innerHTML = cost > 0
    ? `Phân bổ mỗi tháng: <strong>${fmtVnd(cost)} ÷ ${months} = ${fmtVnd(perMonth)}/tháng</strong> → ghi vào mục <strong>Khấu hao sửa chữa máy móc thiết bị</strong>. Tài sản gốc vẫn khấu hao như cũ.`
    : 'Mặc định phân bổ 1 tháng. Sau khi sửa xong, tài sản trở lại trạng thái Đang dùng.';
}

function openAssetEventModal(assetId, eventType = 'HOLD_BROKEN') {
  const fa = (state.data?.depreciation_summary?.items || []).find(x => x.id === assetId);
  if (!fa) return;
  document.getElementById('ae-asset-id').value = assetId;
  document.getElementById('ae-date').value = todayIn2027();
  const rd = document.getElementById('ae-repair-date');
  if (rd) rd.value = todayIn2027();
  document.getElementById('ae-reason').value = eventType === 'REPAIR' ? 'Bảo trì / sửa chữa định kỳ' : '';
  const rc = document.getElementById('ae-repair-content');
  if (rc) rc.value = '';
  const rn = document.getElementById('ae-repair-note');
  if (rn) rn.value = '';
  const am = document.getElementById('ae-alloc-months');
  if (am) am.value = '1';
  const titleTxt = eventType === 'REPAIR' ? `Sửa chữa — ${fa.item_name}` : `Báo hỏng — ${fa.item_name}`;
  document.getElementById('modal-asset-event-title').textContent = titleTxt;
  document.getElementById('ae-asset-info').textContent = `${fa.item_name} • Đang dùng: ${fmtNum(fa.active_quantity ?? fa.quantity ?? 1)} / ${fmtNum(fa.orig_quantity ?? fa.quantity ?? 1)} • GTCL: ${fmtVnd(fa.remaining_value_vnd)}`;
  document.getElementById('ae-qty').value = '1';
  setMoneyValue(document.getElementById('ae-recovery'), 0);
  setMoneyValue(document.getElementById('ae-repair-cost'), 0);
  setAssetEventChoice(eventType === 'DAMAGE' || eventType === 'REPAIR' ? eventType : 'HOLD_BROKEN');
  openModal('modal-asset-event');
}

document.addEventListener('DOMContentLoaded', async () => {
  window.__tpFarmState = state;
  state.farm3d = new Farm3DEngine(
    document.getElementById('farm-3d-container'),
    document.getElementById('labels-3d-layer'),
    {
      onSelectPlot: (p) => renderPlotInspectorDrawer(p),
      onPinMapClick: async (pt) => {
        setPinModeUi(false);
        if (state.plantingDraft) {
          const pd = state.plantingDraft;
          state.plantingDraft = null;
          try {
            const res = await saveCustomTreeWithProximityCheck('/api/custom-trees', 'POST', {
              tree_type: pd.tree_type, name: pd.name, x: pt.x, z: pt.z, note: pd.note,
            });
            if (!res) { showToast('Đã hủy trồng cây — không tạo bản ghi.'); return; }
            showToast(res.message);
            await loadBootstrapData();
            state.farm3d?.focusPoint3D(pt.x, pt.z);
          } catch (err) { showToast(err.message || 'Không trồng được cây mới!', true); }
          return;
        }
        if (state.movingActionTree) {
          const mt = state.movingActionTree;
          state.movingActionTree = null;
          try {
            if (mt.kind === 'CUSTOM' && mt.customId) {
              const oldT = (state.data?.custom_trees || []).find(t => t.id === mt.customId);
              const res = await saveCustomTreeWithProximityCheck(`/api/custom-trees/${encodeURIComponent(mt.customId)}`, 'PUT', {
                tree_type: mt.type, name: mt.name, x: pt.x, z: pt.z, note: mt.note || '',
              }, { excludeId: mt.customId, oldPos: oldT ? { x: Number(oldT.x), z: Number(oldT.z) } : null });
              if (!res) { showToast('Đã hủy di chuyển — giữ nguyên vị trí cũ.'); return; }
              showToast(res.message);
            } else if (mt.kind === 'PEPPER') {
              const res = await apiCall('/api/pepper-positions', 'PUT', {
                plot_id: mt.plotId, row_number: mt.rowNumber, slot_index: mt.slotIndex ?? 0, x: pt.x, z: pt.z,
              });
              showToast(res.message);
            } else {
              const res = await apiCall('/api/tree-overrides', 'PUT', {
                key: mt.key, status: mt.status || 'ALIVE', x: pt.x, z: pt.z, note: mt.note || '',
              });
              showToast(res.message);
            }
            await loadBootstrapData();
            state.farm3d?.focusPoint3D(pt.x, pt.z);
          } catch (err) { showToast(err.message || 'Không di chuyển được cây!', true); }
          return;
        }
        if (state.movingTree) {
          const mt = state.movingTree;
          state.movingTree = null;
          try {
            const oldT = (state.data?.custom_trees || []).find(t => t.id === mt.id);
            const res = await saveCustomTreeWithProximityCheck(`/api/custom-trees/${encodeURIComponent(mt.id)}`, 'PUT', {
              tree_type: mt.type, name: mt.name, x: pt.x, z: pt.z, note: mt.note,
            }, { excludeId: mt.id, oldPos: oldT ? { x: Number(oldT.x), z: Number(oldT.z) } : null });
            if (!res) { showToast('Đã hủy di chuyển — giữ nguyên vị trí cũ.'); return; }
            showToast(res.message);
            await loadBootstrapData();
            state.farm3d?.focusPoint3D(pt.x, pt.z);
          } catch (err) {
            showToast(err.message || 'Không di chuyển được cây!', true);
          }
          return;
        }
        openPinTreeModal(pt, null);
      },
      onPinTreeClick: (tree) => {
        if (!tree) return;
        const ovInfo = (state.data?.tree_overrides || {})[`CT:${tree.id}`] || {};
        openTreeActionModal({
          kind: 'CUSTOM', key: `CT:${tree.id}`, customId: tree.id,
          type: (tree.type || 'OTHER').toUpperCase(), name: tree.name,
          x: tree.x, z: tree.z, note: ovInfo.note || tree.note || '',
          status: ovInfo.status || 'ALIVE', isMoved: false, rawTree: tree,
        });
      },
      onPepperClick: (pp) => {
        if (!pp) return;
        openTreeActionModal(pp);
      },
      onTreeAction: (tree) => {
        if (!tree) return;
        openTreeActionModal(tree);
      },
      onWalkMeta: (txt) => {
        const el = document.getElementById('walk-5d-meta');
        if (el) el.textContent = txt;
      },
      onModeChange: (mode) => {
        const panel = document.getElementById('walk-5d-panel');
        const badge = document.getElementById('walk-5d-status');
        const jBar = document.getElementById('walk-junction-bar');
        if (panel) panel.style.display = (mode === 'WALK' || mode === 'ROW') ? 'flex' : 'none';
        if (badge) badge.textContent = mode === 'ROW' ? '🌳 Đang xem hàng cây' : '🚶 Street View 5D';
        if (jBar && mode !== 'WALK') jBar.style.display = 'none';
      },
      onJunctionChange: (junction) => {
        const jBar = document.getElementById('walk-junction-bar');
        if (!jBar) return;
        if (!junction) {
          jBar.style.display = 'none';
          jBar.innerHTML = '';
          return;
        }
        jBar.style.display = 'flex';
        jBar.innerHTML = `<span class="walk-junction-label">🔀 ${escapeHtml(junction.name)}:</span>` +
          junction.exits.map((ex, idx) => `<button type="button" class="walk-turn-btn" data-j-idx="${idx}">${escapeHtml(ex.label)}</button>`).join('');
        jBar.querySelectorAll('[data-j-idx]').forEach(btn => {
          btn.addEventListener('click', () => {
            const ex = junction.exits[Number(btn.dataset.jIdx)];
            if (ex) {
              if (typeof ex.tourIdx === 'number' && state.farm3d) state.farm3d.tourIndex = ex.tourIdx;
              state.farm3d?.moveWalkCameraSmooth(ex.x, ex.z, ex.yaw, -0.02, ex.name);
            }
          });
        });
      },
    }
  );
  applyTheme();
  bindMoneyInputs();
  bindUiEvents();
  await loadBootstrapData(false);
});
