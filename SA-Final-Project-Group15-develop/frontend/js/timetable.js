function toggleCourseSelection(courseId, event) {
  if (event) event.stopPropagation();
  const MAX_CREDITS = 25;
  const course = COURSES_DATA.find(c => c.id === courseId);
  if (!course) return;

  // 1. 若已在預選課表中 -> 執行移出
  if (state.selectedCourseIds.includes(courseId)) {
    state.selectedCourseIds = state.selectedCourseIds.filter(id => id !== courseId);
    syncEnrollmentsToServer();
    updateAllUI();
    showToast(`已移出預選課表：「${course.title}」`, 'info');
    return;
  }

  // 計算目前預選總學分
  const currentCredits = state.selectedCourseIds.reduce((sum, id) => {
    const c = COURSES_DATA.find(item => item.id === id);
    return sum + (c ? Number(c.credits || 0) : 0);
  }, 0);
  const newCourseCredits = Number(course.credits || 0);

  // 2. 衝堂偵測
  const conflicts = state.selectedCourseIds
    .map(id => COURSES_DATA.find(c => c.id === id))
    .filter(existing => existing && isScheduleOverlap(course.schedule, existing.schedule));

  if (conflicts.length > 0) {
    state.pendingConflictSwap = { newId: course.id, conflictIds: conflicts.map(c => c.id) };
    document.getElementById('conflictMessage').textContent = `欲加入的「${course.title}」與現有課表時段重疊：`;
    document.getElementById('conflictDetailBox').innerHTML = conflicts.map(c => `<div>• [${c.code}] ${c.title}（${formatScheduleText(c.schedule)}）</div>`).join('');
    document.getElementById('replaceConflictBtn').onclick = () => {
      const removedCredits = conflicts.reduce((sum, c) => sum + Number(c.credits || 0), 0);
      const projectedCredits = currentCredits - removedCredits + newCourseCredits;

      if (projectedCredits > MAX_CREDITS) {
        closeModal('conflictModal');
        showToast(`取代後總學分將達 ${projectedCredits} 學分，超過單學期上限 (${MAX_CREDITS} 學分)！`, 'error');
        return;
      }

      state.selectedCourseIds = state.selectedCourseIds
        .filter(id => !state.pendingConflictSwap.conflictIds.includes(id))
        .concat(state.pendingConflictSwap.newId);
      syncEnrollmentsToServer();
      closeModal('conflictModal');
      updateAllUI();
      showToast(`已取代衝堂課程（目前共 ${projectedCredits} 學分）`, 'success');
    };
    openModal('conflictModal');
    return;
  }

  // 3. 檢核單學期學分上限（25 學分）
  if (currentCredits + newCourseCredits > MAX_CREDITS) {
    showToast(`無法加入：加入後將達 ${currentCredits + newCourseCredits} 學分，超過單學期上限 (${MAX_CREDITS} 學分)！`, 'error');
    return;
  }

  // 4. 正式加入預選課表
  state.selectedCourseIds.push(courseId);
  syncEnrollmentsToServer();
  updateAllUI();
  showToast(`已加入預選課表：「${course.title}」（目前 ${currentCredits + newCourseCredits}/${MAX_CREDITS} 學分）`, 'success');
}

function openTimetableDrawer() {
  renderTimetableGrid();
  const d = document.getElementById('timetable-drawer');
  d.classList.remove('hidden');
  requestAnimationFrame(() => {
    document.getElementById('timetable-backdrop').classList.remove('opacity-0');
    document.getElementById('timetable-panel').classList.remove('translate-x-full');
  });
}

function closeTimetableDrawer() {
  document.getElementById('timetable-backdrop').classList.add('opacity-0');
  document.getElementById('timetable-panel').classList.add('translate-x-full');
  setTimeout(() => document.getElementById('timetable-drawer').classList.add('hidden'), 350);
}

