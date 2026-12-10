(() => {
  'use strict';
  const C=TTCore;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const overview=state=>state.mode==='classes'&&state.entityId==='all';
  function batchLane(batches,batch){
    const index=batches.indexOf(batch);
    return batches.length>1&&index>=0?{top:index/batches.length*100,height:100/batches.length}:null;
  }
  function width(data,state){
    const breaks=C.breaksFor(data.school).length;
    return overview(state)?120+data.school.days.length*(data.school.periods*52+breaks*24):104+data.school.periods*114+breaks*42;
  }
  function render({data,state,visible,pending,slotMap,entity,card}){
    const s=data.school,whole=overview(state),breaks=C.breaksFor(s),columns=[];
    const periodTimes=Array.from({length:s.periods},(_,period)=>C.periodTime(s,period,s.timeFormat));
    const breakBoundaries=new Set(breaks.map(pause=>pause.after));
    for(let period=0;period<s.periods;period++){
      const pause=breaks.find(b=>b.after===period);if(pause)columns.push({kind:'break',pause});
      columns.push({kind:'period',period});
    }
    const selectedLesson=state.selectedCard?C.cardFor(data,state.selectedCard).lesson:null;
    const lessons=new Map(data.lessons.map(lesson=>[lesson.id,lesson]));
    const pendingBatches=new Map();
    for(const session of pending){
      const {classId,batch}=lessons.get(session.lessonId);
      if(!batch)continue;
      if(!pendingBatches.has(classId))pendingBatches.set(classId,new Set());
      pendingBatches.get(classId).add(batch);
    }
    const dayEntries=new Map();
    for(const placement of visible){
      const lesson=lessons.get(placement.lessonId);
      const key=whole?`${placement.day}:${lesson.classId}`:String(placement.day);
      if(!dayEntries.has(key))dayEntries.set(key,[]);
      dayEntries.get(key).push({placement,lesson,end:placement.period+lesson.duration});
    }
    function layout(day,rowClass){
      const key=whole?`${day}:${rowClass.id}`:String(day);
      const entries=dayEntries.get(key)||[];
      const batches=C.batchesFor(rowClass);
      // Keep conflicting imports readable by stacking their cards in each period.
      let canSpan=true;
      for(const [index,entry] of entries.entries()){
        const {period}=entry.placement;
        if(entries.slice(index+1).some(other=>{
          const sameLane=!batches.length||!entry.lesson.batch||!other.lesson.batch||entry.lesson.batch===other.lesson.batch;
          return sameLane&&period<other.end&&other.placement.period<entry.end;
        }))canSpan=false;
      }
      return {entries,batches,canSpan};
    }
    function scheduledCards(entries,period,row){
      const source=whole?'overview':'grid';
      if(!row.canSpan)return entries.map(({placement})=>card(placement,source)).join('');
      const nextBreak=breaks.find(pause=>pause.after>period)?.after??s.periods;
      return entries.filter(({placement})=>placement.period===period||breakBoundaries.has(period)).map(({placement,lesson,end})=>{
        const segmentPeriods=Math.min(end,nextBreak)-period;
        const lane=batchLane(row.batches,lesson.batch);
        return `<div class="scheduled-card${lane?' batch-card':''}" style="--card-periods:${segmentPeriods};--card-top:${lane?.top??0}%;--card-height:${lane?.height??100}%">${card(placement,source)}</div>`;
      }).join('');
    }
    function batchChoices(day,period,row,entries,classInfo){
      if(!classInfo||!row.canSpan||!row.batches.length||entries.some(entry=>!entry.lesson.batch))return '';
      const available=pendingBatches.get(classInfo.id);
      if(!available)return '';
      const labelFor=batch=>`Add a lesson for ${batch}, ${s.days[day]}, period ${period+1}`;
      return row.batches.map((batch,index)=>{
        if(!available.has(batch)||entries.some(entry=>entry.lesson.batch===batch))return '';
        const top=index/row.batches.length*100;
        const height=100/row.batches.length;
        return `<button class="batch-slot-button" data-slot="${day}:${period}" data-target-class="${esc(classInfo.id)}" data-target-batch="${esc(batch)}" style="--card-top:${top}%;--card-height:${height}%" aria-label="${esc(labelFor(batch))}" title="${esc(labelFor(batch))}">+</button>`;
      }).join('');
    }
    function pauseCell(b){return `<td class="break-column" title="${esc(b.name)} · ${b.minutes} minutes"><span>${esc(b.name)}</span></td>`;}
    function cell(day,period,row,rowClass=null){
      const classId=rowClass?.id;
      const dayName=s.days[day],entries=row.entries.filter(entry=>entry.placement.period<=period&&period<entry.end);
      const blocked=(rowClass||entity)?.unavailable.includes(day+':'+period);
      const unrelated=selectedLesson&&classId&&selectedLesson.classId!==classId;
      const slot=unrelated?null:slotMap.get(day+':'+period);
      const batchLayout=row.canSpan&&row.batches.length>1;
      const lane=slot&&batchLayout?batchLane(row.batches,selectedLesson?.batch):null;
      const reason=unrelated?'This card belongs to '+(data.classes.find(c=>c.id===selectedLesson.classId)?.name||'another class')+'.':slot?(slot.current?'Current position. '+slot.reasons.join(' '):slot.available?'Free: class, teacher, and room are available.':slot.reasons.join(' ')):'';
      const detail=lane?`${selectedLesson.batch} · ${reason}`:reason;
      const classAttr=classId?` data-class-id="${esc(classId)}"`:'',targetAttr=classId?` data-target-class="${esc(classId)}"`:'';
      const laneStyle=lane?` style="--placement-top:${lane.top}%;--placement-height:${lane.height}%"`:'';
      const hint=slot||unrelated?`<button class="placement-target" data-drop-slot="${day}:${period}"${targetAttr}${laneStyle} aria-label="${esc(dayName)}, period ${period+1}: ${esc(detail)}" title="${esc(detail)}"><span>${whole?(unrelated?'—':slot.current?'•':slot.available?'✓':'×'):(unrelated?'Other class':slot.current?'Current':slot.available?'✓ Free':'× Engaged')}</span></button>`:'';
      const className=unrelated?'slot-other-class':slot?(slot.available?'slot-free':'slot-busy')+(slot.current?' slot-current':''):'';
      const freeBatches=entries.length&&!blocked&&!selectedLesson?batchChoices(day,period,row,entries,rowClass||(state.mode==='classes'?entity:null)):'';
      const content=entries.length?scheduledCards(entries,period,row)+freeBatches:blocked?'<div class="blocked-period">Unavailable</div>':`<button class="empty-slot" data-slot="${day}:${period}"${targetAttr} aria-label="Choose a card for ${rowClass?esc(rowClass.name)+', ':''}${esc(dayName)}, period ${period+1}">+</button>`;
      return `<td data-cell="${day}:${period}"${classAttr}${batchLayout?' data-batch-layout="true"':''} class="${className}${lane?' slot-batch':''}${whole&&period===0?' day-start':''}" title="${esc(lane?'':reason)}">${content}${hint}</td>`;
    }
    function dayCells(day,rowClass=null){
      const row=layout(day,rowClass||(state.mode==='classes'?entity:null));
      return columns.map(col=>col.kind==='break'?pauseCell(col.pause):cell(day,col.period,row,rowClass)).join('');
    }
    const style=`zoom:${(state.zoom||100)/100};min-width:${width(data,state)}px`;
    if(whole){
      const colgroup=`<colgroup><col style="width:120px">${s.days.map(()=>columns.map(c=>`<col style="width:${c.kind==='break'?24:52}px">`).join('')).join('')}</colgroup>`;
      const head=`<thead><tr class="day-group-head"><th rowspan="2" scope="col" class="overview-class-heading">Class</th>${s.days.map(day=>`<th colspan="${columns.length}" scope="colgroup" class="day-group">${esc(day)}</th>`).join('')}</tr><tr class="period-group-head">${s.days.map(day=>columns.map(c=>{
        if(c.kind==='break')return `<th scope="col" class="break-column" title="${esc(c.pause.name)} · ${c.pause.minutes} minutes"><span>${esc(c.pause.name)}</span></th>`;
        const t=periodTimes[c.period];
        return `<th scope="col" class="${c.period===0?'day-start':''}" title="${esc(day)} · Period ${c.period+1} · ${t.start}–${t.end}">${c.period+1}<span class="overview-period-times">${t.start}<br>${t.end}</span></th>`;
      }).join('')).join('')}</tr></thead>`;
      const body=data.classes.map(c=>{
        const selected=state.overviewClassId===c.id&&state.trayScope==='view';
        const label=`Show ${c.name} cards in Current view`;
        const style=C.batchesFor(c).length?` style="--batch-row-height:${C.batchesFor(c).length*20}px"`:'';
        return `<tr data-class-row="${esc(c.id)}"${style}><th scope="row" class="overview-class-label"><button type="button" class="overview-class-filter" data-overview-class="${esc(c.id)}" aria-pressed="${selected}" aria-label="${esc(label)}" title="${esc(label)}">${esc(c.name)}</button></th>${s.days.map((_,day)=>dayCells(day,c)).join('')}</tr>`;
      }).join('');
      return `<table class="timetable manual-grid all-classes-grid" style="${style}" aria-label="All Classes: class rows with days and numbered periods across the top">${colgroup}${head}<tbody>${body||`<tr><td colspan="${1+s.days.length*columns.length}" class="overview-empty">Add classes to build the school overview.</td></tr>`}</tbody></table>`;
    }
    const heading=state.entityId==='all'?'All '+state.mode:entity?.name||'Timetable';
    const head=columns.map(c=>{if(c.kind==='break')return `<th class="break-column" scope="col">${esc(c.pause.name)}<span>${c.pause.minutes} min</span></th>`;const t=periodTimes[c.period];return `<th scope="col">${c.period+1}<span>${t.start}–${t.end}</span></th>`;}).join('');
    const batchCount=state.mode==='classes'?C.batchesFor(entity).length:0;
    return `<table class="timetable manual-grid" style="${style}" aria-label="${esc(heading)} timetable: days as rows, periods as columns"><thead><tr><th scope="col">Day / Period</th>${head}</tr></thead><tbody>${s.days.map((dayName,day)=>`<tr style="--batch-row-height:${batchCount*20}px"><th scope="row">${esc(dayName)}</th>${dayCells(day)}</tr>`).join('')}</tbody></table>`;
  }
  window.TTGrid={render,width,overview,batchLane};
})();
