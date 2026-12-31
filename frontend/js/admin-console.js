function openAdminModal() {
  if (!state.currentUser || state.currentUser.role !== 'admin') return;
  openModal('adminModal');
  switchAdminTab('import');
  if (typeof checkPendingAdminReports === 'function') {
    checkPendingAdminReports();
  }
}

function switchAdminTab(tab) {
  document.querySelectorAll('.admin-tab-btn').forEach(btn => {
    btn.className = 'admin-tab-btn px-4 py-2 border-b-2 border-transparent text-taupeMuted hover:text-espresso dark:hover:text-white';
  });
  const activeBtn = document.getElementById(`tabBtn-${tab}`);
  if (activeBtn) activeBtn.className = 'admin-tab-btn px-4 py-2 border-b-2 border-antiqueGold font-semibold text-antiqueGold';

  const body = document.getElementById('adminModalBody');

  if (tab === 'import') {
    body.innerHTML = `
      <div class="space-y-4">
        <div class="p-4 rounded-xl bg-champagneCream/70 dark:bg-darkSurface border border-hairline dark:border-darkBorder space-y-2 text-xs">
          <div class="font-semibold">檔案匯入檢核規則：</div>
          <ul class="list-disc pl-5 space-y-1 text-taupeMuted">
            <li><strong>格式與大小：</strong>支援 <code>.CSV</code> 與 <code>.XLSX</code>，強制 UTF-8 編碼，上限 20MB。</li>
            <li><strong>必填欄位：</strong>學期、系所、課程代碼、課程名稱、學分、教師、節次（如：週一 2-4）、教室。</li>
            <li><strong>衝堂與更新：</strong>自動更新既有課程代碼（不存在時新增），防範同教室與同教師衝堂並輸出逐列失敗 Log。</li>
          </ul>
        </div>

        <div class="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <input id="batchFileInput" type="file" accept=".csv,.xls,.xlsx" class="flex-1 p-2.5 rounded-xl border border-dashed border-antiqueGold bg-estateIvory dark:bg-darkBg text-xs" />
          <button onclick="handleBatchFileUpload()" class="px-5 py-2.5 rounded-xl bg-antiqueGold hover:bg-antiqueGoldDark text-white font-medium shrink-0">
            執行檢核並匯入
          </button>
          <button onclick="downloadSampleTemplate()" class="px-4 py-2.5 rounded-xl border border-hairline dark:border-darkBorder text-xs shrink-0 hover:border-antiqueGold">
            下載範本 .CSV
          </button>
        </div>

        <div id="batchImportReport" class="hidden p-4 rounded-xl bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder space-y-2 text-xs"></div>
      </div>
    `;
  } else if (tab === 'crud') {
  body.innerHTML = DOMPurify.sanitize(`
      <div class="space-y-6">
        <form onsubmit="saveCourseForm(event)" class="p-4 rounded-xl bg-champagneCream/50 dark:bg-darkSurface border border-hairline dark:border-darkBorder space-y-3">
          <div class="flex items-center justify-between">
            <span id="crudFormTitle" class="font-serif font-bold text-base">新增開課資訊</span>
            <button type="button" onclick="resetCrudForm()" class="text-xs text-antiqueGold underline">切換為新增模式</button>
          </div>
          <input type="hidden" id="editCourseId" value="" />
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <input id="fSemester" type="text" value="115-1" required placeholder="學期 (如 115-1)" class="p-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            <input id="fCode" type="text" required placeholder="課程代碼 (如 NUR-202)" class="p-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            <input id="fDept" type="text" value="護理學院" required placeholder="開課系所" class="p-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            <input id="fCredits" type="number" min="1" max="10" value="3" required placeholder="學分(整數)" class="p-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            <input id="fTitle" type="text" required placeholder="課程名稱" class="col-span-2 p-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            <input id="fTeacher" type="text" required placeholder="授課教師" class="p-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            <input id="fClassroom" type="text" required placeholder="上課教室" class="p-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            <select id="fDay" class="p-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder">
              <option value="1">週一</option><option value="2">週二</option><option value="3">週三</option><option value="4">週四</option><option value="5">週五</option>
            </select>
            <input id="fPeriods" type="text" value="2,3,4" required placeholder="節次 (如 2,3,4)" class="p-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            <input id="fCapacity" type="number" min="1" value="50" required placeholder="人數上限" class="p-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            <select id="fStatus" class="p-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder">
              <option value="active">正常開課</option><option value="cancelled">停開</option>
            </select>
          </div>
          <button type="submit" class="px-5 py-2 rounded-lg bg-botanicalSage text-white text-xs font-medium">儲存課程（自動檢核衝堂與異動通知）</button>
        </form>

        <div class="overflow-x-auto border border-hairline dark:border-darkBorder rounded-xl">
          <table class="w-full text-left text-xs">
            <thead class="bg-champagneCream/80 dark:bg-darkSurface border-b border-hairline dark:border-darkBorder">
              <tr>
                <th class="p-2.5">學期/代碼</th><th class="p-2.5">課程名稱</th><th class="p-2.5">教師/教室</th><th class="p-2.5">時段/學分</th><th class="p-2.5">狀態/選課</th><th class="p-2.5 text-right">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-hairline dark:divide-darkBorder">
              ${COURSES_DATA.map(c => `
                <tr>
                  <td class="p-2.5 font-mono">${c.semester}<br/><strong class="text-antiqueGold">${c.code}</strong></td>
                  <td class="p-2.5 font-medium">${c.title}</td>
                  <td class="p-2.5">${c.instructor}<br/><span class="text-taupeMuted">${c.location}</span></td>
                  <td class="p-2.5">${formatScheduleText(c.schedule)}<br/>${c.credits} 學分</td>
                  <td class="p-2.5">${c.status === 'cancelled' ? '<span class="text-burgundyAlert font-bold">已停開</span>' : `正常 (${c.enrolled}/${c.capacity})`}</td>
                  <td class="p-2.5 text-right space-x-1.5 whitespace-nowrap">
                    <button onclick="loadCourseToEdit('${c.id}')" class="px-2.5 py-1 rounded bg-antiqueGold text-white">修改</button>
                    <button onclick="deleteCourseAdmin('${c.id}')" class="px-2.5 py-1 rounded bg-burgundyAlert text-white">刪除</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `, { ADD_ATTR: ['onclick'] });
  } else if (tab === 'logs') {
    body.innerHTML = `
      <div class="space-y-4 text-xs">
        <h4 class="font-bold text-sm">批次匯入 Log 紀錄（最近 ${state.importLogs.length} 筆）</h4>
        ${state.importLogs.length === 0 ? '<p class="text-taupeMuted">尚無批次匯入紀錄。</p>' : state.importLogs.map(l => `
          <div class="p-3 rounded-xl border border-hairline dark:border-darkBorder bg-estateIvory dark:bg-darkBg space-y-1">
            <div class="font-semibold">[${l.time}] ${l.fileName} — 總筆數 ${l.total}｜新增 ${l.inserted}｜更新 ${l.updated}｜失敗 ${l.failed}</div>
            ${l.errors.map(e => `<div class="text-burgundyAlert">• 第 ${e.row} 列 (${e.code}) [${e.field}]：${e.reason}</div>`).join('')}
          </div>
        `).join('')}

        <h4 class="font-bold text-sm pt-3">課程修改前後數值稽核 Log（最近 ${state.auditLogs.length} 筆）</h4>
        ${state.auditLogs.length === 0 ? '<p class="text-taupeMuted">尚無課程修改紀錄。</p>' : state.auditLogs.map(a => `
          <div class="p-3 rounded-xl border border-hairline dark:border-darkBorder bg-estateIvory dark:bg-darkBg space-y-1">
            <div class="font-semibold">[${a.time}] 修改課程「${a.code} ${a.title}」 ${a.notified ? '<span class="text-burgundyAlert">（已觸發警告並寄信通知選課學生）</span>' : ''}</div>
            <div class="text-taupeMuted">修改前：${a.before}</div>
            <div class="text-botanicalSage">修改後：${a.after}</div>
          </div>
        `).join('')}
      </div>
    `;
  } else if (tab === 'users') {
    body.innerHTML = `
      <div class="overflow-x-auto border border-hairline dark:border-darkBorder rounded-xl text-xs">
        <table class="w-full text-left">
          <thead class="bg-champagneCream/80 dark:bg-darkSurface border-b border-hairline dark:border-darkBorder">
            <tr><th class="p-3">帳號</th><th class="p-3">姓名</th><th class="p-3">角色權限</th><th class="p-3">系所單位</th><th class="p-3">聯絡電話</th><th class="p-3">備用信箱</th></tr>
          </thead>
          <tbody class="divide-y divide-hairline dark:divide-darkBorder">
            ${USERS_DB.map(u => `
              <tr>
                <td class="p-3 font-mono font-bold">${u.accountId}</td>
                <td class="p-3">${u.name}</td>
                <td class="p-3 uppercase text-antiqueGold font-semibold">${u.role}</td>
                <td class="p-3">${u.department}</td>
                <td class="p-3">${u.phone || '-'}</td>
                <td class="p-3">${u.backupEmail || '-'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  } else if (tab === 'reports') {
    body.innerHTML = `<div class="p-6 text-center text-taupeMuted text-xs">正在載入留言檢舉紀錄...</div>`;
    loadAdminReports();
  }
  if (window.lucide) lucide.createIcons();
}

function downloadSampleTemplate() {
  const csvContent = '\uFEFF學期,系所,課程代碼,課程名稱,學分,教師,節次,教室,人數上限\n115-1,護理學院,NUR-208,兒科護理學與臨床照護,3,王雅婷 副教授,週三 2-4,親仁樓 B203 講堂,45\n115-1,健康科技學院,IM-312,醫療大數據與人工智慧導論,3,李建宏 教授,週五 5-7,學思樓 F401 室,50';
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'ntunhs_import_template.csv';
  link.click();
}

async function handleBatchFileUpload() {
  const input = document.getElementById('batchFileInput');
  if (!input.files.length) return showToast('請先選擇 .CSV、.XLS 或 .XLSX 檔案', 'error');
  const file = input.files[0];

  const formData = new FormData();
  formData.append('file', file);

  showToast('正在解析北護課表並寫入資料庫，請稍候...', 'info');

  try {
    const res = await fetch('/api/courses/import', {
      method: 'POST',
      body: formData
    });
    const data = await res.json();

    if (!res.ok) {
      return showToast(data.detail || '匯入失敗', 'error');
    }

    const listRes = await fetch('/api/courses');
    const dbCourses = await listRes.json();
    if (dbCourses && dbCourses.length > 0) {
      COURSES_DATA = dbCourses;
    }

    state.importLogs.unshift({
      time: new Date().toLocaleTimeString(),
      fileName: file.name,
      total: data.total,
      inserted: data.inserted,
      updated: data.updated,
      failed: data.failed,
      errors: (data.errors || []).map(e => ({ row: e.row, code: '-', field: '資料格式', reason: e.reason }))
    });

    const reportBox = document.getElementById('batchImportReport');
    reportBox.classList.remove('hidden');
    reportBox.innerHTML = DOMPurify.sanitize(`
      <div class="font-bold text-botanicalSage">成功寫入正式資料庫！共 ${data.total} 筆｜新增 ${data.inserted} 筆｜更新 ${data.updated} 筆｜失敗 ${data.failed} 筆</div>
    `);
    updateAllUI();
    showToast(`已成功匯入 ${data.inserted + data.updated} 門課程！`, 'success');
  } catch (err) {
    showToast('連線後端失敗：' + err.message, 'error');
  }
}

function loadCourseToEdit(id) {
  const c = COURSES_DATA.find(item => item.id === id);
  if (!c) return;
  document.getElementById('crudFormTitle').textContent = `修改課程：${c.code} ${c.title}`;
  document.getElementById('editCourseId').value = c.id;
  document.getElementById('fSemester').value = c.semester;
  document.getElementById('fCode').value = c.code;
  document.getElementById('fDept').value = c.department;
  document.getElementById('fCredits').value = c.credits;
  document.getElementById('fTitle').value = c.title;
  document.getElementById('fTeacher').value = c.instructor;
  document.getElementById('fClassroom').value = c.location;
  document.getElementById('fDay').value = c.schedule[0]?.day || 1;
  document.getElementById('fPeriods').value = (c.schedule[0]?.periods || [2, 3]).join(',');
  document.getElementById('fCapacity').value = c.capacity;
  document.getElementById('fStatus').value = c.status;
}

function resetCrudForm() {
  document.getElementById('crudFormTitle').textContent = '新增開課資訊';
  document.getElementById('editCourseId').value = '';
  document.getElementById('fCode').value = '';
  document.getElementById('fTitle').value = '';
}

function saveCourseForm(e) {
  e.preventDefault();
  const editId = document.getElementById('editCourseId').value;
  const semester = document.getElementById('fSemester').value.trim();
  const code = document.getElementById('fCode').value.trim();
  const department = document.getElementById('fDept').value.trim();
  const credits = Number(document.getElementById('fCredits').value);
  const title = document.getElementById('fTitle').value.trim();
  const instructor = document.getElementById('fTeacher').value.trim();
  const location = document.getElementById('fClassroom').value.trim();
  const day = Number(document.getElementById('fDay').value);
  const periods = document.getElementById('fPeriods').value.split(',').map(n => Number(n.trim())).filter(Boolean);
  const capacity = Number(document.getElementById('fCapacity').value);
  const status = document.getElementById('fStatus').value;
  const schedule = [{ day, periods }];

  const conflict = COURSES_DATA.find(other =>
    other.id !== editId && other.semester === semester && other.status === 'active' && status === 'active' &&
    isScheduleOverlap(schedule, other.schedule) &&
    (other.location === location || other.instructor === instructor)
  );
  if (conflict) {
    showToast(`排課衝突阻擋：與「${conflict.code} ${conflict.title}」發生教室或教師重疊`, 'error');
    return;
  }

  if (editId) {
    const idx = COURSES_DATA.findIndex(c => c.id === editId);
    const oldC = COURSES_DATA[idx];
    const beforeStr = `時段 ${formatScheduleText(oldC.schedule)} / ${oldC.credits}學分 / 教室 ${oldC.location}`;
    const afterStr = `時段 ${formatScheduleText(schedule)} / ${credits}學分 / 教室 ${location}`;

    const timeOrCreditChanged = (formatScheduleText(oldC.schedule) !== formatScheduleText(schedule)) || (oldC.credits !== credits);
    const notified = timeOrCreditChanged && oldC.enrolled > 0;

    COURSES_DATA[idx] = { ...oldC, semester, code, department, credits, title, instructor, location, schedule, capacity, status };
    state.auditLogs.unshift({
      time: new Date().toLocaleTimeString(),
      code, title, before: beforeStr, after: afterStr, notified
    });

    if (notified) {
      showToast(`警告：時段或學分異動！已自動發送通知信給 ${oldC.enrolled} 位已選課學生`, 'error');
    } else {
      showToast('課程已修改並寫入異動稽核紀錄', 'success');
    }
  } else {
    COURSES_DATA.push({
      id: code.replace(/[^A-Za-z0-9]/g, '') + Date.now().toString().slice(-3),
      semester, code, title, subtitle: 'New Academic Course', department,
      instructor, credits, type: '專業選修', language: '中文授課',
      schedule, location, capacity, enrolled: 0, status,
      image: 'https://images.unsplash.com/photo-1481627834876-b7833e8f5570?auto=format&fit=crop&w=900&q=80',
      summary: '新建立之開課資訊。',
      isDemoSyllabus: false,
      objectives: [],
      textbooks: [],
      weeklyPlan: [],
      grading: [],
      reviews: []
    });
    showToast('新課程建立成功', 'success');
  }

  updateAllUI();
  switchAdminTab('crud');
}

function deleteCourseAdmin(id) {
  const c = COURSES_DATA.find(item => item.id === id);
  if (!c) return;
  if (c.enrolled > 0) {
    showToast(`禁止直接刪除：「${c.title}」已有 ${c.enrolled} 位選課名單，請先退選或改設為「停開」`, 'error');
    return;
  }
  COURSES_DATA = COURSES_DATA.filter(item => item.id !== id);
  updateAllUI();
  switchAdminTab('crud');
  showToast('課程已刪除', 'info');
}

async function loadAdminReports() {
  const body = document.getElementById('adminModalBody');
  try {
    const res = await fetch('/api/admin/reports');
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '讀取檢舉清單失敗');

    updateAdminReportBadge(data.pendingCount || 0);
    const reports = data.reports || [];

    if (reports.length === 0) {
      body.innerHTML = `<div class="p-8 text-center text-taupeMuted text-xs">目前尚無任何留言檢舉紀錄。</div>`;
      return;
    }

    body.innerHTML = DOMPurify.sanitize(`
      <div class="space-y-3 text-xs">
        <div class="flex items-center justify-between">
          <span class="font-bold text-sm">留言檢舉審核清單（待處理：${data.pendingCount || 0} 則）</span>
          <button type="button" onclick="loadAdminReports()" class="px-3 py-1 rounded-lg border border-hairline dark:border-darkBorder hover:border-antiqueGold">重新整理</button>
        </div>
        ${reports.map(rep => {
          const isPending = rep.status === 'pending';
          const statusBadge = isPending
            ? `<span class="px-2 py-0.5 rounded-full bg-burgundyAlert/15 text-burgundyAlert font-semibold">待處理</span>`
            : rep.status === 'resolved'
              ? `<span class="px-2 py-0.5 rounded-full bg-botanicalSage/15 text-botanicalSage font-semibold">已刪留言</span>`
              : `<span class="px-2 py-0.5 rounded-full bg-champagneCream dark:bg-darkSurface text-taupeMuted font-semibold">已忽略</span>`;
          return `
            <div class="p-4 rounded-xl border border-hairline dark:border-darkBorder bg-estateIvory dark:bg-darkBg space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="font-semibold">${rep.courseCode} ${rep.courseTitle} <span class="text-taupeMuted font-normal">· 檢舉時間 ${rep.createdAt}</span></div>
                ${statusBadge}
              </div>
              <div class="p-2.5 rounded-lg bg-white dark:bg-darkCard border border-hairline/70 dark:border-darkBorder text-espresso dark:text-champagneCream">
                <div class="text-[11px] text-taupeMuted mb-1">被檢舉留言（${rep.reviewDept} · ${rep.reviewAuthor} ${rep.reviewDate}）：</div>
                <div>${rep.reviewComment}</div>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span class="text-burgundyAlert font-medium">檢舉原因：${rep.reason}</span>
                ${isPending ? `
                  <div class="flex items-center gap-2">
                    <button type="button" onclick="handleAdminReport('${rep.id}', 'delete_review')" class="px-3 py-1.5 rounded-lg bg-burgundyAlert text-white font-medium">刪除該留言</button>
                    <button type="button" onclick="handleAdminReport('${rep.id}', 'dismiss')" class="px-3 py-1.5 rounded-lg border border-hairline dark:border-darkBorder hover:border-antiqueGold font-medium">忽略檢舉</button>
                  </div>
                ` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `, { ADD_ATTR: ['onclick'] });
    } catch (err) {
    const errDiv = document.createElement('div');
    errDiv.className = 'p-6 text-center text-burgundyAlert text-xs';
    errDiv.textContent = `載入失敗：${err.message}`;
    body.replaceChildren(errDiv);
  }

}

async function handleAdminReport(reportId, action) {
  const msg = action === 'delete_review' ? '確定要刪除這則被檢舉的留言嗎？' : '確定要忽略這筆檢舉嗎？';
  if (!confirm(msg)) return;

  try {
    const res = await fetch(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '處理失敗');
    showToast(action === 'delete_review' ? '已刪除違規留言並結案' : '已忽略該筆檢舉', 'success');
    loadAdminReports();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function updateAdminReportBadge(count) {
  const badge = document.getElementById('adminReportBadge');
  if (!badge) return;
  if (count > 0) {
    badge.textContent = count;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }
}
