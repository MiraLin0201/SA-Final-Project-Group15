function updateAllUI() {
  const totalCr = state.selectedCourseIds.reduce((s, id) => {
    const found = COURSES_DATA.find(c => c.id === id);
    return s + (found ? found.credits : 0);
  }, 0);
  document.getElementById('headerCreditCount').textContent = totalCr.toFixed(1);
  document.getElementById('plannerBadgeCount').textContent = state.selectedCourseIds.length;

  const adminBtn = document.getElementById('adminPanelBtn');
  const idleBadge = document.getElementById('sessionIdleIndicator');
  if (state.currentUser) {
    document.getElementById('authBtnText').textContent = state.currentUser.name;
    idleBadge.classList.remove('hidden');
    idleBadge.classList.add('lg:inline-flex');
    if (state.currentUser.role === 'admin') {
      adminBtn.classList.remove('hidden');
      adminBtn.classList.add('inline-flex');
    } else {
      adminBtn.classList.add('hidden');
    }
  } else {
    document.getElementById('authBtnText').textContent = '登入';
    adminBtn.classList.add('hidden');
    idleBadge.classList.add('hidden');
  }

  renderFilterControls();
  renderCourses();
}

document.addEventListener('DOMContentLoaded', async () => {
  bindSearch();
  bindIdleMonitor();
  try {
    const res = await fetch('/api/courses');
    const dbCourses = await res.json();
    if (dbCourses && dbCourses.length > 0) {
      COURSES_DATA = dbCourses;
    }
  } catch (e) {
    console.warn('後端尚未連線，使用預設資料', e);
  }
  updateAllUI();
});
