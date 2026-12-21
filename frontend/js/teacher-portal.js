// =====================================================================
// 教師專屬工作區與教學大綱 / 計分方式編輯器 (嚴格權限隔離 + 高效渲染)
// =====================================================================

const teacherState = {
  editingCourseId: null,
  draftSummary: '',
  draftObjectives: [],
  draftTextbooks: [],
  draftWeeklyPlan: [],
  draftGrading: []
};

function isTeacherRole() {
  return state.currentUser && state.currentUser.role === 'teacher';
}

function getCleanTeacherName() {
  if (!state.currentUser) return '';
  return String(state.currentUser.name || '')
    .replace(/(特聘教授|講座教授|副教授|助理教授|教授|講師|老師)/g, '')
    .trim();
}

// 嚴格過濾：僅回傳該教師自己開授的課程，絕不顯示其他教師課程
function getTeacherCourses() {
  if (!isTeacherRole()) return [];
  const cleanName = getCleanTeacherName();
  if (!cleanName) return [];
  return COURSES_DATA.filter(c => String(c.instructor || '').includes(cleanName));
}

function isCourseOwnedByCurrentTeacher(course) {
  if (!isTeacherRole() || !course) return false;
  const cleanName = getCleanTeacherName();
  return Boolean(cleanName && String(course.instructor || '').includes(cleanName));
}

