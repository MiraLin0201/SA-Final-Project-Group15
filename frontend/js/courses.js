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

function renderFilterControls() {
  const otherDepts = [...new Set(COURSES_DATA.map(c => c.department))]
    .filter(d => d !== '全部課程')
    .sort((a, b) => a.localeCompare(b, 'zh-Hant'));
  const depts = ['全部課程', ...otherDepts];

  const deptSelect = document.getElementById('deptFilterSelect');
  if (deptSelect) {
    deptSelect.innerHTML = depts.map(d =>
      `<option value="${d}" ${state.selectedDept === d ? 'selected' : ''}>${d === '全部課程' ? '全部系所 (全校)' : d}</option>`
    ).join('');
  }

  const dbSemesters = [...new Set(COURSES_DATA.map(c => c.semester))].sort().reverse();
  const semSelect = document.getElementById('semesterFilterSelect');
  if (semSelect && dbSemesters.length > 0) {
    semSelect.innerHTML = `<option value="ALL">全部學期</option>` + dbSemesters.map(s =>
      `<option value="${s}" ${state.selectedSemester === s ? 'selected' : ''}>${s} 學期</option>`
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
}

function selectDept(d) { state.selectedDept = d; renderFilterControls(); renderCourses(); }
function selectLang(l) { state.selectedLang = l; renderFilterControls(); renderCourses(); }
function updateSemesterFilter(v) { state.selectedSemester = v; renderCourses(); }
function updateDayFilter(v) { state.selectedDay = v; renderCourses(); }
function toggleOnlyAvailable(v) { state.onlyAvailable = v; renderCourses(); }

function switchViewMode(m) {
  state.viewMode = m;
  document.getElementById('viewGalleryBtn').className = m === 'gallery'
    ? 'flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-espresso dark:bg-antiqueGold text-white'
    : 'flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium text-taupeMuted';
  document.getElementById('viewLedgerBtn').className = m === 'ledger'
    ? 'flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-espresso dark:bg-antiqueGold text-white'
    : 'flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium text-taupeMuted';
  renderCourses();
}

function resetAllFilters() {
  state.searchQuery = '';
  state.selectedDept = '全部課程';
  state.selectedLang = '全部';
  state.selectedSemester = 'ALL';
  state.selectedDay = 'ALL';
  state.onlyAvailable = false;
  state.selectedType = 'ALL';
  state.selectedGrade = 'ALL';
  state.selectedCredits = 'ALL';
  state.selectedPeriod = 'ALL';
  state.hideConflicts = false;

  document.getElementById('searchInput').value = '';
  document.getElementById('semesterFilterSelect').value = 'ALL';
  document.getElementById('dayFilterSelect').value = 'ALL';
  document.getElementById('onlyAvailableCheckbox').checked = false;
  document.getElementById('typeFilterSelect').value = 'ALL';
  const gradeFilterEl = document.getElementById('gradeFilterSelect');
  if (gradeFilterEl) gradeFilterEl.value = 'ALL';
  document.getElementById('creditsFilterSelect').value = 'ALL';
  document.getElementById('periodFilterSelect').value = 'ALL';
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
  if (state.selectedType && state.selectedType !== 'ALL') count++;
  if (state.selectedGrade && state.selectedGrade !== 'ALL') count++;
  if (state.selectedCredits && state.selectedCredits !== 'ALL') count++;
  if (state.selectedPeriod && state.selectedPeriod !== 'ALL') count++;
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
  const selectedType = state.selectedType || 'ALL';
  const selectedGrade = state.selectedGrade || 'ALL';
  const selectedCredits = state.selectedCredits || 'ALL';
  const selectedPeriod = state.selectedPeriod || 'ALL';
  const hideConflicts = Boolean(state.hideConflicts);

  const selectedCourses = hideConflicts
    ? state.selectedCourseIds.map(id => COURSES_DATA.find(item => item.id === id)).filter(Boolean)
    : [];

  return COURSES_DATA.filter(c => {
    if (state.searchQuery) {
      const q = state.searchQuery.toLowerCase();
      const matchCode = (c.code || '').toLowerCase().includes(q);
      const matchTitle = (c.title || '').toLowerCase().includes(q);
      const matchTeacher = (c.instructor || '').toLowerCase().includes(q);
      if (!matchCode && !matchTitle && !matchTeacher) return false;
    }

    if (state.selectedDept !== '全部課程' && c.department !== state.selectedDept) return false;
    if (state.selectedLang !== '全部' && c.language !== state.selectedLang) return false;
    if (state.selectedSemester !== 'ALL' && c.semester !== state.selectedSemester) return false;
    if (state.selectedDay !== 'ALL' && !(c.schedule || []).some(s => s.day === Number(state.selectedDay))) return false;
    if (state.onlyAvailable && (c.status === 'cancelled' || c.enrolled >= c.capacity)) return false;

    if (selectedType !== 'ALL') {
      if (!(c.type || '').includes(selectedType)) return false;
    }

    if (selectedGrade !== 'ALL') {
      const codeStr = String(c.code || '').trim();
      const courseGrade = c.grade ? String(c.grade) : (codeStr.length >= 9 ? codeStr[8] : '0');
      if (courseGrade !== selectedGrade) return false;
    }

    if (selectedCredits !== 'ALL') {
      const cred = Number(c.credits || 0);
      if (selectedCredits === '3+') {
        if (cred < 3) return false;
      } else if (cred !== Number(selectedCredits)) {
        return false;
      }
    }

    if (selectedPeriod !== 'ALL') {
      const targetPeriod = Number(selectedPeriod);
      const schedules = c.schedule || [];
      const matchPeriod = schedules.some(s => {
        if (state.selectedDay !== 'ALL' && Number(s.day) !== Number(state.selectedDay)) {
          return false;
        }
        const periods = Array.isArray(s.periods) ? s.periods.map(Number) : [Number(s.period)];
        return periods.includes(targetPeriod);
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

function renderCourses() {
  const container = document.getElementById('courseCatalogueContainer');
  if (!container) return;
  const list = getFilteredCourses();
  document.getElementById('resultCounter').innerHTML = `共收錄 <strong class="font-garamond text-base font-bold">${list.length}</strong> 門課程`;

  if (state.viewMode === 'gallery') {
    container.innerHTML = `<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">${list.map(c => {
      const isSelected = state.selectedCourseIds.includes(c.id);
      const remaining = c.capacity - c.enrolled;
      const isCancelled = c.status === 'cancelled';
      const avgScore = c.reviews.length ? (c.reviews.reduce((s, r) => s + r.rating, 0) / c.reviews.length).toFixed(1) : 'NEW';
      return `
        <article onclick="openCourseDetail('${c.id}')" class="estate-double-frame cursor-pointer bg-white dark:bg-darkCard rounded-2xl border ${isSelected ? 'border-botanicalSage' : 'border-antiqueGold/35'} overflow-hidden flex flex-col justify-between shadow-estate group">
          <div>
            <div class="relative h-40 overflow-hidden bg-gradient-to-br from-[#D8C8AE] to-[#A68A5B]">
              <img src="${c.image || ''}" alt="${c.title}" onerror="this.style.display='none'" class="estate-img-zoom w-full h-full object-cover" />
              <div class="absolute inset-0 bg-gradient-to-t from-espresso/65 via-espresso/15 to-transparent"></div>
              <div class="absolute top-3 left-3.5 flex items-center gap-1.5">
                <span class="px-2.5 py-0.5 rounded bg-estateIvory/95 border border-antiqueGold/50 font-garamond font-bold text-xs text-espresso">${c.semester} · ${c.code}</span>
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
              <button onclick="openCourseDetail('${c.id}', event)" class="px-3.5 py-2 rounded-lg border border-hairline dark:border-darkBorder hover:border-antiqueGold font-medium">大綱與評價</button>
              <button onclick="toggleCourseSelection('${c.id}', event)" ${isCancelled || (remaining <= 0 && !isSelected) ? 'disabled' : ''} class="flex-1 py-2 rounded-lg font-medium text-white ${isSelected ? 'bg-botanicalSage' : isCancelled || remaining <= 0 ? 'bg-taupeMuted/40 cursor-not-allowed' : 'bg-antiqueGold hover:bg-antiqueGoldDark'}">
                ${isSelected ? '✓ 已在課表（移出）' : isCancelled ? '已停開' : remaining <= 0 ? '名額已滿' : '+ 加入預選'}
              </button>
            </div>
          </div>
        </article>
      `;
    }).join('')}</div>`;
  } else {
    container.innerHTML = `
      <div class="bg-white dark:bg-darkCard rounded-2xl border border-hairline dark:border-darkBorder overflow-x-auto shadow-estate">
        <table class="w-full text-left text-xs">
          <thead class="bg-champagneCream/80 dark:bg-darkSurface border-b border-hairline dark:border-darkBorder text-taupeMuted">
            <tr><th class="p-3.5">學期/代碼</th><th class="p-3.5">課程名稱</th><th class="p-3.5">教師</th><th class="p-3.5">時段與教室</th><th class="p-3.5">學分</th><th class="p-3.5">評分</th><th class="p-3.5 text-right">操作</th></tr>
          </thead>
          <tbody class="divide-y divide-hairline dark:divide-darkBorder">
            ${list.map(c => {
              const isSelected = state.selectedCourseIds.includes(c.id);
              const avgScore = c.reviews.length ? (c.reviews.reduce((s, r) => s + r.rating, 0) / c.reviews.length).toFixed(1) : '-';
              return `
                <tr onclick="openCourseDetail('${c.id}')" class="cursor-pointer hover:bg-champagneCream/40 dark:hover:bg-darkSurface/60">
                  <td class="p-3.5 font-mono font-bold text-antiqueGold">${c.semester} · ${c.code}</td>
                  <td class="p-3.5 font-serif font-semibold text-sm">${c.title}</td>
                  <td class="p-3.5">${c.instructor}</td>
                  <td class="p-3.5">${formatScheduleText(c.schedule)} · ${c.location}</td>
                  <td class="p-3.5 font-bold">${c.credits.toFixed(1)}</td>
                  <td class="p-3.5">★ ${avgScore}</td>
                  <td class="p-3.5 text-right">
                    <button onclick="toggleCourseSelection('${c.id}', event)" class="px-3.5 py-1.5 rounded-lg bg-antiqueGold text-white">${isSelected ? '✓ 已選' : '+ 加入'}</button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }
  if (window.lucide) lucide.createIcons();
}

function exportCourses(format) {
  const list = getFilteredCourses();
  const rows = list.map(c => ({
    '學期': c.semester, '系所': c.department, '課程代碼': c.code, '課程名稱': c.title,
    '學分': c.credits, '教師': c.instructor, '節次': formatScheduleText(c.schedule), '教室': c.location
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '課程查詢結果');

  if (format === 'csv') {
    const csv = '\uFEFF' + XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'NTUNHS_Courses.csv';
    a.click();
  } else {
    XLSX.writeFile(wb, 'NTUNHS_Courses.xlsx');
  }
  showToast(`已匯出 ${list.length} 筆課程為 .${format.toUpperCase()}`, 'success');
}
let visibleCourseLimit = 24;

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

function renderFilterControls() {
  const otherDepts = [...new Set(COURSES_DATA.map(c => c.department))]
    .filter(d => d !== '全部課程')
    .sort((a, b) => a.localeCompare(b, 'zh-Hant'));
  const depts = ['全部課程', ...otherDepts];

  const deptSelect = document.getElementById('deptFilterSelect');
  if (deptSelect) {
    deptSelect.innerHTML = depts.map(d =>
      `<option value="${d}" ${state.selectedDept === d ? 'selected' : ''}>${d === '全部課程' ? '全部系所 (全校)' : d}</option>`
    ).join('');
  }

  const dbSemesters = [...new Set(COURSES_DATA.map(c => c.semester))].sort().reverse();
  const semSelect = document.getElementById('semesterFilterSelect');
  if (semSelect && dbSemesters.length > 0) {
    semSelect.innerHTML = `<option value="ALL">全部學期</option>` + dbSemesters.map(s =>
      `<option value="${s}" ${state.selectedSemester === s ? 'selected' : ''}>${s} 學期</option>`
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
}

function selectDept(d) { state.selectedDept = d; renderFilterControls(); renderCourses(); }
function selectLang(l) { state.selectedLang = l; renderFilterControls(); renderCourses(); }
function updateSemesterFilter(v) { state.selectedSemester = v; renderCourses(); }
function updateDayFilter(v) { state.selectedDay = v; renderCourses(); }
function toggleOnlyAvailable(v) { state.onlyAvailable = v; renderCourses(); }

function switchViewMode(m) {
  state.viewMode = m;
  document.getElementById('viewGalleryBtn').className = m === 'gallery'
    ? 'flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-espresso dark:bg-antiqueGold text-white'
    : 'flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium text-taupeMuted';
  document.getElementById('viewLedgerBtn').className = m === 'ledger'
    ? 'flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-espresso dark:bg-antiqueGold text-white'
    : 'flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium text-taupeMuted';
  renderCourses();
}

function resetAllFilters() {
  state.searchQuery = '';
  state.selectedDept = '全部課程';
  state.selectedLang = '全部';
  state.selectedSemester = 'ALL';
  state.selectedDay = 'ALL';
  state.onlyAvailable = false;
  state.selectedType = 'ALL';
  state.selectedGrade = 'ALL';
  state.selectedCredits = 'ALL';
  state.selectedPeriod = 'ALL';
  state.hideConflicts = false;

  document.getElementById('searchInput').value = '';
  document.getElementById('semesterFilterSelect').value = 'ALL';
  document.getElementById('dayFilterSelect').value = 'ALL';
  document.getElementById('onlyAvailableCheckbox').checked = false;
  document.getElementById('typeFilterSelect').value = 'ALL';
  const gradeFilterEl = document.getElementById('gradeFilterSelect');
  if (gradeFilterEl) gradeFilterEl.value = 'ALL';
  document.getElementById('creditsFilterSelect').value = 'ALL';
  document.getElementById('periodFilterSelect').value = 'ALL';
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
  if (state.selectedType && state.selectedType !== 'ALL') count++;
  if (state.selectedGrade && state.selectedGrade !== 'ALL') count++;
  if (state.selectedCredits && state.selectedCredits !== 'ALL') count++;
  if (state.selectedPeriod && state.selectedPeriod !== 'ALL') count++;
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
  const selectedType = state.selectedType || 'ALL';
  const selectedGrade = state.selectedGrade || 'ALL';
  const selectedCredits = state.selectedCredits || 'ALL';
  const selectedPeriod = state.selectedPeriod || 'ALL';
  const hideConflicts = Boolean(state.hideConflicts);

  const selectedCourses = hideConflicts
    ? state.selectedCourseIds.map(id => COURSES_DATA.find(item => item.id === id)).filter(Boolean)
    : [];

  return COURSES_DATA.filter(c => {
    if (state.searchQuery) {
      const q = state.searchQuery.toLowerCase();
      const matchCode = (c.code || '').toLowerCase().includes(q);
      const matchTitle = (c.title || '').toLowerCase().includes(q);
      const matchTeacher = (c.instructor || '').toLowerCase().includes(q);
      if (!matchCode && !matchTitle && !matchTeacher) return false;
    }

    if (state.selectedDept !== '全部課程' && c.department !== state.selectedDept) return false;
    if (state.selectedLang !== '全部' && c.language !== state.selectedLang) return false;
    if (state.selectedSemester !== 'ALL' && c.semester !== state.selectedSemester) return false;
    if (state.selectedDay !== 'ALL' && !(c.schedule || []).some(s => s.day === Number(state.selectedDay))) return false;
    if (state.onlyAvailable && (c.status === 'cancelled' || c.enrolled >= c.capacity)) return false;

    if (selectedType !== 'ALL') {
      if (!(c.type || '').includes(selectedType)) return false;
    }

    if (selectedGrade !== 'ALL') {
      const codeStr = String(c.code || '').trim();
      const courseGrade = c.grade ? String(c.grade) : (codeStr.length >= 9 ? codeStr[8] : '0');
      if (courseGrade !== selectedGrade) return false;
    }

    if (selectedCredits !== 'ALL') {
      const cred = Number(c.credits || 0);
      if (selectedCredits === '3+') {
        if (cred < 3) return false;
      } else if (cred !== Number(selectedCredits)) {
        return false;
      }
    }

    if (selectedPeriod !== 'ALL') {
      const targetPeriod = Number(selectedPeriod);
      const schedules = c.schedule || [];
      const matchPeriod = schedules.some(s => {
        if (state.selectedDay !== 'ALL' && Number(s.day) !== Number(state.selectedDay)) {
          return false;
        }
        const periods = Array.isArray(s.periods) ? s.periods.map(Number) : [Number(s.period)];
        return periods.includes(targetPeriod);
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

function renderCourses(keepLimit = false) {
  const container = document.getElementById('courseCatalogueContainer');
  if (!container) return;
  if (!keepLimit) visibleCourseLimit = 24;

  const fullList = getFilteredCourses();
  const list = fullList.slice(0, visibleCourseLimit);
  document.getElementById('resultCounter').innerHTML = `共收錄 <strong class="font-garamond text-base font-bold">${fullList.length}</strong> 門課程（目前顯示 ${list.length} 門）`;

  if (state.viewMode === 'gallery') {
    container.innerHTML = `<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">${list.map(c => {
      const isSelected = state.selectedCourseIds.includes(c.id);
      const remaining = c.capacity - c.enrolled;
      const isCancelled = c.status === 'cancelled';
      const avgScore = c.reviews.length ? (c.reviews.reduce((s, r) => s + r.rating, 0) / c.reviews.length).toFixed(1) : 'NEW';
      return `
        <article onclick="openCourseDetail('${c.id}')" class="cursor-pointer bg-white dark:bg-darkCard rounded-2xl border ${isSelected ? 'border-botanicalSage' : 'border-antiqueGold/35'} overflow-hidden flex flex-col justify-between shadow-sm hover:border-antiqueGold transition-colors group">
          <div>
            <div class="relative h-36 overflow-hidden bg-gradient-to-br from-[#D8C8AE] to-[#A68A5B]">
              <img src="${c.image || ''}" alt="${c.title}" loading="lazy" onerror="this.style.display='none'" class="w-full h-full object-cover" />
              <div class="absolute inset-0 bg-gradient-to-t from-espresso/65 via-espresso/15 to-transparent"></div>
              <div class="absolute top-3 left-3.5 flex items-center gap-1.5">
                <span class="px-2.5 py-0.5 rounded bg-estateIvory/95 border border-antiqueGold/50 font-garamond font-bold text-xs text-espresso">${c.semester} · ${c.code}</span>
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
              <button onclick="openCourseDetail('${c.id}', event)" class="px-3.5 py-2 rounded-lg border border-hairline dark:border-darkBorder hover:border-antiqueGold font-medium">大綱與評價</button>
              <button onclick="toggleCourseSelection('${c.id}', event)" ${isCancelled || (remaining <= 0 && !isSelected) ? 'disabled' : ''} class="flex-1 py-2 rounded-lg font-medium text-white ${isSelected ? 'bg-botanicalSage' : isCancelled || remaining <= 0 ? 'bg-taupeMuted/40 cursor-not-allowed' : 'bg-antiqueGold hover:bg-antiqueGoldDark'}">
                ${isSelected ? '✓ 已在課表（移出）' : isCancelled ? '已停開' : remaining <= 0 ? '名額已滿' : '+ 加入預選'}
              </button>
            </div>
          </div>
        </article>
      `;
    }).join('')}</div>`;
  } else {
    container.innerHTML = `
      <div class="bg-white dark:bg-darkCard rounded-2xl border border-hairline dark:border-darkBorder overflow-x-auto shadow-sm">
        <table class="w-full text-left text-xs">
          <thead class="bg-champagneCream/80 dark:bg-darkSurface border-b border-hairline dark:border-darkBorder text-taupeMuted">
            <tr><th class="p-3.5">學期/代碼</th><th class="p-3.5">課程名稱</th><th class="p-3.5">教師</th><th class="p-3.5">時段與教室</th><th class="p-3.5">學分</th><th class="p-3.5">評分</th><th class="p-3.5 text-right">操作</th></tr>
          </thead>
          <tbody class="divide-y divide-hairline dark:divide-darkBorder">
            ${list.map(c => {
              const isSelected = state.selectedCourseIds.includes(c.id);
              const avgScore = c.reviews.length ? (c.reviews.reduce((s, r) => s + r.rating, 0) / c.reviews.length).toFixed(1) : '-';
              return `
                <tr onclick="openCourseDetail('${c.id}')" class="cursor-pointer hover:bg-champagneCream/40 dark:hover:bg-darkSurface/60">
                  <td class="p-3.5 font-mono font-bold text-antiqueGold">${c.semester} · ${c.code}</td>
                  <td class="p-3.5 font-serif font-semibold text-sm">${c.title}</td>
                  <td class="p-3.5">${c.instructor}</td>
                  <td class="p-3.5">${formatScheduleText(c.schedule)} · ${c.location}</td>
                  <td class="p-3.5 font-bold">${c.credits.toFixed(1)}</td>
                  <td class="p-3.5">★ ${avgScore}</td>
                  <td class="p-3.5 text-right">
                    <button onclick="toggleCourseSelection('${c.id}', event)" class="px-3.5 py-1.5 rounded-lg bg-antiqueGold text-white">${isSelected ? '✓ 已選' : '+ 加入'}</button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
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
  const list = getFilteredCourses();
  const rows = list.map(c => ({
    '學期': c.semester, '系所': c.department, '課程代碼': c.code, '課程名稱': c.title,
    '學分': c.credits, '教師': c.instructor, '節次': formatScheduleText(c.schedule), '教室': c.location
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '課程查詢結果');

  if (format === 'csv') {
    const csv = '\uFEFF' + XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'NTUNHS_Courses.csv';
    a.click();
  } else {
    XLSX.writeFile(wb, 'NTUNHS_Courses.xlsx');
  }
  showToast(`已匯出 ${list.length} 筆課程為 .${format.toUpperCase()}`, 'success');
}
