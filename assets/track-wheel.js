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
 function cardInset(card){return Math.max(0,window.innerHeight/2-deck.getBoundingClientRect().top-8-card.offsetHeight/2);}
 function snapTop(card){return card.offsetTop-8-cardInset(card);}
 function updateInsets(){for(const card of cards){const value=cardInset(card)+'px';if(card.style.getPropertyValue('--track-card-inset')!==value)card.style.setProperty('--track-card-inset',value);}}
 const cardResize=new ResizeObserver(()=>{updateInsets();schedule();});
 function remember(){try{localStorage.setItem(key,JSON.stringify({context:deck.dataset.positionKey,index:active}));}catch{}}
 function paint(){frame=0;if(!deck.isConnected||deck.dataset.deleting)return;const center=deck.scrollTop;let best=Infinity;
 const positions=cards.map(c=>Math.max(snapTop(c),Math.min(center,snapTop(c)+Math.max(0,c.offsetHeight-deck.clientHeight+16))));
 positions.forEach((p,i)=>{if(Math.abs(p-center)<best){best=Math.abs(p-center);active=i;}});
 const counter=document.getElementById('trackExercisePosition');const label=cards.length?'Bài '+(active+1)+'/'+cards.length:'Chưa có bài tập';if(counter&&counter.textContent!==label)counter.textContent=label;
 const current=cards[active];for(const card of cards){if(card!==current&&card.classList.contains('track-active')){card.classList.remove('track-active');card.style.setProperty('--selection-opacity','0');card.removeAttribute('aria-current');}}if(current!==painted){if(painted){painted.classList.remove('track-active');painted.style.setProperty('--selection-opacity','0');painted.removeAttribute('aria-current');}if(current){current.classList.add('track-active');current.style.setProperty('--selection-opacity','1');current.setAttribute('aria-current','true');if(typeof prepareSetAdvice==='function')prepareSetAdvice(current,deck.dataset.memberId,Number(current.dataset.exerciseIndex));}painted=current;}
 if(current){
   const opacity=matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : Math.max(0,1-best/Math.max(1,current.offsetHeight*.18));
   const value=opacity.toFixed(3);
   if(current.style.getPropertyValue('--selection-opacity')!==value)current.style.setProperty('--selection-opacity',value);
 }
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(paint);}
 function update(){cardResize.disconnect();cards=[...deck.querySelectorAll(':scope > [data-exercise-index]')];for(const card of cards)cardResize.observe(card);updateInsets();schedule();}
 const observer=new MutationObserver(update);observer.observe(deck,{childList:true});update();
 try{const saved=JSON.parse(localStorage.getItem(key));if(saved?.context===deck.dataset.positionKey)active=Math.min(saved.index,cards.length-1);}catch{}
 const initialIndex=active;
 requestAnimationFrame(()=>{const c=cards[initialIndex];if(c)deck.scrollTop=snapTop(c);schedule();});
 function selectIndex(index){deck._deleteFeedbackCleanup?.();update();const c=cards[index];if(c){deck.scrollTo({top:snapTop(c),behavior:'instant'});}else{active=0;}paint();remember();}
 deck.addEventListener('track-select-index',e=>selectIndex(e.detail),{signal});
 deck.addEventListener('track:after-delete',e=>selectIndex(e.detail.focusIndex),{signal});
 let settleTimer=0, touching=false, edgeGesture=null;
 function settle(){if(touching)return;clearTimeout(settleTimer);paint();remember();}
 function scrolling(){clearTimeout(settleTimer);settleTimer=setTimeout(settle,160);schedule();}
 on('scroll',scrolling);on('scrollend',settle);on('pointerup',remember);
 document.addEventListener('touchstart',event=>{
   edgeGesture=null;
   if(event.touches.length!==1 || !deck.isConnected)return;
   const touch=event.touches[0], rect=deck.getBoundingClientRect();
   if(touch.clientY<rect.top || touch.clientY>rect.bottom)return;
   if(deck.contains(event.target)){touching=true;return;}
   if(event.target.closest('button,input,textarea,select,a,dialog,header,#mobileNavigationDock'))return;
   if(touch.clientX>=rect.left && touch.clientX<=rect.right)return;
   touching=true;
   edgeGesture={x:touch.clientX,y:touch.clientY,top:deck.scrollTop,moving:false,snap:deck.style.scrollSnapType};
 },{passive:true,signal});
 document.addEventListener('touchmove',event=>{
   if(!edgeGesture || event.touches.length!==1)return;
   const touch=event.touches[0], dy=touch.clientY-edgeGesture.y, dx=touch.clientX-edgeGesture.x;
   if(!edgeGesture.moving){
     if(Math.max(Math.abs(dx),Math.abs(dy))<6)return;
     if(Math.abs(dx)>Math.abs(dy)){edgeGesture=null;return;}
     edgeGesture.moving=true;deck.style.scrollSnapType='none';
   }
   if(event.cancelable)event.preventDefault();
   deck.scrollTop=edgeGesture.top-dy;scrolling();
 },{passive:false,signal});
 function endTouch(){
   touching=false;
   if(edgeGesture?.moving)deck.style.scrollSnapType=edgeGesture.snap;
   edgeGesture=null;clearTimeout(settleTimer);settleTimer=setTimeout(settle,180);
 }
 document.addEventListener('touchend',endTouch,{passive:true,signal});
 document.addEventListener('touchcancel',endTouch,{passive:true,signal});
 const resize=new ResizeObserver(()=>{updateInsets();schedule();});resize.observe(deck);
 const viewport=window.visualViewport;
 // Keep the layout viewport stable while the software keyboard overlays it.
 // Never hide the profile/header or resize Track to visualViewport.height.
 let releaseTimer=0, frozenHeight=0;
 function editing(){return deck.contains(document.activeElement)&&document.activeElement.matches('input,textarea');}
 function keyboard(){
   clearTimeout(releaseTimer);
   if(editing()){
     if(!frozenHeight) frozenHeight=document.body.getBoundingClientRect().height;
     document.body.style.setProperty('--track-height',frozenHeight+'px');
   } else {
     releaseTimer=setTimeout(()=>{if(!editing()){frozenHeight=0;document.body.style.removeProperty('--track-height');}},300);
   }
 }
 viewport?.addEventListener('resize',keyboard,{signal});on('focusin',keyboard);on('focusout',keyboard);

 cleanup=()=>{deck._deleteFeedbackCleanup?.();clearTimeout(releaseTimer);clearTimeout(settleTimer);if(edgeGesture?.moving)deck.style.scrollSnapType=edgeGesture.snap;remember();controller.abort();observer.disconnect();resize.disconnect();cardResize.disconnect();cancelAnimationFrame(frame);document.body.classList.remove('track-layout','track-keyboard');document.body.style.removeProperty('--track-height');};
}
new MutationObserver(init).observe(document.getElementById('appContent'),{childList:true,subtree:true});init();
})();

// Page swipes use native scrolling; custom rubber-band handling is disabled.
