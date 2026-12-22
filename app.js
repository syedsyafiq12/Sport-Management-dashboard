import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, collection, doc, getDoc, getDocs, addDoc, updateDoc, deleteDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const C = window.TNB_CSR_CONFIG;
const SECTION_TYPES = {
  Hockey: ['TNB Thunderstars','TNB Thunderbolts','National Team / Elite Hockey','School Hockey Development','Hockey Equipment & Facilities','Hockey Events & Competitions','Other Hockey'],
  Golf: ['TNB Golf Team','Golf Development','Golf Tournament / Event','Golf Sponsorship','Golf Facilities','Other Golf'],
  CSR: ['Malaysia Hockey Confederation (MHC)','Sekolah Angkat','Serahan Kayu Hoki','Golf CSR','Other Sports CSR']
};
const SECTIONS = Object.keys(SECTION_TYPES);
const $ = id => document.getElementById(id);
let auth, db, currentUser, records = [];
let programmeMap = null, pickerMap = null, pickerMarker = null, mapMarkers = [];
const SECTION_COLORS = { Hockey: '#1769aa', Golf: '#16845b', CSR: '#c58b24' };
const money = n => new Intl.NumberFormat('en-MY',{style:'currency',currency:'MYR',maximumFractionDigits:0}).format(Number(n)||0);
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(msg){const el=$('toast');el.textContent=msg;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2600)}
function setupError(msg){$('loginMessage').textContent=msg;$('loginMessage').classList.add('error')}
function validConfig(){return C?.firebase?.apiKey&&!C.firebase.apiKey.startsWith('YOUR_')&&C.firebase.projectId&&!C.firebase.projectId.startsWith('YOUR_')&&C.firebase.appId&&!C.firebase.appId.startsWith('YOUR_')}
function init(){if(!validConfig()){setupError('Setup required: add your Firebase Web App values in config.js before signing in.');$('loginBtn').disabled=true;return}const app=initializeApp(C.firebase);auth=getAuth(app);db=getFirestore(app);onAuthStateChanged(auth,async user=>{if(!user){currentUser=null;$('appView').classList.add('hidden');$('loginView').classList.remove('hidden');return}try{const access=await getDoc(doc(db,'config','access'));const admins=(access.exists()?access.data().admins:[])||[];if(!admins.map(x=>String(x).toLowerCase()).includes(String(user.email||'').toLowerCase())){await signOut(auth);setupError('This Google account is not on the administrator access list.');return}currentUser=user;$('loginView').classList.add('hidden');$('appView').classList.remove('hidden');$('userName').textContent=user.displayName||'Administrator';$('userEmail').textContent=user.email;$('avatar').textContent=(user.displayName||user.email||'A').slice(0,1).toUpperCase();$('connectionStatus').textContent='● Live database';$('connectionStatus').style.color='var(--green)';await loadRecords()}catch(e){console.error(e);if(e.code==='permission-denied'){await signOut(auth);setupError('This Google account is not on the administrator access list.')}else setupError('Unable to verify administrator access. Check Firestore rules and config/access.')}})}
async function loadRecords(){const snap=await getDocs(collection(db,'sports_programmes'));records=snap.docs.map(d=>({id:d.id,...d.data(),section:d.data().section||'CSR'}));renderAll()}
function overviewRecords(){const y=$('yearFilter').value,s=$('sectionFilter').value;return records.filter(r=>(y==='all'||String(r.year)===y)&&(s==='all'||r.section===s))}
function renderAll(){renderOverview();renderTable()}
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
  const rows=overviewRecords().filter(r=>r.latitude!==null&&r.latitude!==undefined&&r.longitude!==null&&r.longitude!==undefined&&r.latitude!==''&&r.longitude!==''&&Number.isFinite(Number(r.latitude))&&Number.isFinite(Number(r.longitude)));
  rows.forEach(r=>{
    const color=SECTION_COLORS[r.section]||'#64748b';
    const marker=L.circleMarker([Number(r.latitude),Number(r.longitude)],{radius:8,color:'#fff',weight:2,fillColor:color,fillOpacity:.95}).addTo(programmeMap);
    marker.bindPopup(`<strong>${esc(r.name)}</strong><br>${esc(r.section)} · ${esc(r.category||'')}<br>${esc([r.location,r.state].filter(Boolean).join(', '))}<br>Status: ${esc(r.status||'—')}<br>Allocation: ${money(r.budget)}<br><a href="https://www.google.com/maps?q=${encodeURIComponent(r.latitude+','+r.longitude)}" target="_blank" rel="noopener">Open directions ↗</a>`);
    mapMarkers.push(marker);
  });
  $('mapMessage').textContent=rows.length?`${rows.length} programme location(s) shown. Use the financial year and section filters above to narrow the map.`:'No mapped programme locations for this selection yet. Add a venue, then use “Find location on map” or click the location picker map.';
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
function renderOverview(){const rows=overviewRecords(),sum=k=>rows.reduce((a,r)=>a+(Number(r[k])||0),0);$('kpiProjects').textContent=rows.length.toLocaleString();$('kpiBudget').textContent=money(sum('budget'));$('kpiSpent').textContent=money(sum('spent'));$('kpiBeneficiaries').textContent=sum('beneficiaries').toLocaleString();const counts=SECTIONS.map(section=>({name:section,n:rows.filter(r=>r.section===section).length}));$('sectionChart').className='bar-chart'+(rows.length?'':' empty-state');$('sectionChart').innerHTML=rows.length?counts.map(x=>`<div class="bar-row"><span>${esc(x.name)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max(3,x.n/Math.max(1,...counts.map(y=>y.n))*100)}%"></div></div><span class="bar-value">${x.n}</span></div>`).join(''):'No programme data for this selection.';const statuses=['Ongoing','Planned','Completed','On hold'];const statusCounts=statuses.map(s=>({s,n:rows.filter(r=>r.status===s).length}));$('statusChart').className='status-list'+(rows.length?'':' empty-state');$('statusChart').innerHTML=rows.length?statusCounts.map(x=>`<div><div class="status-line"><span>${x.s}</span><strong>${x.n}</strong></div><div class="status-track"><i style="width:${x.n/rows.length*100}%"></i></div></div>`).join(''):'No programme data for this selection.';$('recentTable').innerHTML=rows.length?[...rows].sort((a,b)=>(b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0)).slice(0,7).map(r=>`<tr><td><span class="programme-name">${esc(r.name)}</span><span class="sub-cell">${esc(r.partner||'')}</span></td><td>${esc(r.section)}</td><td>${esc(r.category)}</td><td>${esc(r.year)}</td><td><span class="status-badge ${slug(r.status)}">${esc(r.status)}</span></td><td>${money(r.budget)}</td></tr>`).join(''):'<tr><td colspan="6" class="empty-state">No records yet. Add your first programme.</td></tr>';renderProgrammeMap()}
function slug(s){return String(s||'').toLowerCase().replace(/\s+/g,'-')}
function renderTable(){const q=$('searchInput').value.toLowerCase(),y=$('listYear').value,st=$('listStatus').value,section=$('listSection').value;const rows=records.filter(r=>(section==='all'||r.section===section)&&(y==='all'||String(r.year)===y)&&(st==='all'||r.status===st)&&[r.name,r.state,r.partner,r.category,r.section,r.location].some(v=>String(v||'').toLowerCase().includes(q)));$('projectsTable').innerHTML=rows.length?rows.sort((a,b)=>Number(b.year)-Number(a.year)).map(r=>`<tr><td><span class="programme-name">${esc(r.name)}</span><span class="sub-cell">${esc(r.partner||r.lead||'')}</span></td><td>${esc(r.section)}</td><td>${esc(r.category)}</td><td>${esc(r.year)}</td><td>${esc([r.location,r.state].filter(Boolean).join(', ')||'—')}</td><td><span class="status-badge ${slug(r.status)}">${esc(r.status)}</span></td><td>${money(r.budget)}</td><td><button class="text-btn" data-edit="${esc(r.id)}">Edit</button> <button class="text-btn" data-delete="${esc(r.id)}">Delete</button></td></tr>`).join(''):'<tr><td colspan="8" class="empty-state">No matching programme records.</td></tr>'}
function fillTypes(section,selected=''){const options=SECTION_TYPES[section]||SECTION_TYPES.CSR;$('category').innerHTML=options.map(v=>`<option${v===selected?' selected':''}>${esc(v)}</option>`).join('')}
function openForm(r={}){$('projectForm').reset();$('recordId').value=r.id||'';$('dialogTitle').textContent=r.id?'Edit programme':'Add programme';$('name').value=r.name||'';$('section').value=r.section||'Hockey';fillTypes($('section').value,r.category||SECTION_TYPES[$('section').value][0]);$('year').value=String(r.year||'2027');$('status').value=r.status||'Planned';$('state').value=r.state||'';$('location').value=r.location||'';$('latitude').value=r.latitude??'';$('longitude').value=r.longitude??'';$('locationStatus').textContent='Search by venue and state, or click the map to place a pin.';$('partner').value=r.partner||'';$('lead').value=r.lead||'';$('budget').value=r.budget??0;$('spent').value=r.spent??0;$('beneficiaries').value=r.beneficiaries??0;$('programmeDate').value=r.programmeDate||'';$('impact').value=r.impact||'';$('formMessage').textContent='';$('projectDialog').showModal();initPickerMap()}
async function saveRecord(e){e.preventDefault();const id=$('recordId').value;const data={name:$('name').value.trim(),section:$('section').value,category:$('category').value,year:Number($('year').value),status:$('status').value,state:$('state').value.trim(),location:$('location').value.trim(),latitude:$('latitude').value===''?null:Number($('latitude').value),longitude:$('longitude').value===''?null:Number($('longitude').value),partner:$('partner').value.trim(),lead:$('lead').value.trim(),budget:Number($('budget').value)||0,spent:Number($('spent').value)||0,beneficiaries:Number($('beneficiaries').value)||0,programmeDate:$('programmeDate').value,impact:$('impact').value.trim(),updatedAt:serverTimestamp(),updatedBy:currentUser.email};if(!data.name){$('formMessage').textContent='Programme name is required.';return}try{if(id)await updateDoc(doc(db,'sports_programmes',id),data);else await addDoc(collection(db,'sports_programmes'),{...data,createdAt:serverTimestamp(),createdBy:currentUser.email});$('projectDialog').close();await loadRecords();toast(id?'Programme updated':'Programme added')}catch(err){console.error(err);$('formMessage').textContent='Save failed: '+err.message}}
function exportCsv(rows=records){const cols=['name','section','category','year','status','state','location','latitude','longitude','partner','lead','budget','spent','beneficiaries','programmeDate','impact'];const csv=[cols.join(','),...rows.map(r=>cols.map(k=>'"'+String(r[k]??'').replace(/"/g,'""')+'"').join(','))].join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.download='TNB_Sport_Management_Programmes.csv';a.click();URL.revokeObjectURL(a.href)}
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
async function importCsv(file){try{const rows=parseCsv(await file.text());const items=rows.map((r,i)=>({r,line:i+1})).filter(x=>x.r.name).map(({r,line})=>{const section=SECTIONS.includes(r.section)?r.section:'CSR';const category=SECTION_TYPES[section].includes(r.category)?r.category:SECTION_TYPES[section][0];return {name:r.name,section,category,year:csvNumber(r.year,'year',line,2026),status:['Planned','Ongoing','Completed','On hold'].includes(r.status)?r.status:'Planned',state:r.state||'',location:r.location||'',latitude:csvNumber(r.latitude,'latitude',line,null),longitude:csvNumber(r.longitude,'longitude',line,null),partner:r.partner||'',lead:r.lead||'',budget:csvNumber(r.budget,'allocation',line),spent:csvNumber(r.spent,'expenditure',line),beneficiaries:csvNumber(r.beneficiaries,'participant count',line),programmeDate:r.programmeDate||'',impact:r.impact||''}});let count=0;for(const item of items){await addDoc(collection(db,'sports_programmes'),{...item,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),createdBy:currentUser.email,updatedBy:currentUser.email,imported:true});count++}await loadRecords();$('importMessage').textContent=`Imported ${count} programme record(s).`;toast(`Imported ${count} records`)}catch(e){$('importMessage').textContent='Import failed: '+e.message}}
function navigate(page){const isReport=page==='reports',isOverview=page==='overview';$('overviewPage').classList.toggle('hidden',!isOverview);$('projectsPage').classList.toggle('hidden',isOverview||isReport);$('reportsPage').classList.toggle('hidden',!isReport);document.querySelectorAll('.nav-item[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));if(isReport){$('pageTitle').textContent='Reports & data'}else if(isOverview){$('pageTitle').textContent='Executive overview'}else{const section=SECTIONS.find(s=>s.toLowerCase()===page)||'all';$('pageTitle').textContent=section==='all'?'All programmes':section+' management';$('registerHeading').textContent=section==='all'?'All programmes':section+' programmes';$('registerDescription').textContent=section==='CSR'?'Manage MHC, Sekolah Angkat, Serahan Kayu Hoki, Golf CSR and other sports initiatives.':section==='Hockey'?'Manage TNB hockey teams, development pathways, events and hockey operations.':section==='Golf'?'Manage TNB golf activities, teams, development and events.':'Manage programmes across all TNB sport sections.';$('listSection').value=section==='all'?'all':section;renderTable()}}
function bind(){document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.page)));document.querySelectorAll('[data-goto]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.goto)));$('loginBtn').addEventListener('click',()=>signInWithPopup(auth,new GoogleAuthProvider()).catch(e=>setupError(e.message)));$('logoutBtn').addEventListener('click',()=>signOut(auth));$('addProjectBtn').addEventListener('click',()=>openForm({section:SECTIONS.includes($('listSection').value)?$('listSection').value:'Hockey'}));$('addProjectTop').addEventListener('click',()=>openForm());$('closeDialog').addEventListener('click',()=>$('projectDialog').close());$('findLocationBtn').addEventListener('click',findLocation);$('cancelDialog').addEventListener('click',()=>$('projectDialog').close());$('projectForm').addEventListener('submit',saveRecord);$('section').addEventListener('change',()=>fillTypes($('section').value));['yearFilter','sectionFilter'].forEach(id=>$(id).addEventListener('change',renderOverview));['searchInput','listSection','listYear','listStatus'].forEach(id=>$(id).addEventListener('input',renderTable));$('resetFilters').addEventListener('click',()=>{$('yearFilter').value='all';$('sectionFilter').value='all';renderOverview()});$('exportBtn').addEventListener('click',()=>exportCsv(records.filter(r=>$('listSection').value==='all'||r.section===$('listSection').value)));$('exportAllBtn').addEventListener('click',()=>exportCsv(records));$('importFile').addEventListener('change',e=>{if(e.target.files[0])importCsv(e.target.files[0]);e.target.value=''});$('projectsTable').addEventListener('click',async e=>{const id=e.target.dataset.edit||e.target.dataset.delete;if(!id)return;const r=records.find(x=>x.id===id);if(e.target.dataset.edit)openForm(r);else if(confirm(`Delete “${r.name}”? This cannot be undone.`)){try{await deleteDoc(doc(db,'sports_programmes',id));await loadRecords();toast('Programme deleted')}catch(err){toast('Delete failed: '+err.message)}}})}
function $$(selector){return document.querySelectorAll(selector)}
fillTypes('Hockey');bind();init();
