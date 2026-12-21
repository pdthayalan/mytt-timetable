const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const C=require('../dist/core.js');

function browser(saved){
  const nodes=new Map(),storage=new Map(),windowEvents={};
  if(saved)storage.set('tt-print-templates-v1',JSON.stringify(saved));
  const classes=new Set();
  const node=id=>{
    if(!nodes.has(id))nodes.set(id,{
      id,style:{},classList:{add(){},remove(){}},events:{},innerHTML:'',textContent:'',open:false,fields:{},
      addEventListener(name,fn){this.events[name]=fn;},
      querySelector:node,querySelectorAll:()=>[],focus(){},select(){},hasChildNodes(){return Boolean(this.innerHTML);},
      replaceChildren(){this.innerHTML='';},showModal(){this.open=true;},
      close(){this.open=false;this.events.close?.();}
    });
    return nodes.get(id);
  };
  const document={querySelector:node,body:{classList:{add:name=>classes.add(name),remove:name=>classes.delete(name)}}};
  const window={
    addEventListener(name,fn){windowEvents[name]=fn;},
    removeEventListener(name){delete windowEvents[name];}
  };
  const FormData=class{
    constructor(form){this.fields=form.fields;}
    has(key){return Object.hasOwn(this.fields,key);}
    [Symbol.iterator](){return Object.entries(this.fields)[Symbol.iterator]();}
  };
  const localStorage={getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../dist/print.js'),'utf8'),{TTCore:C,window,document,FormData,localStorage});
  return {Print:window.TTPrint,window,node,classes,windowEvents};
}

test('SSMIET print report uses the supplied banner, splits a lab at the break and calculates allocated periods',()=>{
  const {Print}=browser();
  const data=C.demo();
  data.school.breaks=[{name:'Break',after:3,minutes:20},{name:'Lunch',after:5,minutes:35}];
  data.school.timeFormat='12h';
  data.lessons=[{...data.lessons[0],count:1,duration:4}];
  data.subjects[0].name='Thermodynamics Laboratory';
  Object.assign(data.teachers[0],{shortName:'AS',designation:'AP/Mech'});
  data.subjects[0].shortName='26ME211_TL';
  data.rooms[0].name='C103';
  data.classes[0].classroom={roomId:data.rooms[0].id,type:'home'};
  data.placements=[{lessonId:data.lessons[0].id,occurrence:0,day:0,period:1,locked:true}];
  const template=Print.normalize({effective:'15.07.2026',semester:'Odd Semester',yearSemester:'',hall:'C103',showFaculty:true,showRoom:true});
  const html=Print.report(data,'classes',data.classes[0],template);
  assert.match(html,/ssmiet-print-header\.png/);
  assert.match(html,/style="width:70%"/);
  assert.match(html,/DEPARTMENT OF MECHANICAL ENGINEERING/);
  assert.match(html,/Odd Semester.*9 A.*C103.*15\.07\.2026/);
  assert.match(html,/<th scope="col">1<small>8:30 AM .*9:15 AM/);
  assert.match(html,/rowspan="5" class="ttp-break"><span>Lunch/);
  assert.match(html,/<td colspan="2"><div class="ttp-lesson">26ME211_TL<small>AS \(AP\/Mech\) · C103/);
  assert.match(html,/<td>Ananya Sharma \(AP\/Mech\)<\/td>/);
  assert.equal((html.match(/<td colspan="2"><div class="ttp-lesson">26ME211_TL<small>/g)||[]).length,2);
  assert.doesNotMatch(html,/\(cont\.\)/);
  assert.match(html,/>26ME211<\/td><td>Thermodynamics Laboratory/);
  assert.match(html,/>Hours\/week<\/th>/);
  assert.match(html,/Total lesson hours\/week<\/th><td>4<\/td>/);
  assert.match(html,/<footer class="ttp-signatures ttp-signatures--unlined"><div>Time Table I\/C<\/div>.*>PRINCIPAL<\/div>/);

  const plain=Print.report(data,'classes',data.classes[0],Print.normalize({
    title:'<Timetable>',header:'text',showLegend:false,showTimes:false,showBreaks:false,signatures:''
  }));
  assert.match(plain,/&lt;Timetable&gt;/);
  assert.match(plain,/<td colspan="4">/);
  assert.doesNotMatch(plain,/ttp-break|ttp-legend|ttp-signatures/);
});

test('SSMIET shows one faculty entry for matching batches and preserves the total teaching hours',()=>{
  const {Print}=browser();
  const data=C.demo();
  data.teachers[0].designation='AP/Mech';
  const first={...data.lessons[0],batch:'Batch A',count:1,duration:2};
  const second={...first,id:'batch-b',batch:'Batch B',duration:3};
  const third={...first,id:'batch-c',batch:'Batch C',teacherId:'t2'};
  const whole={...first,id:'whole',batch:''};
  data.lessons=[first,second,third,whole];
  const report=template=>Print.report(data,'classes',data.classes[0],Print.normalize(template));
  const html=report({});
  assert.match(html,/<td>Mathematics<\/td><td>Ananya Sharma \(AP\/Mech\)<\/td><td>5<\/td>/);
  assert.doesNotMatch(html,/<small>Batch [AB]\b/);
  assert.match(html,/<small>Batch C<\/small><\/td><td>David Thomas<\/td><td>2<\/td>/);
  assert.match(html,/<td>Mathematics<\/td><td>Ananya Sharma \(AP\/Mech\)<\/td><td>2<\/td>/);
  assert.match(html,/Total lesson hours\/week<\/th><td>9<\/td>/);
  const other=report({name:'Custom TT'});
  assert.match(other,/<small>Batch A<\/small><\/td><td>Ananya Sharma<\/td><td>2<\/td>/);
  assert.match(other,/<small>Batch B<\/small><\/td><td>Ananya Sharma<\/td><td>3<\/td>/);
  assert.doesNotMatch(other,/Batch A, Batch B/);
});

test('SSMIET keeps parallel batch labs together in compact cells and splits them at breaks',()=>{
  const {Print}=browser();
  const data=C.demo();
  data.school.breaks=[{name:'Lunch',after:3,minutes:30}];
  const first={...data.lessons[0],batch:'Batch A',count:1,duration:4};
  const second={...data.lessons[1],batch:'Batch B',count:1,duration:4};
  data.lessons=[first,second];
  data.placements=data.lessons.map(lesson=>({lessonId:lesson.id,occurrence:0,day:0,period:1,locked:false}));
  const html=Print.report(data,'classes',data.classes[0],Print.normalize());
  const stack=/<td colspan="2" class="ttp-lesson-stack" style="--ttp-stack-size:2"><div class="ttp-lesson">Mathematics<small>Batch A<\/small><\/div><div class="ttp-lesson">English<small>Batch B<\/small><\/div><\/td>/g;
  assert.equal((html.match(stack)||[]).length,2);
  assert.match(html,/class="ttp-grid ttp-grid--ssmiet"/);
  assert.match(html,/rowspan="5" class="ttp-break"><span>Lunch/);
  const other=Print.report(data,'classes',data.classes[0],Print.normalize({name:'Custom TT'}));
  assert.doesNotMatch(other,/ttp-lesson-stack|ttp-grid--ssmiet/);
});

test('preview navigates class sheets, saves edited designs and prints all selected sheets',async()=>{
  const {Print,window,node,classes,windowEvents}=browser();
  const data=C.demo();
  Print.open(data,{mode:'classes',entityId:'all'});
  assert.equal(node('#tt-print-preview').open,true);
  assert.match(node('#ttp-template').innerHTML,/SSMIET TT Format/);
  assert.match(node('#ttp-position').textContent,/9 A .*1 of 4/);
  assert.match(node('#ttp-sheet').innerHTML,/<strong>Year &amp; Sem:<\/strong> 9 A/);
  node('#ttp-next').events.click();
  assert.match(node('#ttp-position').textContent,/9 B .*2 of 4/);
  const form=node('#ttp-form');
  form.fields={name:'Department copy',title:'Odd semester schedule',paper:'a3',orientation:'portrait'};
  form.events.input();
  assert.match(node('#ttp-sheet').innerHTML,/--ttp-width:297mm;--ttp-height:420mm/);
  assert.match(node('#ttp-sheet').innerHTML,/Odd semester schedule/);
  form.events.submit({preventDefault(){}});
  assert.match(node('#ttp-status').textContent,/Saved .*Department copy/);
  node('#ttp-close').events.click();

  Print.open(data,{mode:'teachers',entityId:'t2'});
  assert.match(node('#ttp-template').innerHTML,/Department copy" selected/);
  assert.match(node('#ttp-position').textContent,/David Thomas .*1 of 1/);
  assert.match(node('#ttp-sheet').innerHTML,/Odd semester schedule/);
  node('#ttp-mode').events.change({target:{value:'rooms'}});
  assert.match(node('#ttp-position').textContent,/Room 101 .*1 of 7/);
  const output=node('#tt-print-output');
  window.print=()=>{
    assert.equal(classes.has('tt-printing'),true);
    assert.equal((output.innerHTML.match(/<article class="ttp-page">/g)||[]).length,7);
    assert.match(node('#tt-print-page-style').textContent,/size: A3 portrait; margin: 8mm/);
    windowEvents.afterprint();
  };
  await node('#ttp-print').events.click();
  assert.equal(classes.has('tt-printing'),false);
  assert.equal(output.innerHTML,'');
});

test('teacher printouts put halls beside scheduled courses and total the teaching minutes without breaks',()=>{
  const {Print}=browser();
  const data=C.demo();
  data.school.timeFormat='12h';
  data.school.periodTimings=[
    {start:'09:00',end:'09:40'},{start:'09:40',end:'10:30'},{start:'10:30',end:'11:15'},
    {start:'11:35',end:'12:35'},{start:'12:35',end:'13:20'},{start:'13:20',end:'14:05'},{start:'14:05',end:'15:00'}
  ];
  data.subjects[0].shortName='26ME211_MAT';
  const lab={...data.lessons[0],count:3,duration:3,teacherIds:['t1','t2']};
  const otherClass={...lab,id:'other-class',classId:'c2',roomId:'',count:1,duration:1};
  const otherHall={...lab,id:'other-hall',roomId:'r2',count:1,duration:1};
  data.lessons=[lab,otherClass,otherHall,data.lessons[3]];
  data.placements=[
    {lessonId:lab.id,occurrence:0,day:0,period:1,locked:false},
    {lessonId:lab.id,occurrence:1,day:1,period:2,locked:false},
    {lessonId:otherClass.id,occurrence:0,day:0,period:4,locked:false},
    {lessonId:otherHall.id,occurrence:0,day:0,period:0,locked:false},
    {lessonId:data.lessons[3].id,occurrence:0,day:0,period:2,locked:false}
  ];
  C.validate(data);
  const template=Print.normalize({name:'Clock time report'});
  const html=Print.report(data,'teachers',data.teachers[1],template);
  const header=html.match(/<header[\s\S]+?<\/header>/)[0];
  assert.match(header,/<strong>Teacher:<\/strong> David Thomas/);
  assert.doesNotMatch(header,/Hall No\.|C103/);
  const table=html.match(/<table class="ttp-legend ttp-teacher-legend"[\s\S]+?<\/table>/)[0];
  assert.match(table,/Course Code<\/th>.*Course<\/th>.*Class<\/th>.*Hall No\.<\/th>.*Total Hours<\/th>/);
  assert.match(table,/<td>26ME211<\/td><td>Mathematics<\/td><td>9 A<\/td><td>Room 101<\/td><td>5 h 5 min<\/td>/);
  assert.match(table,/<td>9 A<\/td><td>Room 102<\/td><td>0 h 40 min<\/td>/);
  assert.match(table,/<td>9 B<\/td><td>—<\/td><td>0 h 45 min<\/td>/);
  assert.match(table,/Total scheduled hours<\/th><td>6 h 30 min<\/td>/);
  assert.doesNotMatch(table,/Chemistry/);
  assert.match(Print.report(data,'classes',data.classes[0],template),/<strong>Hall No\.:<\/strong> —/);
});

test('room timetables label classes sharing the same subject and omit the label for dedicated home rooms',()=>{
  const {Print}=browser();
  const data=C.demo();
  const first={...data.lessons[0],count:1};
  const other={...first,id:'same-subject-other-class',classId:data.classes[1].id};
  const room=data.rooms.find(item=>item.id===first.roomId);
  const [homeClass]=data.classes;
  homeClass.classroom={type:'home',roomId:room.id};
  data.lessons=[first,other];
  data.placements=[
    {lessonId:first.id,occurrence:0,day:0,period:0,locked:false},
    {lessonId:other.id,occurrence:0,day:1,period:0,locked:false}
  ];
  const grid=(mode,entity)=>Print.report(data,mode,entity,Print.normalize())
    .match(/<table class="ttp-grid[\s\S]+?<\/table>/)[0];
  const shared=grid('rooms',room);
  assert.match(shared,/Mathematics<small>9 A<\/small>/);
  assert.match(shared,/Mathematics<small>9 B<\/small>/);
  assert.doesNotMatch(grid('classes',homeClass),/Mathematics<small>9 A<\/small>/);

  data.placements.pop();
  assert.match(grid('rooms',room),/Mathematics<\/div>/);
  room.shared=true;
  assert.match(grid('rooms',room),/Mathematics<small>9 A<\/small>/);
  room.shared=false;
  homeClass.classroom.type='shared';
  assert.match(grid('rooms',room),/Mathematics<small>9 A<\/small>/);
});

test('room printouts list faculty and count overlapping bookings once in utilization hours',()=>{
  const {Print}=browser();
  const data=C.demo();
  data.school.periodTimings=[
    {start:'09:00',end:'09:40'},{start:'09:40',end:'10:30'},{start:'10:30',end:'11:15'},
    {start:'11:35',end:'12:35'},{start:'12:35',end:'13:20'},{start:'13:20',end:'14:05'},{start:'14:05',end:'15:00'}
  ];
  data.rooms[0].shared=true;
  data.teachers[0].designation='AP/Mech';
  data.subjects[0].shortName='26ME211_MAT';
  data.subjects[1].shortName='26EN101_ENG';
  const first={...data.lessons[0],count:2,duration:3,teacherIds:['t2','t1']};
  const parallel={...data.lessons[1],classId:'c2',roomId:'r1',count:1,duration:3,teacherId:'t3'};
  const other={...data.lessons[2],roomId:'r2',count:1};
  data.lessons=[first,parallel,other];
  data.placements=[
    {lessonId:first.id,occurrence:0,day:0,period:2,locked:false},
    {lessonId:first.id,occurrence:1,day:1,period:2,locked:false},
    {lessonId:parallel.id,occurrence:0,day:0,period:3,locked:false},
    {lessonId:other.id,occurrence:0,day:2,period:0,locked:false}
  ];
  C.validate(data);
  assert.deepEqual(C.conflicts(data),[]);
  const template=Print.normalize({name:'Clock time report',hall:'Old room header'});
  const html=Print.report(data,'rooms',data.rooms[0],template);
  const header=html.match(/<header[\s\S]+?<\/header>/)[0];
  assert.match(header,/<strong>Room:<\/strong> Room 101/);
  assert.doesNotMatch(header,/Hall No\.|Old room header/);
  const table=html.match(/<table class="ttp-legend ttp-room-legend"[\s\S]+?<\/table>/)[0];
  assert.match(table,/Class<\/th>.*Course Code<\/th>.*Course<\/th>.*Faculty<\/th>.*Total Hours<\/th>/);
  assert.match(table,/<td>9 A<\/td><td>26ME211<\/td><td>Mathematics<\/td><td>Ananya Sharma \/ David Thomas<\/td><td>5 h<\/td>/);
  assert.match(table,/<td>9 B<\/td><td>26EN101<\/td><td>English<\/td><td>Meera Patel<\/td><td>2 h 30 min<\/td>/);
  assert.doesNotMatch(table,/Physics/);
  assert.match(table,/Total room utilization hours<\/th><td>5 h 45 min<\/td>/);
  assert.match(Print.report(data,'rooms',data.rooms[2],template),/Total room utilization hours<\/th><td>0 h<\/td>/);

  const ssmiet=Print.normalize({name:'SSMIET TT Format'});
  const ssmietRoom=Print.report(data,'rooms',data.rooms[0],ssmiet);
  assert.match(ssmietRoom,/<td>9 A<\/td><td>26ME211<\/td><td>Mathematics<\/td><td>Ananya Sharma \(AP\/Mech\) \/ David Thomas<\/td><td>6<\/td>/);
  assert.match(ssmietRoom,/<td>9 B<\/td><td>26EN101<\/td><td>English<\/td><td>Meera Patel<\/td><td>3<\/td>/);
  assert.match(ssmietRoom,/Total room utilization hours<\/th><td>7<\/td>/);
  const ssmietTeacher=Print.report(data,'teachers',data.teachers[0],ssmiet);
  assert.match(ssmietTeacher,/<strong>Faculty:<\/strong> Ananya Sharma \(AP\/Mech\)<\/span>/);
  assert.match(ssmietTeacher,/Total scheduled hours<\/th><td>6<\/td>/);
  assert.match(ssmietRoom,/09:00 – 09:40/);
});

test('the distributed template is portable and matches the SSMIET preset',()=>{
  const {Print}=browser();
  const sample=fs.readFileSync(path.join(__dirname,'../SSMIET TT Format.json'),'utf8');
  assert.equal(Print.decodeTemplate(sample).effective,'');
  assert.equal(Print.encodeTemplate(Print.decodeTemplate(sample)),Print.encodeTemplate());
  assert.throws(()=>Print.decodeTemplate(JSON.stringify({format:'TT',version:1,school:{}})),/print template/);
});

test('direct print uses the plain Default layout for the current workspace selection',async()=>{
  const {Print,window,node,windowEvents}=browser();
  const data=C.demo();
  data.placements=[{lessonId:'l0-0',occurrence:0,day:0,period:0,locked:false}];
  const output=node('#tt-print-output');
  let printed='';
  window.print=()=>{printed=output.innerHTML;windowEvents.afterprint();};
  await Print.printDefault(data,{mode:'classes',entityId:'c1'});
  assert.equal(node('#tt-print-preview').open,false);
  assert.match(printed,/<article class="ttp-page ttp-simple">/);
  assert.match(printed,/<h2>Timetable · 9 A<\/h2>/);
  assert.match(printed,/>Mathematics<\/div>/);
  assert.doesNotMatch(printed,/ttp-banner|ttp-meta|ttp-legend|ttp-signatures|background:/);
  assert.equal(output.innerHTML,'');
});

test('preview offers Default and SSMIET and creates a named template from the selected layout',()=>{
  const {Print,node}=browser();
  const data=C.demo();
  Print.open(data,{mode:'classes',entityId:'c1'});
  const picker=node('#ttp-template');
  assert.match(picker.innerHTML,/<option value="Default">Default<\/option><option value="SSMIET TT Format" selected>/);
  picker.events.change({target:{value:'Default'}});
  assert.match(node('#ttp-sheet').innerHTML,/Timetable · 9 A/);
  assert.doesNotMatch(node('#ttp-sheet').innerHTML,/ttp-banner|ttp-meta|ttp-legend/);
  const form=node('#ttp-form');
  assert.equal(form.hidden,true);
  node('#ttp-create').events.click();
  assert.equal(form.hidden,false);
  assert.match(form.innerHTML,/name="name" maxlength="80" value="Default copy"/);
  form.fields={name:'Default',header:'none',title:'My custom table'};
  form.events.submit({preventDefault(){}});
  assert.match(node('#ttp-status').textContent,/new name/);
  form.fields.name='Plain staff copy';
  form.events.submit({preventDefault(){}});
  assert.match(picker.innerHTML,/<option value="Plain staff copy" selected>/);
  node('#ttp-close').events.click();
  Print.open(data,{mode:'classes',entityId:'c1'});
  assert.match(node('#ttp-sheet').innerHTML,/<h2>My custom table · 9 A<\/h2>/);
  picker.events.change({target:{value:'SSMIET TT Format'}});
  assert.match(node('#ttp-sheet').innerHTML,/ssmiet-print-header\.png/);
});

test('SSMIET leaves the effective date blank by default and accepts a saved date',()=>{
  const {Print,node}=browser({
    version:4,last:'SSMIET TT Format',templates:[{name:'SSMIET TT Format',academicYear:'2026-27',semester:'Even Semester',yearSemester:'',hall:'C105',effective:'15.07.2026'}]
  });
  const data=C.demo();
  data.classes[0].name='II Mech';
  data.rooms[0].name='C103';
  data.classes[0].classroom={roomId:data.rooms[0].id,type:'home'};
  const html=Print.report(data,'classes',data.classes[0],Print.normalize());
  assert.match(html,/<strong>Academic Year:<\/strong> 2026-27 \[Even Semester\]/);
  assert.match(html,/<strong>Year &amp; Sem:<\/strong> II\/IV/);
  assert.match(html,/<strong>Hall No\.:<\/strong> C103/);
  assert.match(html,/<strong>w\.e\.f\.:<\/strong> <\/span>/);

  Print.open(data,{mode:'classes',entityId:'c1'});
  assert.match(node('#ttp-sheet').innerHTML,/<strong>Hall No\.:<\/strong> C103/);
  node('#ttp-mode').events.change({target:{value:'rooms'}});
  assert.match(node('#ttp-sheet').innerHTML,/<strong>Room:<\/strong> C103/);
  assert.doesNotMatch(node('#ttp-sheet').innerHTML,/Hall No\.|C105/);
  assert.match(node('#ttp-sheet').innerHTML,/<strong>w\.e\.f\.:<\/strong> <\/span>/);
  const form=node('#ttp-form');
  assert.match(form.innerHTML,/name="effective" maxlength="600" value=""/);
  form.fields={name:'SSMIET TT Format',effective:'15.07.2026',showMetadata:'on'};
  form.events.input();
  assert.match(node('#ttp-sheet').innerHTML,/<strong>w\.e\.f\.:<\/strong> 15\.07\.2026/);
  form.events.submit({preventDefault(){}});
  node('#ttp-close').events.click();
  Print.open(data,{mode:'classes',entityId:'c1'});
  assert.match(form.innerHTML,/name="effective" maxlength="600" value="15\.07\.2026"/);
});

test('each SSMIET class sheet takes its hall from its own home or shared classroom',()=>{
  const {Print,node}=browser();
  const data=C.decodeProjectFile(fs.readFileSync(path.join(__dirname,'../SSM-sample-project.dtt'),'utf8'));
  const [,second,third,fourth]=data.classes;
  assert.equal(second.classroom.type,'home');
  assert.equal(data.rooms.find(room=>room.id===second.classroom.roomId).name,'C103');
  const hall=data.rooms.find(room=>room.name==='C102B');
  third.classroom={roomId:hall.id,type:'shared'};
  fourth.classroom={roomId:hall.id,type:'shared'};
  Print.open(data,{mode:'classes',entityId:'all'});
  for(const [index,expected] of ['—','C103','C102B','C102B'].entries()){
    assert.ok(node('#ttp-sheet').innerHTML.includes('Hall No.:</strong> '+expected+'</span>'));
    if(index<3)node('#ttp-next').events.click();
  }
});

test('Odd and Even each calculate the four class year and semester labels',()=>{
  const {Print,node}=browser({
    version:3,last:'SSMIET TT Format',templates:[{name:'SSMIET TT Format',semester:'Even Semester',yearSemester:'II & III'}]
  });
  const data=C.decodeProjectFile(fs.readFileSync(path.join(__dirname,'../SSM-sample-project.dtt'),'utf8'));
  Print.open(data,{mode:'classes',entityId:'all'});
  const form=node('#ttp-form');
  assert.match(form.innerHTML,/<select name="semester"><option value="Odd Semester">Odd<\/option><option value="Even Semester" selected>Even<\/option><\/select>/);
  assert.match(form.innerHTML,/name="yearSemester" maxlength="600" value=""/);
  for(const [index,label] of ['I/II','II/IV','III/VI','IV/VIII'].entries()){
    assert.ok(node('#ttp-sheet').innerHTML.includes('Year &amp; Sem:</strong> '+label));
    assert.match(node('#ttp-sheet').innerHTML,/<h2>Time Table · [IV]+ Mech<\/h2>/);
    if(index<3)node('#ttp-next').events.click();
  }
  form.fields={name:'SSMIET TT Format',semester:'Odd Semester',yearSemester:'Manual fallback',showMetadata:'on'};
  form.events.input();
  for(const [index,label] of ['IV/VII','III/V','II/III','I/I'].entries()){
    assert.ok(node('#ttp-sheet').innerHTML.includes('Year &amp; Sem:</strong> '+label));
    if(index<3)node('#ttp-prev').events.click();
  }
  assert.match(node('#ttp-sheet').innerHTML,/\[Odd Semester\]/);
  assert.match(Print.report(data,'classes',{id:'unmatched',name:'Workshop'},Print.normalize(form.fields)),/Year &amp; Sem:<\/strong> Manual fallback/);
});

test('a shared year covers ten sections while other year and department names stay automatic',async()=>{
  const {Print,window,node,windowEvents}=browser();
  const data=C.decodeProjectFile(fs.readFileSync(path.join(__dirname,'../SSM-sample-project.dtt'),'utf8'));
  data.classes=Array.from({length:10},(_,index)=>({id:'section-'+index,name:'Section '+(index+1),unavailable:[]}));
  data.classes.push({id:'second-mech',name:'II Mech',unavailable:[]},{id:'third-ece',name:'III ECE',unavailable:[]});
  Print.open(data,{mode:'classes',entityId:'all'});
  const form=node('#ttp-form');
  assert.match(form.innerHTML,/<option value="" selected>Auto from class name<\/option>/);
  assert.match(form.innerHTML,/<option value="I">Year I when missing<\/option>/);
  assert.match(node('#ttp-sheet').innerHTML,/Year &amp; Sem:<\/strong> Section 1/);

  form.fields={name:'SSMIET TT Format',semester:'Odd Semester',sharedYear:'I',showMetadata:'on'};
  form.events.input();
  assert.match(node('#ttp-sheet').innerHTML,/Year &amp; Sem:<\/strong> I\/I/);
  form.fields.semester='Even Semester';
  form.events.input();
  node('#ttp-next').events.click();
  assert.match(node('#ttp-sheet').innerHTML,/<h2>Time Table · Section 2<\/h2>/);
  assert.match(node('#ttp-sheet').innerHTML,/Year &amp; Sem:<\/strong> I\/II/);
  form.events.submit({preventDefault(){}});

  const output=node('#tt-print-output');
  let printed='';
  window.print=()=>{printed=output.innerHTML;windowEvents.afterprint();};
  await node('#ttp-print').events.click();
  assert.equal((printed.match(/Year &amp; Sem:<\/strong> I\/II<\/span>/g)||[]).length,10);
  assert.match(printed,/<h2>Time Table · Section 10<\/h2>/);
  assert.match(printed,/Time Table · II Mech<\/h2>.*Year &amp; Sem:<\/strong> II\/IV/);
  assert.match(printed,/Time Table · III ECE<\/h2>.*Year &amp; Sem:<\/strong> III\/VI/);
  node('#ttp-close').events.click();
  Print.open(data,{mode:'classes',entityId:'all'});
  assert.match(node('#ttp-sheet').innerHTML,/Year &amp; Sem:<\/strong> Section 1/);
});

test('the old full-width SSMIET preset opens smaller and allows choosing full width again',()=>{
  const template={name:'SSMIET TT Format',header:'ssmiet',title:'Saved class timetable',headerWidth:100};
  const {Print,node}=browser({last:template.name,templates:[template]});
  const data=C.demo();
  const workspace={mode:'classes',entityId:'c1'};
  Print.open(data,workspace);
  assert.match(node('#ttp-sheet').innerHTML,/style="width:70%"/);
  assert.match(node('#ttp-sheet').innerHTML,/Saved class timetable/);
  const form=node('#ttp-form');
  form.fields=template;
  form.events.submit({preventDefault(){}});
  node('#ttp-close').events.click();
  Print.open(data,workspace);
  assert.match(node('#ttp-sheet').innerHTML,/style="width:100%"/);
});
