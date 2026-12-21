const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const C=require('../dist/core.js');
function fixture(){const d=C.demo();d.lessons=d.lessons.filter(l=>['l0-0','l0-1','l1-0'].includes(l.id));d.placements=[{lessonId:'l1-0',occurrence:0,day:0,period:0,locked:false},{lessonId:'l0-1',occurrence:0,day:0,period:1,locked:false}];return d;}
const q={lessonId:'l0-0',occurrence:0};
test('selected card maps teacher engagement in another class, class engagement, blocked hours, and free hours',()=>{
  const d=fixture(),map=C.cardSlots(d,q),slot=(day,period)=>map.find(s=>s.day===day&&s.period===period);
  assert.equal(map.length,35);assert.equal(slot(0,0).available,false);assert.ok(slot(0,0).reasons.includes('Teacher already has a lesson.'));
  assert.equal(slot(0,1).available,false);assert.ok(slot(0,1).reasons.includes('Class already has a lesson.'));
  assert.equal(slot(0,6).available,false);assert.ok(slot(0,6).reasons.includes('Teacher is unavailable.'));
  assert.equal(slot(1,0).available,true);
});
test('room conflicts and room/class blocked periods are included in mapping',()=>{
  const d=fixture();d.lessons.find(l=>l.id==='l1-0').teacherId='t3';d.lessons.find(l=>l.id==='l1-0').roomId='r1';d.rooms[0].unavailable=['1:1'];d.classes[0].unavailable=['1:2'];
  const slots=C.cardSlots(d,q);assert.ok(slots.find(s=>s.day===0&&s.period===0).reasons.includes('Room already has a lesson.'));assert.ok(slots.find(s=>s.day===1&&s.period===1).reasons.includes('Room is unavailable.'));assert.ok(slots.find(s=>s.day===1&&s.period===2).reasons.includes('Class is unavailable.'));
});
test('manual placement is immutable, rejects red slots, and never duplicates a session',()=>{
  const d=fixture(),before=JSON.stringify(d);assert.throws(()=>C.placeCard(d,q,0,0),/Teacher/);assert.equal(JSON.stringify(d),before);
  const first={...d,placements:C.placeCard(d,q,1,0)},moved={...first,placements:C.placeCard(first,q,2,1)};
  assert.equal(first.placements.length,d.placements.length+1);assert.equal(moved.placements.filter(p=>p.lessonId===q.lessonId&&p.occurrence===0).length,1);assert.deepEqual(C.conflicts(moved),[]);assert.equal(JSON.stringify(d),before);
});
test('moving a card ignores its own old occupied hours but not another session',()=>{
  const d=fixture();d.placements=C.placeCard(d,q,1,0);const current=C.cardSlots(d,q).find(s=>s.day===1&&s.period===0);assert.equal(current.current,true);assert.equal(current.available,true);
  assert.equal(C.cardSlots(d,{...q,occurrence:1}).find(s=>s.day===1&&s.period===0).available,false);
});
test('double-period maps require the entire duration and reject breaks and end-of-day overflow',()=>{
  const d=fixture();d.lessons[0].duration=2;const slots=C.cardSlots(d,q);
  assert.ok(slots.find(s=>s.day===1&&s.period===2).reasons.some(r=>r.includes('break')));assert.ok(slots.find(s=>s.day===1&&s.period===6).reasons.some(r=>r.includes('outside')));
  d.teachers[0].unavailable.push('1:1');assert.equal(C.cardSlots(d,q).find(s=>s.day===1&&s.period===0).available,false);
});
test('locked cards cannot be moved or returned to the tray',()=>{
  const d=fixture();d.placements=C.placeCard(d,q,1,0);d.placements.find(p=>p.lessonId===q.lessonId).locked=true;
  assert.throws(()=>C.placeCard(d,q,2,0),/locked/);assert.throws(()=>C.unplaceCard(d,q),/Unlock/);assert.equal(C.cardSlots(d,q).filter(s=>s.available).length,1);assert.equal(C.placeCard(d,q,1,0).length,d.placements.length);
});
test('returning a card makes that exact occurrence available without deleting requirements',()=>{
  const d=fixture();d.placements=C.placeCard(d,q,1,0);const next={...d,placements:C.unplaceCard(d,q)};assert.equal(C.sessions(next).length,C.sessions(d).length);assert.equal(next.placements.length,d.placements.length-1);assert.ok(!C.cardFor(next,q).placement);
});
test('malformed cards and slot coordinates are rejected',()=>{
  const d=fixture();for(const card of [{lessonId:'missing',occurrence:0},{...q,occurrence:99},{...q,occurrence:-1}])assert.throws(()=>C.cardSlots(d,card));
  for(const [day,period] of [[NaN,0],[1.5,1],[-1,0],[0,100]])assert.throws(()=>C.placeCard(d,q,day,period));
});
function app(initial,zoomPreference=null,sample,browserApis={}){
  const nodes=new Map(),events={},downloads=[],downloadUrls=new Map(),storage=new Map([['tt-planner-v1',JSON.stringify(initial)]]);if(zoomPreference!==null)storage.set('tt-workspace-zoom-v1',String(zoomPreference));
  const node=s=>{if(!nodes.has(s))nodes.set(s,{innerHTML:'',textContent:'',open:false,listeners:{},addEventListener(type,fn){this.listeners[type]=fn;},showModal(){this.open=true;},close(){this.open=false;},scrollIntoView(){},focus(){},setSelectionRange(){},click(){this.clicked=true;},classList:{add(){},remove(){}}});return nodes.get(s);};
  class TestFormData{constructor(form){this.values=form.values||{};}get(k){const v=this.values[k];return Array.isArray(v)?v[0]??null:v??null;}getAll(k){const v=this.values[k];return v===undefined?[]:Array.isArray(v)?v:[v];}has(k){return Object.hasOwn(this.values,k);}}
  const context={TTCore:C,console,FormData:TestFormData,Blob,...browserApis,URL:{createObjectURL(blob){const url='blob:download-'+downloadUrls.size;downloadUrls.set(url,blob);return url;},revokeObjectURL:url=>downloadUrls.delete(url)},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},document:{documentElement:{dataset:{}},querySelector:node,querySelectorAll:()=>[],addEventListener:(type,fn)=>events[type]=fn,createElement:()=>({click(){downloads.push({filename:this.download,blob:downloadUrls.get(this.href)});},remove(){}}),body:{appendChild(){}}},setTimeout:()=>0,clearTimeout(){},confirm:()=>true};context.window=context;
  if(sample)context.TTExample=sample;
  vm.createContext(context);for(const f of ['grid.js','workspace.js','app.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f),'utf8'),context,{filename:f});
  const target=dataset=>({dataset,hasAttribute:()=>false,closest(){return this;}});
  return {node,events,downloads,click:dataset=>events.click({target:target(dataset)}),target,html:()=>node('#app').innerHTML,workingCopy:()=>JSON.parse(storage.get('tt-planner-v1')),data:()=>{const {myTTLocalFile,...project}=JSON.parse(storage.get('tt-planner-v1'));return project;},zoom:()=>storage.get('tt-workspace-zoom-v1'),theme:()=>context.document.documentElement.dataset.theme,savedTheme:()=>storage.get('tt-interface-theme-v1')};
}
test('the toolbar saves the theme and Settings puts New school in the first sidebar panel',()=>{
  const a=app(fixture());
  const change=value=>a.events.change({target:{id:'interface-theme-select',value}});
  assert.equal(a.theme(),'blue');
  const toolbar=a.html().match(/<select id="interface-theme-select"[^>]*>(.*?)<\/select>/)[1];
  assert.equal((toolbar.match(/<option /g)||[]).length,5);
  assert.match(toolbar,/<option value="blue" selected>Classic Blue/);
  const project=a.workingCopy();
  change('dark');
  assert.equal(a.theme(),'dark');
  assert.equal(a.savedTheme(),'dark');
  change('invalid');
  assert.equal(a.theme(),'dark');
  a.click({page:'settings'});
  assert.match(a.html(),/<option value="dark" selected>Dark Slate/);
  const sidebar=a.html().split('class="settings-sidebar"')[1];
  assert.match(sidebar,/^><section[^>]*><h2>New school<\/h2>.*?data-action="new-school"/);
  assert.doesNotMatch(sidebar,/Appearance|A fresh start/);
  change('teal');
  assert.equal(a.savedTheme(),'teal');
  assert.deepEqual(a.workingCopy(),project);
});
test('the lesson editor only dismisses a click that starts and ends on the backdrop',()=>{
  const a=app(fixture());
  a.click({page:'lessons'});
  a.click({action:'add'});
  const dialog=a.node('#editor');
  dialog.getBoundingClientRect=()=>({left:100,right:500,top:100,bottom:500});
  const backdrop={target:dialog,clientX:70,clientY:200,isPrimary:true,button:0};
  const count=a.node('#f-count');
  count.value='3';
  dialog.listeners.pointerdown({...backdrop,target:count,clientX:250});
  dialog.listeners.click(backdrop);
  assert.equal(dialog.open,true);
  assert.equal(count.value,'3');

  dialog.listeners.pointerdown(backdrop);
  dialog.listeners.pointercancel();
  dialog.listeners.click(backdrop);
  assert.equal(dialog.open,true);

  dialog.listeners.pointerdown(backdrop);
  dialog.listeners.click(backdrop);
  assert.equal(dialog.open,false);
});
test('Save project as downloads a named .dtt that opens with locked placements and unplaced cards intact',async()=>{
  const project=fixture();project.school.name='Mechanical Department';project.placements[0].locked=true;
  const a=app(project);
  a.click({action:'backup'});
  assert.match(a.node('#dialog-content').innerHTML,/Save project as/);
  const submit=filename=>a.node('#save-project-form').listeners.submit({preventDefault(){},target:{values:{filename}}});
  submit('bad/name');
  assert.match(a.node('#save-project-error').textContent,/valid file name/);
  assert.equal(a.downloads.length,0);
  submit('Mechanical Semester 1.DTT');
  assert.equal(a.downloads.length,1);
  const [{filename,blob}]=a.downloads;
  assert.equal(filename,'Mechanical Semester 1.dtt');
  assert.equal(JSON.parse(await blob.text()).format,'DTT');

  const b=app(C.demo());
  b.click({action:'import'});
  assert.equal(b.node('#import-file').clicked,true);
  await b.node('#import-file').listeners.change({target:{files:[blob]}});
  assert.deepEqual(b.data(),project);
  assert.match(b.html(),/<option value="all" selected>All Classes<\/option>/);
  assert.match(b.html(),/data-card="l0-0"/);
});
function projectHandle(name,project){
  let file=new Blob([C.encodeProjectFile(project)]),writes=0,requested=0;
  return {
    name,getFile:async()=>file,
    async requestPermission({mode}){assert.equal(mode,'readwrite');requested++;return 'granted';},
    async createWritable({mode}){
      assert.equal(mode,'exclusive');
      let pending;
      return {async write(blob){pending=blob;},async close(){file=pending;writes++;},async abort(){}};
    },
    async contents(){return C.decodeProjectFile(await file.text());},
    writes:()=>writes,permissions:()=>requested
  };
}
test('Save project as suggests a padded local timestamp and Save rewrites the same file',async()=>{
  const project=fixture();
  const handle=projectHandle('myTT_20260102_0304.dtt',project);
  const FixedDate=class extends Date{constructor(){super(2026,0,2,3,4);}};
  let pickers=0;
  const a=app(project,null,undefined,{Date:FixedDate,async showSaveFilePicker(options){
    assert.equal(options.suggestedName,handle.name);
    pickers++;
    return handle;
  }});
  a.click({action:'save'});
  assert.match(a.node('#dialog-content').innerHTML,/value="myTT_20260102_0304\.dtt"/);
  await a.node('#save-project-form').listeners.submit({preventDefault(){},target:{values:{filename:handle.name}}});
  assert.equal(handle.writes(),1);
  assert.match(a.html(),/myTT_20260102_0304\.dtt/);
  a.click({page:'rooms'});
  a.click({moveRecord:project.rooms[0].id,step:'1'});
  await a.click({action:'save'});
  assert.equal(pickers,1);
  assert.equal(handle.writes(),2);
  assert.equal(handle.permissions(),1);
  assert.equal(a.downloads.length,0);
  assert.deepEqual(await handle.contents(),a.data());
});
test('Open attaches a .dtt for Save and New in the Project bar starts a separate school',async()=>{
  const handle=projectHandle('Semester timetable.dtt',fixture());
  const a=app(C.demo(),null,undefined,{async showOpenFilePicker(){return [handle];}});
  await a.click({action:'import'});
  a.click({page:'classes'});
  a.click({moveRecord:a.data().classes[0].id,step:'1'});
  await a.click({action:'save'});
  assert.equal(handle.writes(),1);
  assert.deepEqual(await handle.contents(),a.data());
  const projectTools=a.html().split('<span class="ribbon-label">PROJECT</span>')[0];
  assert.match(projectTools,/data-action="new-school"[^>]*>.*<span>New<\/span>.*data-action="import"/);
  a.click({action:'new-school'});
  assert.match(a.html(),/<h1>School settings<\/h1>/);
  assert.match(a.html(),/name="name"[^>]*value="My School"/);
  for(const entries of ['teachers','classes','subjects','rooms','lessons','placements'])assert.deepEqual(a.data()[entries],[]);
  assert.equal(a.workingCopy().myTTLocalFile,undefined);
  await a.click({action:'save'});
  assert.equal(handle.writes(),1);
  assert.match(a.node('#dialog-content').innerHTML,/Save project as/);
});

test('Save reconnects a missing handle to the remembered name and keeps browser edits',async()=>{
  const name='Mechanical timetable.dtt';
  const current=fixture();
  const expected=projectHandle(name,fixture());
  const different=projectHandle('Other timetable.dtt',fixture());
  let selected=different;
  const a=app({...current,myTTLocalFile:{id:'missing',name}},null,undefined,{
    async showOpenFilePicker(){return [selected];},
    async showSaveFilePicker(){throw new Error('Save must not choose a new name');}
  });

  a.click({page:'rooms'});
  a.click({moveRecord:current.rooms[0].id,step:'1'});
  await a.click({action:'save'});
  assert.match(a.node('#dialog-content').innerHTML,/Reconnect project file/);
  assert.match(a.node('#dialog-content').innerHTML,/Mechanical timetable\.dtt/);
  await a.click({action:'save-to-existing'});
  assert.equal(different.writes(),0);
  assert.match(a.node('#toast').textContent,/Choose Mechanical timetable\.dtt/);

  selected=expected;
  await a.click({action:'save-to-existing'});
  assert.equal(expected.writes(),1);
  assert.deepEqual(await expected.contents(),a.data());
  assert.equal(a.workingCopy().myTTLocalFile.name,name);
  assert.equal(Object.hasOwn(await expected.contents(),'myTTLocalFile'),false);
});

test('Open accepts the legacy sample and leaves it loaded if the next project has an unsupported version',async()=>{
  const a=app(fixture());
  const backup=fs.readFileSync(path.join(__dirname,'../SSM-sample-project.json'),'utf8');
  const open=content=>a.node('#import-file').listeners.change({target:{files:[new Blob([content])]}});
  await open(backup);
  assert.deepEqual(a.data(),C.assignTeacherColors(JSON.parse(backup)));
  await open(JSON.stringify({format:'DTT',version:2,project:fixture()}));
  assert.match(a.node('#toast').textContent,/cannot open that \.dtt file version/);
  assert.deepEqual(a.data(),C.assignTeacherColors(JSON.parse(backup)));
});
test('class, teacher, subject, and room arrows save order while keeping lessons and placements intact',async()=>{
  const initial=fixture();
  initial.placements[0].locked=true;
  const a=app(initial);
  const expected=C.clone(initial);
  for(const kind of ['classes','teachers','subjects','rooms']){
    const records=expected[kind];
    const first=records[0],second=records[1];
    a.click({page:kind});
    assert.match(a.html(),/data-step="-1"[^>]+ disabled/);
    a.click({moveRecord:first.id,step:'-1'});
    assert.deepEqual(a.data(),expected);
    a.click({moveRecord:first.id,step:'1'});
    [records[0],records[1]]=[second,first];
    assert.deepEqual(a.data(),expected);
  }
  a.click({page:'lessons'});
  assert.doesNotMatch(a.html(),/data-move-record/);
  a.click({page:'timetable'});
  const rows=[...a.html().matchAll(/data-class-row="([^"]+)"/g)].map(row=>row[1]);
  assert.deepEqual(rows,expected.classes.map(item=>item.id));
  for(const mode of ['teachers','rooms']){
    a.click({mode});
    const select=a.html().match(/<select id="entity-select">([\s\S]*?)<\/select>/)[1];
    const options=[...select.matchAll(/<option value="([^"]+)"/g)].map(option=>option[1]);
    assert.deepEqual(options,['all',...expected[mode].map(item=>item.id)]);
  }
  a.click({action:'backup'});
  a.node('#save-project-form').listeners.submit({preventDefault(){},target:{values:{filename:'Reordered'}}});
  const reopened=C.decodeProjectFile(await a.downloads[0].blob.text());
  assert.deepEqual(reopened,expected);
});
test('moving a filtered row swaps only matching records and stops at the visible boundaries',()=>{
  const initial=fixture();
  const [first,hidden,third]=initial.subjects;
  first.shortName='Filtered one';
  third.shortName='Filtered two';
  const a=app(initial);
  a.click({page:'subjects'});
  a.events.input({target:{id:'search',value:'filtered',selectionStart:8}});
  a.click({moveRecord:first.id,step:'1'});
  assert.deepEqual(a.data().subjects.slice(0,3).map(item=>item.id),[third.id,hidden.id,first.id]);
  a.click({moveRecord:first.id,step:'1'});
  assert.deepEqual(a.data().subjects.slice(0,3).map(item=>item.id),[third.id,hidden.id,first.id]);
  a.click({moveRecord:first.id,step:'-1'});
  assert.deepEqual(a.data(),initial);
});

test('Settings saves a separate snapshot of the active timetable and Load Sample restores it',()=>{
  const d=fixture();
  d.school.name='My updated timetable';
  d.placements[0].locked=true;
  const a=app({...d,myTTLocalFile:{id:'project-link',name:'Working timetable.dtt'}});
  a.click({page:'settings'});
  assert.match(a.html(),/data-action="save-sample"[^>]*>[\s\S]*?Save as sample<\/button>/);
  a.click({action:'save-sample'});
  assert.match(a.html(),/Saved sample · My updated timetable · 2 placed cards/);
  assert.deepEqual(a.data(),d);
  assert.equal(a.workingCopy().myTTLocalFile.name,'Working timetable.dtt');
  a.click({page:'timetable'});
  a.click({action:'unlock-all'});
  assert.equal(a.data().placements[0].locked,false);
  a.click({page:'settings'});
  a.click({action:'load-demo'});
  assert.deepEqual(a.data(),d);
  assert.equal(a.workingCopy().myTTLocalFile,undefined);
});
test('Load Sample restores the same project as the bundled .dtt file',()=>{
  const sample=C.decodeProjectFile(fs.readFileSync(path.join(__dirname,'../SSM-sample-project.dtt'),'utf8'));
  const demoScript=fs.readFileSync(path.join(__dirname,'../dist/demo.js'),'utf8');
  const browser={window:{}};
  vm.runInNewContext(demoScript,browser);
  const a=app(fixture(),null,browser.window.TTExample);
  a.click({page:'settings'});
  assert.match(a.html(),/data-action="load-demo"[^>]*>[\s\S]*?Load Sample<\/button>/);
  a.click({action:'load-demo'});
  assert.deepEqual(a.data(),sample);
  assert.match(a.html(),/<option value="all" selected>All Classes<\/option>/);
});
test('click-to-place shows green/red mapping, blocks occupied slots, persists a valid placement, and supports undo/redo',()=>{
  const a=app(fixture());assert.ok(a.html().includes('desktop-titlebar'));assert.ok(a.html().includes('Unplaced cards'));assert.ok(a.html().includes('data-card="l0-0"'));
  a.click({card:q.lessonId,occurrence:'0'});assert.ok(a.html().includes('slot-free'));assert.ok(a.html().includes('slot-busy'));assert.ok(a.html().includes('Teacher already has a lesson.'));
  a.click({dropSlot:'0:0'});assert.equal(a.data().placements.length,2);
  a.click({dropSlot:'1:0'});assert.equal(a.data().placements.length,3);assert.deepEqual(C.conflicts(a.data()),[]);
  a.click({action:'undo'});assert.equal(a.data().placements.length,2);a.click({action:'redo'});assert.equal(a.data().placements.length,3);
});
test('card selection follows the correct class and card creation preserves existing placements',()=>{
  const a=app(fixture());a.events.change({target:{id:'entity-select',value:'c1'}});
  a.click({action:'prepare-cards'});assert.equal(a.data().placements.length,2);a.click({card:'l1-0',occurrence:'1'});assert.ok(a.html().includes('<option value="c2" selected>9 B</option>'));
});
test('bulk returning cards preserves locked placements and supports undo',()=>{
  const d=fixture();d.placements[0].locked=true;const a=app(d);a.click({action:'return-unlocked'});assert.equal(a.data().placements.length,1);assert.equal(a.data().placements[0].locked,true);a.click({action:'undo'});assert.deepEqual(a.data().placements,d.placements);
});
test('unlock all cards keeps the schedule in place and undo restores its locks',()=>{
  const d=fixture();d.placements.forEach(p=>{p.locked=true;});
  d.placements.push({lessonId:'l0-0',occurrence:0,day:2,period:0,locked:false});
  const a=app(d);
  assert.match(a.html(),/data-action="unlock-all" >/);
  a.click({action:'unlock-all'});
  assert.deepEqual(a.data().placements,d.placements.map(p=>({...p,locked:false})));
  assert.match(a.html(),/data-action="unlock-all" disabled/);
  a.click({action:'undo'});
  assert.deepEqual(a.data().placements,d.placements);
});
test('drag/drop uses the same placement checks as click-to-place',()=>{
  const a=app(fixture()),transfer={setData(){}};
  a.events.dragstart({target:a.target({card:q.lessonId,occurrence:'0'}),dataTransfer:transfer});
  let prevented=false;a.events.dragover({target:a.target({cell:'0:0'}),dataTransfer:transfer,preventDefault(){prevented=true;}});assert.equal(prevented,true);assert.equal(transfer.dropEffect,'none');
  a.events.drop({target:a.target({cell:'0:0'}),preventDefault(){}});assert.equal(a.data().placements.length,2);
  a.events.dragstart({target:a.target({card:q.lessonId,occurrence:'0'}),dataTransfer:transfer});
  a.events.drop({target:a.target({cell:'1:0'}),preventDefault(){}});assert.equal(a.data().placements.length,3);assert.deepEqual(C.conflicts(a.data()),[]);
});
test('selected-card lock and return controls enforce locks without losing cards',()=>{
  const d=fixture();d.placements=C.placeCard(d,q,1,0);const a=app(d);a.click({card:q.lessonId,occurrence:'0'});a.click({action:'selected-lock'});assert.ok(a.data().placements.find(p=>p.lessonId===q.lessonId).locked);
  a.click({action:'selected-unplace'});assert.equal(a.data().placements.length,3);a.click({action:'selected-lock'});a.click({action:'selected-unplace'});assert.equal(a.data().placements.length,2);
});
test('zoom controls change grid and tray scale while preserving selected-card mapping and project data',()=>{
  const d=fixture(),a=app(d);
  assert.match(a.html(),/EDIT & OUTPUT<\/span><\/div><div class="ribbon-group zoom-group">/);
  a.click({card:q.lessonId,occurrence:'0'});a.click({action:'zoom-out'});
  assert.equal(a.zoom(),'90');assert.ok(a.html().includes('style="zoom:0.9;min-width:'));assert.ok(a.html().includes('class="tray-zoom" style="zoom:0.9"'));assert.ok(a.html().includes('has-selection'));assert.ok(a.html().includes('slot-free'));
  a.click({action:'zoom-in'});assert.equal(a.zoom(),'100');a.events.change({target:{id:'workspace-zoom',value:'125'}});assert.equal(a.zoom(),'125');assert.deepEqual(a.data(),d);
});
test('fit width uses the available grid width, preferences restore, and zoom stays bounded',()=>{
  const a=app(fixture(),75);assert.ok(a.html().includes('style="zoom:0.75;min-width:'));
  a.events.change({target:{id:'entity-select',value:'c1'}});
  a.node('.schedule-scroll').clientWidth=480;a.click({action:'zoom-fit'});assert.equal(a.zoom(),'50');
  a.events.change({target:{id:'workspace-zoom',value:'999'}});assert.equal(a.zoom(),'200');a.click({action:'zoom-in'});assert.equal(a.zoom(),'200');
  a.events.change({target:{id:'workspace-zoom',value:'10'}});a.click({action:'zoom-out'});assert.equal(a.zoom(),'10');
  assert.ok(app(fixture(),'invalid').html().includes('style="zoom:1;min-width:'));
});
test('All Classes is the default and has class rows, grouped day headers, and numbered period columns',()=>{
  const a=app(fixture());
  assert.match(a.html(),/<select id="entity-select"><option value="all" selected>All Classes<\/option>/);
  const table=a.html().match(/<table class="timetable manual-grid all-classes-grid"[\s\S]*?<\/table>/)[0];
  assert.equal((table.match(/scope="colgroup"/g)||[]).length,5);assert.ok(table.includes('rowspan="2"'));assert.ok(table.includes('>Class</th>'));
  const rows=[...table.matchAll(/<tr data-class-row="([^"]+)">([\s\S]*?)<\/tr>/g)];assert.equal(rows.length,4);
  for(const [index,row] of rows.entries()){assert.equal(row[1],'c'+(index+1));assert.equal((row[2].match(/data-cell=/g)||[]).length,35);assert.equal((row[2].match(/class="break-column"/g)||[]).length,5);assert.ok(row[2].includes('data-cell="4:6" data-class-id="c'+(index+1)+'"'));}
  assert.equal((table.match(/title="Monday · Period/g)||[]).length,7);
  a.events.change({target:{id:'entity-select',value:'c2'}});
  assert.match(a.html(),/<select id="entity-select"><option value="all" >All Classes<\/option>/);
  assert.match(a.html(),/<option value="c2" selected>9 B<\/option>/);
  a.click({mode:'teachers'});
  assert.match(a.html(),/<select id="entity-select"><option value="all" selected>All teachers<\/option>/);
  a.events.change({target:{id:'entity-select',value:'t1'}});
  assert.match(a.html(),/<option value="t1" selected>Ananya Sharma<\/option>/);
  a.click({mode:'rooms'});
  assert.match(a.html(),/<select id="entity-select"><option value="all" selected>All rooms<\/option>/);
  a.events.change({target:{id:'entity-select',value:'r1'}});
  assert.match(a.html(),/<option value="r1" selected>Room 101<\/option>/);
  a.click({mode:'teachers'});
  assert.match(a.html(),/<select id="entity-select"><option value="all" selected>All teachers<\/option>/);
  a.click({mode:'classes'});
  assert.match(a.html(),/<option value="all" selected>All Classes<\/option>/);
});
test('Current view follows class selection from the dropdown or an overview row, and All cards expands the tray',()=>{
  const a=app(fixture());
  const trayLessons=()=>[...new Set([...a.html().matchAll(/data-card="([^"]+)" data-occurrence="\d+" data-source="tray"/g)].map(card=>card[1]))];
  const full=['l0-0','l0-1','l1-0'];
  const onlySecond=['l1-0'];
  const select=id=>a.events.change({target:{id:'entity-select',value:id}});
  assert.deepEqual(trayLessons(),full);

  a.click({trayScope:'all'});
  select('c2');
  a.click({action:'prepare-cards'});
  assert.deepEqual(trayLessons(),onlySecond);
  a.click({trayScope:'all'});
  assert.deepEqual(trayLessons(),full);
  a.click({trayScope:'view'});
  assert.deepEqual(trayLessons(),onlySecond);

  select('all');
  a.click({overviewClass:'c2'});
  assert.match(a.html(),/<option value="all" selected>All Classes<\/option>/);
  assert.match(a.html(),/data-overview-class="c2" aria-pressed="true"/);
  assert.deepEqual(trayLessons(),onlySecond);
  a.click({trayScope:'all'});
  assert.deepEqual(trayLessons(),full);
  a.click({overviewClass:'c2'});
  assert.deepEqual(trayLessons(),onlySecond);
  a.click({overviewClass:'c2'});
  assert.deepEqual(trayLessons(),full);
});
test('overview selection stays open, maps only the selected class, and refuses placement in another row',()=>{
  const a=app(fixture());a.click({card:q.lessonId,occurrence:'0'});
  assert.ok(a.html().includes('all-classes-grid'));assert.ok(a.html().includes('<option value="all" selected>'));
  const row=a.html().match(/<tr data-class-row="c2">([\s\S]*?)<\/tr>/)[1];assert.ok(row.includes('slot-other-class'));assert.ok(!row.includes('slot-free'));
  a.click({dropSlot:'1:0',targetClass:'c2'});assert.equal(a.data().placements.length,2);
  a.click({dropSlot:'1:0',targetClass:'c1'});assert.equal(a.data().placements.length,3);assert.ok(a.html().includes('all-classes-grid'));
});
test('overview drag/drop refuses another class even when its day and period are free',()=>{
  const a=app(fixture());const dataTransfer={setData(){}};
  a.events.dragstart({target:a.target({card:q.lessonId,occurrence:'0'}),dataTransfer});
  a.events.dragover({target:a.target({cell:'1:0',classId:'c2'}),dataTransfer,preventDefault(){}});assert.equal(dataTransfer.dropEffect,'none');
  a.events.drop({target:a.target({cell:'1:0',classId:'c2'}),preventDefault(){}});assert.equal(a.data().placements.length,2);
});
test('overview Fit width measures the complete week rather than a single day',()=>{
  const a=app(fixture());a.node('.schedule-scroll').clientWidth=1000;a.click({action:'zoom-fit'});assert.equal(a.zoom(),'48');assert.ok(a.html().includes('min-width:2060px'));
});
test('lesson editor saves a four-period co-taught batch, and its card spans both class views',()=>{
  const d=fixture();d.placements=[];const a=app(d);
  a.click({page:'classes'});a.click({edit:'c1'});
  a.node('#entity-form').listeners.submit({preventDefault(){},target:{values:{name:'9 A',splitBatches:'on',batchCount:'2'}}});
  a.click({page:'lessons'});a.click({edit:'l0-0'});
  assert.match(a.node('#dialog-content').innerHTML,/Lesson length \(consecutive periods\)/);
  const submitLesson=values=>a.node('#entity-form').listeners.submit({preventDefault(){},target:{values:{classId:'c1',subjectId:'s1',roomId:'r1',count:'1',...values}}});
  submitLesson({batch:'Batch A',teacherIds:['t1','t2'],duration:'4'});
  a.click({edit:'l0-1'});submitLesson({subjectId:'s2',roomId:'r2',batch:'Batch B',teacherIds:['t3'],duration:'1'});
  assert.deepEqual(a.data().lessons[0].teacherIds,['t1','t2']);
  a.click({page:'timetable'});a.click({card:'l0-0',occurrence:'0'});a.click({dropSlot:'1:3'});
  a.click({card:'l0-1',occurrence:'0'});a.click({dropSlot:'1:3'});
  const checkGrid=()=>{
    const grid=a.html().match(/<table class="timetable manual-grid[\s\S]+?<\/table>/)[0];
    assert.match(grid,/--card-periods:4;--card-top:0%;--card-height:50%/);
    assert.match(grid,/--card-periods:1;--card-top:50%;--card-height:50%/);
    assert.equal((grid.match(/data-card="l0-0"/g)||[]).length,1);
  };
  checkGrid();a.events.change({target:{id:'entity-select',value:'c1'}});checkGrid();
  a.click({mode:'teachers'});a.events.change({target:{id:'entity-select',value:'t2'}});
  assert.match(a.html(),/data-card="l0-0"/);assert.match(a.html(),/Ananya Sharma, David Thomas/);
  assert.deepEqual(C.conflicts(a.data()),[]);
});
test('class batch controls preview and save generated names while preserving batches used by lessons',()=>{
  const d=fixture();d.classes[0].batches=['Lab group'];d.lessons[0].batch='Lab group';
  const a=app(d);
  const submit=values=>a.node('#entity-form').listeners.submit({preventDefault(){},target:{values}});
  a.click({page:'classes'});a.click({action:'add'});
  assert.match(a.node('#dialog-content').innerHTML,/Split into batches/);
  const toggle=a.node('#f-splitBatches'),count=a.node('#f-batchCount');
  toggle.checked=true;count.min='2';count.value='3';toggle.listeners.change();
  assert.equal(count.disabled,false);
  assert.equal(a.node('#batch-preview').textContent,'Batch A, Batch B, Batch C');
  submit({name:'New class',splitBatches:'on',batchCount:'3'});
  const created=a.data().classes.find(c=>c.name==='New class');
  assert.deepEqual(created.batches,['Batch A','Batch B','Batch C']);
  a.click({edit:'c1'});submit({name:'9 A',splitBatches:'on',batchCount:'3'});
  assert.deepEqual(a.data().classes[0].batches,['Lab group','Batch A','Batch B']);
  a.click({edit:'c1'});submit({name:'9 A'});
  assert.match(a.node('#edit-error').textContent,/Reassign lessons using Lab group/);
  assert.deepEqual(a.data().classes[0].batches,['Lab group','Batch A','Batch B']);
});
test('class setup creates a subject and teacher, then saves a weekly lesson to the selected class and batch',()=>{
  const d=fixture();d.classes[1].batches=['Lab A','Lab B'];const a=app(d);
  const submit=values=>a.node('#entity-form').listeners.submit({preventDefault(){},target:{values}});
  a.click({page:'classes'});assert.match(a.html(),/data-class-setup="c2"/);
  a.click({classSetup:'c2'});assert.match(a.html(),/Lessons for 9 B/);assert.doesNotMatch(a.html(),/data-class-lesson-edit="l0-0"/);
  a.click({action:'class-add-subject'});submit({name:'Machine Lab',color:'#234567'});
  a.click({action:'class-add-teacher'});submit({name:'Asha Kumar'});
  const subject=a.data().subjects.find(s=>s.name==='Machine Lab'),teacher=a.data().teachers.find(t=>t.name==='Asha Kumar');
  a.click({action:'class-add-lesson'});
  assert.match(a.node('#dialog-content').innerHTML,/id="f-classId" value="9 B" readonly/);
  assert.match(a.node('#dialog-content').innerHTML,/Lab B/);
  submit({classId:'c1',subjectId:subject.id,teacherIds:[teacher.id,'t2'],roomId:'r5',batch:'Lab B',count:'2',duration:'3'});
  const lesson=a.data().lessons.find(l=>l.subjectId===subject.id);
  assert.deepEqual([lesson.classId,lesson.batch,lesson.count,lesson.duration],['c2','Lab B',2,3]);
  assert.equal(C.sessions(a.data()).filter(q=>q.lessonId===lesson.id).length,2);
  assert.match(a.html(),/Machine Lab/);assert.match(a.html(),/Asha Kumar/);
  a.click({classLessonEdit:lesson.id});assert.match(a.node('#dialog-content').innerHTML,/Save changes/);
  a.click({page:'classes'});assert.match(a.html(),/data-class-setup="c2"/);
});

test('home and shared classroom assignments populate new lessons and survive project export',()=>{
  const d=fixture(),a=app(d);
  const submit=values=>a.node('#entity-form').listeners.submit({preventDefault(){},target:{values}});
  a.click({page:'classes'});
  a.click({edit:'c1'});
  assert.match(a.node('#dialog-content').innerHTML,/Home classroom.*Shared classroom/);
  submit({name:'9 A',classroomType:'home',classroomRoomId:'r3'});
  a.click({edit:'c2'});
  submit({name:'9 B',classroomType:'shared',classroomRoomId:'r3'});
  assert.deepEqual(a.data().classes.slice(0,2).map(c=>c.classroom),[{roomId:'r3',type:'home'},{roomId:'r3',type:'shared'}]);
  assert.deepEqual(a.data().placements,d.placements);
  assert.deepEqual(a.data().lessons,d.lessons);
  assert.deepEqual(C.decodeProjectFile(C.encodeProjectFile(a.data())).classes,a.data().classes);

  a.click({classSetup:'c2'});
  assert.match(a.html(),/Shared classroom Room 201/);
  a.click({action:'class-add-lesson'});
  assert.match(a.node('#dialog-content').innerHTML,/<select id="f-roomId"[^>]*>[\s\S]*?<option value="r3" selected>Room 201<\/option>/);

  a.click({page:'lessons'});
  a.click({action:'add'});
  a.node('#f-classId').listeners.change({target:{value:'c1'}});
  assert.equal(a.node('#f-roomId').value,'r3');
  a.node('#f-roomId').value='r2';
  a.node('#f-roomId').listeners.change();
  a.node('#f-classId').listeners.change({target:{value:'c2'}});
  assert.equal(a.node('#f-roomId').value,'r2');
});

test('the lesson home classroom checkbox assigns the home room and restores an earlier manual choice',()=>{
  const d=fixture();
  d.classes[0].classroom={roomId:'r3',type:'home'};
  d.classes[1].classroom={roomId:'r4',type:'shared'};
  const a=app(d);
  a.click({page:'lessons'});
  a.click({action:'add'});
  const classField=a.node('#f-classId'),room=a.node('#f-roomId'),useHome=a.node('#f-useHomeClassroom');
  assert.equal(useHome.disabled,true);
  classField.listeners.change({target:{value:'c2'}});
  assert.equal(useHome.disabled,true);
  assert.match(a.node('#home-classroom-help').textContent,/no home classroom/);
  classField.listeners.change({target:{value:'c1'}});
  assert.equal(useHome.disabled,false);
  room.value='r2';
  room.listeners.change();
  useHome.checked=true;
  useHome.listeners.change();
  assert.equal(room.value,'r3');
  assert.equal(room.disabled,true);
  useHome.checked=false;
  useHome.listeners.change();
  assert.equal(room.value,'r2');
  assert.equal(room.disabled,false);

  const values={classId:'c1',subjectId:'s2',batch:'',teacherIds:['t2'],count:'1',duration:'1',useHomeClassroom:'on'};
  a.node('#entity-form').listeners.submit({preventDefault(){},target:{values}});
  const lesson=a.data().lessons.at(-1);
  assert.equal(lesson.roomId,'r3');
  assert.equal(C.decodeProjectFile(C.encodeProjectFile(a.data())).lessons.at(-1).roomId,'r3');
  a.click({edit:lesson.id});
  assert.equal(a.node('#f-useHomeClassroom').checked,true);
});

test('editing a room to allow sharing makes a concurrent class slot available for manual placement',()=>{
  const d=fixture(),other=d.lessons.find(l=>l.id==='l1-0');
  Object.assign(other,{roomId:'r1',teacherId:'t3'});
  const a=app(d);
  const firstSlot=project=>C.cardSlots(project,q).find(slot=>slot.day===0&&slot.period===0);
  assert.deepEqual(firstSlot(a.data()).reasons,['Room already has a lesson.']);
  a.click({page:'rooms'});
  a.click({edit:'r1'});
  assert.match(a.node('#dialog-content').innerHTML,/>Shared room<\/label>/);
  a.node('#entity-form').listeners.submit({preventDefault(){},target:{values:{name:'Room 101',shared:'on'}}});
  assert.equal(a.data().rooms[0].shared,true);
  assert.match(a.html(),/Room 101 <span class="pill">Shared room/);
  assert.equal(firstSlot(a.data()).available,true);
  a.click({page:'timetable'});
  a.click({card:q.lessonId,occurrence:'0'});
  a.click({dropSlot:'0:0',targetClass:'c1'});
  assert.equal(a.data().placements.filter(p=>p.day===0&&p.period===0).length,2);
  assert.deepEqual(C.conflicts(a.data()),[]);
});
test('subject short name updates existing timetable cards in individual and overview views',()=>{
  const d=fixture();const a=app(d);
  a.click({page:'subjects'});a.click({edit:'s2'});
  assert.match(a.node('#dialog-content').innerHTML,/Short name \(optional\)/);
  const submit=shortName=>a.node('#entity-form').listeners.submit({preventDefault(){},target:{values:{name:'English',color:d.subjects[1].color,shortName}}});
  submit('  ENG102  ');
  assert.equal(a.data().subjects[1].shortName,'ENG102');
  assert.deepEqual(a.data().placements,d.placements);
  a.click({page:'timetable'});
  const checkCard=()=>{
    const card=a.html().match(/<button[^>]*data-card="l0-1"[\s\S]*?<\/button>/)[0];
    assert.match(card,/<strong class="subject-short-name">ENG102<\/strong>/);
    assert.match(card,/title="English \(ENG102\)/);
  };
  checkCard();a.events.change({target:{id:'entity-select',value:'c1'}});checkCard();
  a.click({page:'subjects'});a.click({edit:'s2'});submit('');
  a.click({page:'timetable'});a.events.change({target:{id:'entity-select',value:'c1'}});
  assert.match(a.html(),/data-card="l0-1"[^>]*><span class="card-topline"><strong>English<\/strong>/);
});
test('the teacher editor generates unused colors and saves a manual color on the timetable',()=>{
  const d=fixture(),a=app(d);
  const used=new Set(d.teachers.map(teacher=>teacher.color.toLowerCase()));
  a.click({page:'teachers'});
  a.click({action:'add'});
  const initial=a.node('#dialog-content').innerHTML.match(/id="f-color"[^>]*value="(#[0-9a-f]{6})"/)[1];
  assert.ok(!used.has(initial));
  const input=a.node('#f-color'),generate=a.node('#generate-teacher-color').listeners.click;
  input.value=initial;
  generate();
  const next=input.value;
  assert.ok(next!==initial&&!used.has(next));
  generate();
  assert.ok(input.value!==initial&&input.value!==next&&!used.has(input.value));
  a.node('#entity-form').listeners.submit({preventDefault(){},target:{values:{name:'New Faculty',color:input.value}}});
  assert.equal(a.data().teachers.at(-1).color,input.value);
  a.click({edit:'t2'});
  a.node('#entity-form').listeners.submit({preventDefault(){},target:{values:{name:'David Thomas',color:'#123456'}}});
  assert.equal(a.data().teachers.find(t=>t.id==='t2').color,'#123456');
  assert.match(a.html(),/class="avatar teacher-avatar" style="--teacher-color:#123456">DT/);
  a.click({page:'timetable'});
  assert.match(a.html(),/class="teacher-code" style="--teacher-color:#123456">DT/);
  assert.deepEqual(a.data().placements,d.placements);
});
test('teacher designation and department is optional, searchable, and saved in project files',()=>{
  const base=fixture(),a=app(base);
  a.click({page:'teachers'});a.click({action:'add'});
  const dialog=a.node('#dialog-content');
  assert.match(dialog.innerHTML,/Designation\/Department \(optional\)/);
  assert.match(dialog.innerHTML,/name="designation"[^>]*placeholder="AP\/Mech"/);
  const submit=designation=>a.node('#entity-form').listeners.submit({preventDefault(){},target:{values:{name:'New Faculty',designation}}});
  submit('  AP/Mech  ');
  const teacher=a.data().teachers.at(-1);
  assert.equal(teacher.designation,'AP/Mech');
  assert.match(a.html(),/<th scope="col">Designation\/Department<\/th>/);
  assert.match(a.html(),/<td class="teacher-designation">AP\/Mech<\/td>/);
  assert.equal(C.decodeProjectFile(C.encodeProjectFile(a.data())).teachers.at(-1).designation,'AP/Mech');
  assert.deepEqual(a.data().placements,base.placements);

  a.events.input({target:{id:'search',value:'ap/mech'}});
  assert.match(a.html(),/New Faculty/);
  assert.doesNotMatch(a.html(),/David Thomas/);
  a.click({edit:teacher.id});
  assert.match(dialog.innerHTML,/name="designation"[^>]*value="AP\/Mech"/);
  submit('');
  assert.equal(a.data().teachers.at(-1).designation,undefined);
  a.events.input({target:{id:'search',value:''}});
  assert.match(a.html(),/New Faculty/);
  assert.doesNotMatch(a.html(),/AP\/Mech/);
});
test('teacher short names show together on co-taught cards and fall back to initials when cleared',()=>{
  const subtitles=html=>[...html.matchAll(/class="card-code">([\s\S]*?)<\/span><small>/g)]
    .map(match=>match[1].replace(/<[^>]*>/g,''));
  const d=fixture();
  d.lessons.find(l=>l.id==='l0-1').teacherIds=['t2','t3'];
  d.teachers.find(t=>t.id==='t3').shortName='MPT';
  const a=app(d);
  a.click({page:'teachers'});a.click({edit:'t2'});
  assert.match(a.node('#dialog-content').innerHTML,/Short name \(optional\)/);
  const submit=shortName=>a.node('#entity-form').listeners.submit({preventDefault(){},target:{values:{name:'David Thomas',shortName}}});
  submit('  DTH  ');
  assert.equal(a.data().teachers.find(t=>t.id==='t2').shortName,'DTH');
  assert.deepEqual(a.data().placements,d.placements);
  a.click({page:'timetable'});
  a.events.change({target:{id:'entity-select',value:'c1'}});
  assert.ok(subtitles(a.html()).includes('9 A · DTH + MPT'));
  assert.match(a.html(),/David Thomas \(DTH\), Meera Patel \(MPT\)/);
  a.events.change({target:{id:'entity-select',value:'all'}});
  assert.ok(subtitles(a.html()).includes('DTH + MPT'));
  a.click({page:'teachers'});a.click({edit:'t2'});submit('');
  a.click({page:'timetable'});
  assert.ok(subtitles(a.html()).includes('DT + MPT'));
});
test('placing a four-period lab shows two parts of one card with a non-teaching break between them',()=>{
  const d=fixture();d.lessons.find(l=>l.id===q.lessonId).duration=4;
  const a=app(d);a.events.change({target:{id:'entity-select',value:'c1'}});a.click({card:q.lessonId,occurrence:'0'});
  assert.match(a.html(),/data-cell="1:1" class="slot-free"/);
  a.click({dropSlot:'1:1'});
  assert.deepEqual(a.data().placements.filter(p=>p.lessonId===q.lessonId),[{...q,day:1,period:1,locked:false}]);
  function checkSegments(){
    const grid=a.html().match(/<table class="timetable manual-grid[\s\S]+?<\/table>/)[0];
    assert.doesNotMatch(grid,/\(cont\.\)/);
    const first=grid.indexOf('data-card="l0-0"');
    const second=grid.indexOf('data-card="l0-0"',first+1);
    assert.ok(first>=0&&second>first);
    assert.match(grid.slice(first,second),/<td class="break-column" title="Break · 20 minutes"><span>Break<\/span><\/td>/);
    assert.ok(grid.lastIndexOf('--card-periods:2;',first)>grid.lastIndexOf('<td ',first));
    assert.ok(grid.lastIndexOf('--card-periods:2;',second)>grid.lastIndexOf('<td ',second));
    assert.equal(grid.indexOf('data-card="l0-0"',second+1),-1);
  }
  checkSegments();a.events.change({target:{id:'entity-select',value:'all'}});checkSegments();
  assert.deepEqual(C.conflicts(a.data()),[]);
});
test('the free batch lane accepts a second four-period lab alongside a locked lab across a break',()=>{
  const d=fixture();d.classes[0].batches=['Batch A','Batch B'];
  Object.assign(d.lessons[0],{batch:'Batch A',duration:4,count:1});
  Object.assign(d.lessons[1],{batch:'Batch B',duration:4,count:1,roomId:'r2'});
  d.placements=[{...q,day:1,period:1,locked:true}];
  const a=app(d);
  const slot={slot:'1:1',targetClass:'c1',targetBatch:'Batch B'};
  assert.match(a.html(),/data-slot="1:1" data-target-class="c1" data-target-batch="Batch B"/);
  a.events.change({target:{id:'entity-select',value:'c1'}});
  assert.match(a.html(),/data-slot="1:1" data-target-class="c1" data-target-batch="Batch B"/);
  a.click(slot);
  assert.match(a.node('#dialog-content').innerHTML,/data-pick="l0-1"/);
  assert.doesNotMatch(a.node('#dialog-content').innerHTML,/data-pick="l1-0"/);
  a.click({pick:'l0-1',occurrence:'0',day:'1',period:'1'});
  const form=a.node('#placement-form');form.values={day:'1',period:'1',locked:'on'};
  form.listeners.submit({preventDefault(){},target:form});
  const placed=a.data().placements;
  assert.deepEqual(placed,[...d.placements,{lessonId:'l0-1',occurrence:0,day:1,period:1,locked:true}]);
  assert.deepEqual(C.conflicts(a.data()),[]);
  assert.match(a.html(),/--card-periods:2;--card-top:0%;--card-height:50%/);
  assert.match(a.html(),/--card-periods:2;--card-top:50%;--card-height:50%/);

  d.lessons[1].roomId='r1';d.lessons[1].teacherId='t1';
  const blocked=app(d);blocked.click(slot);
  assert.match(blocked.node('#dialog-content').innerHTML,/Room already has a lesson \(Room 101\)/);
  assert.match(blocked.node('#dialog-content').innerHTML,/Teacher already has a lesson \(Ananya Sharma\)/);
  assert.deepEqual(blocked.data().placements,d.placements);
});
test('selecting the lab for the other batch changes the availability lane and permits the parallel move',()=>{
  const d=fixture();d.classes[0].batches=['Batch A','Batch B'];
  d.school.breaks=[{after:3,minutes:15},{after:5,minutes:15}];
  d.subjects.find(s=>s.id==='s1').name='Physics Lab';
  d.subjects.find(s=>s.id==='s2').name='Chemistry Lab';
  const physics={...d.lessons[0],batch:'Batch A',count:1,duration:4};
  const chemistryA={...d.lessons[1],batch:'Batch A',count:1,duration:4,roomId:''};
  const chemistryB={...chemistryA,id:'chem-b',batch:'Batch B'};
  d.lessons=[physics,chemistryA,chemistryB];
  d.placements=[{...q,day:4,period:0,locked:false},{lessonId:'chem-b',occurrence:0,day:1,period:2,locked:false}];
  const a=app(d);
  a.events.change({target:{id:'entity-select',value:'c1'}});
  assert.match(a.html(),/<span class="card-batch-label">Batch A<\/span>/);
  a.click({card:chemistryA.id,occurrence:'0'});
  assert.match(a.html(),/class="slot-busy slot-batch"[^>]*>[\s\S]*?data-drop-slot="4:0" style="--placement-top:0%;--placement-height:50%"[^>]*title="Batch A · Class already has a lesson for Batch A\./);
  a.click({card:chemistryB.id,occurrence:'0'});
  const fridayStart=a.html().match(/<td data-cell="4:0"[\s\S]*?<\/td>/)[0];
  assert.match(fridayStart,/class="slot-free slot-batch"/);
  assert.match(fridayStart,/--placement-top:50%;--placement-height:50%/);
  assert.match(fridayStart,/Batch B · Free/);
  a.click({dropSlot:'4:0'});
  assert.deepEqual(a.data().placements,[d.placements[0],{lessonId:'chem-b',occurrence:0,day:4,period:0,locked:false}]);
  assert.deepEqual(C.conflicts(a.data()),[]);
});
test('multiple named breaks appear for each day in the overview and within the single-class view',()=>{
  const d=fixture();d.school.breaks=[{name:'Tea',after:2,minutes:10},{name:'Lunch',after:5,minutes:35}];const a=app(d);
  a.events.change({target:{id:'entity-select',value:'c1'}});
  assert.ok(a.html().includes('Tea<span>10 min</span>'));assert.ok(a.html().includes('Lunch<span>35 min</span>'));
  a.events.change({target:{id:'entity-select',value:'all'}});const table=a.html().match(/<table class="timetable manual-grid all-classes-grid"[\s\S]*?<\/table>/)[0];
  assert.equal((table.match(/colspan="9" scope="colgroup"/g)||[]).length,5);assert.equal((table.match(/class="break-column" title="Tea/g)||[]).length,25);
  a.click({page:'settings'});assert.ok(a.html().includes('Add break'));assert.ok(a.html().includes('value="Tea"'));assert.ok(a.html().includes('value="Lunch"'));
});
test('settings saves different period timings and shows the chosen clock in both timetable layouts',()=>{
  const d=fixture(),a=app(d);
  a.click({page:'settings'});
  assert.match(a.html(),/Individual period times/);
  a.node('#f-periodTimingMode').value='custom';
  a.node('#f-periods').value='7';
  a.node('#f-periodTimingMode').listeners.change();
  assert.equal(a.node('#uniform-period-settings').disabled,true);
  assert.equal(a.node('#custom-period-settings').hidden,false);
  assert.match(a.node('#period-timing-rows').innerHTML,/aria-label="Period 1 start" value="08:30"/);
  const values={name:d.school.name,year:d.school.year,days:'5',periods:'7',periodTimingMode:'custom',timeFormat:'12h',periodStart:['08:00','08:50','09:30','10:35','11:20','12:30','13:05'],periodEnd:['08:50','09:30','10:15','11:20','12:00','13:05','14:00'],breakAfter:['3','5'],breakMinutes:['20','30'],breakName:['Tea','Lunch']};
  const submit=settings=>a.node('#settings-form').listeners.submit({preventDefault(){},target:{values:settings}});
  submit(values);
  assert.deepEqual(a.data().school.periodTimings[5],{start:'12:30',end:'13:05'});
  assert.deepEqual(a.data().placements,d.placements);
  assert.match(a.html(),/aria-label="Period 6 start" value="12:30"/);
  a.click({page:'timetable'});a.events.change({target:{id:'entity-select',value:'c1'}});assert.match(a.html(),/12:30 PM–1:05 PM/);
  a.events.change({target:{id:'entity-select',value:'all'}});
  assert.match(a.html(),/class="overview-period-times">12:30 PM<br>1:05 PM/);
  a.click({page:'settings'});submit({...values,timeFormat:'24h'});
  a.click({page:'timetable'});assert.match(a.html(),/class="overview-period-times">12:30<br>13:05/);
  a.click({page:'settings'});submit({...values,periodTimingMode:'uniform',timeFormat:'24h',start:'08:30',minutes:'45'});
  assert.equal(a.data().school.periodTimings,undefined);
  assert.equal(C.periodTime(a.data().school,0).end,'09:15');
});
test('saving settings persists every break, supports removing all breaks, and rejects duplicate positions',()=>{
  const fields={name:'Test School',year:'2026–2027',days:'5',periods:'7',start:'08:30',minutes:'45',breakAfter:['2','5'],breakMinutes:['10','30'],breakName:['Tea','Lunch']};
  const a=app(fixture());a.click({page:'settings'});a.node('#settings-form').listeners.submit({preventDefault(){},target:{values:fields}});
  assert.deepEqual(a.data().school.breaks,[{after:2,minutes:10,name:'Tea'},{after:5,minutes:30,name:'Lunch'}]);assert.equal(C.periodTime(a.data().school,5).start,'12:55');
  const before=a.data();a.node('#settings-form').listeners.submit({preventDefault(){},target:{values:{...fields,breakAfter:['2','2']}}});assert.deepEqual(a.data(),before);assert.match(a.node('#settings-error').textContent,/Two breaks/);
  a.node('#settings-form').listeners.submit({preventDefault(){},target:{values:{...fields,breakAfter:[],breakMinutes:[],breakName:[]}}});assert.deepEqual(a.data().school.breaks,[]);assert.equal(a.data().school.breakAfter,0);assert.equal(C.periodTime(a.data().school,5).start,'12:15');
});
