// =====================================================================
// 互動式 iClass 數位學習平台模組 (iclass-hub.js)
// 教師端：發布公告、上傳教材、建立作業與線上批改給分
// 學生端：檢視公告、下載教材、繳交作業與查詢實得分數/評語
// =====================================================================

const iclassState = {
  courseId: null,
  activeTab: 'announcements', // announcements | materials | assignments
  items: [],
  loading: false
};

function isIclassTeacherOwner(course) {
  if (!state.currentUser || state.currentUser.role !== 'teacher' || !course) return false;
  const cleanName = String(state.currentUser.name || '')
    .replace(/(特聘教授|講座教授|副教授|助理教授|教授|講師|老師)/g, '')
    .trim();
  return Boolean(cleanName && String(course.instructor || '').includes(cleanName));
}

// 開啟互動式 iClass 教室視窗（師生共用入口，依身分切換權限介面）
async function openInteractiveIclass(courseId, defaultTab = 'announcements') {
  const course = COURSES_DATA.find(c => c.id === courseId);
  if (!course) {
    showToast('找不到指定課程資料', 'error');
    return;
  }

  iclassState.courseId = courseId;
  iclassState.activeTab = defaultTab;
  iclassState.loading = true;

  ensureIclassModalShell();
  const modal = document.getElementById('interactiveIclassModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');

  document.getElementById('icCourseKicker').textContent = `${course.semester} · ${course.code} ｜ ${course.instructor}`;
  document.getElementById('icCourseTitle').textContent = `${course.title} — iClass 互動數位教室`;
  renderIclassModalContent();

  await reloadIclassItems();
}

function closeInteractiveIclass() {
  const modal = document.getElementById('interactiveIclassModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  iclassState.courseId = null;
}

async function reloadIclassItems() {
  if (!iclassState.courseId) return;
  iclassState.loading = true;
  renderIclassModalContent();

  try {
    const res = await fetch(`/api/iclass/${encodeURIComponent(iclassState.courseId)}`);
    if (!res.ok) throw new Error('讀取 iClass 課程資料失敗');
    iclassState.items = await res.json();
  } catch (err) {
    iclassState.items = [];
    showToast(err.message, 'error');
  } finally {
    iclassState.loading = false;
    renderIclassModalContent();
  }
}

function switchIclassTab(tab) {
  iclassState.activeTab = tab;
  renderIclassModalContent();
}

function ensureIclassModalShell() {
  if (document.getElementById('interactiveIclassModal')) return;
  const wrapper = document.createElement('div');
  wrapper.id = 'interactiveIclassModal';
  wrapper.className = 'fixed inset-0 z-50 hidden items-center justify-center p-4 bg-black/65';
  wrapper.innerHTML = `
    <div class="bg-white dark:bg-darkCard rounded-2xl border border-antiqueGold/60 max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
      <div class="px-6 py-4 border-b border-hairline dark:border-darkBorder flex items-center justify-between bg-champagneCream/60 dark:bg-darkSurface">
        <div>
          <div id="icCourseKicker" class="font-mono text-[10px] tracking-widest text-antiqueGold uppercase">ICLASS INTERACTIVE HUB</div>
          <h3 id="icCourseTitle" class="font-serif font-bold text-lg">iClass 互動數位教室</h3>
        </div>
        <button type="button" onclick="closeInteractiveIclass()" class="p-1.5 rounded-full hover:bg-white dark:hover:bg-darkBg">
          <i data-lucide="x" class="w-5 h-5"></i>
        </button>
      </div>

      <div id="icTabBar" class="px-6 pt-3 border-b border-hairline dark:border-darkBorder flex gap-2 bg-estateIvory/50 dark:bg-darkBg"></div>
      <div id="icBody" class="p-6 overflow-y-auto flex-1 space-y-5 text-xs sm:text-sm"></div>
    </div>
  `;
  document.body.appendChild(wrapper);
}

// 輔助函式：安全建立 DOM 元素，避免任何 innerHTML 拼接
function createIclassEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = String(text);
  return el;
}

