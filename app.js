import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const C = window.TNB_CSR_CONFIG;
const SECTION_TYPES = {
  Hockey: ['TNB Thunderstars','TNB Thunderbolts','National Team / Elite Hockey','School Hockey Development','Hockey Equipment & Facilities','Hockey Events & Competitions','Other Hockey'],
  Golf: ['TNB Golf Team','Golf Development','Golf Tournament / Event','Golf Sponsorship','Golf Facilities','Other Golf'],
  CSR: ['Hockey','Malaysia Hockey Confederation (MHC)','Sekolah Angkat Hoki','Serahan Kayu Hoki','Golf','Other Sport']
};
const SECTIONS = Object.keys(SECTION_TYPES);
// names used before the CSR subtopics were renamed
const OLD_TYPES = {'Sekolah Angkat':'Sekolah Angkat Hoki','Golf CSR':'Golf','Other Sports CSR':'Other Sport'};
const DEFAULT_BUDGETS = {2027:{Hockey:4000000,CSR:8000000,Golf:700000}};
let budgets={}, budgetError=false, activeType='all';
const $ = id => document.getElementById(id);
let auth, db, currentUser, records = [];
let activeSection='all', activeStatus='all', selectedId=null, viewRows=[];
let programmeMap = null, pickerMap = null, pickerMarker = null, mapMarkers = [];
const SECTION_COLORS = { Hockey: '#1769aa', Golf: '#16845b', CSR: '#c58b24' };
const money = n => new Intl.NumberFormat('en-MY',{style:'currency',currency:'MYR',maximumFractionDigits:0}).format(Number(n)||0);
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(msg){const el=$('toast');el.textContent=msg;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2600)}
function setupError(msg){$('loginMessage').textContent=msg;$('loginMessage').classList.add('error')}
function validConfig(){return C?.firebase?.apiKey&&!C.firebase.apiKey.startsWith('YOUR_')&&C.firebase.projectId&&!C.firebase.projectId.startsWith('YOUR_')&&C.firebase.appId&&!C.firebase.appId.startsWith('YOUR_')}
function init(){if(!validConfig()){setupError('Setup required: add your Firebase Web App values in config.js before signing in.');$('loginBtn').disabled=true;return}const app=initializeApp(C.firebase);auth=getAuth(app);db=getFirestore(app);onAuthStateChanged(auth,async user=>{if(!user){currentUser=null;$('appView').classList.add('hidden');$('loginView').classList.remove('hidden');return}try{const access=await getDoc(doc(db,'config','access'));const admins=(access.exists()?access.data().admins:[])||[];if(!admins.map(x=>String(x).toLowerCase()).includes(String(user.email||'').toLowerCase())){await signOut(auth);setupError('This Google account is not on the administrator access list.');return}currentUser=user;$('loginView').classList.add('hidden');$('appView').classList.remove('hidden');$('userName').textContent=user.displayName||'Administrator';$('userEmail').textContent=user.email;$('avatar').textContent=(user.displayName||user.email||'A').slice(0,1).toUpperCase();$('connectionStatus').textContent='● Live database';$('connectionStatus').style.color='var(--green)';await loadRecords()}catch(e){console.error(e);if(e.code==='permission-denied'){await signOut(auth);setupError('This Google account is not on the administrator access list.')}else setupError('Unable to verify administrator access. Check Firestore rules and config/access.')}})}
async function loadRecords(){const snap=await getDocs(collection(db,'sports_programmes'));records=snap.docs.map(d=>{const r={id:d.id,...d.data()};r.section=r.section||'CSR';r.category=OLD_TYPES[r.category]||r.category;return r});await loadBudgets();renderAll()}
async function loadBudgets(){try{const s=await getDocs(collection(db,'sports_budgets'));budgets=Object.fromEntries(s.docs.map(d=>[d.id,d.data()]));budgetError=false}catch(e){console.error(e);budgets={};budgetError=true}}
// built here so that an older cached index.html still works
let showSubtopics=false;
function ensureBudgetUi(){
  if($('budgetCard'))return;
  const year=$('yearFilter');year.querySelector('[value="all"]')?.remove();year.value='2027';
  [$('sectionChips'),$('budget').closest('label'),document.querySelector('.lower')].forEach(el=>el?.classList.add('hidden'));
  const sort=$('sortBy').querySelector('[value="value"]');if(sort)sort.textContent='Expenditure, high to low';
  const table=document.createElement('section');table.id='tableCard';table.className='summaries';ensureNposFields();$('mapMessage').after(table);
  table.addEventListener('click',e=>{const t=e.target.closest('[data-approval],[data-payment]');if(!t)return;const {approval,payment}=t.dataset;if(approval)activeApproval=activeApproval===approval?'all':approval;else activePayment=activePayment===payment?'all':payment;selectedId=null;render()});
  const card=document.createElement('section');card.id='budgetCard';card.className='overview';$('kpis').before(card);
  const pending=document.createElement('section');pending.id='pendingCard';pending.className='card';card.before(pending);
  pending.addEventListener('click',e=>{const t=e.target.closest('[data-id],[data-act]');if(!t)return;if(t.dataset.act){showAllPending=!showAllPending;renderPending()}else{selectedId=t.dataset.id;renderDetail();$('detail').closest('.side').scrollIntoView({behavior:'smooth',block:'center'})}});
  const report=document.createElement('button');report.type='button';report.id='reportBtn';report.className='btn';report.textContent='Management report';report.addEventListener('click',openReport);$('addProjectBtn').before(report);
  const backup=document.createElement('button');backup.type='button';backup.id='backupBtn';backup.className='btn';backup.textContent='Full backup (Excel)';backup.addEventListener('click',fullBackup);report.before(backup);
  ensureCompareTab();
  $('projectForm').addEventListener('input',()=>{if($('dupWarning')||document.querySelector('#projectForm .field-error'))clearFormChecks()});
  card.addEventListener('click',e=>{
    const t=e.target.closest('[data-act],[data-pillar],[data-type]');if(!t)return;
    if(t.dataset.act==='budgets')return openBudgets();
    if(t.dataset.act==='subtopics'){showSubtopics=!showSubtopics}
    else if(t.dataset.type){const same=activeType===t.dataset.type;activeSection='CSR';activeType=same?'all':t.dataset.type}
    else{activeSection=activeSection===t.dataset.pillar?'all':t.dataset.pillar;activeType='all'}
    render();
  });
  const dialog=document.createElement('dialog');dialog.id='budgetDialog';document.body.append(dialog);
  dialog.addEventListener('submit',saveBudgets);
  dialog.addEventListener('click',e=>{if(e.target.dataset.act==='close')dialog.close()});
}
const budgetYear=()=>$('yearFilter').value;
const planFor=year=>budgets[year]||DEFAULT_BUDGETS[year]||{};
const total=(rows,k)=>rows.reduce((a,r)=>a+(Number(r[k])||0),0);
function renderBudgets(){
  ensureBudgetUi();
  const year=budgetYear(),plan=planFor(year),inYear=records.filter(r=>String(r.year)===year);
  const all=SECTIONS.reduce((a,s)=>a+(Number(plan[s])||0),0),used=total(inYear,'spent');
  const note=budgetError?'Budgets could not be loaded. Publish the latest firestore.rules in Firebase, then reload.':budgets[year]?'':'Budgets for this year are not saved yet. Click Edit budgets.';
  const cards=['Hockey','CSR','Golf'].map(s=>{const rows=inYear.filter(r=>r.section===s),b=Number(plan[s])||0,a=total(rows,'spent'),left=b-a,pct=b?Math.round(a/b*100):0;
    const subs=s!=='CSR'?'':`<button class="linkish" data-act="subtopics" aria-expanded="${showSubtopics}">${showSubtopics?'Hide':'View'} ${SECTION_TYPES.CSR.length} subtopics</button>`+(showSubtopics?`<div class="subs">${SECTION_TYPES.CSR.map(t=>`<button data-type="${esc(t)}" aria-pressed="${activeSection==='CSR'&&activeType===t}"><span>${esc(t)}</span><b>${money(total(rows.filter(r=>r.category===t),'spent'))}</b></button>`).join('')}</div>`:'');
    return `<article class="pillar ${activeSection===s?'on':''}"><button class="pillar-main" data-pillar="${s}" aria-pressed="${activeSection===s}"><span class="name">${s}</span><strong>${money(b)}</strong><span class="track"><i class="${left<0?'over':''}" style="width:${b?Math.min(100,pct):a?100:0}%"></i></span><span class="row"><span>${b?pct+'% spent':'No budget set'}</span><span class="${left<0?'over-text':''}">${left<0?money(-left)+' over':money(left)+' left'}</span></span></button>${subs}</article>`}).join('');
  $('budgetCard').innerHTML=`<div class="overview-head"><div><h2>Budget overview, FY${esc(year)}</h2><p>Total ${money(all)} · Spent ${money(used)} · Remaining ${money(all-used)}</p></div><button class="btn" data-act="budgets">Edit budgets</button></div>${note?`<p class="small muted">${note}</p>`:''}<div class="pillars">${cards}</div>`;
}
function openBudgets(){
  if(budgetError)return toast('Publish the latest firestore.rules first');
  const year=budgetYear(),plan=planFor(year),d=$('budgetDialog');
  d.innerHTML=`<form class="budget-form"><h2>FY${esc(year)} budgets</h2>${['Hockey','CSR','Golf'].map(s=>`<label>${s} total budget (RM)<input name="${s}" type="number" min="0" step="0.01" required value="${Number(plan[s])||0}"></label>`).join('')}<div class="buttons"><button type="button" data-act="close">Cancel</button><button type="submit" class="save">Save budgets</button></div></form>`;
  d.showModal();
}
async function saveBudgets(e){
  e.preventDefault();const year=budgetYear(),data={updatedAt:serverTimestamp(),updatedBy:currentUser.email};
  for(const s of SECTIONS){const n=Number(e.target.elements[s].value);if(!Number.isFinite(n)||n<0){toast('Enter a valid budget');return}data[s]=n}
  try{await setDoc(doc(db,'sports_budgets',year),data);budgets[year]=data;$('budgetDialog').close();renderBudgets();toast(`FY${year} budgets saved`)}catch(err){toast('Save failed: '+err.message)}
}
const STATUSES=['Planned','Ongoing','Completed','On hold'];
function slug(s){return String(s||'').toLowerCase().replace(/\s+/g,'-')}
function filtered(skip){const y=$('yearFilter').value,st=$('stateFilter').value,q=$('searchInput').value.trim().toLowerCase();return records.filter(r=>(y==='all'||String(r.year)===y)&&(st==='all'||r.state===st)&&(skip==='section'||activeSection==='all'||r.section===activeSection)&&(skip==='section'||activeSection!=='CSR'||activeType==='all'||r.category===activeType)&&(skip==='status'||activeStatus==='all'||r.status===activeStatus)&&(skip==='approval'||activeApproval==='all'||approvalOf(r)===activeApproval)&&(skip==='payment'||activePayment==='all'||payGroup(r)===activePayment)&&(!q||[r.name,r.state,r.partner,r.category,r.section,r.location].some(v=>String(v||'').toLowerCase().includes(q))))}
function renderAll(){
  const state=$('stateFilter'),chosen=state.value;
  state.innerHTML='<option value="all">All states</option>'+[...new Set(records.map(r=>r.state).filter(Boolean))].sort().map(s=>`<option>${esc(s)}</option>`).join('');
  state.value=[...state.options].some(o=>o.value===chosen)?chosen:'all';
  render();
}
function render(){
  ensureBudgetUi();
  $('statusFilter').value=activeStatus;
  renderBudgets();
  viewRows=filtered();
  const inSection=filtered('section'),inStatus=filtered('status');
  $('sectionChips').innerHTML=['all',...SECTIONS].map(s=>`<button class="chip" data-section="${s}" aria-pressed="${s===activeSection}">${s==='all'?'All sports':s} <span>${s==='all'?inSection.length:inSection.filter(r=>r.section===s).length}</span></button>`).join('');
  $('kpis').innerHTML=[['Programmes',viewRows.length.toLocaleString()],['Participants',total(viewRows,'beneficiaries').toLocaleString()],['Expenditure',money(total(viewRows,'spent'))]].map(([l,v])=>`<div class="kpi"><span>${l}</span><strong>${v}</strong></div>`).join('');
  const counts=STATUSES.map(s=>({s,n:inStatus.filter(r=>r.status===s).length}));
  $('pipeBar').innerHTML=counts.filter(c=>c.n).map(c=>`<span class="${slug(c.s)}" style="flex:${c.n}" title="${c.s}: ${c.n}"></span>`).join('');
  $('pipeLegend').innerHTML=counts.map(c=>`<button data-status="${c.s}" aria-pressed="${c.s===activeStatus}"><i class="dot ${slug(c.s)}"></i>${c.s} <b>${c.n}</b></button>`).join('');
  renderList();renderDetail();renderPending();renderProgrammeTable();renderProgrammeMap();renderCompare();
}
function renderList(){
  const by=$('sortBy').value,text=k=>(a,b)=>String(a[k]||'').localeCompare(String(b[k]||''));
  const order={updated:(a,b)=>(b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0),value:(a,b)=>(Number(b.spent)||0)-(Number(a.spent)||0),name:text('name'),status:(a,b)=>STATUSES.indexOf(a.status)-STATUSES.indexOf(b.status),state:text('state')}[by];
  $('listCount').textContent=`(${viewRows.length})`;
  $('list').innerHTML=viewRows.length?[...viewRows].sort(order).map(r=>`<button class="item" data-id="${esc(r.id)}"><span class="nm">${esc(r.name)}</span><span class="val">${money(r.spent)}</span><span class="meta"><span class="pill"><i class="dot ${slug(r.status)}"></i>${esc(r.status)}</span>${esc(r.section)} · ${esc(r.year)}${r.state?' · '+esc(r.state):''}</span></button>`).join(''):'<p class="empty">No programmes match.</p>';
}
function renderDetail(){
  const r=viewRows.find(x=>x.id===selectedId);
  $('list').classList.toggle('hidden',!!r);$('detail').classList.toggle('hidden',!r);
  if(!r){selectedId=null;return}
  const rows=[['Section',r.section],['Type',r.category],['Financial year',r.year],['Status',r.status],['Location',[r.location,r.state].filter(Boolean).join(', ')],['Partner',r.partner],['Lead',r.lead],['Expenditure',money(r.spent)],['Participants',r.beneficiaries],['Date',r.programmeDate],['Impact',r.impact],['Applicant name',r.applicantName],['Applicant email',r.applicantEmail],['No. vendor',r.vendorNo],['Budget Code',r.budgetCode],['Tax',r.tax],['NPOS submission date',r.nposSubmissionDate],['Approval',r.approval||'Not set'],['NPOS status',r.nposStatus||'Not submitted'],['NPOS no.',r.nposNo],['NPOS payment date',r.nposPaymentDate],['Payment status',r.paymentStatus||'Pending'],['Clearance date',r.clearanceDate]];
  $('detail').innerHTML=`<button class="btn small" data-act="back">← Back to list</button><h3>${esc(r.name)}</h3><dl>${rows.map(([k,v])=>`<dt>${k}</dt><dd>${esc(v||v===0?v:'—')}</dd>`).join('')}</dl><h4 class="docs-head">Documents (${DOCS.filter(([k])=>safeLink(r[k])).length} of ${DOCS.length})</h4>${DOCS.map(([k,l])=>`<div class="doc-row"><span>${l}</span>${safeLink(r[k])?`<a href="${esc(safeLink(r[k]))}" target="_blank" rel="noopener noreferrer">Open ↗</a>`:'<span class="missing">Missing</span>'}</div>`).join('')}<div class="actions"><button class="btn small primary" data-act="edit">Edit</button><button class="btn small danger" data-act="delete">Delete</button></div>`;
}
const NPOS_STATUSES=['Not submitted','Submitted'], PAY_STATUSES=['Paid','Rejected'];
const APPLICANT_KEYS=['applicantName','applicantEmail','vendorNo','budgetCode','tax','nposSubmissionDate'];
const DOCS=[['approvalLink','Approval paper'],['reportLink','Report']], DOC_KEYS=DOCS.map(d=>d[0]);
const safeLink=v=>/^https:\/\/\S+$/i.test(String(v||'').trim())?String(v).trim():'';
const NPOS_KEYS=['approval','nposStatus','nposNo','nposPaymentDate','paymentStatus','clearanceDate'];
function ensureNposFields(){
  if($('nposStatus'))return;
  const options=list=>list.map(v=>`<option>${v}</option>`).join('');
  $('impact').closest('label').insertAdjacentHTML('beforebegin',`<h3 class="wide form-head">Applicant and spending</h3><label>Applicant name<input id="applicantName" maxlength="120"></label><label>Applicant email<input id="applicantEmail" type="email" maxlength="120"></label><label>No. vendor<input id="vendorNo" maxlength="60"></label><label>Budget Code<input id="budgetCode" maxlength="60"></label><label>Tax<select id="tax"><option>No</option><option>Yes</option></select></label><h3 class="wide form-head">Approval and payment</h3><label>Approval<select id="approval"><option value="">Not set</option>${options(APPROVERS.map(a=>a[0]))}</select></label><label>NPOS status<select id="nposStatus">${options(NPOS_STATUSES)}</select></label><label>NPOS no.<input id="nposNo" maxlength="60"></label><label>NPOS submission date<input id="nposSubmissionDate" type="date"></label><label>NPOS payment date<input id="nposPaymentDate" type="date"></label><label>Payment status<select id="paymentStatus"><option value="">Pending</option>${options(PAY_STATUSES)}</select></label><label>Clearance date<input id="clearanceDate" type="date"></label>`);
  $('tax').closest('label').before($('spent').closest('label'));
  $('impact').closest('label').insertAdjacentHTML('beforebegin',`<h3 class="wide form-head">Documents</h3>${DOCS.map(([k,l])=>`<label>${l} link<input id="${k}" type="url" placeholder="https://"></label>`).join('')}`);
}
const payGroup=r=>r.paymentStatus==='Paid'?'Paid':r.paymentStatus==='Rejected'?'Rejected':r.nposStatus==='Submitted'?'Submitted':'Not submitted';
const APPROVERS=[['Senior Manager','#2563c9'],['Head CA','#1f9d5c'],['CGBSO','#7c4dcc'],['CEO','#d64545'],['Chairman','#e8842a'],['Board','#d4537e']];
const PAY_GROUPS=[['Not submitted','#8a948f'],['Submitted','#e8c000'],['Paid','#1f9d5c'],['Rejected','#d64545']];
let activeApproval='all', activePayment='all';
const approvalOf=r=>APPROVERS.some(([n])=>n===r.approval)?r.approval:'Not set';
function pipeCard(title,kind,groups,keyOf,active){
  const rows=filtered(kind);
  const items=groups.map(([name,color])=>{const x=rows.filter(r=>keyOf(r)===name);return{name,color,count:x.length,spent:total(x,'spent')}}).filter(g=>g.name!=='Not set'||g.count||active==='Not set');
  return `<div class="card"><h2>${title}</h2><div class="pipe-bar">${items.filter(g=>g.count).map(g=>`<span style="flex:${g.count};background:${g.color}" title="${g.name}: ${g.count}"></span>`).join('')}</div><div class="key">${items.map(g=>`<button data-${kind}="${g.name}" aria-pressed="${active===g.name}"><i class="dot" style="background:${g.color}"></i> ${g.name} <b>${g.count}</b> <span>${money(g.spent)}</span></button>`).join('')}</div></div>`;
}
function renderProgrammeTable(){
  const states=[...new Set(viewRows.map(r=>r.state||'State not set'))].map(name=>{const rows=viewRows.filter(r=>(r.state||'State not set')===name);return{name,rows,spent:total(rows,'spent')}}).sort((a,b)=>b.spent-a.spent||b.rows.length-a.rows.length);
  const stateHtml=states.length?states.map(s=>`<div class="state-row"><div class="line"><b>${esc(s.name)} · ${s.rows.length} programme${s.rows.length>1?'s':''}</b><b>${money(s.spent)}</b></div><div class="pipe-bar">${STATUSES.map(st=>{const n=s.rows.filter(r=>r.status===st).length;return n?`<span class="${slug(st)}" style="flex:${n}" title="${st}: ${n}"></span>`:''}).join('')}</div><div class="muted">${STATUSES.map(st=>[st,s.rows.filter(r=>r.status===st).length]).filter(x=>x[1]).map(([st,n])=>`${n} ${st.toLowerCase()}`).join(', ')}</div></div>`).join(''):'<p class="empty">No programmes match.</p>';
  $('tableCard').innerHTML=pipeCard('Approval pipeline','approval',[...APPROVERS,['Not set','#c5ccc8']],approvalOf,activeApproval)+pipeCard('Payment pipeline','payment',PAY_GROUPS,payGroup,activePayment)+`<div class="card"><h2>Progress by state</h2>${stateHtml}</div>`;
}
let showAllPending=false;
const todayText=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const daysSince=date=>date?Math.round((Date.parse(todayText())-Date.parse(date))/86400000):null;
function pendingItems(rows){
  const today=todayText(),ago=(date,missing)=>{const n=daysSince(date);return n===null||!Number.isFinite(n)||n<0?{days:-1,when:missing}:{days:n,when:`${n} day${n===1?'':'s'}`}};
  return rows.flatMap(r=>{const g=payGroup(r);
    if(g==='Paid')return[];
    if(g==='Rejected')return[{r,label:'Rejected, to resubmit',tone:'bad',...ago(r.clearanceDate,'No clearance date')}];
    if(g==='Submitted')return[{r,label:'Submitted, awaiting payment',tone:'wait',...ago(r.nposSubmissionDate,'No submission date')}];
    // programmes that have not happened yet are not chased
    if((r.programmeDate&&r.programmeDate>today)||(!r.programmeDate&&r.status==='Planned'))return[];
    const a=ago(r.programmeDate,'No programme date');return[{r,label:'NPOS not submitted',tone:'',...a,when:a.days<0?a.when:a.when+' since event'}];
  }).sort((a,b)=>b.days-a.days);
}
function renderPending(){
  const items=pendingItems(viewRows),shown=showAllPending?items:items.slice(0,3);
  $('pendingCard').innerHTML=`<h2>Pending action (${items.length})</h2>${shown.map(x=>`<button class="pending-row" data-id="${esc(x.r.id)}"><span><b>${esc(x.r.name)}</b><span class="${x.tone}">${x.label}</span></span><span>${x.when}</span></button>`).join('')||'<p class="empty">Nothing is waiting for action.</p>'}${items.length>3?`<button class="more" data-act="all">${showAllPending?'Show less':'View all '+items.length}</button>`:''}`;
}
function getView(){
  let view=$('reportView');if(view)return view;
  view=document.createElement('div');view.id='reportView';document.body.append(view);
  view.addEventListener('click',e=>{const act=e.target.dataset.act;if(act==='print')window.print();if(act==='close')document.body.classList.remove('reporting')});
  return view;
}
// null until the user picks years; until then the pair follows the dashboard year
let comparePick=null;
function comparePair(){
  if(comparePick)return comparePick;
  const a=Number(budgetYear());
  return[String(a),String(a>2024?a-1:a+1)];
}
function compareData(a,b){
  const A=records.filter(r=>String(r.year)===a),B=records.filter(r=>String(r.year)===b);
  const line=(label,fn,format,sub)=>{const x=fn(A),y=fn(B),pct=y?Math.round((x-y)/y*100):null;return{label,x,y,format,sub,change:pct===null?'—':(pct>0?'+':'')+pct+'%'}};
  const count=n=>n.toLocaleString(),spent=filter=>rows=>total(rows.filter(filter),'spent');
  return{
    empty:[...new Set([[a,A],[b,B]].filter(x=>!x[1].length).map(x=>'FY'+x[0]))],
    summary:[line('Total spent',spent(()=>true),money),line('Programmes',r=>r.length,count),line('Participants',r=>total(r,'beneficiaries'),count)],
    pillars:['Hockey','CSR','Golf'].flatMap(s=>[line(s,spent(r=>r.section===s),money),...(s==='CSR'?SECTION_TYPES.CSR.map(t=>line(t,spent(r=>r.section==='CSR'&&r.category===t),money,true)):[])])
  };
}
function ensureCompareTab(){
  const tabs=document.createElement('nav');tabs.id='viewTabs';tabs.setAttribute('aria-label','Dashboard views');
  tabs.innerHTML='<button type="button" data-tab="overview" aria-pressed="true">Overview</button><button type="button" data-tab="compare" aria-pressed="false">Compare years</button>';
  const panel=document.createElement('section');panel.id='compareView';
  document.querySelector('#appView header').after(tabs,panel);
  tabs.addEventListener('click',e=>{
    const tab=e.target.dataset.tab;if(!tab)return;
    $('appView').classList.toggle('comparing',tab==='compare');
    tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===tab));
    // the map has no size while hidden, so draw it again when the overview returns
    if(tab==='overview'){window.dispatchEvent(new Event('resize'));render()}
  });
  panel.addEventListener('change',e=>{if(!e.target.dataset.year)return;comparePick=[$('yearA').value,$('yearB').value];renderCompare()});
}
function renderCompare(){
  const panel=$('compareView');if(!panel)return;
  const[a,b]=comparePair(),data=compareData(a,b),focus=document.activeElement?.id;
  const years=[2030,2029,2028,2027,2026,2025,2024].map(String);
  const select=(id,label,value)=>`<label>${label} <select id="${id}" data-year="1">${years.map(y=>`<option${y===value?' selected':''}>${y}</option>`).join('')}</select></label>`;
  const bar=(year,value,max,cls,format)=>`<div class="cmp-bar"><span>FY${year}</span><span class="cmp-track"><i class="${cls}" style="width:${max?value/max*100:0}%"></i></span><b>${format(value)}</b></div>`;
  const item=l=>{const max=Math.max(l.x,l.y);return `<div class="cmp-item${l.sub?' sub':''}"><div class="cmp-head"><span>${esc(l.label)}</span><span>${l.change}</span></div>${bar(a,l.x,max,'now',l.format)}${bar(b,l.y,max,'then',l.format)}</div>`};
  const body=data.empty.length?`<div class="card"><p>No programmes recorded for ${data.empty.join(' or ')}. Choose another year.</p></div>`:`<div class="card"><h2>Summary</h2>${data.summary.map(item).join('')}</div><div class="card"><h2>By pillar</h2>${data.pillars.map(item).join('')}</div><p class="muted">Change is FY${a} against FY${b}.</p>`;
  panel.innerHTML=`<div class="pickers">${select('yearA','Year',a)}${select('yearB','compared with',b)}</div>${body}`;
  if(focus==='yearA'||focus==='yearB')$(focus).focus();
}
function comparisonTable(){
  const[a,b]=comparePair(),data=compareData(a,b);
  // without a choice from the user, leave the section out rather than print an empty year
  if(data.empty.length)return comparePick?`<h2>Compare years: FY${a} and FY${b}</h2><p>No programmes recorded for ${data.empty.join(' or ')}.</p>`:'';
  const row=l=>`<tr${l.sub?' class="subline"':''}><td>${esc(l.label)}</td><td>${l.format(l.x)}</td><td>${l.format(l.y)}</td><td>${l.change}</td></tr>`;
  return `<div class="cmp-page"><h2>Compare years: FY${a} and FY${b}</h2><table class="compare"><thead><tr><th></th><th>FY${a}</th><th>FY${b}</th><th>Change</th></tr></thead><tbody>${[...data.summary,...data.pillars].map(row).join('')}</tbody></table></div>`;
}
function openReport(){
  const year=budgetYear(),rows=records.filter(r=>String(r.year)===year),plan=planFor(year),items=pendingItems(rows);
  const table=(title,head,body)=>`<h2>${title}</h2><table><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${body.map(line=>`<tr>${line.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const grouped=(names,keyOf)=>names.map(name=>{const x=rows.filter(r=>keyOf(r)===name);return[name,x.length,money(total(x,'spent'))]});
  const sum=SECTIONS.reduce((a,s)=>a+(Number(plan[s])||0),0),spent=total(rows,'spent');
  const view=getView();
  view.innerHTML=`<div class="report-tools"><button data-act="close">Close</button><button data-act="print">Print or save as PDF</button></div><h1>Management report, FY${esc(year)}</h1><p>TNB Sport Management · Prepared ${todayText()}</p><p><b>${rows.length}</b> programmes · <b>${total(rows,'beneficiaries').toLocaleString()}</b> participants · <b>${money(spent)}</b> spent</p>`
    +table('Budget and spending',['Pillar','Budget','Spent','Remaining'],[...['Hockey','CSR','Golf'].map(s=>{const p=total(rows.filter(r=>r.section===s),'spent'),b=Number(plan[s])||0;return[s,money(b),money(p),money(b-p)]}),['<b>Total</b>',`<b>${money(sum)}</b>`,`<b>${money(spent)}</b>`,`<b>${money(sum-spent)}</b>`]])
    +table('Programme status',['Status','Programmes','Expenditure'],grouped(STATUSES,r=>r.status))
    +table('Approval',['Level','Programmes','Expenditure'],grouped([...APPROVERS.map(a=>a[0]),'Not set'],approvalOf))
    +table('Payment',['Status','Programmes','Expenditure'],grouped(PAY_GROUPS.map(a=>a[0]),payGroup))
    +table(`Needs attention (${items.length})`,['Programme','Action','Waiting'],items.slice(0,5).map(x=>[esc(x.r.name),x.label,x.when]))
    +comparisonTable();
  document.body.classList.add('reporting');window.scrollTo(0,0);
}
let allowDuplicate=false;
function clearFormChecks(){$('projectForm').querySelectorAll('.field-error').forEach(e=>e.remove());$('projectForm').querySelectorAll('.invalid').forEach(e=>e.classList.remove('invalid'));$('dupWarning')?.remove()}
function missingFields(data){
  const need=DOC_KEYS.filter(k=>data[k]&&!safeLink(data[k])).map(k=>[k,'Paste a link that starts with https://']);
  if(data.paymentStatus&&!data.clearanceDate)need.push(['clearanceDate','Enter the clearance date']);
  return need;
}
function duplicateReasons(data,id){
  const same=v=>String(v||'').trim().toLowerCase(),others=records.filter(r=>r.id!==id),reasons=[];
  const twin=others.find(r=>same(r.name)===same(data.name)&&Number(r.year)===data.year&&(Number(r.spent)||0)===data.spent);
  if(twin)reasons.push(`${twin.name} · ${twin.year} · ${money(twin.spent)} already exists.`);
  const npos=data.nposNo&&others.find(r=>same(r.nposNo)===same(data.nposNo));
  if(npos)reasons.push(`NPOS no. ${data.nposNo} is already used by ${npos.name} (FY${npos.year}).`);
  return reasons;
}
// returns true when the record is ready to be saved
function checkForm(data,id){
  clearFormChecks();$('formMessage').textContent='';
  const need=missingFields(data);
  if(need.length){need.forEach(([field,text])=>{$(field).classList.add('invalid');$(field).insertAdjacentHTML('afterend',`<small class="field-error">${text}</small>`)});$('formMessage').textContent='Fill in the highlighted fields.';$(need[0][0]).focus();return false}
  const reasons=allowDuplicate?[]:duplicateReasons(data,id);
  allowDuplicate=false;
  if(!reasons.length)return true;
  $('formMessage').insertAdjacentHTML('beforebegin',`<div id="dupWarning" role="alert"><b>Possible duplicate</b>${reasons.map(x=>`<p>${esc(x)}</p>`).join('')}<div><button type="button" data-act="back">Go back and check</button><button type="button" data-act="anyway">Save anyway</button></div></div>`);
  $('dupWarning').addEventListener('click',e=>{const act=e.target.dataset.act;if(act==='back')$('dupWarning').remove();if(act==='anyway'){allowDuplicate=true;$('projectForm').requestSubmit()}});
  $('dupWarning').scrollIntoView({block:'center'});
  return false;
}
const loadScript=src=>new Promise((ok,fail)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{s.remove();fail(new Error('The Excel tool could not be loaded. Check your internet connection.'))};document.head.append(s)});
async function fullBackup(){
  const button=$('backupBtn');button.disabled=true;
  try{
    await loadRecords();
    if(budgetError)throw new Error('Budgets could not be loaded, so the backup was not created.');
    if(!window.XLSX)await loadScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
    const known=['name','section','category','year','status','state','location','latitude','longitude','partner','lead','budget','spent','beneficiaries','programmeDate','impact',...NPOS_KEYS,...APPLICANT_KEYS,...DOC_KEYS,'createdBy','createdAt','updatedBy','updatedAt'];
    const cols=[...known,...new Set(records.flatMap(r=>Object.keys(r)).filter(k=>!known.includes(k)))];
    const cell=v=>v&&typeof v==='object'&&v.seconds?new Date(v.seconds*1000).toISOString():v??'';
    const book=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([cols,...records.map(r=>cols.map(k=>cell(r[k])))]),'Programmes');
    XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['year',...SECTIONS,'updatedBy'],...Object.keys(budgets).sort().map(y=>[Number(y),...SECTIONS.map(s=>Number(budgets[y][s])||0),budgets[y].updatedBy||''])]),'Budgets');
    XLSX.writeFile(book,`TNB_Sport_Backup_${todayText()}.xlsx`);
    toast('Backup downloaded');
  }catch(e){console.error(e);toast('Backup failed: '+e.message)}
  finally{button.disabled=false}
}
function ensureProgrammeMap(){
  if(programmeMap || !window.L) return;
  programmeMap=L.map('programmeMap',{scrollWheelZoom:false}).setView([4.2105,101.9758],6);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(programmeMap);
}
function renderProgrammeMap(){
  if(!window.L) return;
  ensureProgrammeMap();
  if(!programmeMap) return;
  mapMarkers.forEach(m=>m.remove()); mapMarkers=[];
  const rows=viewRows.filter(r=>r.latitude!==null&&r.latitude!==undefined&&r.longitude!==null&&r.longitude!==undefined&&r.latitude!==''&&r.longitude!==''&&Number.isFinite(Number(r.latitude))&&Number.isFinite(Number(r.longitude)));
  rows.forEach(r=>{
    const color=SECTION_COLORS[r.section]||'#64748b';
    const marker=L.circleMarker([Number(r.latitude),Number(r.longitude)],{radius:8,color:'#fff',weight:2,fillColor:color,fillOpacity:.95}).addTo(programmeMap);
    marker.bindPopup(`<strong>${esc(r.name)}</strong><br>${esc(r.section)} · ${esc(r.category||'')}<br>${esc([r.location,r.state].filter(Boolean).join(', '))}<br>Status: ${esc(r.status||'—')}<br>Expenditure: ${money(r.spent)}<br><a href="https://www.google.com/maps?q=${encodeURIComponent(r.latitude+','+r.longitude)}" target="_blank" rel="noopener">Open directions ↗</a>`);
    marker.on('click',()=>{selectedId=r.id;renderDetail()});
    mapMarkers.push(marker);
  });
  $('mapMessage').textContent=rows.length?`${rows.length} programme location(s) shown. Select a pin to see details.`:'No mapped programme locations for this selection yet. Add a venue, then use “Find location on map” or click the location picker map.';
  if(rows.length){const group=L.featureGroup(mapMarkers);programmeMap.fitBounds(group.getBounds().pad(.18),{maxZoom:10});}
  else programmeMap.setView([4.2105,101.9758],6);
  setTimeout(()=>programmeMap.invalidateSize(),120);
}
function setPickerPoint(lat,lng){
  $('latitude').value=Number(lat).toFixed(6);$('longitude').value=Number(lng).toFixed(6);
  if(pickerMap){if(pickerMarker)pickerMarker.setLatLng([lat,lng]);else{pickerMarker=L.marker([lat,lng],{draggable:true}).addTo(pickerMap);pickerMarker.on('dragend',e=>{const pt=e.target.getLatLng();$('latitude').value=pt.lat.toFixed(6);$('longitude').value=pt.lng.toFixed(6)})}}
  $('locationStatus').textContent=`Location selected: ${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}. Drag the pin to fine-tune.`;
}
function initPickerMap(){
  if(!window.L)return;
  if(!pickerMap){pickerMap=L.map('locationPickerMap').setView([4.2105,101.9758],6);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(pickerMap);pickerMap.on('click',e=>setPickerPoint(e.latlng.lat,e.latlng.lng));}
  const lat=Number($('latitude').value),lng=Number($('longitude').value);
  if(Number.isFinite(lat)&&Number.isFinite(lng)&&$('latitude').value!==''&&$('longitude').value!==''){setPickerPoint(lat,lng);pickerMap.setView([lat,lng],13)}else{if(pickerMarker){pickerMap.removeLayer(pickerMarker);pickerMarker=null}pickerMap.setView([4.2105,101.9758],6)}
  setTimeout(()=>pickerMap.invalidateSize(),180);
}
async function findLocation(){
  const query=[$('location').value.trim(),$('state').value,'Malaysia'].filter(Boolean).join(', ');
  if(!$('location').value.trim()){$('locationStatus').textContent='Enter a venue, town or address first.';return}
  $('findLocationBtn').disabled=true;$('locationStatus').textContent='Searching for the location…';
  try{
    const url='https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q='+encodeURIComponent(query);
    const response=await fetch(url,{headers:{'Accept':'application/json'}});if(!response.ok)throw new Error('Location search is temporarily unavailable.');
    const results=await response.json();if(!results.length)throw new Error('No match found. Try a fuller venue address or place the pin manually on the map.');
    const hit=results[0];setPickerPoint(Number(hit.lat),Number(hit.lon));pickerMap?.setView([Number(hit.lat),Number(hit.lon)],14);
    $('locationStatus').textContent='Found: '+hit.display_name;
  }catch(e){$('locationStatus').textContent=e.message+' You can still click the map to set the pin.'}
  finally{$('findLocationBtn').disabled=false}
}
function fillTypes(section,selected=''){const options=SECTION_TYPES[section]||SECTION_TYPES.CSR;$('category').innerHTML=options.map(v=>`<option${v===selected?' selected':''}>${esc(v)}</option>`).join('')}
function openForm(r={}){ensureNposFields();clearFormChecks();allowDuplicate=false;$('projectForm').reset();DOC_KEYS.forEach(k=>{$(k).value=r[k]||''});APPLICANT_KEYS.forEach(k=>{$(k).value=r[k]||(k==='tax'?'No':'')});$('approval').value=r.approval||'';$('nposStatus').value=r.nposStatus||'Not submitted';$('nposNo').value=r.nposNo||'';$('nposPaymentDate').value=r.nposPaymentDate||'';$('paymentStatus').value=r.paymentStatus||'';$('clearanceDate').value=r.clearanceDate||'';$('recordId').value=r.id||'';$('dialogTitle').textContent=r.id?'Edit programme':'Add programme';$('name').value=r.name||'';$('section').value=r.section||'Hockey';fillTypes($('section').value,r.category||SECTION_TYPES[$('section').value][0]);const year=String(r.year||'2027');$('year').querySelectorAll('[data-old]').forEach(o=>o.remove());if(![...$('year').options].some(o=>o.value===year)){const o=new Option(year,year);o.dataset.old='1';$('year').add(o)}$('year').value=year;$('status').value=r.status||'Planned';$('state').value=r.state||'';$('location').value=r.location||'';$('latitude').value=r.latitude??'';$('longitude').value=r.longitude??'';$('locationStatus').textContent='Search by venue and state, or click the map to place a pin.';$('partner').value=r.partner||'';$('lead').value=r.lead||'';$('budget').value=r.budget??0;$('spent').value=r.spent??0;$('beneficiaries').value=r.beneficiaries??0;$('programmeDate').value=r.programmeDate||'';$('impact').value=r.impact||'';$('formMessage').textContent='';$('projectDialog').showModal();initPickerMap()}
async function saveRecord(e){e.preventDefault();const id=$('recordId').value;const data={name:$('name').value.trim(),section:$('section').value,category:$('category').value,year:Number($('year').value),status:$('status').value,state:$('state').value.trim(),location:$('location').value.trim(),latitude:$('latitude').value===''?null:Number($('latitude').value),longitude:$('longitude').value===''?null:Number($('longitude').value),partner:$('partner').value.trim(),lead:$('lead').value.trim(),budget:Number($('budget').value)||0,spent:Number($('spent').value)||0,beneficiaries:Number($('beneficiaries').value)||0,programmeDate:$('programmeDate').value,impact:$('impact').value.trim(),...Object.fromEntries(APPLICANT_KEYS.map(k=>[k,$(k).value.trim()])),...Object.fromEntries(DOC_KEYS.map(k=>[k,$(k).value.trim()])),approval:$('approval').value,nposStatus:$('nposStatus').value,nposNo:$('nposNo').value.trim(),nposPaymentDate:$('nposPaymentDate').value,paymentStatus:$('paymentStatus').value,clearanceDate:$('clearanceDate').value,updatedAt:serverTimestamp(),updatedBy:currentUser.email};if(!data.name){$('formMessage').textContent='Programme name is required.';return}if(!checkForm(data,id))return;try{if(id)await updateDoc(doc(db,'sports_programmes',id),data);else await addDoc(collection(db,'sports_programmes'),{...data,createdAt:serverTimestamp(),createdBy:currentUser.email});$('projectDialog').close();await loadRecords();toast(id?'Programme updated':'Programme added')}catch(err){console.error(err);$('formMessage').textContent='Save failed: '+err.message}}
function exportCsv(rows=records){const cols=['name','section','category','year','status','state','location','latitude','longitude','partner','lead','budget','spent','beneficiaries','programmeDate','impact',...NPOS_KEYS,...APPLICANT_KEYS,...DOC_KEYS];const csv=[cols.join(','),...rows.map(r=>cols.map(k=>'"'+String(r[k]??'').replace(/"/g,'""')+'"').join(','))].join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.download='TNB_Sport_Management_Programmes.csv';a.click();URL.revokeObjectURL(a.href)}
function parseCsv(text){
  const table=[];let row=[],v='',q=false;const s=text.replace(/^\uFEFF/,'');
  for(let i=0;i<s.length;i++){const c=s[i];
    if(q){if(c==='"'&&s[i+1]==='"'){v+='"';i++}else if(c==='"')q=false;else v+=c}
    else if(c==='"')q=true;
    else if(c===','){row.push(v);v=''}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(v);table.push(row);row=[];v=''}
    else v+=c}
  if(q)throw new Error('The file has an unclosed quotation mark.');
  if(v!==''||row.length){row.push(v);table.push(row)}
  const headers=(table.shift()||[]).map(x=>x.trim());
  return table.filter(r=>r.some(x=>x.trim())).map(r=>Object.fromEntries(r.map((x,i)=>[headers[i],x])));
}
function csvNumber(value,label,line,fallback=0){
  const t=String(value??'').replace(/RM|,|\s/gi,'');
  if(t==='')return fallback;
  const n=Number(t);
  if(!Number.isFinite(n))throw new Error(`Record ${line}: "${value}" is not a valid ${label}. Nothing was imported.`);
  return n;
}
async function importCsv(file){try{const rows=parseCsv(await file.text());const items=rows.map((r,i)=>({r,line:i+1})).filter(x=>x.r.name).map(({r,line})=>{const section=SECTIONS.includes(r.section)?r.section:'CSR';const category=SECTION_TYPES[section].includes(OLD_TYPES[r.category]||r.category)?OLD_TYPES[r.category]||r.category:SECTION_TYPES[section][0];return {name:r.name,section,category,year:csvNumber(r.year,'year',line,2026),status:['Planned','Ongoing','Completed','On hold'].includes(r.status)?r.status:'Planned',state:r.state||'',location:r.location||'',latitude:csvNumber(r.latitude,'latitude',line,null),longitude:csvNumber(r.longitude,'longitude',line,null),partner:r.partner||'',lead:r.lead||'',budget:csvNumber(r.budget,'allocation',line),spent:csvNumber(r.spent,'expenditure',line),beneficiaries:csvNumber(r.beneficiaries,'participant count',line),programmeDate:r.programmeDate||'',impact:r.impact||'',approval:APPROVERS.some(a=>a[0]===r.approval)?r.approval:'',nposStatus:NPOS_STATUSES.includes(r.nposStatus)?r.nposStatus:'Not submitted',nposNo:r.nposNo||'',nposPaymentDate:r.nposPaymentDate||'',paymentStatus:PAY_STATUSES.includes(r.paymentStatus)?r.paymentStatus:'',clearanceDate:r.clearanceDate||'',applicantName:r.applicantName||'',applicantEmail:r.applicantEmail||'',vendorNo:r.vendorNo||'',budgetCode:r.budgetCode||'',tax:/^yes$/i.test(r.tax||'')?'Yes':/^no$/i.test(r.tax||'')?'No':'',nposSubmissionDate:r.nposSubmissionDate||'',approvalLink:safeLink(r.approvalLink),reportLink:safeLink(r.reportLink)}});let count=0;for(const item of items){await addDoc(collection(db,'sports_programmes'),{...item,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),createdBy:currentUser.email,updatedBy:currentUser.email,imported:true});count++}await loadRecords();$('importMessage').textContent=`Imported ${count} programme record(s).`;toast(`Imported ${count} records`)}catch(e){$('importMessage').textContent='Import failed: '+e.message}}
function bind(){
  $('loginBtn').addEventListener('click',()=>signInWithPopup(auth,new GoogleAuthProvider()).catch(e=>setupError(e.message)));
  $('logoutBtn').addEventListener('click',()=>{document.body.classList.remove('reporting');$('reportView')?.remove();signOut(auth)});
  $('addProjectBtn').addEventListener('click',()=>openForm(activeSection==='all'?{}:{section:activeSection,category:activeSection==='CSR'&&activeType!=='all'?activeType:undefined}));
  $('closeDialog').addEventListener('click',()=>$('projectDialog').close());
  $('cancelDialog').addEventListener('click',()=>$('projectDialog').close());
  $('findLocationBtn').addEventListener('click',findLocation);
  $('projectForm').addEventListener('submit',saveRecord);
  $('section').addEventListener('change',()=>fillTypes($('section').value));
  ['yearFilter','stateFilter','sortBy','searchInput'].forEach(id=>$(id).addEventListener('input',render));
  $('statusFilter').addEventListener('input',()=>{activeStatus=$('statusFilter').value;render()});
  $('sectionChips').addEventListener('click',e=>{const b=e.target.closest('[data-section]');if(b){activeSection=b.dataset.section;activeType='all';render()}});
  $('pipeLegend').addEventListener('click',e=>{const b=e.target.closest('[data-status]');if(b){activeStatus=activeStatus===b.dataset.status?'all':b.dataset.status;render()}});
  $('resetFilters').addEventListener('click',()=>{activeSection=activeStatus=activeType=activeApproval=activePayment='all';$('yearFilter').value='2027';$('stateFilter').value='all';$('searchInput').value='';render()});
  $('list').addEventListener('click',e=>{const b=e.target.closest('[data-id]');if(b){selectedId=b.dataset.id;renderDetail()}});
  $('detail').addEventListener('click',async e=>{const act=e.target.dataset.act;if(!act)return;const r=records.find(x=>x.id===selectedId);
    if(act==='back'){selectedId=null;renderDetail()}
    else if(act==='edit')openForm(r);
    else if(confirm(`Delete “${r.name}”? This cannot be undone.`)){try{await deleteDoc(doc(db,'sports_programmes',r.id));await loadRecords();toast('Programme deleted')}catch(err){toast('Delete failed: '+err.message)}}});
  $('viewPen').addEventListener('click',()=>programmeMap?.fitBounds([[1.2,99.6],[6.8,104.6]]));
  $('viewAll').addEventListener('click',()=>programmeMap?.fitBounds([[0.8,99.6],[7.4,119.3]]));
  $('exportBtn').addEventListener('click',()=>exportCsv(viewRows));
  $('importFile').addEventListener('change',e=>{if(e.target.files[0])importCsv(e.target.files[0]);e.target.value=''});
}
function $$(selector){return document.querySelectorAll(selector)}
fillTypes('Hockey');bind();init();