// 渲染教師工作區主畫面
function renderTeacherWorkspace() {
  const root = document.getElementById('cp-root');
  if (!root || !isTeacherRole()) return;

  const myCourses = getTeacherCourses();
  const totalEnrolled = myCourses.reduce((sum, c) => sum + Number(c.enrolled || 0), 0);
  const totalReviews = myCourses.reduce((sum, c) => sum + (c.reviews ? c.reviews.length : 0), 0);
  const syllabusReadyCount = myCourses.filter(c =>
    (c.objectives && c.objectives.length > 0) && (c.grading && c.grading.length > 0 && !c.isDefaultGrading)
  ).length;

  root.innerHTML = `
    <div class="cp-top">
      <div>
        <div class="cp-kicker">FACULTY WORKSPACE / 授課教師專屬工作區</div>
        <h2 class="cp-title">${state.currentUser.name}，歡迎進入教學與課務中心</h2>
        <p class="cp-muted">所屬單位：${state.currentUser.department || '專任教師'} ｜ 系統已鎖定僅顯示及編輯您本人開授之課程</p>
      </div>
      <div class="cp-actions">
        <button type="button" class="cp-btn" onclick="openTeacherCreateCourseModal()">
          <i data-lucide="plus-circle"></i> 新增我的授課課程
        </button>
        <button type="button" class="cp-btn primary" onclick="switchToCatalogueFromTeacher()">
          <i data-lucide="search"></i> 檢視全校公開課表
        </button>
      </div>
    </div>

    <!-- 教師數據概覽卡片 -->
    <div class="cp-grid four">
      <div class="cp-card">
        <div class="cp-muted">本人開授課程數</div>
        <div class="cp-stat">${myCourses.length}</div>
        <div class="cp-kicker">MY ACTIVE COURSES</div>
      </div>
      <div class="cp-card">
        <div class="cp-muted">修課學生總人次</div>
        <div class="cp-stat">${totalEnrolled}</div>
        <div class="cp-kicker">ENROLLED STUDENTS</div>
      </div>
      <div class="cp-card">
        <div class="cp-muted">大綱與配分建置完成</div>
        <div class="cp-stat">${syllabusReadyCount} / ${myCourses.length}</div>
        <div class="cp-kicker">SYLLABUS & GRADING</div>
      </div>
      <div class="cp-card">
        <div class="cp-muted">累積學生修課評價</div>
        <div class="cp-stat">${totalReviews}</div>
        <div class="cp-kicker">STUDENT FEEDBACK</div>
      </div>
    </div>

    <!-- 個人授課課程清單 -->
    <section class="cp-card">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h3 style="margin:0"><i data-lucide="book-open-check"></i> 我的授課課程與教學計畫管理</h3>
        <span class="cp-muted">僅限授課教師本人編輯或管理所屬課程大綱、評分比例與 iClass 互動教室</span>
      </div>

      ${myCourses.length === 0 ? `
        <div class="cp-empty space-y-3">
          <p>目前全校課表中尚無掛名為「<strong>${state.currentUser.name}</strong>」的開課紀錄。</p>
          <button type="button" class="cp-btn primary" onclick="openTeacherCreateCourseModal()">
            + 立即建立我的第一門授課課程
          </button>
        </div>
      ` : `
        <div class="space-y-3">
          ${myCourses.map(c => {
            const hasObj = Array.isArray(c.objectives) && c.objectives.length > 0;
            const hasPlan = Array.isArray(c.weeklyPlan) && c.weeklyPlan.length > 0;
            const hasGrad = Array.isArray(c.grading) && c.grading.length > 0 && !c.isDefaultGrading;
            const gradSum = Array.isArray(c.grading) ? c.grading.reduce((s, g) => s + Number(g.percentage || 0), 0) : 0;

            return `
              <div class="p-4 rounded-xl border border-hairline dark:border-darkBorder bg-estateIvory/60 dark:bg-darkBg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div class="space-y-1.5">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="cp-tag font-mono font-bold text-antiqueGold">${c.semester} · ${c.code}</span>
                    <span class="font-serif font-bold text-base">${c.title}</span>
                    <span class="cp-tag">${c.credits} 學分 · ${c.type || '選修'}</span>
                  </div>
                  <div class="cp-muted">
                    授課教師：${c.instructor} ｜ 上課時間：${formatScheduleText(c.schedule)} ｜ 教室：${c.location} ｜ 修課人數：${c.enrolled}/${c.capacity}
                  </div>
                  <div class="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                    <span class="px-2 py-0.5 rounded-full ${hasObj ? 'bg-botanicalSage/15 text-botanicalSage' : 'bg-burgundyAlert/15 text-burgundyAlert'}">
                      ${hasObj ? `✓ 課程目標 (${c.objectives.length}項)` : '✕ 未設課程目標'}
                    </span>
                    <span class="px-2 py-0.5 rounded-full ${hasPlan ? 'bg-botanicalSage/15 text-botanicalSage' : 'bg-burgundyAlert/15 text-burgundyAlert'}">
                      ${hasPlan ? `✓ 逐週進度 (${c.weeklyPlan.length}週段)` : '✕ 未設逐週進度'}
                    </span>
                    <span class="px-2 py-0.5 rounded-full ${hasGrad && gradSum === 100 ? 'bg-botanicalSage/15 text-botanicalSage' : 'bg-antiqueGold/15 text-antiqueGoldDark'}">
                      ${hasGrad ? `✓ 自訂計分 (${gradSum}%)` : `系統參考配分 (${gradSum}%)`}
                    </span>
                  </div>
                </div>

                <div class="cp-actions shrink-0">
                  <button type="button" class="cp-btn" onclick="openCourseDetail('${c.id}')">
                    <i data-lucide="eye"></i> 預覽學生視角
                  </button>
                  <button type="button" class="cp-btn" onclick="openInteractiveIclass('${c.id}')">
                    <i data-lucide="message-square-plus"></i> iClass 互動教室
                  </button>
                  <button type="button" class="cp-btn primary" onclick="openTeacherSyllabusEditor('${c.id}')">
                    <i data-lucide="file-pen-line"></i> 編輯大綱與計分方式
                  </button>
                  <button type="button" class="cp-btn text-burgundyAlert border-burgundyAlert/40 hover:bg-burgundyAlert/10" onclick="deleteTeacherOwnCourse('${c.id}')">
                    <i data-lucide="trash-2"></i> 刪除課程
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </section>

    <!-- 教學大綱與計分方式編輯彈窗（已優化手機版捲動與空間） -->
    <div id="teacherSyllabusModal" class="fixed inset-0 z-50 hidden items-center justify-center p-2 sm:p-4 bg-black/60 overscroll-contain">
      <div class="bg-white dark:bg-darkCard rounded-2xl border border-antiqueGold/60 max-w-4xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden">
        <div class="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-hairline dark:border-darkBorder flex items-center justify-between gap-2 bg-champagneCream/50 dark:bg-darkSurface shrink-0">
          <div class="min-w-0">
            <div class="font-mono text-[10px] tracking-widest text-antiqueGold uppercase">SYLLABUS & GRADING EDITOR</div>
            <h3 id="tsEditorHeaderTitle" class="font-serif font-bold text-base sm:text-lg truncate">編輯教學大綱與計分方式</h3>
          </div>
          <button type="button" onclick="closeTeacherSyllabusEditor()" class="p-1.5 rounded-full hover:bg-white dark:hover:bg-darkBg shrink-0">
            <i data-lucide="x" class="w-5 h-5"></i>
          </button>
        </div>

        <div id="tsEditorBody" class="p-4 sm:p-6 overflow-y-auto min-h-0 flex-1 space-y-6 text-xs sm:text-sm overscroll-contain [-webkit-overflow-scrolling:touch]"></div>

        <div class="px-4 sm:px-6 py-3 sm:py-4 border-t border-hairline dark:border-darkBorder bg-estateIvory dark:bg-darkSurface flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <div id="tsGradingStatusHint" class="text-xs font-medium leading-relaxed"></div>
          <div class="flex items-center justify-end gap-2 shrink-0">
            <button type="button" onclick="closeTeacherSyllabusEditor()" class="px-4 py-2 rounded-xl border border-hairline dark:border-darkBorder text-xs whitespace-nowrap">取消</button>
            <button id="tsSaveBtn" type="button" onclick="saveTeacherSyllabus()" class="px-5 py-2 rounded-xl bg-botanicalSage hover:bg-botanicalSageDark text-white text-xs font-semibold whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed">
              儲存並同步至全校課表
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 教師新增個人授課課程彈窗 -->
    <div id="teacherCreateCourseModal" class="fixed inset-0 z-50 hidden items-center justify-center p-4 bg-black/60 overscroll-contain">
      <div class="bg-white dark:bg-darkCard rounded-2xl border border-antiqueGold/60 max-w-lg w-full p-6 space-y-4 shadow-2xl text-xs sm:text-sm">
        <div class="flex items-center justify-between">
          <div>
            <div class="font-mono text-[10px] tracking-widest text-antiqueGold uppercase">NEW COURSE</div>
            <h3 class="font-serif font-bold text-lg">新增我的授課課程</h3>
          </div>
          <button type="button" onclick="closeTeacherCreateCourseModal()" class="p-1 text-taupeMuted"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <p class="text-[11px] text-taupeMuted bg-champagneCream/60 dark:bg-darkSurface px-3 py-2 rounded-lg">
          校務規範說明：正式學期開課須經系所與教務處課程委員會核備；本專題展示環境支援教師即時建立並維護本人課程。
        </p>
        <form onsubmit="submitTeacherNewCourse(event)" class="space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-taupeMuted mb-1">學期</label>
              <input id="tcSemester" type="text" value="115-2" required class="w-full px-3 py-2 rounded-xl bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            </div>
            <div>
              <label class="block text-taupeMuted mb-1">科目代碼</label>
              <input id="tcCode" type="text" required placeholder="例如：CH-305" class="w-full px-3 py-2 rounded-xl bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            </div>
          </div>
          <div>
            <label class="block text-taupeMuted mb-1">課程名稱</label>
            <input id="tcTitle" type="text" required placeholder="例如：幼兒發展與保育專題" class="w-full px-3 py-2 rounded-xl bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-taupeMuted mb-1">授課教師（鎖定本人）</label>
              <input type="text" value="${state.currentUser.name}" disabled class="w-full px-3 py-2 rounded-xl bg-champagneCream/70 dark:bg-darkSurface border border-hairline dark:border-darkBorder opacity-80" />
            </div>
            <div>
              <label class="block text-taupeMuted mb-1">學分數</label>
              <input id="tcCredits" type="number" step="1" min="1" max="6" value="2" required class="w-full px-3 py-2 rounded-xl bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            </div>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block text-taupeMuted mb-1">上課星期</label>
              <select id="tcDay" class="w-full px-2.5 py-2 rounded-xl bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder">
                <option value="1">週一</option><option value="2">週二</option><option value="3">週三</option><option value="4">週四</option><option value="5">週五</option>
              </select>
            </div>
            <div>
              <label class="block text-taupeMuted mb-1">節次（逗號分隔）</label>
              <input id="tcPeriods" type="text" value="3,4" required class="w-full px-2.5 py-2 rounded-xl bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            </div>
            <div>
              <label class="block text-taupeMuted mb-1">上課教室</label>
              <input id="tcLocation" type="text" value="親仁樓 B201" required class="w-full px-2.5 py-2 rounded-xl bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            </div>
          </div>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-antiqueGold hover:bg-antiqueGoldDark text-white font-semibold">
            建立課程並同步寫入資料庫
          </button>
        </form>
      </div>
    </div>
  `;

  if (window.lucide) lucide.createIcons({ root });
}

function openTeacherCreateCourseModal() {
  const m = document.getElementById('teacherCreateCourseModal');
  if (!m) return;
  m.classList.remove('hidden');
  m.classList.add('flex');
}

function closeTeacherCreateCourseModal() {
  const m = document.getElementById('teacherCreateCourseModal');
  if (!m) return;
  m.classList.add('hidden');
  m.classList.remove('flex');
}

async function submitTeacherNewCourse(e) {
  e.preventDefault();
  if (!isTeacherRole()) return;

  const semester = document.getElementById('tcSemester').value.trim();
  const code = document.getElementById('tcCode').value.trim();
  const title = document.getElementById('tcTitle').value.trim();
  const credits = Number(document.getElementById('tcCredits').value || 2);
  const day = Number(document.getElementById('tcDay').value || 1);
  const periods = document.getElementById('tcPeriods').value.split(',').map(n => Number(n.trim())).filter(Boolean);
  const location = document.getElementById('tcLocation').value.trim();

  try {
    const res = await fetch('/api/courses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        semester,
        code,
        title,
        department: state.currentUser.department || '全校性課程',
        instructor: state.currentUser.name,
        credits,
        type: '專業選修',
        language: '中文授課',
        schedule: [{ day, periods }],
        location,
        capacity: 50,
        enrolled: 0,
        status: 'active',
        summary: '教師新建立之開課資訊。'
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '建立課程失敗');

    const listRes = await fetch('/api/courses');
    if (listRes.ok) COURSES_DATA = await listRes.json();

    closeTeacherCreateCourseModal();
    renderTeacherWorkspace();
    showToast(`已成功建立課程「${title}」！`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function switchToCatalogueFromTeacher() {
  document.getElementById('catalogueSection')?.classList.remove('cp-hidden');
  document.getElementById('cp-original-hero')?.classList.remove('cp-hidden');
  document.getElementById('cp-root')?.classList.add('cp-hidden');
  document.querySelectorAll('[data-cp-tab]').forEach(b => {
    if (b.dataset.cpTab === 'catalogue') b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}

// 開啟編輯器（嚴格驗證是否為該課程授課教師）
function openTeacherSyllabusEditor(courseId) {
  const c = COURSES_DATA.find(item => item.id === courseId);
  if (!c) return;

  if (!isCourseOwnedByCurrentTeacher(c)) {
    showToast('權限不足：您只能編輯自己開授的課程！', 'error');
    return;
  }

  teacherState.editingCourseId = courseId;
  teacherState.draftSummary = c.summary || '';
  teacherState.draftObjectives = Array.isArray(c.objectives) && c.objectives.length
    ? [...c.objectives]
    : ['培養學生具備該領域核心專業知識與實務應用能力。'];
  teacherState.draftTextbooks = Array.isArray(c.textbooks) && c.textbooks.length
    ? [...c.textbooks]
    : ['授課教師自編數位講義與指定參考文獻。'];
  teacherState.draftWeeklyPlan = Array.isArray(c.weeklyPlan) && c.weeklyPlan.length
    ? c.weeklyPlan.map(w => ({ ...w }))
    : [
        { week: '第 1–4 週', topic: '課程導論與核心理論架構', method: '課堂講授、案例討論' },
        { week: '第 5–8 週', topic: '實務專題演練與期中評量', method: '分組實作、期中測驗' },
        { week: '第 9–16 週', topic: '進階議題研討與期末成果發表', method: '專題報告、綜合回饋' }
      ];
  teacherState.draftGrading = Array.isArray(c.grading) && c.grading.length
    ? c.grading.map(g => ({ ...g }))
    : [
        { item: '期中評量', percentage: 30, note: '筆試或實作測驗' },
        { item: '期末專題報告', percentage: 40, note: '書面報告與口頭簡報' },
        { item: '課堂參與與作業', percentage: 30, note: '出席率與隨堂練習' }
      ];

  document.getElementById('tsEditorHeaderTitle').textContent = `編輯教學計畫：${c.code} ${c.title}`;
  renderTeacherEditorForm();

  const modal = document.getElementById('teacherSyllabusModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeTeacherSyllabusEditor() {
  const modal = document.getElementById('teacherSyllabusModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  teacherState.editingCourseId = null;
}

// 渲染編輯器骨架（只建一次，增減列改用局部容器更新，避免閃爍卡頓）
function renderTeacherEditorForm() {
  const body = document.getElementById('tsEditorBody');
  if (!body) return;

  body.innerHTML = `
    <div class="space-y-2.5">
      <label class="font-serif font-bold text-sm block">1. 課程簡介（Course Summary）</label>
      <textarea rows="3" oninput="teacherState.draftSummary = this.value"
        class="w-full p-3 rounded-xl bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder"
        placeholder="請輸入本課程的教學核心主軸與學習特色...">${teacherState.draftSummary}</textarea>
    </div>

    <div class="space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <label class="font-serif font-bold text-sm">2. 課程目標（Course Objectives）</label>
        <button type="button" onclick="tsAddObjective()" class="px-3 py-1.5 rounded-lg bg-antiqueGold text-white text-xs font-medium shrink-0 whitespace-nowrap">+ 新增目標</button>
      </div>
      <div id="tsObjectivesList" class="space-y-2"></div>
    </div>

    <div class="space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <label class="font-serif font-bold text-sm">3. 教科書與參考資料（Textbooks & References）</label>
        <button type="button" onclick="tsAddTextbook()" class="px-3 py-1.5 rounded-lg bg-antiqueGold text-white text-xs font-medium shrink-0 whitespace-nowrap">+ 新增書目</button>
      </div>
      <div id="tsTextbooksList" class="space-y-2"></div>
    </div>

    <div class="space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <label class="font-serif font-bold text-sm">4. 逐週教學進度表（Weekly Schedule）</label>
        <button type="button" onclick="tsAddWeekRow()" class="px-3 py-1.5 rounded-lg bg-antiqueGold text-white text-xs font-medium shrink-0 whitespace-nowrap">+ 新增週次進度</button>
      </div>
      <div id="tsWeeklyList" class="space-y-2"></div>
    </div>

    <div class="space-y-2.5 p-3.5 sm:p-4 rounded-xl bg-champagneCream/50 dark:bg-darkSurface border border-antiqueGold/40">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <label class="font-serif font-bold text-sm">5. 計分方式與配分比例（總和須為 100%）</label>
        <button type="button" onclick="tsAddGradingRow()" class="px-3 py-1.5 rounded-lg bg-botanicalSage text-white text-xs font-medium shrink-0 whitespace-nowrap">+ 新增評分項目</button>
      </div>
      <div id="tsGradingList" class="space-y-2"></div>
    </div>
  `;

  renderTsObjectivesList();
  renderTsTextbooksList();
  renderTsWeeklyList();
  renderTsGradingList();
  updateTsGradingValidation();
}

function renderTsObjectivesList() {
  const el = document.getElementById('tsObjectivesList');
  if (!el) return;
  el.innerHTML = teacherState.draftObjectives.map((obj, idx) => `
    <div class="flex items-center gap-2">
      <span class="font-mono text-xs text-antiqueGold w-5 shrink-0">${idx + 1}.</span>
      <input type="text" value="${obj.replace(/"/g, '&quot;')}" oninput="teacherState.draftObjectives[${idx}] = this.value"
        class="flex-1 min-w-0 p-2 rounded-lg bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder" />
      <button type="button" onclick="tsRemoveObjective(${idx})" class="px-2 py-1.5 text-burgundyAlert hover:bg-burgundyAlert/10 rounded shrink-0 whitespace-nowrap">刪除</button>
    </div>
  `).join('');
}

function renderTsTextbooksList() {
  const el = document.getElementById('tsTextbooksList');
  if (!el) return;
  el.innerHTML = teacherState.draftTextbooks.map((tb, idx) => `
    <div class="flex items-center gap-2">
      <input type="text" value="${tb.replace(/"/g, '&quot;')}" oninput="teacherState.draftTextbooks[${idx}] = this.value"
        placeholder="作者（年份）。書名。出版社。"
        class="flex-1 min-w-0 p-2 rounded-lg bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder" />
      <button type="button" onclick="tsRemoveTextbook(${idx})" class="px-2 py-1.5 text-burgundyAlert hover:bg-burgundyAlert/10 rounded shrink-0 whitespace-nowrap">刪除</button>
    </div>
  `).join('');
}

function renderTsWeeklyList() {
  const el = document.getElementById('tsWeeklyList');
  if (!el) return;
  el.innerHTML = teacherState.draftWeeklyPlan.map((w, idx) => `
    <div class="p-3 sm:p-0 bg-white/50 sm:bg-transparent dark:bg-darkBg/40 sm:dark:bg-transparent border sm:border-0 border-hairline dark:border-darkBorder rounded-xl sm:rounded-none grid grid-cols-12 gap-2 items-center">
      <input type="text" value="${(w.week || '').replace(/"/g, '&quot;')}" oninput="teacherState.draftWeeklyPlan[${idx}].week = this.value"
        placeholder="第 X 週" class="col-span-4 sm:col-span-3 p-2 rounded-lg bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder font-mono" />
      <input type="text" value="${(w.method || '').replace(/"/g, '&quot;')}" oninput="teacherState.draftWeeklyPlan[${idx}].method = this.value"
        placeholder="教學方式（如講授/實作）" class="col-span-6 sm:col-span-3 sm:order-3 p-2 rounded-lg bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder" />
      <button type="button" onclick="tsRemoveWeekRow(${idx})" class="col-span-2 sm:col-span-1 sm:order-4 text-center text-burgundyAlert hover:bg-burgundyAlert/10 py-1.5 rounded whitespace-nowrap">刪除</button>
      <input type="text" value="${(w.topic || '').replace(/"/g, '&quot;')}" oninput="teacherState.draftWeeklyPlan[${idx}].topic = this.value"
        placeholder="教學主題與單元內容" class="col-span-12 sm:col-span-5 sm:order-2 p-2 rounded-lg bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder" />
    </div>
  `).join('');
}

function renderTsGradingList() {
  const el = document.getElementById('tsGradingList');
  if (!el) return;
  el.innerHTML = teacherState.draftGrading.map((g, idx) => `
    <div class="p-3 sm:p-0 bg-white/60 sm:bg-transparent dark:bg-darkBg/40 sm:dark:bg-transparent border sm:border-0 border-hairline dark:border-darkBorder rounded-xl sm:rounded-none grid grid-cols-12 gap-2 items-center">
      <input type="text" value="${(g.item || '').replace(/"/g, '&quot;')}" oninput="teacherState.draftGrading[${idx}].item = this.value"
        placeholder="評分項目（如期中考）" class="col-span-8 sm:col-span-4 p-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
      <div class="col-span-4 sm:col-span-2 flex items-center gap-1">
        <input type="number" min="0" max="100" value="${Number(g.percentage || 0)}" oninput="teacherState.draftGrading[${idx}].percentage = Number(this.value); updateTsGradingValidation();"
          class="w-full min-w-[52px] p-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder font-mono text-center sm:text-right" />
        <span class="shrink-0">%</span>
      </div>
      <input type="text" value="${(g.note || '').replace(/"/g, '&quot;')}" oninput="teacherState.draftGrading[${idx}].note = this.value"
        placeholder="評分標準說明" class="col-span-10 sm:col-span-5 p-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
      <button type="button" onclick="tsRemoveGradingRow(${idx})" class="col-span-2 sm:col-span-1 text-center text-burgundyAlert hover:bg-burgundyAlert/10 py-1.5 rounded whitespace-nowrap">刪除</button>
    </div>
  `).join('');
}

function updateTsGradingValidation() {
  const total = teacherState.draftGrading.reduce((s, g) => s + Number(g.percentage || 0), 0);
  const hint = document.getElementById('tsGradingStatusHint');
  const saveBtn = document.getElementById('tsSaveBtn');
  if (!hint || !saveBtn) return;

  if (Math.abs(total - 100) < 0.01) {
    hint.innerHTML = `<span class="text-botanicalSage">✓ 目前配分總計：<strong>${total}%</strong>（符合 100% 規範，可儲存）</span>`;
    saveBtn.disabled = false;
  } else {
    hint.innerHTML = `<span class="text-burgundyAlert">⚠ 目前配分總計：<strong>${total}%</strong>（尚差 ${100 - total}%，須等於 100% 才能儲存）</span>`;
    saveBtn.disabled = true;
  }
}

// 局部增減列（不重繪整份表單，速度極快）
function tsAddObjective() { teacherState.draftObjectives.push(''); renderTsObjectivesList(); }
function tsRemoveObjective(i) { teacherState.draftObjectives.splice(i, 1); renderTsObjectivesList(); }
function tsAddTextbook() { teacherState.draftTextbooks.push(''); renderTsTextbooksList(); }
function tsRemoveTextbook(i) { teacherState.draftTextbooks.splice(i, 1); renderTsTextbooksList(); }
function tsAddWeekRow() { teacherState.draftWeeklyPlan.push({ week: '', topic: '', method: '' }); renderTsWeeklyList(); }
function tsRemoveWeekRow(i) { teacherState.draftWeeklyPlan.splice(i, 1); renderTsWeeklyList(); }
function tsAddGradingRow() { teacherState.draftGrading.push({ item: '', percentage: 0, note: '' }); renderTsGradingList(); updateTsGradingValidation(); }
function tsRemoveGradingRow(i) { teacherState.draftGrading.splice(i, 1); renderTsGradingList(); updateTsGradingValidation(); }

// 儲存教學大綱與計分方式至後端 Flask API（夾帶教師身分標頭供後端驗證）
async function saveTeacherSyllabus() {
  const courseId = teacherState.editingCourseId;
  const course = COURSES_DATA.find(c => c.id === courseId);
  if (!course || !isCourseOwnedByCurrentTeacher(course)) {
    showToast('權限不足：只能編輯自己的課程', 'error');
    return;
  }

  const cleanedObjectives = teacherState.draftObjectives.map(s => s.trim()).filter(Boolean);
  const cleanedTextbooks = teacherState.draftTextbooks.map(s => s.trim()).filter(Boolean);
  const cleanedWeekly = teacherState.draftWeeklyPlan.filter(w => w.week.trim() || w.topic.trim());
  const cleanedGrading = teacherState.draftGrading.filter(g => g.item.trim());

  const saveBtn = document.getElementById('tsSaveBtn');
  saveBtn.disabled = true;
  saveBtn.textContent = '儲存中...';

  try {
    const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-User-Role': state.currentUser?.role || '',
        'X-User-Name': encodeURIComponent(state.currentUser?.name || '')
      },
      body: JSON.stringify({
        summary: teacherState.draftSummary.trim(),
        objectives: cleanedObjectives,
        textbooks: cleanedTextbooks,
        weeklyPlan: cleanedWeekly,
        grading: cleanedGrading
      })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '儲存失敗');

    course.summary = teacherState.draftSummary.trim();
    course.objectives = cleanedObjectives;
    course.textbooks = cleanedTextbooks;
    course.weeklyPlan = cleanedWeekly;
    course.grading = cleanedGrading;
    course.isDemoSyllabus = false;
    course.isDefaultGrading = false;

    closeTeacherSyllabusEditor();
    renderTeacherWorkspace();
    if (typeof renderCourses === 'function') renderCourses();
    showToast(`已成功儲存「${course.title}」的教學大綱與計分方式！`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = '儲存並同步至全校課表';
    }
  }
}

// 刪除教師本人開授的課程（同步移除資料庫課程、選課關聯與 iClass 項目）
async function deleteTeacherOwnCourse(courseId) {
  const course = COURSES_DATA.find(c => c.id === courseId);
  if (!course || !isCourseOwnedByCurrentTeacher(course)) {
    showToast('權限不足：只能刪除自己開授的課程', 'error');
    return;
  }
  if (!confirm(`確定要刪除課程「${course.code} ${course.title}」嗎？\n（正式流程需經系課委會核備；Demo 模式下將立即自資料庫移除）`)) {
    return;
  }

  try {
    const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}`, {
      method: 'DELETE',
      headers: {
        'X-User-Role': state.currentUser?.role || '',
        'X-User-Name': encodeURIComponent(state.currentUser?.name || '')
      }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '刪除失敗');

    COURSES_DATA = COURSES_DATA.filter(c => c.id !== courseId);
    state.selectedCourseIds = state.selectedCourseIds.filter(id => id !== courseId);
    renderTeacherWorkspace();
    if (typeof renderCourses === 'function') renderCourses();
    showToast(`已刪除課程「${course.title}」`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}