function renderIclassModalContent() {
  const course = COURSES_DATA.find(c => c.id === iclassState.courseId);
  const tabBar = document.getElementById('icTabBar');
  const body = document.getElementById('icBody');
  if (!course || !tabBar || !body) return;

  const isOwnerTeacher = isIclassTeacherOwner(course);
  const isStudent = state.currentUser?.role === 'student';

  const announcements = iclassState.items.filter(x => x.kind === 'announcement');
  const materials = iclassState.items.filter(x => x.kind === 'material');
  const assignments = iclassState.items.filter(x => x.kind === 'assignment');

  const tabs = [
    { key: 'announcements', label: `課程公告 (${announcements.length})` },
    { key: 'materials', label: `數位教材 (${materials.length})` },
    { key: 'assignments', label: `作業與成績 (${assignments.length})` }
  ];

  // 安全渲染 Tab 切換列
  tabBar.replaceChildren();
  tabs.forEach(t => {
    const isActive = iclassState.activeTab === t.key;
    const btn = createIclassEl(
      'button',
      `px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
        isActive
          ? 'border-antiqueGold text-antiqueGold'
          : 'border-transparent text-taupeMuted hover:text-espresso dark:hover:text-champagneCream'
      }`,
      t.label
    );
    btn.type = 'button';
    btn.addEventListener('click', () => switchIclassTab(t.key));
    tabBar.appendChild(btn);
  });

  body.replaceChildren();

  if (iclassState.loading) {
    body.appendChild(createIclassEl('div', 'py-12 text-center text-taupeMuted', '正在同步 iClass 雲端資料...'));
    return;
  }

  if (iclassState.activeTab === 'announcements') {
    if (isOwnerTeacher) {
      const formWrapper = document.createElement('div');
      formWrapper.innerHTML = `
        <form class="p-4 rounded-xl bg-champagneCream/50 dark:bg-darkSurface border border-antiqueGold/40 space-y-3">
          <div class="font-serif font-bold text-sm text-antiqueGoldDark">發布新課程公告（即時同步至修課學生端）</div>
          <div class="flex flex-col sm:flex-row gap-2">
            <input id="icAnnTitle" type="text" required placeholder="公告主旨（例如：下週期中分組報告順序調整）"
              class="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            <label class="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder text-xs cursor-pointer">
              <input id="icAnnPinned" type="checkbox" class="accent-antiqueGold" />
              <span>置頂重要公告</span>
            </label>
          </div>
          <textarea id="icAnnContent" rows="2" required placeholder="輸入詳細公告說明..."
            class="w-full px-3 py-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder"></textarea>
          <div class="text-right">
            <button type="submit" class="px-4 py-2 rounded-lg bg-antiqueGold hover:bg-antiqueGoldDark text-white text-xs font-semibold">
              立即發布公告
            </button>
          </div>
        </form>
      `;
      const form = formWrapper.firstElementChild;
      form.addEventListener('submit', e => submitNewIclassItem(e, 'announcement'));
      body.appendChild(form);
    }

    const listDiv = createIclassEl('div', 'space-y-3');
    if (announcements.length === 0) {
      listDiv.appendChild(createIclassEl(
        'div',
        'py-10 text-center text-taupeMuted border border-dashed border-hairline dark:border-darkBorder rounded-xl',
        '目前尚無課程公告。'
      ));
    } else {
      announcements.forEach(a => {
        const card = createIclassEl(
          'div',
          `p-4 rounded-xl border ${a.isPinned ? 'border-antiqueGold bg-champagneCream/40 dark:bg-darkSurface' : 'border-hairline dark:border-darkBorder bg-estateIvory/40 dark:bg-darkBg'} space-y-1.5`
        );

        const header = createIclassEl('div', 'flex items-center justify-between gap-2');
        const left = createIclassEl('div', 'flex items-center gap-2');
        if (a.isPinned) {
          left.appendChild(createIclassEl('span', 'px-2 py-0.5 rounded bg-antiqueGold text-white text-[10px] font-bold', '置頂'));
        }
        left.appendChild(createIclassEl('span', 'font-serif font-bold text-sm', a.title));

        const right = createIclassEl('div', 'flex items-center gap-2 text-[11px] text-taupeMuted');
        right.appendChild(createIclassEl('span', '', a.createdAt));
        if (isOwnerTeacher) {
          const delBtn = createIclassEl('button', 'text-burgundyAlert hover:underline', '刪除');
          delBtn.type = 'button';
          delBtn.addEventListener('click', () => deleteIclassItem(a.id));
          right.appendChild(delBtn);
        }

        header.append(left, right);
        const contentP = createIclassEl('p', 'text-taupeMuted whitespace-pre-line leading-relaxed', a.content);
        card.append(header, contentP);
        listDiv.appendChild(card);
      });
    }
    body.appendChild(listDiv);

  } else if (iclassState.activeTab === 'materials') {
    if (isOwnerTeacher) {
      const formWrapper = document.createElement('div');
      formWrapper.innerHTML = `
        <form class="p-4 rounded-xl bg-champagneCream/50 dark:bg-darkSurface border border-antiqueGold/40 space-y-3">
          <div class="font-serif font-bold text-sm text-antiqueGoldDark">上傳 / 新增數位教材講義</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input id="icMatTitle" type="text" required placeholder="教材名稱（例如：Week 3 臨床護理評估簡報.pdf）"
              class="px-3 py-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            <input id="icMatDue" type="text" placeholder="所屬週次或單元標籤（例如：第 3 週）"
              class="px-3 py-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
          </div>
          <textarea id="icMatContent" rows="2" required placeholder="輸入講義重點摘要、參考網址或課前預習指引..."
            class="w-full px-3 py-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder"></textarea>
          <div class="text-right">
            <button type="submit" class="px-4 py-2 rounded-lg bg-botanicalSage hover:bg-botanicalSageDark text-white text-xs font-semibold">
              上傳並公開教材
            </button>
          </div>
        </form>
      `;
      const form = formWrapper.firstElementChild;
      form.addEventListener('submit', e => submitNewIclassItem(e, 'material'));
      body.appendChild(form);
    }

    const listDiv = createIclassEl('div', 'space-y-3');
    if (materials.length === 0) {
      listDiv.appendChild(createIclassEl(
        'div',
        'py-10 text-center text-taupeMuted border border-dashed border-hairline dark:border-darkBorder rounded-xl',
        '授課教師尚未上傳數位教材。'
      ));
    } else {
      materials.forEach(m => {
        const card = createIclassEl(
          'div',
          'p-4 rounded-xl border border-hairline dark:border-darkBorder bg-estateIvory/40 dark:bg-darkBg flex flex-col sm:flex-row sm:items-center justify-between gap-3'
        );

        const infoDiv = createIclassEl('div', 'space-y-1');
        const titleRow = createIclassEl('div', 'flex items-center gap-2');
        if (m.dueDate) {
          titleRow.appendChild(createIclassEl(
            'span',
            'px-2 py-0.5 rounded bg-antiqueGold/15 text-antiqueGoldDark font-mono text-[11px]',
            m.dueDate
          ));
        }
        titleRow.appendChild(createIclassEl('span', 'font-serif font-bold text-sm', m.title));
        infoDiv.append(
          titleRow,
          createIclassEl('p', 'text-taupeMuted text-xs', m.content),
          createIclassEl('div', 'text-[11px] text-taupeMuted', `發布時間：${m.createdAt}`)
        );

        const actionsDiv = createIclassEl('div', 'flex items-center gap-2 shrink-0');
        const dlBtn = createIclassEl('button', 'px-3.5 py-1.5 rounded-lg bg-espresso dark:bg-antiqueGold text-white text-xs font-medium', '下載講義摘要');
        dlBtn.type = 'button';
        dlBtn.addEventListener('click', () => downloadIclassMaterial(m.id));
        actionsDiv.appendChild(dlBtn);

        if (isOwnerTeacher) {
          const delBtn = createIclassEl('button', 'px-2.5 py-1.5 text-xs text-burgundyAlert hover:bg-burgundyAlert/10 rounded-lg', '刪除');
          delBtn.type = 'button';
          delBtn.addEventListener('click', () => deleteIclassItem(m.id));
          actionsDiv.appendChild(delBtn);
        }

        card.append(infoDiv, actionsDiv);
        listDiv.appendChild(card);
      });
    }
    body.appendChild(listDiv);

  } else if (iclassState.activeTab === 'assignments') {
    if (isOwnerTeacher) {
      const formWrapper = document.createElement('div');
      formWrapper.innerHTML = `
        <form class="p-4 rounded-xl bg-champagneCream/50 dark:bg-darkSurface border border-antiqueGold/40 space-y-3">
          <div class="font-serif font-bold text-sm text-antiqueGoldDark">指派新作業 / 評量任務</div>
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input id="icAsgTitle" type="text" required placeholder="作業標題（例如：期中個案照護計畫書）"
              class="sm:col-span-6 px-3 py-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            <input id="icAsgDue" type="date" required
              class="sm:col-span-4 px-3 py-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
            <div class="sm:col-span-2 flex items-center gap-1">
              <input id="icAsgWeight" type="number" min="0" max="100" value="20"
                class="w-full px-2 py-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder text-right font-mono" />
              <span class="text-xs">%</span>
            </div>
          </div>
          <textarea id="icAsgContent" rows="2" required placeholder="輸入作業繳交格式、字數規範與評分標準..."
            class="w-full px-3 py-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder"></textarea>
          <div class="text-right">
            <button type="submit" class="px-4 py-2 rounded-lg bg-antiqueGold hover:bg-antiqueGoldDark text-white text-xs font-semibold">
              發布作業任務
            </button>
          </div>
        </form>
      `;
      const form = formWrapper.firstElementChild;
      form.addEventListener('submit', e => submitNewIclassItem(e, 'assignment'));
      body.appendChild(form);
    }

    const listDiv = createIclassEl('div', 'space-y-4');
    if (assignments.length === 0) {
      listDiv.appendChild(createIclassEl(
        'div',
        'py-10 text-center text-taupeMuted border border-dashed border-hairline dark:border-darkBorder rounded-xl',
        '目前尚無指派作業。'
      ));
    } else {
      assignments.forEach(asg => {
        const subsMap = asg.submissions || {};
        const subList = Object.values(subsMap);
        const mySub = isStudent ? subsMap[state.currentUser.accountId] : null;

        const card = createIclassEl('div', 'p-4 rounded-xl border border-hairline dark:border-darkBorder bg-estateIvory/40 dark:bg-darkBg space-y-3');

        // 作業標題與截止日期區塊
        const topRow = createIclassEl('div', 'flex flex-wrap items-start justify-between gap-2');
        const topLeft = document.createElement('div');
        const titleRow = createIclassEl('div', 'flex items-center gap-2');
        titleRow.appendChild(createIclassEl('span', 'font-serif font-bold text-base', asg.title));
        if (asg.weight) {
          titleRow.appendChild(createIclassEl(
            'span',
            'px-2 py-0.5 rounded bg-botanicalSage/15 text-botanicalSage font-mono text-[11px]',
            `佔總成績 ${asg.weight}%`
          ));
        }
        topLeft.append(titleRow, createIclassEl('p', 'text-taupeMuted text-xs mt-1', asg.content));

        const topRight = createIclassEl('div', 'text-right text-xs');
        topRight.appendChild(createIclassEl('div', 'font-mono text-burgundyAlert font-semibold', `截止：${asg.dueDate || '未限期'}`));
        if (isOwnerTeacher) {
          const delBtn = createIclassEl('button', 'text-[11px] text-burgundyAlert hover:underline mt-1', '刪除作業');
          delBtn.type = 'button';
          delBtn.addEventListener('click', () => deleteIclassItem(asg.id));
          topRight.appendChild(delBtn);
        }

        topRow.append(topLeft, topRight);
        card.appendChild(topRow);

        // 學生端：我的繳交與成績狀態
        if (isStudent) {
          const studentBox = createIclassEl('div', 'p-3.5 rounded-xl bg-white dark:bg-darkCard border border-hairline dark:border-darkBorder space-y-2.5');
          const statusHeader = createIclassEl('div', 'flex items-center justify-between');
          statusHeader.appendChild(createIclassEl('span', 'font-semibold text-xs', '我的繳交與成績狀態'));

          if (mySub) {
            const hasScore = mySub.score !== null && mySub.score !== undefined;
            statusHeader.appendChild(createIclassEl(
              'span',
              `px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${hasScore ? 'bg-botanicalSage text-white' : 'bg-antiqueGold/20 text-antiqueGoldDark'}`,
              hasScore ? `已批改：${mySub.score} 分` : '已繳交（待教師批改）'
            ));
          } else {
            statusHeader.appendChild(createIclassEl(
              'span',
              'px-2.5 py-0.5 rounded-full text-[11px] bg-burgundyAlert/15 text-burgundyAlert font-semibold',
              '尚未繳交'
            ));
          }
          studentBox.appendChild(statusHeader);

          if (mySub) {
            const mySubInfo = createIclassEl('div', 'text-xs text-taupeMuted space-y-1');
            const fileRow = document.createElement('div');
            fileRow.appendChild(document.createTextNode('已上傳檔案：'));
            fileRow.appendChild(createIclassEl('strong', '', mySub.fileName));
            fileRow.appendChild(document.createTextNode(`（${mySub.submittedAt}）`));
            mySubInfo.appendChild(fileRow);

            if (mySub.note) {
              mySubInfo.appendChild(createIclassEl('div', '', `繳交備註：${mySub.note}`));
            }
            if (mySub.feedback) {
              mySubInfo.appendChild(createIclassEl('div', 'p-2 rounded bg-botanicalSage/10 text-botanicalSageDark font-medium', `教師評語：${mySub.feedback}`));
            }
            studentBox.appendChild(mySubInfo);
          }

          const subForm = createIclassEl('form', 'flex flex-col sm:flex-row gap-2 pt-1');
          subForm.addEventListener('submit', e => submitStudentIclassAssignment(e, asg.id));

          const fileInput = document.createElement('input');
          fileInput.type = 'file';
          fileInput.name = 'file';
          fileInput.required = true;
          fileInput.className = 'text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-champagneCream file:text-espresso';

          const noteInput = document.createElement('input');
          noteInput.type = 'text';
          noteInput.name = 'note';
          noteInput.placeholder = '作業說明備註（選填）';
          noteInput.className = 'flex-1 px-3 py-1.5 rounded-lg bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder text-xs';

          const submitBtn = createIclassEl(
            'button',
            'px-4 py-1.5 rounded-lg bg-botanicalSage hover:bg-botanicalSageDark text-white text-xs font-semibold shrink-0',
            mySub ? '重新上傳更新' : '確認繳交作業'
          );
          submitBtn.type = 'submit';

          subForm.append(fileInput, noteInput, submitBtn);
          studentBox.appendChild(subForm);
          card.appendChild(studentBox);
        }

        // 教師端：學生繳交名單與線上批改給分
        if (isOwnerTeacher) {
          const teacherBox = createIclassEl('div', 'p-3.5 rounded-xl bg-white dark:bg-darkCard border border-hairline dark:border-darkBorder space-y-2.5');
          const tHeader = createIclassEl('div', 'flex items-center justify-between');
          tHeader.appendChild(createIclassEl('span', 'font-semibold text-xs', `學生繳交名單與線上批改給分（已交 ${subList.length} 人）`));

          const manualBtn = createIclassEl('button', 'text-xs text-antiqueGold hover:underline', '+ 依學號直接登錄成績');
          manualBtn.type = 'button';
          manualBtn.addEventListener('click', () => promptManualGrade(asg.id));
          tHeader.appendChild(manualBtn);
          teacherBox.appendChild(tHeader);

          if (subList.length === 0) {
            teacherBox.appendChild(createIclassEl('div', 'text-xs text-taupeMuted py-2', '目前尚無學生繳交此作業。'));
          } else {
            const subListDiv = createIclassEl('div', 'space-y-2');
            subList.forEach(sub => {
              const row = createIclassEl(
                'div',
                'p-2.5 rounded-lg bg-estateIvory/70 dark:bg-darkBg flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs'
              );

              const stuInfo = document.createElement('div');
              stuInfo.appendChild(createIclassEl('div', 'font-semibold', `${sub.studentName}（${sub.accountId}）`));
              stuInfo.appendChild(createIclassEl('div', 'text-taupeMuted', `檔案：${sub.fileName} ｜ 時間：${sub.submittedAt}`));
              if (sub.note) {
                stuInfo.appendChild(createIclassEl('div', 'text-taupeMuted', `學生備註：${sub.note}`));
              }

              const gradeCtrl = createIclassEl('div', 'flex items-center gap-1.5');
              const scoreInput = document.createElement('input');
              scoreInput.id = `gradeScore_${asg.id}_${sub.accountId}`;
              scoreInput.type = 'number';
              scoreInput.min = '0';
              scoreInput.max = '100';
              scoreInput.step = '0.5';
              scoreInput.value = sub.score !== null && sub.score !== undefined ? sub.score : '';
              scoreInput.placeholder = '分數';
              scoreInput.className = 'w-20 px-2 py-1.5 rounded border border-hairline dark:border-darkBorder bg-white dark:bg-darkCard font-mono text-right';

              const noteInput = document.createElement('input');
              noteInput.id = `gradeNote_${asg.id}_${sub.accountId}`;
              noteInput.type = 'text';
              noteInput.value = sub.feedback || '';
              noteInput.placeholder = '輸入評語...';
              noteInput.className = 'w-36 sm:w-44 px-2 py-1.5 rounded border border-hairline dark:border-darkBorder bg-white dark:bg-darkCard';

              const gradeBtn = createIclassEl('button', 'px-3 py-1.5 rounded bg-botanicalSage text-white font-semibold shrink-0', '給分');
              gradeBtn.type = 'button';
              gradeBtn.addEventListener('click', () => saveTeacherAssignmentGrade(asg.id, sub.accountId, sub.studentName));

              gradeCtrl.append(scoreInput, noteInput, gradeBtn);
              row.append(stuInfo, gradeCtrl);
              subListDiv.appendChild(row);
            });
            teacherBox.appendChild(subListDiv);
          }

          card.appendChild(teacherBox);
        }

        listDiv.appendChild(card);
      });
    }
    body.appendChild(listDiv);
  }

  if (window.lucide) lucide.createIcons({ root: document.getElementById('interactiveIclassModal') });
}

