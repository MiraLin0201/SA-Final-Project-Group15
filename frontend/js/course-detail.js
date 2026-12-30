function escapeReviewHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const CLIENT_BANNED_WORDS = [
  '幹你', '幹您', '操你', '靠北', '靠杯', '媽的', '他媽', '智障', '白痴', '白癡',
  '腦殘', '低能', '去死', '垃圾老師', '廢物', '神經病', '混蛋', '王八蛋', '畜生',
  '妓女', '破麻', '婊子', '賤人', 'fuck', 'shit', 'bitch', 'asshole', 'idiot',
  '你媽', '肏你媽', '你他媽', '🖕', '💩', '幹你娘'
];

const REVIEW_PRESET_TAGS = [
  '點名不頻繁', '分組報告', '考試偏易', '收穫滿滿', '準時下課', '重視實作', '簡報清晰', '需花時間準備'
];

function openCourseDetail(id, event, options = {}) {
  if (event) event.stopPropagation();
  const c = COURSES_DATA.find(item => item.id === id);
  if (!c) return;

  const isNewCourse = state.activeDetailCourseId !== id;
  state.activeDetailCourseId = id;
  if (isNewCourse && !options.keepTab) {
    state.activeDrawerTab = 'plan';
    state.activeTrendMetric = 'rating';
    state.weeklyPlanCollapsed = false;
  }

  document.getElementById('drawerCourseCode').textContent = `${c.semester} · ${c.code}`;
  document.getElementById('drawerCourseDept').textContent = `${c.department} · ${c.instructor}`;

  const demoBadge = c.isDemoSyllabus
    ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-medium bg-antiqueGold/15 text-antiqueGoldDark dark:text-antiqueGoldLight border border-antiqueGold/30">示範內容</span>`
    : `<span class="px-2 py-0.5 rounded-full text-[10px] font-medium bg-champagneCream dark:bg-darkSurface text-taupeMuted border border-hairline dark:border-darkBorder">開課資料</span>`;

  document.getElementById('detailDrawerBody').innerHTML = `
    <div class="space-y-6">
      <div class="space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="font-serif font-bold text-xl sm:text-2xl">${c.title}</h2>
          ${demoBadge}
        </div>
        <p class="text-xs text-taupeMuted">${formatScheduleText(c.schedule)} ｜ ${c.location} ｜ ${c.credits.toFixed(1)} 學分</p>
        <div class="p-4 rounded-xl bg-white dark:bg-darkCard border border-hairline dark:border-darkBorder text-xs sm:text-sm leading-relaxed">
          <div class="text-[11px] font-semibold text-antiqueGold mb-1">課程簡介</div>
          ${c.summary || '教師尚未上傳'}
        </div>
      </div>

      <div class="border-b border-hairline dark:border-darkBorder flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar">
        <button id="drawerTab-plan" onclick="selectDrawerTab('plan')" class="drawer-tab-btn px-4 py-2.5 text-xs sm:text-sm font-medium border-b-2 transition-all active:scale-95 whitespace-nowrap">教學計畫</button>
        <button id="drawerTab-grading" onclick="selectDrawerTab('grading')" class="drawer-tab-btn px-4 py-2.5 text-xs sm:text-sm font-medium border-b-2 transition-all active:scale-95 whitespace-nowrap">計分方式</button>
        <button id="drawerTab-reviews" onclick="selectDrawerTab('reviews')" class="drawer-tab-btn px-4 py-2.5 text-xs sm:text-sm font-medium border-b-2 transition-all active:scale-95 whitespace-nowrap">修課評價 (${c.reviews.length})</button>
      </div>

      <div id="drawerTabPanelContainer" class="min-h-[260px]"></div>
    </div>
  `;

  const isTeacher = state.currentUser && state.currentUser.role === 'teacher';
  const isSelected = state.selectedCourseIds.includes(c.id);
  document.getElementById('detailDrawerFooter').innerHTML = `
    <span class="text-xs text-taupeMuted">餘額 ${Math.max(0, c.capacity - c.enrolled)} / ${c.capacity} 席</span>
    ${isTeacher ? `
      <span class="px-4 py-2 rounded-xl bg-champagneCream dark:bg-darkSurface border border-hairline dark:border-darkBorder text-taupeMuted text-xs font-medium">
        教師帳號僅供查詢
      </span>
    ` : `
      <button onclick="toggleCourseSelection('${c.id}'); openCourseDetail('${c.id}', null, { keepTab: true });" class="px-5 py-2 rounded-xl bg-antiqueGold hover:bg-antiqueGoldDark text-white text-xs font-medium transition-transform active:scale-95">
        ${isSelected ? '移出預選課表' : '加入預選課表'}
      </button>
    `}
  `;

  const backdrop = document.getElementById('detailDrawerBackdrop');
  backdrop.classList.remove('hidden');
  requestAnimationFrame(() => {
    document.getElementById('detailBackdropOverlay').classList.remove('opacity-0');
    document.getElementById('detailDrawerPanel').classList.remove('translate-x-full');
  });

  renderDrawerTabContent(c, options);
  if (window.lucide) lucide.createIcons();
}

function selectDrawerTab(tabName) {
  state.activeDrawerTab = tabName;
  const c = COURSES_DATA.find(item => item.id === state.activeDetailCourseId);
  if (!c) return;
  renderDrawerTabContent(c, { animateTrend: tabName === 'reviews' });
}

function toggleWeeklyPlanCollapse() {
  state.weeklyPlanCollapsed = !state.weeklyPlanCollapsed;
  const c = COURSES_DATA.find(item => item.id === state.activeDetailCourseId);
  if (c) renderDrawerTabContent(c, { keepTab: true });
}

