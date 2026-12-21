const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../dist/core.js');

function small(){
  const d=C.demo();d.school.periods=4;d.school.breakAfter=2;d.classes=d.classes.slice(0,2);d.teachers=d.teachers.slice(0,2);d.teachers.forEach(t=>t.unavailable=[]);d.rooms=d.rooms.slice(0,2);d.subjects=d.subjects.slice(0,2);d.placements=[];
  d.lessons=[{id:'a',classId:'c1',teacherId:'t1',subjectId:'s1',roomId:'r1',count:4,duration:1},{id:'b',classId:'c2',teacherId:'t1',subjectId:'s2',roomId:'r2',count:4,duration:1},{id:'c',classId:'c1',teacherId:'t2',subjectId:'s2',roomId:'r2',count:4,duration:1}];
  return d;
}
test('older project files get distinct teacher colors after the initial palette is exhausted',()=>{
  const legacy=C.demo();
  legacy.teachers=[...legacy.teachers,...Array.from({length:56},(_,i)=>({id:'staff-'+i,name:'Teacher '+i,unavailable:[]}))];
  for(const teacher of legacy.teachers)delete teacher.color;
  legacy.teachers[2].color='#2563EB';
  const project=C.decodeProjectFile(JSON.stringify(legacy));
  const colors=project.teachers.map(teacher=>teacher.color.toLowerCase());
  assert.ok(colors.every(color=>/^#[0-9a-f]{6}$/.test(color)));
  assert.equal(new Set(colors).size,project.teachers.length);
  assert.equal(project.teachers[2].color,'#2563EB');
  assert.deepEqual(C.decodeProjectFile(C.encodeProjectFile(project)),project);
});
test('sample project is valid and its scheduler never creates conflicts',()=>{
  const d=C.demo();C.validate(d);const result=C.generate(d,{attempts:30,maxMs:4000});d.placements=result.placements;C.validate(d);assert.deepEqual(C.conflicts(d),[]);assert.ok(result.placements.length>80);assert.equal(result.placements.length+result.unplaced.length,C.sessions(d).length);console.log('Sample scheduling:',result.placements.length,'of',C.sessions(d).length,'sessions in',result.elapsed,'ms');
});
test('feasible fixture places every session with no class, teacher, or room overlap',()=>{
  for(let i=0;i<4;i++){const d=small();const result=C.generate(d);d.placements=result.placements;assert.equal(result.unplaced.length,0);assert.deepEqual(C.conflicts(d),[]);}
});
test('class, teacher and fixed room clashes are independently detected',()=>{
  const d=small();d.placements=[{lessonId:'a',occurrence:0,day:0,period:0,locked:false}];
  assert.ok(C.issuesFor(d,d.lessons[1],0,0).includes('Teacher already has a lesson.'));
  assert.ok(C.issuesFor(d,d.lessons[2],0,0).includes('Class already has a lesson.'));
  const l={...d.lessons[1],teacherId:'t2',roomId:'r1'};
  assert.ok(C.issuesFor(d,l,0,0).includes('Room already has a lesson.'));
});
test('a session can be checked at its current position without conflicting with itself',()=>{
  const d=small(),p={lessonId:'a',occurrence:0,day:0,period:0,locked:false};d.placements=[p];assert.deepEqual(C.issuesFor(d,d.lessons[0],0,0,d.placements,p),[]);
});
test('teacher, class and room unavailability are honored',()=>{
  const d=small();d.teachers[0].unavailable=['0:0'];d.classes[0].unavailable=['0:1'];d.rooms[0].unavailable=['0:2'];
  assert.ok(C.issuesFor(d,d.lessons[0],0,0).includes('Teacher is unavailable.'));
  assert.ok(C.issuesFor(d,d.lessons[0],0,1).includes('Class is unavailable.'));
  assert.ok(C.issuesFor(d,d.lessons[0],0,2).includes('Room is unavailable.'));
  d.placements=C.generate(d).placements;assert.deepEqual(C.conflicts(d),[]);
});
test('fixed placements are preserved exactly',()=>{
  const d=small();const p={lessonId:'a',occurrence:0,day:4,period:3,locked:true};d.placements=[p];const result=C.generate(d);assert.deepEqual(result.placements.find(x=>x.lessonId==='a'&&x.occurrence===0),p);
});
test('conflicting locked placements fail without modifying original data',()=>{
  const d=small();d.placements=[{lessonId:'a',occurrence:0,day:0,period:0,locked:true},{lessonId:'b',occurrence:0,day:0,period:0,locked:true}];const before=JSON.stringify(d);assert.throws(()=>C.generate(d),/locked lesson conflicts/);assert.equal(JSON.stringify(d),before);
});
test('double sessions cannot cross a break or extend outside the day',()=>{
  const d=small();d.lessons[0].duration=2;
  assert.ok(C.issuesFor(d,d.lessons[0],0,1).some(x=>x.includes('break')));
  assert.ok(C.issuesFor(d,d.lessons[0],0,3).some(x=>x.includes('outside')));
  assert.deepEqual(C.issuesFor(d,d.lessons[0],0,0),[]);
  d.placements=C.generate(d).placements;assert.deepEqual(C.conflicts(d),[]);
});
test('infeasible capacity yields an honest partial schedule and unplaced sessions',()=>{
  const d=small();d.school.days=['Monday'];d.school.periods=2;d.school.breakAfter=0;d.lessons=d.lessons.slice(0,1);d.lessons[0].count=3;
  const result=C.generate(d,{attempts:3});assert.equal(result.placements.length,2);assert.equal(result.unplaced.length,1);d.placements=result.placements;assert.deepEqual(C.conflicts(d),[]);
});
test('unset room means no dedicated room constraint',()=>{
  const d=small();d.lessons[1].roomId='';d.lessons[1].teacherId='t2';d.placements=[{lessonId:'a',occurrence:0,day:0,period:0,locked:false}];assert.deepEqual(C.issuesFor(d,d.lessons[1],0,0),[]);
});
test('shared rooms allow different classes in the same period and honor other constraints',()=>{
  const d=small();
  Object.assign(d.school,{days:['Monday'],periods:1,breakAfter:0});
  const [first,second]=d.lessons;
  Object.assign(first,{count:1});
  Object.assign(second,{count:1,roomId:'r1',teacherId:'t2'});
  d.lessons=[first,second];
  assert.equal(C.generate(d).placements.length,1);
  d.rooms[0].shared=true;
  d.placements=C.generate(d).placements;
  assert.equal(d.placements.length,2);
  assert.ok(d.placements.every(p=>p.day===0&&p.period===0));
  assert.deepEqual(C.conflicts(d),[]);
  assert.equal(C.decodeProjectFile(C.encodeProjectFile(d)).rooms[0].shared,true);
  const occupied=d.placements.filter(p=>p.lessonId===first.id);
  assert.deepEqual(C.issuesFor(d,{...second,teacherId:'t1'},0,0,occupied),['Teacher already has a lesson.']);
  assert.ok(C.issuesFor(d,{...second,classId:first.classId},0,0,occupied).includes('Class already has a lesson.'));
  d.rooms[0].unavailable=['0:0'];
  assert.deepEqual(C.issuesFor(d,second,0,0,occupied),['Room is unavailable.']);
});
test('import validation rejects malformed projects and invalid references',()=>{
  assert.throws(()=>C.validate({}),/TT project/);
  const cases=[d=>d.lessons[0].teacherId='missing',d=>d.lessons[0].count=0,d=>d.subjects[0].color='red;position:fixed',d=>d.school.periods=99,d=>d.teachers[0].unavailable=['8:0'],d=>d.school.start='99:99',d=>d.school.start='23:00',d=>d.classes[1].id=d.classes[0].id];
  for(const mutate of cases){const d=small();mutate(d);assert.throws(()=>C.validate(d));}
});
test('duplicate occurrence placements are rejected',()=>{
  const d=small(),p={lessonId:'a',occurrence:0,day:0,period:0,locked:false};d.placements=[p,{...p,day:1}];assert.throws(()=>C.validate(d),/duplicated/);
});
test('project backup roundtrip retains data and lock state',()=>{
  const d=small();d.placements=[{lessonId:'a',occurrence:0,day:0,period:0,locked:true}];assert.deepEqual(C.validate(JSON.parse(JSON.stringify(d))),d);
});
test('CSV escapes commas, quotes and spreadsheet formulas',()=>{
  const d=small();d.classes[0].name='=SUM(1,2)';d.subjects[0].name='Physics, "Lab"';d.placements=[{lessonId:'a',occurrence:0,day:0,period:0,locked:true}];const csv=C.csv(d);assert.ok(csv.includes('"\'=SUM(1,2)"'));assert.ok(csv.includes('"Physics, ""Lab"""'));assert.ok(csv.includes('"Yes"'));
});
test('period times include a break only after the configured period',()=>{
  const d=small();assert.deepEqual(C.periodTime(d.school,0),{start:'08:30',end:'09:15'});assert.deepEqual(C.periodTime(d.school,2),{start:'10:20',end:'11:05'});
});
test('individual period timings keep exact start and end times and support both clock formats',()=>{
  const d=small();
  d.school.periodTimings=[{start:'10:50',end:'11:35'},{start:'11:35',end:'12:20'},{start:'12:40',end:'13:15'},{start:'13:15',end:'14:05'}];
  d.school.timeFormat='12h';
  C.validate(d);
  assert.deepEqual(C.periodTime(d.school,2),{start:'12:40',end:'13:15'});
  assert.deepEqual(C.periodTime(d.school,1,d.school.timeFormat),{start:'11:35 AM',end:'12:20 PM'});
  assert.deepEqual(C.periodTime(d.school,3,'12h'),{start:'1:15 PM',end:'2:05 PM'});
  d.placements=[{lessonId:'a',occurrence:0,day:0,period:2,locked:false}];
  assert.match(C.csv(d),/"12:40","13:15"/);
  const invalid=C.clone(d);
  invalid.school.periodTimings[2].start='12:30';
  assert.throws(()=>C.validate(invalid),/Leave 20 minutes after Period 2/);
  invalid.school.periodTimings[2].start='12:10';
  assert.throws(()=>C.validate(invalid),/Period 3 starts before Period 2 ends/);
  invalid.school.periodTimings.pop();
  assert.throws(()=>C.validate(invalid),/every period/);
});
test('a four-period lab can run with another batch but reserves both teachers and every period',()=>{
  const d=small();
  Object.assign(d.school,{periods:7,breakAfter:3});
  d.classes[0].batches=['Batch A','Batch B'];
  d.teachers.push({id:'t3',name:'Third teacher',unavailable:[]});
  const [lab,otherClass,parallel]=d.lessons;
  Object.assign(lab,{batch:'Batch A',teacherIds:['t1','t2'],duration:4,count:1});
  Object.assign(parallel,{batch:'Batch B',teacherId:'t3',count:1});
  Object.assign(otherClass,{teacherId:'t2',roomId:''});
  const card={lessonId:lab.id,occurrence:0};
  C.validate(d);
  d.teachers[1].unavailable=['0:5'];
  assert.throws(()=>C.placeCard(d,card,0,2),/Teacher is unavailable/);
  d.teachers[1].unavailable=[];
  d.placements=C.placeCard(d,card,0,2);
  d.placements=C.placeCard(d,{lessonId:parallel.id,occurrence:0},0,3);
  assert.deepEqual(C.conflicts(d),[]);
  assert.match(C.issuesFor(d,otherClass,0,5).join(' '),/Teacher already/);
  assert.deepEqual(C.issuesFor(d,otherClass,0,6),[]);
  assert.match(C.issuesFor(d,{...parallel,batch:''},0,4).join(' '),/Class already/);
  assert.match(C.issuesFor(d,{...parallel,batch:'Batch A'},0,4).join(' '),/Class already/);
  assert.match(C.csv(d),/"Ananya Sharma, David Thomas","Room 101","No","Batch A"/);
});
test('multiple breaks accumulate in period times and CSV exports',()=>{
  const d=small();d.school.periods=7;d.school.breaks=[{name:'Lunch',after:5,minutes:30},{name:'Tea',after:2,minutes:10}];C.validate(d);
  assert.deepEqual(C.breaksFor(d.school).map(b=>b.name),['Tea','Lunch']);
  assert.deepEqual(C.periodTime(d.school,2),{start:'10:10',end:'10:55'});assert.deepEqual(C.periodTime(d.school,5),{start:'12:55',end:'13:40'});
  d.placements=[{lessonId:'a',occurrence:0,day:0,period:5,locked:false}];assert.ok(C.csv(d).includes('"12:55","13:40"'));
});
test('automatic generation favors a parallel four-period lab when both batches and resources are free',()=>{
  const d=small();
  Object.assign(d.school,{periods:7,breakAfter:3});
  d.classes[0].batches=['Batch A','Batch B'];
  const first={...d.lessons[0],batch:'Batch A',duration:4,count:1};
  const second={...d.lessons[2],batch:'Batch B',duration:4,count:1};
  d.lessons=[first,second];
  d.placements=[{lessonId:first.id,occurrence:0,day:2,period:2,locked:true}];
  const result=C.generate(d);
  assert.deepEqual(result.unplaced,[]);
  assert.deepEqual(result.placements[1],{lessonId:second.id,occurrence:0,day:2,period:2,locked:false});
});
test('manual placement and generation can use periods 5 and 6 across lunch',()=>{
  const d=small();
  Object.assign(d.school,{days:['Monday'],periods:7,breaks:[{name:'Tea',after:2,minutes:10},{name:'Lunch Break',after:5,minutes:30}]});
  d.lessons=[{...d.lessons[0],count:1,duration:2}];
  const card={lessonId:'a',occurrence:0};
  const expected=[{...card,day:0,period:4,locked:false}];
  assert.throws(()=>C.placeCard(d,card,0,1),/break/);
  assert.equal(C.cardSlots(d,card)[4].available,true);
  assert.deepEqual(C.placeCard(d,card,0,4),expected);
  for(const [resource,label] of [[d.classes[0],'Class'],[d.teachers[0],'Teacher'],[d.rooms[0],'Room']]){
    resource.unavailable=['0:5'];
    assert.match(C.issuesFor(d,d.lessons[0],0,4).join(' '),new RegExp(label+' is unavailable'));
    resource.unavailable=[];
  }
  d.classes[0].unavailable=['0:0','0:1','0:2','0:3','0:6'];
  assert.deepEqual(C.generate(d).placements,expected);
  assert.deepEqual(C.conflicts({...d,placements:expected}),[]);
});
test('three to five periods can cross multiple breaks and still fit within the day',()=>{
  for(const duration of [3,4,5]){
    const d=small();
    Object.assign(d.school,{days:['Monday'],periods:5,breaks:[{after:1,minutes:15},{after:3,minutes:30}]});
    d.lessons=[{...d.lessons[0],count:1,duration}];
    const card={lessonId:'a',occurrence:0};
    assert.ok(C.cardSlots(d,card)[0].available);
    assert.throws(()=>C.placeCard(d,card,0,5-duration+1),/outside the school day/);
    d.placements=C.generate(d).placements;
    assert.equal(d.placements.length,1);
    assert.deepEqual(C.conflicts(d),[]);
    if(duration===5)assert.match(C.csv(d),/"08:30","13:00"/);
  }
});
test('break validation rejects duplicated positions, invalid lengths, and overnight school days',()=>{
  for(const breaks of [[{name:'A',after:1,minutes:10},{name:'B',after:1,minutes:20}],[{after:0,minutes:10}],[{after:4,minutes:10}],[{after:1,minutes:0}],[{after:1,minutes:121}],null]){const d=small();d.school.breaks=breaks;assert.throws(()=>C.validate(d));}
  const d=small();d.school.start='20:00';d.school.breaks=[{name:'Tea',after:1,minutes:60},{name:'Lunch',after:3,minutes:60}];assert.throws(()=>C.validate(d),/midnight/);
});
test('old single-break projects still work, zero breaks overrides legacy fields, and canonical multi-break projects roundtrip',()=>{
  const d=small();assert.equal(C.breaksFor(d.school).length,1);d.school.breaks=[];assert.equal(C.breaksFor(d.school).length,0);assert.equal(C.periodTime(d.school,2).start,'10:00');
  d.school.breaks=[{name:'Tea',after:1,minutes:10},{name:'Lunch',after:3,minutes:30}];delete d.school.breakAfter;delete d.school.breakMinutes;assert.deepEqual(C.validate(JSON.parse(JSON.stringify(d))),d);
});
