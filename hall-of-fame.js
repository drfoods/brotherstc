/* BROTHERS TC HUB v36 · 월간 명예의 전당
 * - 브라더스 기존 회원/출석 state와 실시간 연동
 * - 매월 말일 17시쯤 GitHub Actions에서 별도 확정한 Firestore hallOfFame 보관
 * - 전체 순위/과거 확정 순위는 조회 전용
 */
(() => {
  'use strict';
  const STYLE_ID = 'bro-hof-v36-styles';
  const MODAL_ID = 'bro-hof-v36-dialog-wrap';
  const TZ = 'Asia/Seoul';
  const archives = new Map();
  let latestState = null;
  let archiveUnsub = null;
  let chosenMonth = null;
  let lastFocused = null;
  let lastTimeStamp = '';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const kstParts = () => {
    const p = new Intl.DateTimeFormat('en-CA', {timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23',minute:'2-digit'}).formatToParts(new Date());
    return Object.fromEntries(p.filter(x => x.type !== 'literal').map(x => [x.type,x.value]));
  };
  const clock = () => {const p=kstParts();return {date:`${p.year}-${p.month}-${p.day}`,time:`${p.hour}:${p.minute}`,month:`${p.year}-${p.month}`};};
  const ymLabel = ym => `${Number(ym.slice(5,7))}월`;
  const monthDays = ym => new Date(Number(ym.slice(0,4)),Number(ym.slice(5,7)),0).getDate();
  const monthEnd = ym => `${ym}-${String(monthDays(ym)).padStart(2,'0')}`;
  const isWeekday = str => {const [y,m,d]=str.split('-').map(Number);const dow=new Date(Date.UTC(y,m-1,d)).getUTCDay();return dow>0&&dow<6;};
  const weekdaysUntil = (ym,limit) => {let count=0;for(let d=1;d<=monthDays(ym);d++){const date=`${ym}-${String(d).padStart(2,'0')}`;if(date<=limit&&isWeekday(date))count++;}return count;};
  function isClosedWithoutArchive(ym) {
    const t=clock();return ym===t.month && t.date===monthEnd(ym) && t.time>='17:00' && !archives.has(ym);
  }
  function currentMembers(state) {return (state?.members||[]).filter(m=>m && m.active!==false);}
  function liveRanking(state, ym) {
    const t=clock();const end=ym===t.month?t.date:monthEnd(ym);
    const members=currentMembers(state);
    const memberIds=new Set(members.map(m=>String(m.id)));
    const oldEventDates=new Map((state.events||[]).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(String(x?.date||''))).map(x=>[String(x.id),String(x.date)]));
    const perDate=new Map();
    for (const record of (state.attendance||[])) {
      if (!record || !memberIds.has(String(record.memberId))) continue;
      const eid=String(record.eventId||'');
      const match=/^day_(\d{4}-\d{2}-\d{2})$/.exec(eid);
      const date=match?match[1]:oldEventDates.get(eid);
      if (!date || !date.startsWith(ym) || date>end || !isWeekday(date)) continue;
      const key=`${record.memberId}|${date}`;
      const old=perDate.get(key);
      if (!old || (match && !old.isDay)) perDate.set(key,{status:record.status,isDay:!!match});
    }
    const count=new Map(members.map(m=>[String(m.id),0]));
    for (const [key,info] of perDate) {if(info.status==='yes'){const id=key.split('|')[0];count.set(id,(count.get(id)||0)+1);}}
    const ranked=members.map(m=>({memberId:String(m.id),name:String(m.name||''),attendanceDays:count.get(String(m.id))||0}))
      .sort((a,b)=>b.attendanceDays-a.attendanceDays||a.name.localeCompare(b.name,'ko'));
    let prev=-1, rank=0;
    ranked.forEach((r,i)=>{if(r.attendanceDays!==prev)rank=i+1;r.rank=rank;prev=r.attendanceDays;});
    return {month:ym,meetingDays:weekdaysUntil(ym,end),ranking:ranked,final:false};
  }
  function dataForMonth(ym) {
    if(archives.has(ym)) return {...archives.get(ym),final:true};
    if(ym!==clock().month) return null; // 과거달은 확정 기록만 조회합니다.
    if(!latestState) return null;
    return liveRanking(latestState,ym);
  }
  function winnerLine(data) {
    if(!data) return '<span class="bro-hof-muted">해당 월에 저장된 확정 기록이 없습니다.</span>';
    const top=data.ranking?.[0]?.attendanceDays||0;
    if(!top) return '<span class="bro-hof-muted">아직 참석 체크 기록이 없습니다.</span>';
    const winners=data.ranking.filter(x=>x.attendanceDays===top).map(x=>x.name);
    return `<span class="bro-hof-winner">${esc(winners.join(' · '))}</span> <span>${winners.length>1?'공동 ':''}1위 · ${data.meetingDays}일 중 ${top}회 참석</span>`;
  }
  function cardHtml() {
    const ym=clock().month;
    const closed=isClosedWithoutArchive(ym);
    const data=dataForMonth(ym);
    const winner=closed ? '<span class="bro-hof-muted">이달 순위 마감 중 · 확정 기록 등록 대기</span>' : winnerLine(data);
    return `<button type="button" class="bro-hof-card" data-bro-hof-open="1" aria-label="${ymLabel(ym)} 명예의 전당 순위와 월별 확정 기록 보기">
      <span class="bro-hof-medal" aria-hidden="true">🏆</span><span class="bro-hof-content"><span class="bro-hof-title">${ymLabel(ym)} 명예의 전당 <small>${data?.final?'확정':'진행 중'}</small></span><span class="bro-hof-desc">${winner}</span></span><span class="bro-hof-link">전체 순위 ›</span>
    </button>`;
  }
  function monthsAvailable() {return [...new Set([clock().month,...archives.keys()])].sort().reverse();}
  function modalHtml() {
    const ym=chosenMonth||clock().month;
    const data=dataForMonth(ym);
    const final=Boolean(data?.final);
    const closed=isClosedWithoutArchive(ym);
    const t=clock();const dateDesc=final?`1일 ~ 말일 (${data.meetingDays}일)`:`1일 ~ ${Number(t.date.slice(-2))}일 (${data?.meetingDays||0}일)`;
    const options=monthsAvailable().map(m=>`<option value="${m}" ${ym===m?'selected':''}>${esc(m.replace('-','년 '))}월${archives.has(m)?' · 확정':''}</option>`).join('');
    const rows=(data?.ranking||[]).map(r=>`<div class="bro-hof-row"><span class="bro-hof-rank">${r.rank}위</span><strong>${esc(r.name)}</strong><span>${data.meetingDays}일 중 <b>${r.attendanceDays}회</b></span></div>`).join('');
    const message=closed?'매월 말일 오후 5시 이후 순위를 확정하여 등록합니다. 현재 마감 처리 중입니다.':(!data?'해당 월의 확정 기록이 아직 등록되지 않았습니다.':(rows?'':'회원 기록이 없습니다.'));
    return `<div class="bro-hof-modal" role="dialog" aria-modal="true" aria-labelledby="bro-hof-label" tabindex="-1">
      <button type="button" class="bro-hof-close" data-bro-hof-close="1" aria-label="닫기">×</button>
      <h2 id="bro-hof-label">🏆 ${esc(ym.slice(0,4))}년 ${ymLabel(ym)} 명예의 전당</h2>
      <p class="bro-hof-subtitle">${final?'🔒 월말 확정 기록 · 조회 전용':(closed?'월말 마감 진행 중':'이번 달 실시간 참석 체크 순위')} · ${dateDesc}</p>
      <label class="bro-hof-month-control">조회할 월 <select id="bro-hof-month" aria-label="월별 명예의 전당 선택">${options}</select></label>
      <div class="bro-hof-list">${message?`<p class="bro-hof-empty">${esc(message)}</p>`:rows}</div>
      <p class="bro-hof-note">월~금 운동 가능일수 기준 · ‘참석’ 체크만 1일 1회 인정 · 공동 순위 인정.<br>확정 기록은 이후 출석 체크를 바꾸더라도 수정되지 않습니다.${final&&data?.finalizedAt?`<br>마감 등록: ${esc(data.finalizedAt)}`:''}</p>
    </div>`;
  }
  function refreshModal() {const node=document.getElementById(MODAL_ID);if(node)node.innerHTML=modalHtml();}
  function openModal() {
    if(!latestState)return;
    lastFocused=document.activeElement;
    chosenMonth=clock().month;
    const overlay=document.createElement('div');overlay.id=MODAL_ID;overlay.className='bro-hof-overlay';document.body.appendChild(overlay);
    refreshModal();overlay.querySelector('.bro-hof-close')?.focus();
  }
  function closeModal() {document.getElementById(MODAL_ID)?.remove();if(lastFocused?.isConnected)lastFocused.focus();lastFocused=null;}
  function refreshCard() {if(!latestState)return;const card=document.querySelector('.bro-hof-card');if(card)card.outerHTML=cardHtml();refreshModal();}
  function setArchives(rows) {
    archives.clear();for(const d of rows||[])if(/^\d{4}-(0[1-9]|1[0-2])$/.test(d.month||'')&&Array.isArray(d.ranking))archives.set(d.month,d);
    refreshCard();
  }
  function connect(db,fs) {
    if(archiveUnsub)archiveUnsub();
    archiveUnsub=fs.onSnapshot(fs.collection(db,'hallOfFame'),snap=>setArchives(snap.docs.map(doc=>({...doc.data(),month:doc.id}))),error=>{
      console.warn('명예의 전당 확정 기록을 불러오지 못했습니다. Firestore 보안 규칙을 확인하세요.',error);
    });
  }
  function styleOnce() {
    if(document.getElementById(STYLE_ID))return;
    const el=document.createElement('style');el.id=STYLE_ID;
    el.textContent=`
      .bro-hof-card{width:100%;border:1px solid #b8d79f;border-radius:16px;background:linear-gradient(110deg,#f6ffe9,#e7f7d2);padding:15px 18px;margin:13px 0 17px;display:flex;align-items:center;gap:13px;color:#1a3422;font-family:inherit;text-align:left;cursor:pointer}
      .bro-hof-card:hover{border-color:#8abc55;box-shadow:0 6px 20px #133e1a13}.bro-hof-card:focus-visible{outline:3px solid #83af56;outline-offset:3px}
      .bro-hof-medal{background:#193320;border-radius:12px;width:42px;height:42px;display:grid;place-items:center;flex:none;font-size:22px}
      .bro-hof-content{min-width:0;display:flex;flex:1;flex-direction:column;gap:4px}.bro-hof-title{font-size:18px;font-weight:900;letter-spacing:-.4px}.bro-hof-title small{font-size:11px;margin-left:5px;color:#6d8c56;font-weight:800}
      .bro-hof-desc{font-size:14px;font-weight:850;line-height:1.45;color:#2d552b}.bro-hof-muted{color:#6b8066;font-weight:650}
      .bro-hof-winner{color:#235e1e;animation:bro-hof-pulse 2.1s ease-in-out infinite}@keyframes bro-hof-pulse{0%,100%{opacity:1}50%{opacity:.56}}
      @media(prefers-reduced-motion:reduce){.bro-hof-winner{animation:none}}
      .bro-hof-link{color:#31592b;font-weight:850;font-size:12px;white-space:nowrap}
      .bro-hof-overlay{position:fixed;z-index:10001;inset:0;background:#0c1f12ae;display:grid;place-items:center;padding:16px;box-sizing:border-box}
      .bro-hof-modal{background:#fff;color:#1c3222;position:relative;width:min(100%,540px);max-height:87dvh;overflow:auto;border-radius:20px;padding:25px;box-sizing:border-box;box-shadow:0 22px 70px #0004}
      .bro-hof-modal h2{font-size:23px;margin:0 45px 4px 0;letter-spacing:-.6px}.bro-hof-subtitle{margin:7px 0 18px;color:#617461;font-size:12px;line-height:1.7}
      .bro-hof-close{position:absolute;right:17px;top:14px;border:0;background:#eaf4e2;border-radius:9px;width:36px;height:36px;font-size:24px;cursor:pointer;color:#24452a}
      .bro-hof-month-control{display:flex;justify-content:space-between;gap:10px;align-items:center;background:#edf6e6;padding:10px 13px;border-radius:11px;font-size:13px;font-weight:850;margin-bottom:11px}
      .bro-hof-month-control select{border:1px solid #b8d7a3;border-radius:9px;background:#fff;color:#1b3523;font-size:13px;padding:8px;max-width:70%;font-family:inherit}
      .bro-hof-row{display:flex;align-items:center;gap:12px;border-bottom:1px solid #e9efe5;padding:12px 4px;font-size:14px}.bro-hof-row strong{flex:1;font-size:15px}
      .bro-hof-row>span:last-child{white-space:nowrap;font-size:13px;color:#486b40}.bro-hof-row>span:last-child b{color:#1a4520;font-size:16px}
      .bro-hof-rank{width:37px;flex:none;color:#5c7759;font-weight:900}.bro-hof-row:first-child .bro-hof-rank{color:#ae8700}
      .bro-hof-empty{font-size:14px;color:#71816e;text-align:center;padding:20px 6px}.bro-hof-note{font-size:11px;line-height:1.8;color:#738173;margin:16px 0 0}
      @media(max-width:760px){.bro-hof-card{padding:12px 11px;gap:10px}.bro-hof-medal{width:38px;height:38px;font-size:20px}.bro-hof-title{font-size:16px}.bro-hof-desc{font-size:12px}.bro-hof-link{font-size:10px}.bro-hof-modal{padding:22px 16px}.bro-hof-modal h2{font-size:20px}}
    `;
    document.head.appendChild(el);
  }
  function render(state) {
    if(!state || !Array.isArray(state.members)||!Array.isArray(state.attendance))return;
    latestState=state;styleOnce();
    if(state.page!=='home'&&state.page!=='attendance'){closeModal();return;}
    const main=document.querySelector('#app main');if(!main)return;
    if(main.querySelector('.bro-hof-card')) {refreshCard();return;}
    const container=document.createElement('div');container.innerHTML=cardHtml();const card=container.firstElementChild;
    if(state.page==='home') {const next=main.querySelector('.home-quick');if(next)main.insertBefore(card,next);else main.querySelector('.weekly-board')?.after(card);}
    else {const picker=main.querySelector('#member-pick-grid')?.closest('section.panel');if(picker)picker.after(card);else main.querySelector('.weekly-board')?.after(card);}
    refreshModal();
  }
  document.addEventListener('click',event=>{
    if(event.target.closest('[data-bro-hof-open]')){openModal();return;}
    if(event.target.closest('[data-bro-hof-close]')||event.target.id===MODAL_ID){closeModal();}
  });
  document.addEventListener('change',event=>{if(event.target.id==='bro-hof-month'){chosenMonth=event.target.value;refreshModal();}});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&document.getElementById(MODAL_ID))closeModal();});
  const updateOnClock=()=>{const t=clock();const stamp=`${t.date} ${t.time.slice(0,2)}:${Math.floor(Number(t.time.slice(3))/5)}`;if(stamp!==lastTimeStamp){lastTimeStamp=stamp;refreshCard();}};
  window.setInterval(updateOnClock,30000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshCard();});
  window.BROTHERS_HOF={render,connect,getRanking:(ym=clock().month)=>dataForMonth(ym)?.ranking||[],setArchives};
})();