function getReviewAuthorToken() {
  if (state.currentUser && (state.currentUser.accountId || state.currentUser.email || state.currentUser.name)) {
    return `user_${state.currentUser.accountId || state.currentUser.email || state.currentUser.name}`;
  }
  let token = localStorage.getItem('ntunhs_review_author_token');
  if (!token) {
    token = 'anon_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem('ntunhs_review_author_token', token);
  }
  return token;
}

function hasClientProfanity(text) {
  if (!text) return false;
  const normalized = String(text).toLowerCase().replace(/\s+/g, '');
  return CLIENT_BANNED_WORDS.some(w => normalized.includes(w));
}

function getReviewEditStatus(review) {
  const myToken = getReviewAuthorToken();
  if (!review.authorToken || review.authorToken !== myToken) {
    return { canModify: false, remainingText: '' };
  }
  const createdMs = Number(review.createdTs || 0) * 1000;
  if (!createdMs) return { canModify: false, remainingText: '' };
  const limitMs = 3 * 60 * 60 * 1000;
  const diffMs = Date.now() - createdMs;
  if (diffMs < 0 || diffMs > limitMs) {
    return { canModify: false, remainingText: '已超過 3 小時編刪時限' };
  }
  const leftMins = Math.max(1, Math.ceil((limitMs - diffMs) / 60000));
  const hrs = Math.floor(leftMins / 60);
  const mins = leftMins % 60;
  const remainingText = hrs > 0 ? `剩餘 ${hrs} 小時 ${mins} 分可編刪` : `剩餘 ${mins} 分鐘可編刪`;
  return { canModify: true, remainingText };
}

function toggleReviewTagChip(btn) {
  btn.classList.toggle('bg-antiqueGold');
  btn.classList.toggle('text-white');
  btn.classList.toggle('border-antiqueGold');
  btn.classList.toggle('bg-white');
  btn.classList.toggle('dark:bg-darkBg');
  btn.dataset.selected = btn.dataset.selected === 'true' ? 'false' : 'true';
}

