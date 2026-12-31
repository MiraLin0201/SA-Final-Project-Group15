let visibleCourseLimit = 24;
let lastSyncedFavUserId = null;

// 純系所名稱 -> 北護前兩碼系所代碼
const DEPT_BASE_TO_CODE = {
  '護理系': '11',
  '高齡健康照護系': '13',
  '護理助產及婦女健康系': '1C',
  '醫護教育暨數位學習系': '1D',
  '健康科技學院': '20',
  '健康事業管理系': '21',
  '資訊管理系': '22',
  '休閒產業與健康促進系': '23',
  '長期照護系': '24',
  '語言治療與聽力學系': '25',
  '國際健康科技碩士學位學程': '26',
  '人類發展與健康學院': '30',
  '嬰幼兒保育系': '31',
  '運動保健系': '32',
  '生死與健康心理諮商系': '33',
  '人類發展與健康學院學程': '41',
  '健康科技學院學程': '42',
  '健康大數據學程': '43'
};

// 節次時間對照表（完整 1～14 節）
const PERIOD_TIME_MAP = {
  1: '08:10~09:00', 2: '09:10~10:00', 3: '10:10~11:00', 4: '11:10~12:00',
  5: '13:10~14:00', 6: '14:10~15:00', 7: '15:10~16:00', 8: '16:10~17:00',
  9: '17:10~18:00', 10: '18:10~19:00', 11: '19:10~20:00', 12: '20:10~21:00',
  13: '21:10~22:00', 14: '22:10~23:00'
};

// 學制名稱 -> 北護第 3~4 碼學制規則
function matchProgramByCode(codeStr, targetProg) {
  if (codeStr.length < 4) return false;
  const divCode = codeStr[2];
  const progCode = codeStr[3];
  if (targetProg === '碩士在職專班') return divCode === '4' && progCode === '6';
  if (targetProg === '國際生') return divCode === '8';
  if (targetProg === '二技進修部') return divCode === '3' || progCode === '3';
  if (divCode === '4' && progCode === '6') return false;
  if (divCode === '8') return false;
  const progMap = {
    '二專': '1',
    '二技': '2',
    '四技': '4',
    '學士後': '5',
    '碩士班': '6',
    '博士班': '7'
  };
  if (targetProg === '學士後') return ['5', '8', '9'].includes(progCode);
  return progMap[targetProg] === progCode;
}

// 從原本的 "資訊管理系 (四技)" 拆出 { baseDept: "資訊管理系", program: "四技" }
function parseDeptAndProgram(rawDept) {
  const str = String(rawDept || '').trim();
  const match = str.match(/^(.+?)\s*\((.+?)\)$/);
  if (match) {
    return { baseDept: match[1].trim(), program: match[2].trim() };
  }
  return { baseDept: str, program: '' };
}

// 將 '115-1'、'1151' 等學期字串統一正規化（例如統一轉為 '115-1'）
function normalizeSemester(sem) {
  const s = String(sem || '').trim();
  const match = s.match(/^(\d{3})-?([12])$/);
  return match ? `${match[1]}-${match[2]}` : s;
}

// 開課年級判斷：優先讀明確 grade 欄位，否則解析北護 14 碼課程代碼第 12 碼 (index 11)
function getCourseGradeCode(c) {
  const g = String(c.grade ?? '').trim();
  if (['1', '2', '3', '4', '0'].includes(g)) return g;

  const zhMap = { '一': '1', '二': '2', '三': '3', '四': '4' };
  const numMatch = g.match(/[1-4]/);
  if (numMatch) return numMatch[0];
  const zhMatch = g.match(/[一二三四]/);
  if (zhMatch) return zhMap[zhMatch[0]];

  const codeStr = String(c.code || '').trim();
  if (codeStr.length >= 12 && ['1', '2', '3', '4'].includes(codeStr[11])) {
    return codeStr[11];
  }
  return '0';
}

function getCourseGradeLabel(c) {
  const map = {
    '1': '一年級',
    '2': '二年級',
    '3': '三年級',
    '4': '四年級',
    '0': '跨年級／不限'
  };
  return map[getCourseGradeCode(c)] || '跨年級／不限';
}

function bindSearch() {
  const input = document.getElementById('searchInput');
  if (!input) return;
  input.addEventListener('input', e => {
    state.searchQuery = e.target.value.trim();
    document.getElementById('clearSearchBtn').classList.toggle('hidden', !state.searchQuery);
    renderCourses();
  });
}

function clearSearch() {
  document.getElementById('searchInput').value = '';
  state.searchQuery = '';
  document.getElementById('clearSearchBtn').classList.add('hidden');
  renderCourses();
}

function updateFavoriteBadges() {
  const count = (state.favoriteCourseIds || []).length;
  const headerBadge = document.getElementById('favoriteBadgeCount');
  const tabBadge = document.getElementById('tabFavCount');
  const mobileBadge = document.getElementById('mobileFavBadgeCount');
  if (headerBadge) headerBadge.textContent = count;
  if (tabBadge) tabBadge.textContent = count;
  if (mobileBadge) mobileBadge.textContent = count;
}

async function ensureFavoritesSynced() {
  const currentId = state.currentUser ? state.currentUser.accountId : null;
  if (currentId === lastSyncedFavUserId) {
    updateFavoriteBadges();
    return;
  }
  lastSyncedFavUserId = currentId;
  await syncFavoritesFromBackend(currentId);
  updateFavoriteBadges();
}

function switchCatalogueTab(tab) {
  state.activeCatalogueTab = tab;
  const allBtn = document.getElementById('tabAllCoursesBtn');
  const favBtn = document.getElementById('tabFavoritesBtn');
  if (allBtn) {
    allBtn.className = tab === 'all'
      ? 'flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all bg-espresso dark:bg-antiqueGold text-white'
      : 'flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all text-taupeMuted';
  }
  if (favBtn) {
    favBtn.className = tab === 'favorites'
      ? 'flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all bg-espresso dark:bg-antiqueGold text-white'
      : 'flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all text-taupeMuted';
  }
  renderCourses();
}

