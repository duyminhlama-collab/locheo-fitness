(() => {
  'use strict';
  const mobile = matchMedia('(max-width: 639px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const motion = (node, frames, duration = 200) => {
    if (!reduced.matches) return node.animate(frames, {duration, easing:'cubic-bezier(.2,.75,.25,1)'});
  };
  const byId = id => document.getElementById(id);
  const button = (label, className) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = className;
    el.textContent = label;
    return el;
  };

  // Use a deadline, not a decrementing counter. WebKit suspends timers in the background.
  const duration = byId('restDuration');
  const enabled = byId('restEnabled');
  let seconds = 90;
  const validSeconds = value => /^\d{1,5}$/.test(value) && Number(value)>0;
  const timerKey = 'lcf-rest-clock-v1';
  let rest = null, tick, sourceSet;
  try {
    const saved=localStorage.getItem('lcf-rest-seconds');
    enabled.checked=validSeconds(saved);
    const previous=enabled.checked ? saved : localStorage.getItem('lcf-last-rest-seconds');
    if(validSeconds(previous))seconds=Number(previous);
    rest = JSON.parse(sessionStorage.getItem(timerKey) || 'null');
  } catch {}
  duration.value=seconds;
  byId('restOptions').hidden=!enabled.checked;
  function saveClock() {
    try {
      if (rest) sessionStorage.setItem(timerKey,JSON.stringify(rest));
      else sessionStorage.removeItem(timerKey);
    } catch {}
  }
  function stopClock() {
    rest=null;
    sourceSet=null;
    clearTimeout(tick);
    saveClock();
    const clock=byId('restClock');
    if(clock)clock.hidden=true;
  }
  function drawClock() {
    clearTimeout(tick);
    const clock=byId('restClock');
    if (!rest || !enabled.checked || !Number.isFinite(rest.end)) return stopClock();
    const left=Math.max(0,Math.ceil((rest.end-Date.now())/1000));
    const visible=clock && byId('memberExercisesContainer')?.dataset.positionKey===rest.context;
    if (clock) clock.hidden=!visible;
    if (!left) {
      if(visible && Date.now()-rest.end < 10000) showToast(tr('Hết giờ nghỉ'));
      stopClock();
      return;
    }
    if (visible) {
      clock.querySelector('[role=timer]').textContent=tr('Nghỉ')+' '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
    }
    tick=setTimeout(drawClock,visible ? Math.max(30,rest.end-Date.now()-(left-1)*1000) : left*1000);
  }
  function saveDuration(){
    try {
      localStorage.setItem('lcf-last-rest-seconds',String(seconds));
      localStorage.setItem('lcf-rest-seconds',enabled.checked?String(seconds):'0');
    } catch {}
  }
  enabled.onchange=()=>{
    byId('restOptions').hidden=!enabled.checked;
    saveDuration();
    if(!enabled.checked)stopClock();
  };
  // The software keyboard can shrink and pan the visual viewport while
  // the fixed dialog still uses the full layout viewport on Safari.
  const settings=byId('settingsDialog');
  const viewport=window.visualViewport;
  let fitFrame=0;
  function fitRestField(){
    if(fitFrame)return;
    fitFrame=requestAnimationFrame(()=>{
      fitFrame=0;
      if(!settings.open || document.activeElement!==duration){
        if(settings.hasAttribute('data-rest-editing')){
          settings.removeAttribute('data-rest-editing');
          settings.style.removeProperty('--rest-bottom');
          settings.style.removeProperty('--rest-height');
          settings.scrollTop=0;
        }
        return;
      }
      const height=viewport?.height ?? innerHeight;
      const bottom=height+(viewport?.offsetTop ?? 0);
      settings.style.setProperty('--rest-bottom',Math.max(0,innerHeight-bottom)+'px');
      settings.style.setProperty('--rest-height',Math.max(0,height-8)+'px');
      settings.setAttribute('data-rest-editing','');
      const field=duration.getBoundingClientRect();
      const edge=Math.min(bottom,settings.getBoundingClientRect().bottom)-12;
      if(field.bottom>edge)settings.scrollTop+=field.bottom-edge;
    });
  }
  function onViewportChange(){
    if(settings.open && document.activeElement===duration)fitRestField();
  }
  viewport?.addEventListener('resize',onViewportChange);
  viewport?.addEventListener('scroll',onViewportChange,{passive:true});
  window.addEventListener('resize',onViewportChange);
  settings.addEventListener('close',fitRestField);
  duration.onfocus=()=>{duration.select();fitRestField();};
  duration.oninput=()=>{
    if(!validSeconds(duration.value))return;
    seconds=Number(duration.value);
    saveDuration();
  };
  duration.onblur=()=>{duration.value=seconds;fitRestField();};
  duration.onkeydown=e=>{if(e.key==='Enter')duration.blur();};
  document.addEventListener('visibilitychange',()=>{if(rest)drawClock();});
  window.addEventListener('pageshow',()=>{if(rest)drawClock();});
  new MutationObserver(()=>{if(rest)drawClock();}).observe(byId('appContent'),{childList:true});
  document.addEventListener('click',event=>{
    if(event.target.closest('[data-stop-rest]'))return stopClock();
    if(rest && event.target.closest('[data-more-rest]')){
      rest.end+=15000;
      saveClock();
      drawClock();
      return;
    }
  });

  window.updateWorkoutCompletion = (row,set,name,date) => {
    if (!row) return;
    const wasComplete=row.hasAttribute('data-complete');
    const complete=isRecordedSet(set,name);
    row.toggleAttribute('data-complete',complete);
    if (complete===wasComplete) return;
    const context=row.closest('#memberExercisesContainer').dataset.positionKey;
    const index=Number(row.closest('[data-exercise-index]').dataset.exerciseIndex);
    if (!complete) {
      if(sourceSet===set || (!sourceSet && rest?.context===context && rest.index===index && rest.row===row.sectionRowIndex)) stopClock();
      return;
    }
    if(enabled.checked && date===getTodayISODate()){
      sourceSet=set;
      rest={end:Date.now()+seconds*1000,context,index,row:row.sectionRowIndex};
      saveClock();
      drawClock();
    }
  };

  // Only restore into the same workout. A group change or remote replacement
  // must never write an old exercise into another member's log.
  let undoTimer;
  const undo = document.createElement('div');
  undo.id = 'workoutUndo';
  undo.hidden = true;
  undo.setAttribute('role','status');
  document.body.append(undo);
  window.addEventListener('lcf-language',()=>{
    if (rest) drawClock();
    if (!undo.hidden) {
      undo.firstChild.nodeValue = tr(undo.dataset.message);
      undo.querySelector('.undo-action').textContent = tr('Hoàn tác');
    }
  });
  function positionUndo() {
    const viewport = window.visualViewport;
    if (undo.hidden || !viewport) return;
    const covered = window.innerHeight-viewport.height-viewport.offsetTop;
    undo.style.bottom = covered>120 ? (covered+8)+'px' : '';
  }
  window.visualViewport?.addEventListener('resize',positionUndo);
  window.visualViewport?.addEventListener('scroll',positionUndo);
  function clearUndo() {
    clearTimeout(undoTimer);
    undo.hidden = true;
    undo.replaceChildren();
  }
  window.offerWorkoutUndo = (member,date,log,index,item,setIndex) => {
    clearUndo();
    const isSet = Number.isInteger(setIndex);
    if (sourceSet && (sourceSet===item || item.sets?.includes(sourceSet))) stopClock();
    const exercise = isSet ? log.exercises[index] : item;
    const restore = button(tr('Hoàn tác'),'undo-action');
    undo.dataset.message = isSet ? 'Đã xóa set' : 'Đã xóa bài tập';
    undo.append(tr(undo.dataset.message), restore);
    undo.hidden = false;
    positionUndo();
    if(isSet) motion(undo,[{opacity:0,translate:'0 8px'},{opacity:1,translate:'0 0'}]);
    undoTimer = setTimeout(clearUndo,6000);
    restore.onclick = () => {
      clearUndo();
      const destination = isSet ? log.exercises.indexOf(exercise) : Math.min(index,log.exercises.length);
      if (!appData.members.includes(member) || member.logs[date] !== log || destination < 0 ||
          (!isSet && item.name && log.exercises.some(e => e.name === item.name))) {
        showToast(tr('Buổi tập đã thay đổi, không thể hoàn tác.'), 'error');
        return;
      }
      const deck = byId('memberExercisesContainer');
      deck?._deleteFeedbackCleanup?.();
      if (isSet) exercise.sets.splice(setIndex,0,item);
      else log.exercises.splice(destination,0,item);
      persistData();
      if (appData.activeTab !== 'track' || activeTrackMemberId !== member.id ||
          (member.selectedDate || getTodayISODate()) !== date) return;
      refreshMemberExercises(member.id);
      deck?.dispatchEvent(new CustomEvent('track-select-index',{detail:destination}));
    };
  };

  // A left swipe reveals an explicit action. A vertical scroll or long press
  // remains available to the deck and its reorder handler.
  let reveal = null;
  function hideAction() {
    if (!reveal) return;
    reveal.card.style.removeProperty('translate');
    reveal.action.remove();
    reveal = null;
  }
  document.addEventListener('scroll',event=>{
    if (event.target.id === 'memberExercisesContainer') hideAction();
  },true);
  document.addEventListener('pointerdown',event=>{
    if (event.target.closest('.swipe-delete')) return;
    hideAction();
    const card = event.target.closest('#memberExercisesContainer > .track-active');
    if (!card || !event.isPrimary || event.button !== 0 || event.clientX < 24 ||
        event.target.closest('button,input,select,textarea,a,label,[contenteditable], [data-set-input-hit-area]')) return;
    const deck = card.parentElement;
    const controller = new AbortController();
    const {signal} = controller;
    let distance = 0, horizontal = false;
    const expire = setTimeout(()=>controller.abort(),330);
    function finish(e) {
      if (e.pointerId !== event.pointerId) return;
      controller.abort();
      clearTimeout(expire);
      if (!horizontal) return;
      card.style.removeProperty('translate');
      if (e.type !== 'pointerup' || distance < 55 || !card.isConnected ||
          !card.classList.contains('track-active')) return;
      const action = button(tr('Xóa bài'),'swipe-delete');
      const rect = card.getBoundingClientRect(), bounds = deck.getBoundingClientRect();
      const top = Math.max(rect.top,bounds.top), bottom = Math.min(rect.bottom,bounds.bottom);
      action.style.top = (top+bottom)/2-22+'px';
      action.style.left = rect.right-74+'px';
      card.style.translate = '-82px 0';
      reveal = {card, action};
      action.onclick = () => {
        hideAction();
        if (card.isConnected && card.classList.contains('track-active'))
          removeExerciseFromMemberLog(deck.dataset.memberId,Number(card.dataset.exerciseIndex));
      };
      document.body.append(action);
    }
    document.addEventListener('pointermove',e=>{
      if (e.pointerId !== event.pointerId) return;
      const dx = event.clientX-e.clientX, dy = Math.abs(e.clientY-event.clientY);
      if (!horizontal) {
        if (Math.max(Math.abs(dx),dy)<12) return;
        clearTimeout(expire);
        if (dx<dy*1.4 || dx<=0) return controller.abort();
        horizontal = true;
      }
      distance = Math.max(0,Math.min(88,dx));
      if (!reduced.matches) card.style.translate = -distance+'px 0';
    },{signal,passive:true});
    for (const type of ['pointerup','pointercancel']) document.addEventListener(type,finish,{signal});
  },true);
  window.addEventListener('resize',hideAction);
  new MutationObserver(()=>{
    if(reveal && (!reveal.card.isConnected || !reveal.card.classList.contains('track-active')))hideAction();
  }).observe(byId('appContent'),{subtree:true,childList:true});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hideAction();});

  document.addEventListener('click',event=>{
    if(!event.target.closest('#chooseRoutine'))return;
    const dialog=byId('routineDialog'), choices=byId('routineChoices');
    const deck=byId('memberExercisesContainer');
    choices.replaceChildren();
    for(const routine of appData.routines || []){
      const row=button(routineLabel(routine),'routine-choice');
      const count=document.createElement('span');
      count.textContent=countLabel(routine.exercises?.length || 0,'bài','exercise');
      row.append(count);
      row.onclick=()=>{
        dialog.close();
        if(deck.isConnected)applyRoutineToMember(deck.dataset.memberId,routine.id);
      };
      choices.append(row);
    }
    if(!choices.childElementCount)choices.textContent=tr('Bạn có thể tạo Routine trong Lịch Tập.');
    dialog.showModal();
  });

  // Keep the original form and its validation. Drag only the grip, never the inputs.
  for (const id of ['settingsDialog','routineDialog','memberDialog','addMemberModal','editMemberModal','syncModal','pwaHelpModal']) {
    const layer = byId(id);
    if (!layer) continue;
    const dialog = layer instanceof HTMLDialogElement;
    const panel = dialog ? layer : layer.firstElementChild;
    const grip = button('', 'sheet-grip');
    grip.setAttribute('aria-label',tr('Đóng'));
    panel.prepend(grip);
    panel.classList.add('workout-sheet');
    if (!dialog) layer.classList.add('sheet-layer');
    const values = () => JSON.stringify([...panel.querySelectorAll('input,textarea,select')].map(el=>el.value));
    let original, closing = false;
    const open = () => dialog ? layer.open : !layer.classList.contains('hidden');
    new MutationObserver(()=>{
      closing = false;
      if (!open()) return;
      original = values();
      if (mobile.matches) motion(panel,[{transform:'translateY(100%)'},{transform:'translateY(0)'}],280);
    }).observe(layer,{attributes:true,attributeFilter:[dialog?'open':'class']});
    function dismiss(from=0) {
      if (!open() || closing || (!dialog && values()!==original)) return;
      closing = true;
      const animation = mobile.matches && motion(panel,[{transform:'translateY('+from+'px)'},{transform:'translateY(100%)'}],190);
      const close = () => {
        if (!closing) return;
        if (dialog) layer.close();
        else {layer.classList.add('hidden');layer.classList.remove('flex');}
      };
      if (animation) animation.onfinish=close;
      else close();
    }
    layer.addEventListener('click',e=>{
      if (!mobile.matches || e.target!==layer) return;
      const r=panel.getBoundingClientRect();
      if (e.clientY<r.top || e.clientX<r.left || e.clientX>r.right) dismiss();
    });
    grip.onclick=()=>dismiss();
    grip.onpointerdown=e=>{
      if (!e.isPrimary || closing) return;
      grip.setPointerCapture(e.pointerId);
      let dy=0;
      grip.onpointermove=move=>{
        dy=Math.max(0,move.clientY-e.clientY);
        if(!reduced.matches)panel.style.transform='translateY('+dy+'px)';
      };
      grip.onpointercancel=()=>{dy=0;};
      grip.onlostpointercapture=()=>{
        grip.onpointermove=null;
        panel.style.removeProperty('transform');
        grip.onclick=event=>{if(event.detail===0 || dy<5)dismiss();};
        if (dy>=65 && (dialog || values()===original)) dismiss(dy);
        else motion(panel,[{transform:'translateY('+dy+'px)'},{transform:'translateY(0)'}]);
      };
    };
  }
})();