function renderDrawerTabContent(course, options = {}) {
  if (trendChart) { trendChart.destroy(); trendChart = null; }
  if (radarChart) { radarChart.destroy(); radarChart = null; }
  if (gradingDoughnutChart) { gradingDoughnutChart.destroy(); gradingDoughnutChart = null; }
  if (window._planGradingChart) { window._planGradingChart.destroy(); window._planGradingChart = null; }
  if (window._planStarChart) { window._planStarChart.destroy(); window._planStarChart = null; }

  ['plan', 'grading', 'reviews'].forEach(t => {
    const btn = document.getElementById(`drawerTab-${t}`);
    if (!btn) return;
    const active = state.activeDrawerTab === t;
    btn.className = `drawer-tab-btn px-4 py-2.5 text-xs sm:text-sm font-medium border-b-2 transition-all active:scale-95 whitespace-nowrap ${
      active
        ? 'border-antiqueGold text-antiqueGold font-semibold'
        : 'border-transparent text-taupeMuted hover:text-espresso dark:hover:text-white'
    }`;
  });

  const container = document.getElementById('drawerTabPanelContainer');
  const hasPlanData = (course.objectives && course.objectives.length > 0) ||
                      (course.textbooks && course.textbooks.length > 0) ||
                      (course.weeklyPlan && course.weeklyPlan.length > 0);
  const gradingItems = Array.isArray(course.grading) ? course.grading : [];

  if (state.activeDrawerTab === 'plan') {
    const demoTag = course.isDemoSyllabus
      ? `<span class="ml-2 px-2 py-0.5 rounded-full text-[10px] bg-antiqueGold/15 text-antiqueGoldDark dark:text-antiqueGoldLight">示範內容</span>`
      : '';

    container.innerHTML = `
      <div class="space-y-5">
        ${!hasPlanData ? `
          <div class="p-6 rounded-2xl bg-white dark:bg-darkCard border border-hairline dark:border-darkBorder text-center space-y-1.5">
            <div class="font-serif font-semibold text-sm sm:text-base text-taupeMuted">教師尚未上傳教學計畫明細</div>
            <p class="text-xs text-taupeMuted">此課程目前尚未登錄課程目標、參考書目與逐週進度表（可由教務後台補登）。</p>
          </div>
        ` : `
          <div class="p-5 rounded-2xl bg-white dark:bg-darkCard border border-hairline dark:border-darkBorder space-y-2.5">
            <h3 class="font-serif font-bold text-sm sm:text-base flex items-center"><span>課程目標</span>${demoTag}</h3>
            ${course.objectives && course.objectives.length ? `
              <ol class="list-decimal pl-5 space-y-1.5 text-xs sm:text-sm leading-relaxed text-espresso/90 dark:text-champagneCream/90">
                ${course.objectives.map(obj => `<li>${obj}</li>`).join('')}
              </ol>
            ` : `<p class="text-xs text-taupeMuted">教師尚未上傳</p>`}
          </div>

          <div class="p-5 rounded-2xl bg-white dark:bg-darkCard border border-hairline dark:border-darkBorder space-y-2.5">
            <h3 class="font-serif font-bold text-sm sm:text-base flex items-center"><span>教科書與參考資料</span>${demoTag}</h3>
            ${course.textbooks && course.textbooks.length ? `
              <ul class="list-disc pl-5 space-y-1.5 text-xs sm:text-sm leading-relaxed text-espresso/90 dark:text-champagneCream/90">
                ${course.textbooks.map(tb => `<li>${tb}</li>`).join('')}
              </ul>
            ` : `<p class="text-xs text-taupeMuted">教師尚未上傳</p>`}
          </div>

          <div class="p-5 rounded-2xl bg-white dark:bg-darkCard border border-hairline dark:border-darkBorder space-y-3">
            <div class="flex items-center justify-between gap-2">
              <h3 class="font-serif font-bold text-sm sm:text-base flex items-center"><span>逐週進度表</span>${demoTag}</h3>
              <button type="button" onclick="toggleWeeklyPlanCollapse()" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-champagneCream/80 dark:bg-darkSurface border border-hairline dark:border-darkBorder text-xs font-medium hover:border-antiqueGold transition-transform active:scale-95">
                <i data-lucide="${state.weeklyPlanCollapsed ? 'chevron-down' : 'chevron-up'}" class="w-3.5 h-3.5 text-antiqueGold"></i>
                <span>${state.weeklyPlanCollapsed ? '展開進度表' : '收合進度表'}</span>
              </button>
            </div>

            ${!state.weeklyPlanCollapsed ? (
              course.weeklyPlan && course.weeklyPlan.length ? `
                <div class="overflow-x-auto border border-hairline dark:border-darkBorder rounded-xl">
                  <table class="w-full text-left text-xs">
                    <thead class="bg-champagneCream/80 dark:bg-darkSurface border-b border-hairline dark:border-darkBorder text-taupeMuted">
                      <tr><th class="p-2.5 w-28">週次</th><th class="p-2.5">主題</th><th class="p-2.5 w-36">教學方式</th></tr>
                    </thead>
                    <tbody class="divide-y divide-hairline dark:divide-darkBorder">
                      ${course.weeklyPlan.map(w => `
                        <tr>
                          <td class="p-2.5 font-mono font-semibold text-antiqueGold whitespace-nowrap">${w.week}</td>
                          <td class="p-2.5">${w.topic}</td>
                          <td class="p-2.5 text-taupeMuted">${w.method}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              ` : `<p class="text-xs text-taupeMuted">教師尚未上傳</p>`
            ) : `
              <div class="text-xs text-taupeMuted py-1">已收合逐週進度表（共 ${course.weeklyPlan?.length || 0} 個階段），點擊右上方按鈕可展開檢視。</div>
            `}
          </div>
        `}

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="p-4 rounded-2xl bg-white dark:bg-darkCard border border-hairline dark:border-darkBorder space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-antiqueGold">教師計分方式比例（圓餅圖）</span>
              <button type="button" onclick="selectDrawerTab('grading')" class="text-[11px] text-taupeMuted hover:text-antiqueGold underline">查看明細</button>
            </div>
            ${gradingItems.length > 0 ? `
              <div class="h-44 flex items-center justify-center"><canvas id="planGradingPieCanvas"></canvas></div>
            ` : `
              <div class="h-44 flex items-center justify-center text-xs text-taupeMuted">教師尚未設定計分比例</div>
            `}
          </div>

          <div class="p-4 rounded-2xl bg-white dark:bg-darkCard border border-hairline dark:border-darkBorder space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-botanicalSage">整體推薦星等分佈（滑鼠移入看幾星）</span>
              <button type="button" onclick="selectDrawerTab('reviews')" class="text-[11px] text-taupeMuted hover:text-botanicalSage underline">前往評價 (${course.reviews.length})</button>
            </div>
            <div class="h-44"><canvas id="planStarLineCanvas"></canvas></div>
          </div>
        </div>

        <div class="p-3.5 rounded-xl bg-champagneCream/70 dark:bg-darkSurface border border-hairline dark:border-darkBorder text-[11px] text-taupeMuted flex flex-wrap items-center justify-between gap-2">
          <span>• 評價規範：系統自動過濾不雅與人身攻擊字眼；留言發表後 <strong>3 小時內</strong> 可自由編輯或刪除，逾時即永久封存。</span>
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons();

    requestAnimationFrame(() => {
      if (gradingItems.length > 0) {
        renderPieChartOnCanvas('planGradingPieCanvas', gradingItems, '_planGradingChart');
      }
      renderStarDistributionLineChart('planStarLineCanvas', course, '_planStarChart', 'rating');
    });

  } else if (state.activeDrawerTab === 'grading') {
    if (gradingItems.length === 0) {
      container.innerHTML = `
        <div class="p-8 rounded-2xl bg-white dark:bg-darkCard border border-hairline dark:border-darkBorder text-center space-y-2">
          <div class="font-serif font-semibold text-base text-taupeMuted">教師尚未上傳計分方式</div>
          <p class="text-xs text-taupeMuted">此課程尚未提供評分項目與比例明細（可由教務後台設定）。</p>
        </div>
      `;
      return;
    }

    const totalPct = itemsTotalPercentage(gradingItems);
    const isValid100 = Math.abs(totalPct - 100) < 0.001;
    const demoTag = course.isDemoSyllabus
      ? `<span class="ml-2 px-2 py-0.5 rounded-full text-[10px] bg-antiqueGold/15 text-antiqueGoldDark dark:text-antiqueGoldLight">示範內容</span>`
      : '';

    container.innerHTML = `
      <div class="space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="font-serif font-bold text-sm sm:text-base flex items-center"><span>教師計分方式與配分比例</span>${demoTag}</h3>
          <span class="px-2.5 py-1 rounded-full text-xs font-mono font-semibold ${isValid100 ? 'bg-botanicalSage/15 text-botanicalSage dark:text-emerald-300' : 'bg-burgundyAlert/15 text-burgundyAlert'}">
            比例合計：${totalPct}% ${isValid100 ? '（符合 100%）' : '（需調整為 100%）'}
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div class="p-4 rounded-2xl bg-white dark:bg-darkCard border border-hairline dark:border-darkBorder h-60 flex items-center justify-center">
            <canvas id="gradingDoughnutCanvas"></canvas>
          </div>

          <div class="overflow-x-auto border border-hairline dark:border-darkBorder rounded-2xl bg-white dark:bg-darkCard">
            <table class="w-full text-left text-xs">
              <thead class="bg-champagneCream/80 dark:bg-darkSurface border-b border-hairline dark:border-darkBorder text-taupeMuted">
                <tr><th class="p-3">評分項目</th><th class="p-3 w-20 text-right">百分比</th><th class="p-3">說明</th></tr>
              </thead>
              <tbody class="divide-y divide-hairline dark:divide-darkBorder">
                ${gradingItems.map((g, idx) => {
                  const dotColors = document.documentElement.classList.contains('dark') ? ['#D4AF37', '#6EE7B7', '#FCA5A5', '#93C5FD', '#C4B5FD'] : ['#A68A5B', '#4E6354', '#8C3B3B', '#686058', '#C8A97E'];
                  return `
                    <tr>
                      <td class="p-3 font-medium"><span class="inline-block w-2 h-2 rounded-full mr-1.5" style="background:${dotColors[idx % dotColors.length]}"></span>${g.item}</td>
                      <td class="p-3 text-right font-mono font-bold text-antiqueGold">${g.percentage}%</td>
                      <td class="p-3 text-taupeMuted">${g.note || ''}</td>
                    </tr>
                  `;
                }).join('')}
                <tr class="bg-champagneCream/50 dark:bg-darkSurface/60 font-semibold">
                  <td class="p-3">合計</td>
                  <td class="p-3 text-right font-mono ${isValid100 ? 'text-botanicalSage' : 'text-burgundyAlert'}">${totalPct}%</td>
                  <td class="p-3 text-[11px] text-taupeMuted">${isValid100 ? '配分總計 100%' : '配分總計非 100%'}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    requestAnimationFrame(() => renderGradingDoughnut(gradingItems));

  } else if (state.activeDrawerTab === 'reviews') {
    const isTeacher = state.currentUser && state.currentUser.role === 'teacher';
    const isRatingSelected = (state.activeTrendMetric || 'rating') === 'rating';
    const avgRating = course.reviews.length
      ? (course.reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / course.reviews.length).toFixed(1)
      : '0.0';
    const avgFriendly = course.reviews.length
      ? (course.reviews.reduce((s, r) => s + Number(r.sweetness || 0), 0) / course.reviews.length).toFixed(1)
      : '0.0';

    container.innerHTML = `
      <div class="space-y-6">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="p-4 rounded-2xl bg-white dark:bg-darkCard border border-hairline dark:border-darkBorder space-y-3">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-semibold text-antiqueGold">整體推薦程度星等折線圖（均分 ${avgRating}★）</span>
              <span class="text-[10px] text-taupeMuted">滑鼠移至節點查看幾星</span>
            </div>

            <div class="relative grid grid-cols-2 p-1 rounded-xl bg-champagneCream dark:bg-darkSurface border border-hairline dark:border-darkBorder">
              <div id="trendSlidingThumb" class="absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-lg transition-transform duration-300 ease-out pointer-events-none shadow-xs ${
                isRatingSelected ? 'translate-x-0 bg-antiqueGold' : 'translate-x-full bg-botanicalSage'
              }"></div>
              <button type="button" onclick="switchTrendMetric('rating')" class="relative z-10 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 active:scale-95 ${
                isRatingSelected ? 'text-white font-semibold' : 'text-taupeMuted hover:text-espresso dark:hover:text-white'
              }">整體推薦（${avgRating}★）</button>
              <button type="button" onclick="switchTrendMetric('sweetness')" class="relative z-10 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 active:scale-95 ${
                !isRatingSelected ? 'text-white font-semibold' : 'text-taupeMuted hover:text-espresso dark:hover:text-white'
              }">評分友善度（${avgFriendly}★）</button>
            </div>

            <div id="trendChartSweepWrapper" class="h-44 ${options.animateTrend ? 'chart-sweep-anim' : ''}">
              <canvas id="trendLineChart"></canvas>
            </div>
          </div>

          <div class="p-4 rounded-2xl bg-white dark:bg-darkCard border border-hairline dark:border-darkBorder space-y-2">
            <div class="text-xs font-semibold text-botanicalSage flex items-center justify-between">
              <span>課程四維度綜合指標雷達圖</span>
              <span class="text-[10px] text-taupeMuted">滿分 5.0</span>
            </div>
            <div class="h-52"><canvas id="dimensionRadarChart"></canvas></div>
          </div>
        </div>

        ${isTeacher ? `
          <div class="p-5 rounded-2xl bg-champagneCream/60 dark:bg-darkSurface border border-hairline dark:border-darkBorder text-center text-xs text-taupeMuted">
            教師帳號僅供瀏覽修課評價，無法發表評價。
          </div>
        ` : `
          <form id="newReviewForm" onsubmit="submitCourseReview(event)" class="p-4 sm:p-5 rounded-2xl bg-champagneCream/60 dark:bg-darkCard border border-hairline dark:border-darkBorder space-y-3.5 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-bold text-sm">發表修課評價（需登入帳號）</span>
              <span class="text-[11px] text-taupeMuted">發表後 3 小時內可修改或刪除；嚴禁不雅攻擊字眼</span>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <label class="font-medium">整體推薦 (1-5)
                <input id="rvRating" type="number" step="0.5" min="1" max="5" value="5" class="w-full mt-1 p-1.5 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
              </label>
              <label class="font-medium">評分友善度 (1-5)
                <input id="rvSweet" type="number" step="1" min="1" max="5" value="5" class="w-full mt-1 p-1.5 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
              </label>
              <label class="font-medium">課程負擔適中度 (1-5)
                <input id="rvWork" type="number" step="1" min="1" max="5" value="4" class="w-full mt-1 p-1.5 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
              </label>
              <label class="font-medium">教學清晰度 (1-5)
                <input id="rvClarity" type="number" step="1" min="1" max="5" value="5" class="w-full mt-1 p-1.5 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" />
              </label>
            </div>

            <div class="space-y-1.5">
              <span class="text-taupeMuted font-medium">課程特色快捷標籤（可複選）：</span>
              <div id="rvTagChips" class="flex flex-wrap gap-1.5">
                ${REVIEW_PRESET_TAGS.map(tag => `
                  <button type="button" data-tag="${tag}" data-selected="false" onclick="toggleReviewTagChip(this)"
                    class="px-2.5 py-1 rounded-full border border-hairline dark:border-darkBorder bg-white dark:bg-darkBg text-[11px] transition-colors">
                    + ${tag}
                  </button>
                `).join('')}
              </div>
            </div>

            <textarea id="rvComment" rows="2" required placeholder="寫下你的修課心得、評分方式或作業建議（請保持理性友善，系統將自動過濾不當字眼）..." class="w-full p-2.5 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder"></textarea>

            <div class="flex flex-wrap items-center justify-between gap-2">
              <label class="inline-flex items-center gap-1.5 cursor-pointer select-none text-xs text-espresso dark:text-champagneCream">
                <input id="rvAnonymous" type="checkbox" checked class="w-4 h-4 accent-[#4E6354]" />
                <span>以「匿名同學」發表（隱藏真實姓名）</span>
              </label>
              <span id="rvProfanityWarning" class="text-[11px] text-burgundyAlert font-medium hidden">偵測到不雅或攻擊性字眼，請修改後再送出！</span>
              <button id="rvSubmitBtn" type="submit" class="ml-auto px-4 py-2 rounded-lg bg-botanicalSage text-white font-medium transition-transform active:scale-95 disabled:opacity-50">
                送出評價並即時更新圖表
              </button>
            </div>
          </form>
        `}

        <div class="space-y-2.5">
          <div class="font-serif font-bold text-sm">修課學生評價紀錄（${course.reviews.length} 則）</div>
          ${course.reviews.length ? course.reviews.map(r => {
            const editStatus = getReviewEditStatus(r);
            const isEditing = state.editingReviewId === r.id;
            const tagsHtml = (r.tags && r.tags.length)
              ? `<div class="flex flex-wrap gap-1 pt-1">${r.tags.map(t => `<span class="px-2 py-0.5 rounded-full bg-antiqueGold/10 text-antiqueGoldDark dark:text-antiqueGoldLight text-[10px]">#${escapeReviewHtml(t)}</span>`).join('')}</div>`
              : '';

            if (isEditing) {
              return `
                <div class="p-4 rounded-xl bg-champagneCream/70 dark:bg-darkSurface border-2 border-antiqueGold text-xs space-y-2.5">
                  <div class="flex items-center justify-between font-bold text-antiqueGold">
                    <span>編輯我的評價（${editStatus.remainingText}）</span>
                    <button type="button" onclick="cancelEditReview()" class="text-taupeMuted hover:text-espresso">取消</button>
                  </div>
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <label>整體推薦<input id="editRvRating-${r.id}" type="number" step="0.5" min="1" max="5" value="${r.rating}" class="w-full mt-1 p-1 rounded bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" /></label>
                    <label>評分友善度<input id="editRvSweet-${r.id}" type="number" min="1" max="5" value="${r.sweetness}" class="w-full mt-1 p-1 rounded bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" /></label>
                    <label>負擔適中<input id="editRvWork-${r.id}" type="number" min="1" max="5" value="${r.workload}" class="w-full mt-1 p-1 rounded bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" /></label>
                    <label>教學清晰<input id="editRvClarity-${r.id}" type="number" min="1" max="5" value="${r.clarity || 5}" class="w-full mt-1 p-1 rounded bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder" /></label>
                  </div>
                  <textarea id="editRvComment-${r.id}" rows="2" class="w-full p-2 rounded-lg bg-white dark:bg-darkBg border border-hairline dark:border-darkBorder">${escapeReviewHtml(r.comment)}</textarea>
                  <div class="flex justify-end gap-2">
                    <button type="button" onclick="cancelEditReview()" class="px-3 py-1.5 rounded-lg border border-hairline dark:border-darkBorder">取消</button>
                    <button type="button" onclick="saveEditedReview('${r.id}')" class="px-3.5 py-1.5 rounded-lg bg-antiqueGold text-white font-medium">儲存修改</button>
                  </div>
                </div>
              `;
            }

            return `
              <div class="p-3.5 rounded-xl bg-white dark:bg-darkCard border border-hairline dark:border-darkBorder text-xs space-y-1.5">
                <div class="flex flex-wrap items-center justify-between gap-2 text-taupeMuted">
                  <span>${escapeReviewHtml(r.dept)} · ${escapeReviewHtml(r.author || '匿名同學')}（${escapeReviewHtml(r.semester)}）<span class="ml-1.5 text-[10px]">${escapeReviewHtml(r.date || '')}</span></span>
                  <span class="text-antiqueGold font-bold">推薦 ${r.rating}★ ｜ 評分友善度 ${r.sweetness}★ ｜ 負擔適中 ${r.workload}★</span>
                </div>
                <p class="pt-0.5 leading-relaxed text-espresso dark:text-champagneCream">${escapeReviewHtml(r.comment)}</p>
                ${tagsHtml}
                <div class="pt-1.5 mt-1 border-t border-hairline/60 dark:border-darkBorder flex items-center justify-between text-[11px]">
                  <span class="${editStatus.canModify ? 'text-botanicalSage font-medium' : 'text-taupeMuted'}">${editStatus.remainingText || ''}</span>
                  <div class="flex items-center gap-2">
                    ${editStatus.canModify ? `
                      <button type="button" onclick="startEditReview('${r.id}')" class="px-2.5 py-1 rounded bg-champagneCream dark:bg-darkSurface hover:text-antiqueGold font-medium transition-colors">編輯</button>
                      <button type="button" onclick="deleteCourseReview('${r.id}')" class="px-2.5 py-1 rounded bg-burgundyAlert/10 text-burgundyAlert hover:bg-burgundyAlert hover:text-white font-medium transition-colors">刪除</button>
                    ` : `
                      <button type="button" onclick="reportCourseReview('${r.id}')" class="px-2.5 py-1 rounded border border-hairline dark:border-darkBorder text-taupeMuted hover:text-burgundyAlert hover:border-burgundyAlert/60 font-medium transition-colors">檢舉</button>
                    `}
                  </div>
                </div>
              </div>
            `;
          }).join('') : `<div class="p-4 rounded-xl bg-white dark:bg-darkCard border border-hairline dark:border-darkBorder text-xs text-taupeMuted text-center">目前尚無學生評價紀錄，歡迎成為第一位分享心得的同學！</div>`}
        </div>
      </div>
    `;

    requestAnimationFrame(() => renderReviewCharts(course, { animateTrend: options.animateTrend }));
  }
}

function itemsTotalPercentage(items) {
  return items.reduce((sum, item) => sum + Number(item.percentage || 0), 0);
}

function switchTrendMetric(metric) {
  state.activeTrendMetric = metric;
  const c = COURSES_DATA.find(item => item.id === state.activeDetailCourseId);
  if (!c) return;

  const thumb = document.getElementById('trendSlidingThumb');
  if (thumb) {
    thumb.className = `absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-lg transition-transform duration-300 ease-out pointer-events-none shadow-xs ${
      metric === 'rating' ? 'translate-x-0 bg-antiqueGold' : 'translate-x-full bg-botanicalSage'
    }`;
  }

  renderDrawerTabContent(c, { keepTab: true, animateTrend: true });
}

function renderPieChartOnCanvas(canvasId, items, instanceKey) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  if (window[instanceKey]) {
    window[instanceKey].destroy();
    window[instanceKey] = null;
  }

  const isDark = document.documentElement.classList.contains('dark');
  const txtColor = isDark ? '#FAFAFA' : '#231F20';
  const borderCol = isDark ? '#18181B' : '#FFFFFF';
  const palette = isDark
    ? ['#D4AF37', '#6EE7B7', '#FCA5A5', '#93C5FD', '#C4B5FD']
    : ['#A68A5B', '#4E6354', '#8C3B3B', '#686058', '#C8A97E'];

  window[instanceKey] = new Chart(canvas.getContext('2d'), {
    type: 'pie',
    data: {
      labels: items.map(i => i.item),
      datasets: [{
        data: items.map(i => Number(i.percentage || 0)),
        backgroundColor: items.map((_, idx) => palette[idx % palette.length]),
        borderColor: borderCol,
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: txtColor, boxWidth: 10, font: { size: 10 } }
        },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.label}：佔 ${ctx.parsed}%`
          }
        }
      }
    }
  });
}

