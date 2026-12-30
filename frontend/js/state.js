const USERS_DB = [
  { accountId: 'admin01', password: '123456', name: '王教務管理員', department: '教務處課務組', role: 'admin', phone: '02-28227101 #2310', backupEmail: 'admin@ntunhs.edu.tw' },
  { accountId: 'prof01', password: '123456', name: '林淑芬 教授', department: '護理系', role: 'teacher', phone: '02-28227101 #3105', backupEmail: 'sflin@ntunhs.edu.tw' },
  { accountId: '11214001', password: '123456', name: '陳怡君', department: '護理系 三年級', role: 'student', phone: '0912-345-678', backupEmail: '11214001@ntunhs.edu.tw' }
];

let COURSES_DATA = [
  {
    id: 'NUR101', semester: '115-1', code: 'NUR-101', title: '臨床護理評估與實務研討',
    subtitle: 'Clinical Nursing Assessment & Practice', department: '護理學院',
    instructor: '林淑芬 教授', credits: 3, type: '專業必修', language: '中文授課',
    schedule: [{ day: 1, periods: [2, 3, 4] }], location: '親仁樓 B112 講堂',
    capacity: 50, enrolled: 44, status: 'active',
    image: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=900&q=80',
    summary: '系統性培養健康史詢問、身體評估技巧與臨床推理能力，結合高擬真情境模擬演練。',
    isDemoSyllabus: true,
    objectives: [
      '熟練完整健康史收集與各系統身體評估（心肺、腹部、神經與 musculoskeletal 系統）技巧。',
      '運用臨床推理架構辨識異常徵象，提出安全且具實證基礎的初步護理處置。',
      '於跨專業團隊溝通與高擬真臨床情境中展現專業倫理與人文關懷。'
    ],
    textbooks: [
      'Jarvis, C. (2023). Physical Examination & Health Assessment (9th ed.). Elsevier.',
      '衛生福利部護理及健康照護司（2024）。《臨床護理評估與身體檢查指引》（示範參考）。'
    ],
    weeklyPlan: [
      { week: '第 1–2 週', topic: '課程導論、臨床推理模式與健康史問診技巧', method: '講授、角色扮演' },
      { week: '第 3–5 週', topic: '生命徵象、一般外觀、皮膚、頭頸與神經系統評估', method: '實作演練、技能檢核' },
      { week: '第 6–8 週', topic: '呼吸與心血管系統聽診、異常心肺音判讀', method: '高擬真模擬教具操作' },
      { week: '第 9–12 週', topic: '腹部、肌肉骨骼系統評估與期中臨床情境測驗', method: 'OSCE 情境模擬、回饋討論' },
      { week: '第 13–16 週', topic: '綜合個案分析、急症早期預警（MEWS）與期末報告', method: '分組專題發表、綜合評量' }
    ],
    grading: [
      { item: '期中臨床技能測驗（OSCE）', percentage: 30, note: '評估身體評估步驟精準度與溝通態度' },
      { item: '期末整合個案報告', percentage: 30, note: '結合臨床資料撰寫完整護理評估與照護計畫' },
      { item: '課堂實作與分組模擬表現', percentage: 25, note: '含高擬真情境演練參與度與團隊協作' },
      { item: '出席與隨堂測驗', percentage: 15, note: '準時出席與課前閱讀測驗表現' }
    ],
    reviews: [
      { semester: '113-2', rating: 4, sweetness: 4, workload: 3, clarity: 5, comment: '老師講解非常清晰，實作課能學到很多臨床細節！', dept: '護理系' },
      { semester: '114-1', rating: 5, sweetness: 4, workload: 4, clarity: 5, comment: '分組演練很扎實，考試重點都在講義裡。', dept: '護理系' },
      { semester: '114-2', rating: 5, sweetness: 5, workload: 4, clarity: 5, comment: '只要認真跟上進度，分數給得很甜！', dept: '高照系' }
    ]
  },
  {
    id: 'IM205', semester: '115-1', code: 'IM-205', title: '健康照護資訊系統與資料庫設計',
    subtitle: 'Healthcare Information Systems & Database', department: '健康科技學院',
    instructor: '陳柏宇 教授', credits: 3, type: '專業必修', language: '全英語 EMI',
    schedule: [{ day: 1, periods: [3, 4, 5] }], location: '學思樓 F304 電腦教室',
    capacity: 45, enrolled: 36, status: 'active',
    image: 'https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=900&q=80',
    summary: '探討醫院資訊系統（HIS）、電子病歷標準（FHIR）與關聯式資料庫正規化實作。',
    isDemoSyllabus: true,
    objectives: [
      '理解醫院資訊系統（HIS）、門住診作業與電子病歷（EMR/EHR）之核心模組運作。',
      '掌握 HL7 FHIR 互通標準與關聯式資料庫 ER Model 設計及 SQL 查詢實作。',
      '分析醫療資訊安全、病人隱私保護與智慧照護資料治理議題。'
    ],
    textbooks: [
      'Haux, R., et al. (2022). Health Information Systems: Architectures and Strategies.',
      'Coronel, C., & Morris, S. (2023). Database Systems: Design, Implementation, & Management.'
    ],
    weeklyPlan: [
      { week: '第 1–3 週', topic: '智慧醫療資訊架構、HIS 流程與醫療資料特性', method: '全英講授、案例研討' },
      { week: '第 4–7 週', topic: 'ER 模型、正規化（1NF–3NF）與 SQL 關聯查詢實作', method: '電腦教室實機練習' },
      { week: '第 8–11 週', topic: '電子病歷、ICD/SNOMED CT 術語與 HL7 FHIR 資源解析', method: 'API 實作、分組討論' },
      { week: '第 12–16 週', topic: '醫療資安法規、資料治理與期末健康照護系統專題展示', method: '專題實作、口頭發表' }
    ],
    grading: [
      { item: '資料庫與 FHIR 實作作業', percentage: 35, note: '包含 ER 圖設計、SQL 查詢與資料交換練習' },
      { item: '期末系統專題與簡報', percentage: 35, note: '團隊合作完成健康照護資訊原型與展示' },
      { item: '期中測驗', percentage: 20, note: '涵蓋資訊系統架構與資料庫核心觀念' },
      { item: '課堂討論與出勤', percentage: 10, note: '全英課堂互動參與與出席紀錄' }
    ],
    reviews: [
      { semester: '113-2', rating: 4, sweetness: 4, workload: 4, clarity: 4, comment: '全英語授課步調適中，期末專題很有收穫。', dept: '資管系' },
      { semester: '114-2', rating: 5, sweetness: 5, workload: 4, clarity: 5, comment: '能直接了解醫療資料庫架構，推！', dept: '健管系' }
    ]
  },
  {
    id: 'HCM302', semester: '115-1', code: 'HCM-302', title: '長期照護政策與高齡產業經濟學',
    subtitle: 'Long-Term Care Policy & Aging Economics', department: '健康科技學院',
    instructor: '張哲維 教授', credits: 3, type: '專業選修', language: '中文授課',
    schedule: [{ day: 2, periods: [2, 3, 4] }], location: '教學大樓 G205 室',
    capacity: 55, enrolled: 48, status: 'active',
    image: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=900&q=80',
    summary: '剖析長照 3.0 政策架構、機構財務永續與高齡科技產業趨勢。',
    isDemoSyllabus: true,
    objectives: [
      '認識我國長期照護政策演進、給付與支付制度及社區整合照護模式。',
      '運用健康與高齡經濟學概念分析照護人力供需、機構成本與永續經營。',
      '評估高齡科技、輔具與智慧照護服務於高齡市場之應用潛力。'
    ],
    textbooks: [
      '吳肖琪等（2024）。《長期照護政策與管理實務》（示範教材）。',
      'Folland, S., Goodman, A., & Stano, M. The Economics of Health and Health Care.'
    ],
    weeklyPlan: [
      { week: '第 1–4 週', topic: '人口高齡化趨勢、長照政策架構與照顧管理機制', method: '專題講授、政策文本閱讀' },
      { week: '第 5–9 週', topic: '長照財務財源、機構營運成本分析與人力供需議題', method: '個案研討、數據分析' },
      { week: '第 10–13 週', topic: '高齡友善環境、智慧照護科技與跨領域服務整合', method: '業界案例分享、小組辯論' },
      { week: '第 14–16 週', topic: '長照政策建議書撰寫與期末專題發表', method: '分組報告、同儕互評' }
    ],
    grading: [
      { item: '期末政策分析報告與發表', percentage: 40, note: '針對特定長照議題提出數據分析與政策建議' },
      { item: '期中個案研討作業', percentage: 25, note: '照護機構營運或政策案例解析' },
      { item: '隨堂測驗與課堂參與', percentage: 20, note: '包含討論發言與重點摘要' },
      { item: '出席率', percentage: 15, note: '依校規計算出缺席狀況' }
    ],
    reviews: [
      { semester: '114-1', rating: 4, sweetness: 5, workload: 5, clarity: 4, comment: '又涼又甜的優質好課，案例分析很有趣。', dept: '長照系' },
      { semester: '114-2', rating: 5, sweetness: 5, workload: 5, clarity: 5, comment: '老師幽默風趣，期中報告準備起來沒壓力。', dept: '健管系' }
    ]
  },
  {
    id: 'GEN118', semester: '115-1', code: 'GEN-118', title: '醫學人文與生命倫理思辨',
    subtitle: 'Medical Humanities & Bioethics', department: '通識教育中心',
    instructor: '吳明哲 副教授', credits: 2, type: '核心通識', language: '中文授課',
    schedule: [{ day: 4, periods: [3, 4] }], location: '明倫館 201 研討室',
    capacity: 40, enrolled: 40, status: 'active',
    image: 'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?auto=format&fit=crop&w=900&q=80',
    summary: '透過經典文學與臨床倫理兩難案例，培養醫護人員的同理心與倫理決策能力。',
    isDemoSyllabus: true,
    objectives: [
      '培養批判性思考與價值澄清能力，面對醫療現場倫理兩難能進行理性對話。',
      '透過敘事醫學與人文文本理解病人、家屬與照護者的生命經驗。',
      '建立尊重自主、行善、不傷害與正義之生命倫理分析架構。'
    ],
    textbooks: [
      'Beauchamp, T. L., & Childress, J. F. Principles of Biomedical Ethics.',
      'Charon, R. 敘事醫學精選閱讀講義（課堂提供示範文本）。'
    ],
    weeklyPlan: [
      { week: '第 1–4 週', topic: '生命倫理四原則、敘事醫學導論與醫病溝通視角', method: '文本導讀、蘇格拉底式討論' },
      { week: '第 5–8 週', topic: '知情同意、醫療自主權與弱勢族群照護正義', method: '倫理兩難案例思辨' },
      { week: '第 9–12 週', topic: '安寧緩和醫療、維生醫療抉擇與生命末期關懷', method: '影片賞析、小組對話' },
      { week: '第 13–16 週', topic: '人工智慧與精準醫療倫理、個人生命反思書寫與分享', method: '反思寫作、期末圓桌分享' }
    ],
    grading: [
      { item: '期末倫理思辨與生命反思報告', percentage: 35, note: '結合臨床或生活情境進行倫理分析' },
      { item: '課堂深度討論與小組分享', percentage: 30, note: '重視傾聽、提問與論證邏輯' },
      { item: '每週閱讀反思短文', percentage: 20, note: '共 6 篇短文，聚焦核心議題回應' },
      { item: '出席與參與', percentage: 15, note: '全程參與研討課堂' }
    ],
    reviews: [
      { semester: '113-2', rating: 5, sweetness: 4, workload: 4, clarity: 5, comment: '蘇格拉底式討論非常有啟發性。', dept: '語言治療系' },
      { semester: '114-2', rating: 5, sweetness: 5, workload: 4, clarity: 5, comment: '每次上課都像在聽故事，非常推薦修習。', dept: '護理系' }
    ]
  }
];

