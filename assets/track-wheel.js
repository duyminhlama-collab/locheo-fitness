(() => {
'use strict';
const standalone=matchMedia('(display-mode: standalone)');
const mode=()=>document.documentElement.classList.toggle('standalone-app',navigator.standalone===true||standalone.matches);mode();standalone.addEventListener('change',mode);
let root, cleanup;
function init(){
 const next=document.getElementById('memberExercisesContainer');if(next===root)return;
 cleanup?.();root=next;if(!root)return;
 const deck=root, controller=new AbortController(), signal=controller.signal;
 let cards=[],active=0,frame=0,painted=null;
 const key='lcf-track-vertical-position';
 deck.classList.add('track-deck'); document.body.classList.add('track-layout');
 const on=(type,fn)=>deck.addEventListener(type,fn,{passive:true,signal});
 // Measure the usable deck, not the center of the whole device screen.
 function visibleHeight(){
   const rect=deck.getBoundingClientRect(), viewport=window.visualViewport;
   return Math.max(1,Math.min(rect.bottom,viewport ? viewport.offsetTop+viewport.height : innerHeight)-rect.top);
 }
 // Lift short cards slightly above center; tall cards still start at the top.
 // Read layout once after resizing. Scrolling only needs the cached ranges.
 let ranges=[];
 function snapTop(card){return ranges[cards.indexOf(card)]?.top ?? 0;}
 function focusedCardIndex(){
   return editing() ? cards.indexOf(document.activeElement.closest('[data-exercise-index]')) : -1;
 }
 function limitScroll(value,index=focusedCardIndex()){
   const range=ranges[index];
   if(!range || deck.dataset.deleting)return value;
   const bottom=cards[index].offsetTop+range.height+8-visibleHeight();
   return Math.max(range.top,Math.min(value,Math.max(range.top,bottom)));
 }
 function updateInsets(){
   const available=deck.clientHeight-16;
   const heights=cards.map(card=>card.offsetHeight);
   const insets=heights.map(height=>Math.max(0,(available-height)/2-48));
   cards.forEach((card,i)=>{
     const value=insets[i]+'px';
     if(card.style.getPropertyValue('--track-card-inset')!==value)card.style.setProperty('--track-card-inset',value);
   });
   deck.style.setProperty('--track-leading',Math.max(0,(insets[0]||0)-12)+'px');
   const trailing=cards.length?Math.max(0,available-heights.at(-1)-insets.at(-1)):0;
   const covered=editing()?Math.max(0,deck.clientHeight-visibleHeight()):0;
   deck.style.setProperty('--track-trailing',Math.max(0,trailing+covered-12)+'px');
   ranges=cards.map((card,i)=>{
     const top=card.offsetTop-8-insets[i];
     return {top,end:top+Math.max(0,heights[i]-available),height:heights[i]};
   });
 }
 let layoutFrame=0;
 function reflow(){
   if(layoutFrame)return;
   layoutFrame=requestAnimationFrame(()=>{
     layoutFrame=0;if(!deck.isConnected||deck.dataset.deleting||deck.dataset.reordering)return;
     const current=cards[active];
     updateInsets();
     if(!touching && current && !editing()){
       const top=snapTop(current), overflow=Math.max(0,current.offsetHeight-visibleHeight()+16);
       deck.scrollTop=overflow ? Math.max(top,Math.min(deck.scrollTop,top+overflow)) : top;
     }
     schedule();
   });
 }
 const cardResize=new ResizeObserver(reflow);
 let offset=0, lastSaved='';
 function remember(){
   const value=JSON.stringify({context:deck.dataset.positionKey,index:active,offset});
   if(value===lastSaved)return;
   try{localStorage.setItem(key,value);lastSaved=value;}catch{}
 }
 let blending=[];
 function blendRings(center){
   const left=center<ranges[active]?.top ? active-1 : active;
   const start=ranges[left]?.end, end=ranges[left+1]?.top;
   // A tall card keeps its full ring while scrolling inside its own range.
   const pair=center>start+0.5 && center<end-0.5 ? [cards[left],cards[left+1]] : [];
   for(const card of blending)if(!pair.includes(card)){
     delete card.dataset.blending;
     card.style.removeProperty('--swipe-opacity');
     card.style.removeProperty('--swipe-ring');
   }
   blending=pair;
   if(!pair.length)return;
   const progress=(center-start)/(end-start);
   pair.forEach((card,i)=>{
     const weight=i?progress:1-progress;
     // The ring inherits the card's dimming. Compensate for that layer.
     const opacity=.42+.58*weight;
     if(!card.hasAttribute('data-blending'))card.dataset.blending='';
     card.style.setProperty('--swipe-opacity',opacity.toFixed(4));
     card.style.setProperty('--swipe-ring',(weight/opacity).toFixed(4));
   });
 }
 function paint(){frame=0;if(!deck.isConnected||deck.dataset.deleting||deck.dataset.reordering)return;const center=deck.scrollTop;let best=Infinity;
 const editIndex=focusedCardIndex();
 // Keyboard scrolling is not a change of exercise. Keep the counter, ring
 // and saved position on the card that owns the focused field.
 if(editIndex>=0){
   active=editIndex;
   const bounded=limitScroll(center,editIndex);
   if(Math.abs(center-bounded)>.5)deck.scrollTop=bounded;
 }
 else for(let i=0;i<ranges.length;i++){
   const {top,end}=ranges[i], distance=Math.max(0,top-center,center-end);
   if(distance<best){best=distance;active=i;}
 }
 blendRings(editIndex>=0 ? ranges[editIndex].top : center);
 const counter=document.getElementById('trackExercisePosition');const label=cards.length?tr('Bài')+' '+(active+1)+'/'+cards.length:tr('Chưa có bài tập');if(counter&&counter.textContent!==label)counter.textContent=label;
 const range=ranges[active];
 offset=range?Math.max(0,Math.min(range.end,center)-range.top):0;
 const current=cards[active];
 if(current!==painted){
   for(const previous of deck.querySelectorAll(':scope > .track-active')){
     if(previous===current)continue;
     previous.classList.remove('track-active');
     previous.removeAttribute('aria-current');
   }
   if(current){
     current.classList.add('track-active');
     current.setAttribute('aria-current','true');
   }
   // The hidden advice panel is populated by focusSetAdvice on first edit.
   painted=current;
 }
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(paint);}
 function update(){cardResize.disconnect();cards=[...deck.querySelectorAll(':scope > [data-exercise-index]')];for(const card of cards)cardResize.observe(card);updateInsets();schedule();}
 const observer=new MutationObserver(update);observer.observe(deck,{childList:true});update();
 try{
   const saved=JSON.parse(localStorage.getItem(key));
   if(saved?.context===deck.dataset.positionKey && Number.isInteger(saved.index)){
     active=Math.max(0,Math.min(saved.index,cards.length-1));
     offset=Number.isFinite(saved.offset)?Math.max(0,saved.offset):0;
   }
 }catch{}
 const initial=ranges[active];
 if(initial)deck.scrollTop=Math.min(initial.end,initial.top+offset);
 function selectIndex(index){deck._deleteFeedbackCleanup?.();delete deck.dataset.swiping;update();const c=cards[index];
   if(focusedCardIndex()>=0 && !c?.contains(document.activeElement))document.activeElement.blur();
   if(c){deck.scrollTo({top:snapTop(c),behavior:'instant'});}else{active=0;}paint();remember();}
 deck.addEventListener('track-select-index',e=>selectIndex(e.detail),{signal});
 deck.addEventListener('track-sets-changed',event=>{
   const index=cards.indexOf(event.target);
   if(index<0)return;
   active=index;
   updateInsets();
   const {top,end}=ranges[index];
   if(!editing())deck.scrollTop=Math.max(top,Math.min(end,deck.scrollTop));
   reflow();
 },{signal});
 let settleTimer=0, touching=false, edgeGesture=null;
 on('track-reorder-start',()=>{
   clearTimeout(settleTimer);
   edgeGesture=null;
   delete deck.dataset.swiping;
   deck.style.scrollSnapType='none';
 });
 on('track-reorder-end',()=>{deck.style.scrollSnapType=editing()?'none':'';});
 function settle(){if(touching||deck.dataset.reordering)return;clearTimeout(settleTimer);paint();remember();
   if(deck.hasAttribute('data-swiping')){
     void deck.offsetWidth;
     delete deck.dataset.swiping;
   }
 }
 function scrolling(){
   if(deck.dataset.reordering)return;
   if(editing()){
     const bounded=limitScroll(deck.scrollTop);
     if(Math.abs(deck.scrollTop-bounded)>.5)deck.scrollTop=bounded;
     schedule();
     return;
   }
   const range=ranges[active];
   if(!deck.dataset.deleting && range && !deck.hasAttribute('data-swiping') &&
      (blending.length || deck.scrollTop<range.top-.5 || deck.scrollTop>range.end+.5))deck.dataset.swiping='';
   clearTimeout(settleTimer);settleTimer=setTimeout(settle,160);schedule();
 }
 on('scroll',scrolling);on('scrollend',settle);
 deck.addEventListener('pointerdown',event=>{
   if(!editing() || event.target.closest('input,textarea,select,button,a,summary,[role="button"]'))return;
   if(event.target.closest('.exercise-note') && document.activeElement.closest('[data-exercise-index]')?.contains(event.target)){
     event.preventDefault();
     event.target.closest('.exercise-note').querySelector('textarea')?.focus({preventScroll:true});
     return;
   }
   if(document.activeElement.closest('[data-exercise-index]')?.contains(event.target))event.preventDefault();
 },{signal});
 document.addEventListener('touchstart',event=>{
   edgeGesture=null;
   if(event.touches.length!==1 || !deck.isConnected)return;
   const touch=event.touches[0], rect=deck.getBoundingClientRect();
   if(touch.clientY<rect.top || touch.clientY>rect.bottom)return;
   if(deck.contains(event.target)){
     touching=true;
     if(editing() && !event.target.closest('textarea,select,[data-transfer-options],.overflow-y-auto')){
       edgeGesture={x:touch.clientX,y:touch.clientY,top:deck.scrollTop,moving:false,snap:deck.style.scrollSnapType};
     }
     return;
   }
   if(event.target.closest('button,input,textarea,select,a,dialog,header,#mobileNavigationDock'))return;
   if(touch.clientX>=rect.left && touch.clientX<=rect.right)return;
   touching=true;
   edgeGesture={x:touch.clientX,y:touch.clientY,top:deck.scrollTop,moving:false,snap:deck.style.scrollSnapType};
 },{passive:true,signal});
 document.addEventListener('touchmove',event=>{
   if(!edgeGesture || deck.dataset.reordering || event.touches.length!==1)return;
   const touch=event.touches[0], dy=touch.clientY-edgeGesture.y, dx=touch.clientX-edgeGesture.x;
   if(!edgeGesture.moving){
     if(Math.max(Math.abs(dx),Math.abs(dy))<6)return;
     if(Math.abs(dx)>Math.abs(dy)){edgeGesture=null;return;}
     edgeGesture.moving=true;deck.style.scrollSnapType='none';
   }
   if(event.cancelable)event.preventDefault();
   deck.scrollTop=limitScroll(edgeGesture.top-dy);scrolling();
 },{passive:false,signal});
 function endTouch(){
   touching=false;
   if(focusedCardIndex()>=0)reflow();
   if(edgeGesture?.moving)deck.style.scrollSnapType=edgeGesture.snap;
   edgeGesture=null;clearTimeout(settleTimer);settleTimer=setTimeout(settle,180);
 }
 document.addEventListener('touchend',endTouch,{passive:true,signal});
 document.addEventListener('touchcancel',endTouch,{passive:true,signal});
 const resize=new ResizeObserver(reflow);resize.observe(deck);
 const viewport=window.visualViewport;
 // Keep the layout viewport stable while the software keyboard overlays it.
 // Never hide the profile/header or resize Track to visualViewport.height.
 let releaseTimer=0, frozenHeight=0;
 function editing(){return deck.contains(document.activeElement)&&document.activeElement.matches('input,textarea');}
 function keyboard(){
   if(deck.dataset.reordering)return;
   clearTimeout(releaseTimer);
   document.body.classList.toggle('track-keyboard',editing());
   if(!editing() && deck.style.scrollSnapType==='none' && !deck.dataset.deleting && ranges[active]){
     const {top,end}=ranges[active];
     deck.scrollTop=Math.max(top,Math.min(end,deck.scrollTop));
   }
   deck.style.scrollSnapType=editing()?'none':'';
   reflow();
   if(editing()){
     if(!frozenHeight) frozenHeight=document.body.getBoundingClientRect().height;
     document.body.style.setProperty('--track-height',frozenHeight+'px');
   } else {
     releaseTimer=setTimeout(()=>{if(!editing()){frozenHeight=0;document.body.style.removeProperty('--track-height');}},300);
   }
 }
 viewport?.addEventListener('resize',keyboard,{signal});
 viewport?.addEventListener('scroll',()=>{if(editing())reflow();},{passive:true,signal});
 on('focusin',event=>{
   keyboard();
   if(editing())paint();
   if(event.target.matches('[data-weight-input],[data-reps-input]'))event.target.select();
 });
 // Let focus move to the next field before re-enabling snapping.
 on('focusout',()=>queueMicrotask(()=>{if(deck.isConnected&&!editing())keyboard();}));

 cleanup=()=>{deck._deleteFeedbackCleanup?.();clearTimeout(releaseTimer);clearTimeout(settleTimer);if(edgeGesture?.moving)deck.style.scrollSnapType=edgeGesture.snap;remember();controller.abort();observer.disconnect();resize.disconnect();cardResize.disconnect();cancelAnimationFrame(frame);cancelAnimationFrame(layoutFrame);document.body.classList.remove('track-layout','track-keyboard');document.body.style.removeProperty('--track-height');};
}
new MutationObserver(init).observe(document.getElementById('appContent'),{childList:true,subtree:true});init();
})();

// Page swipes use native scrolling; custom rubber-band handling is disabled.