function renderGradingDoughnut(items) {
  renderPieChartOnCanvas('gradingDoughnutCanvas', items, 'gradingDoughnutChart');
}

function renderStarDistributionLineChart(canvasId, course, instanceKey, metric = 'rating', animate = false) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  if (window[instanceKey]) {
    window[instanceKey].destroy();
    window[instanceKey] = null;
  }

  const isDark = document.documentElement.classList.contains('dark');
  const txtColor = isDark ? '#FAFAFA' : '#231F20';
  const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
  const strokeColor = metric === 'rating'
    ? (isDark ? '#D4AF37' : '#A68A5B')
    : (isDark ? '#6EE7B7' : '#4E6354');

  const starBuckets = [1, 2, 3, 4, 5];
  const counts = starBuckets.map(star =>
    (course.reviews || []).filter(r => Math.round(Number(r[metric] || 0)) === star).length
  );
  const totalReviews = (course.reviews || []).length;

  window[instanceKey] = new Chart(canvas.getContext('2d'), {
    type: 'line',
    data: {
      labels: ['1 ★', '2 ★', '3 ★', '4 ★', '5 ★'],
      datasets: [{
        label: metric === 'rating' ? '整體推薦星等分佈' : '評分友善度星等分佈',
        data: counts,
        borderColor: strokeColor,
        backgroundColor: isDark ? 'rgba(212, 175, 55, 0.18)' : 'rgba(166, 138, 91, 0.18)',
        pointBackgroundColor: strokeColor,
        pointBorderColor: isDark ? '#1E1C1A' : '#FFFFFF',
        pointBorderWidth: 2,
        pointRadius: 5,
        pointHoverRadius: 7,
        borderWidth: 2.5,
        tension: 0.3,
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      animation: { duration: animate ? 500 : 250 },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { stepSize: 1, precision: 0, color: txtColor },
          grid: { color: gridColor }
        },
        x: {
          ticks: { color: txtColor, font: { weight: 'bold' } },
          grid: { color: gridColor }
        }
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: items => {
              const starNum = items[0].dataIndex + 1;
              const metricName = metric === 'rating' ? '整體推薦度' : '評分友善度';
              return `★ ${starNum} 星評價（${metricName}）`;
            },
            label: ctx => {
              const cnt = ctx.parsed.y;
              const pct = totalReviews > 0 ? Math.round((cnt / totalReviews) * 100) : 0;
              return ` 共 ${cnt} 則學生評價（佔 ${pct}%）`;
            }
          }
        }
      }
    }
  });
}

