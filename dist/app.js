(() => {
  'use strict';
  const C=TTCore, $=s=>document.querySelector(s), key='tt-planner-v1',zoomKey='tt-workspace-zoom-v1';
  const sampleKey='tt-project-sample-v1';
  const themeKey='tt-interface-theme-v1';
  const themes={blue:'Classic Blue',teal:'Deep Teal',plum:'Plum',copper:'Copper',dark:'Dark Slate'};
  const themePage=document.documentElement;
  themePage.dataset.theme='blue';
  try{
    const saved=localStorage.getItem(themeKey);
    if(Object.hasOwn(themes,saved))themePage.dataset.theme=saved;
  }catch{}
  const projectFileLimit=5*1024*1024;
  const dttType={description:'my TT project',accept:{'application/octet-stream':['.dtt']}};
  let projectFile=null,projectFileLink=null,restoringProjectFile=null,fileBusy=false;
  const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icons={calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18M8 15h2M14 15h2M8 18h2"/>',book:'<path d="M12 5C8 2 3 4 3 4v15s5-2 9 1c4-3 9-1 9-1V4s-5-2-9 1v15"/>',people:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.87M16 3a4 4 0 0 1 0 8"/><circle cx="9" cy="7" r="4"/>',school:'<path d="m3 9 9-6 9 6v12H3zM8 21v-7h8v7M7 10h1M16 10h1M11 8h2"/>',layers:'<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',room:'<path d="M4 21h16M6 21V4l12-2v19M14 12h.01"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="m9 3-1 3-3 1-2 3 2 2-1 3 2 3 3-1 3 3 3-2 3 1 2-3-1-3 2-3-3-2-1-3-4 1z"/>',check:'<path d="m5 12 4 4L19 6"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M5 16v5h14v-5"/>',upload:'<path d="M12 16V4m-5 5 5-5 5 5M5 16v5h14v-5"/>',print:'<path d="M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v7H6zM17 12h1"/>',magic:'<path d="m4 20 11-11 4 4L8 24z" transform="translate(0 -3)"/><path d="M5 3v4M3 5h4M19 2v4M17 4h4M20 18v4M18 20h4"/>',plus:'<path d="M12 5v14M5 12h14"/>',shield:'<path d="m12 3 8 3v5c0 5-8 10-8 10S4 16 4 11V6zM8 12l3 3 5-6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',bulb:'<path d="M8 15a7 7 0 1 1 8 0v3H8zM9 21h6M12 6v3"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',alert:'<path d="m12 3 10 18H2zM12 9v5M12 17h.01"/>'};
  icons.undo='<path d="M3 9h10a7 7 0 0 1 0 14M3 9l5-5M3 9l5 5" transform="translate(0 -2)"/>';
  icons.save='<path d="M4 3h13l4 4v14H3V3h1zM7 3v7h10V3M7 21v-7h10v7"/>';
  icons.redo='<path d="M21 9H11a7 7 0 0 0 0 14M21 9l-5-5M21 9l-5 5" transform="translate(0 -2)"/>';
  const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+(icons[n]||icons.book)+'</svg>';
  const button=(label,action,ico,style='')=>`<button class="btn ${style}" data-action="${action}">${ico?icon(ico):''}${label}</button>`;
  const plural={teachers:'Teachers',classes:'Classes',subjects:'Subjects',rooms:'Rooms',lessons:'Lessons'};
  const singular={teachers:'teacher',classes:'class',subjects:'subject',rooms:'room',lessons:'lesson'};
  const reorderable=new Set(['subjects','teachers','classes','rooms']);
  let data,bootNotice='';
  try{
    const stored=localStorage.getItem(key);
    if(stored){
      const {myTTLocalFile,...project}=JSON.parse(stored);
      data=C.assignTeacherColors(C.validate(project));
      if(typeof myTTLocalFile?.id==='string'&&typeof myTTLocalFile.name==='string'&&/\.dtt$/i.test(myTTLocalFile.name)){
        projectFileLink=myTTLocalFile;
      }
    }else data=C.assignTeacherColors(C.clone(window.TTExample||C.demo()));
  }
  catch(e){data=C.assignTeacherColors(C.clone(window.TTExample||C.demo()));bootNotice='The saved project could not be read. Sample data is displayed; import a TT backup to restore your work.';}
  let state={page:data.demo&&!data.classes.length&&data.subjects.length?'subjects':'timetable',mode:'classes',entityId:'all',overviewClassId:null,classSetupId:null,search:'',busy:false,lastResult:null,saveError:false,selectedCard:null,dragCard:null,trayScope:'view',traySearch:'',trayPage:0,slotMessage:''};
  try{const savedZoom=Number(localStorage.getItem(zoomKey));if(Number.isFinite(savedZoom)&&savedZoom>=10&&savedZoom<=200)state.zoom=Math.round(savedZoom);}catch{}
  state.zoom=state.zoom||100;
  state.projectFileName=projectFileLink?.name||'';
  let editContext=null,toastTimer;
  const name=(kind,id)=>data[kind].find(x=>x.id===id)?.name||'—';
  const teacherNames=lesson=>C.teachersFor(lesson).map(id=>name('teachers',id)).join(', ');
  const className=lesson=>name('classes',lesson.classId)+(lesson.batch?' · '+lesson.batch:'');
  const initials=n=>n.trim().split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
  const required=()=>data.lessons.reduce((n,l)=>n+l.count*l.duration,0);
  const scheduled=()=>data.placements.reduce((n,p)=>n+(C.lessonFor(data,p)?.duration||0),0);
  function toast(message){$('#toast').textContent=message;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),5000);}
  function save(){try{localStorage.setItem(key,JSON.stringify({...data,myTTLocalFile:projectFileLink||undefined}));state.saveError=false;}catch{state.saveError=true;toast('Browser storage is unavailable. Download a project backup to keep your changes.');}}
  function commit(message){state.lastResult=null;state.selectedCard=null;state.slotMessage=message||'Project updated.';undoStack=[];redoStack=[];save();render();if(message)toast(message);}
  const sameSession=(a,b)=>a&&b&&a.lessonId===b.lessonId&&a.occurrence===b.occurrence;
  let undoStack=[],redoStack=[];
  function setWorkspaceZoom(value){
    const board=$('.schedule-scroll'),oldZoom=state.zoom,oldLeft=board?.scrollLeft||0,oldTop=board?.scrollTop||0;
    let zoom;
    if(value==='fit'){
      const naturalWidth=TTGrid.width(data,state),available=board?.clientWidth;
      if(!available){toast('Open the timetable before fitting its width.');return;}
      zoom=Math.min(100,Math.floor((available-2)/naturalWidth*100));
    }else zoom=Number(value);
    if(!Number.isFinite(zoom))return;
    state.zoom=Math.max(10,Math.min(200,Math.round(zoom)));
    try{localStorage.setItem(zoomKey,String(state.zoom));}catch{}
    render();
    const nextBoard=$('.schedule-scroll');if(nextBoard){nextBoard.scrollLeft=value==='fit'?0:oldLeft*state.zoom/oldZoom;nextBoard.scrollTop=oldTop*state.zoom/oldZoom;}
  }
  function render(){
    const board=$('.schedule-scroll'),tray=$('.tray-cards'),scroll={boardLeft:board?.scrollLeft||0,boardTop:board?.scrollTop||0,trayTop:tray?.scrollTop||0};
    if(state.selectedCard){try{C.cardFor(data,state.selectedCard);}catch{state.selectedCard=null;}}
    const selectedClass=state.page==='classes'&&data.classes.find(c=>c.id===state.classSetupId);
    const body=state.page==='timetable'?TTWorkspace.timetable(data,state,{icon,button}):state.page==='settings'?settingsPage():selectedClass?classSetupPage(selectedClass):dataPage();
    $('#app').innerHTML=TTWorkspace.shell({data,state,bootNotice,icon,button,body,canUndo:undoStack.length>0,canRedo:redoStack.length>0,themes,theme:themePage.dataset.theme});
    if($('.schedule-scroll')){$('.schedule-scroll').scrollLeft=scroll.boardLeft;$('.schedule-scroll').scrollTop=scroll.boardTop;}
    if($('.tray-cards'))$('.tray-cards').scrollTop=scroll.trayTop;
    if(state.page==='settings')bindSettings();
  }
  function followCard(q){
    const {lesson}=C.cardFor(data,q);
    if(!TTGrid.overview(state)&&!C.lessonMatches(lesson,state.mode,state.entityId)){
      if(state.mode==='teachers')state.entityId=C.teachersFor(lesson)[0];
      else if(state.mode==='rooms'&&lesson.roomId)state.entityId=lesson.roomId;
      else{state.mode='classes';state.entityId=lesson.classId;}
    }
    state.page='timetable';
  }
  function selectCard(q,repaint=true){
    const {lesson}=C.cardFor(data,q);
    state.selectedCard={lessonId:q.lessonId,occurrence:q.occurrence};
    state.slotMessage=name('subjects',lesson.subjectId)+' · '+className(lesson)+' selected. Green slots are free; red slots show conflicts.';
    if(repaint){followCard(q);render();}
  }
  function applySchedule(placements,message){
    C.validate({...data,placements});
    undoStack.push(C.clone(data.placements));if(undoStack.length>40)undoStack.shift();redoStack=[];
    data.placements=C.clone(placements);state.selectedCard=null;state.lastResult=null;state.slotMessage=message||'Timetable updated.';
    save();render();if(message)toast(message);
  }
  function moveSelected(day,period,targetClass=null){
    if(!state.selectedCard)return;
    try{
      const q=state.selectedCard,{lesson,placement}=C.cardFor(data,q);
      if(targetClass&&targetClass!==lesson.classId)throw new Error('Place this card in its own class row: '+name('classes',lesson.classId)+'.');
      if(placement?.day===day&&placement?.period===period){state.selectedCard=null;state.slotMessage='Card kept at its current position.';render();return;}
      const placements=C.placeCard(data,q,day,period);followCard(q);
      applySchedule(placements,'Card placed on '+data.school.days[day]+', period '+(period+1)+'.');
    }catch(e){state.slotMessage=e.message;render();toast(e.message);}
  }
  function returnSelected(){
    if(!state.selectedCard)return;
    try{applySchedule(C.unplaceCard(data,state.selectedCard),'Card returned to the unplaced tray.');}catch(e){state.slotMessage=e.message;render();toast(e.message);}
  }
  function paintDragHints(){
    if(!state.selectedCard)return;
    const {lesson}=C.cardFor(data,state.selectedCard),slots=new Map(C.cardSlots(data,state.selectedCard).map(s=>[s.day+':'+s.period,s]));
    document.querySelectorAll('[data-cell]').forEach(cell=>{
      const slot=slots.get(cell.dataset.cell);if(!slot)return;
      const unrelated=cell.dataset.classId&&cell.dataset.classId!==lesson.classId;
      cell.classList.remove('slot-free','slot-busy','slot-current','slot-other-class','slot-batch');
      cell.classList.add(unrelated?'slot-other-class':slot.available?'slot-free':'slot-busy');if(slot.current&&!unrelated)cell.classList.add('slot-current');
      const reason=unrelated?'This card belongs to '+name('classes',lesson.classId)+'.':slot.current?'Current position. '+slot.reasons.join(' '):slot.available?'Free: class, teacher, and room are available.':slot.reasons.join(' ');
      const rowClassId=cell.dataset.classId||state.entityId;
      const rowClass=data.classes.find(c=>c.id===rowClassId);
      const lane=cell.dataset.batchLayout&&rowClassId===lesson.classId?TTGrid.batchLane(C.batchesFor(rowClass),lesson.batch):null;
      if(lane)cell.classList.add('slot-batch');
      cell.title=lane?'':reason;
      let overlay=cell.querySelector('.placement-target');
      if(!overlay){overlay=document.createElement('button');overlay.className='placement-target';overlay.dataset.dropSlot=cell.dataset.cell;cell.appendChild(overlay);}
      if(cell.dataset.classId)overlay.dataset.targetClass=cell.dataset.classId;
      if(lane){
        overlay.style.setProperty('--placement-top',lane.top+'%');
        overlay.style.setProperty('--placement-height',lane.height+'%');
      }else{
        overlay.style.removeProperty('--placement-top');
        overlay.style.removeProperty('--placement-height');
      }
      const detail=lane?`${lesson.batch} · ${reason}`:reason;
      overlay.textContent=unrelated?'Other class':slot.current?'Current':slot.available?'✓ Free':'× Engaged';overlay.title=detail;overlay.setAttribute('aria-label',detail);
    });
    const summary=$('#selection-summary');if(summary)summary.textContent='Moving '+name('subjects',lesson.subjectId)+' · '+className(lesson)+' · '+teacherNames(lesson);
    const instruction=$('#selection-instruction');if(instruction)instruction.textContent='Drop on a green starting slot. Red slots are occupied or blocked.';
  }
  function lessonCells(lesson,group){
    const subject=data.subjects.find(s=>s.id===lesson.subjectId);
    const room=lesson.roomId?name('rooms',lesson.roomId):'No fixed room';
    return `<td><span class="name"><i class="subject-dot" style="background:${escape(subject.color)}"></i>${escape(subject.name)}</span></td><td>${escape(group)}</td><td>${escape(teacherNames(lesson))}</td><td>${escape(room)}</td><td><span class="pill">${lesson.count} × ${lesson.duration}</span></td>`;
  }
  function classSetupPage(selectedClass){
    const lessons=data.lessons.filter(lesson=>lesson.classId===selectedClass.id);
    const batches=C.batchesFor(selectedClass);
    const rows=lessons.map(lesson=>`<tr>${lessonCells(lesson,lesson.batch||'Whole class')}<td><button data-class-lesson-edit="${escape(lesson.id)}" aria-label="Edit ${escape(name('subjects',lesson.subjectId))} for ${escape(lesson.batch||'the whole class')}">Edit</button></td></tr>`).join('');
    const lessonList=rows?`<div class="table-panel"><table class="data-table" aria-label="Lessons for ${escape(selectedClass.name)}"><thead><tr><th scope="col">Subject</th><th scope="col">Student batch</th><th scope="col">Teachers</th><th scope="col">Room</th><th scope="col">Sessions × periods</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead><tbody>${rows}</tbody></table></div>`:'<div class="empty-state"><h2>No lessons assigned</h2><p>Add a lesson for the whole class or one student batch.</p></div>';
    const classroom=selectedClass.classroom;
    const hall=classroom?` · ${classroom.type==='shared'?'Shared classroom':'Home classroom'} ${escape(name('rooms',classroom.roomId))}`:'';
    return `<div class="page-heading"><div><button type="button" class="class-back" data-page="classes">Back to classes</button><h1>${escape(selectedClass.name)}</h1><p class="subtitle">${batches.length?'Student batches · '+escape(batches.join(', ')):'Whole class'}${hall}</p></div><div class="actions"><button class="btn" data-edit="${escape(selectedClass.id)}">Edit class and batches</button>${button('New subject','class-add-subject','plus')}${button('New teacher','class-add-teacher','plus')}</div></div><section class="panel"><div class="panel-head"><h2>Weekly lessons</h2>${button('Add lesson','class-add-lesson','plus','primary')}</div>${lessonList}</section>`;
  }
  function visibleRecords(kind){
    const search=state.search.toLowerCase();
    return data[kind].filter(item=>{
      if(kind==='lessons')return [className(item),name('subjects',item.subjectId),teacherNames(item)].join(' ').toLowerCase().includes(search);
      return item.name.toLowerCase().includes(search)
        ||((kind==='subjects'||kind==='teachers')&&item.shortName?.toLowerCase().includes(search))
        ||(kind==='teachers'&&item.designation?.toLowerCase().includes(search));
    });
  }
  function orderArrows(item,index,total){
    const arrows=[{step:-1,label:'up',symbol:'↑'},{step:1,label:'down',symbol:'↓'}];
    return `<span class="record-order">${arrows.map(({step,label,symbol})=>{
      const description=escape(`Move ${item.name} ${label}`);
      const disabled=index+step<0||index+step>=total;
      return `<button type="button" data-move-record="${escape(item.id)}" data-step="${step}" aria-label="${description}" title="${description}"${disabled?' disabled':''}><span aria-hidden="true">${symbol}</span></button>`;
    }).join('')}</span>`;
  }
  function moveRecord(id,step){
    const kind=state.page;
    if(!reorderable.has(kind)||(step!==-1&&step!==1))return;
    const visible=visibleRecords(kind),index=visible.findIndex(item=>item.id===id);
    const item=visible[index],neighbor=visible[index+step];
    if(!item||!neighbor)return;
    const records=data[kind],from=records.indexOf(item),to=records.indexOf(neighbor);
    [records[from],records[to]]=[records[to],records[from]];
    const message=`${item.name} moved ${step===-1?'up':'down'}.`;
    state.slotMessage=message;
    save();
    render();
    const arrows=[...document.querySelectorAll('button[data-move-record]:enabled')].filter(arrow=>arrow.dataset.moveRecord===id);
    const focused=arrows.find(arrow=>Number(arrow.dataset.step)===step)||arrows[0];
    focused?.focus();
    if(!state.saveError)toast(message);
  }
  function dataPage(){
    const kind=state.page;
    const rows=visibleRecords(kind);
    const descriptions={lessons:'Set the weekly teaching requirements. TT turns these into a school week.',teachers:'Your teaching team, their lessons, and when they are available.',classes:'Organize your classes and balance their weekly workload.',subjects:'The building blocks of your curriculum, with a color for each.',rooms:'Find the right space for every lesson and avoid double bookings.'};
    let headings, cells;
    const capacity=data.school.days.length*data.school.periods;
    if(kind==='lessons'){
      headings=['Subject','Class / batch','Teachers','Room','Sessions × periods',''];
      cells=x=>lessonCells(x,className(x));
    } else {
      headings=[kind==='classes'?'Class':kind==='subjects'?'Subject':kind==='rooms'?'Room':'Teacher',...(kind==='teachers'?['Designation/Department']:[]),'Weekly periods',kind==='subjects'?'Used by classes':'Availability',''];
      cells=x=>{
        const lessons=data.lessons.filter(l=>C.lessonMatches(l,kind,x.id));
        const batches=kind==='classes'?C.batchesFor(x):[];
        const periods=items=>items.reduce((sum,l)=>sum+l.count*l.duration,0);
        const load=batches.length?Math.max(...batches.map(batch=>periods(lessons.filter(l=>!l.batch||l.batch===batch)))):periods(lessons);
        const shortName=(kind==='subjects'||kind==='teachers')&&x.shortName?` <span class="pill">${escape(x.shortName)}</span>`:'';
        const hall=kind==='classes'&&x.classroom?` <span class="pill">${escape(name('rooms',x.classroom.roomId))}</span>`:'';
        const shared=kind==='rooms'&&x.shared?' <span class="pill">Shared room</span>':'';
        const displayName=kind==='classes'?`<button type="button" class="class-link" data-class-setup="${escape(x.id)}" aria-label="Manage lessons for ${escape(x.name)}">${escape(x.name)}</button>${hall}`:escape(x.name)+shortName+shared;
        const designation=kind==='teachers'?`<td class="teacher-designation">${escape(x.designation?.trim()||'\u2014')}</td>`:'';
        return `<td><span class="name">${kind==='subjects'?`<i class="subject-dot" style="background:${escape(x.color)}"></i>`:kind==='teachers'?`<span class="avatar teacher-avatar" style="--teacher-color:${escape(x.color)}">${escape(x.initials||initials(x.name))}</span>`:icon(kind==='rooms'?'room':'school')}${displayName}</span></td>${designation}<td>${load} <span class="muted">${kind==='subjects'?'periods':'/ '+capacity}</span>${kind!=='subjects'&&load>capacity-(x.unavailable?.length||0)?' <span class="pill" style="background:#fff0e8;color:#b5794b">Over capacity</span>':''}</td><td>${kind==='subjects'?[...new Set(lessons.map(l=>l.classId))].length+' classes':x.unavailable.length?x.unavailable.length+' periods blocked':'All periods available'}</td>`;
      };
    }
    const bodyRows=rows.map((item,index)=>{
      const arrows=reorderable.has(kind)?orderArrows(item,index,rows.length):'';
      const editName=kind==='lessons'?name('subjects',item.subjectId)+' for '+name('classes',item.classId):item.name;
      return `<tr>${cells(item)}<td class="record-actions">${arrows}<button data-edit="${escape(item.id)}" aria-label="Edit ${escape(editName)}">Edit</button></td></tr>`;
    }).join('');
    return `<div class="page-heading"><div><div class="eyebrow">SCHOOL SETUP</div><h1>${plural[kind]}</h1><p class="subtitle">${descriptions[kind]}</p></div>${button('Add '+singular[kind],'add','plus','primary')}</div><section class="panel"><div class="panel-head"><h2>${data[kind].length} ${kind}</h2><div class="search">${icon('search')}<input id="search" type="search" placeholder="Search ${kind}…" aria-label="Search ${kind}" value="${escape(state.search)}"></div></div>${rows.length?`<div class="table-panel"><table class="data-table"><thead><tr>${headings.map(h=>'<th scope="col">'+h+'</th>').join('')}</tr></thead><tbody>${bodyRows}</tbody></table></div>`:`<div class="empty-state"><h2>${state.search?'No matching '+kind:'Add your first '+singular[kind]}</h2><p>${state.search?'Try another search.':descriptions[kind]}</p>${state.search?'':button('Add '+singular[kind],'add','plus','primary')}</div>`}</section>`;
  }
  function breakEditor(b){
    const suffix=C.id();
    return `<div class="break-editor"><div class="field"><label for="break-name-${suffix}">Break name</label><input id="break-name-${suffix}" name="breakName" value="${escape(b.name)}" maxlength="120" required></div><div class="field"><label for="break-after-${suffix}">After period</label><input id="break-after-${suffix}" name="breakAfter" type="number" value="${b.after}" min="1" max="11" required></div><div class="field"><label for="break-length-${suffix}">Minutes</label><input id="break-length-${suffix}" name="breakMinutes" type="number" value="${b.minutes}" min="1" max="120" required></div><button class="btn danger remove-break" type="button" data-remove-break aria-label="Remove this break" title="Remove break">×</button></div>`;
  }
  function breaksSettings(){
    const breaks=C.breaksFor(data.school);
    return `<section class="breaks-settings"><div class="breaks-heading"><div><h3>Daily breaks</h3><p>Add tea breaks, lunch, or other pauses between periods. These apply to every school day.</p></div><button type="button" class="btn" data-action="add-break">${icon('plus')}Add break</button></div><div id="school-breaks">${breaks.map(b=>breakEditor(b)).join('')}</div><p id="no-breaks" class="field-help" ${breaks.length?'hidden':''}>No breaks added. Teaching periods will run consecutively.</p></section>`;
  }
  function addSchoolBreak(){
    const periods=+$('#f-periods').value||data.school.periods,used=[...document.querySelectorAll('#school-breaks [name="breakAfter"]')].map(input=>+input.value);
    if(used.length>=periods-1){toast('There is already a break in every gap. Edit or remove an existing break.');return;}
    const available=Array.from({length:periods-1},(_,i)=>i+1).filter(p=>!used.includes(p)),preferred=(Math.max(0,...used)+2),after=available.includes(preferred)?preferred:available[0];
    $('#school-breaks').insertAdjacentHTML('beforeend',breakEditor({name:used.length?'Break '+(used.length+1):'Break',after,minutes:10}));$('#no-breaks').hidden=true;
  }
  function periodTimingRows(timings){
    return timings.map(({start,end},index)=>{
      const period=index+1;
      return `<tr><th scope="row">Period ${period}</th><td><input type="time" name="periodStart" aria-label="Period ${period} start" value="${escape(start)}" required></td><td><input type="time" name="periodEnd" aria-label="Period ${period} end" value="${escape(end)}" required></td></tr>`;
    }).join('');
  }
  function periodTimingSettings(s){
    const custom=!!s.periodTimings;
    const display12=s.timeFormat==='12h';
    return `<section class="period-timing-settings"><h3>Period timings</h3><div class="form-grid"><div class="field"><label for="f-periodTimingMode">Timing mode</label><select id="f-periodTimingMode" name="periodTimingMode"><option value="uniform" ${custom?'':'selected'}>Same length for all periods</option><option value="custom" ${custom?'selected':''}>Individual period times</option></select></div><div class="field"><label for="f-timeFormat">Timetable time format</label><select id="f-timeFormat" name="timeFormat"><option value="24h" ${display12?'':'selected'}>24-hour (14:30)</option><option value="12h" ${display12?'selected':''}>12-hour (2:30 PM)</option></select></div></div><fieldset class="uniform-period-settings" id="uniform-period-settings" ${custom?'hidden disabled':''}><legend class="sr-only">Same-length period settings</legend><div class="form-grid">${field('School starts','start',s.start,'time')}${field('Period length (minutes)','minutes',s.minutes,'number',false,'min="15" max="120"')}</div></fieldset><fieldset class="custom-period-settings" id="custom-period-settings" ${custom?'':'hidden disabled'}><legend class="sr-only">Individual periods</legend><p>Set start and end times for every period. Leave a gap for each scheduled break.</p><table class="period-timing-table"><thead><tr><th scope="col">Period</th><th scope="col">Starts</th><th scope="col">Ends</th></tr></thead><tbody id="period-timing-rows">${periodTimingRows(s.periodTimings||[])}</tbody></table></fieldset></section>`;
  }
  function settingsBreaks(form){
    const names=form.getAll('breakName'),lengths=form.getAll('breakMinutes');
    return form.getAll('breakAfter').map((after,index)=>({after:+after,minutes:+lengths[index],name:(names[index]||'').trim()||'Break'}));
  }
  function refreshPeriodTimingFields(){
    const custom=$('#f-periodTimingMode').value==='custom';
    const uniformFields=$('#uniform-period-settings'),customFields=$('#custom-period-settings');
    uniformFields.hidden=uniformFields.disabled=custom;
    customFields.hidden=customFields.disabled=!custom;
    if(!custom)return;
    const count=Number($('#f-periods').value);
    if(!Number.isInteger(count)||count<1||count>12)return;
    const existingStarts=[...document.querySelectorAll('[name="periodStart"]')];
    const existingEnds=[...document.querySelectorAll('[name="periodEnd"]')];
    if(existingStarts.length===count)return;
    const mayHaveEdits=$('#f-minutes').valueAsNumber;
    const uniform={...data.school,periodTimings:undefined,start:$('#f-start').value||data.school.start,minutes:mayHaveEdits>=15&&mayHaveEdits<=120?mayHaveEdits:data.school.minutes,breaks:settingsBreaks(new FormData($('#settings-form')))};
    const timings=Array.from({length:count},(_,index)=>existingStarts[index]?{start:existingStarts[index].value,end:existingEnds[index].value}:C.periodTime(uniform,index));
    $('#period-timing-rows').innerHTML=periodTimingRows(timings);
  }
  function readSavedSample(){
    try{
      const stored=localStorage.getItem(sampleKey);
      return stored?C.decodeProjectFile(stored):null;
    }catch{return null;}
  }
  function saveAsSample(){
    if(fileBusy)return;
    try{
      const sample=C.encodeProjectFile(data);
      if(new Blob([sample]).size>projectFileLimit)throw new Error('The sample must be 5 MB or less.');
      localStorage.setItem(sampleKey,sample);
      state.slotMessage='Current timetable saved as the sample.';
      render();
      toast(state.slotMessage);
    }catch(error){toast(`Could not save the sample in this browser. ${error.message}`);}
  }
  function changeTheme(theme){
    if(!Object.hasOwn(themes,theme))return;
    themePage.dataset.theme=theme;
    try{localStorage.setItem(themeKey,theme);}catch{}
  }
  function settingsPage(){
    const s=data.school;
    const sample=readSavedSample();
    const sampleSummary=sample?`Saved sample · ${sample.school.name} · ${sample.placements.length} placed ${sample.placements.length===1?'card':'cards'}`
      :'Save a copy of the current timetable or load the included sample.';
    return `<div class="page-heading"><div><div class="eyebrow">MAKE IT YOURS</div><h1>School settings</h1><p class="subtitle">Set the rhythm of your school week and keep your work safe.</p></div></div><div class="settings-grid"><section class="panel settings-card"><h2>Your school week</h2><p>Changing days or period counts clears the timetable and availability. Your teachers, classes, subjects, and lesson requirements are kept.</p><form id="settings-form"><div class="form-grid">${field('School name','name',s.name,'text',true)}${field('Academic year','year',s.year)}${field('Days per week','days',s.days.length,'number',false,'min="1" max="7"')}${field('Periods per day','periods',s.periods,'number',false,'min="1" max="12"')}</div>${periodTimingSettings(s)}${breaksSettings()}<div class="form-error" id="settings-error" role="alert"></div><div class="form-actions"><button class="btn primary" type="submit">Save settings</button></div></form></section><div class="settings-sidebar"><section class="panel settings-card"><h2>New school</h2><p>Start with an empty school project in this browser.</p><div class="actions" style="margin-top:14px">${button('New school','new-school','plus')}</div></section><section class="panel settings-card"><h2>Your project, backed up</h2><p>Your data stays in this browser on this device. Download a TT project file before switching devices or clearing browser data.</p><div class="actions" style="margin-top:20px">${button('Save','save','save')}${button('Save project as','backup','download')}${button('Open project','import','upload')}</div><div class="danger-area"><h3>Sample timetable</h3><p>${escape(sampleSummary)}</p><div class="actions">${button('Save as sample','save-sample','save')}${button('Load Sample','load-demo','calendar')}</div></div><div class="danger-area"><h3>About my TT</h3><p>Developed by <strong>Dheenathayalan</strong>.</p><p>my TT is an independent timetable planner. It supports class, teacher and fixed-room clashes, blocked periods, locked sessions, and multi-period lessons, class batches, and multiple teachers per lesson. Its scheduler searches for a valid arrangement; it may return a partial plan.</p><p>You can open .dtt project files and older TT .json backups.</p></div></section></div></div>`;
  }
  function field(label,fieldName,value,type='text',full=false,attrs=''){return `<div class="field ${full?'full':''}"><label for="f-${fieldName}">${escape(label)}</label><input id="f-${fieldName}" name="${fieldName}" type="${type}" value="${escape(value)}" ${type==='text'?'maxlength="120"':''} ${attrs} required></div>`;}
  function selectField(label,fieldName,kind,value,optional=false,emptyLabel='No fixed room'){
    const placeholder=optional?emptyLabel:'Select '+singular[kind];
    const options=data[kind].map(item=>{
      const name=kind==='subjects'&&item.shortName?`${item.name} (${item.shortName})`:item.name;
      return `<option value="${escape(item.id)}" ${item.id===value?'selected':''}>${escape(name)}</option>`;
    }).join('');
    return `<div class="field"><label for="f-${fieldName}">${label}</label><select id="f-${fieldName}" name="${fieldName}" ${optional?'':'required'}><option value="">${placeholder}</option>${options}</select></div>`;
  }
  function showDialog(title,body){$('#dialog-content').innerHTML=`<div class="dialog-head"><h2>${escape(title)}</h2><button type="button" data-close aria-label="Close dialog">×</button></div><div class="dialog-body">${body}</div>`;$('#editor').showModal();}
  function closeDialog(){if(state.busy)return;$('#editor').close();editContext=null;}
  function batchOptions(classId,selected=''){
    const batches=C.batchesFor(data.classes.find(c=>c.id===classId));
    return '<option value="">Whole class</option>'+batches.map(batch=>`<option value="${escape(batch)}" ${batch===selected?'selected':''}>${escape(batch)}</option>`).join('');
  }
  const maxClassBatches=20;
  function batchNames(existing,count){
    const names=existing.slice(0,count);
    const used=new Set(names.map(name=>name.trim().toLowerCase()));
    for(let index=0;names.length<count;index++){
      const candidate=`Batch ${String.fromCharCode(65+index)}`;
      if(used.has(candidate.toLowerCase()))continue;
      names.push(candidate);
    }
    return names;
  }
  function classBatchFields(existing){
    const split=existing.length>0;
    const minimum=existing.length===1?1:2;
    return `<div class="field full class-batch-fields"><label class="choice-line"><input id="f-splitBatches" type="checkbox" name="splitBatches" aria-controls="batch-count-settings" ${split?'checked':''}>Split into batches</label><div id="batch-count-settings" ${split?'':'hidden'}>${field('Number of batches','batchCount',existing.length||2,'number',false,`min="${minimum}" max="${maxClassBatches}" ${split?'':'disabled'}`)}<output class="field-help" id="batch-preview" for="f-batchCount" aria-live="polite">${escape(existing.join(', '))}</output></div></div>`;
  }
  function classRoomFields(classroom){
    const type=classroom?.type||'home';
    return `<div class="field"><label for="f-classroomType">Classroom type</label><select id="f-classroomType" name="classroomType"><option value="home" ${type==='home'?'selected':''}>Home classroom</option><option value="shared" ${type==='shared'?'selected':''}>Shared classroom</option></select></div>`
      +selectField('Classroom / hall number','classroomRoomId','rooms',classroom?.roomId,true,'No classroom assigned');
  }
  function bindClassBatches(existing){
    const toggle=$('#f-splitBatches'),count=$('#f-batchCount'),settings=$('#batch-count-settings'),preview=$('#batch-preview');
    const sync=()=>{
      settings.hidden=count.disabled=!toggle.checked;
      const requested=Number(count.value);
      preview.textContent=toggle.checked&&Number.isInteger(requested)&&requested>=Number(count.min)&&requested<=maxClassBatches?batchNames(existing,requested).join(', '):'';
    };
    toggle.addEventListener('change',sync);
    count.addEventListener('input',sync);
  }
  function homeClassroomId(classId){
    const classroom=data.classes.find(item=>item.id===classId)?.classroom;
    return classroom?.type==='home'?classroom.roomId:'';
  }

  function lessonTeacherField(lesson){
    const assigned=new Set(C.teachersFor(lesson));
    const teachers=data.teachers.map((teacher,index)=>{
      const searchText=`${teacher.name} ${teacher.shortName||''}`.toLowerCase();
      const shortName=teacher.shortName?`<span class="teacher-choice-short" id="lesson-teacher-short-${index}">${escape(teacher.shortName)}</span>`:'';
      return `<label for="lesson-teacher-${index}" data-teacher-search="${escape(searchText)}">
        <input type="checkbox" id="lesson-teacher-${index}" name="teacherIds" value="${escape(teacher.id)}" aria-label="${escape(teacher.name)}"${shortName?` aria-describedby="lesson-teacher-short-${index}"`:''} ${assigned.has(teacher.id)?'checked':''}>
        <span class="teacher-choice-name">${escape(teacher.name)}${shortName}</span>
      </label>`;
    }).join('');
    return `<fieldset class="lesson-teachers field full">
      <legend>Teachers</legend>
      <p class="field-help">Select every teacher who will teach this session together.</p>
      <div class="teacher-search">
        <input id="lesson-teacher-search" type="search" aria-label="Search teachers" placeholder="Search by name or short name">
        <span id="lesson-teacher-count" role="status">${assigned.size} selected</span>
      </div>
      <div class="teacher-choices" id="lesson-teacher-choices">${teachers}</div>
      <p class="field-help" id="lesson-teacher-empty" role="status" hidden>No matching teachers.</p>
    </fieldset>`;
  }
  function bindLessonTeacherField(){
    const search=$('#lesson-teacher-search');
    const choices=$('#lesson-teacher-choices');
    const rows=[...document.querySelectorAll('#lesson-teacher-choices label')];
    const empty=$('#lesson-teacher-empty');
    search.addEventListener('input',()=>{
      const terms=search.value.toLowerCase().trim().split(/\s+/);
      for(const row of rows)row.hidden=!terms.every(term=>row.dataset.teacherSearch.includes(term));
      empty.hidden=rows.some(row=>!row.hidden);
      choices.scrollTop=0;
    });
    search.addEventListener('keydown',event=>{
      if(event.key==='Enter')event.preventDefault();
    });
    choices.addEventListener('change',()=>{
      const selected=document.querySelectorAll('#lesson-teacher-choices input:checked').length;
      $('#lesson-teacher-count').textContent=`${selected} selected`;
    });
  }
  function lessonFields(lesson,classId){
    const classField=classId?`<div class="field"><label for="f-classId">Class</label><input id="f-classId" value="${escape(name('classes',classId))}" readonly></div>`:selectField('Class','classId','classes',lesson.classId);
    return classField
      +`<div class="field"><label for="f-batch">Student batch</label><select name="batch" id="f-batch">${batchOptions(lesson.classId,lesson.batch)}</select></div>`
      +selectField('Subject','subjectId','subjects',lesson.subjectId)
      +selectField('Room','roomId','rooms',lesson.roomId,true)
      +'<div class="field full"><label class="choice-line"><input id="f-useHomeClassroom" type="checkbox" name="useHomeClassroom" aria-describedby="home-classroom-help">Use home classroom</label><span class="field-help" id="home-classroom-help"></span></div>'
      +field('Sessions per week','count',lesson.count||1,'number',false,'min="1" max="35"')
      +field('Lesson length (consecutive periods)','duration',lesson.duration||1,'number',false,`min="1" max="${data.school.periods}"`)
      +'<p class="field full field-help">Two-period lessons can resume after lunch. Longer lessons can resume after any scheduled break.</p>'
      +lessonTeacherField(lesson);
  }
  function bindLessonRoom(item,classId,isNew){
    const roomField=$('#f-roomId'),useHome=$('#f-useHomeClassroom'),help=$('#home-classroom-help');
    let selectedClass=item.classId||'',manualRoom=item.roomId||'',roomChosen=!isNew;
    const sync=()=>{
      const homeRoomId=homeClassroomId(selectedClass);
      useHome.disabled=!homeRoomId;
      if(!homeRoomId)useHome.checked=false;
      roomField.disabled=useHome.checked;
      roomField.value=useHome.checked?homeRoomId:manualRoom;
      help.textContent=homeRoomId?`Use ${name('rooms',homeRoomId)} for this lesson.`
        :selectedClass?'This class has no home classroom assigned.':'Choose a class to use its home classroom.';
    };
    const homeRoomId=homeClassroomId(selectedClass);
    useHome.checked=!!homeRoomId&&manualRoom===homeRoomId;
    sync();
    useHome.addEventListener('change',sync);
    roomField.addEventListener('change',()=>{
      roomChosen=true;
      manualRoom=roomField.value;
    });
    if(!classId)$('#f-classId').addEventListener('change',event=>{
      selectedClass=event.target.value;
      $('#f-batch').innerHTML=batchOptions(selectedClass);
      if(!roomChosen)manualRoom=data.classes.find(item=>item.id===selectedClass)?.classroom?.roomId||'';
      sync();
    });
  }
  function entityEditor(kind,id,classId=null){
    if(kind==='lessons'&&(!data.teachers.length||!data.classes.length||!data.subjects.length)){toast(classId?'Add a subject and a teacher before assigning a lesson.':'Add at least one class, teacher, and subject before creating lessons.');return;}
    const generateTeacherColor=kind==='teachers'?C.teacherColorAllocator(data.teachers):null;
    const current=data[kind].find(x=>x.id===id);
    const item=C.clone(current||{id:C.id(),name:'',unavailable:[],color:generateTeacherColor?.()||C.colors[data[kind].length%C.colors.length]});
    if(classId&&kind==='lessons'){
      item.classId=classId;
      if(!current)item.roomId=data.classes.find(c=>c.id===classId)?.classroom?.roomId||'';
    }
    editContext={kind,item,isNew:!current};
    let fields=kind==='lessons'?lessonFields(item,classId):field(kind==='classes'?'Class name':kind==='subjects'?'Subject name':kind==='rooms'?'Room name':'Teacher name','name',item.name,'text',true);
    if(kind==='subjects'||kind==='teachers'){
      fields+=`<div class="field full"><label for="f-shortName">Short name (optional)</label><input id="f-shortName" name="shortName" value="${escape(item.shortName||'')}" maxlength="120" aria-describedby="short-name-help"><span class="field-help" id="short-name-help">Shown on timetable cards.</span></div>`;
    }
    if(kind==='subjects')fields+=field('Timetable color','color',item.color,'color',true);
    if(kind==='teachers')fields+=`<div class="field full">
      <label for="f-designation">Designation/Department (optional)</label>
      <input id="f-designation" name="designation" value="${escape(item.designation||'')}" maxlength="120" placeholder="AP/Mech">
    </div><div class="field full">
      <label for="f-color">Teacher color</label>
      <div class="teacher-color-picker"><input id="f-color" name="color" type="color" value="${escape(item.color)}" required><button class="btn" type="button" id="generate-teacher-color">Generate color</button></div>
    </div>`;
    if(kind==='rooms')fields+=`<div class="field full"><label class="choice-line"><input type="checkbox" name="shared" aria-describedby="shared-room-help" ${item.shared?'checked':''}>Shared room</label><span class="field-help" id="shared-room-help">Allows lessons for different classes to use this room at the same time.</span></div>`;
    if(kind==='classes')fields+=classRoomFields(item.classroom)+classBatchFields(C.batchesFor(item));
    const availability=kind!=='subjects'&&kind!=='lessons'?`<p class="field-help" style="margin-top:20px">Availability · Click periods to mark them unavailable.</p><div class="availability"><table><thead><tr><th scope="col">Day</th>${Array.from({length:data.school.periods},(_,p)=>'<th scope="col">'+(p+1)+'</th>').join('')}</tr></thead><tbody>${data.school.days.map((day,d)=>`<tr><th scope="row">${escape(day.slice(0,3))}</th>${Array.from({length:data.school.periods},(_,p)=>`<td><button type="button" data-availability="${d}:${p}" class="${item.unavailable.includes(d+':'+p)?'blocked':''}" aria-pressed="${item.unavailable.includes(d+':'+p)}" aria-label="Toggle ${escape(day)} period ${p+1} availability">${item.unavailable.includes(d+':'+p)?'×':'✓'}</button></td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'';
    showDialog((current?'Edit ':'Add ')+singular[kind],`<form id="entity-form"${kind==='lessons'?' class="lesson-form"':''}><div class="form-grid">${fields}</div>${availability}<div class="form-error" id="edit-error" role="alert"></div><div class="form-actions">${current?'<button class="btn danger" type="button" data-delete>Delete</button>':''}<button class="btn" type="button" data-close>Cancel</button><button class="btn primary" type="submit">${current?'Save changes':'Add '+singular[kind]}</button></div></form>`);
    if(generateTeacherColor)$('#generate-teacher-color').addEventListener('click',()=>{
      const input=$('#f-color');
      input.value=generateTeacherColor(input.value);
    });
    if(kind==='lessons'){
      bindLessonRoom(item,classId,!current);
      bindLessonTeacherField();
    }
    if(kind==='classes')bindClassBatches(C.batchesFor(item));
    $('#entity-form').addEventListener('submit',event=>{
      event.preventDefault(); const form=new FormData(event.target),next=C.clone(data),updated=C.clone(item);
      if(kind==='lessons'){
        ['subjectId','batch'].forEach(k=>updated[k]=form.get(k));
        updated.classId=classId||form.get('classId');
        updated.roomId=form.get('roomId')||'';
        if(form.has('useHomeClassroom')){
          updated.roomId=homeClassroomId(updated.classId);
          if(!updated.roomId){$('#edit-error').textContent='Assign a home classroom to this class first.';return;}
        }
        updated.teacherIds=form.getAll('teacherIds');
        delete updated.teacherId;
        updated.count=+form.get('count');updated.duration=+form.get('duration');
      }else{
        updated.name=form.get('name').trim();
        if(kind==='teachers'){
          updated.initials=initials(updated.name);
          updated.color=form.get('color')??item.color;
          const designation=(form.get('designation')||'').trim();
          if(designation)updated.designation=designation;
          else delete updated.designation;
        }
        if(kind==='subjects')updated.color=form.get('color');
        if(kind==='rooms'){
          if(form.has('shared'))updated.shared=true;
          else delete updated.shared;
        }
        if(kind==='subjects'||kind==='teachers'){
          const shortName=String(form.get('shortName')||'').trim();
          if(shortName)updated.shortName=shortName;
          else delete updated.shortName;
        }
        if(kind==='classes'){
          if(form.has('classroomRoomId')){
            const roomId=form.get('classroomRoomId');
            if(roomId)updated.classroom={roomId,type:form.get('classroomType')};
            else delete updated.classroom;
          }
          const existing=C.batchesFor(item),minimum=existing.length===1?1:2;
          const count=form.has('splitBatches')?Number(form.get('batchCount')):0;
          if(form.has('splitBatches')&&(!Number.isInteger(count)||count<minimum||count>maxClassBatches)){
            $('#edit-error').textContent=`Enter ${minimum} to ${maxClassBatches} batches.`;return;
          }
          updated.batches=batchNames(existing,count);
          const used=data.lessons.find(l=>l.classId===updated.id&&l.batch&&!updated.batches.includes(l.batch));
          if(used){$('#edit-error').textContent='Reassign lessons using '+used.batch+' before removing that batch.';return;}
        }
      }
      if(!current)next[kind].push(updated);else next[kind]=next[kind].map(x=>x.id===updated.id?updated:x);
      let returned=0;
      try{
        if(kind==='lessons'&&current){
          const affected=next.placements.filter(p=>p.lessonId===updated.id).sort((a,b)=>Number(b.locked)-Number(a.locked));
          next.placements=next.placements.filter(p=>p.lessonId!==updated.id);
          C.validate(next);
          for(const placement of affected){
            const stillFits=placement.occurrence<updated.count&&!C.issuesFor(next,updated,placement.day,placement.period).length;
            if(stillFits)next.placements.push(placement);
            else if(placement.locked)throw new Error('Unlock the affected card before changing this lesson. Its current slot no longer fits.');
            else returned++;
          }
        }
        C.validate(next);
      }catch(e){$('#edit-error').textContent=e.message;return;}
      data=next;closeDialog();
      if(returned)commit(`${returned} ${returned===1?'card returned':'cards returned'} to the tray because the old slots no longer fit.`);
      else commit(current?'Changes saved.':singular[kind][0].toUpperCase()+singular[kind].slice(1)+' added.');
    });
  }
  function placementEditor(q,slot){
    const existing=data.placements.find(p=>p.lessonId===q.lessonId&&p.occurrence===q.occurrence),l=C.lessonFor(data,q);if(!l)return;
    const sub=data.subjects.find(s=>s.id===l.subjectId),start=existing||slot||{day:0,period:0};
    editContext={kind:'placement',q,existing};
    showDialog(sub.name,`<p>${escape(className(l))} · ${escape(teacherNames(l))}<br>${escape(name('rooms',l.roomId))} · ${l.duration} consecutive period${l.duration>1?'s':''}</p><form id="placement-form"><div class="form-grid"><div class="field"><label for="f-day">Day</label><select name="day" id="f-day">${data.school.days.map((day,d)=>`<option value="${d}" ${d===start.day?'selected':''}>${escape(day)}</option>`).join('')}</select></div><div class="field"><label for="f-period">Starting period</label><select name="period" id="f-period">${Array.from({length:data.school.periods},(_,p)=>`<option value="${p}" ${p===start.period?'selected':''}>Period ${p+1} · ${C.periodTime(data.school,p,data.school.timeFormat).start}</option>`).join('')}</select></div></div><label class="choice-line"><input type="checkbox" name="locked" ${existing?.locked?'checked':''}>Lock this lesson during generation</label><div id="placement-errors" class="form-error" role="alert"></div><div class="form-actions">${existing?'<button type="button" class="btn danger" data-unplace>Unplace</button>':''}<button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn primary">${existing?'Save placement':'Place lesson'}</button></div></form>`);
    const check=()=>{const f=new FormData($('#placement-form')),errors=C.issuesFor(data,l,+f.get('day'),+f.get('period'),data.placements,existing);$('#placement-errors').textContent=errors.join(' ');return errors;};
    $('#placement-form').addEventListener('change',check);check();
    $('#placement-form').addEventListener('submit',event=>{event.preventDefault();if(check().length)return;const f=new FormData(event.target);try{const source=f.has('locked')?data:{...data,placements:data.placements.map(p=>sameSession(p,q)?{...p,locked:false}:p)};const placements=C.placeCard(source,q,+f.get('day'),+f.get('period')).map(p=>sameSession(p,q)?{...p,locked:f.has('locked')}:p);closeDialog();applySchedule(placements,'Lesson placed.');}catch(e){$('#placement-errors').textContent=e.message;}});
  }
  function slotChooser(day,period,targetClass=null,targetBatch=null){
    const candidates=C.sessions(data).filter(q=>{
      const lesson=C.lessonFor(data,q);
      return !data.placements.some(p=>sameSession(p,q))
        &&(state.entityId==='all'||C.lessonMatches(lesson,state.mode,state.entityId))
        &&(!targetClass||lesson.classId===targetClass)
        &&(!targetBatch||lesson.batch===targetBatch);
    }).map(q=>({q,issues:C.issuesFor(data,C.lessonFor(data,q),day,period)}));
    const valid=candidates.filter(candidate=>!candidate.issues.length).map(candidate=>candidate.q);
    if(!valid.length){
      if(!candidates.length){toast('All sessions for this slot’s class or batch are placed.');return;}
      const conflicts=[...new Set(candidates.flatMap(({q,issues})=>issues.map(issue=>name('subjects',C.lessonFor(data,q).subjectId)+' · '+issue)))];
      showDialog('No lessons fit this slot',`<p>${escape(targetBatch||'')} ${escape(data.school.days[day])} · Period ${period+1}</p><ul class="conflict-list">${conflicts.map(message=>`<li>${escape(message)}</li>`).join('')}</ul><div class="form-actions"><button class="btn" data-close>Close</button></div>`);
      return;
    }
    showDialog('Place a lesson',`<p>${escape(data.school.days[day])} · Period ${period+1}</p><div style="margin-top:16px">${valid.map(q=>{const l=C.lessonFor(data,q);return `<button class="queue-item" data-pick="${escape(q.lessonId)}" data-occurrence="${q.occurrence}" data-day="${day}" data-period="${period}"><strong>${escape(name('subjects',l.subjectId))}</strong><small>${escape(className(l))} · ${escape(teacherNames(l))} · Session ${q.occurrence+1}</small></button>`;}).join('')}</div><div class="form-actions"><button class="btn" data-close>Cancel</button></div>`);
  }
  function exportMenu(){showDialog('Export your timetable',`<p>Save an editable TT project or export scheduled sessions to a spreadsheet.</p><div class="actions" style="margin-top:22px">${button('Save','save','save')}${button('Save project as','backup','download')}${button('Export timetable (.csv)','csv','download')}${button('Open project','import','upload')}</div><p>A .dtt project includes unplaced cards. The CSV includes scheduled sessions.</p><div class="form-actions"><button class="btn" data-close>Close</button></div>`);}
  function download(blob,filename){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function projectFilename(ext){return 'my-TT-'+data.school.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'.'+ext;}
  function suggestedProjectName(date=new Date()){
    const pad=value=>String(value).padStart(2,'0');
    const day=[date.getFullYear(),pad(date.getMonth()+1),pad(date.getDate())].join('');
    const time=[pad(date.getHours()),pad(date.getMinutes())].join('');
    return `myTT_${day}_${time}.dtt`;
  }
  function projectBlob(){
    const blob=new Blob([C.encodeProjectFile(data)],{type:'application/octet-stream'});
    if(blob.size>projectFileLimit)throw new Error('Project files must be 5 MB or less.');
    return blob;
  }
  function projectFileStore(id,handle){
    if(!window.indexedDB)return Promise.resolve(null);
    return new Promise((resolve,reject)=>{
      const request=window.indexedDB.open('myTT-project-files',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('files');
      request.onerror=()=>reject(request.error);
      request.onblocked=()=>reject(new Error('Browser file storage is busy.'));
      request.onsuccess=()=>{
        const db=request.result;
        try{
          const transaction=db.transaction('files',handle?'readwrite':'readonly');
          const store=transaction.objectStore('files');
          const result=handle?store.put(handle,id):store.get(id);
          transaction.oncomplete=()=>{db.close();resolve(result.result);};
          transaction.onabort=()=>{db.close();reject(transaction.error);};
        }catch(error){db.close();reject(error);}
      };
    });
  }
  async function rememberProjectFile(handle){
    const link={id:C.id(),name:handle.name};
    try{await projectFileStore(link.id,handle);}catch{}
    return link;
  }
  function setProjectFile(handle=null,link=null){
    projectFile=handle;
    projectFileLink=link;
    state.projectFileName=link?.name||'';
  }
  async function requireProjectWriteAccess(handle){
    if(typeof handle.requestPermission==='function'&&await handle.requestPermission({mode:'readwrite'})!=='granted'){
      const error=new Error('Allow write access to this project file and try again.');
      error.name='NotAllowedError';
      throw error;
    }
  }
  async function writeProjectFile(handle,blob){
    const writer=await handle.createWritable({mode:'exclusive'});
    try{
      await writer.write(blob);
      await writer.close();
    }catch(error){
      try{await writer.abort();}catch{}
      throw error;
    }
  }
  function reportFileSave(filename){
    state.slotMessage=`Saved to ${filename}.`;
    save();
    render();
    toast(state.slotMessage);
  }
  function askToReconnectProjectFile(message){
    if(typeof window.showOpenFilePicker!=='function'){toast(message);return;}
    showDialog('Reconnect project file',`<p>${escape(message)} Choose <strong>${escape(projectFileLink.name)}</strong> to save your current changes.</p>
      <div class="form-actions"><button class="btn" type="button" data-close>Cancel</button>${button('Choose existing file','save-to-existing','save','primary')}</div>`);
  }
  async function saveProject(){
    if(fileBusy)return;
    if(!projectFileLink){saveProjectAs(true);return;}
    if($('#editor').open)closeDialog();
    fileBusy=true;
    try{
      if(!projectFile)await restoringProjectFile;
      if(!projectFile){askToReconnectProjectFile('Reconnect your saved project.');return;}
      const handle=projectFile,blob=projectBlob();
      await requireProjectWriteAccess(handle);
      await writeProjectFile(handle,blob);
      reportFileSave(handle.name);
    }catch(error){
      if(error.name==='NotFoundError')askToReconnectProjectFile('The saved file could not be found.');
      else if(['NotAllowedError','SecurityError'].includes(error.name))askToReconnectProjectFile('my TT needs permission to write to the saved file.');
      else if(error.name!=='AbortError')toast(`Could not save the project. ${error.message}`);
    }finally{fileBusy=false;}
  }
  async function saveToExistingFile(){
    if(fileBusy||typeof window.showOpenFilePicker!=='function')return;
    fileBusy=true;
    try{
      const [handle]=await window.showOpenFilePicker({types:[dttType],excludeAcceptAllOption:true,id:'mytt-project'});
      if(!handle)return;
      if(!/\.dtt$/i.test(handle.name))throw new Error('Choose an existing .dtt project file.');
      if(projectFileLink&&handle.name.toLowerCase()!==projectFileLink.name.toLowerCase()){
        throw new Error(`Choose ${projectFileLink.name} to reconnect this project.`);
      }
      await requireProjectWriteAccess(handle);
      if(!confirm(`Save the current timetable over the contents of ${handle.name}?`))return;
      await writeProjectFile(handle,projectBlob());
      setProjectFile(handle,await rememberProjectFile(handle));
      closeDialog();
      reportFileSave(handle.name);
    }catch(error){
      if(error.name!=='AbortError')toast(`Could not save the project. ${error.message}`);
    }finally{fileBusy=false;}
  }
  function saveProjectAs(offerExisting=false){
    if(fileBusy)return;
    if($('#editor').open)closeDialog();
    const canChooseFile=typeof window.showSaveFilePicker==='function';
    const instructions=canChooseFile?'Choose a name and location for your editable .dtt file.'
      :'Download an editable .dtt file. Use Chrome or Edge to save changes to the same file.';
    showDialog('Save project as',`<form id="save-project-form">
      <p>${instructions}</p>
      <div class="form-grid">${field('File name','filename',suggestedProjectName(),'text',true,'autofocus')}</div>
      <div class="form-error" id="save-project-error" role="alert"></div>
      <div class="form-actions">${offerExisting&&typeof window.showOpenFilePicker==='function'?`<button class="btn" type="button" data-action="save-to-existing">${icon('save')}Save to existing file</button>`:''}<button class="btn" type="button" data-close>Cancel</button><button class="btn primary" type="submit">Save .dtt</button></div>
    </form>`);
    $('#save-project-form').addEventListener('submit',async event=>{
      event.preventDefault();
      if(fileBusy)return;
      const status=$('#save-project-error');
      const basename=String(new FormData(event.target).get('filename')||'').trim().replace(/\.(dtt|json)$/i,'').trimEnd();
      if(!basename||basename.endsWith('.')||/[<>:"/\\|?*\x00-\x1f]/.test(basename)||/^(CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\s*\.|$)/i.test(basename)){
        status.textContent='Enter a valid file name, such as Mechanical Semester 1.';
        return;
      }
      status.textContent='';
      fileBusy=true;
      try{
        const filename=basename+'.dtt',blob=projectBlob();
        if(canChooseFile){
          const handle=await window.showSaveFilePicker({suggestedName:filename,types:[dttType],excludeAcceptAllOption:true,id:'mytt-project'});
          if(!/\.dtt$/i.test(handle.name))throw new Error('Choose a file with the .dtt extension.');
          await writeProjectFile(handle,blob);
          setProjectFile(handle,await rememberProjectFile(handle));
          closeDialog();
          reportFileSave(handle.name);
        }else{
          download(blob,filename);
          closeDialog();
          toast(`Download started for ${filename}.`);
        }
      }catch(error){
        if(error.name!=='AbortError')status.textContent=`Could not save the project. ${error.message}`;
      }finally{fileBusy=false;}
    });
  }
  async function importProjectFile(file,handle=null){
    if(file.size>projectFileLimit)throw new Error('Project files must be 5 MB or less.');
    const imported=C.decodeProjectFile(await file.text());
    if(!confirm('Replace the current project with '+imported.school.name+'?'))return;
    delete imported.myTTLocalFile;
    const fileHandle=handle&&/\.dtt$/i.test(handle.name)?handle:null;
    const fileLink=fileHandle?await rememberProjectFile(fileHandle):null;
    data=imported;
    setProjectFile(fileHandle,fileLink);
    state.mode='classes';state.entityId='all';state.overviewClassId=null;resetTrayView();state.page='timetable';bootNotice='';
    commit('Project imported. Check timetable health for existing conflicts.');
  }
  async function openProject(){
    if(fileBusy)return;
    if($('#editor').open)closeDialog();
    if(typeof window.showOpenFilePicker!=='function'){$('#import-file').click();return;}
    fileBusy=true;
    try{
      const [handle]=await window.showOpenFilePicker({types:[dttType,{description:'TT JSON backup',accept:{'application/json':['.json']}}],id:'mytt-project'});
      if(handle)await importProjectFile(await handle.getFile(),handle);
    }catch(error){
      if(error.name==='SecurityError')$('#import-file').click();
      else if(error.name!=='AbortError')toast(`Could not open the project. ${error.message}`);
    }finally{fileBusy=false;}
  }
  function bindSettings(){
    $('#f-periodTimingMode').addEventListener('change',refreshPeriodTimingFields);
    $('#f-periods').addEventListener('change',refreshPeriodTimingFields);
    $('#settings-form').addEventListener('submit',event=>{
      event.preventDefault();const f=new FormData(event.target),next=C.clone(data),s=next.school;
      const weekChanged=+f.get('days')!==s.days.length||+f.get('periods')!==s.periods;
      s.name=f.get('name').trim();s.year=f.get('year').trim();s.days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].slice(0,+f.get('days'));
      s.periods=+f.get('periods');
      s.timeFormat=f.get('timeFormat')||s.timeFormat||'24h';
      if(f.get('periodTimingMode')==='custom'){
        const ends=f.getAll('periodEnd');
        s.periodTimings=f.getAll('periodStart').map((start,index)=>({start,end:ends[index]}));
      }else{
        delete s.periodTimings;
        s.start=f.get('start');
        s.minutes=+f.get('minutes');
      }
      s.breaks=settingsBreaks(f);
      s.breaks=C.breaksFor(s);s.breakAfter=s.breaks[0]?.after||0;s.breakMinutes=s.breaks[0]?.minutes||0;
      if(weekChanged){next.placements=[];for(const k of ['classes','teachers','rooms'])next[k].forEach(x=>x.unavailable=[]);}
      try{C.validate(next);}catch(e){$('#settings-error').textContent=e.message;return;}
      if(weekChanged&&data.placements.length&&!confirm('Changing the week clears all timetable placements and blocked periods. Your lesson requirements are kept. Continue?'))return;
      data=next;commit('School settings saved. Review timetable verification if break positions changed.');
    });
  }
  async function generate(){
    if(state.busy)return;if(!data.lessons.length){state.page='lessons';render();toast('Add your weekly lesson requirements first.');return;}
    if(data.placements.some(p=>!p.locked)&&!confirm('Automatic generation keeps locked cards but may move other placed cards. Continue?'))return;
    state.busy=true;
    showDialog('Building your school week',`<div class="busy-overlay">${icon('magic')}<p style="margin-top:16px">Checking teachers, classes, rooms, and fixed lessons…</p><p class="field-help" style="margin-top:10px">This can take a few seconds.</p></div>`);
    await new Promise(r=>setTimeout(r,80));
    try {const result=C.generate(data,{attempts:40,maxMs:3500});undoStack.push(C.clone(data.placements));if(undoStack.length>40)undoStack.shift();redoStack=[];data.placements=result.placements;state.selectedCard=null;state.lastResult=result;state.page='timetable';save();state.busy=false;closeDialog();render();toast(result.unplaced.length?`Placed ${scheduled()} of ${required()} periods. Review unscheduled sessions.`:'Your timetable is ready. All lessons placed without clashes.');}
    catch(e){state.busy=false;closeDialog();toast(e.message);}
  }
  function resetTrayView(){
    state.trayScope='view';
    state.traySearch='';
    state.trayPage=0;
  }
  const actions={
    add:()=>entityEditor(state.page),generate,print:()=>TTPrint.printDefault(data,state).catch(error=>toast(error.message)),
    'print-preview':()=>TTPrint.open(data,state),'export-menu':exportMenu,
    'unlock-all':()=>{
      const lockedCount=data.placements.filter(placement=>placement.locked).length;
      if(!lockedCount)return;
      const placements=data.placements.map(placement=>placement.locked?{...placement,locked:false}:placement);
      applySchedule(placements,`Unlocked ${lockedCount} ${lockedCount===1?'card':'cards'}.`);
    },
    'class-add-subject':()=>entityEditor('subjects'),
    'class-add-teacher':()=>entityEditor('teachers'),
    'class-add-lesson':()=>{if(state.classSetupId)entityEditor('lessons',undefined,state.classSetupId);},
    'add-break':addSchoolBreak,
    'zoom-out':()=>setWorkspaceZoom(state.zoom-10),
    'zoom-in':()=>setWorkspaceZoom(state.zoom+10),
    'zoom-fit':()=>setWorkspaceZoom('fit'),
    'prepare-cards':()=>{try{C.validate(data);}catch(e){toast(e.message);return;}if(!data.lessons.length){state.page='lessons';render();toast('Add weekly lesson requirements, then create cards.');return;}state.page='timetable';state.selectedCard=null;state.traySearch='';state.trayPage=0;const total=C.sessions(data).length,pending=total-data.placements.length;state.slotMessage=total+' lesson cards: '+pending+' unplaced, '+data.placements.length+' placed.';render();$('#card-tray')?.scrollIntoView?.({behavior:'smooth',block:'nearest'});toast(pending?pending+' cards are ready in the tray.':'All '+total+' cards are placed. Return unlocked cards to arrange them manually.');},
    'return-unlocked':()=>{const count=data.placements.filter(p=>!p.locked).length;if(!count){toast('There are no unlocked placed cards to return.');return;}if(!confirm('Return '+count+' unlocked cards to the tray for manual placement? Locked cards stay in place. You can undo this.'))return;state.page='timetable';state.trayScope='all';state.traySearch='';state.trayPage=0;applySchedule(data.placements.filter(p=>p.locked),count+' cards returned to the tray.');},
    'cancel-selection':()=>{state.selectedCard=null;state.slotMessage='Selection cleared.';render();},
    'selected-details':()=>{if(state.selectedCard)placementEditor(state.selectedCard);},
    'selected-unplace':returnSelected,
    'selected-lock':()=>{if(!state.selectedCard)return;const q={...state.selectedCard},{placement}=C.cardFor(data,q);if(!placement)return;applySchedule(data.placements.map(p=>sameSession(p,q)?{...p,locked:!p.locked}:p),placement.locked?'Card unlocked.':'Card locked.');state.selectedCard=q;render();},
    undo:()=>{if(!undoStack.length)return;redoStack.push(C.clone(data.placements));data.placements=undoStack.pop();state.selectedCard=null;state.lastResult=null;state.slotMessage='Last timetable change undone.';save();render();},
    redo:()=>{if(!redoStack.length)return;undoStack.push(C.clone(data.placements));data.placements=redoStack.pop();state.selectedCard=null;state.lastResult=null;state.slotMessage='Timetable change restored.';save();render();},
    verify:()=>{const bad=C.conflicts(data),pending=C.sessions(data).length-data.placements.length;showDialog('Timetable verification',`<p>${bad.length?bad.length+' conflict reports need attention.':'No clashes found in placed cards.'} ${pending} cards remain unplaced.</p>${bad.length?'<ul class="conflict-list">'+bad.slice(0,40).map(x=>'<li>'+escape(data.school.days[x.placement.day])+' · Period '+(x.placement.period+1)+' · '+escape(name('classes',C.lessonFor(data,x.placement).classId))+': '+escape(x.message)+'</li>').join('')+'</ul>':''}<div class="form-actions"><button class="btn" data-close>Close</button></div>`);},
    'tray-previous':()=>{state.trayPage=Math.max(0,state.trayPage-1);render();},
    'tray-next':()=>{state.trayPage++;render();},
    save:saveProject,
    'save-to-existing':saveToExistingFile,
    backup:saveProjectAs,
    csv:()=>{download(new Blob(['\ufeff'+C.csv(data)],{type:'text/csv;charset=utf-8'}),projectFilename('csv'));toast('Timetable CSV downloaded.');},
    import:openProject,
    'new-school':()=>{if(fileBusy||!confirm('Replace the current project with an empty school? Download a backup first if you need it.'))return;setProjectFile();data=C.demo();data.demo=false;data.school.name='My School';['teachers','classes','subjects','rooms','lessons','placements'].forEach(k=>data[k]=[]);state.page='settings';state.mode='classes';state.entityId='all';state.overviewClassId=null;resetTrayView();bootNotice='';commit('Your new school workspace is ready.');},
    'save-sample':saveAsSample,
    'load-demo':()=>{
      if(fileBusy||!confirm('Replace the current project with the sample? Download a backup first if you need it.'))return;
      setProjectFile();
      data=C.assignTeacherColors(readSavedSample()||C.clone(window.TTExample||C.demo()));
      state.page=data.classes.length?'timetable':'subjects';
      state.mode='classes';state.entityId='all';state.overviewClassId=null;resetTrayView();state.search='';
      bootNotice='';commit('Sample project loaded.');
    }
  };
  document.addEventListener('click',event=>{
    const b=event.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-close'))return closeDialog();
    if(b.hasAttribute('data-remove-break')){b.closest('.break-editor').remove();$('#no-breaks').hidden=!!document.querySelector('#school-breaks .break-editor');return;}
    if(b.dataset.page){state.page=b.dataset.page;state.classSetupId=null;state.search='';state.selectedCard=null;render();return;}
    if(b.dataset.classSetup){state.classSetupId=b.dataset.classSetup;render();return;}
    if(b.dataset.classLessonEdit){const lesson=data.lessons.find(l=>l.id===b.dataset.classLessonEdit&&l.classId===state.classSetupId);if(lesson)entityEditor('lessons',lesson.id,lesson.classId);return;}
    if(b.dataset.action)return actions[b.dataset.action]?.();
    if(b.dataset.mode){state.mode=b.dataset.mode;state.entityId='all';state.overviewClassId=null;state.selectedCard=null;state.trayPage=0;render();return;}
    if(b.dataset.overviewClass&&TTGrid.overview(state)){
      const classId=b.dataset.overviewClass;
      state.overviewClassId=state.trayScope==='view'&&state.overviewClassId===classId?null:classId;
      state.selectedCard=null;
      resetTrayView();
      render();
      const label=[...document.querySelectorAll('[data-overview-class]')].find(button=>button.dataset.overviewClass===classId);
      label?.focus({preventScroll:true});
      return;
    }
    if(b.dataset.trayScope){state.trayScope=b.dataset.trayScope;state.trayPage=0;render();return;}
    if(b.dataset.dropSlot){const [day,period]=b.dataset.dropSlot.split(':').map(Number);moveSelected(day,period,b.dataset.targetClass);return;}
    if(b.dataset.card){selectCard({lessonId:b.dataset.card,occurrence:+b.dataset.occurrence});return;}
    if(b.dataset.moveRecord){moveRecord(b.dataset.moveRecord,Number(b.dataset.step));return;}
    if(b.dataset.edit){entityEditor(state.page,b.dataset.edit);return;}
    if(b.dataset.placement){placementEditor({lessonId:b.dataset.placement,occurrence:+b.dataset.occurrence});return;}
    if(b.dataset.queue){placementEditor({lessonId:b.dataset.queue,occurrence:+b.dataset.occurrence});return;}
    if(b.dataset.slot){const [day,period]=b.dataset.slot.split(':').map(Number);slotChooser(day,period,b.dataset.targetClass,b.dataset.targetBatch);return;}
    if(b.dataset.pick){const q={lessonId:b.dataset.pick,occurrence:+b.dataset.occurrence},slot={day:+b.dataset.day,period:+b.dataset.period};closeDialog();placementEditor(q,slot);return;}
    if(b.dataset.availability){const item=editContext.item,k=b.dataset.availability;item.unavailable=item.unavailable.includes(k)?item.unavailable.filter(x=>x!==k):[...item.unavailable,k];b.classList.toggle('blocked',item.unavailable.includes(k));b.setAttribute('aria-pressed',item.unavailable.includes(k));b.textContent=item.unavailable.includes(k)?'×':'✓';return;}
    if(b.hasAttribute('data-delete')){
      const {kind,item}=editContext;
      if(kind==='rooms'&&data.classes.some(c=>c.classroom?.roomId===item.id)){$('#edit-error').textContent='Change the classroom assignment before deleting this room.';return;}
      if(kind!=='lessons'&&data.lessons.some(l=>C.lessonMatches(l,kind,item.id))){$('#edit-error').textContent='This '+singular[kind]+' is used by lessons. Edit or delete those lesson requirements first.';return;}
      if(!confirm('Delete this '+singular[kind]+'?'+(kind==='lessons'?' Its scheduled sessions will also be removed.':'')))return;
      data[kind]=data[kind].filter(x=>x.id!==item.id);if(kind==='lessons')data.placements=data.placements.filter(p=>p.lessonId!==item.id);closeDialog();commit('Entry deleted.');return;
    }
    if(b.hasAttribute('data-unplace')){const {q}=editContext;try{const placements=C.unplaceCard(data,q);closeDialog();applySchedule(placements,'Lesson returned to the unplaced tray.');}catch(e){$('#placement-errors').textContent=e.message;}}
  });
  document.addEventListener('change',event=>{
    if(event.target.id==='entity-select'){
      state.entityId=event.target.value;
      state.overviewClassId=null;
      state.selectedCard=null;
      state.trayPage=0;
      if(state.mode==='classes'&&state.entityId!=='all')resetTrayView();
      render();
      if(TTGrid.overview(state)&&$('.schedule-scroll')?.clientWidth)setWorkspaceZoom('fit');
    }else if(event.target.id==='workspace-zoom')setWorkspaceZoom(event.target.value);
    else if(event.target.id==='interface-theme-select')changeTheme(event.target.value);
  });
  document.addEventListener('input',event=>{if(event.target.id==='search'||event.target.id==='tray-search'){const input=event.target,start=input.selectionStart,selector='#'+input.id;if(input.id==='search')state.search=input.value;else{state.traySearch=input.value;state.trayPage=0;}render();$(selector).focus();$(selector).setSelectionRange(start,start);}});
  document.addEventListener('dblclick',event=>{const card=event.target.closest('[data-card]');if(card)placementEditor({lessonId:card.dataset.card,occurrence:+card.dataset.occurrence});});
  document.addEventListener('keydown',event=>{if(event.target.matches?.('input,textarea,select,[contenteditable="true"]')||$('#editor').open)return;if(event.key==='Escape'&&state.selectedCard){state.selectedCard=null;state.slotMessage='Selection cleared.';render();}if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){event.preventDefault();actions[event.shiftKey?'redo':'undo']();}});
  document.addEventListener('dragstart',event=>{const card=event.target.closest('[data-card]');if(!card)return;const q={lessonId:card.dataset.card,occurrence:+card.dataset.occurrence};state.dragCard=q;selectCard(q,false);event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('application/x-tt-card',JSON.stringify(q));paintDragHints();});
  document.addEventListener('dragover',event=>{if(!state.dragCard)return;const target=event.target.closest('[data-cell],[data-tray-drop]');if(!target)return;event.preventDefault();let valid=true;if(target.dataset.cell){const [day,period]=target.dataset.cell.split(':').map(Number);valid=(!target.dataset.classId||target.dataset.classId===C.cardFor(data,state.dragCard).lesson.classId)&&C.cardSlots(data,state.dragCard).find(s=>s.day===day&&s.period===period)?.available;}else valid=!C.cardFor(data,state.dragCard).placement?.locked;event.dataTransfer.dropEffect=valid?'move':'none';});
  document.addEventListener('drop',event=>{if(!state.dragCard)return;const target=event.target.closest('[data-cell],[data-tray-drop]');if(!target)return;event.preventDefault();state.selectedCard={...state.dragCard};state.dragCard=null;if(target.dataset.cell){const [day,period]=target.dataset.cell.split(':').map(Number);moveSelected(day,period,target.dataset.classId);}else returnSelected();});
  document.addEventListener('dragend',()=>{if(!state.selectedCard&&!state.dragCard)return;state.dragCard=null;render();});
  const editorDialog=$('#editor');
  let pressedEditorBackdrop=false;
  function onEditorBackdrop(event){
    if(event.target!==editorDialog)return false;
    const {left,right,top,bottom}=editorDialog.getBoundingClientRect();
    return event.clientX<left||event.clientX>right||event.clientY<top||event.clientY>bottom;
  }
  editorDialog.addEventListener('cancel',event=>{if(state.busy)event.preventDefault();else editContext=null;});
  editorDialog.addEventListener('pointerdown',event=>{
    pressedEditorBackdrop=event.isPrimary&&event.button===0&&onEditorBackdrop(event);
  });
  editorDialog.addEventListener('pointercancel',()=>{pressedEditorBackdrop=false;});
  editorDialog.addEventListener('click',event=>{
    const close=pressedEditorBackdrop&&onEditorBackdrop(event);
    pressedEditorBackdrop=false;
    if(close)closeDialog();
  });
  $('#import-file').addEventListener('change',async event=>{
    const file=event.target.files[0];event.target.value='';
    if(!file||fileBusy)return;
    fileBusy=true;
    try{await importProjectFile(file);}
    catch(error){toast(`Could not open the project. ${error.message}`);}
    finally{fileBusy=false;}
  });
  if(projectFileLink){
    const link=projectFileLink;
    restoringProjectFile=projectFileStore(link.id).then(handle=>{
      if(projectFileLink===link&&handle?.name===link.name&&typeof handle.createWritable==='function')projectFile=handle;
    }).catch(()=>{});
  }
  render();
})();
