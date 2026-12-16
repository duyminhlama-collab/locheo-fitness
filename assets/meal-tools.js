window.MealTools = (() => {
    'use strict';
    const t = (vi,en) => isEnglish() ? en : vi;
    const esc = x => escapeAttrValue(String(x));
    const normalize = x => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d')
        .replace(/\blon\b/g,'heo').replace(/\b(?:dau hu|tau hu)\b/g,'dau phu').replace(/\bba roi\b/g,'ba chi')
        .replace(/[^a-z0-9]+/g,' ').trim();
    const groups=[...foodCatalog.groups,['Món Việt','Vietnamese dishes']];
    const vnGroup=groups.length-1;
    const aliases=new Map([['com ga','chicken rice'],['chao suon','pork rib porridge'],
        ['pho ga','chicken pho'],['pho bo tai','rare beef pho'],['pho bo chin','beef pho'],
        ['bun cha','grilled pork vermicelli']]);
    const catalog=[
        ...foodCatalog.rows.map(([vi,kcal,group,id,en,macros])=>({vi,en,kcal,group,id,macros})),
        ...(foodCatalog.dishes||[]).map(([vi,en,id,kcal,macros,grams])=>({vi,en,kcal,id,macros,grams,group:vnGroup}))
    ].map(x=>({...x,viKey:normalize(x.vi),enKey:normalize(x.en),alias:aliases.get(normalize(x.vi))||''}));
    const viWords=new Set(catalog.flatMap(x=>x.viKey.split(' ')));
    const enWords=new Set(catalog.flatMap(x=>x.enKey.split(' ')));
    function language(query){
        if(/[đĐ]|[\u0300-\u036f]/.test(query.normalize('NFD')))return 'vi';
        const key=normalize(query);
        const vi=catalog.some(x=>x.viKey===key);
        const en=catalog.some(x=>x.enKey===key || x.alias===key);
        if(vi!==en)return vi?'vi':'en';
        const score=key.split(' ').reduce((n,w)=>n+Number(viWords.has(w))-Number(enWords.has(w)),0);
        return score>0?'vi':score<0?'en':isEnglish()?'en':'vi';
    }
    function matches(query,group='') {
        const q=normalize(query), terms=q.split(' ');
        if(!q)return [];
        const lang=language(query), raw=query.trim().toLowerCase().normalize('NFC');
        const results=[];
        function score(key){
            if(key===q)return 0;
            if(key.startsWith(q+' '))return 1;
            if((' '+key+' ').includes(' '+q+' '))return 2;
            if(key.startsWith(q))return 3;
            if(terms.every(term=>(' '+key).includes(' '+term)))return 4;
            return Infinity;
        }
        for(const x of catalog){
            if(group!=='' && x.group!==Number(group))continue;
            const vi=score(x.viKey),en=Math.min(score(x.enKey),score(x.alias));
            if(!Number.isFinite(Math.min(vi,en)))continue;
            const useVi=lang==='vi'?Number.isFinite(vi):!Number.isFinite(en);
            const name=useVi?x.vi:x.en, rank=useVi?vi:en;
            const accentPenalty=useVi && raw!==q && !name.toLowerCase().includes(raw)?1:0;
            results.push({...x,name,rank:rank+accentPenalty+(useVi!==(lang==='vi')?10:0)});
        }
        return results.sort((a,b)=>a.rank-b.rank || Number(!!b.grams)-Number(!!a.grams));
    }
    function hint(x){
        const sample=x.group===vnGroup;
        return {name:x.name,qty:sample?1:100,unit:sample?'portion':'g',rate:x.kcal,macros:x.macros,
            ...(sample?{dishId:x.id}:{})};
    }
    const byId=new Map(catalog.filter(x=>x.group===vnGroup).map(x=>[x.id,x]));
    function servingLabel(entry){
        const dish=byId.get(entry?.dishId);
        if(!dish)return t('phần','serving');
        if(/^Cháo /i.test(dish.vi))return t('bát','bowl');
        if(/^(?:Phở|Bún|Hủ tiếu|Bánh canh) /i.test(dish.vi) && !/xào|cuốn|đậu|chả|trộn|khô|thịt nướng/i.test(dish.vi))return t('tô','bowl');
        return t('suất','serving');
    }
    function servingWeight(entry){return byId.get(entry?.dishId)?.grams}
    // Per serving or per 100 g/ml, always in protein, carbohydrate, fat order.
    function fromSource(row,off) {
        const values=off ? ['proteins','carbohydrates','fat'].map(key=>row?.nutriments?.[key+'_100g']) :
            [1003,1005,1004].map(id=>row?.foodNutrients?.find(n=>n.nutrientId===id)?.value);
        return values.map(x=>x!=null && String(x).trim()!=='' && Number.isFinite(Number(x)) && Number(x)>=0 ? Number(x):null);
    }
    function macroRates(entry) {
        if (Array.isArray(entry.macros)) return entry.macros;
        // Older library entries have no ID. Only infer from an unambiguous exact match.
        if (entry.unit==='g' && !entry.code) {
            const matched=catalog.filter(x=>x.group!==vnGroup && (x.vi===entry.name || x.en===entry.name) && x.kcal===Number(entry.rate));
            if (matched.length===1) return matched[0].macros;
        }
        return [null,null,null];
    }
    function modal(title) {
        const d=document.createElement('dialog');
        d.className='meals meal-sheet';
        d.setAttribute('aria-label',title);
        d.innerHTML=`<div class="sheet-title"><h2>${esc(title)}</h2><button type="button" aria-label="${t('Đóng','Close')}"><i class="fa-solid fa-xmark"></i></button></div>`;
        d.querySelector('button').onclick=()=>d.close();
        d.onclose=()=>d.remove();
        document.body.append(d);
        return d;
    }
    // Common dish names are search aliases, never nutrient estimates.
    const dishNames=new Map([
        ['com tam suon bi cha','Vietnamese broken rice grilled pork shredded pork egg meatloaf'],
        ['com tam suon','broken rice grilled pork chop'],['com tam','Vietnamese broken rice'],
        ['com ga','chicken rice'],['com ga xoi mo','crispy chicken rice'],['com ga hai nam','Hainanese chicken rice'],
        ['pho ga','chicken pho'],['pho bo','beef pho'],['bun bo hue','Hue spicy beef noodle soup'],
        ['bun cha','Vietnamese grilled pork rice noodles'],['bun thit nuong','grilled pork rice noodles'],
        ['bun rieu cua','Vietnamese crab noodle soup'],['bun dau mam tom','rice noodles tofu shrimp paste'],
        ['goi cuon','Vietnamese fresh spring rolls'],['banh mi thit','Vietnamese pork sandwich'],
        ['banh xeo','Vietnamese crispy pancake'],['tra sua tran chau','bubble milk tea'],
        ['ca phe sua da','Vietnamese iced coffee condensed milk'],['uc ga','chicken breast'],
        ['luon bo','beef flank'],['thit bo','beef'],['thit heo','pork'],['com rang','fried rice']
    ]);
    const translatedQueries=new Map();
    async function englishQuery(q,signal) {
        const key=normalize(q);
        if(dishNames.has(key))return dishNames.get(key);
        if(catalog.some(x=>x.enKey===key||x.alias===key))return q;
        const exact=catalog.find(x=>x.viKey===key);
        if(exact)return exact.en;
        const cacheKey=q.toLowerCase();
        if(translatedQueries.has(cacheKey))return translatedQueries.get(cacheKey);
        // Preserve English queries in either interface language.
        const words=key.split(' ');
        const knownEnglish=words.every(w=>enWords.has(w)) ||
            (words.some(w=>enWords.has(w)&&!viWords.has(w)) && language(q)==='en');
        if(!key || (!/[^\x00-\x7f]/.test(q) && knownEnglish))return q;
        const timer=new AbortController();
        const cancel=()=>timer.abort();
        signal.addEventListener('abort',cancel,{once:true});
        const timeout=setTimeout(cancel,7500);
        try {
            const params=new URLSearchParams({q,langpair:'vi|en'});
            const response=await fetch('https://api.mymemory.translated.net/get?'+params,
                {signal:timer.signal,credentials:'omit',referrerPolicy:'no-referrer'});
            if(!response.ok)return null;
            const data=await response.json();
            const text=data.responseData?.translatedText;
            if(Number(data.responseStatus)!==200 || data.quotaFinished || typeof text!=='string')return null;
            const en=text.trim().replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'");
            if(!en || en.length>240 || /https?:|MYMEMORY WARNING/i.test(en))return null;
            if(translatedQueries.size>=100)translatedQueries.clear();
            translatedQueries.set(cacheKey,en);
            return en;
        } catch {return null}
        finally {clearTimeout(timeout);signal.removeEventListener('abort',cancel)}
    }
    function library(d,choose,manual,recent) {
        const box=d.querySelector('.food-search');
        box.innerHTML=`<div class="food-picker">
          <div class="catalog-search">
          <input data-dish aria-controls="foodSuggestions" aria-expanded="false" aria-label="${t('Tên món','Food name')}" type="search" placeholder="${t('Tìm hoặc nhập tên món…','Find or enter food…')}" maxlength="120" autocomplete="off" enterkeyhint="next">
          <button class="sheet-action" type="button"><i class="fa-solid fa-globe"></i> ${t('Tìm online','Online')}</button></div>
          <div id="foodSuggestions" class="food-suggestions" hidden>
            <div class="catalog-options">
              <div class="catalog-info" aria-live="polite"></div>
              <div class="catalog-exact"></div>
              <div class="catalog-list"></div>
              <div class="food-recent"></div>
            </div>
            <div class="catalog-footer">
              <button type="button" class="custom-food"></button>
              <label class="food-filter"><i class="fa-solid fa-filter" aria-hidden="true"></i>
                <select aria-label="${t('Nhóm thực phẩm','Food group')}"><option value="">${t('Tất cả','All')} · ${catalog.length} ${t('món trên máy','local foods')}</option>
                  ${groups.map(([vi,en],i)=>`<option value="${i}">${esc(t(vi,en))}</option>`).join('')}
                </select>
              </label>
            </div>
          </div>
          </div>
          <small class="catalog-note">${t('Trên máy','Local')} · <a href="https://viendinhduong.vn/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-mon-an" target="_blank" rel="noopener">${t('Viện Dinh dưỡng','NIN Vietnam')}</a> · <a href="https://fdc.nal.usda.gov/download-datasets/" target="_blank" rel="noopener">USDA SR Legacy</a> · ${t('Tìm online gửi tên món tới USDA, Open Food Facts và MyMemory khi cần dịch.','Online sends the food name to USDA, Open Food Facts and, if needed, MyMemory.')}</small>`;
        const input=box.querySelector('input'),list=box.querySelector('.catalog-list'),select=box.querySelector('select'),status=box.querySelector('.catalog-info'),custom=box.querySelector('.custom-food');
        d.querySelector('form').append(box.querySelector('.catalog-note'));
        const exactBox=box.querySelector('.catalog-exact');
        const picker=box.querySelector('.food-picker'), menu=box.querySelector('.food-suggestions');
        const options=box.querySelector('.catalog-options'), history=box.querySelector('.food-recent');
        function dismiss(){
            menu.hidden=true;
            input.setAttribute('aria-expanded','false');
        }
        function reveal(){
            if(!input.value.trim())return;
            menu.hidden=false;
            input.setAttribute('aria-expanded','true');
            requestAnimationFrame(()=>{
                if(menu.hidden || !d.open)return;
                const viewport=window.visualViewport;
                const bottom=Math.min(d.getBoundingClientRect().bottom,viewport?viewport.offsetTop+viewport.height:innerHeight);
                const extra=menu.getBoundingClientRect().bottom-bottom+10;
                const room=input.getBoundingClientRect().top-d.querySelector('.food-head').getBoundingClientRect().bottom-8;
                if(extra>0 && room>0)d.scrollTop+=Math.min(extra,room);
            });
        }
        function outside(e){if(!picker.contains(e.target))dismiss()}
        d.addEventListener('pointerdown',outside);
        d.addEventListener('focusin',e=>{if(e.target!==d)outside(e)});
        input.onfocus=input.onclick=reveal;
        picker.addEventListener('keydown',e=>{
            if(e.isComposing)return;
            if(e.key==='Escape' && !menu.hidden){
                e.preventDefault();
                input.focus();dismiss();
            } else if(e.key==='ArrowDown' || e.key==='ArrowUp'){
                if(e.target===select || !input.value.trim())return;
                e.preventDefault();reveal();
                const buttons=[input,...options.querySelectorAll('button'),custom];
                const i=buttons.indexOf(e.target);
                buttons[(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus();
            }
        });
        // WebKit may focus the dialog before click, closing a tapped option too early.
        menu.onpointerdown=menu.onmousedown=e=>{if(e.target.closest('button'))e.preventDefault()};
        custom.onclick=()=>{controller?.abort();controller=null;dismiss();manual(input.value.trim())};
        input.onkeydown=e=>{
            if(e.key!=='Enter'||e.isComposing)return;
            e.preventDefault();
            selectDish();
        };
        function selectDish(){
            const q=normalize(input.value);
            if(!input.value.trim() || menu.classList.contains('online')){
                input.focus();reveal();return;
            }
            const result=q?matches(input.value,select.value):[];
            const exact=result.find(x=>x.viKey===q||x.enKey===q||x.alias===q);
            if(exact||result.length===1){dismiss();choose(hint(exact||result[0]))}
            else if(!result.length && !history.childElementCount)custom.click();
            else {status.classList.remove('local-count');status.textContent=t('Chọn đúng món bên dưới.','Choose a match below.');input.focus();reveal()}
        }
        let controller;
        const add=(x,source,target=list)=>{
            const b=document.createElement('button');b.type='button';b.className='exercise-option';
            const basis=x.unit==='portion'?servingLabel(x):'100 '+x.unit;
            b.innerHTML=`<span>${esc(x.name)}<small>${esc(source)}</small></span><span>${Number(x.rate).toLocaleString(isEnglish()?'en-US':'vi-VN',{maximumFractionDigits:1})} kcal / ${esc(basis)}</span>`;
            b.onclick=()=>{controller?.abort();controller=null;dismiss();choose(x)};
            target.append(b);
            return b;
        };
        function local() {
            controller?.abort();
            controller=null;
            const query=input.value.trim();
            list.replaceChildren();history.replaceChildren();exactBox.replaceChildren();options.scrollTop=0;
            menu.classList.remove('online');
            status.classList.remove('local-count');
            select.parentElement.classList.toggle('filtered',!!select.value);
            status.textContent='';
            if(!query) {
                dismiss();select.value='';
                custom.textContent='';
                return;
            }
            custom.textContent=t('Tự nhập · ','Enter manually · ')+query;
            const key=normalize(query);
            const found=key?matches(query,select.value):[];
            if(key && !select.value){
                for(const x of recent.values()){
                    if(!normalize(x.name).includes(key))continue;
                    if(!x.manual && found.some(row=>row.id===x.dishId || (row.name===x.name && row.kcal===x.rate)))continue;
                    add(x,t('Đã ghi','Recent'),history);
                    if(history.childElementCount===3)break;
                }
            }
            reveal();
            const count=found.length+history.childElementCount;
            status.classList.toggle('local-count',!!count);
            status.textContent=count?count+t(' kết quả trên máy',' local results'):t('Không có trên máy. Thử tìm online.','No local matches. Try online.');
            let offset=0;
            function more(){
                for(const x of found.slice(offset,offset+30)){
                    const source=x.group===vnGroup
                        ? (x.name===x.en?x.vi:t('Viện Dinh dưỡng','NIN Vietnam'))+' · '+(x.grams?x.grams+' g':t('Suất mẫu','Sample serving'))
                        : 'USDA · '+groups[x.group][isEnglish()?1:0];
                    const button=add(hint(x),source);
                    if(x.rank===0)button.dataset.exact='true';
                }
                offset+=30;
                if(offset>=found.length)return;
                const b=document.createElement('button');b.type='button';b.textContent=t('Xem thêm','More');b.onclick=()=>{b.remove();more()};list.append(b);
            }
            more();
        }
        input.oninput=local;select.onchange=local;
        d.addEventListener('close',()=>{controller?.abort();controller=null});
        box.querySelector('.catalog-search button').onclick=async e=>{
            e.preventDefault();
            const q=input.value.trim();
            if(!q) {input.focus();input.setCustomValidity(t('Nhập tên món để tìm online.','Enter a food name.'));input.reportValidity();input.setCustomValidity('');return}
            if(!navigator.onLine) {status.classList.remove('local-count');reveal();status.textContent=t('Đang ngoại tuyến. Bạn vẫn có thể chọn món trên máy.','Offline. Local foods are available.');return}
            input.blur();select.value='';local();menu.classList.add('online');
            const req=new AbortController();controller=req;
            const lang=language(q), key=normalize(q), terms=key.split(' ');
            const firstExact=list.querySelector('[data-exact]');
            const ranked=new Map();
            const usda=term=>'https://api.nal.usda.gov/fdc/v1/foods/search?api_key=DEMO_KEY&query='+encodeURIComponent(term)+'&pageSize=12&dataType=SR%20Legacy,Foundation';
            const openFood=term=>'https://search.openfoodfacts.org/search?q='+encodeURIComponent(term)+'&page_size=12&fields=product_name,product_name_vi,product_name_en,brands,code,nutriments,product_quantity_unit';
            let count=0,fail=0;
            status.textContent=t('Đang tra món…','Searching…');
            async function search(url,i,translated=false) {
                if(req.signal.aborted)return;
                const task=new AbortController();
                const cancel=()=>task.abort();
                req.signal.addEventListener('abort',cancel,{once:true});
                const timeout=setTimeout(cancel,10000);
                try{
                    const res=await fetch(url,{signal:task.signal,credentials:'omit',referrerPolicy:'no-referrer'});
                    if(!res.ok) throw new Error('Unavailable');
                    const data=await res.json();
                    if(controller!==req || !d.open) return;
                    for(const row of (i?data.hits:data.foods)||[]){
                        const rate=i?row.nutriments?.['energy-kcal_100g']:row.foodNutrients?.find(n=>[1008,2047,2048].includes(n.nutrientId))?.value;
                        const localized=i && row['product_name_'+lang];
                        const name=i?(localized||row.product_name||row.product_name_en||row.product_name_vi):row.description;
                        if(typeof name!=='string'||!name.trim()||rate==null||rate===''||!Number.isFinite(Number(rate))||Number(rate)<0) continue;
                        const id=i?'off:'+ (row.code||name+rate):'usda:'+(row.fdcId||name+rate);
                        const titleKey=normalize(name);
                        const rank=titleKey===key?0:terms.every(term=>(' '+titleKey).includes(' '+term))?1:
                            localized?2:translated?4:3;
                        if(ranked.has(id) && ranked.get(id).rank<=rank)continue;
                        if(!count){
                            if(firstExact)exactBox.append(firstExact);
                            list.replaceChildren();history.replaceChildren();options.scrollTop=0;
                        }
                        ranked.get(id)?.button.remove();
                        const unit=i&&/^(ml|l|cl)$/i.test(row.product_quantity_unit)?'ml':'g';
                        const button=add({name,rate:Number(rate),unit,qty:100,macros:fromSource(row,i),...(i&&/^\d{8,14}$/.test(row.code)?{code:row.code}:{})},i?'Open Food Facts'+(row.brands?' · '+String(row.brands).replace(/\bxx:/g,''):''):'USDA FoodData Central');
                        ranked.set(id,{rank,button});
                        count=ranked.size;
                        button.dataset.rank=rank;
                        const after=Array.from(list.children).find(el=>Number(el.dataset.rank)>rank);
                        if(after)list.insertBefore(button,after);
                    }
                } catch {fail++}
                finally {clearTimeout(timeout);req.signal.removeEventListener('abort',cancel)}
            }
            const original=search(openFood(q),true);
            const english=await englishQuery(q,req.signal);
            if(controller!==req || !d.open)return;
            const changed=english && english.toLowerCase()!==q.toLowerCase();
            const translation=changed?`EN · ${english} · `:english?'':t('Chưa dịch được, đang dùng tên gốc. ','Using the original name. ');
            status.textContent=t('Đang tra… ','Searching… ')+translation;
            const jobs=[original,search(usda(english||q),false,!!changed)];
            if(changed)jobs.push(search(openFood(english),true,true));
            await Promise.all(jobs);
            if(controller!==req||!d.open)return;
            status.textContent=translation+(count?count+t(' kết quả online',' online results'):t('Không có kết quả online. Đang hiện món trên máy.','No online matches. Showing local foods.'))+(fail?t(' Có nguồn không phản hồi.',' Some sources unavailable.'):'');
        };
        local();return {refresh:local,selectDish};
    }
    const ratios=m=>m?.macroPercent || [20,50,30];
    const targetGrams=(kcal,pct)=>pct.map((x,i)=>Math.round(kcal*x/(i===2?900:400)));
    function goals(member) {
        const group=window.currentGroupCode;
        const d=modal(t('Mục tiêu dinh dưỡng','Nutrition targets'));
        d.insertAdjacentHTML('beforeend',`<form class="macro-goals">
          <label>${t('Mục tiêu kcal mỗi ngày','Daily kcal goal')}<input name="energy" type="number" min="1" max="99999" step="1" inputmode="numeric" placeholder="${t('Chưa đặt','Not set')}" value="${esc(member.kcalGoal||'')}"></label>
          <div class="pct-grid">${['Protein','Carb','Fat'].map((label,i)=>`<label class="macro-${i}">${label} %
            <input type="number" min="0" max="100" step="1" required inputmode="numeric" value="${esc(ratios(member)[i])}" data-share><strong></strong></label>`).join('')}</div>
          <output aria-live="polite"></output>
          <small>${t('Tổng ba tỷ lệ phải bằng 100%. Nhập kcal hoặc dùng máy tính TDEE để xem mục tiêu theo gam.','Shares must total 100%. Enter kcal or use the TDEE calculator for gram targets.')}</small>
          <button class="sheet-action">${t('Lưu mục tiêu','Save goals')}</button>
        </form>`);
        const form=d.querySelector('form'), shares=[...form.querySelectorAll('[data-share]')];
        const energy=form.elements.energy;
        const values=()=>shares.map(el=>el.valueAsNumber);
        function update(){
            const pct=values(),sum=pct.reduce((a,b)=>a+b,0);
            form.querySelector('output').textContent=t('Tổng ','Total ')+(Number.isFinite(sum)?sum+'%':'—');
            form.querySelector('button').disabled=sum!==100||!form.checkValidity();
            const grams=targetGrams(energy.valueAsNumber,pct);
            form.querySelectorAll('strong').forEach((el,i)=>el.textContent=Number.isFinite(grams[i]) && energy.valueAsNumber>0?grams[i]+' g':'—');
        }
        form.oninput=update;
        form.onsubmit=e=>{
            e.preventDefault();
            const m=appData.members.find(x=>x.id===member.id);
            if(!m||window.currentGroupCode!==group){d.close();return}
            if(values().reduce((a,b)=>a+b,0)!==100) return;
            m.macroPercent=values();
            if(energy.value)m.kcalGoal=energy.valueAsNumber;else delete m.kcalGoal;
            persistData();d.close();renderContent();
        };
        update();d.showModal();
    }
    function rename(member,key,defaultTitle) {
        const d=modal(t('Đổi tên bữa','Rename meal'));
        d.insertAdjacentHTML('beforeend',`<form class="meal-rename"><label>${t('Tên bữa','Meal name')}<input maxlength="32" autocomplete="off" value="${esc(member.mealTitles?.[key]||'')}" placeholder="${esc(defaultTitle)}" autofocus></label>
        <small>${t('Áp dụng cho mọi ngày của thành viên này. Xóa tên để dùng lại số thứ tự.','Applies to all days for this member. Clear to restore the number.')}</small>
        <button class="sheet-action">${t('Lưu tên','Save name')}</button></form>`);
        const group=window.currentGroupCode;
        d.querySelector('form').onsubmit=e=>{
            e.preventDefault();
            const m=appData.members.find(x=>x.id===member.id);
            if(!m||group!==window.currentGroupCode){d.close();return}
            m.mealTitles??={};
            const value=d.querySelector('input').value.trim();
            if(value)m.mealTitles[key]=value;else delete m.mealTitles[key];
            persistData();d.close();renderContent();
        };
        d.showModal();d.querySelector('input').select();
    }

    // Health Canada DRI equations for ages 3–17. Each activity row holds
    // the intercept, height (cm) and weight (kg) coefficients.
    function growthEnergy(age,kg,cm,sex,activity) {
        if(!Number.isInteger(age)||age<3||age>=18||![5,-161].includes(sex)||![0,1,2,3].includes(activity)) return NaN;
        const male=sex===5;
        const coefficients=male?
            [[-447.51,13.01,13.15],[19.12,8.62,20.28],[-388.19,12.66,20.46],[-671.75,15.38,23.25]]:
            [[55.59,8.43,17.07],[-297.54,12.77,14.73],[-189.55,11.74,18.34],[-709.59,18.22,14.25]];
        const [base,height,weight]=coefficients[activity];
        const growth=age>=14?20:age>=9?(male?25:30):age===3&&male?20:15;
        return base+(male?3.68:-22.25)*age+height*cm+weight*kg+growth;
    }
    function calculator(member,mode) {
        const d=modal(t('Chỉ số cơ thể','Body metrics'));
        const group=window.currentGroupCode;
        const latest=Object.keys(member.logs||{}).sort().reverse().find(date=>date<=getTodayISODate()&&Number(member.logs[date].bodyWeight)>0);
        const field=(key,title,value='',min=0,max=500)=>`<label>${title}<input type="number" inputmode="decimal" min="${min}" max="${max}" step="any" name="${key}" value="${esc(value)}" placeholder="—"></label>`;
        d.insertAdjacentHTML('beforeend',`<div class="calc-tabs"><button data-tab="tdee">TDEE</button><button data-tab="ffmi">FFMI</button></div>
        <form class="meal-calc">
          <div class="calc-pair">${field('kg',t('Cân nặng','Weight')+' (kg)',latest?member.logs[latest].bodyWeight:'',1,700)}
          ${field('cm',t('Chiều cao','Height')+' (cm)','',50,280)}</div>
          <div data-metric="tdee">
            <div class="calc-pair">${field('age',t('Tuổi','Age'),'',3,120)}
            <label>${t('Giới tính','Sex')}<select name="sex"><option value="">—</option><option value="5">${t('Nam','Male')}</option><option value="-161">${t('Nữ','Female')}</option></select></label></div>
            <label>${t('Mức vận động cả ngày','Daily activity')}<select name="pal">
              <option value="">—</option><option value="1.4">${t('Ít vận động','Sedentary')} · 1.4</option>
              <option value="1.55">${t('Nhẹ','Light')} · 1.55</option>
              <option value="1.75">${t('Vừa','Moderate')} · 1.75</option>
              <option value="2">${t('Cao','High')} · 2.0</option>
              <option value="2.2">${t('Rất cao','Very high')} · 2.2</option>
            </select></label>
            <label hidden>${t('Mức vận động cả ngày','Daily activity')}<select name="activity">
              <option value="">—</option><option value="0">${t('Ít vận động','Inactive')}</option>
              <option value="1">${t('Vận động nhẹ','Low active')}</option>
              <option value="2">${t('Năng động','Active')}</option>
              <option value="3">${t('Rất năng động','Very active')}</option>
            </select></label>
            <small class="activity-hint"></small>
          </div>
          <div data-metric="ffmi">${field('fat',t('Tỷ lệ mỡ cơ thể','Body fat')+' (%)','',0.1,99.9)}</div>
          <div class="calc-output" aria-live="polite"></div>
          <small class="calc-help"></small>
          <div data-metric="tdee">
            <button type="button" class="use-tdee">${t('Dùng TDEE làm mục tiêu','Use TDEE as goal')}</button>
            ${field('goal',t('Mục tiêu riêng (kcal/ngày)','Custom goal (kcal/day)'),member.kcalGoal||'',1,99999)}
            <small>${t('Chỉ mục tiêu được lưu và đồng bộ nhóm. Để trống để bỏ mục tiêu.','Only your goal is saved and shared. Clear it to remove the goal.')}</small>
            <button type="submit" class="sheet-action">${t('Lưu mục tiêu','Save goal')}</button>
          </div>
        </form>`);
        const form=d.querySelector('form'),f=form.elements, use=d.querySelector('.use-tdee');
        const val=k=>f[k].value&&f[k].validity.valid?Number(f[k].value):NaN;
        function update() {
            const isT=mode==='tdee';
            for(const b of d.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===mode));
            for(const block of d.querySelectorAll('[data-metric]')) {
                block.hidden=block.dataset.metric!==mode;
                for(const input of block.querySelectorAll('input,select,button'))input.disabled=block.hidden;
            }
            const kg=val('kg'),cm=val('cm'),age=val('age');
            const youth=age<18;
            f.pal.parentElement.hidden=youth;
            f.activity.parentElement.hidden=!youth;
            d.querySelector('[data-tab=tdee]').textContent=youth?'EER':'TDEE';
            use.textContent=youth?t('Dùng EER làm mục tiêu','Use EER as goal'):t('Dùng TDEE làm mục tiêu','Use TDEE as goal');
            const examples=[
                t('Ngồi học hoặc làm việc hầu hết ngày, ít đi bộ.','Mostly seated at school or work, little walking.'),
                t('Đi bộ đến trường hoặc đi chợ, làm việc nhà nhẹ.','Walk to school or shops and do light chores.'),
                t('Đi lại nhiều và tập thể thao đều đặn.','Frequent walking and regular sports.'),
                t('Lao động chân tay hoặc tập thể thao cường độ cao.','Physical work or intensive sports training.'),
                t('Lao động nặng kéo dài hoặc tập luyện nhiều buổi trong ngày.','Sustained heavy work or multiple training sessions per day.')
            ];
            const level=(youth?f.activity:f.pal).selectedIndex-1;
            d.querySelector('.activity-hint').textContent=level<0?t('Chọn theo cả ngày, gồm cả đi lại và tập luyện.','Include everyday movement as well as exercise.'):
                t('Ví dụ, ','For example, ')+examples[youth && level===3?4:level];
            const lean=kg*(1-val('fat')/100);
            const rest=10*kg+6.25*cm-5*age+val('sex');
            const energy=youth?growthEnergy(age,kg,cm,val('sex'),val('activity')):rest*val('pal');
            const result=isT?(Number.isInteger(age)?Math.round(energy):NaN):lean/(cm/100)**2;
            const valid=Number.isFinite(result)&&result>0;
            use.disabled=!valid||!isT;
            use.onclick=()=>{f.goal.value=String(result)};
            d.querySelector('.calc-output').innerHTML=valid?
              (isT?`<strong>${result} kcal/${t('ngày','day')}</strong>${youth?t('EER · Đã tính năng lượng cho tăng trưởng','EER · Includes growth'):t('Năng lượng nghỉ','Resting energy')+' ≈ '+Math.round(rest)+' kcal'}`:
               `<strong>FFMI · ${result.toFixed(2)} kg/m²</strong>${t('Khối lượng không mỡ','Fat-free mass')} · ${lean.toFixed(1)} kg`):
              t('Điền đủ thông số hợp lệ để xem kết quả.','Complete the fields to see your result.');
            d.querySelector('.calc-help').innerHTML=isT && youth?
                t('Ước tính cho tuổi 3–17, không phải giới hạn ăn uống. Nguồn ','Estimate for ages 3–17, not a calorie limit. Source ')+
                '<a href="https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html" target="_blank" rel="noopener">Health Canada</a>.':isT?
                t('Ước tính cho người lớn, theo ','Adult estimate using ')+'<a href="https://pubmed.ncbi.nlm.nih.gov/2305711/" target="_blank" rel="noopener">Mifflin–St Jeor</a> × <a href="https://www.fao.org/4/y5686e/y5686e07.htm" target="_blank" rel="noopener">PAL</a>.':
                t('Khối lượng không mỡ (kg) chia cho bình phương chiều cao (m).','Fat-free mass (kg) divided by height (m) squared.');
        }
        form.oninput=update;
        for(const b of d.querySelectorAll('[data-tab]'))b.onclick=()=>{mode=b.dataset.tab;update()};
        f.age.step='1';
        f.goal.step='1';
        form.onsubmit=e=>{
            e.preventDefault();
            if(mode!=='tdee')return;
            const m=appData.members.find(x=>x.id===member.id);
            if(!m||group!==window.currentGroupCode){d.close();return}
            if(f.goal.value)m.kcalGoal=val('goal');else delete m.kcalGoal;
            persistData();d.close();renderContent();
        };
        update();d.showModal();
    }
    return {library,rename,calculator,fromSource,macroRates,ratios,targetGrams,goals,servingWeight,servingLabel};
})();