const DAY_LABELS = { 1: '週一', 2: '週二', 3: '週三', 4: '週四', 5: '週五', 6: '週六' };
const LANGUAGES = ['全部', '全英語 EMI', '中文授課'];
const PERIOD_TIMES = [
  { period: 1, time: '08:10 - 09:00' }, { period: 2, time: '09:10 - 10:00' },
  { period: 3, time: '10:20 - 11:10' }, { period: 4, time: '11:20 - 12:10' },
  { period: 5, time: '13:20 - 14:10' }, { period: 6, time: '14:20 - 15:10' },
  { period: 7, time: '15:30 - 16:20' }, { period: 8, time: '16:30 - 17:20' },
  { period: 9, time: '17:30 - 18:20' }, { period: 10, time: '18:30 - 19:20' },
  { period: 11, time: '19:15 - 20:05' }, { period: 12, time: '20:10 - 21:00' }
];

const state = {
  currentUser: null,
  captchaText: '',
  lastActivity: Date.now(),
  searchQuery: '',
  selectedDept: '全部課程',
  selectedLang: '全部',
  selectedSemester: '115-2',
  selectedDay: 'ALL',
  selectedProgram: 'ALL',
  selectedType: 'ALL',
  selectedGrades: [],
  selectedCredits: 'ALL',
  selectedPeriods: [],             // 已改為陣列，支援複選節次（如 [1, 5]）
  hideConflicts: false,
  onlyAvailable: false,
  viewMode: 'gallery',
  activeCatalogueTab: 'all',       // 'all' | 'favorites'
  selectedCourseIds: ['NUR101'],
  favoriteCourseIds: [],
  importLogs: [],
  auditLogs: [],
  activeDetailCourseId: null,
  activeDrawerTab: 'plan',         // 'plan' | 'grading' | 'reviews'
  activeTrendMetric: 'rating',     // 'rating' (整體推薦) | 'sweetness' (給分甜度)
  weeklyPlanCollapsed: false,
  editingReviewId: null,
  pendingConflictSwap: null
};

