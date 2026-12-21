(function (root) {
  'use strict';
  const colors = ['#dcecfb', '#fbe6d4', '#e4def8', '#d8eee3', '#fae0e8', '#f5edc8', '#d8edf0', '#e7eaf0'];
  const teacherPalette=['#2563eb','#dc2626','#0f766e','#7c3aed','#b45309','#be185d',
    '#15803d','#0369a1','#c2410c','#4d7c0f','#a21caf','#4338ca',
    '#0e7490','#a16207','#9f1239','#047857','#6d28d9','#9a3412'];
  const isHexColor=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
  const clone = value => JSON.parse(JSON.stringify(value));
  function teacherColorAllocator(teachers){
    const used=new Set(teachers.map(teacher=>teacher.color).filter(isHexColor).map(color=>color.toLowerCase()));
    let sequence=0;
    return currentColor=>{
      const current=currentColor?.toLowerCase();
      const available=color=>color!==current&&!used.has(color);
      let color=teacherPalette.find(available);
      while(!color||!available(color)){
        // An odd step visits every RGB value before the sequence repeats.
        const rgb=(++sequence*0x9e3779)%0x1000000;
        color='#'+rgb.toString(16).padStart(6,'0');
      }
      used.add(color);
      return color;
    };
  }
  function assignTeacherColors(project){
    const allocate=teacherColorAllocator(project.teachers);
    for(const teacher of project.teachers){
      if(teacher.color===undefined)teacher.color=allocate();
    }
    return project;
  }
  const id = () => globalThis.crypto?.randomUUID?.() || 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  function demo() {
    const data = {
      format: 'TT', version: 1, demo: true,
      school: { name: 'Greenwood High School', year: '2026–2027', days: ['Monday','Tuesday','Wednesday','Thursday','Friday'], periods: 7, start: '08:30', minutes: 45, breakAfter: 3, breakMinutes: 20 },
      teachers: [ ['t1','Ananya Sharma','AS'],['t2','David Thomas','DT'],['t3','Meera Patel','MP'],['t4','Arjun Rao','AR'],['t5','Priya Nair','PN'],['t6','Rohan Singh','RS'],['t7','Sara Ahmed','SA'],['t8','Vikram Das','VD'] ].map(([id,name,initials])=>({id,name,initials,unavailable:[]})),
      classes: ['9 A','9 B','10 A','10 B'].map((name,i)=>({id:'c'+(i+1),name,unavailable:[]})),
      subjects: ['Mathematics','English','Physics','Chemistry','History','Computer Science','Physical Education'].map((name,i)=>({id:'s'+(i+1),name,color:colors[i]})),
      rooms: ['Room 101','Room 102','Room 201','Room 202','Science lab','Computer lab','Sports ground'].map((name,i)=>({id:'r'+(i+1),name,unavailable:[]})), lessons: [], placements: []
    };
    data.classes.forEach((c,i)=>{
      [5,5,4,4,3,2,2].forEach((count,s)=>data.lessons.push({id:'l'+i+'-'+s,classId:c.id,subjectId:'s'+(s+1),teacherId:'t'+([i<2?1:8,2,3,4,5,6,7][s]),roomId:s===5?'r6':s===6?'r7':s===2||s===3?'r5':'r'+(i+1),count,duration:1}));
    });
    data.teachers[0].unavailable = ['0:6','4:6'];
    return assignTeacherColors(data);
  }
  function breaksFor(s) {
    if(Array.isArray(s.breaks))return s.breaks.map(b=>({...b,name:b.name||'Break'})).sort((a,b)=>a.after-b.after);
    return s.breakAfter>0&&s.breakAfter<s.periods&&s.breakMinutes>0?[{name:'Break',after:s.breakAfter,minutes:s.breakMinutes}]:[];
  }
  const isClockTime=value=>typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  function clockMinutes(value){
    const [hours,minutes]=value.split(':').map(Number);
    return hours*60+minutes;
  }
  function formatClock(minutes,format){
    const hour=Math.floor(minutes/60);
    const minute=String(minutes%60).padStart(2,'0');
    if(format==='12h')return `${hour%12||12}:${minute} ${hour%24<12?'AM':'PM'}`;
    return `${String(hour).padStart(2,'0')}:${minute}`;
  }
  function validatePeriodTimings(s,breaks){
    if(!Array.isArray(s.periodTimings)||s.periodTimings.length!==s.periods)throw new Error('Enter a start and end time for every period.');
    let previousEnd=0;
    for(const [index,timing] of s.periodTimings.entries()){
      if(!isClockTime(timing?.start)||!isClockTime(timing?.end))throw new Error(`Enter a valid start and end time for Period ${index+1}.`);
      const start=clockMinutes(timing.start),end=clockMinutes(timing.end);
      if(start>=end)throw new Error(`Period ${index+1} must end after it starts.`);
      if(start<previousEnd)throw new Error(`Period ${index+1} starts before Period ${index} ends.`);
      const pause=breaks.find(b=>b.after===index);
      if(pause&&start-previousEnd<pause.minutes)throw new Error(`Leave ${pause.minutes} minutes after Period ${index} for ${pause.name}.`);
      previousEnd=end;
    }
  }
  const teachersFor=lesson=>lesson.teacherIds===undefined?(lesson.teacherId?[lesson.teacherId]:[]):lesson.teacherIds;
  const batchesFor=classInfo=>classInfo?.batches??[];
  function lessonMatches(lesson,kind,id) {
    if(kind==='teachers')return teachersFor(lesson).includes(id);
    return lesson[{classes:'classId',subjects:'subjectId',rooms:'roomId'}[kind]]===id;
  }
  const sameStudents=(first,second)=>first.classId===second.classId&&(!first.batch||!second.batch||first.batch===second.batch);
  function validate(data) {
    if (!data || data.format !== 'TT' || data.version !== 1) throw new Error('Choose a TT project JSON file (version 1).');
    const s=data.school;
    const named = v => typeof v === 'string' && v.trim().length>0 && v.length<=120;
    if (!s || !named(s.name) || !named(s.year) || !Array.isArray(s.days) || s.days.length<1 || s.days.length>7 || !s.days.every(named) || new Set(s.days).size!==s.days.length || !Number.isInteger(s.periods) || s.periods<1 || s.periods>12 || !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.start) || !Number.isInteger(s.minutes) || s.minutes<15 || s.minutes>120) throw new Error('Invalid school or week settings. Use 1–7 days and 1–12 periods.');
    if(s.breaks!==undefined){
      if(!Array.isArray(s.breaks)||s.breaks.length>s.periods-1)throw new Error('Add at most one break between each pair of periods.');
      const boundaries=new Set();
      for(const b of s.breaks){
        if(!b||!Number.isInteger(b.after)||b.after<1||b.after>=s.periods||!Number.isInteger(b.minutes)||b.minutes<1||b.minutes>120||(b.name!==undefined&&!named(b.name)))throw new Error('Each break needs a name, 1–120 minutes, and a position between school periods.');
        if(boundaries.has(b.after))throw new Error('Two breaks cannot follow the same period. Combine them or choose different periods.');
        boundaries.add(b.after);
      }
    }else if(!Number.isInteger(s.breakAfter)||s.breakAfter<0||s.breakAfter>s.periods||!Number.isInteger(s.breakMinutes)||s.breakMinutes<0||s.breakMinutes>120)throw new Error('Invalid break settings.');
    const breaks=breaksFor(s);
    if(s.timeFormat!==undefined&&!['12h','24h'].includes(s.timeFormat))throw new Error('Choose a 12-hour or 24-hour time display.');
    if(s.periodTimings!==undefined)validatePeriodTimings(s,breaks);
    else if(clockMinutes(s.start)+s.periods*s.minutes+breaks.reduce((sum,b)=>sum+b.minutes,0)>1440)throw new Error('The school day must finish before midnight.');
    ['teachers','classes','subjects','rooms','lessons','placements'].forEach(k=>{if(!Array.isArray(data[k]) || data[k].length>2000)throw new Error('Invalid or oversized '+k+' list.');});
    for(const kind of ['teachers','classes','subjects','rooms']) {
      const ids=new Set();
      for(const item of data[kind]) {
        if(!item || !named(item.id) || !named(item.name) || ids.has(item.id))throw new Error('Each '+kind+' entry needs a unique ID and name.');
        ids.add(item.id);
        if(kind==='classes'&&item.batches!==undefined){
          const batches=item.batches;
          if(!Array.isArray(batches)||batches.length>20||!batches.every(named)||new Set(batches.map(b=>b.trim().toLowerCase())).size!==batches.length)throw new Error('Use up to 20 distinct, non-empty batch names for each class.');
        }
        if(kind==='classes'&&item.classroom!==undefined){
          const classroom=item.classroom;
          if(!classroom||!['home','shared'].includes(classroom.type)||!data.rooms.some(room=>room?.id===classroom.roomId)){
            throw new Error('Choose an existing room and a home or shared classroom type.');
          }
        }
        if(kind==='subjects' && !/^#[0-9a-f]{6}$/i.test(item.color))throw new Error('Invalid subject color.');
        if(kind==='teachers'&&item.color!==undefined&&!isHexColor(item.color))throw new Error('Invalid teacher color.');
        if((kind==='subjects'||kind==='teachers')&&item.shortName!==undefined&&(typeof item.shortName!=='string'||item.shortName.length>120||/[\r\n]/.test(item.shortName)))throw new Error(`A ${kind==='teachers'?'teacher':'subject'} short name must be a single line of up to 120 characters.`);
        if(kind==='teachers'&&item.designation!==undefined&&(typeof item.designation!=='string'||item.designation.length>120||/[\r\n]/.test(item.designation)))throw new Error('Designation/Department must be a single line of up to 120 characters.');
        if(kind==='rooms'&&item.shared!==undefined&&typeof item.shared!=='boolean')throw new Error('Shared room must be on or off.');
        if(kind!=='subjects' && (!Array.isArray(item.unavailable) || item.unavailable.length>84 || !item.unavailable.every(v=>typeof v==='string' && /^\d+:\d+$/.test(v) && +v.split(':')[0]<s.days.length && +v.split(':')[1]<s.periods)))throw new Error('Invalid availability settings.');
      }
    }
    const ids=new Set(); let total=0;
    for(const l of data.lessons) {
      const classInfo=data.classes.find(x=>x.id===l?.classId);
      if(!l || !named(l.id) || ids.has(l.id) || !classInfo || !data.subjects.some(x=>x.id===l.subjectId) || (l.roomId!=='' && !data.rooms.some(x=>x.id===l.roomId)) || !Number.isInteger(l.count) || l.count<1 || l.count>35 || !Number.isInteger(l.duration) || l.duration<1 || l.duration>s.periods)throw new Error('Invalid lesson. Check its class, subject, room and period counts.');
      const teacherIds=teachersFor(l);
      if(!Array.isArray(teacherIds)||!teacherIds.length||new Set(teacherIds).size!==teacherIds.length||!teacherIds.every(id=>data.teachers.some(t=>t.id===id)))throw new Error('Select at least one teacher for each lesson. Each assigned teacher must be listed once.');
      if(l.batch!=null&&l.batch!==''&&!batchesFor(classInfo).includes(l.batch))throw new Error('Select an existing batch for this class, or choose Whole class.');
      ids.add(l.id); total+=l.count*l.duration;
    }
    if(total>2000)throw new Error('This version supports up to 2,000 required periods.');
    const sessions=new Set();
    for(const p of data.placements) {
      const l=data.lessons.find(l=>l.id===p?.lessonId);
      if(!l || !Number.isInteger(p.occurrence) || p.occurrence<0 || p.occurrence>=l.count || !Number.isInteger(p.day) || p.day<0 || p.day>=s.days.length || !Number.isInteger(p.period) || p.period<0 || p.period+l.duration>s.periods || typeof p.locked!=='boolean' || sessions.has(p.lessonId+':'+p.occurrence))throw new Error('Invalid or duplicated timetable placement.');
      sessions.add(p.lessonId+':'+p.occurrence);
    }
    return data;
  }
  function encodeProjectFile(project) {
    return JSON.stringify({format:'DTT',version:1,project:validate(project)});
  }
  function decodeProjectFile(content) {
    let file;
    try {file=JSON.parse(content.replace(/^\uFEFF/,''));}
    catch {throw new Error('The selected file could not be read as a timetable project.');}
    if(file?.format==='TT')return assignTeacherColors(validate(file));
    if(file?.format!=='DTT')throw new Error('Select a .dtt project or an older TT .json backup.');
    if(file.version!==1)throw new Error('This version of my TT cannot open that .dtt file version.');
    if(file.project?.format!=='TT')throw new Error('This .dtt file is missing its timetable data.');
    return assignTeacherColors(validate(file.project));
  }
  const lessonFor=(d,p)=>d.lessons.find(l=>l.id===p.lessonId);
  function issuesFor(d, lesson, day, period, placements=d.placements, ignore=null) {
    const issues=[]; const s=d.school;
    if(day<0||day>=s.days.length||period<0||period+lesson.duration>s.periods)return ['This lesson extends outside the school day.'];
    if(lesson.duration===2&&breaksFor(s).some(pause=>!/\blunch\b/i.test(pause.name)&&period<pause.after&&period+lesson.duration>pause.after)){
      issues.push('A two-period lesson can continue across lunch but cannot cross this break.');
    }
    const teacherIds=teachersFor(lesson);
    const room=lesson.roomId?d.rooms.find(item=>item.id===lesson.roomId):undefined;
    for(const [kind,ids,label] of [['teachers',teacherIds,'Teacher'],['classes',[lesson.classId],'Class'],['rooms',[lesson.roomId],'Room']]) {
      for(const id of ids){
        const entity=kind==='rooms'?room:d[kind].find(x=>x.id===id);
        for(let offset=0;offset<lesson.duration;offset++)if(entity?.unavailable.includes(day+':'+(period+offset))){
          const detail=lesson.batch?` (${entity.name}, period ${period+offset+1})`:'';
          issues.push(label+' is unavailable'+detail+'.');
          break;
        }
      }
    }
    for(const p of placements) {
      if(p===ignore || (ignore && p.lessonId===ignore.lessonId && p.occurrence===ignore.occurrence) || p.day!==day)continue;
      const other=lessonFor(d,p);if(!other)continue;
      if(period<p.period+other.duration && p.period<period+lesson.duration) {
        if(sameStudents(lesson,other))issues.push(lesson.batch?`Class already has a lesson for ${other.batch||'the whole class'}.`:'Class already has a lesson.');
        const sharedTeacherIds=teachersFor(other).filter(id=>teacherIds.includes(id));
        if(sharedTeacherIds.length){
          const detail=lesson.batch?` (${sharedTeacherIds.map(id=>d.teachers.find(t=>t.id===id)?.name||id).join(', ')})`:'';
          issues.push('Teacher already has a lesson'+detail+'.');
        }
        if(lesson.roomId&&other.roomId===lesson.roomId&&(!room?.shared||lesson.classId===other.classId)){
          const detail=lesson.batch?` (${room?.name||lesson.roomId})`:'';
          issues.push('Room already has a lesson'+detail+'.');
        }
      }
    }
    return [...new Set(issues)];
  }
  function conflicts(d) {
    return d.placements.flatMap(p=>{const l=lessonFor(d,p);return l?issuesFor(d,l,p.day,p.period,d.placements,p).map(message=>({placement:p,message})):[];});
  }
  function sessions(d) {return d.lessons.flatMap(l=>Array.from({length:l.count},(_,occurrence)=>({lessonId:l.id,occurrence})));}
  function cardFor(d,q) {
    const lesson=d.lessons.find(l=>l.id===q?.lessonId);
    if(!lesson||!Number.isInteger(q.occurrence)||q.occurrence<0||q.occurrence>=lesson.count)throw new Error('This lesson card no longer exists.');
    const placement=d.placements.find(p=>p.lessonId===q.lessonId&&p.occurrence===q.occurrence)||null;
    return {lesson,placement};
  }
  function cardSlots(d,q) {
    const {lesson,placement}=cardFor(d,q);
    return d.school.days.flatMap((_,day)=>Array.from({length:d.school.periods},(_,period)=>{
      const current=placement?.day===day&&placement?.period===period;
      const reasons=issuesFor(d,lesson,day,period,d.placements,placement);
      if(placement?.locked&&!current)reasons.unshift('This card is locked. Unlock it before moving.');
      return {day,period,available:reasons.length===0,current,reasons};
    }));
  }
  function placeCard(d,q,day,period) {
    const {placement}=cardFor(d,q);
    if(!Number.isInteger(day)||!Number.isInteger(period))throw new Error('Choose a valid day and period.');
    const slot=cardSlots(d,q).find(s=>s.day===day&&s.period===period);
    if(!slot)throw new Error('Choose a slot within the school week.');
    if(!slot.available)throw new Error(slot.reasons.join(' '));
    return [...d.placements.filter(p=>!(p.lessonId===q.lessonId&&p.occurrence===q.occurrence)),{lessonId:q.lessonId,occurrence:q.occurrence,day,period,locked:placement?.locked||false}];
  }
  function unplaceCard(d,q) {
    const {placement}=cardFor(d,q);
    if(placement?.locked)throw new Error('Unlock this card before returning it to the tray.');
    return d.placements.filter(p=>!(p.lessonId===q.lessonId&&p.occurrence===q.occurrence));
  }
  function generate(d, {attempts=30, maxMs=2500}={}) {
    validate(d);
    const locks=clone(d.placements.filter(p=>p.locked));
    for(const p of locks) {
      const problem=issuesFor(d,lessonFor(d,p),p.day,p.period,locks,p);
      if(problem.length)throw new Error('A locked lesson conflicts: '+problem[0]+' Move it or unlock it first.');
    }
    const all=sessions(d); const pending=all.filter(q=>!locks.some(p=>p.lessonId===q.lessonId&&p.occurrence===q.occurrence));
    const began=Date.now(); let best=locks; let bestScore=Infinity;
    const lookup=new Map(d.lessons.map(l=>[l.id,l]));
    const fixedOptions=new Map(d.lessons.map(l=>[l.id,d.school.days.flatMap((_,day)=>Array.from({length:d.school.periods},(_,period)=>({day,period}))).filter(x=>!issuesFor(d,l,x.day,x.period,locks).length)]));
    let attemptCount=0;
    for(let attempt=0;attempt<attempts && Date.now()-began<maxMs;attempt++) {
      attemptCount++;const placed=clone(locks);const todo=pending.map(q=>({...q,noise:Math.random()}));let score=0;
      while(todo.length && Date.now()-began<maxMs) {
        let choice=-1, options=[], lowest=Infinity;
        for(let i=0;i<todo.length;i++) {
          const l=lookup.get(todo[i].lessonId);
          const possible=fixedOptions.get(l.id).filter(x=>!issuesFor(d,l,x.day,x.period,placed).length);
          const priority=possible.length+todo[i].noise*.2-l.duration*.01;
          if(priority<lowest){choice=i;options=possible;lowest=priority;}
          if(!possible.length){choice=i;options=[];break;}
        }
        const q=todo.splice(choice,1)[0];if(!options.length)continue;
        const l=lookup.get(q.lessonId);
        options.forEach(x=>{
          const classDay=placed.filter(p=>p.day===x.day&&sameStudents(l,lookup.get(p.lessonId)));
          const repeats=classDay.filter(p=>lookup.get(p.lessonId).subjectId===l.subjectId).length;
          const parallelLab=l.batch&&l.duration>=3&&placed.some(p=>{
            const other=lookup.get(p.lessonId);
            return p.day===x.day&&p.period===x.period&&other.classId===l.classId&&other.batch&&other.batch!==l.batch&&other.duration===l.duration;
          });
          x.score=repeats*12+classDay.reduce((a,p)=>a+lookup.get(p.lessonId).duration,0)*2+x.period*.18+Math.random()*2-(parallelLab?8:0);
        });
        options.sort((a,b)=>a.score-b.score); const x=options[0];score+=x.score;
        placed.push({lessonId:q.lessonId,occurrence:q.occurrence,day:x.day,period:x.period,locked:false});
      }
      const weight=placed.reduce((sum,p)=>sum+lookup.get(p.lessonId).duration,0);
      const bestWeight=best.reduce((sum,p)=>sum+lookup.get(p.lessonId).duration,0);
      if(weight>bestWeight||(weight===bestWeight&&score<bestScore)){best=placed;bestScore=score;}
      if(best.length===all.length)break;
    }
    return {placements:best,unplaced:all.filter(q=>!best.some(p=>p.lessonId===q.lessonId&&p.occurrence===q.occurrence)),attempts:attemptCount,elapsed:Date.now()-began};
  }
  function periodTime(s,period,format='24h') {
    const custom=s.periodTimings?.[period];
    if(custom)return {start:formatClock(clockMinutes(custom.start),format),end:formatClock(clockMinutes(custom.end),format)};
    const start=clockMinutes(s.start)+period*s.minutes+breaksFor(s).filter(b=>b.after<=period).reduce((sum,b)=>sum+b.minutes,0);
    return {start:formatClock(start,format),end:formatClock(start+s.minutes,format)};
  }
  function periodMinutes(s,period) {
    const custom=s.periodTimings?.[period];
    return custom?clockMinutes(custom.end)-clockMinutes(custom.start):s.minutes;
  }
  function csv(d) {
    const name=(k,id)=>d[k].find(x=>x.id===id)?.name||'';
    const cell=v=>'"'+String(/^[=+\-@\t\r]/.test(String(v))?"'"+v:v).replaceAll('"','""')+'"';
    const headers=['Day','Period','Start','End','Class','Subject','Teacher','Room','Locked','Batch'];
    const rows=d.placements.slice().sort((a,b)=>a.day-b.day||a.period-b.period).map(p=>{
      const lesson=lessonFor(d,p);
      return [d.school.days[p.day],p.period+1,periodTime(d.school,p.period).start,periodTime(d.school,p.period+lesson.duration-1).end,name('classes',lesson.classId),name('subjects',lesson.subjectId),teachersFor(lesson).map(id=>name('teachers',id)).join(', '),name('rooms',lesson.roomId),p.locked?'Yes':'No',lesson.batch||''];
    });
    return [headers,...rows].map(row=>row.map(cell).join(',')).join('\r\n');
  }
  const api={colors,id,clone,demo,teacherColorAllocator,assignTeacherColors,breaksFor,teachersFor,batchesFor,lessonMatches,validate,encodeProjectFile,decodeProjectFile,lessonFor,issuesFor,conflicts,sessions,cardFor,cardSlots,placeCard,unplaceCard,generate,periodTime,periodMinutes,csv};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.TTCore=api;
})(globalThis);