function renderTimetableGrid() {
  const showSat = document.getElementById('toggle-saturday').checked;
  const days = showSat ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];
  const enrolled = COURSES_DATA.filter(c => state.selectedCourseIds.includes(c.id));
  const totalCr = enrolled.reduce((s, c) => s + c.credits, 0);
  document.getElementById('drawer-summary-pill').textContent = `${enrolled.length} 門課 · ${totalCr} 學分`;

  document.getElementById('timetable-thead').innerHTML = `
    <tr class="border-b border-hairline dark:border-darkBorder bg-champagneCream/60 dark:bg-darkSurface">
      <th class="w-24 p-2.5 border-r border-hairline dark:border-darkBorder font-mono text-[11px]">PERIOD</th>
      ${days.map(d => `<th class="p-2.5 border-r last:border-r-0 border-hairline dark:border-darkBorder text-center font-serif">${DAY_LABELS[d]}</th>`).join('')}
    </tr>
  `;

  const skip = new Set();
  const startMap = new Map();
  enrolled.forEach(c => {
    c.schedule.forEach(s => {
      if (!days.includes(s.day)) return;
      const ps = [...s.periods].sort((a, b) => a - b);
      startMap.set(`${s.day}-${ps[0]}`, { course: c, span: ps.length });
      for (let i = 1; i < ps.length; i++) skip.add(`${s.day}-${ps[0] + i}`);
    });
  });

  let html = '';
  for (let p = 1; p <= 10; p++) {
    if (p === 5) {
      html += `<tr class="border-y border-hairline dark:border-darkBorder bg-champagneCream/40 dark:bg-darkSurface/50"><td colspan="${days.length + 1}" class="py-1.5 text-center font-mono text-[10px] tracking-widest text-taupeMuted">NOON INTERMISSION // 12:10 - 13:20</td></tr>`;
    }
    html += `<tr class="border-b border-hairline dark:border-darkBorder">
      <td class="p-2 border-r border-hairline dark:border-darkBorder text-center font-mono">
        <div class="font-bold">${String(p).padStart(2, '0')}</div>
        <div class="text-[9px] text-taupeMuted">${PERIOD_TIMES[p - 1].time}</div>
      </td>`;
    days.forEach(d => {
      const key = `${d}-${p}`;
      if (skip.has(key)) return;
      if (startMap.has(key)) {
        const { course, span } = startMap.get(key);
        html += `
          <td rowspan="${span}" class="p-1.5 border-r last:border-r-0 border-hairline dark:border-darkBorder align-top">
            <div class="h-full p-2 rounded-lg bg-champagneCream dark:bg-darkSurface border border-antiqueGold/50 flex flex-col justify-between">
              <div>
                <div class="font-mono text-[10px] font-bold text-antiqueGold">${course.code}</div>
                <div class="font-serif font-bold text-xs mt-0.5">${course.title}</div>
              </div>
              <div class="text-[10px] text-taupeMuted mt-2">${course.location}</div>
            </div>
          </td>`;
      } else {
        html += `<td class="p-1.5 border-r last:border-r-0 border-hairline dark:border-darkBorder h-12"></td>`;
      }
    });
    html += `</tr>`;
  }
  document.getElementById('timetable-tbody').innerHTML = html;
}

function clearAllTimetableCourses() {
  const currentEnrolled = COURSES_DATA.filter(c => (state.selectedCourseIds || []).includes(c.id));
  if (currentEnrolled.length === 0 && (!state.selectedCourseIds || state.selectedCourseIds.length === 0)) {
    showToast('目前預選課表已經是空的', 'info');
    return;
  }
  if (!confirm(`確定要一鍵清空目前預選的 ${currentEnrolled.length || state.selectedCourseIds.length} 門課程嗎？`)) {
    return;
  }
  state.selectedCourseIds = [];
  syncEnrollmentsToServer();
  updateAllUI();
  renderTimetableGrid();
  showToast('已一鍵清空所有預選課表', 'info');
}

function copyTimetableText() {
  const enrolled = COURSES_DATA.filter(c => state.selectedCourseIds.includes(c.id));
  if (!enrolled.length) return showToast('課表目前為空', 'info');
  const lines = [
    '【國立臺北護理健康大學 115-1 學期個人模擬週課表】',
    ...enrolled.map(c => `• [${c.code}] ${c.title} (${c.credits}學分) — ${c.instructor} | ${formatScheduleText(c.schedule)} @ ${c.location}`)
  ];
  navigator.clipboard?.writeText(lines.join('\n'));
  showToast('純文字課表已複製至剪貼簿', 'success');
}