let trendChart = null;
let radarChart = null;
let gradingDoughnutChart = null;

// 深色 / 淺色模式切換
function toggleTheme() {
  const html = document.documentElement;
  const isDark = html.classList.toggle('dark');
  html.setAttribute('data-theme', isDark ? 'dark' : 'light');
  localStorage.setItem('ntunhs_theme', isDark ? 'dark' : 'light');

  if (state.activeDetailCourseId && typeof renderDrawerTabContent === 'function') {
    const c = COURSES_DATA.find(item => item.id === state.activeDetailCourseId);
    if (c) {
      renderDrawerTabContent(c, { keepTab: true, animateTrend: true });
    }
  }
}

// 通用視窗開關與 Toast 提示
function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('hidden');
  el.classList.add('flex');
  if (window.lucide) lucide.createIcons();
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('hidden');
  el.classList.remove('flex');
}

function showToast(msg, type = 'info') {
  const box = document.getElementById('toastContainer');
  if (!box) return;
  const el = document.createElement('div');
  const bg = type === 'success' ? 'bg-botanicalSage text-white' : type === 'error' ? 'bg-burgundyAlert text-white' : 'bg-espresso text-white';
  el.className = `toast-anim pointer-events-auto px-4 py-3 rounded-xl shadow-xl text-xs sm:text-sm ${bg}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

// 節次文字格式化與衝堂比對工具
function formatScheduleText(sched) {
  return (sched || []).map(s => `${DAY_LABELS[s.day]} 第 ${Math.min(...s.periods)}–${Math.max(...s.periods)} 節`).join('、');
}

function isScheduleOverlap(aList, bList) {
  for (const a of (aList || [])) {
    for (const b of (bList || [])) {
      if (a.day === b.day && a.periods.some(p => b.periods.includes(p))) return true;
    }
  }
  return false;
}

async function syncFavoritesFromBackend(accountId) {
  if (!accountId) {
    state.favoriteCourseIds = [];
    return [];
  }
  try {
    const res = await fetch(`/api/users/${encodeURIComponent(accountId)}/favorites`);
    if (!res.ok) return state.favoriteCourseIds;
    const data = await res.json();
    const ids = Array.isArray(data) ? data : (data.courseIds || []);
    state.favoriteCourseIds = ids.map(String);
    return state.favoriteCourseIds;
  } catch (err) {
    console.error('載入收藏課程失敗:', err);
    return state.favoriteCourseIds;
  }
}

async function saveFavoritesToBackend(accountId, courseIds) {
  if (!accountId) return false;
  try {
    const res = await fetch(`/api/users/${encodeURIComponent(accountId)}/favorites`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseIds })
    });
    return res.ok;
  } catch (err) {
    console.error('儲存收藏課程失敗:', err);
    return false;
  }
}