function openFavoritesSection() {
  if (typeof switchCampusTab === 'function') {
    switchCampusTab('catalogue');
  }
  switchCatalogueTab('favorites');
  const section = document.getElementById('catalogueSection');
  if (section) {
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

async function toggleCourseFavorite(courseId, event) {
  if (event) event.stopPropagation();

  if (state.currentUser && state.currentUser.role === 'teacher') {
    showToast('教師帳號僅供查詢課程與管理授課大綱，無法收藏課程', 'info');
    return;
  }

  if (!state.currentUser || !state.currentUser.accountId) {
    showToast('請先登入 ePortfolio 帳號，即可將收藏課程同步儲存至雲端資料庫', 'error');
    if (typeof openModal === 'function') {
      openModal('loginModal');
      if (typeof generateCaptcha === 'function') generateCaptcha();
    }
    return;
  }

  const accountId = state.currentUser.accountId;
  const cid = String(courseId);
  const prevList = [...(state.favoriteCourseIds || [])];
  const exists = prevList.includes(cid);

  state.favoriteCourseIds = exists
    ? prevList.filter(id => id !== cid)
    : [cid, ...prevList];
  updateFavoriteBadges();
  renderCourses(true);

  try {
    const res = await fetch(
      `/api/users/${encodeURIComponent(accountId)}/favorites/${encodeURIComponent(cid)}`,
      { method: 'POST' }
    );
    if (!res.ok) throw new Error('API 回應失敗');
    const data = await res.json();
    if (Array.isArray(data.courseIds)) {
      state.favoriteCourseIds = data.courseIds.map(String);
    }
    updateFavoriteBadges();
    renderCourses(true);
    const course = COURSES_DATA.find(c => String(c.id) === cid);
    const title = course ? course.title : cid;
    showToast(
      data.favorited ? `已收藏「${title}」` : `已取消收藏「${title}」`,
      data.favorited ? 'success' : 'info'
    );
  } catch (err) {
    console.error('切換收藏狀態失敗:', err);
    state.favoriteCourseIds = prevList;
    updateFavoriteBadges();
    renderCourses(true);
    showToast('收藏狀態儲存失敗，請確認後端伺服器是否啟動', 'error');
  }
}

function renderFilterControls() {
  const baseDepts = [...new Set(COURSES_DATA.map(c => parseDeptAndProgram(c.department).baseDept))]
    .filter(d => d && d !== '全部課程')
    .sort((a, b) => a.localeCompare(b, 'zh-Hant'));
  const depts = ['全部課程', ...baseDepts];

  const deptSelect = document.getElementById('deptFilterSelect');
  if (deptSelect) {
    deptSelect.innerHTML = depts.map(d =>
      `<option value="${d}" ${state.selectedDept === d ? 'selected' : ''}>${d === '全部課程' ? '全部系所 (全校)' : d}</option>`
    ).join('');
  }

  const dbSemesters = [...new Set(
    COURSES_DATA.map(c => normalizeSemester(c.semester)).filter(Boolean)
  )].sort().reverse();
  const semSelect = document.getElementById('semesterFilterSelect');
  if (semSelect && dbSemesters.length > 0) {
    const normalizedSelectedSem = state.selectedSemester === 'ALL' ? 'ALL' : normalizeSemester(state.selectedSemester);
    semSelect.innerHTML = `<option value="ALL">全部學期</option>` + dbSemesters.map(s =>
      `<option value="${s}" ${normalizedSelectedSem === s ? 'selected' : ''}>${s} 學期</option>`
    ).join('');
  }

  const langGroup = document.getElementById('langFilterGroup');
  if (langGroup) {
    langGroup.innerHTML = LANGUAGES.map(lang => `
      <button onclick="selectLang('${lang}')" class="px-2.5 py-1 rounded-md text-xs transition-all ${
        state.selectedLang === lang
          ? 'bg-white dark:bg-darkCard text-espresso dark:text-champagneCream font-semibold border border-hairline dark:border-darkBorder'
          : 'text-taupeMuted'
      }">${lang}</button>
    `).join('');
  }

  renderGradeFilterGroup();
  renderPeriodMultiMenu();
}

function renderGradeFilterGroup() {
  const gradeGroup = document.getElementById('gradeFilterGroup');
  if (!gradeGroup) return;
  const selected = Array.isArray(state.selectedGrades) ? state.selectedGrades : [];
  const options = [
    { code: 'ALL', label: '全部年級' },
    { code: '1', label: '一年級' },
    { code: '2', label: '二年級' },
    { code: '3', label: '三年級' },
    { code: '4', label: '四年級' },
    { code: '0', label: '不分年級 / 通識' }
  ];
  gradeGroup.innerHTML = options.map(opt => {
    const isActive = opt.code === 'ALL' ? selected.length === 0 : selected.includes(opt.code);
    return `
      <button
        type="button"
        onclick="toggleGradeFilter('${opt.code}')"
        class="px-2.5 py-1 rounded-lg border text-xs transition-all ${
          isActive
            ? 'bg-espresso dark:bg-antiqueGold text-white border-espresso dark:border-antiqueGold font-semibold'
            : 'bg-champagneCream/60 dark:bg-darkBg text-taupeMuted border-hairline dark:border-darkBorder hover:border-antiqueGold'
        }"
      >${opt.label}</button>
    `;
  }).join('');
}

function toggleGradeFilter(gradeCode) {
  if (!Array.isArray(state.selectedGrades)) state.selectedGrades = [];
  if (gradeCode === 'ALL') {
    state.selectedGrades = [];
  } else if (state.selectedGrades.includes(gradeCode)) {
    state.selectedGrades = state.selectedGrades.filter(g => g !== gradeCode);
  } else {
    state.selectedGrades = [...state.selectedGrades, gradeCode].sort();
  }
  renderGradeFilterGroup();
  updateAdvancedBadge();
  renderCourses();
}

// =========================================================================
// 上課節次多選下拉選單（方案一：情境快選標籤 + 個別節次複選清單）
// =========================================================================
function renderPeriodMultiMenu() {
  const listEl = document.getElementById('periodCheckboxList');
  const labelEl = document.getElementById('periodMultiLabel');
  const selected = Array.isArray(state.selectedPeriods) ? state.selectedPeriods : [];

  if (listEl) {
    listEl.innerHTML = Object.entries(PERIOD_TIME_MAP).map(([p, time]) => {
      const checked = selected.includes(Number(p));
      return `
        <label class="flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer hover:bg-champagneCream/60 dark:hover:bg-darkSurface transition-colors select-none">
          <input type="checkbox" ${checked ? 'checked' : ''}
            onchange="toggleSinglePeriod(${p})"
            class="rounded border-antiqueGold text-antiqueGold focus:ring-antiqueGold" />
          <div class="leading-tight">
            <div class="font-medium text-espresso dark:text-stone-200">第 ${p} 節</div>
            <div class="text-[10px] text-taupeMuted">${time}</div>
          </div>
        </label>
      `;
    }).join('');
  }

  if (labelEl) {
    if (selected.length === 0) {
      labelEl.textContent = '全部節次';
      labelEl.classList.remove('text-antiqueGold', 'font-semibold');
    } else if (selected.length <= 3) {
      labelEl.textContent = `第 ${selected.join('、')} 節`;
      labelEl.classList.add('text-antiqueGold', 'font-semibold');
    } else {
      labelEl.textContent = `已選 ${selected.length} 節`;
      labelEl.classList.add('text-antiqueGold', 'font-semibold');
    }
  }
}

function togglePeriodMenu(event) {
  if (event) event.stopPropagation();
  const menu = document.getElementById('periodMultiMenu');
  if (!menu) return;
  menu.classList.toggle('hidden');
  renderPeriodMultiMenu();
}

function toggleSinglePeriod(period) {
  if (!Array.isArray(state.selectedPeriods)) state.selectedPeriods = [];
  const num = Number(period);
  state.selectedPeriods = state.selectedPeriods.includes(num)
    ? state.selectedPeriods.filter(p => p !== num)
    : [...state.selectedPeriods, num].sort((a, b) => a - b);

  renderPeriodMultiMenu();
  updateAdvancedBadge();
  renderCourses();
}

// 點擊「上午 1-4 / 下午 5-8 / 晚上 9-14」快選：若該時段已全選則取消，否則加入
function togglePeriodPreset(presetArr) {
  if (!Array.isArray(state.selectedPeriods)) state.selectedPeriods = [];
  const allSelected = presetArr.every(p => state.selectedPeriods.includes(p));
  if (allSelected) {
    state.selectedPeriods = state.selectedPeriods.filter(p => !presetArr.includes(p));
  } else {
    state.selectedPeriods = [...new Set([...state.selectedPeriods, ...presetArr])].sort((a, b) => a - b);
  }
  renderPeriodMultiMenu();
  updateAdvancedBadge();
  renderCourses();
}

function clearPeriodFilter() {
  state.selectedPeriods = [];
  renderPeriodMultiMenu();
  updateAdvancedBadge();
  renderCourses();
}

// 點擊頁面空白處自動收合節次下拉選單
document.addEventListener('click', e => {
  if (!e.target.closest('#periodMultiWrap')) {
    const menu = document.getElementById('periodMultiMenu');
    if (menu) menu.classList.add('hidden');
  }
});

function selectDept(d) { state.selectedDept = d; renderFilterControls(); renderCourses(); }
function selectLang(l) { state.selectedLang = l; renderFilterControls(); renderCourses(); }
function updateSemesterFilter(v) { state.selectedSemester = v; renderCourses(); }
function updateDayFilter(v) { state.selectedDay = v; renderCourses(); }
function toggleOnlyAvailable(v) { state.onlyAvailable = v; renderCourses(); }

function switchViewMode(m) {
  state.viewMode = m;
  document.getElementById('viewGalleryBtn').className = m === 'gallery'
    ? 'flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium whitespace-nowrap transition-all bg-espresso dark:bg-antiqueGold text-white'
    : 'flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium whitespace-nowrap transition-all text-taupeMuted';
  document.getElementById('viewLedgerBtn').className = m === 'ledger'
    ? 'flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium whitespace-nowrap transition-all bg-espresso dark:bg-antiqueGold text-white'
    : 'flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium whitespace-nowrap transition-all text-taupeMuted';
  renderCourses();
}

function removeSingleFilter(type) {
  if (type.startsWith('selectedGrade:')) {
    const gCode = type.split(':')[1];
    state.selectedGrades = (state.selectedGrades || []).filter(g => g !== gCode);
    renderGradeFilterGroup();
    updateAdvancedBadge();
    renderCourses();
    return;
  }
  if (type.startsWith('selectedPeriod:')) {
    const pNum = Number(type.split(':')[1]);
    state.selectedPeriods = (Array.isArray(state.selectedPeriods) ? state.selectedPeriods : []).filter(p => p !== pNum);
    renderPeriodMultiMenu();
    updateAdvancedBadge();
    renderCourses();
    return;
  }
  switch (type) {
    case 'search':
      state.searchQuery = '';
      if (document.getElementById('searchInput')) document.getElementById('searchInput').value = '';
      if (document.getElementById('clearSearchBtn')) document.getElementById('clearSearchBtn').classList.add('hidden');
      break;
    case 'dept':
      state.selectedDept = '全部課程';
      renderFilterControls();
      break;
    case 'semester':
      state.selectedSemester = 'ALL';
      if (document.getElementById('semesterFilterSelect')) document.getElementById('semesterFilterSelect').value = 'ALL';
      break;
    case 'lang':
      state.selectedLang = '全部';
      renderFilterControls();
      break;
    case 'day':
      state.selectedDay = 'ALL';
      if (document.getElementById('dayFilterSelect')) document.getElementById('dayFilterSelect').value = 'ALL';
      break;
    case 'available':
      state.onlyAvailable = false;
      if (document.getElementById('onlyAvailableCheckbox')) document.getElementById('onlyAvailableCheckbox').checked = false;
      break;
    case 'selectedProgram':
      state.selectedProgram = 'ALL';
      if (document.getElementById('programFilterSelect')) document.getElementById('programFilterSelect').value = 'ALL';
      break;
    case 'selectedType':
      state.selectedType = 'ALL';
      if (document.getElementById('typeFilterSelect')) document.getElementById('typeFilterSelect').value = 'ALL';
      break;
    case 'selectedGrade':
      state.selectedGrades = [];
      renderGradeFilterGroup();
      break;
    case 'selectedCredits':
      state.selectedCredits = 'ALL';
      if (document.getElementById('creditsFilterSelect')) document.getElementById('creditsFilterSelect').value = 'ALL';
      break;
    case 'selectedPeriod':
      state.selectedPeriods = [];
      renderPeriodMultiMenu();
      break;
    case 'hideConflicts':
      state.hideConflicts = false;
      if (document.getElementById('hideConflictCheckbox')) document.getElementById('hideConflictCheckbox').checked = false;
      break;
  }
  updateAdvancedBadge();
  renderCourses();
}

function buildActiveFilterChipsHtml() {
  const chips = [];
  const dayNames = { '1': '週一', '2': '週二', '3': '週三', '4': '週四', '5': '週五', '6': '週六', '7': '週日' };
  const gradeNames = { '1': '一年級', '2': '二年級', '3': '三年級', '4': '四年級', '0': '跨年級' };

  if (state.searchQuery) chips.push({ key: 'search', label: `關鍵字：${state.searchQuery}` });
  if (state.selectedDept && state.selectedDept !== '全部課程') chips.push({ key: 'dept', label: `系所：${state.selectedDept}` });
  if (state.selectedSemester && state.selectedSemester !== 'ALL') chips.push({ key: 'semester', label: `學期：${state.selectedSemester}` });
  if (state.selectedLang && state.selectedLang !== '全部') chips.push({ key: 'lang', label: `語言：${state.selectedLang}` });
  if (state.selectedDay && state.selectedDay !== 'ALL') chips.push({ key: 'day', label: `星期：${dayNames[state.selectedDay] || state.selectedDay}` });
  if (state.onlyAvailable) chips.push({ key: 'available', label: '僅顯示尚有名額' });
  if (state.selectedProgram && state.selectedProgram !== 'ALL') chips.push({ key: 'selectedProgram', label: `學制：${state.selectedProgram}` });
  if (state.selectedType && state.selectedType !== 'ALL') chips.push({ key: 'selectedType', label: `課別：${state.selectedType}` });
  if (Array.isArray(state.selectedGrades) && state.selectedGrades.length > 0) {
    state.selectedGrades.forEach(g => {
      chips.push({ key: `selectedGrade:${g}`, label: `開課年級：${gradeNames[g] || g}` });
    });
  }
  if (state.selectedCredits && state.selectedCredits !== 'ALL') chips.push({ key: 'selectedCredits', label: `學分數：${state.selectedCredits} 學分` });
  if (Array.isArray(state.selectedPeriods) && state.selectedPeriods.length > 0) {
    state.selectedPeriods.forEach(p => {
      chips.push({ key: `selectedPeriod:${p}`, label: `上課節次：第 ${p} 節` });
    });
  }
  if (state.hideConflicts) chips.push({ key: 'hideConflicts', label: '排除與預選課表衝堂' });

  if (chips.length === 0) return '';

  return `
    <div class="mb-5 px-4 py-3 rounded-xl bg-champagneCream/70 dark:bg-darkCard border border-antiqueGold/35 flex flex-wrap items-center gap-2 text-xs">
      <span class="font-semibold text-espresso dark:text-champagneCream mr-1">目前套用條件：</span>
      ${chips.map(ch => `
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-darkSurface border border-antiqueGold/50 text-espresso dark:text-stone-200 font-medium">
          <span>${ch.label}</span>
          <button type="button" onclick="removeSingleFilter('${ch.key}')" class="text-taupeMuted hover:text-burgundyAlert font-bold leading-none" title="移除此條件">×</button>
        </span>
      `).join('')}
      <button type="button" onclick="resetAllFilters()" class="ml-auto text-antiqueGold hover:underline font-medium">
        全部清除
      </button>
    </div>
  `;
}

function resetAllFilters() {
  state.searchQuery = '';
  state.selectedDept = '全部課程';
  state.selectedLang = '全部';
  state.selectedSemester = 'ALL';
  state.selectedDay = 'ALL';
  state.onlyAvailable = false;
  state.selectedProgram = 'ALL';
  state.selectedType = 'ALL';
  state.selectedGrades = [];
  state.selectedCredits = 'ALL';
  state.selectedPeriods = [];
  state.hideConflicts = false;

  document.getElementById('searchInput').value = '';
  document.getElementById('semesterFilterSelect').value = 'ALL';
  document.getElementById('dayFilterSelect').value = 'ALL';
  document.getElementById('onlyAvailableCheckbox').checked = false;
  const progFilterEl = document.getElementById('programFilterSelect');
  if (progFilterEl) progFilterEl.value = 'ALL';
  document.getElementById('typeFilterSelect').value = 'ALL';
  renderGradeFilterGroup();
  document.getElementById('creditsFilterSelect').value = 'ALL';
  renderPeriodMultiMenu();
  document.getElementById('hideConflictCheckbox').checked = false;

  updateAdvancedBadge();
  renderFilterControls();
  renderCourses();
}

function toggleAdvancedFilters() {
  const panel = document.getElementById('advancedFilterPanel');
  const chevron = document.getElementById('advancedChevron');
  const isHidden = panel.classList.contains('hidden');
  panel.classList.toggle('hidden');
  if (chevron) {
    chevron.style.transform = isHidden ? 'rotate(180deg)' : 'rotate(0deg)';
  }
}

function updateAdvancedFilter(key, value) {
  state[key] = value;
  updateAdvancedBadge();
  renderCourses();
}

function updateAdvancedBadge() {
  let count = 0;
  if (state.selectedProgram && state.selectedProgram !== 'ALL') count++;
  if (state.selectedType && state.selectedType !== 'ALL') count++;
  if (Array.isArray(state.selectedGrades) && state.selectedGrades.length > 0) count++;
  if (state.selectedCredits && state.selectedCredits !== 'ALL') count++;
  if (Array.isArray(state.selectedPeriods) && state.selectedPeriods.length > 0) count++;
  if (state.hideConflicts) count++;

  const badge = document.getElementById('advancedFilterBadge');
  if (!badge) return;
  if (count > 0) {
    badge.textContent = count;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }
}

function getFilteredCourses() {
  const selectedProgram = state.selectedProgram || 'ALL';
  const selectedType = state.selectedType || 'ALL';
  const selectedGrades = Array.isArray(state.selectedGrades) ? state.selectedGrades : [];
  const selectedCredits = state.selectedCredits || 'ALL';
  const selectedPeriods = Array.isArray(state.selectedPeriods) ? state.selectedPeriods : [];
  const hideConflicts = Boolean(state.hideConflicts);

  const selectedCourses = hideConflicts
    ? state.selectedCourseIds.map(id => COURSES_DATA.find(item => item.id === id)).filter(Boolean)
    : [];

  return COURSES_DATA.filter(c => {
    const codeStr = String(c.code || '').trim();
    const rawDept = String(c.department || '').trim();
    const parsedDept = parseDeptAndProgram(rawDept);

    if (state.searchQuery) {
      const q = state.searchQuery.toLowerCase();
      const matchCode = codeStr.toLowerCase().includes(q);
      const matchTitle = (c.title || '').toLowerCase().includes(q);
      const matchTeacher = (c.instructor || '').toLowerCase().includes(q);
      if (!matchCode && !matchTitle && !matchTeacher) return false;
    }

    // 比對開課系所名稱與系所代碼前兩碼
    if (state.selectedDept !== '全部課程') {
      const targetDept = String(state.selectedDept).trim();
      const deptCodePrefix = DEPT_BASE_TO_CODE[targetDept];
      const matchDeptName = (parsedDept.baseDept === targetDept || rawDept === targetDept);
      const matchCodePrefix = deptCodePrefix ? codeStr.startsWith(deptCodePrefix) : false;
      if (!matchDeptName && !matchCodePrefix) {
        return false;
      }
    }

    if (selectedProgram !== 'ALL') {
      const matchProgText = selectedProgram === '國際生'
        ? parsedDept.program.includes('國際生')
        : parsedDept.program === selectedProgram;
      const matchProgCode = matchProgramByCode(codeStr, selectedProgram);
      if (!matchProgText && !matchProgCode) {
        return false;
      }
    }

    if (state.selectedLang !== '全部' && c.language !== state.selectedLang) return false;
    if (
      state.selectedSemester !== 'ALL' &&
      normalizeSemester(c.semester) !== normalizeSemester(state.selectedSemester)
    ) {
      return false;
    }
    if (state.selectedDay !== 'ALL' && !(c.schedule || []).some(s => s.day === Number(state.selectedDay))) return false;
    if (state.onlyAvailable && (c.status === 'cancelled' || c.enrolled >= c.capacity)) return false;

    if (selectedType !== 'ALL') {
      if (!(c.type || '').includes(selectedType)) return false;
    }

    if (selectedGrades.length > 0) {
      const courseGrade = getCourseGradeCode(c);
      if (!selectedGrades.includes(courseGrade)) return false;
    }

    if (selectedCredits !== 'ALL') {
      const cred = Number(c.credits || 0);
      if (selectedCredits === '3+') {
        if (cred < 3) return false;
      } else if (cred !== Number(selectedCredits)) {
        return false;
      }
    }

    if (selectedPeriods.length > 0) {
      const schedules = c.schedule || [];
      const matchPeriod = schedules.some(s => {
        if (state.selectedDay !== 'ALL' && Number(s.day) !== Number(state.selectedDay)) {
          return false;
        }
        const periods = Array.isArray(s.periods) ? s.periods.map(Number) : [Number(s.period)];
        return periods.some(p => selectedPeriods.includes(p));
      });
      if (!matchPeriod) return false;
    }

    if (hideConflicts && selectedCourses.length > 0) {
      if (state.selectedCourseIds.includes(c.id)) return false;
      const hasConflict = selectedCourses.some(existing => isScheduleOverlap(c.schedule, existing.schedule));
      if (hasConflict) return false;
    }

    return true;
  });
}

function loadMoreCourses() {
  visibleCourseLimit += 24;
  renderCourses(true);
}

function renderMyFavoritesView(container) {
  const favIds = state.favoriteCourseIds || [];
  const favCourses = favIds
    .map(id => COURSES_DATA.find(c => String(c.id) === String(id)))
    .filter(Boolean);

  const resultCounter = document.getElementById('resultCounter');
  resultCounter.textContent = '我的收藏共 ';
  const countStrong = document.createElement('strong');
  countStrong.className = 'font-garamond text-base font-bold';
  countStrong.textContent = favCourses.length;
  resultCounter.appendChild(countStrong);
  resultCounter.appendChild(document.createTextNode(' 門課程'));

  if (!state.currentUser) {
    container.innerHTML = DOMPurify.sanitize(`
      <div class="bg-white dark:bg-darkCard rounded-2xl border border-antiqueGold/40 p-10 text-center space-y-4 shadow-sm">
        <div class="w-12 h-12 rounded-full bg-champagneCream dark:bg-darkSurface border border-antiqueGold/40 mx-auto flex items-center justify-center text-antiqueGold">
          <i data-lucide="user-check" class="w-6 h-6"></i>
        </div>
        <h3 class="font-serif text-xl font-semibold">請先登入 ePortfolio 帳號</h3>
        <p class="text-xs sm:text-sm text-taupeMuted max-w-md mx-auto">
          登入後即可檢視與管理儲存在雲端資料庫的個人「我的收藏課程」清單。
        </p>
        <div class="pt-2 flex justify-center gap-3">
          <button onclick="openModal('loginModal'); if(typeof generateCaptcha==='function') generateCaptcha();" class="px-5 py-2.5 rounded-full bg-antiqueGold hover:bg-antiqueGoldDark text-white text-xs font-semibold transition-colors">
            立即登入帳號
          </button>
          <button onclick="switchCatalogueTab('all')" class="px-5 py-2.5 rounded-full border border-hairline dark:border-darkBorder hover:border-antiqueGold text-xs font-medium">
            返回瀏覽全部課程
          </button>
        </div>
      </div>
    `, { ADD_ATTR: ['onclick'] });
    if (window.lucide) lucide.createIcons({ root: container });
    return;
  }

  if (favCourses.length === 0) {
    container.innerHTML = DOMPurify.sanitize(`

      <div class="bg-white dark:bg-darkCard rounded-2xl border border-hairline dark:border-darkBorder p-10 text-center space-y-4 shadow-sm">
        <div class="w-12 h-12 rounded-full bg-champagneCream dark:bg-darkSurface border border-antiqueGold/40 mx-auto flex items-center justify-center text-antiqueGold">
          <i data-lucide="bookmark" class="w-6 h-6"></i>
        </div>
        <h3 class="font-serif text-xl font-semibold">尚未收藏任何課程</h3>
        <p class="text-xs sm:text-sm text-taupeMuted max-w-md mx-auto">
          在課程查詢結果中點擊「收藏課程」，即可在此集中檢視課程時間、授課教師與完整教學計畫。
        </p>
        <div class="pt-2">
          <button onclick="switchCatalogueTab('all')" class="px-5 py-2.5 rounded-full bg-antiqueGold hover:bg-antiqueGoldDark text-white text-xs font-semibold transition-colors">
            前往課程查詢列表
          </button>
        </div>
      </div>
    `, { ADD_ATTR: ['onclick'] });
    if (window.lucide) lucide.createIcons({ root: container });
    return;
  }

  container.innerHTML = DOMPurify.sanitize(`
    <div class="space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-champagneCream/70 dark:bg-darkCard border border-antiqueGold/30 text-xs">
        <div class="flex items-center gap-2">
          <i data-lucide="bookmark-check" class="w-4 h-4 text-antiqueGold"></i>
          <span>已為 <strong>${state.currentUser.name}</strong>（${state.currentUser.accountId}）載入 ${favCourses.length} 門收藏課程</span>
        </div>
        <button onclick="switchCatalogueTab('all')" class="text-antiqueGold hover:underline font-medium">
          ← 返回全部課程查詢
        </button>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        ${favCourses.map(c => {
          const isSelected = state.selectedCourseIds.includes(c.id);
          const remaining = c.capacity - c.enrolled;
          const isCancelled = c.status === 'cancelled';
          const objectives = Array.isArray(c.objectives) ? c.objectives : [];
          const weeklyPlan = Array.isArray(c.weeklyPlan) ? c.weeklyPlan : [];

          return `
            <article class="bg-white dark:bg-darkCard rounded-2xl border border-antiqueGold/45 p-6 shadow-sm flex flex-col justify-between space-y-5">
              <div class="space-y-4">
                <div class="flex items-start justify-between gap-3">
                  <div>
                    <div class="flex flex-wrap items-center gap-2 mb-1.5">
                      <span class="px-2.5 py-0.5 rounded bg-champagneCream dark:bg-darkSurface border border-antiqueGold/40 font-garamond font-bold text-xs text-antiqueGold">
                        ${c.semester} · ${c.code}
                      </span>
                      <span class="text-xs text-taupeMuted">${c.department} · ${c.type || '課程'} · ${getCourseGradeLabel(c)}</span>
                      <span class="font-garamond font-bold text-xs text-antiqueGold">${Number(c.credits || 0).toFixed(1)} 學分</span>
                    </div>
                    <h3 onclick="openCourseDetail('${c.id}')" class="cursor-pointer font-serif font-bold text-xl hover:text-antiqueGold transition-colors">
                      ${c.title}
                    </h3>
                    ${c.subtitle ? `<p class="font-garamond italic text-xs text-taupeMuted mt-0.5">${c.subtitle}</p>` : ''}
                  </div>
                  <button
                    onclick="toggleCourseFavorite('${c.id}', event)"
                    class="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-antiqueGold text-antiqueGold hover:bg-burgundyAlert hover:border-burgundyAlert hover:text-white text-xs font-medium transition-colors"
                    title="取消收藏此課程"
                  >
                    <i data-lucide="bookmark-minus" class="w-3.5 h-3.5"></i>
                    <span>取消收藏</span>
                  </button>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-champagneCream/60 dark:bg-darkSurface border border-hairline dark:border-darkBorder text-xs">
                  <div class="flex items-start gap-2.5">
                    <i data-lucide="clock" class="w-4 h-4 text-antiqueGold shrink-0 mt-0.5"></i>
                    <div>
                      <div class="text-[11px] text-taupeMuted">課程時間與地點</div>
                      <div class="font-semibold mt-0.5">${formatScheduleText(c.schedule) || '時間未定'}</div>
                      <div class="text-[11px] text-taupeMuted mt-0.5">${c.location || '教室未定'}</div>
                    </div>
                  </div>
                  <div class="flex items-start gap-2.5">
                    <i data-lucide="user" class="w-4 h-4 text-botanicalSage shrink-0 mt-0.5"></i>
                    <div>
                      <div class="text-[11px] text-taupeMuted">授課教師</div>
                      <div class="font-semibold mt-0.5">${c.instructor || '教師未定'}</div>
                      <div class="text-[11px] text-taupeMuted mt-0.5">${c.language || '中文授課'}</div>
                    </div>
                  </div>
                </div>

                <div class="space-y-2.5 text-xs border-t border-hairline dark:border-darkBorder pt-3.5">
                  <div class="flex items-center justify-between">
                    <span class="font-semibold text-espresso dark:text-champagneCream inline-flex items-center gap-1.5">
                      <i data-lucide="file-text" class="w-3.5 h-3.5 text-antiqueGold"></i>
                      教學計畫與課程大綱
                    </span>
                    <button onclick="openCourseDetail('${c.id}', event)" class="text-antiqueGold hover:underline font-medium">
                      查看完整大綱 ↗
                    </button>
                  </div>
                  <p class="text-taupeMuted leading-relaxed">${c.summary || '尚無課程中文摘要。'}</p>

                  ${objectives.length > 0 ? `
                    <div class="p-3 rounded-xl bg-estateIvory/80 dark:bg-darkBg border border-hairline dark:border-darkBorder space-y-1">
                      <div class="font-medium text-[11px] text-antiqueGold">核心教學目標</div>
                      <ul class="list-disc list-inside space-y-0.5 text-[11px] text-taupeMuted">
                        ${objectives.slice(0, 2).map(obj => `<li class="line-clamp-1">${obj}</li>`).join('')}
                      </ul>
                    </div>
                  ` : ''}

                  ${weeklyPlan.length > 0 ? `
                    <div class="p-3 rounded-xl bg-estateIvory/80 dark:bg-darkBg border border-hairline dark:border-darkBorder space-y-1">
                      <div class="font-medium text-[11px] text-botanicalSage">每週進度預覽（共 ${weeklyPlan.length} 單元）</div>
                      <div class="space-y-1 text-[11px] text-taupeMuted">
                        ${weeklyPlan.slice(0, 3).map(w => `
                          <div class="flex justify-between gap-2">
                            <span class="font-mono text-espresso dark:text-stone-300 shrink-0">${w.week || ''}</span>
                            <span class="truncate">${w.topic || ''}</span>
                          </div>
                        `).join('')}
                      </div>
                    </div>
                  ` : ''}
                </div>
              </div>

              <div class="pt-3 border-t border-hairline dark:border-darkBorder flex gap-2 text-xs">
                <button onclick="openCourseDetail('${c.id}', event)" class="px-4 py-2 rounded-lg border border-hairline dark:border-darkBorder hover:border-antiqueGold font-medium">
                  完整教學計畫與評價
                </button>
                <button
                  onclick="toggleCourseSelection('${c.id}', event)"
                  ${isCancelled || (remaining <= 0 && !isSelected) ? 'disabled' : ''}
                  class="flex-1 py-2 rounded-lg font-medium text-white ${isSelected ? 'bg-botanicalSage' : isCancelled || remaining <= 0 ? 'bg-taupeMuted/40 cursor-not-allowed' : 'bg-antiqueGold hover:bg-antiqueGoldDark'}"
                >
                  ${isSelected ? '✓ 已在預選課表（移出）' : isCancelled ? '已停開' : remaining <= 0 ? '名額已滿' : '+ 加入預選課表'}
                </button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    </div>
  `, { ADD_ATTR: ['onclick'] });

  if (window.lucide) lucide.createIcons({ root: container });
}

function renderCourses(keepLimit = false) {
  ensureFavoritesSynced();

  const container = document.getElementById('courseCatalogueContainer');
  if (!container) return;

  if (state.activeCatalogueTab === 'favorites') {
    renderMyFavoritesView(container);
    return;
  }

  if (!keepLimit) visibleCourseLimit = 24;

  const isTeacher = state.currentUser && state.currentUser.role === 'teacher';
  const fullList = getFilteredCourses();
  const list = fullList.slice(0, visibleCourseLimit);
  document.getElementById('resultCounter').innerHTML = `共收錄 <strong class="font-garamond text-base font-bold">${fullList.length}</strong> 門課程（目前顯示 ${list.length} 門）`;

  const activeChipsHtml = buildActiveFilterChipsHtml();

  if (state.viewMode === 'gallery') {
    container.innerHTML = activeChipsHtml + `<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">${list.map(c => {
      const isSelected = state.selectedCourseIds.includes(c.id);
      const isFavorited = (state.favoriteCourseIds || []).includes(String(c.id));
      const remaining = c.capacity - c.enrolled;
      const isCancelled = c.status === 'cancelled';
      const avgScore = c.reviews.length ? (c.reviews.reduce((s, r) => s + r.rating, 0) / c.reviews.length).toFixed(1) : 'NEW';
      const gradeLabel = getCourseGradeLabel(c);
      const progLabel = parseDeptAndProgram(c.department).program;
      return `
        <article onclick="openCourseDetail('${c.id}')" class="cursor-pointer bg-white dark:bg-darkCard rounded-2xl border ${isSelected ? 'border-botanicalSage' : 'border-antiqueGold/35'} overflow-hidden flex flex-col justify-between shadow-sm hover:border-antiqueGold transition-colors group">
          <div>
            <div class="relative h-36 overflow-hidden bg-gradient-to-br from-[#D8C8AE] to-[#A68A5B]">
              <img src="${c.image || ''}" alt="${c.title}" loading="lazy" onerror="this.style.display='none'" class="w-full h-full object-cover" />
              <div class="absolute inset-0 bg-gradient-to-t from-espresso/65 via-espresso/15 to-transparent"></div>
              <div class="absolute top-3 left-3.5 flex items-center gap-1.5">
                <span class="px-2.5 py-0.5 rounded bg-estateIvory/95 dark:bg-espresso/90 border border-antiqueGold/50 font-garamond font-bold text-xs text-espresso dark:text-champagneCream">${c.semester} · ${c.code}</span>
              </div>
              <div class="absolute top-3 right-3.5">
                <span class="px-2.5 py-0.5 rounded-full text-[11px] font-medium ${isCancelled ? 'bg-burgundyAlert text-white' : 'bg-botanicalSage text-white'}">
                  ${isCancelled ? '已停開' : `★ ${avgScore} (${c.reviews.length})`}
                </span>
              </div>
              <div class="absolute bottom-2.5 left-4 right-4 flex justify-between text-[11px] text-estateIvory">
                <span>${c.department}</span>
                <span class="font-garamond italic text-antiqueGoldLight">${c.language}</span>
              </div>
            </div>
            <div class="p-6 pb-4 space-y-3">
              <div>
                <h3 class="font-serif font-semibold text-lg group-hover:text-antiqueGold transition-colors">${c.title}</h3>
                <p class="font-garamond italic text-xs text-taupeMuted mt-0.5">${c.subtitle || ''}</p>
              </div>
              <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
                ${progLabel ? `<span class="px-2 py-0.5 rounded bg-champagneCream dark:bg-darkSurface border border-antiqueGold/40 text-antiqueGold font-medium">${progLabel}</span>` : ''}
                <span class="px-2 py-0.5 rounded bg-champagneCream dark:bg-darkSurface border border-hairline dark:border-darkBorder font-medium">${c.type || '選修'}</span>
                <span class="px-2 py-0.5 rounded bg-champagneCream dark:bg-darkSurface border border-hairline dark:border-darkBorder text-taupeMuted">${gradeLabel}</span>
                <span class="px-2 py-0.5 rounded bg-champagneCream dark:bg-darkSurface border border-hairline dark:border-darkBorder text-taupeMuted">${c.language || '中文授課'}</span>
              </div>
              <div class="flex items-center justify-between py-2 px-3 rounded-xl bg-champagneCream/70 dark:bg-darkSurface border border-hairline dark:border-darkBorder text-xs">
                <span class="font-medium">${c.instructor}</span>
                <span class="font-garamond font-bold text-base text-antiqueGold">${c.credits.toFixed(1)} 學分</span>
              </div>
              <p class="text-xs text-taupeMuted line-clamp-2 font-light">${c.summary}</p>
            </div>
          </div>
          <div class="px-6 pb-6 pt-2 space-y-3 text-xs">
            <div class="pt-3 border-t border-hairline dark:border-darkBorder flex justify-between">
              <span class="font-medium">${formatScheduleText(c.schedule)}</span>
              <span class="text-taupeMuted">${c.location}</span>
            </div>
            <div class="flex justify-between text-[11px] text-taupeMuted">
              <span>已登記 ${c.enrolled} / ${c.capacity} 席</span>
              <span>餘額 ${Math.max(0, remaining)} 席</span>
            </div>
            <div class="flex gap-2 relative z-10">
              ${!isTeacher ? `
                <button
                  onclick="toggleCourseFavorite('${c.id}', event)"
                  class="px-3 py-2 rounded-lg border font-medium inline-flex items-center gap-1 transition-colors ${
                    isFavorited
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-antiqueGold text-antiqueGold'
                      : 'border-hairline dark:border-darkBorder hover:border-antiqueGold text-espresso dark:text-stone-200'
                  }"
                  title="${isFavorited ? '取消收藏' : '收藏課程'}"
                >
                  <i data-lucide="${isFavorited ? 'bookmark-check' : 'bookmark'}" class="w-3.5 h-3.5 text-antiqueGold"></i>
                  <span>${isFavorited ? '已收藏' : '收藏課程'}</span>
                </button>
              ` : ''}
              <button onclick="openCourseDetail('${c.id}', event)" class="${isTeacher ? 'flex-1' : ''} px-3 py-2 rounded-lg border border-hairline dark:border-darkBorder hover:border-antiqueGold font-medium">
                ${isTeacher ? '查看課程大綱' : '大綱'}
              </button>
              ${!isTeacher ? `
                <button onclick="toggleCourseSelection('${c.id}', event)" ${isCancelled || (remaining <= 0 && !isSelected) ? 'disabled' : ''} class="flex-1 py-2 rounded-lg font-medium text-white ${isSelected ? 'bg-botanicalSage' : isCancelled || remaining <= 0 ? 'bg-taupeMuted/40 cursor-not-allowed' : 'bg-antiqueGold hover:bg-antiqueGoldDark'}">
                  ${isSelected ? '✓ 已在課表' : isCancelled ? '已停開' : remaining <= 0 ? '已滿' : '+ 預選'}
                </button>
              ` : ''}
            </div>
          </div>
        </article>
      `;
    }).join('')}</div>`;
  } else {
    const mobileLedgerHtml = `
      <div class="md:hidden divide-y divide-hairline dark:divide-darkBorder bg-white dark:bg-darkCard rounded-2xl border border-hairline dark:border-darkBorder shadow-sm overflow-hidden">
        ${list.map(c => {
          const isSelected = state.selectedCourseIds.includes(c.id);
          const isFavorited = (state.favoriteCourseIds || []).includes(String(c.id));
          const avgScore = c.reviews.length ? (c.reviews.reduce((s, r) => s + r.rating, 0) / c.reviews.length).toFixed(1) : '-';
          const gradeLabel = getCourseGradeLabel(c);
          const parsedDept = parseDeptAndProgram(c.department);
          const progLabel = parsedDept.program;
          return `
            <div onclick="openCourseDetail('${c.id}')" class="p-4 space-y-2.5 active:bg-champagneCream/40 dark:active:bg-darkSurface/60 cursor-pointer">
              <div class="flex items-center justify-between gap-2 text-[11px]">
                <span class="font-mono text-antiqueGold font-semibold">${c.semester} · ${c.code}</span>
                <span class="font-garamond font-bold text-espresso dark:text-champagneCream shrink-0">${c.credits.toFixed(1)} 學分 · ★ ${avgScore}</span>
              </div>

              <div>
                <div class="font-serif font-bold text-base text-espresso dark:text-champagneCream leading-snug">${c.title}</div>
                <div class="text-[11px] text-taupeMuted mt-0.5">${parsedDept.baseDept || c.department} · ${c.instructor || '教師未定'}</div>
              </div>

              <div class="flex flex-wrap items-center gap-1 text-[11px]">
                ${progLabel ? `<span class="px-2 py-0.5 rounded bg-champagneCream dark:bg-darkSurface border border-antiqueGold/40 text-antiqueGold font-medium">${progLabel}</span>` : ''}
                <span class="px-2 py-0.5 rounded bg-champagneCream dark:bg-darkSurface border border-hairline dark:border-darkBorder font-medium">${c.type || '選修'}</span>
                <span class="px-2 py-0.5 rounded bg-champagneCream dark:bg-darkSurface border border-hairline dark:border-darkBorder text-taupeMuted">${gradeLabel}</span>
                <span class="px-2 py-0.5 rounded bg-champagneCream dark:bg-darkSurface border border-hairline dark:border-darkBorder text-taupeMuted">${c.language || '中文授課'}</span>
              </div>

              <div class="pt-2 border-t border-hairline/70 dark:border-darkBorder/70 flex items-center justify-between gap-2 text-xs">
                <div class="text-[11px] text-taupeMuted truncate">
                  ${formatScheduleText(c.schedule) || '時間未定'} ${c.location ? `· ${c.location}` : ''}
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  ${!isTeacher ? `
                    <button onclick="toggleCourseFavorite('${c.id}', event)" class="px-2.5 py-1 rounded-lg border text-[11px] ${isFavorited ? 'border-antiqueGold bg-amber-50 dark:bg-amber-950/40 text-antiqueGold font-semibold' : 'border-hairline dark:border-darkBorder'}">
                      ${isFavorited ? '★ 已收藏' : '☆ 收藏'}
                    </button>
                    <button onclick="toggleCourseSelection('${c.id}', event)" class="px-3 py-1 rounded-lg bg-antiqueGold text-white text-[11px] font-medium">
                      ${isSelected ? '✓ 已選' : '+ 加入'}
                    </button>
                  ` : `
                    <span class="px-2.5 py-1 rounded-lg bg-champagneCream/70 dark:bg-darkSurface text-taupeMuted text-[11px]">僅供查詢</span>
                  `}
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    const desktopLedgerHtml = `
      <div class="hidden md:block bg-white dark:bg-darkCard rounded-2xl border border-hairline dark:border-darkBorder overflow-x-auto shadow-sm">
        <table class="w-full text-left text-xs">
          <thead class="bg-champagneCream/80 dark:bg-darkSurface border-b border-hairline dark:border-darkBorder text-taupeMuted">
            <tr>
              <th class="py-3 pl-4 pr-2 w-28 whitespace-nowrap">學期 / 代碼</th>
              <th class="py-3 px-3 min-w-[210px]">課程名稱</th>
              <th class="py-3 px-3 min-w-[170px]">學制 / 課別 / 年級 / 語言</th>
              <th class="py-3 px-3 whitespace-nowrap">教師</th>
              <th class="py-3 px-3 min-w-[140px]">時段與教室</th>
              <th class="py-3 px-2.5 text-center whitespace-nowrap">學分</th>
              <th class="py-3 px-2.5 text-center whitespace-nowrap">評分</th>
              <th class="py-3 pl-2.5 pr-4 text-right whitespace-nowrap">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-hairline dark:divide-darkBorder">
            ${list.map(c => {
              const isSelected = state.selectedCourseIds.includes(c.id);
              const isFavorited = (state.favoriteCourseIds || []).includes(String(c.id));
              const avgScore = c.reviews.length ? (c.reviews.reduce((s, r) => s + r.rating, 0) / c.reviews.length).toFixed(1) : '-';
              const gradeLabel = getCourseGradeLabel(c);
              const parsedDept = parseDeptAndProgram(c.department);
              const progLabel = parsedDept.program;
              return `
                <tr onclick="openCourseDetail('${c.id}')" class="cursor-pointer hover:bg-champagneCream/40 dark:hover:bg-darkSurface/60 align-middle">
                  <td class="py-3 pl-4 pr-2 w-28 whitespace-nowrap">
                    <div class="font-garamond font-bold text-xs text-antiqueGold leading-tight">${c.semester}</div>
                    <div class="font-mono text-[11px] text-taupeMuted tracking-tight mt-0.5">${c.code}</div>
                  </td>
                  <td class="py-3 px-3 min-w-[210px]">
                    <div class="font-serif font-semibold text-sm text-espresso dark:text-champagneCream leading-snug">${c.title}</div>
                    <div class="text-[11px] text-taupeMuted mt-0.5">${parsedDept.baseDept || c.department}</div>
                  </td>
                  <td class="py-3 px-3 min-w-[170px]">
                    <div class="flex flex-wrap items-center gap-1 text-[11px]">
                      ${progLabel ? `<span class="px-2 py-0.5 rounded bg-champagneCream dark:bg-darkSurface border border-antiqueGold/40 text-antiqueGold font-medium whitespace-nowrap">${progLabel}</span>` : ''}
                      <span class="px-2 py-0.5 rounded bg-champagneCream dark:bg-darkSurface border border-hairline dark:border-darkBorder font-medium whitespace-nowrap">${c.type || '選修'}</span>
                      <span class="px-2 py-0.5 rounded bg-champagneCream dark:bg-darkSurface border border-hairline dark:border-darkBorder text-taupeMuted whitespace-nowrap">${gradeLabel}</span>
                      <span class="px-2 py-0.5 rounded bg-champagneCream dark:bg-darkSurface border border-hairline dark:border-darkBorder text-taupeMuted whitespace-nowrap">${c.language || '中文授課'}</span>
                    </div>
                  </td>
                  <td class="py-3 px-3 whitespace-nowrap">${c.instructor}</td>
                  <td class="py-3 px-3 min-w-[140px]">
                    <div class="font-medium">${formatScheduleText(c.schedule) || '時間未定'}</div>
                    <div class="text-[11px] text-taupeMuted mt-0.5">${c.location || ''}</div>
                  </td>
                  <td class="py-3 px-2.5 text-center font-bold whitespace-nowrap">${c.credits.toFixed(1)}</td>
                  <td class="py-3 px-2.5 text-center whitespace-nowrap">★ ${avgScore}</td>
                  <td class="py-3 pl-2.5 pr-4 text-right whitespace-nowrap space-x-1.5">
                    ${!isTeacher ? `
                      <button onclick="toggleCourseFavorite('${c.id}', event)" class="px-2.5 py-1.5 rounded-lg border ${isFavorited ? 'border-antiqueGold bg-amber-50 dark:bg-amber-950/40 text-antiqueGold font-semibold' : 'border-hairline dark:border-darkBorder hover:border-antiqueGold'}">
                        ${isFavorited ? '★ 已收藏' : '☆ 收藏'}
                      </button>
                      <button onclick="toggleCourseSelection('${c.id}', event)" class="px-3 py-1.5 rounded-lg bg-antiqueGold text-white font-medium">${isSelected ? '✓ 已選' : '+ 加入'}</button>
                    ` : `
                      <span class="px-3 py-1.5 rounded-lg bg-champagneCream/70 dark:bg-darkSurface text-taupeMuted text-xs">僅供查詢</span>
                    `}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;

    container.innerHTML = activeChipsHtml + mobileLedgerHtml + desktopLedgerHtml;
  }

  if (fullList.length > list.length) {
    container.innerHTML += `
      <div class="pt-6 text-center">
        <button type="button" onclick="loadMoreCourses()" class="px-6 py-2.5 rounded-full border border-antiqueGold text-antiqueGold hover:bg-antiqueGold hover:text-white text-xs font-semibold transition-colors">
          載入更多課程（尚有 ${fullList.length - list.length} 門）
        </button>
      </div>
    `;
  }

  if (window.lucide) lucide.createIcons({ root: container });
}

function exportCourses(format) {
  const list = state.activeCatalogueTab === 'favorites'
    ? (state.favoriteCourseIds || []).map(id => COURSES_DATA.find(c => String(c.id) === String(id))).filter(Boolean)
    : getFilteredCourses();
  const rows = list.map(c => ({
    '學期': c.semester, '系所': c.department, '課程代碼': c.code, '課程名稱': c.title,
    '課別': c.type, '年級': getCourseGradeLabel(c), '語言': c.language,
    '學分': c.credits, '教師': c.instructor, '節次': formatScheduleText(c.schedule), '教室': c.location
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, state.activeCatalogueTab === 'favorites' ? '我的收藏課程' : '課程查詢結果');

  if (format === 'csv') {
    const csv = '\uFEFF' + XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = state.activeCatalogueTab === 'favorites' ? 'NTUNHS_Favorites.csv' : 'NTUNHS_Courses.csv';
    a.click();
  } else {
    XLSX.writeFile(wb, state.activeCatalogueTab === 'favorites' ? 'NTUNHS_Favorites.xlsx' : 'NTUNHS_Courses.xlsx');
  }
  showToast(`已匯出 ${list.length} 筆課程為 .${format.toUpperCase()}`, 'success');
}
