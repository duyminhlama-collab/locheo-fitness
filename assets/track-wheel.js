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
 const key='lcf-track-horizontal-position';
 deck.classList.add('track-deck'); document.body.classList.add('track-layout');
 const on=(type,fn)=>deck.addEventListener(type,fn,{passive:true,signal});
 function remember(){try{localStorage.setItem(key,JSON.stringify({context:deck.dataset.positionKey,index:active}));}catch{}}
 function paint(){frame=0;if(!deck.isConnected||deck.dataset.deleting)return;const center=deck.scrollLeft+deck.clientWidth/2;let best=Infinity;
 const positions=cards.map(c=>c.offsetLeft+c.offsetWidth/2);
 positions.forEach((p,i)=>{if(Math.abs(p-center)<best){best=Math.abs(p-center);active=i;}});
 const counter=document.getElementById('trackExercisePosition');const label=cards.length?'Bài '+(active+1)+'/'+cards.length:'Chưa có bài tập';if(counter&&counter.textContent!==label)counter.textContent=label;
 const current=cards[active];for(const card of cards){if(card!==current&&card.classList.contains('track-active')){card.classList.remove('track-active');card.style.setProperty('--selection-opacity','0');card.removeAttribute('aria-current');}}if(current!==painted){if(painted){painted.classList.remove('track-active');painted.style.setProperty('--selection-opacity','0');painted.removeAttribute('aria-current');}if(current){current.classList.add('track-active');current.style.setProperty('--selection-opacity','1');current.setAttribute('aria-current','true');if(typeof prepareSetAdvice==='function')prepareSetAdvice(current,deck.dataset.memberId,Number(current.dataset.exerciseIndex));}painted=current;}
 if(current){
   const opacity=matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : Math.max(0,1-best/Math.max(1,current.offsetWidth*.18));
   const value=opacity.toFixed(3);
   if(current.style.getPropertyValue('--selection-opacity')!==value)current.style.setProperty('--selection-opacity',value);
 }
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(paint);}
 function update(){cards=[...deck.querySelectorAll(':scope > [data-exercise-index]')];schedule();}
 const observer=new MutationObserver(update);observer.observe(deck,{childList:true});update();
 try{const saved=JSON.parse(localStorage.getItem(key));if(saved?.context===deck.dataset.positionKey)active=Math.min(saved.index,cards.length-1);}catch{}
 const initialIndex=active;
 requestAnimationFrame(()=>{const c=cards[initialIndex];if(c)deck.scrollLeft=c.offsetLeft-(deck.clientWidth-c.offsetWidth)/2;schedule();});
 function selectIndex(index){deck._deleteFeedbackCleanup?.();update();const c=cards[index];if(c){deck.scrollTo({left:c.offsetLeft-(deck.clientWidth-c.offsetWidth)/2,behavior:'instant'});}else{active=0;}paint();remember();}
 deck.addEventListener('track-select-index',e=>selectIndex(e.detail),{signal});
 deck.addEventListener('track:after-delete',e=>selectIndex(e.detail.focusIndex),{signal});
 on('scroll',schedule);on('scrollend',remember);on('pointerup',remember);
 const resize=new ResizeObserver(schedule);resize.observe(deck);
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

 cleanup=()=>{deck._deleteFeedbackCleanup?.();clearTimeout(releaseTimer);remember();controller.abort();observer.disconnect();resize.disconnect();cancelAnimationFrame(frame);document.body.classList.remove('track-layout','track-keyboard');document.body.style.removeProperty('--track-height');};
}
new MutationObserver(init).observe(document.getElementById('appContent'),{childList:true,subtree:true});init();
})();

// Page swipes use native scrolling; custom rubber-band handling is disabled.