function renderReviewCharts(course, options = {}) {
  const radarCanvas = document.getElementById('dimensionRadarChart');
  if (!radarCanvas) return;

  if (radarChart) { radarChart.destroy(); radarChart = null; }

  const wrapper = document.getElementById('trendChartSweepWrapper');
  if (wrapper && options.animateTrend) {
    wrapper.classList.remove('chart-sweep-anim');
    void wrapper.offsetWidth;
    wrapper.classList.add('chart-sweep-anim');
  }

  const metric = state.activeTrendMetric === 'sweetness' ? 'sweetness' : 'rating';
  renderStarDistributionLineChart('trendLineChart', course, 'trendChart', metric, options.animateTrend);

  const isDark = document.documentElement.classList.contains('dark');
  const txtColor = isDark ? '#FAFAFA' : '#231F20';
  const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';

  const count = course.reviews.length || 1;
  const avg = key => Number((course.reviews.reduce((s, r) => s + Number(r[key] || 0), 0) / count).toFixed(2));
  radarChart = new Chart(radarCanvas.getContext('2d'), {
    type: 'radar',
    data: {
      labels: ['整體推薦', '評分友善度', '負擔適中度', '教學清晰度'],
      datasets: [{
        label: '平均指標',
        data: course.reviews.length ? [avg('rating'), avg('sweetness'), avg('workload'), avg('clarity')] : [0, 0, 0, 0],
        borderColor: isDark ? '#FAFAFA' : '#A68A5B',
        backgroundColor: isDark ? 'rgba(250, 250, 250, 0.25)' : 'rgba(166, 138, 91, 0.25)'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        r: {
          min: 0,
          max: 5,
          ticks: { display: false },
          pointLabels: { color: txtColor, font: { size: 10 } },
          grid: { color: gridColor }
        }
      },
      plugins: { legend: { display: false } }
    }
  });
}

function startEditReview(reviewId) {
  state.editingReviewId = reviewId;
  const course = COURSES_DATA.find(c => c.id === state.activeDetailCourseId);
  if (course) renderDrawerTabContent(course);
}

function cancelEditReview() {
  state.editingReviewId = null;
  const course = COURSES_DATA.find(c => c.id === state.activeDetailCourseId);
  if (course) renderDrawerTabContent(course);
}

async function saveEditedReview(reviewId) {
  const course = COURSES_DATA.find(c => c.id === state.activeDetailCourseId);
  if (!course) return;

  const comment = document.getElementById(`editRvComment-${reviewId}`).value.trim();
  if (!comment) {
    showToast('修課心得不可為空白', 'error');
    return;
  }
  if (hasClientProfanity(comment)) {
    showToast('修改內容包含不雅或人身攻擊字眼，系統已攔截！', 'error');
    return;
  }

  const existing = course.reviews.find(r => r.id === reviewId);
  const payload = {
    authorToken: getReviewAuthorToken(),
    rating: Number(document.getElementById(`editRvRating-${reviewId}`).value || 5),
    sweetness: Number(document.getElementById(`editRvSweet-${reviewId}`).value || 5),
    workload: Number(document.getElementById(`editRvWork-${reviewId}`).value || 4),
    clarity: Number(document.getElementById(`editRvClarity-${reviewId}`).value || 5),
    comment,
    tags: existing ? (existing.tags || []) : []
  };

  try {
    const res = await fetch(`/api/courses/${encodeURIComponent(course.id)}/reviews/${encodeURIComponent(reviewId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const updated = await res.json();
    if (!res.ok) throw new Error(updated.detail || '修改評價失敗');

    const idx = course.reviews.findIndex(r => r.id === reviewId);
    if (idx !== -1) course.reviews[idx] = updated;
    state.editingReviewId = null;
    renderDrawerTabContent(course, { animateTrend: true });
    renderCourses();
    showToast('評價已成功更新！', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteCourseReview(reviewId) {
  if (!confirm('確定要刪除這則修課評價嗎？（僅發表後 3 小時內可刪除）')) return;
  const course = COURSES_DATA.find(c => c.id === state.activeDetailCourseId);
  if (!course) return;

  try {
    const res = await fetch(`/api/courses/${encodeURIComponent(course.id)}/reviews/${encodeURIComponent(reviewId)}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ authorToken: getReviewAuthorToken() })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '刪除評價失敗');

    course.reviews = course.reviews.filter(r => r.id !== reviewId);
    renderDrawerTabContent(course, { animateTrend: true });
    renderCourses();
    showToast('已成功刪除該則評價！', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function submitCourseReview(event) {
  event.preventDefault();
  if (!state.currentUser) {
    showToast('請先登入帳號後再發表修課評價', 'error');
    handleAuthClick();
    return;
  }
  if (state.currentUser.role === 'teacher') {
    showToast('教師帳號無法發表課程評價', 'info');
    return;
  }

  const course = COURSES_DATA.find(c => c.id === state.activeDetailCourseId);
  if (!course) return;

  const commentInput = document.getElementById('rvComment');
  const warnEl = document.getElementById('rvProfanityWarning');
  const submitBtn = document.getElementById('rvSubmitBtn');
  const comment = commentInput.value.trim();

  if (!comment) {
    showToast('請填寫修課心得內容', 'error');
    return;
  }

  if (hasClientProfanity(comment)) {
    if (warnEl) warnEl.classList.remove('hidden');
    showToast('留言包含不雅或攻擊字眼，系統已自動阻擋！', 'error');
    return;
  }
  if (warnEl) warnEl.classList.add('hidden');

  const selectedTags = Array.from(document.querySelectorAll('#rvTagChips button[data-selected="true"]'))
    .map(btn => btn.dataset.tag);

  const isAnonymousEl = document.getElementById('rvAnonymous');
  const isAnonymous = isAnonymousEl ? isAnonymousEl.checked : true;

  const payload = {
    dept: state.currentUser.department || course.department || '全校學生',
    semester: course.semester || '115-2',
    author: state.currentUser.name || '匿名同學',
    isAnonymous,
    authorToken: getReviewAuthorToken(),
    rating: Number(document.getElementById('rvRating').value || 5),
    sweetness: Number(document.getElementById('rvSweet').value || 5),
    workload: Number(document.getElementById('rvWork').value || 4),
    clarity: Number(document.getElementById('rvClarity').value || 5),
    tags: selectedTags,
    comment
  };

  submitBtn.disabled = true;
  submitBtn.textContent = '送出中...';

  try {
    const res = await fetch(`/api/courses/${encodeURIComponent(course.id)}/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const savedReview = await res.json();
    if (!res.ok) throw new Error(savedReview.detail || '送出評價失敗');

    course.reviews.unshift(savedReview);
    renderDrawerTabContent(course, { animateTrend: true });
    renderCourses();
    showToast('評價已成功儲存並即時更新圖表！', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = '送出評價並即時更新圖表';
    }
  }
}

async function reportCourseReview(reviewId) {
  const course = COURSES_DATA.find(c => c.id === state.activeDetailCourseId);
  if (!course) return;

  const existing = document.getElementById('customReportModal');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'customReportModal';
  modal.className = 'fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs';
  modal.innerHTML = `
    <div class="bg-white dark:bg-darkCard rounded-2xl border border-antiqueGold/60 max-w-md w-full p-6 space-y-4 shadow-2xl text-xs sm:text-sm">
      <div class="flex items-center justify-between">
        <div>
          <div class="font-mono text-[10px] tracking-widest text-burgundyAlert uppercase">REPORT REVIEW</div>
          <h3 class="font-serif font-bold text-lg">檢舉不當修課評價</h3>
        </div>
        <button type="button" onclick="document.getElementById('customReportModal').remove()" class="p-1 text-taupeMuted hover:text-espresso">
          <i data-lucide="x" class="w-5 h-5"></i>
        </button>
      </div>
      <div class="space-y-3">
        <div>
          <label class="block text-taupeMuted mb-1">檢舉原因</label>
          <select id="reportReasonSelect" class="w-full px-3.5 py-2 rounded-xl bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder focus:outline-none focus:border-antiqueGold">
            <option value="不雅言論或人身攻擊">不雅言論或人身攻擊</option>
            <option value="廣告、洗版或無關內容">廣告、洗版或無關內容</option>
            <option value="惡意抹黑或不實資訊">惡意抹黑或不實資訊</option>
            <option value="其他違規情事">其他違規情事</option>
          </select>
        </div>
        <div>
          <label class="block text-taupeMuted mb-1">補充說明（選填）</label>
          <textarea id="reportReasonNote" rows="3" placeholder="可簡短說明檢舉原因..." class="w-full px-3.5 py-2 rounded-xl bg-estateIvory dark:bg-darkBg border border-hairline dark:border-darkBorder focus:outline-none focus:border-antiqueGold"></textarea>
        </div>
      </div>
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="document.getElementById('customReportModal').remove()" class="px-4 py-2 rounded-xl border border-hairline dark:border-darkBorder hover:bg-champagneCream/60">取消</button>
        <button type="button" id="confirmReportBtn" class="px-4 py-2 rounded-xl bg-burgundyAlert text-white font-semibold hover:opacity-90">送出檢舉</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  if (window.lucide) lucide.createIcons({ root: modal });

  modal.querySelector('#confirmReportBtn').onclick = async () => {
    const baseReason = document.getElementById('reportReasonSelect').value;
    const note = document.getElementById('reportReasonNote').value.trim();
    const reason = note ? `${baseReason}（${note}）` : baseReason;

    try {
      const res = await fetch(`/api/courses/${encodeURIComponent(course.id)}/reviews/${encodeURIComponent(reviewId)}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason,
          reporterId: (state.currentUser && state.currentUser.accountId) || 'anonymous'
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || '檢舉送出失敗');
      modal.remove();
      showToast('已收到您的檢舉，系統將通知管理員進行審核。', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

function closeCourseDetail() {
  if (trendChart) { trendChart.destroy(); trendChart = null; }
  if (radarChart) { radarChart.destroy(); radarChart = null; }
  if (gradingDoughnutChart) { gradingDoughnutChart.destroy(); gradingDoughnutChart = null; }
  state.activeDetailCourseId = null;

  document.getElementById('detailBackdropOverlay').classList.add('opacity-0');
  document.getElementById('detailDrawerPanel').classList.add('translate-x-full');
  setTimeout(() => document.getElementById('detailDrawerBackdrop').classList.add('hidden'), 350);
}
