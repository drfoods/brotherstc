/* BROTHERS TC · separate gathering RSVP module
   Add <script src="gatherings.js" defer></script> after app.js in index.html.
   Daily attendance, fees and the monthly Hall of Fame are never read or written here.
*/
(() => {
  'use strict';
  const VERSION = '2026-12-11';
  const $ = (q, root = document) => root.querySelector(q);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const cfg = () => window.BROTHERS_CONFIG || {};
  const isValidDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
  const dateNow = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const niceDate = v => { if (!isValidDate(v)) return '날짜 미정'; const d = new Date(v + 'T12:00:00'); return `${v.slice(0,4)}.${Number(v.slice(5,7))}.${Number(v.slice(8,10))} (${['일','월','화','수','목','금','토'][d.getDay()]})`; };
  const uniqueId = () => 'gt_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);
  const idSafe = v => String(v || '').replace(/[^A-Za-z0-9_-]/g, '_');
  const state = {open:false,admin:false,ready:false,error:'',db:null,fs:null,auth:null,gatherings:[],members:[],selectedId:'',busy:false,draftExtras:[],editingId:null,selectedParticipant:''};
  const statuses = [{id:'yes',label:'참석',icon:'✓'},{id:'maybe',label:'미정',icon:'?'},{id:'no',label:'불참',icon:'×'}];
  const DIRECT_ROUTE = '#gatherings'; // Shareable link for the separate gathering page
  const members = () => state.members.filter(m => m.active !== false).sort((a,b) => (Number(a.sortOrder)||999) - (Number(b.sortOrder)||999) || String(a.name).localeCompare(String(b.name),'ko'));
  const sortedEvents = () => [...state.gatherings].sort((a,b) => {
    const now = dateNow(); const af = String(a.date||'') >= now, bf = String(b.date||'') >= now;
    if (af !== bf) return af ? -1 : 1;
    return af ? String(a.date).localeCompare(String(b.date)) : String(b.date).localeCompare(String(a.date));
  });
  const selectedEvent = () => state.gatherings.find(e => e.id === state.selectedId) || null;
  const isAdmin = user => {
    const c = cfg();
    const emails = (Array.isArray(c.adminEmails) && c.adminEmails.length ? c.adminEmails : [c.adminEmail||'']).map(v => String(v).trim().toLowerCase());
    return !!(user && user.emailVerified && user.email && emails.includes(user.email.toLowerCase()));
  };
  const displayError = e => e?.code === 'permission-denied' ? 'Firebase 모임 권한이 없습니다. Firestore 규칙에 gatherings 항목을 추가했는지 확인하세요.' : (e?.message || String(e || '오류'));
  function note(msg) {
    let el = $('#gt-toast');
    if (!el) {el = document.createElement('div'); el.id='gt-toast'; document.body.appendChild(el);}
    el.textContent = msg; el.classList.add('show');
    clearTimeout(note.timer); note.timer=setTimeout(() => el.classList.remove('show'), 4200);
  }
  function injectStyle() {
    if ($('#gt-styles')) return;
    const css = document.createElement('style'); css.id='gt-styles';
    css.textContent = `
    .main.gt-open > :not(#brothers-gatherings) {display:none!important}
    .nav-btn.gt-current {background:#bbff4c!important;color:#0b160f!important;font-weight:800}
    body.gt-page .nav-btn[data-page].active {background:transparent!important;color:inherit!important}
    #brothers-gatherings {width:100%;max-width:1250px;margin:0 auto;color:#17251b;font-family:inherit}
    #brothers-gatherings * {box-sizing:border-box}
    #brothers-gatherings .gt-heading {display:flex;align-items:center;justify-content:space-between;gap:14px;margin:6px 0 22px;flex-wrap:wrap}
    #brothers-gatherings .gt-heading h1{font-size:clamp(23px,2.4vw,32px);margin:5px 0}
    #brothers-gatherings .gt-kicker{letter-spacing:2px;font-size:11px;font-weight:800;color:#37745b}
    #brothers-gatherings .gt-muted {color:#718077;font-size:13px}
    #brothers-gatherings .gt-card {background:#fff;border:1px solid #dfe9d9;border-radius:20px;padding:24px;margin-bottom:18px;box-shadow:0 3px 16px rgba(20,51,23,.035)}
    #brothers-gatherings .gt-card h2{font-size:22px;margin:4px 0 12px}
    #brothers-gatherings .gt-event-strip{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:20px}
    #brothers-gatherings button{cursor:pointer;font:inherit}
    #brothers-gatherings button:disabled{opacity:.45;cursor:not-allowed}
    #brothers-gatherings .gt-tab{background:#f4f8ef;color:#234030;border:1px solid #d7e3cc;padding:9px 13px;border-radius:11px;font-size:13px}
    #brothers-gatherings .gt-tab[aria-pressed="true"]{background:#213c2b;color:white}
    #brothers-gatherings .gt-btn{background:#17291d;color:white;border:0;padding:11px 16px;border-radius:11px;font-weight:750}
    #brothers-gatherings .gt-btn.lime{background:#b9ff4b;color:#132112}
    #brothers-gatherings .gt-btn.light{background:#f2f6ed;color:#273d2d;border:1px solid #dce9d4}
    #brothers-gatherings .gt-btn.red{background:#fff0ed;color:#aa3728;border:1px solid #ffd8ce}
    #brothers-gatherings .gt-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:15px}
    #brothers-gatherings .gt-info{display:flex;flex-wrap:wrap;gap:9px 18px;font-size:14px;color:#475f4c;margin:8px 0 17px}
    #brothers-gatherings .gt-message{white-space:pre-wrap;border-top:1px solid #eff3eb;padding-top:14px;font-size:14px;color:#405548}
    #brothers-gatherings .gt-stat-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin:18px 0}
    #brothers-gatherings .gt-stat{border:1px solid #e0e9d7;border-radius:14px;background:#f6f9f1;padding:14px 7px;text-align:center}
    #brothers-gatherings .gt-stat b{display:block;font-size:27px;color:#234b2e;font-variant-numeric:tabular-nums}
    #brothers-gatherings .gt-stat small{font-size:12px;color:#748474}
    #brothers-gatherings .gt-response{border-top:1px solid #eaf0e5;padding-top:20px;margin-top:22px}
    #brothers-gatherings .gt-select, #gt-modal .gt-input{height:44px;min-height:44px;width:100%;border:1px solid #ccd9c6;border-radius:10px;padding:8px 11px;background:white;color:#1b2a20;font:inherit}
    #brothers-gatherings .gt-status-buttons{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
    #brothers-gatherings .gt-status-buttons .gt-btn{min-width:90px}
    #brothers-gatherings .gt-status-buttons .is-selected{outline:3px solid #d3ff80;outline-offset:2px}
    /* Clickable, fully visible member roster. No dropdown and no personal login. */
    #brothers-gatherings .gt-roster-board{border-top:1px solid #eaf0e5;margin-top:20px;padding-top:19px}
    #brothers-gatherings .gt-roster-board h3{font-size:19px;margin:0 0 6px;color:#203624}
    #brothers-gatherings .gt-name-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:15px}
    #brothers-gatherings .gt-person-card{min-width:0;background:#fbfdf9;border:1px solid #dfe8da;border-radius:13px;overflow:hidden;transition:border-color .2s,background .2s}
    #brothers-gatherings .gt-person-card.gt-has-yes{background:#f4fbe9;border-color:#cde7a6}
    #brothers-gatherings .gt-person-card.gt-has-no{background:#fff8f6;border-color:#f0dcd5}
    #brothers-gatherings .gt-person-card.gt-has-maybe{background:#fffdf3;border-color:#eae4c3}
    #brothers-gatherings .gt-person-card.is-open{border:2px solid #77a53d;background:#fff}
    #brothers-gatherings .gt-name-button{width:100%;border:0;background:transparent;color:#22362a;display:flex;align-items:center;gap:9px;justify-content:space-between;padding:13px 12px;text-align:left;font-size:15px;font-weight:800}
    #brothers-gatherings .gt-name-button:focus-visible{outline:3px solid #75b132;outline-offset:-4px}
    #brothers-gatherings .gt-name-label{min-width:0;display:flex;align-items:baseline;gap:7px;flex-wrap:wrap}
    #brothers-gatherings .gt-member-type{font-size:10px;font-weight:650;color:#849082;white-space:nowrap}
    #brothers-gatherings .gt-person-status{white-space:nowrap;font-size:12px;font-weight:750;border-radius:99px;padding:5px 7px;background:#e8ece4;color:#637163}
    #brothers-gatherings .gt-person-status.yes{background:#def4c0;color:#365b19}
    #brothers-gatherings .gt-person-status.no{background:#fbe4dc;color:#9c4630}
    #brothers-gatherings .gt-person-status.maybe{background:#fff0bd;color:#85620f}
    #brothers-gatherings .gt-person-actions{display:flex;gap:5px;padding:0 9px 11px;align-items:center}
    #brothers-gatherings .gt-person-actions button{flex:1;min-width:0;border-radius:8px;padding:9px 4px;font-weight:750;font-size:12px;border:1px solid #dce8d4;background:#f4f8f0;color:#324734}
    #brothers-gatherings .gt-person-actions button.is-selected{background:#bcff50;border-color:#80ab39;color:#17300d}
    #brothers-gatherings .gt-person-actions button:focus-visible{outline:2px solid #77a53d;outline-offset:1px}
    @media (max-width:850px){#brothers-gatherings .gt-name-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media (max-width:390px){#brothers-gatherings .gt-name-grid{grid-template-columns:1fr}}
    #brothers-gatherings .gt-roster-section{margin:18px 0 0;padding:0 0 14px;border-bottom:1px solid #edf2e9}
    #brothers-gatherings .gt-roster-section:last-child{border-bottom:0;padding-bottom:0}
    #brothers-gatherings .gt-roster-section h3{font-size:14px;margin:0 0 10px;color:#34533d}
    #brothers-gatherings .gt-chips{display:flex;flex-wrap:wrap;gap:7px}
    #brothers-gatherings .gt-chip{font-size:13px;border:1px solid #d7e4d0;border-radius:25px;padding:7px 11px;background:#f9fcf6}
    #brothers-gatherings .gt-chip.no{background:#fff7f4;border-color:#f4ddd4}
    #brothers-gatherings .gt-chip.maybe{background:#fffbed;border-color:#f0e5b9}
    #brothers-gatherings .gt-chip.blank{opacity:.72}
    #gt-modal {position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(6,16,9,.62);z-index:10005;padding:18px}
    #gt-modal .gt-dialog{background:#fff;color:#17251b;width:min(720px,100%);max-height:95vh;overflow:auto;padding:23px;border-radius:19px;box-shadow:0 25px 80px #0005}
    #gt-modal .gt-top{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:18px}
    #gt-modal h2{font-size:21px;margin:0}
    #gt-modal .gt-label{display:block;font-size:13px;font-weight:800;margin-bottom:6px}
    #gt-modal .gt-field{margin-bottom:15px}
    #gt-modal .gt-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}
    #gt-modal textarea.gt-input{height:90px;resize:vertical}
    #gt-modal .gt-members{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px}
    #gt-modal .gt-person{background:#f4f8ef;border:1px solid #dbe6d5;border-radius:9px;padding:10px;font-size:13px;white-space:nowrap}
    #gt-modal .gt-person input{accent-color:#5a8d34;margin-right:6px}
    #gt-modal .gt-inline{display:flex;gap:8px}
    #gt-modal .gt-inline .gt-input{flex:1}
    #gt-modal .gt-extra{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}
    #gt-modal .gt-extra button{background:#f4f8ef;border:1px solid #dce8d4;border-radius:20px;padding:7px 10px}
    #gt-modal .gt-btn{background:#1a2c20;color:white;border:0;padding:11px 16px;border-radius:10px;font:inherit;font-weight:800}
    #gt-modal .gt-btn.light{background:#f3f6ef;color:#253528;border:1px solid #d8e3d3}
    #gt-modal .gt-footer{display:flex;gap:9px;justify-content:flex-end;margin-top:19px}
    #gt-toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:10010;background:#162a1d;color:#fff;padding:12px 18px;border-radius:11px;box-shadow:0 10px 28px #0004;opacity:0;pointer-events:none;transition:opacity .2s;max-width:min(90vw,600px);font-size:14px}
    #gt-toast.show{opacity:1}
    /* Keep the hub's original five mobile bottom buttons. */
    @media (max-width:760px){#gt-menu{display:none!important}}
    @media (max-width:650px){#brothers-gatherings .gt-card{padding:16px}#brothers-gatherings .gt-stat-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#gt-modal .gt-members{grid-template-columns:repeat(2,minmax(0,1fr))}#gt-modal .gt-grid2{grid-template-columns:1fr}}
    `;
    document.head.appendChild(css);
  }
  function installMenu() {
    const nav = $('.side .nav') || $('aside nav.nav') || $('.nav');
    const main = $('.layout .main') || $('main.main');
    if (!nav || !main) return;
    if (!$('#gt-menu', nav)) {
      const button=document.createElement('button');
      button.id='gt-menu'; button.className='nav-btn'; button.type='button'; button.setAttribute('aria-label','모임 참석 조사');
      button.innerHTML='<span class="ni">♧</span>모임';
      const attendanceLink=nav.querySelector('[data-page="attendance"]');
      if (attendanceLink) attendanceLink.insertAdjacentElement('afterend',button); else nav.appendChild(button);
    }
    // Preserve the original five mobile bottom tabs. On Home, repurpose only
    // the "공지사항" quick-access card for gatherings; leave the actual notice
    // page, notice section, and admin notice management untouched.
    const previousMobileEntry = $('#gt-mobile-entry', main);
    if (previousMobileEntry) previousMobileEntry.remove();
    const homeNotice = $('.home-quick .quick-card[data-page="notices"]', main);
    if (homeNotice) {
      homeNotice.removeAttribute('data-page');
      homeNotice.setAttribute('data-gt-home-gatherings', '1');
      homeNotice.setAttribute('aria-label', '모임공지 - 모임 참석 조사 열기');
      const icon = $('.quick-ico', homeNotice);
      const title = $('b', homeNotice);
      const subtitle = $('small', homeNotice);
      if (icon) icon.textContent = '🍻';
      if (title) title.textContent = '모임공지';
      if (subtitle) subtitle.textContent = '모임 일정·참석 여부 확인';
    }
    if (state.open) {
      main.classList.add('gt-open'); document.body.classList.add('gt-page');
      if (!$('#brothers-gatherings',main)) {
        const el=document.createElement('div');el.id='brothers-gatherings';main.appendChild(el);
        render();
      }
      $('#gt-menu')?.classList.add('gt-current');
    } else {
      main.classList.remove('gt-open'); document.body.classList.remove('gt-page');
      $('#gt-menu')?.classList.remove('gt-current');
    }
    // Hide only the legacy event-entry button on the daily attendance page.
    // Do not touch daily attendance entries or summary calculations.
    const oldCreate = [...main.querySelectorAll('button[data-action="edit-event"]')].find(b => /모임 일정 등록/.test(b.textContent||''));
    if(oldCreate) oldCreate.style.display='none';
    // Hide legacy event management panel, which is superseded by the separate feature.
    if (state.admin && !state.open) {
      [...main.querySelectorAll('h3')].filter(h => h.textContent.trim()==='모임 일정 관리').forEach(h => {
        const panel=h.closest('section.panel');if(panel)panel.style.display='none';
      });
    }
  }
  let observer;
  function observeHub(){
    const app=$('#app'); if (!app) {setTimeout(observeHub,250);return;}
    injectStyle();installMenu();
    observer=new MutationObserver(() => installMenu());
    observer.observe(app,{childList:true,subtree:true});
  }
  function openPage(updateUrl = true) {
    // Only this separate gathering view changes the URL hash.
    if (updateUrl && location.hash !== DIRECT_ROUTE) {
      history.pushState(null, '', location.pathname + location.search + DIRECT_ROUTE);
    }
    state.open=true;
    installMenu();
    render();
    window.scrollTo({top:0,behavior:'smooth'});
  }
  function closePage(updateUrl = true) {
    state.open=false;
    installMenu();
    // Leave the attendance/home application URL clean when navigating away.
    if (updateUrl && location.hash === DIRECT_ROUTE) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  }
  function syncDirectRoute() {
    if (location.hash === DIRECT_ROUTE) {
      if (!state.open) openPage(false);
    } else if (state.open) {
      closePage(false);
    }
  }
  window.addEventListener('popstate', syncDirectRoute);
  window.addEventListener('hashchange', syncDirectRoute);
  async function connect() {
    const settings=cfg();
    if (!settings.firebase?.apiKey || !settings.firebase?.projectId) {state.error='Firebase 설정을 찾지 못했습니다. 기존 허브의 config.js를 확인해 주세요.';state.ready=true;render();return;}
    try {
      const [fm,fs,am] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js'),
        import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js')
      ]);
      const app=fm.getApps().find(a=>a.options.projectId===settings.firebase.projectId) || fm.initializeApp(settings.firebase);
      state.fs=fs;state.db=fs.getFirestore(app);state.auth=am.getAuth(app);state.ready=true;
      am.onAuthStateChanged(state.auth, user=>{state.admin=isAdmin(user);render();installMenu();});
      fs.onSnapshot(fs.collection(state.db,'members'), snap => {state.members=snap.docs.map(d=>({id:d.id,...d.data()}));render();},err=>{console.error(err);note('회원 목록을 불러오지 못했습니다.');});
      fs.onSnapshot(fs.collection(state.db,'gatherings'),snap=>{
        state.gatherings=snap.docs.map(d=>({id:d.id,...d.data()}));
        if (!state.gatherings.some(e=>e.id===state.selectedId)) state.selectedId=sortedEvents()[0]?.id||'';
        state.error='';render();
      },err=>{state.error=displayError(err);render();});
    } catch(err) {console.error(err);state.error=displayError(err);state.ready=true;render();}
  }
  function roster(e, status) {return (e.participants||[]).filter(p => status ? (e.responses||{})[p.id] === status : !(e.responses||{})[p.id]);}
  function renderRoster(e, status, label, cls) {
    const arr=roster(e,status);
    return `<div class="gt-roster-section"><h3>${label} · ${arr.length}명</h3><div class="gt-chips">${arr.map(p=>`<span class="gt-chip ${cls||''}">${esc(p.name)}</span>`).join('')||'<span class="gt-muted">아직 없습니다.</span>'}</div></div>`;
  }
  function render() {
    if (!state.open) return;
    const root=$('#brothers-gatherings');if (!root) return;
    const events=sortedEvents(), e=selectedEvent();
    const create=state.admin?'<button class="gt-btn lime" data-gt-action="create">+ 모임 등록</button>':'';
    let html=`<div class="gt-heading"><div><div class="gt-kicker">BROTHERS TC · GATHERINGS</div><h1>🍻 모임 참석 조사</h1><div class="gt-muted">정기회식 · 송년회 · 특별모임 전용 (평소 운동 출석과 별개)</div></div>${create}</div>`;
    if (state.error) html+=`<div class="gt-card"><strong>연결 확인 필요</strong><p>${esc(state.error)}</p></div>`;
    else if (!state.ready) html+='<div class="gt-card">모임 자료를 불러오는 중입니다…</div>';
    else if (!events.length) html+='<div class="gt-card"><h2>등록된 모임이 없습니다.</h2><p class="gt-muted">관리자가 모임을 등록하면 참석 의사와 현황이 여기에 표시됩니다.</p></div>';
    else {
      html+='<div class="gt-event-strip">'+events.map(x=>`<button class="gt-tab" data-gt-event="${esc(x.id)}" aria-pressed="${x.id===state.selectedId}">${esc(x.title||'모임')} · ${esc(niceDate(x.date))}</button>`).join('')+'</div>';
      if(e){
        const p=e.participants||[], answers=e.responses||{}, yes=roster(e,'yes').length, maybe=roster(e,'maybe').length, no=roster(e,'no').length;
        const active=p.some(x=>x.id===state.selectedParticipant)?state.selectedParticipant:'';
        html+=`<div class="gt-card"><div class="gt-kicker">CLUB EVENT</div><h2>${esc(e.title||'모임')}</h2><div class="gt-info"><span>📅 ${esc(niceDate(e.date))}</span><span>🕒 ${esc(e.time||'시간 추후 공지')}</span><span>📍 ${esc(e.place||'장소 추후 공지')}</span></div>${e.description?`<div class="gt-message">${esc(e.description)}</div>`:''}
          ${state.admin?`<div class="gt-actions"><button class="gt-btn light" data-gt-action="edit">✎ 모임 수정 / 참석 대상</button><button class="gt-btn red" data-gt-action="delete">모임 삭제</button></div>`:''}
          <div class="gt-stat-grid"><div class="gt-stat"><b>${yes}</b><small>참석</small></div><div class="gt-stat"><b>${maybe}</b><small>미정</small></div><div class="gt-stat"><b>${no}</b><small>불참</small></div><div class="gt-stat"><b>${p.length-yes-maybe-no}</b><small>미응답</small></div></div>
          <section class="gt-roster-board"><h3>회원별 참석 여부 · 총 ${p.length}명</h3><div class="gt-muted">본인 이름을 클릭한 뒤 참석 · 미정 · 불참을 선택해 주세요. 모든 회원이 현재 응답을 볼 수 있습니다.</div>
          <div class="gt-name-grid">${p.map(person=>{
            const result=answers[person.id]||'';
            const statusText=result==='yes'?'✓ 참석':result==='maybe'?'? 미정':result==='no'?'× 불참':'미응답';
            const expanded=active===person.id;
            return `<div class="gt-person-card ${result?'gt-has-'+result:''} ${expanded?'is-open':''}">
              <button class="gt-name-button" data-gt-person="${esc(person.id)}" aria-expanded="${expanded}" ${state.busy?'disabled':''}>
                <span class="gt-name-label">${esc(person.name)}<small class="gt-member-type">${person.type==='extra'?'준회원·추가':'정회원'}</small></span>
                <span class="gt-person-status ${result}">${statusText}</span>
              </button>
              ${expanded?`<div class="gt-person-actions" role="group" aria-label="${esc(person.name)} 참석 여부">
                ${statuses.map(st=>`<button type="button" data-gt-choice="${st.id}" data-gt-person-id="${esc(person.id)}" aria-pressed="${result===st.id}" class="${result===st.id?'is-selected':''}" ${state.busy?'disabled':''}>${st.icon} ${st.label}</button>`).join('')}
              </div>`:''}
            </div>`;
          }).join('')}</div>
          <p class="gt-muted" style="margin:12px 0 0">선택하면 실시간 저장됩니다. 변경할 때도 이름을 다시 누르시면 됩니다. 평소 운동 출석률과는 별개입니다.</p></section>
          </div>`;
      }
    }
    root.innerHTML=html;
  }
  function modalHtml(e) {
    const isEdit=!!e;
    const defaultDate = dateNow() <= '2026-12-28' ? '2026-12-28' : dateNow();
    const defaultTitle = dateNow() <= '2026-12-28' ? '2026 브라더스 송년회' : '';
    const oldP=e?.participants||[];
    const main=members();
    const activeIds=new Set(main.map(m => m.id));
    state.draftExtras=oldP.filter(p => p.type==='extra'||!activeIds.has(p.id)).map(p=>({...p,type:'extra'}));
    const isChecked=id=>!isEdit||oldP.some(p=>p.id===id);
    return `<div class="gt-dialog" role="dialog" aria-modal="true" aria-label="모임 등록"><div class="gt-top"><h2>${isEdit?'모임 수정':'새 모임 등록'}</h2><button class="gt-btn light" data-gt-modal-close="1">닫기 ×</button></div>
      <form id="gt-event-form">
        <div class="gt-field"><label class="gt-label">모임 제목</label><input class="gt-input" name="title" required maxlength="80" value="${esc(e?.title||defaultTitle)}"></div>
        <div class="gt-grid2"><div class="gt-field"><label class="gt-label">날짜</label><input class="gt-input" type="date" name="date" required value="${esc(e?.date||defaultDate)}"></div><div class="gt-field"><label class="gt-label">시각 (선택)</label><input class="gt-input" type="time" name="time" value="${esc(e?.time||'')}"></div></div>
        <div class="gt-field"><label class="gt-label">장소</label><input class="gt-input" name="place" maxlength="100" value="${esc(e?.place||'')}" placeholder="추후 공지 가능"></div>
        <div class="gt-field"><label class="gt-label">안내 문구</label><textarea class="gt-input" name="description" maxlength="500">${esc(e?.description||'')}</textarea></div>
        <div class="gt-field"><label class="gt-label">정회원 참석 대상 (기본 전체 선택)</label><div class="gt-members">${main.map(m=>`<label class="gt-person"><input type="checkbox" name="regular" value="${esc(m.id)}" ${isChecked(m.id)?'checked':''}>${esc(m.name)}</label>`).join('')||'<div class="gt-muted">회원 데이터를 불러오는 중입니다.</div>'}</div></div>
        <div class="gt-field"><label class="gt-label">준회원·추가 대상자</label><div class="gt-inline"><input class="gt-input" id="gt-extra-input" placeholder="이름 입력 (쉼표로 여러 명 추가 가능)" maxlength="300"><button class="gt-btn light" type="button" data-gt-action="add-extra">+ 추가</button></div><div class="gt-extra" id="gt-extra-list"></div><div class="gt-muted">이 모임에만 추가되며 정회원·회비·일일 출석 명부에는 영향을 주지 않습니다.</div></div>
        <div class="gt-footer"><button class="gt-btn light" type="button" data-gt-modal-close="1">취소</button><button class="gt-btn" type="submit">${isEdit?'수정 저장':'모임 등록'}</button></div>
      </form></div>`;
  }
  function renderExtraList() {
    const el=$('#gt-extra-list');if(!el)return;
    el.innerHTML=state.draftExtras.map((p,i)=>`<button type="button" data-gt-remove-extra="${i}" title="대상에서 제외">${esc(p.name)} ×</button>`).join('')||'<span class="gt-muted">추가된 대상자가 없습니다.</span>';
  }
  function openModal(edit=false) {
    if (!state.admin) return note('관리자만 모임을 등록할 수 있습니다.');
    const e=edit?selectedEvent():null;state.editingId=e?.id||null;
    const m=document.createElement('div');m.id='gt-modal';m.innerHTML=modalHtml(e);document.body.appendChild(m);renderExtraList();
    $('#gt-event-form').addEventListener('submit',saveModal);
    setTimeout(()=>$('#gt-event-form [name="title"]')?.focus(),0);
  }
  function addExtra() {
    const el=$('#gt-extra-input');if(!el)return;
    const raw=el.value.trim();if(!raw)return;
    const existing=new Set([...state.draftExtras.map(p=>p.name.trim().toLowerCase()),...members().map(m=>m.name.trim().toLowerCase())]);
    let count=0;
    raw.split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean).forEach(name=>{
      if(name.length>30)return;
      if(existing.has(name.toLowerCase()))return;
      if(state.draftExtras.length>=60)return;
      existing.add(name.toLowerCase());state.draftExtras.push({id:uniqueId(),name,type:'extra'});count++;
    });
    el.value='';renderExtraList();if(!count)note('추가할 이름이 없거나 이미 등록된 이름입니다.');
  }
  async function saveModal(ev) {
    ev.preventDefault();
    const form=$('#gt-event-form');if(!form||state.busy)return;
    const f=new FormData(form), title=String(f.get('title')||'').trim(),date=String(f.get('date')||'');
    if(!title || !isValidDate(date))return note('모임 제목과 날짜를 확인해 주세요.');
    const primary=members().filter(m=>f.getAll('regular').includes(m.id)).map(m=>({id:idSafe(m.id),name:m.name,type:'regular'}));
    const participants=[...primary,...state.draftExtras];
    if(!participants.length)return note('참석 대상자를 한 명 이상 선택해 주세요.');
    const ids=new Set(participants.map(p=>p.id)); if(ids.size!==participants.length)return note('참석 대상자 ID가 중복되었습니다.');
    const data={title,date,time:String(f.get('time')||''),place:String(f.get('place')||'').trim(),description:String(f.get('description')||'').trim(),participants,participantIds:participants.map(p=>p.id),updatedAt:new Date().toISOString()};
    state.busy=true;
    const submit=form.querySelector('button[type="submit"]');if(submit)submit.disabled=true;
    try {
      const {fs,db}=state;
      if(state.editingId)await fs.updateDoc(fs.doc(db,'gatherings',state.editingId),data);
      else {const id=uniqueId();await fs.setDoc(fs.doc(db,'gatherings',id),{...data,responses:{},createdAt:new Date().toISOString()});state.selectedId=id;}
      $('#gt-modal')?.remove();note('모임이 저장되었습니다.');
    } catch(err) {note('저장 실패: '+displayError(err));} finally {state.busy=false;if(submit)submit.disabled=false;}
  }
  async function submitResponse(id,choice) {
    const e=selectedEvent(); if(!e||state.busy)return;
    if(!(e.participants||[]).some(p=>p.id===id))return note('참석 대상 이름을 선택해 주세요.');
    state.busy=true;render();
    try {
      // FieldPath updates one nested response, preserving all other member answers.
      await state.fs.updateDoc(state.fs.doc(state.db,'gatherings',e.id),new state.fs.FieldPath('responses',id),choice);
      note('참석 의사가 저장되었습니다.');
    } catch(err){note('응답 등록 실패: '+displayError(err));}
    finally{state.busy=false;state.selectedParticipant='';render();}
  }
  async function deleteEvent(){
    const e=selectedEvent(); if(!state.admin||!e)return;
    if(!window.confirm(`“${e.title}” 모임과 참석 응답을 모두 삭제할까요?`))return;
    try {await state.fs.deleteDoc(state.fs.doc(state.db,'gatherings',e.id));note('모임을 삭제했습니다.');}
    catch(err){note('삭제 실패: '+displayError(err));}
  }
  document.addEventListener('click',e=>{
    if(e.target.closest('#gt-menu') || e.target.closest('[data-gt-home-gatherings]')){e.preventDefault();e.stopPropagation();openPage();return;}
    if(!state.open && !$('#gt-modal'))return;
    if(e.target.closest('[data-page]')){closePage();return;}
    const action=e.target.closest('[data-gt-action]');
    if(action){
      const k=action.dataset.gtAction;
      if(k==='create')openModal(false); else if(k==='edit')openModal(true);else if(k==='delete')deleteEvent();else if(k==='add-extra')addExtra();return;
    }
    const event=e.target.closest('[data-gt-event]');if(event){state.selectedId=event.dataset.gtEvent;state.selectedParticipant='';render();return;}
    const person=e.target.closest('[data-gt-person]');if(person){state.selectedParticipant=state.selectedParticipant===person.dataset.gtPerson?'':person.dataset.gtPerson;render();return;}
    const choice=e.target.closest('[data-gt-choice]');if(choice){submitResponse(choice.dataset.gtPersonId,choice.dataset.gtChoice);return;}
    const remove=e.target.closest('[data-gt-remove-extra]');if(remove){state.draftExtras.splice(Number(remove.dataset.gtRemoveExtra),1);renderExtraList();return;}
    if(e.target.closest('[data-gt-modal-close]') || e.target.id==='gt-modal'){$('#gt-modal')?.remove();return;}
  },true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && $('#gt-modal')){$('#gt-modal').remove();return;}
    if(e.key==='Enter' && e.target?.id==='gt-extra-input'){e.preventDefault();addExtra();}
  });
  function boot() { observeHub(); connect(); syncDirectRoute(); }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);
  else boot();
})();
