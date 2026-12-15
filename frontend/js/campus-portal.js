/* Campus Portal extension. All private data and transactions are explicitly local demo data. */
(() => {
 const links={iclass:'https://iclass.ntunhs.edu.tw/',portfolio:'https://system8.ntunhs.edu.tw/myNTUNHS_student/Modules/Main/Index_student.aspx?first=true',library:'https://ntunhs.ent.sirsi.net/client/zh_TW/lib',calendar:'https://reg-acad.ntunhs.edu.tw/p/412-1039-255.php?Lang=zh-tw',leave:'https://assistance-osa.ntunhs.edu.tw/p/404-1042-57493.php',micro:'https://microclass.ntunhs.edu.tw/',rooms:'https://cbsjgs.ntunhs.edu.tw/',student:'https://www.ntunhs.edu.tw/p/412-1000-119.php?Lang=zh-tw',imedia:'https://imedia.ntunhs.edu.tw/',mail:'https://webmail.ntunhs.edu.tw/'};
 const $=id=>document.getElementById(id), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const icon=n=>`<i data-lucide="${n}"></i>`, act=(label,action,arg='',primary=false)=>`<button type="button" class="cp-btn ${primary?'primary':''}" data-cp="${action}" data-arg="${esc(arg)}">${label}</button>`, link=(name,key)=>`<a class="cp-btn" href="${links[key]}" target="_blank" rel="noopener noreferrer">${esc(name)} ${icon('external-link')}</a>`;
 const date=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`, plus=(n,base=new Date())=>{let d=new Date(base);d.setDate(d.getDate()+n);return date(d)}, today=date();
 const source=()=>COURSES_DATA.filter(c=>c.status==='active'), course=id=>COURSES_DATA.find(c=>c.id===id), ct=id=>course(id)?.title||'課程已移除';

 const formal=()=>{
   const selected=(state.selectedCourseIds||[]).map(course).filter(Boolean);
   if(selected.length>0)return selected;
   return ['NUR101','HCM302','GEN118'].map(course).filter(Boolean);
 };

 // 依登入學生帳號動態載入後端 SQLite 個人歷年成績單
 let userGradesCache = [];
 let loadedGradesAccountId = '';

 async function syncUserGradesFromServer() {
   const acc = state.currentUser?.role === 'student' ? state.currentUser.accountId : '';
   if (!acc) {
     userGradesCache = [];
     loadedGradesAccountId = '';
     return;
   }
   if (acc === loadedGradesAccountId) return;
   loadedGradesAccountId = acc;
   try {
     const res = await fetch(`/api/users/${encodeURIComponent(acc)}/grades`);
     if (res.ok) {
       userGradesCache = await res.json();
       render();
     }
   } catch (e) {
     console.warn('載入學生成績單失敗', e);
   }
 }

 const allowed=()=>state.currentUser?.role==='student';
 let view='home', sub='courses', libMode='all', query='', filterCourse='all', calMonth=new Date(), calDay=today, calMode='month', noticesFilter='all', db=null, dbKey='';
 const initial=()=>({assignments:[{id:'a1',course:'NUR101',title:'臨床評估個案報告',due:plus(2),file:''},{id:'a2',course:'HCM302',title:'長照政策分析簡報',due:plus(5),file:''},{id:'a3',course:'GEN118',title:'生命倫理閱讀反思',due:plus(8),file:''}],loans:[{id:'NUR101:0',due:plus(6),renewed:false},{id:'GEN118:0',due:plus(12),renewed:false}],reservations:[],leaves:[],micro:[],rooms:[],events:[],read:[],extra:[]});
 function data(){const key=state.currentUser?.accountId||'';if(key!==dbKey||!db){dbKey=key;db=initial();if(key)try{const stored=localStorage.getItem('ntunhs_campus_v1_'+key);if(stored)db={...db,...JSON.parse(stored)}}catch(e){}}return db}
 function save(){if(dbKey)try{localStorage.setItem('ntunhs_campus_v1_'+dbKey,JSON.stringify(db))}catch(e){showToast('瀏覽器無法儲存，變更僅保留至關閉頁面','info')}}
 function notify(title,desc,src){data().extra.unshift({id:'n'+Date.now()+Math.random().toString(36).slice(2,6),title,desc,src});save()}
 function notices(){const d=data();return [...d.extra,...d.assignments.filter(a=>!a.file).map(a=>({id:a.id,title:a.title,desc:ct(a.course)+'・'+a.due+' 截止',src:'iClass'})),...d.loans.map(b=>({id:'loan'+b.id,title:'圖書借閱提醒',desc:(book(b.id)?.title||'書籍')+'・'+b.due+' 到期',src:'圖書館'})),{id:'news1',title:'學期課程資訊提醒',desc:'請確認正式課表及課程教材（示範公告）',src:'教務處'}]}
 function books(){return source().flatMap(c=>(c.textbooks||[]).map((title,i)=>({id:c.id+':'+i,title,course:c.id,location:i===0?'總圖書館 3F・示範館藏':'總圖書館 4F・示範館藏',total:i===0?3:2,available:i===0?2:0})))}
 const book=id=>books().find(b=>b.id===id);
 function requireStudent(){if(allowed())return true;if(!state.currentUser){handleAuthClick();showToast('請使用學生體驗帳號登入（請勿輸入真實密碼）','info')}else showToast('此為學生個人服務，請切換學生體驗帳號','info');return false}
 const heading=(k,title,desc,actions='')=>`<div class="cp-top"><div><div class="cp-kicker">${k}</div><h2 class="cp-title">${title}</h2><p class="cp-muted">${desc}</p></div><div class="cp-actions">${actions}</div></div>`;
 const card=(title,content,ic='')=>`<section class="cp-card"><h3>${ic?icon(ic):''}${title}</h3>${content}</section>`;
 const row=(title,desc,actions='',tag='')=>`<div class="cp-row"><div class="cp-grow"><div class="cp-label">${esc(title)} ${tag}</div><p class="cp-muted">${esc(desc)}</p></div><div class="cp-actions">${actions}</div></div>`;
 const empty=t=>`<div class="cp-empty">${esc(t)}</div>`;
 const note='<div class="cp-note">原型展示 · 校方 API 尚未接通；所有個人資料、館藏狀態、日期與操作結果皆為本機模擬，不會寫入校方系統。請勿輸入真實帳密或個資。</div>';
 const locked=()=>card('學生個人服務',`<p class="cp-muted mb-4">${state.currentUser?'目前為非學生角色。請登出後切換學生體驗帳號。':'登入學生體驗帳號後，即可查看模擬正式課表、待繳作業、學分及借閱紀錄。'}</p>${act(state.currentUser?'帳號設定／登出':'學生體驗登入','login','',true)}`,'lock-keyhole');

 function setView(v){
   view=v;
   document.querySelectorAll('[data-cp-tab]').forEach(b=>{
     if(b.dataset.cpTab===v)b.setAttribute('aria-current','page');
     else b.removeAttribute('aria-current');
   });
   $('catalogueSection').classList.toggle('cp-hidden',v!=='catalogue');
   $('cp-original-hero').classList.toggle('cp-hidden',v!=='catalogue');
   $('cp-root').classList.toggle('cp-hidden',v==='catalogue');

   if(state.currentUser?.role==='teacher' && v==='home'){
     if(typeof renderTeacherWorkspace==='function') renderTeacherWorkspace();
     window.scrollTo({top:0,behavior:'smooth'});
     return;
   }

   render();
   window.scrollTo({top:0,behavior:'smooth'});
 }

 function render(){
   if(!$('cp-root'))return;
   if(state.currentUser?.role==='teacher' && view==='home'){
     if(typeof renderTeacherWorkspace==='function') renderTeacherWorkspace();
     return;
   }
   const d=data();
   let n=allowed()?notices().filter(x=>!d.read.includes(x.id)).length:0;
   const noticeBadge = $('cp-notice-count');
   if(noticeBadge) noticeBadge.textContent=n?' '+n:'';
   if(view==='catalogue')return;
   let body=note;
   body+=({home,learning,library,calendar,services,notifications})[view]?.()||'';
   $('cp-root').innerHTML=body+'<div class="cp-foot">NTUNHS SMART CAMPUS · 課堂展示原型 · '+`<a href="${links.student}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">校方正式服務入口</a>`+'</div>';
   if(window.lucide)lucide.createIcons();
 }

 function home(){
   const d=data(), yes=allowed(), enrolled=formal();
   const failedList=yes?userGradesCache.filter(g=>Number(g.score)<60):[];
   let out=heading('MY CAMPUS / 115-1',''+(state.currentUser?'你好，'+esc(state.currentUser.name)+'。':'歡迎來到北護智慧校園'), '課程、學習資源與校園服務，一站整合。 '+today,act('查詢課程','nav','catalogue',true));
   if(yes){
     if(failedList.length>0){
       out+=`<div class="cp-card" style="border-color:rgba(158,42,43,0.45);background:rgba(158,42,43,0.05);margin-bottom:16px">
         <div class="cp-row" style="padding:0">
           <div class="cp-grow">
             <div class="cp-label text-burgundyAlert">⚠ 修業預警：偵測到 ${failedList.length} 門歷年不及格科目（${failedList.map(f=>esc(f.title)+' '+f.score+'分').join('、')}）</div>
             <p class="cp-muted">建議於本學期進行重修，系統已為您比對開課清單並支援一鍵加入預選課表。</p>
           </div>
           <div class="cp-actions">
             ${act('前往一鍵重修選課 →','gotoreview','',true)}
           </div>
         </div>
       </div>`;
     }

     const stats=[
       ['目前預選／修習學分',enrolled.reduce((a,c)=>a+c.credits,0),'learning'],
       ['待重修不及格科目',failedList.length,'gotoreview'],
       ['借閱書籍',d.loans.length,'library'],
       ['未讀通知',notices().filter(n=>!d.read.includes(n.id)).length,'notifications']
     ];
     out+=`<div class="cp-grid four">${stats.map(([t,v,p])=>`<button class="cp-card text-left" data-cp="${p==='gotoreview'?'gotoreview':'nav'}" data-arg="${p}"><div class="cp-muted">${t}</div><div class="cp-stat">${v}</div><div class="cp-kicker">查看明細 ↗</div></button>`).join('')}</div><div class="cp-grid">${card('今日修習課程',enrolled.filter(c=>c.schedule.some(s=>s.day===new Date().getDay())).map(c=>row(c.title,formatScheduleText(c.schedule)+'｜'+c.location,act('進入 iClass','materials',c.id,true))).join('')||empty('今天沒有排定課程。'),'calendar-days')}${card('近期學習任務',d.assignments.filter(a=>!a.file).map(a=>row(a.title,ct(a.course)+'｜'+a.due,act('查看','assignment',a.id))).join('')||empty('目前沒有待繳作業。'),'clipboard-list')}</div>`;
   }else out+=locked();
   out+='<div class="cp-grid three" style="margin-top:16px">'+[['learning','graduation-cap','學習中心','iClass 教材、作業與被當重修'],['library','library-big','圖書資源','課程書目、館藏及借閱'],['calendar','calendar-days','校園行事曆','正式課表、待辦與考試'],['services','landmark','校務服務','請假、微學分與教室借用'],['catalogue','search','課程查詢','保留原本課程檢索與評價'],['notifications','bell','通知中心','集中各校內平台消息']].map(([p,i,t,desc])=>`<button class="cp-card cp-quick" data-cp="nav" data-arg="${p}">${icon(i)}<div class="cp-grow"><div class="cp-label">${t}</div><div class="cp-muted">${desc}</div></div>↗</button>`).join('')+'</div>';
   return out;
 }

 function retakeFailedCourse(title, code){
   if(!requireStudent())return;
   const cleanTitle=String(title||'').trim();
   const cleanCode=String(code||'').trim();

   let match=COURSES_DATA.find(c=>c.status==='active' && (c.title===cleanTitle || c.code===cleanCode));
   if(!match){
     const keyword=cleanTitle.slice(0,3);
     match=COURSES_DATA.find(c=>c.status==='active' && c.title.includes(keyword));
   }
   if(!match){
     showToast(`本學期課表尚未開設「${cleanTitle}」或相關重修班級，請至課程查詢確認`,'info');
     return;
   }
   if(state.selectedCourseIds.includes(match.id)){
     showToast(`「${match.title}」已在您的預選課表中！`,'info');
     openTimetableDrawer();
     return;
   }

   toggleCourseSelection(match.id);
   if(state.selectedCourseIds.includes(match.id)){
     render();
     openTimetableDrawer();
   }
 }

 function learning(){
   let out=heading('LEARNING CENTER','學習中心','整合 iClass 互動教室與個人歷年成績單重修檢核',link('iClass 官方','iclass')+link('ePortfolio 官方','portfolio'));
   if(!allowed())return out+locked();
   const d=data();
   out+='<div class="cp-pills">'+[['courses','我的課程 (iClass)'],['tasks','作業管理'],['credits','修業進度與成績單']].map(([v,t])=>`<button class="cp-btn ${sub===v?'active':''}" data-cp="sub" data-arg="${v}">${t}</button>`).join('')+'</div>';

   if(sub==='tasks')return out+card('作業清單',d.assignments.map(a=>row(a.title,ct(a.course)+'｜截止 '+a.due+(a.file?'｜已繳交：'+a.file:''),act(a.file?'更新繳交':'模擬繳交','assignment',a.id,!a.file),`<span class="cp-tag ${a.file?'cp-good':'cp-alert'}">${a.file?'已繳交':'待繳交'}</span>`)).join(''),'clipboard-list');

   if(sub==='credits'){
     const groups=[['專業必修',48,60],['專業選修',24,36],['通識',18,24],['其他',2,8]];
     const failedCount=userGradesCache.filter(r=>Number(r.score)<60).length;

     const transcriptHtml=userGradesCache.length===0
       ? empty('正在載入您的歷年修課成績單...')
       : userGradesCache.map(r=>{
           const isFailed=Number(r.score)<60;
           const matchedCourse=COURSES_DATA.find(c=>c.status==='active' && (c.title===r.title || c.code===r.code || c.title.includes(String(r.title||'').slice(0,3))));
           const alreadySelected=matchedCourse && state.selectedCourseIds.includes(matchedCourse.id);

           let actionBtn='';
           if(isFailed){
             if(alreadySelected){
               actionBtn=`<span class="cp-tag cp-good">✓ 已加入重修預選（${esc(matchedCourse.title)}）</span>`;
             }else{
               actionBtn=`<button type="button" class="cp-btn primary" data-cp="retake" data-arg="${esc(r.title)}||${esc(r.code)}">⚡ 一鍵加入重修預選</button>`;
             }
           }else{
             actionBtn=`<span class="cp-tag cp-good">及格取得學分</span>`;
           }

           return row(
             `${r.title}（${r.code}）`,
             `${r.semester} 學期｜${r.type}｜${r.credits} 學分｜實得成績：${r.score} 分`,
             actionBtn,
             isFailed ? '<span class="cp-tag cp-alert">不及格（待重修）</span>' : ''
           );
         }).join('');

     return out+`
       <div class="cp-grid">
         ${card('修業學分進度','<div class="cp-stat">92 / 128</div><p class="cp-muted">學號 '+esc(state.currentUser.accountId)+'｜已取得 92 學分，目前共有 <strong class="text-burgundyAlert">'+failedCount+' 門不及格待重修科目</strong>。</p>'+groups.map(([t,x,y])=>`<div class="cp-row"><div class="cp-grow"><div class="cp-label">${t} <span class="cp-muted">${x} / ${y}</span></div><div class="cp-progress"><span style="width:${x/y*100}%"></span></div></div></div>`).join(''),'chart-no-axes-column')}
         ${card('不衝堂選修推薦',source().filter(c=>!formal().some(f=>f.id===c.id)&&!formal().some(f=>isScheduleOverlap(f.schedule,c.schedule))).slice(0,4).map(c=>row(c.title,c.type+'｜'+c.credits+' 學分',act('查看','detail',c.id))).join('')||empty('目前沒有不衝堂的額外推薦課程。'),'lightbulb')}
       </div>
       ${card('個人歷年修課成績單（不及格科目支援一鍵重修）',transcriptHtml,'file-text')}
     `;
   }

   return out+`<div class="cp-grid three">${formal().map(c=>card(esc(c.title),`<div class="cp-kicker">${esc(c.code)} · ${c.credits} CREDITS</div><p class="cp-muted" style="margin:8px 0">${esc(c.instructor)}<br>${esc(formatScheduleText(c.schedule))}<br>${esc(c.location)}</p><div class="cp-actions">${act('進入 iClass 互動教室','materials',c.id,true)}${act('課程明細','detail',c.id)}${act('相關書籍','coursebooks',c.id)}</div>`,'book-open')).join('')}</div>`;
 }

 function bookRows(list){return list.map(b=>`<div class="cp-book">${icon('book-marked')}<div class="cp-grow"><div class="cp-label">${esc(b.title)}</div><div class="cp-muted">${esc(ct(b.course))}｜${esc(b.location)}</div><div class="cp-muted ${b.available?'cp-good':'cp-alert'}">${b.available?'可借 '+b.available+' / '+b.total+' 冊':'全數借出'} · 模擬狀態</div></div><div class="cp-actions">${act(data().reservations.includes(b.id)?'取消預約':'模擬預約','reserve',b.id)}${link('官方館藏','library')}</div></div>`).join('')||empty('沒有符合條件的書籍。')}
 function library(){const d=data();let out=heading('LIBRARY / RESOURCES','圖書資源','以教學計畫中的參考書目連結課程與圖書館。',link('官方館藏查詢','library'));out+='<div class="cp-pills">'+[['all','館藏查詢'],['loans','個人借閱'],['reservations','預約紀錄']].map(([v,t])=>`<button class="cp-btn ${libMode===v?'active':''}" data-cp="libmode" data-arg="${v}">${t}</button>`).join('')+'</div>';if(libMode!=='all'){if(!allowed())return out+locked();return out+card(libMode==='loans'?'借閱紀錄':'預約紀錄',libMode==='loans'?d.loans.map(b=>row(book(b.id)?.title||'書籍',b.due+' 到期'+(b.renewed?'｜已續借一次':''),b.renewed?'<span class="cp-tag">已續借</span>':act('模擬續借 14 天','renew',b.id))).join('')||empty('沒有借閱紀錄。'):d.reservations.map(id=>row(book(id)?.title||'書籍','預約已登記（本機示範）',act('取消預約','reserve',id))).join('')||empty('尚未預約書籍。'),'library-big')}
 return out+card('搜尋參考書籍',`<div class="cp-grid"><input id="cp-book-search" class="cp-input" placeholder="搜尋書名、作者、課程名稱" value="${esc(query)}"><select id="cp-book-course" class="cp-input"><option value="all">所有課程</option>${source().slice(0,50).map(c=>`<option value="${esc(c.id)}" ${filterCourse===c.id?'selected':''}>${esc(c.title)}</option>`).join('')}</select></div><div id="cp-book-results">${bookRows(filteredBooks())}</div>`,'search')}
 function filteredBooks(){return books().filter(b=>(filterCourse==='all'||b.course===filterCourse)&&`${b.title} ${ct(b.course)}`.toLowerCase().includes(query.toLowerCase()))}
 function events(){let e=[{id:'e1',date:plus(7),title:'學期學習提醒（示範）',src:'教務處'},{id:'e2',date:plus(21),title:'期末考準備提醒（示範）',src:'教務處'}];if(allowed()){let d=data();e=e.concat(d.events,d.assignments.filter(a=>!a.file).map(a=>({id:a.id,date:a.due,title:a.title,src:'iClass'})),d.loans.map(a=>({id:'l'+a.id,date:a.due,title:'歸還 '+(book(a.id)?.title||'書籍'),src:'圖書館'})),d.leaves.map(a=>({id:a.id,date:a.date,title:'請假：'+ct(a.course),src:'學務系統'})),d.rooms.map(a=>({id:a.id,date:a.date,title:'教室 '+a.room+' '+a.time,src:'教室借用'})))}return e.sort((a,b)=>a.date.localeCompare(b.date))}
 function calendar(){let out=heading('CAMPUS CALENDAR','校園行事曆','整合正式課表、作業截止、借閱期限與個人待辦。',link('官方行事曆','calendar')+act('預選課表','planner'));out+='<div class="cp-pills">'+[['month','月行事曆'],['week','正式週課表']].map(([v,t])=>`<button class="cp-btn ${calMode===v?'active':''}" data-cp="calmode" data-arg="${v}">${t}</button>`).join('')+'</div>';if(calMode==='week'){if(!allowed())return out+locked();return out+card('正式週課表（預選結果）',`<div class="cp-tablewrap"><table class="cp-table"><thead><tr><th>節次</th>${[1,2,3,4,5,6].map(i=>'<th>'+DAY_LABELS[i]+'</th>').join('')}</tr></thead><tbody>${PERIOD_TIMES.map(p=>`<tr><th>${p.period}<br>${p.time}</th>${[1,2,3,4,5,6].map(day=>{let c=formal().find(c=>c.schedule.some(s=>s.day===day&&s.periods.includes(p.period)));return '<td>'+(c?act(esc(c.title),'materials',c.id):'')+'</td>'}).join('')}</tr>`).join('')}</tbody></table></div>`,'calendar-days')}
 let y=calMonth.getFullYear(),m=calMonth.getMonth(),start=new Date(y,m,1).getDay(),count=new Date(y,m+1,0).getDate(),all=events();let cells=Array(start).fill('<div></div>');for(let i=1;i<=count;i++){let dt=date(new Date(y,m,i)),ev=all.filter(a=>a.date===dt);cells.push(`<button class="cp-cal-day ${dt===today?'today':''} ${dt===calDay?'selected':''}" data-cp="calday" data-arg="${dt}">${i}${ev.slice(0,2).map(a=>`<span class="cp-cal-event">• ${esc(a.title)}</span>`).join('')}${ev.length>2?'<span class="cp-cal-event">+'+(ev.length-2)+'</span>':''}</button>`)}return out+`<div class="cp-grid" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)"><section class="cp-card"><div class="cp-row" style="padding-top:0"><div class="cp-grow cp-label">${y} 年 ${m+1} 月</div>${act('‹','month','-1')}${act('今天','month','0')}${act('›','month','1')}</div><div class="cp-cal" style="margin-top:12px">${['日','一','二','三','四','五','六'].map(s=>'<div class="cp-muted">'+s+'</div>').join('')}${cells.join('')}</div></section>${card(calDay,all.filter(a=>a.date===calDay).map(a=>row(a.title,a.src,a.src==='個人待辦'?act('刪除','deleteevent',a.id):'')).join('')+ (allowed()?`<div style="margin-top:14px">${act('新增個人待辦','addevent',calDay,true)}</div>`:act('登入查看個人行程','login')),'calendar-clock')}</div>`}
 function services(){let out=heading('CAMPUS SERVICES','校務服務','集中常用校務入口與示範申請流程。',link('校方服務總覽','student'));const d=data();return out+`<div class="cp-grid three">${card('學生請假',`<p class="cp-muted">依正式課程提出請假申請、追蹤模擬審核狀態。</p><div class="cp-actions" style="margin:12px 0">${act('新增請假','leave','',true)}${link('官方請假','leave')}</div>${allowed()?d.leaves.map(a=>row(ct(a.course),a.date+'｜'+a.type+'｜待審核（模擬）',act('撤回','cancelLeave',a.id))).join(''):''}`,'file-check')}${card('微學分平台',`<p class="cp-muted">體驗活動報名、取消報名及紀錄。</p>${[['m1','健康照護 AI 應用工作坊'],['m2','學術簡報與表達技巧']].map(([id,t])=>row(t,'0.5 學分｜示範活動',act(d.micro.includes(id)&&allowed()?'取消報名':'模擬報名','micro',id))).join('')}${link('官方微學分','micro')}`,'graduation-cap')}${card('教室借用',`<p class="cp-muted">選擇示範場地、日期、時段並檢查重複預約。</p><div class="cp-actions" style="margin:12px 0">${act('查詢／預約','room','',true)}${link('官方教室借用','rooms')}</div>${allowed()?d.rooms.map(a=>row(a.room,a.date+'｜'+a.time,act('取消','cancelRoom',a.id))).join(''):''}`,'door-open')}${card('iMedia 媒體庫','<p class="cp-muted">教學影音、課程錄影與數位資源。</p><div style="margin-top:12px">'+link('前往官方媒體庫','imedia')+'</div>','video')}${card('WebMail 電子信箱','<p class="cp-muted">前往校方信箱查看正式信件；原型不讀取個人郵件。</p><div style="margin-top:12px">'+link('前往官方信箱','mail')+'</div>','mail')}${card('ePortfolio 數位學習歷程','<p class="cp-muted">正式成績、修課明細、個人資料。</p><div style="margin-top:12px">'+link('前往官方 ePortfolio','portfolio')+'</div>','user-round')}</div>`}
 function notifications(){let out=heading('NOTIFICATION CENTER','通知中心','集中各平台示範通知與閱讀狀態。',allowed()?act('全部標為已讀','readall','',true):'');if(!allowed())return out+locked();const d=data();let list=notices().filter(n=>noticesFilter==='all'||!d.read.includes(n.id));return out+`<div class="cp-pills">${[['all','全部'],['unread','未讀']].map(([k,t])=>`<button class="cp-btn ${noticesFilter===k?'active':''}" data-cp="noticefilter" data-arg="${k}">${t}</button>`).join('')}</div>`+card('跨平台訊息',list.map(n=>row(n.title,n.src+'｜'+n.desc,act(d.read.includes(n.id)?'標為未讀':'標為已讀','read',n.id),d.read.includes(n.id)?'<span class="cp-tag">已讀</span>':'<span class="cp-tag">未讀</span>')).join('')||empty('目前沒有未讀通知。'),'bell')}
 function modal(title,content){$('cp-dialog').innerHTML=`<div class="cp-shell"><section class="cp-card" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="cp-row" style="padding-top:0;margin-bottom:12px"><div class="cp-grow"><div class="cp-kicker">CAMPUS / DEMO</div><h3 style="margin:5px 0 0">${esc(title)}</h3></div>${act('關閉','close')}</div>${content}</section></div>`;$('cp-dialog').classList.remove('cp-hidden');if(window.lucide)lucide.createIcons()}
 const close=()=>$('cp-dialog').classList.add('cp-hidden');
 function form(title,kind,fields,arg=''){modal(title,`<form class="cp-form" data-cp-form="${kind}" data-arg="${esc(arg)}">${fields}<p class="cp-muted">僅儲存在本機示範資料，不會送交校方。</p><button type="submit" class="cp-btn primary">確認模擬操作</button></form>`)}

 function materials(id){
   if(!requireStudent())return;
   if(typeof openInteractiveIclass==='function'){
     openInteractiveIclass(id,'announcements');
   }
 }

 function handle(action,arg){const d=data();switch(action){case'nav':setView(arg);return;case'gotoreview':sub='credits';setView('learning');return;case'login':handleAuthClick();return;case'planner':openTimetableDrawer();return;case'detail':close();openCourseDetail(arg);return;case'sub':sub=arg;break;case'libmode':libMode=arg;break;case'coursebooks':closeCourseDetail();filterCourse=arg;query='';libMode='all';setView('library');return;case'calmode':calMode=arg;break;case'calday':calDay=arg;break;case'month':if(arg==='0'){calMonth=new Date();calDay=today}else{calMonth=new Date(calMonth.getFullYear(),calMonth.getMonth()+Number(arg),1);calDay=date(calMonth)}break;case'noticefilter':noticesFilter=arg;break;case'close':close();return;case'materials':materials(arg);return;case'retake':{const [t,c]=arg.split('||');retakeFailedCourse(t,c);return}case'assignment':{if(!requireStudent())return;let a=d.assignments.find(x=>x.id===arg);if(!a)return;form(a.title,'assignment',`<label>截止日期<input class="cp-input" value="${a.due}" disabled></label><label>選擇示範作業檔案<input required class="cp-input" name="file" type="file"></label><p class="cp-muted">只記錄檔名，不會上傳或儲存檔案內容。</p>`,arg);return}case'reserve':if(!requireStudent())return;if(d.reservations.includes(arg)){d.reservations=d.reservations.filter(x=>x!==arg);notify('已取消預約',book(arg)?.title||'書籍','圖書館')}else{d.reservations.push(arg);notify('預約已登記（模擬）',book(arg)?.title||'書籍','圖書館')}break;case'renew':if(!requireStudent())return;{let b=d.loans.find(x=>x.id===arg);if(b&&!b.renewed){b.due=plus(14,new Date(b.due+'T12:00:00'));b.renewed=true;d.read=d.read.filter(id=>id!=='loan'+arg);notify('續借成功（模擬）','新到期日 '+b.due,'圖書館')}}break;case'read':if(!requireStudent())return;d.read=d.read.includes(arg)?d.read.filter(x=>x!==arg):[...d.read,arg];break;case'readall':if(!requireStudent())return;d.read=notices().map(x=>x.id);break;case'addevent':if(!requireStudent())return;form('新增個人待辦','event',`<label>日期<input type="date" class="cp-input" required name="date" value="${esc(arg)}"></label><label>事項<input class="cp-input" name="title" maxlength="80" required placeholder="例如：完成期末簡報"></label>`);return;case'deleteevent':if(!requireStudent())return;d.events=d.events.filter(x=>x.id!==arg);break;case'leave':if(!requireStudent())return;form('課程請假（示範）','leave',`<label>課程<select class="cp-input" name="course">${formal().map(c=>`<option value="${esc(c.id)}">${esc(c.title)}</option>`).join('')}</select></label><label>日期<input class="cp-input" type="date" required name="date" min="${today}" value="${today}"></label><label>假別<select class="cp-input" name="type"><option>事假</option><option>病假</option><option>公假</option></select></label><label>原因（請填示範文字）<textarea class="cp-input" name="reason" required maxlength="100"></textarea></label>`);return;case'cancelLeave':if(!requireStudent())return;d.leaves=d.leaves.filter(a=>a.id!==arg);notify('請假已撤回（模擬）','申請紀錄已更新','學務系統');break;case'micro':if(!requireStudent())return;{let enrolled=d.micro.includes(arg);d.micro=enrolled?d.micro.filter(x=>x!==arg):[...d.micro,arg];notify(enrolled?'取消活動報名（模擬）':'活動報名成功（模擬）',arg==='m1'?'健康照護 AI 應用工作坊':'學術簡報與表達技巧','微學分')}break;case'room':if(!requireStudent())return;form('教室查詢及借用（示範）','room',`<label>教室<select class="cp-input" name="room"><option>示範教室 A101</option><option>示範教室 B202</option><option>示範討論室 C303</option></select></label><label>日期<input class="cp-input" type="date" min="${today}" value="${today}" required name="date"></label><label>時段<select class="cp-input" name="time"><option>09:00–11:00</option><option>13:00–15:00</option><option>15:00–17:00</option></select></label>`);return;case'cancelRoom':if(!requireStudent())return;d.rooms=d.rooms.filter(a=>a.id!==arg);notify('教室借用已取消（模擬）','借用紀錄已更新','教室借用');break;default:return}save();render();if(state.activeDetailCourseId&&state.activeDrawerTab==='resources'){let c=course(state.activeDetailCourseId);if(c)renderDrawerTabContent(c)} }
 document.addEventListener('click',e=>{let tab=e.target.closest('[data-cp-tab]');if(tab){setView(tab.dataset.cpTab);return}let b=e.target.closest('[data-cp]');if(b)handle(b.dataset.cp,b.dataset.arg||'');if(e.target===$('cp-dialog'))close()});
 document.addEventListener('input',e=>{if(e.target.id==='cp-book-search'){query=e.target.value;$('cp-book-results').innerHTML=bookRows(filteredBooks());if(window.lucide)lucide.createIcons()}});document.addEventListener('change',e=>{if(e.target.id==='cp-book-course'){filterCourse=e.target.value;$('cp-book-results').innerHTML=bookRows(filteredBooks());if(window.lucide)lucide.createIcons()}});
 document.addEventListener('submit',e=>{let f=e.target;if(!f.dataset.cpForm)return;e.preventDefault();if(!requireStudent())return;let d=data(),fd=new FormData(f),v=k=>String(fd.get(k)||'').trim(),id='x'+Date.now();switch(f.dataset.cpForm){case'assignment':{let a=d.assignments.find(x=>x.id===f.dataset.arg),file=fd.get('file');if(!a||!file?.name)return;a.file=file.name;notify('作業已繳交（模擬）',a.title,'iClass');break}case'event':if(!v('title'))return;d.events.push({id,title:v('title'),date:v('date'),src:'個人待辦'});break;case'leave':{let c=course(v('course')),day=new Date(v('date')+'T12:00:00').getDay();if(!c||!c.schedule.some(s=>s.day===day)){showToast('該日期並非所選課程的上課日','error');return}if(d.leaves.some(x=>x.date===v('date')&&x.course===v('course'))){showToast('已存在相同課程請假申請','error');return}d.leaves.push({id,course:v('course'),date:v('date'),type:v('type')});notify('請假申請已建立（模擬）',ct(v('course'))+'｜待審核','學務系統');break}case'room':if(d.rooms.some(a=>a.date===v('date')&&a.time===v('time')&&a.room===v('room'))){showToast('該時段已有本機預約','error');return}d.rooms.push({id,room:v('room'),date:v('date'),time:v('time')});notify('教室預約成功（模擬）',v('room')+' '+v('date'),'教室借用');break;default:return}save();close();render();showToast('示範操作完成，已更新本機紀錄','success')});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('cp-dialog').classList.contains('cp-hidden'))close()});

 const origOpen=openCourseDetail,origRender=renderDrawerTabContent,origUpdate=updateAllUI;
 openCourseDetail=function(id,event,options={}){origOpen(id,event,options);const panel=$('drawerTabPanelContainer');if(!panel)return;const nav=$('drawerTab-reviews')?.parentElement;if(nav&&!$('drawerTab-resources')){const b=document.createElement('button');b.id='drawerTab-resources';b.className='drawer-tab-btn px-4 py-2.5 text-xs sm:text-sm font-medium border-b-2 whitespace-nowrap';b.textContent='參考書籍';b.onclick=()=>selectDrawerTab('resources');nav.append(b);renderDrawerTabContent(course(id),options)}};
 renderDrawerTabContent=function(c,options={}){if(!c)return;if(state.activeDrawerTab!=='resources'){origRender(c,options);const b=$('drawerTab-resources');if(b)b.className='drawer-tab-btn px-4 py-2.5 text-xs sm:text-sm font-medium border-b-2 whitespace-nowrap border-transparent text-taupeMuted';return}if(trendChart){trendChart.destroy();trendChart=null}if(radarChart){radarChart.destroy();radarChart=null}if(gradingDoughnutChart){gradingDoughnutChart.destroy();gradingDoughnutChart=null}document.querySelectorAll('.drawer-tab-btn').forEach(b=>{b.classList.toggle('border-antiqueGold',b.id==='drawerTab-resources');b.classList.toggle('text-antiqueGold',b.id==='drawerTab-resources');b.classList.toggle('border-transparent',b.id!=='drawerTab-resources');b.classList.toggle('text-taupeMuted',b.id!=='drawerTab-resources')});$('drawerTabPanelContainer').innerHTML=`<div class="cp-inline"><div class="cp-note">依教學計畫書目比對示範館藏。實際館藏以校方為準。</div>${bookRows(books().filter(b=>b.course===c.id))}<div style="margin-top:14px">${act('進入圖書資源','coursebooks',c.id,true)}</div></div>`;if(window.lucide)lucide.createIcons()};

 let lastRoleState = 'guest';
 updateAllUI = function() {
   origUpdate();
   const role = state.currentUser?.role || 'guest';
   const isAdmin = role === 'admin';
   const isTeacher = role === 'teacher';
   const cpNav = document.querySelector('.cp-nav');

   if (role === 'student') {
     syncUserGradesFromServer();
   } else {
     userGradesCache = [];
     loadedGradesAccountId = '';
   }

   if (cpNav) {
     cpNav.classList.toggle('cp-hidden', isAdmin);
     const navInner = cpNav.querySelector('.cp-nav-inner');
     if (navInner) {
       if (isTeacher) {
         navInner.innerHTML = `
           <button type="button" data-cp-tab="home" aria-current="page"><i data-lucide="presentation"></i>教師授課工作區（大綱、配分與 iClass）</button>
           <button type="button" data-cp-tab="catalogue"><i data-lucide="search"></i>全校課程查詢</button>
         `;
       } else {
         navInner.innerHTML = `
           <button type="button" data-cp-tab="home"><i data-lucide="layout-dashboard"></i>個人首頁</button>
           <button type="button" data-cp-tab="catalogue"><i data-lucide="search"></i>課程查詢</button>
           <button type="button" data-cp-tab="learning"><i data-lucide="graduation-cap"></i>學習中心</button>
           <button type="button" data-cp-tab="library"><i data-lucide="library-big"></i>圖書資源</button>
           <button type="button" data-cp-tab="calendar"><i data-lucide="calendar-days"></i>校園行事曆</button>
           <button type="button" data-cp-tab="services"><i data-lucide="landmark"></i>校務服務</button>
           <button type="button" data-cp-tab="notifications"><i data-lucide="bell"></i>通知中心<span id="cp-notice-count"></span></button>
         `;
       }
       if (window.lucide) lucide.createIcons();
     }
   }

   if (isAdmin && lastRoleState !== 'admin') {
     setView('catalogue');
     if (typeof openAdminModal === 'function') openAdminModal();
   } else if (isTeacher) {
     setView('home');
   } else if (role !== lastRoleState) {
     setView('home');
   }

   lastRoleState = role;
   render();
 };

 document.addEventListener('DOMContentLoaded', () => { setView('home'); });
})();
