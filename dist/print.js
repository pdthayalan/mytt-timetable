(() => {
  'use strict';
  const C=TTCore;
  const storageKey='tt-print-templates-v1';
  const storageVersion=5;
  const preset={
    name:'SSMIET TT Format', paper:'a4', orientation:'landscape', margin:8,
    header:'ssmiet', headerText:'', headerNote:'', headerWidth:70,
    department:'DEPARTMENT OF MECHANICAL ENGINEERING', title:'Time Table',
    academicYear:'2026-27', semester:'Even Semester', yearSemester:'', effective:'',
    subjectLabel:'short', showTimes:true, showBreaks:true, showFaculty:false, showRoom:false,
    showBatch:true, showLegend:true, periodAsHour:true, showMetadata:true, fitPage:true, color:false, fontSize:10, gridLine:1,
    signatures:'Time Table I/C\nClass In-Charge\nHOD/Mech\nPRINCIPAL'
  };
  const defaultTemplate={
    ...preset,name:'Default',header:'none',department:'',title:'Timetable',
    academicYear:'',effective:'',showMetadata:false,showLegend:false,periodAsHour:false,signatures:''
  };
  const paperSizes={a4:[297,210],letter:[279.4,215.9],a3:[420,297]};
  const allowed={
    paper:['a4','letter','a3'],orientation:['landscape','portrait'],
    header:['ssmiet','text','none'],subjectLabel:['short','full']
  };
  const ranges={margin:[5,25],headerWidth:[40,100],fontSize:[7,16],gridLine:[0.5,2]};
  const modes={classes:'Classes',teachers:'Teachers',rooms:'Rooms'};
  const semesters=[['Odd Semester','Odd'],['Even Semester','Even']];
  const romanNumerals=['I','II','III','IV','V','VI','VII','VIII'];
  const classYears=romanNumerals.slice(0,4);
  const sharedYears=[['','Auto from class name'],...classYears.map(year=>[year,'Year '+year+' when missing'])];
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function normalize(input={}){
    const template={...preset};
    for(const [key,fallback] of Object.entries(preset)){
      const value=input?.[key];
      if(key==='semester'){
        if(typeof value==='string'&&/^odd(?:\s+semester)?$/i.test(value.trim()))template.semester='Odd Semester';
      }else if(allowed[key]){
        if(allowed[key].includes(value))template[key]=value;
      }else if(ranges[key]){
        const [min,max]=ranges[key];
        if(value!==''&&value!=null&&Number.isFinite(Number(value)))template[key]=Math.max(min,Math.min(max,Number(value)));
      }else if(typeof value===typeof fallback){
        template[key]=typeof value==='string'?value.trim().slice(0,600):value;
      }
    }
    template.name=template.name.slice(0,80)||preset.name;
    if(typeof input?.periodAsHour!=='boolean')template.periodAsHour=template.name===preset.name;
    return template;
  }

  function formatName(base,templates){
    const occupied=new Set(templates.map(template=>template.name.toLowerCase()));
    let name=base.slice(0,80);
    for(let count=2;occupied.has(name.toLowerCase());count++){
      const suffix=` (${count})`;
      name=base.slice(0,80-suffix.length)+suffix;
    }
    return name;
  }

  function readTemplates(){
    try{
      const saved=JSON.parse(localStorage.getItem(storageKey)||'{}');
      const templates=Array.isArray(saved?.templates)?saved.templates.slice(0,40).map(normalize):[];
      let last=typeof saved?.last==='string'?saved.last:preset.name;
      for(const item of templates){
        if(item.name.toLowerCase()!==defaultTemplate.name.toLowerCase())continue;
        const renamed=formatName('Default (custom)',templates);
        if(last===item.name)last=renamed;
        item.name=renamed;
      }
      const schoolTemplate=templates.find(template=>template.name===preset.name);
      if(schoolTemplate&&saved?.version===undefined&&schoolTemplate.header===preset.header&&schoolTemplate.headerWidth===100){
        schoolTemplate.headerWidth=preset.headerWidth;
      }
      if(schoolTemplate&&(saved?.version??1)<3){
        schoolTemplate.academicYear||=preset.academicYear;
      }
      if(schoolTemplate&&(saved?.version??1)<4&&schoolTemplate.yearSemester==='II & III')schoolTemplate.yearSemester='';
      if(schoolTemplate&&(saved?.version??1)<5&&schoolTemplate.effective==='15.07.2026')schoolTemplate.effective='';
      return {last,templates};
    }catch{return {last:preset.name,templates:[]};}
  }

  function pageSize(template){
    const [width,height]=paperSizes[template.paper];
    return template.orientation==='landscape'?[width,height]:[height,width];
  }

  function layoutPage(sheet,template){
    if(!sheet.offsetHeight)return;
    const grid=sheet.querySelector('.ttp-grid--ssmiet');
    if(grid){
      const rowHeight=Math.ceil(Math.max(...Array.from(grid.tBodies[0].rows,row=>Number.parseFloat(getComputedStyle(row).height))));
      grid.style.setProperty('--ttp-day-height',`${rowHeight}px`);
    }
    if(!template.fitPage)return;
    const available=(pageSize(template)[1]-2*template.margin)*96/25.4-3;
    const scale=Math.min(1,available/sheet.offsetHeight);
    sheet.style.setProperty('--ttp-fit',String(scale));
  }

  function encodeTemplate(template){
    return JSON.stringify({format:'TT Print Template',version:1,template:normalize(template)},null,2)+'\n';
  }

  function decodeTemplate(content){
    const file=JSON.parse(content.replace(/^\uFEFF/,''));
    if(file?.format!=='TT Print Template'||file.version!==1||typeof file.template?.name!=='string'||!file.template.name.trim()){
      throw new Error('Choose a my TT print template file.');
    }
    return normalize(file.template);
  }

  function grid(school,placed,t,facultyName,ssmiet,showClass){
    const pauses=t.showBreaks?C.breaksFor(school):[];
    const pauseAt=new Map(pauses.map(pause=>[pause.after,pause]));
    const periods=Array.from({length:school.periods},(_,period)=>C.periodTime(school,period,school.timeFormat));
    const times=(start,end)=>t.showTimes?`<small>${esc(start)} – ${esc(end)}</small>`:'';
    const headings=periods.map(({start,end},period)=>{
      const pause=pauseAt.get(period);
      const pauseTitle=pause?`<th scope="col" class="ttp-break">${t.showTimes?times(periods[period-1].end,start):esc(pause.name)}</th>`:'';
      return `${pauseTitle}<th scope="col">${period+1}${times(start,end)}</th>`;
    }).join('');
    const cell=item=>{
      const subject=t.subjectLabel==='short'?(item.subject.shortName?.trim()||item.subject.name):item.subject.name;
      const extras=[
        showClass?item.classInfo?.name:'',
        t.showBatch?item.lesson.batch:'',
        t.showFaculty?item.teachers.map(teacher=>facultyName(teacher,true)).join(' / '):'',
        t.showRoom?item.room?.name:''
      ].filter(Boolean);
      const shade=t.color&&/^#[0-9a-f]{6}$/i.test(item.subject.color)?` style="background:${item.subject.color}"`:'';
      return `<div class="ttp-lesson"${shade}>${esc(subject)}${extras.length?`<small>${esc(extras.join(' · '))}</small>`:''}</div>`;
    };
    const rows=school.days.map((day,index)=>{
      const occupied=periods.map((_,period)=>placed.filter(p=>p.day===index&&p.period<=period&&p.period+p.lesson.duration>period));
      let cells='';
      for(let period=0;period<school.periods;){
        if(index===0&&pauseAt.has(period))cells+=`<td rowspan="${school.days.length}" class="ttp-break"><span>${esc(pauseAt.get(period).name)}</span></td>`;
        const entries=occupied[period];
        const stacked=ssmiet&&entries.length>1;
        let length=1;
        if(entries.length===1||stacked){
          while(period+length<school.periods&&!pauseAt.has(period+length)){
            const next=occupied[period+length];
            if(next.length!==entries.length||!entries.every((entry,index)=>entry===next[index]))break;
            length++;
          }
        }
        const stack=stacked?` class="ttp-lesson-stack" style="--ttp-stack-size:${entries.length}"`:'';
        cells+=`<td${length>1?` colspan="${length}"`:''}${stack}>${entries.map(cell).join('')}</td>`;
        period+=length;
      }
      return `<tr><th scope="row">${esc(day)}</th>${cells}</tr>`;
    }).join('');
    const columns=periods.map((_,period)=>`${pauseAt.has(period)?'<col class="ttp-break-col">':''}<col>`).join('');
    return `<table class="ttp-grid${ssmiet?' ttp-grid--ssmiet':''}" aria-label="Weekly timetable"><colgroup><col class="ttp-day-col">${columns}</colgroup><thead><tr><th scope="col">Day / Hour</th>${headings}</tr></thead><tbody>${rows}</tbody></table>`;
  }

  function courseCode(subject){
    const shortName=subject.shortName?.trim()||'';
    return shortName.match(/^([A-Z0-9]+)[_\s]/i)?.[1]||shortName||'—';
  }

  function legend(lessons,periodAsHour,facultyName,ssmiet){
    const courses=new Map();
    for(const item of lessons){
      const teacherIds=item.teachers.map(teacher=>teacher.id).sort();
      const batch=item.lesson.batch||'';
      const key=JSON.stringify([item.subject.id,ssmiet?Boolean(batch):batch,teacherIds]);
      if(!courses.has(key)){
        const names=item.teachers.map(teacher=>facultyName(teacher)).sort();
        courses.set(key,{code:courseCode(item.subject),title:item.subject.name,batches:new Set(),faculty:names.join(' / '),periods:0});
      }
      const course=courses.get(key);
      if(batch)course.batches.add(batch);
      course.periods+=item.lesson.count*item.lesson.duration;
    }
    const values=[...courses.values()];
    const activity=/\b(lab(?:orator(?:y|ies))?|practical|library|mentoring|physical education|seminar|workshop)\b/i;
    const groups=[values.filter(row=>!activity.test(row.title)),values.filter(row=>activity.test(row.title))];
    const units=periodAsHour?'hours':'periods';
    const columns=`<th scope="col">Course Code</th><th scope="col">Course Title</th><th scope="col">Faculty</th><th scope="col">${periodAsHour?'Hours':'Periods'}/week</th>`;
    const rowCells=row=>{
      if(!row)return '<td></td><td></td><td></td><td></td>';
      const showBatches=row.batches.size>0&&!(ssmiet&&row.faculty&&row.batches.size>1);
      const batchLabel=showBatches?`<small>${esc([...row.batches].join(', '))}</small>`:'';
      return `<td>${esc(row.code)}</td><td>${esc(row.title)}${batchLabel}</td><td>${esc(row.faculty)}</td><td>${row.periods}</td>`;
    };
    const rows=Array.from({length:Math.max(1,...groups.map(group=>group.length))},(_,index)=>`<tr>${rowCells(groups[0][index])}${rowCells(groups[1][index])}</tr>`).join('');
    const sum=rows=>rows.reduce((total,row)=>total+row.periods,0);
    return `<h3 class="ttp-courses-title">Details of Courses and Faculty</h3><table class="ttp-legend" aria-label="Details of courses and faculty"><colgroup>${'<col class="ttp-code"><col class="ttp-course"><col class="ttp-faculty"><col class="ttp-hours">'.repeat(2)}</colgroup><thead><tr>${columns}${columns}</tr></thead><tbody>${rows}<tr class="ttp-total"><th colspan="3" scope="row">Cumulative ${units}</th><td>${sum(groups[0])}</td><th colspan="3" scope="row">Cumulative ${units}</th><td>${sum(groups[1])}</td></tr><tr class="ttp-total"><th colspan="7" scope="row">Total lesson ${units}/week</th><td>${sum(values)}</td></tr></tbody></table>`;
  }

  function resourceLegend(placements,school,classes,mode,periodAsHour,facultyName){
    const roomView=mode==='rooms';
    const classNames=new Map(classes.map(item=>[item.id,item.name]));
    const minutesByPeriod=Array.from({length:school.periods},(_,period)=>periodAsHour?60:C.periodMinutes(school,period));
    const courses=new Map();
    const occupied=new Set();
    for(const {lesson,subject,teachers,room,day,period} of placements){
      const resource=roomView?teachers.map(teacher=>teacher.id).sort():lesson.roomId;
      const key=JSON.stringify([subject.id,lesson.classId,resource]);
      if(!courses.has(key))courses.set(key,{
        code:courseCode(subject),course:subject.name,className:classNames.get(lesson.classId),
        detail:roomView?teachers.map(teacher=>facultyName(teacher)).sort().join(' / '):room?.name||'—',minutes:0
      });
      const row=courses.get(key);
      for(let slot=period;slot<period+lesson.duration;slot++){
        row.minutes+=minutesByPeriod[slot];
        if(roomView)occupied.add(day*school.periods+slot);
      }
    }
    const hours=minutes=>{
      if(periodAsHour)return String(minutes/60);
      const whole=Math.floor(minutes/60),remainder=minutes%60;
      return remainder?`${whole} h ${remainder} min`:`${whole} h`;
    };
    const values=[...courses.values()];
    const rows=values.map(({code,course,className,detail,minutes})=>{
      const leadingCells=roomView?[className,code,course]:[code,course,className];
      return `<tr>${[...leadingCells,detail,hours(minutes)].map(value=>`<td>${esc(value)}</td>`).join('')}</tr>`;
    }).join('');
    const total=roomView
      ?[...occupied].reduce((sum,slot)=>sum+minutesByPeriod[slot%school.periods],0)
      :values.reduce((sum,row)=>sum+row.minutes,0);
    const leadingColumns=roomView?['Class','Course Code','Course']:['Course Code','Course','Class'];
    const columns=[...leadingColumns,roomView?'Faculty':'Hall No.','Total Hours'].map(title=>`<th scope="col">${title}</th>`).join('');
    const courseWidths='<col class="ttp-resource-code"><col class="ttp-resource-course">';
    const columnWidths=roomView?'<col>'+courseWidths:courseWidths+'<col>';
    const title=roomView?'Room Utilization':'Scheduled Teaching Hours';
    const totalLabel=roomView?'Total room utilization hours':'Total scheduled hours';
    return `<h3 class="ttp-courses-title">${title}</h3><table class="ttp-legend ${roomView?'ttp-room-legend':'ttp-teacher-legend'}" aria-label="${title}"><colgroup>${columnWidths}<col><col></colgroup><thead><tr>${columns}</tr></thead><tbody>${rows||'<tr><td colspan="5">No lessons scheduled</td></tr>'}</tbody><tfoot><tr class="ttp-total"><th scope="row" colspan="4">${totalLabel}</th><td>${hours(total)}</td></tr></tfoot></table>`;
  }

  function classYearSemester(className,semester,sharedYear){
    const namedYear=/^(?:year[\s-]+)?(iv|iii|ii|i|1(?:st)?|2(?:nd)?|3(?:rd)?|4(?:th)?)(?=$|[\s_/.()-])/i.exec(className?.trim())?.[1];
    const token=namedYear?.toUpperCase()||sharedYear;
    if(!token)return '';
    const year=Number.parseInt(token,10)||romanNumerals.indexOf(token)+1;
    const semesterIndex=(year-1)*2+(semester==='Even Semester'?1:0);
    return `${romanNumerals[year-1]}/${romanNumerals[semesterIndex]}`;
  }

  function report(data,mode,entity,t,{grouped=false,sharedYear=''}={}){
    const school=data.school;
    const subjects=new Map(data.subjects.map(item=>[item.id,item]));
    const faculty=new Map(data.teachers.map(item=>[item.id,item]));
    const rooms=new Map(data.rooms.map(item=>[item.id,item]));
    const classes=new Map(data.classes.map(item=>[item.id,item]));
    const lessons=data.lessons.filter(lesson=>entity&&C.lessonMatches(lesson,mode,entity.id)).map(lesson=>({
      lesson,subject:subjects.get(lesson.subjectId),teachers:C.teachersFor(lesson).map(id=>faculty.get(id)),room:rooms.get(lesson.roomId),classInfo:classes.get(lesson.classId)
    }));
    const byLesson=new Map(lessons.map(item=>[item.lesson.id,item]));
    const placements=data.placements.filter(item=>byLesson.has(item.lessonId)).map(item=>({...item,...byLesson.get(item.lessonId)}));
    const roomView=mode==='rooms';
    const firstClass=placements[0]?.classInfo;
    const dedicatedHomeRoom=roomView&&!entity?.shared&&firstClass?.classroom?.type==='home'
      &&firstClass.classroom.roomId===entity?.id&&placements.every(item=>item.classInfo===firstClass);
    const showClass=roomView&&!dedicatedHomeRoom;
    const heading=t.header==='ssmiet'
      ?`<img class="ttp-banner" src="ssmiet-print-header.png" alt="SSM Institute of Engineering and Technology (Autonomous), Dindigul" style="width:${t.headerWidth}%">`
      :t.header==='text'?`<div class="ttp-text-header"><strong>${esc(t.headerText||school.name)}</strong><div>${esc(t.headerNote)}</div></div>`:'';
    const year=`${t.academicYear||school.year} [${t.semester}]`;
    const classView=mode==='classes';
    const classTerm=classView?(classYearSemester(entity?.name,t.semester,sharedYear)||t.yearSemester):'';
    const ssmiet=t.name===preset.name;
    const facultyName=(teacher,short=false)=>{
      if(!teacher)return '';
      const name=short?(teacher.shortName?.trim()||teacher.name):teacher.name;
      const designation=ssmiet?teacher.designation?.trim():'';
      return designation?`${name} (${designation})`:name;
    };
    const entityLabel=mode==='teachers'?facultyName(entity):entity?.name;
    const teacherLabel=ssmiet?'Faculty':'Teacher';
    const labels=[
      ['Academic Year',year],
      classView?['Year & Sem',classTerm||entity?.name]:[mode==='teachers'?teacherLabel:'Room',entityLabel],
      ...(classView?[['Hall No.',rooms.get(entity?.classroom?.roomId)?.name]]:[]),['w.e.f.',t.effective,ssmiet?'':'—']
    ];
    const meta=labels.map(([label,value,blank='—'])=>`<span><strong>${esc(label)}:</strong> ${esc(value||blank)}</span>`).join('');
    const title=t.title&&entity&&(!t.showMetadata||(grouped&&classTerm))?`${t.title} · ${entityLabel}`:t.title;
    const details=t.showMetadata?`<div class="ttp-meta${classView?'':' ttp-meta--resource'}">${meta}</div>`:'';
    const simple=!t.showMetadata&&t.header==='none'&&!t.color;
    const signers=t.signatures.split(/\r?\n/).map(name=>name.trim()).filter(Boolean).slice(0,6);
    const courseTable=t.showLegend?(classView?legend(lessons,t.periodAsHour,facultyName,ssmiet):resourceLegend(placements,school,data.classes,mode,t.periodAsHour,facultyName)):'';
    const signatures=signers.length?`<footer class="ttp-signatures${ssmiet?' ttp-signatures--unlined':''}">${signers.map(name=>`<div>${esc(name)}</div>`).join('')}</footer>`:'';
    return `<article class="ttp-page${simple?' ttp-simple':''}"><header class="ttp-heading">${heading}${t.department?`<div class="ttp-department">${esc(t.department)}</div>`:''}${title?`<h2>${esc(title)}</h2>`:''}${details}</header>${grid(school,placements,t,facultyName,ssmiet,showClass)}${courseTable}${signatures}</article>`;
  }

  function workspaceSelection(data,workspace){
    const mode=modes[workspace.mode]?workspace.mode:'classes';
    const id=data[mode].some(item=>item.id===workspace.entityId)?workspace.entityId:'all';
    return {mode,id};
  }

  function entitiesFor(data,mode,id){
    return id==='all'?data[mode]:data[mode].filter(item=>item.id===id);
  }

  function pageStyle(t){
    const [width,height]=pageSize(t);
    return `--ttp-width:${width}mm;--ttp-height:${height}mm;--ttp-margin:${t.margin}mm;--ttp-font:${t.fontSize}pt;--ttp-line:${t.gridLine}px`;
  }

  async function printSheets(data,mode,entities,template,sharedYear=''){
    if(!entities.length)throw new Error('No '+mode+' to print.');
    const output=document.querySelector('#tt-print-output');
    if(output.hasChildNodes())return;
    const style=document.querySelector('#tt-print-page-style');
    const cleanup=()=>{document.body.classList.remove('tt-printing');output.classList.remove('ttp-measuring');output.replaceChildren();style.textContent='';};
    const options={grouped:entities.length>1,sharedYear};
    output.innerHTML=`<div style="${pageStyle(template)}">${entities.map(entity=>report(data,mode,entity,template,options)).join('')}</div>`;
    try{
      output.classList.add('ttp-measuring');
      await Promise.allSettled([...output.querySelectorAll('img')].map(image=>image.decode()));
      for(const sheet of output.querySelectorAll('.ttp-page'))layoutPage(sheet,template);
      output.classList.remove('ttp-measuring');
      style.textContent=`@page { size: ${template.paper.toUpperCase()} ${template.orientation}; margin: ${template.margin}mm; }`;
      document.body.classList.add('tt-printing');
      window.addEventListener('afterprint',cleanup,{once:true});
      window.print();
    }catch{
      window.removeEventListener('afterprint',cleanup);
      cleanup();
      throw new Error('Could not open the print dialog.');
    }
  }

  function printDefault(data,workspace){
    const {mode,id}=workspaceSelection(data,workspace);
    return printSheets(data,mode,entitiesFor(data,mode,id),defaultTemplate);
  }

  function open(data,workspace){
    const dialog=document.querySelector('#tt-print-preview');
    if(dialog.open)return;
    let {last,templates}=readTemplates();
    const templateList=()=>[defaultTemplate,templates.find(item=>item.name===preset.name)||preset,...templates.filter(item=>item.name!==preset.name)];
    let t={...(templateList().find(item=>item.name===last)||preset)};
    let {mode,id}=workspaceSelection(data,workspace);
    let creating=false;
    let page=0;
    let sharedYear='';
    const $=selector=>dialog.querySelector(selector);
    const choices=(entries,value)=>entries.map(([option,label])=>`<option value="${esc(option)}"${option===value?' selected':''}>${esc(label)}</option>`).join('');
    const text=(key,label,placeholder='')=>`<label>${label}<input name="${key}" maxlength="${key==='name'?80:600}" value="${esc(t[key])}" placeholder="${esc(placeholder)}"></label>`;
    const select=(key,label,entries)=>`<label>${label}<select name="${key}">${choices(entries,t[key])}</select></label>`;
    const number=(key,label,step=1)=>`<label>${label}<input name="${key}" type="number" min="${ranges[key][0]}" max="${ranges[key][1]}" step="${step}" value="${t[key]}"></label>`;
    const toggle=(key,label)=>`<label class="ttp-check"><input type="checkbox" name="${key}"${t[key]?' checked':''}> ${label}</label>`;

    dialog.innerHTML=`<div class="ttp-toolbar"><h2 id="tt-print-title">Print preview</h2><div class="ttp-actions"><button class="btn primary" id="ttp-print" type="button">Print / Save PDF</button><button class="btn" id="ttp-close" type="button">Close</button></div></div>
      <div class="ttp-layout"><aside class="ttp-options">
        <section class="ttp-selection"><label>Print template<select id="ttp-template"></select></label>
        <label>Timetable view<select id="ttp-mode">${choices(Object.entries(modes),mode)}</select></label>
        <label>Timetable to print<select id="ttp-entity"></select></label>
        <div class="ttp-actions"><button class="btn" id="ttp-create" type="button">Create template</button><button class="btn" id="ttp-export" type="button">Download template</button><button class="btn" id="ttp-import" type="button">Open template</button></div>
        <input id="ttp-file" type="file" accept=".json,application/json" hidden></section>
        <form id="ttp-form"></form><p id="ttp-status" role="status"></p>
      </aside><section class="ttp-display" aria-label="Print preview"><div class="ttp-navigation">
        <button class="btn" id="ttp-prev" type="button">Previous</button><span id="ttp-position" aria-live="polite"></span><button class="btn" id="ttp-next" type="button">Next</button>
        </div><div class="ttp-scroll"><div id="ttp-sheet"></div></div></section></div>`;
    const form=$('#ttp-form');
    const byScope=()=>entitiesFor(data,mode,id);
    function updateEntity(){
      $('#ttp-entity').innerHTML=choices([['all','All '+mode],...data[mode].map(item=>[item.id,item.name])],id);
    }
    function updateList(){
      const entries=templateList().map(item=>[item.name,item.name]);
      if(creating)entries.push(['','New template']);
      $('#ttp-template').innerHTML=choices(entries,creating?'':last);
    }
    function edit(){
      form.hidden=t.name===defaultTemplate.name&&!creating;
      form.innerHTML=`<div class="ttp-save">${text('name','Template name')}<button class="btn" type="submit">Save template</button></div>
        <details open><summary>Page setup</summary><div class="ttp-fields">
        ${select('paper','Paper size',[['a4','A4'],['letter','Letter'],['a3','A3']])}
        ${select('orientation','Orientation',[['landscape','Landscape'],['portrait','Portrait']])}
        ${number('margin','Margin (mm)')}${number('fontSize','Text size (pt)')}${number('gridLine','Grid line (px)',0.5)}
        ${toggle('fitPage','Fit to one page')}
        </div></details>
        <details><summary>Header and semester</summary><div class="ttp-fields">
        ${toggle('showMetadata','Timetable header details')}
        ${select('header','Header style',[['ssmiet','SSMIET banner'],['text','Text header'],['none','No banner']])}
        ${number('headerWidth','Banner width (%)')}${text('headerText','Custom header',data.school.name)}${text('headerNote','Header subtitle')}
        ${text('department','Department')}${text('title','Report title')}${text('academicYear','Academic year',data.school.year)}
        ${select('semester','Semester',semesters)}
        <label>Shared class year<select name="sharedYear">${choices(sharedYears,sharedYear)}</select></label>
        ${text('yearSemester','Year & semester fallback','When auto cannot read the year')}
        ${text('effective','Effective date','DD.MM.YYYY')}
        </div></details>
        <details><summary>Timetable and signatures</summary><div class="ttp-fields">
        ${select('subjectLabel','Subject display',[['short','Short name'],['full','Full name']])}
        ${toggle('showTimes','Period times')}${toggle('showBreaks','Breaks')}${toggle('showFaculty','Faculty on cards')}
        ${toggle('showRoom','Rooms on cards')}${toggle('showBatch','Batches on cards')}${toggle('color','Subject colors')}
        ${toggle('showLegend','Course details table')}
        ${toggle('periodAsHour','Count each period as one hour')}
        <label class="ttp-wide">Signatures (one per line)<textarea name="signatures" rows="4" maxlength="600">${esc(t.signatures)}</textarea></label>
        </div></details>`;
    }
    function refresh(){
      const entities=byScope();
      page=Math.max(0,Math.min(page,entities.length-1));
      const entity=entities[page];
      $('#ttp-sheet').innerHTML=`<div class="ttp-paper" style="${pageStyle(t)}">${report(data,mode,entity,t,{grouped:entities.length>1,sharedYear})}</div>`;
      $('#ttp-position').textContent=entity?`${entity.name} · ${page+1} of ${entities.length}`:'No '+mode+' to print';
      $('#ttp-prev').disabled=page===0;
      $('#ttp-next').disabled=page>=entities.length-1;
      $('#ttp-print').disabled=!entities.length;
      resize();
      layoutPage($('#ttp-sheet .ttp-page'),t);
    }
    function resize(){
      const scroll=$('.ttp-scroll');
      const sheet=$('#ttp-sheet');
      const [width]=pageSize(t);
      if(scroll.clientWidth)sheet.style.zoom=Math.min(1,Math.max(0.28,(scroll.clientWidth-32)/(width*96/25.4)));
    }
    function readForm(){
      const values=new FormData(form);
      const draft=Object.fromEntries(values);
      sharedYear=classYears.includes(draft.sharedYear)?draft.sharedYear:'';
      for(const [key,value] of Object.entries(preset))if(typeof value==='boolean')draft[key]=values.has(key);
      return normalize(draft);
    }
    form.addEventListener('input',()=>{
      t=readForm();
      $('#ttp-status').textContent='';
      refresh();
    });
    form.addEventListener('submit',event=>{
      event.preventDefault();
      t=readForm();
      const stored=readTemplates().templates;
      const name=t.name.toLowerCase();
      const exists=name===preset.name.toLowerCase()||stored.some(item=>item.name.toLowerCase()===name);
      if(name===defaultTemplate.name.toLowerCase()||(creating&&exists)){
        $('#ttp-status').textContent='Choose a new name for your template.';
        return;
      }
      const saved=stored.filter(item=>item.name!==t.name);
      if(saved.length>=40){$('#ttp-status').textContent='Save under an existing template name to update it.';return;}
      const next=[...saved,{...t}];
      try{
        localStorage.setItem(storageKey,JSON.stringify({version:storageVersion,last:t.name,templates:next}));
        templates=next;last=t.name;creating=false;updateList();
        $('#ttp-status').textContent=`Saved “${t.name}”.`;
      }catch{$('#ttp-status').textContent='Browser storage is unavailable. The preview is ready to print.';}
    });
    $('#ttp-template').addEventListener('change',event=>{
      if(!event.target.value)return;
      last=event.target.value;
      t={...templateList().find(item=>item.name===last)};
      creating=false;
      edit();refresh();
      updateList();
      $('#ttp-status').textContent='';
    });
    $('#ttp-create').addEventListener('click',()=>{
      t={...t,name:formatName(t.name+' copy',templateList())};
      creating=true;
      edit();updateList();refresh();
      const nameField=form.querySelector('[name="name"]');
      nameField.focus();
      nameField.select();
      $('#ttp-status').textContent='';
    });
    $('#ttp-export').addEventListener('click',()=>{
      const filename=t.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'-').replace(/[. ]+$/,'')||'Timetable';
      const url=URL.createObjectURL(new Blob([encodeTemplate(t)],{type:'application/json'}));
      const link=document.createElement('a');
      link.href=url;
      link.download=filename+'.json';
      dialog.append(link);
      link.click();
      link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
    $('#ttp-import').addEventListener('click',()=>$('#ttp-file').click());
    $('#ttp-file').addEventListener('change',async event=>{
      const file=event.target.files[0];
      event.target.value='';
      if(!file)return;
      try{
        if(file.size>32*1024)throw new Error('Print templates must be 32 KB or less.');
        t=decodeTemplate(await file.text());creating=false;edit();updateList();refresh();
        $('#ttp-status').textContent='Template opened. Choose Save template to keep it.';
      }catch{
        $('#ttp-status').textContent='Could not open that print template file.';
      }
    });
    $('#ttp-mode').addEventListener('change',event=>{mode=event.target.value;id='all';page=0;updateEntity();refresh();});
    $('#ttp-entity').addEventListener('change',event=>{id=event.target.value;page=0;refresh();});
    $('#ttp-prev').addEventListener('click',()=>{page--;refresh();});
    $('#ttp-next').addEventListener('click',()=>{page++;refresh();});
    $('#ttp-close').addEventListener('click',()=>dialog.close());
    $('#ttp-print').addEventListener('click',async()=>{
      try{await printSheets(data,mode,byScope(),t,sharedYear);}
      catch(error){$('#ttp-status').textContent=error.message;}
    });
    updateList();updateEntity();edit();refresh();
    dialog.showModal();resize();
    layoutPage($('#ttp-sheet .ttp-page'),t);
    window.addEventListener('resize',resize);
    dialog.addEventListener('close',()=>window.removeEventListener('resize',resize),{once:true});
  }

  window.TTPrint={open,printDefault,normalize,pageSize,report,encodeTemplate,decodeTemplate};
})();