// 教師發布公告 / 教材 / 作業
async function submitNewIclassItem(e, kind) {
  e.preventDefault();
  if (!iclassState.courseId) return;

  let payload = { kind };
  if (kind === 'announcement') {
    payload.title = document.getElementById('icAnnTitle').value.trim();
    payload.content = document.getElementById('icAnnContent').value.trim();
    payload.isPinned = document.getElementById('icAnnPinned').checked;
  } else if (kind === 'material') {
    payload.title = document.getElementById('icMatTitle').value.trim();
    payload.dueDate = document.getElementById('icMatDue').value.trim();
    payload.content = document.getElementById('icMatContent').value.trim();
  } else if (kind === 'assignment') {
    payload.title = document.getElementById('icAsgTitle').value.trim();
    payload.dueDate = document.getElementById('icAsgDue').value;
    payload.weight = Number(document.getElementById('icAsgWeight').value || 0);
    payload.content = document.getElementById('icAsgContent').value.trim();
  }

  try {
    const res = await fetch(`/api/iclass/${encodeURIComponent(iclassState.courseId)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-User-Role': state.currentUser?.role || '',
        'X-User-Name': encodeURIComponent(state.currentUser?.name || '')
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '發布失敗');

    showToast('已成功發布並同步至學生端 iClass！', 'success');
    await reloadIclassItems();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteIclassItem(itemId) {
  if (!confirm('確定要刪除此筆 iClass 項目嗎？')) return;
  try {
    const res = await fetch(`/api/iclass/items/${encodeURIComponent(itemId)}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('刪除失敗');
    showToast('項目已刪除', 'success');
    await reloadIclassItems();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function downloadIclassMaterial(itemId) {
  const m = iclassState.items.find(x => x.id === itemId);
  const c = COURSES_DATA.find(x => x.id === iclassState.courseId);
  if (!m || !c) return;
  const text = `【北護大 iClass 數位教材講義】\n課程名稱：${c.code} ${c.title}\n授課教師：${c.instructor}\n教材單元：${m.dueDate || '一般單元'} - ${m.title}\n發布時間：${m.createdAt}\n----------------------------------------\n${m.content}`;
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${c.code}_${m.title.replace(/[^\w\u4e00-\u9fa5.-]/g, '_')}.txt`;
  a.click();
}

// 學生線上繳交作業
async function submitStudentIclassAssignment(e, itemId) {
  e.preventDefault();
  if (!state.currentUser || state.currentUser.role !== 'student') {
    showToast('請先登入學生帳號', 'error');
    return;
  }
  const fd = new FormData(e.target);
  const fileObj = fd.get('file');
  const note = String(fd.get('note') || '').trim();
  if (!fileObj || !fileObj.name) return;

  try {
    const res = await fetch(`/api/iclass/assignments/${encodeURIComponent(itemId)}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId: state.currentUser.accountId,
        studentName: state.currentUser.name,
        fileName: fileObj.name,
        note
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '繳交失敗');

    showToast(`作業「${fileObj.name}」已成功繳交至 iClass！`, 'success');
    await reloadIclassItems();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 教師批改給分
async function saveTeacherAssignmentGrade(itemId, studentAccountId, studentName) {
  const scoreInput = document.getElementById(`gradeScore_${itemId}_${studentAccountId}`);
  const noteInput = document.getElementById(`gradeNote_${itemId}_${studentAccountId}`);
  const scoreVal = scoreInput ? scoreInput.value.trim() : '';
  if (scoreVal === '' || isNaN(Number(scoreVal))) {
    showToast('請輸入有效的數字分數（0–100）', 'error');
    return;
  }

  try {
    const res = await fetch(`/api/iclass/assignments/${encodeURIComponent(itemId)}/grade`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId: studentAccountId,
        studentName,
        score: Number(scoreVal),
        feedback: noteInput ? noteInput.value.trim() : ''
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '給分失敗');

    showToast(`已登錄 ${studentName} 的作業成績：${scoreVal} 分`, 'success');
    await reloadIclassItems();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function promptManualGrade(itemId) {
  const acc = prompt('請輸入學生學號（例如 11214001）：');
  if (!acc || !acc.trim()) return;
  const sName = prompt('請輸入學生姓名（例如 陳怡君）：', '修課學生');
  const score = prompt('請輸入成績分數（0–100）：', '90');
  if (score === null || isNaN(Number(score))) return;
  const feedback = prompt('請輸入教師評語（選填）：', '表現良好，架構清晰。') || '';

  try {
    const res = await fetch(`/api/iclass/assignments/${encodeURIComponent(itemId)}/grade`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId: acc.trim(),
        studentName: (sName || acc).trim(),
        score: Number(score),
        feedback
      })
    });
    if (!res.ok) throw new Error('登錄成績失敗');
    showToast('成績已登錄並同步至學生端！', 'success');
    await reloadIclassItems();
  } catch (err) {
    showToast(err.message, 'error');
  }
}
