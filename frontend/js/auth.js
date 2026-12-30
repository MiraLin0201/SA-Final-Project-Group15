// 隨機圖形驗證碼
function generateCaptcha() {
  const canvas = document.getElementById('captchaCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  state.captchaText = code;

  ctx.fillStyle = '#F4EFE6';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < 5; i++) {
    ctx.strokeStyle = `rgba(166, 138, 91, ${0.3 + Math.random() * 0.4})`;
    ctx.beginPath();
    ctx.moveTo(Math.random() * 120, Math.random() * 40);
    ctx.lineTo(Math.random() * 120, Math.random() * 40);
    ctx.stroke();
  }

  ctx.font = 'bold 22px "JetBrains Mono", monospace';
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(18 + i * 24, 28);
    ctx.rotate((Math.random() - 0.5) * 0.35);
    ctx.fillStyle = i % 2 === 0 ? '#231F20' : '#4E6354';
    ctx.fillText(code[i], 0, 0);
    ctx.restore();
  }
}

function fillDemoAccount(acc) {
  document.getElementById('loginAccountInput').value = acc;
  document.getElementById('loginPasswordInput').value = '123456';
  document.getElementById('loginCaptchaInput').value = state.captchaText;
}

function handleAuthClick() {
  if (!state.currentUser) {
    generateCaptcha();
    openModal('loginModal');
  } else {
    const u = state.currentUser;
    const roleName = { admin: '課程管理者', teacher: '授課教師', student: '在校學生' }[u.role];
    document.getElementById('profileHeaderInfo').innerHTML = `
      <div><strong>姓名 / 帳號：</strong>${u.name}（${u.accountId}）</div>
      <div><strong>系所 / 權限：</strong>${u.department} · <span class="text-antiqueGold font-semibold">${roleName}</span></div>
    `;
    document.getElementById('profPhoneInput').value = u.phone || '';
    document.getElementById('profEmailInput').value = u.backupEmail || '';
    openModal('profileModal');
  }
}

async function syncEnrollmentsToServer() {
  if (!state.currentUser || !state.currentUser.accountId) return;
  try {
    await fetch(`/api/users/${encodeURIComponent(state.currentUser.accountId)}/enrollments`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseIds: state.selectedCourseIds })
    });
  } catch (err) {
    console.warn('同步預選課表至後端失敗：', err);
  }
}

async function checkPendingAdminReports() {
  if (!state.currentUser || state.currentUser.role !== 'admin') return;
  try {
    const res = await fetch('/api/admin/reports');
    if (!res.ok) return;
    const data = await res.json();
    const count = Number(data.pendingCount || 0);
    if (typeof updateAdminReportBadge === 'function') {
      updateAdminReportBadge(count);
    }
    if (count > 0) {
      showToast(`提醒：目前有 ${count} 則待審核的留言檢舉，請至「課務管理 → 5. 留言檢舉審核」查看`, 'info');
    }
  } catch (err) {
    console.warn('檢查待審核檢舉失敗：', err);
  }
}

async function submitLogin(e) {
  e.preventDefault();
  const acc = document.getElementById('loginAccountInput').value.trim();
  const pwd = document.getElementById('loginPasswordInput').value;
  const cap = document.getElementById('loginCaptchaInput').value.trim().toUpperCase();

  if (cap !== state.captchaText) {
    showToast('隨機驗證碼輸入錯誤，已重新產生', 'error');
    generateCaptcha();
    return;
  }

  let found = null;
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: acc, password: pwd })
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.detail || 'ePortfolio 帳號或密碼錯誤', 'error');
      generateCaptcha();
      return;
    }
    found = data;
  } catch (err) {
    found = USERS_DB.find(u => u.accountId === acc && u.password === pwd);
    if (!found) {
      showToast('ePortfolio 帳號或密碼錯誤', 'error');
      generateCaptcha();
      return;
    }
  }

  // 系統管理者身分分流：直接進入獨立的教務處管理後台（/admin）
  if (found.role === 'admin') {
    sessionStorage.setItem('ntunhs_admin_authed', '1');
    sessionStorage.setItem('ntunhs_admin_user', JSON.stringify({
      name: found.name,
      accountId: found.accountId,
      department: found.department
    }));
    closeModal('loginModal');
    showToast('驗證通過，正在前往教務處課務管理後台...', 'success');
    setTimeout(() => {
      window.location.href = '/admin';
    }, 400);
    return;
  }

  // 學生與教師則進入前台選課／授課工作區，並從資料庫載入該帳號專屬的預選課表
  state.currentUser = { ...found };
  state.lastActivity = Date.now();
  try {
    const enrRes = await fetch(`/api/users/${encodeURIComponent(found.accountId)}/enrollments`);
    if (enrRes.ok) {
      const savedIds = await enrRes.json();
      state.selectedCourseIds = Array.isArray(savedIds) ? savedIds : [];
    }
  } catch (err) {
    console.warn('讀取個人預選課表失敗：', err);
  }

  closeModal('loginModal');
  updateAllUI();
  if (typeof syncHeaderByRole === 'function') syncHeaderByRole();
  showToast(`歡迎登入，${found.name}（${found.role.toUpperCase()}）`, 'success');
  checkPendingAdminReports();
}

function saveProfileChanges(e) {
  e.preventDefault();
  if (!state.currentUser) return;
  const oldP = document.getElementById('profOldPass').value;
  const newP = document.getElementById('profNewPass').value;

  if (newP) {
    if (oldP !== state.currentUser.password) {
      showToast('舊密碼不正確，無法重設密碼', 'error');
      return;
    }
    state.currentUser.password = newP;
  }

  state.currentUser.phone = document.getElementById('profPhoneInput').value.trim();
  state.currentUser.backupEmail = document.getElementById('profEmailInput').value.trim();

  const idx = USERS_DB.findIndex(u => u.accountId === state.currentUser.accountId);
  if (idx !== -1) USERS_DB[idx] = { ...state.currentUser };

  document.getElementById('profOldPass').value = '';
  document.getElementById('profNewPass').value = '';
  closeModal('profileModal');
  showToast('個人聯絡資料與帳號設定已更新', 'success');
}

function logoutCurrentUser(reasonMsg) {
  state.currentUser = null;
  state.selectedCourseIds = [];
  if ('editingReviewId' in state) state.editingReviewId = null;
  closeModal('profileModal');
  closeModal('adminModal');
  updateAllUI();
  if (typeof syncHeaderByRole === 'function') syncHeaderByRole();
  showToast(reasonMsg || '已安全登出系統', 'info');
}


function bindIdleMonitor() {
  const reset = () => { state.lastActivity = Date.now(); };
  ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'].forEach(evt => {
    window.addEventListener(evt, reset, { passive: true });
  });

  setInterval(() => {
    if (!state.currentUser) return;
    const IDLE_LIMIT = 10 * 60 * 1000;
    const elapsed = Date.now() - state.lastActivity;
    const remainSec = Math.max(0, Math.floor((IDLE_LIMIT - elapsed) / 1000));
    const mm = String(Math.floor(remainSec / 60)).padStart(2, '0');
    const ss = String(remainSec % 60).padStart(2, '0');
    const countdownEl = document.getElementById('idleCountdownText');
    if (countdownEl) countdownEl.textContent = `${mm}:${ss}`;

    if (elapsed >= IDLE_LIMIT) {
      logoutCurrentUser('閒置超過 30 分鐘，系統已自動終止 Session 並登出');
    }
  }, 1000);
}
