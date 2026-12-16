// Per-member meal logs share the group's existing three-way merge.
// Entries are keyed individually so two devices can add different dishes on one day.
window.Meals = (() => {
    'use strict';
    const t = (vi,en) => isEnglish() ? en : vi;
    const esc = value => escapeAttrValue(value);
    const icon = name => `<i aria-hidden="true" class="fa-solid fa-${name}"></i>`;
    const fmt = value => Number(value).toLocaleString(isEnglish()?'en-US':'vi-VN',{maximumFractionDigits:2});
    const num = text => Number(String(text).trim().replace(',','.'));
    const baseMeals = ['breakfast','lunch','dinner','snack'];
    const mealKey = index => baseMeals[index] || 'meal'+(index+1);
    const validMeal = key => baseMeals.includes(key) || /^meal(?:[5-9]|[1-9][0-9]+)$/.test(key);
    const defaultTitle = i => t('Bữa ','Meal ')+(i+1);
    const title = (member,i) => esc(member.mealTitles?.[mealKey(i)] || defaultTitle(i));
    // Keep the old storage keys so previously logged meals stay in their slots.
    function ring(member,rows,compact=false) {
        const eaten=total(rows), goal=Number(member?.kcalGoal)||0;
        const progress=goal?Math.min(eaten/goal,1):eaten?1:0;
        return `<span class="cal-ring${compact?' compact':''}"><svg viewBox="0 0 120 120" aria-hidden="true" fill="none" stroke-width="7">
          <circle cx="60" cy="60" r="54" stroke="var(--ui-accent)" opacity="${goal ? 0.26 : 0.78}"/>
          ${progress?`<circle cx="60" cy="60" r="54" stroke="var(--ui-accent)" stroke-linecap="round" pathLength="100" stroke-dasharray="${progress*100} 100"/>`:''}</svg>
          <span class="food-kcal">${fmt(eaten)} <small>kcal</small></span></span>`;
    }
    const entries = (m,d) => Object.entries(m?.meals?.[d] || {}).filter(([,x]) => x && validMeal(x.meal));
    const total = rows => Math.round(rows.reduce((sum,[,x]) => sum + Number(x.kcal),0));
    const macroLabels=['Protein','Carb','Fat'];
    const factor=(qty,unit)=>Number(qty)/(unit==='portion'?1:100);
    const formatGrams=value=>fmt(Math.round(value*10)/10)+' g';
    function dailyMacros(rows,member,compact=false) {
        const sums=[0,0,0], counts=[0,0,0];
        let incomplete=0;
        for(const [,entry] of rows) {
            const rates=MealTools.macroRates(entry);
            if (macroLabels.some((_,i)=>!Number.isFinite(rates[i]))) incomplete++;
            macroLabels.forEach((_,i)=>{
                if(!Number.isFinite(rates[i]))return;
                sums[i]+=rates[i]*factor(entry.qty,entry.unit);
                counts[i]++;
            });
        }
        const pct=MealTools.ratios(member),targets=MealTools.targetGrams(member?.kcalGoal,pct);
        const values=macroLabels.map((key,i)=>{
            const amount=rows.length && !counts[i]?'—':fmt(compact?Math.round(sums[i]):Math.round(sums[i]*10)/10)+(counts[i]<rows.length?'*':'');
            const goal=member?.kcalGoal?'/'+targets[i]:'';
            if(compact)return `<span class="macro-${i}"><b>${amount}${goal}</b> ${['Pro','Carb','Fat'][i]}</span>`;
            return `<span class="macro-${i}">${key}<strong>${amount}${goal} g</strong><small>${pct[i]}%</small></span>`;
        }).join('');
        if(compact)return `<span class="mini-macros">${values}</span>`;
        return `<button type="button" class="daily-macros" data-goals aria-label="${t('Chỉnh mục tiêu dinh dưỡng','Edit nutrition targets')}">${values}</button>
        ${incomplete?`<small class="macro-note">${incomplete} ${t('món thiếu dữ liệu. * là tổng một phần.','items missing data. * means partial total.')}</small>`:''}`;
    }
    const units = () => ({portion:t('phần','serving'),g:'g',ml:'ml'});
    const amount = x => fmt(x.qty)+(x.unit==='portion'?' '+MealTools.servingLabel(x):units()[x.unit]);
    let selectedDay = '', lastDay = getTodayISODate();
    function checkDay() {
        const now = getTodayISODate();
        if (lastDay === now) return;
        lastDay = now;
        pageCache.delete('overview');
        if (['overview','meals'].includes(appData.activeTab)) renderContent();
    }
    document.addEventListener('visibilitychange',()=>{if(!document.hidden) checkDay()});
    setInterval(checkDay,60000);

    function summary(member,date) {
        const list = entries(member,date);
        return `<span class="meal-total">${ring(member,list,true)}${dailyMacros(list,member,true)}</span>
          <span class="meal-today">${t('Hôm nay','Today')} ${icon('arrow-right')}</span>`;
    }
    function openToday() {
        selectedDay = '';
        tabPositions.delete('meals');
        switchTab('meals');
    }
    function render(container,member) {
        const today = getTodayISODate(), date = selectedDay || today;
        const rows = entries(member,date).sort((a,b)=>a[1].created-b[1].created);
        const keys = new Set([...baseMeals,...Object.keys(member.extraMeals?.[date]||{}).filter(validMeal),...rows.map(([,item])=>item.meal)]);
        const indices = [...keys].map(k=>baseMeals.includes(k)?baseMeals.indexOf(k):Number(k.slice(4))-1).sort((a,b)=>a-b);
        const groups = new Map(indices.map(i=>[i,rows.filter(([,item])=>item.meal===mealKey(i))]));
        const goal=Number(member.kcalGoal)||0;
        const diff=goal-total(rows);
        const dateText = new Date(date+'T12:00:00').toLocaleDateString(isEnglish()?'en-GB':'vi-VN',{day:'2-digit',month:'2-digit',year:'numeric'});
        const dateLabel = date === today ? t('Hôm nay','Today') : dateText;
        container.innerHTML = `<div id="mealPage" class="meals">
          <div class="food-nav">
            <button data-shift="-1" aria-label="${t('Ngày trước','Previous day')}">${icon('chevron-left')}</button>
            <label>${icon('calendar-days')} ${dateLabel}
              <input aria-label="${t('Chọn ngày','Choose date')}" type="date" max="${today}" value="${date}">
            </label>
            <button data-shift="1" aria-label="${t('Ngày sau','Next day')}" ${date>=today?'disabled':''}>${icon('chevron-right')}</button>
          </div>
          <section class="food-hero">
            <div class="food-meta"><span>${icon('utensils')} Track Meal</span>
              ${date===today?`<time>${dateText}</time>`:`<button data-today>${t('Về hôm nay','Today')} ${icon('arrow-right')}</button>`}</div>
            <div class="cal-body">${ring(member,rows)}
              ${goal?`<div class="cal-detail"><strong>${t('Mục tiêu','Goal')} · ${fmt(goal)}</strong><span>${diff>=0?t('Còn','Left'):t('Vượt','Over')} ${fmt(Math.abs(diff))} kcal</span></div>`:''}
            </div>
            ${dailyMacros(rows,member)}
            <div class="calc-shortcuts">
              <button data-calc="tdee">${icon('fire')} TDEE</button>
              <button data-goals>${icon('sliders')} Macro</button>
              <button data-calc="ffmi">${icon('calculator')} FFMI</button>
            </div>
          </section>
          <div class="food-list">${[...groups].map(([i,list])=>`
            <section class="food-group food-${i}">
              <div class="food-row">
                <button class="food-title food-add" data-meal="${i}" aria-haspopup="dialog">${title(member,i)}</button>
                <button class="meal-pencil" data-rename="${i}" aria-label="${t('Đổi tên','Rename')} ${title(member,i)}">${icon('pen')}</button>
                <span class="meal-energy">${fmt(total(list))} kcal</span>
                ${icon('chevron-right')}
              </div>
              ${list.map(([id,x])=>`<button class="food-entry" data-id="${esc(id)}" data-meal="${i}">
                <span>${esc(x.name)}</span><span>${amount(x)}</span>
                <span>${fmt(x.kcal)} kcal</span></button>`).join('')}
            </section>`).join('')}
          </div>
          <button type="button" class="add-meal" aria-label="${t('Thêm bữa','Add meal')}" title="${t('Thêm bữa','Add meal')}">${icon('plus')}</button>
        </div>`;
        const page = container.querySelector('#mealPage');
        const go = target => {
            if (!target || target>today) return;
            selectedDay = target === today ? '' : target;
            render(container,member);
        };
        page.querySelector('input').onchange = e=>go(e.target.value);
        page.onclick = event => {
            const b = event.target.closest('button') || event.target.closest('.food-group')?.querySelector('.food-title');
            if (!b) return;
            if (b.hasAttribute('data-today')) return go(today);
            if (b.dataset.shift) {
                const d = new Date(date+'T12:00:00Z');
                d.setUTCDate(d.getUTCDate()+Number(b.dataset.shift));
                return go(d.toISOString().slice(0,10));
            }
            if (b.hasAttribute('data-goals')) return MealTools.goals(member);
            if (b.dataset.calc) return MealTools.calculator(member,b.dataset.calc);
            if (b.classList.contains('add-meal')) {
                const index=indices.at(-1)+1;
                member.extraMeals??={};
                member.extraMeals[date]??={};
                member.extraMeals[date][mealKey(index)]=true;
                persistData();
                render(container,member);
                container.querySelector('.food-title[data-meal="'+index+'"]').focus({preventScroll:true});
                editor(member,date,index,[]);
                return;
            }
            if (b.dataset.rename!=null) return MealTools.rename(member,mealKey(Number(b.dataset.rename)),defaultTitle(Number(b.dataset.rename)));
            if (b.dataset.meal!=null) {
                const index=Number(b.dataset.meal);
                editor(member,date,index,groups.get(index),b.dataset.id);
            }
        };
    }

    function editor(member,date,index,list,id) {
        const group = window.currentGroupCode;
        let item = list.find(([key])=>key===id)?.[1];
        const dialog = document.createElement('dialog');
        dialog.id='foodDialog';
        dialog.className='meals food-'+index;
        dialog.setAttribute('aria-labelledby','foodHeading');
        const recent = new Map(), codes = new Map();
        for (const day of Object.keys(member.meals||{}).sort().reverse()) {
            for (const [,x] of entries(member,day).reverse()) {
                const key=x.name.toLocaleLowerCase();
                if (!recent.has(key)) recent.set(key,x);
                if (x.code && !codes.has(x.code)) codes.set(x.code,x);
            }
        }
        dialog.innerHTML = `<form>
          <div class="food-head">
            <button type="button" data-back hidden aria-label="${t('Về danh sách món','Back to meal')}">${icon('chevron-left')}</button>
            <h2 id="foodHeading">${title(member,index)}</h2>
            <button type="button" data-close aria-label="${t('Đóng','Close')}" autofocus>${icon('xmark')}</button>
          </div>
          <div class="food-tools">
            <button type="button" data-scan aria-expanded="false">${icon('barcode')} ${t('Quét mã','Scan')}</button>
            <button type="button" data-voice hidden aria-expanded="false">${icon('microphone')} ${t('Giọng nói','Voice')}</button>
          </div>
          <div class="food-tool" data-bar hidden>
            <video muted playsinline hidden></video>
            <div class="food-line">
              <button type="button" data-camera>${icon('camera')} ${t('Chụp mã','Camera')}</button>
              <button type="button" data-photo>${icon('image')} ${t('Chọn ảnh','Photo')}</button>
            </div>
            <input type="file" accept="image/*" hidden>
            <div class="food-line">
              <input data-code inputmode="numeric" maxlength="18" aria-label="${t('Mã vạch','Barcode')}" placeholder="${t('Nhập mã vạch','Barcode number')}">
              <button type="button" data-lookup>${t('Tra mã','Look up')}</button>
            </div>
            <small>${t('Chỉ gửi dãy số để tra trên','Only the code is sent to')} <a target="_blank" rel="noopener noreferrer" href="https://world.openfoodfacts.org/">Open Food Facts</a>.</small>
          </div>
          <div class="food-tool" data-talk hidden>
            <label>${t('Nói tên món và calo, ví dụ “Cơm gà 550 calo”','Say a name and calories, e.g. “Chicken rice 550 calories”')}
              <input data-words type="text" autocomplete="off" placeholder="${t('Cơm gà 550 calo','Chicken rice 550 calories')}">
            </label>
            <div class="food-line"><button data-listen type="button">${icon('microphone')} ${t('Nói','Speak')}</button>
            <button type="button" data-parse>${t('Điền vào món','Use text')}</button></div>
          </div>
          <p role="status" hidden></p>
          <section class="meal-records">
            <div class="meal-subtotal">
              <span>${list.length?list.length+' '+t('món',list.length===1?'item':'items'):t('Chưa có món nào','No foods yet')}</span>
              <strong>${fmt(total(list))} kcal</strong>
            </div>
            <div class="meal-items">${list.map(([,x],i)=>`
              <button type="button" class="meal-record" data-record="${i}">
                <span>${esc(x.name)}<small>${amount(x)}</small></span>
                <strong>${fmt(x.kcal)} kcal</strong>${icon('chevron-right')}
              </button>`).join('')}</div>
          </section>
          <div class="meal-entry">
          <div class="food-search"></div>
          <div class="selected-food" hidden>
            <strong data-selected-name></strong>
            <input data-food-name aria-label="${t('Tên món','Food name')}" placeholder="${t('Tên món','Food name')}" maxlength="120" required>
            <button type="button" class="change-food">${t('Đổi món','Change')}</button>
          </div>
          <div class="food-portion">
            <label>${t('Số lượng','Amount')}<input data-qty required inputmode="decimal" maxlength="9" value="100" enterkeyhint="next"></label>
            <label>${t('Đơn vị','Unit')}<select data-unit>${Object.entries(units()).map(([key,value])=>`<option value="${key}">${value}</option>`).join('')}</select></label>
          </div>
          <div class="portion-view" hidden>
          <div class="portion-source">
            <label class="manual-toggle"><input type="checkbox" data-manual> ${t('Tự nhập','Manual entry')}</label>
            <small data-basis-preview></small>
          </div>
          <label data-rate-field><span data-rate-label></span><input data-rate required inputmode="decimal" maxlength="9" placeholder="0"></label>
          <fieldset class="macro-fields">
            <legend data-macro-basis></legend>
            <div>${macroLabels.map((key,i)=>`<label class="macro-${i}">${key}<input data-macro="${key}" inputmode="decimal" maxlength="9" placeholder="—"></label>`).join('')}</div>
          </fieldset>
          <div class="food-sum">${t('Tổng món','Food total')}<output>0 kcal</output></div>
          <small class="macro-preview"></small>
          </div>
          <div class="food-actions">
            <button type="button" data-remove hidden aria-label="${t('Xóa món','Remove food')}">${icon('trash-can')}</button>
            <button type="button" class="meal-new">${icon('plus')} ${t('Thêm món','Add food')}</button>
            <button class="food-save" type="submit" hidden></button>
          </div>
          </div>
        </form>`;
        document.body.append(dialog);
        const $ = selector => dialog.querySelector(selector);
        const form=$('form'), name=$('[data-food-name]'), qty=$('[data-qty]'), unit=$('[data-unit]'), rate=$('[data-rate]');
        const info = msg => {
            const p=$('[role=status]');
            p.hidden=!msg;
            p.textContent=msg;
            if(msg) p.scrollIntoView({block:'nearest'});
        };
        let code='', stop=()=>{};
        const macroInputs=Array.from(dialog.querySelectorAll('[data-macro]'));
        const readMacros=()=>macroInputs.map(el=>el.value.trim()===''?null:num(el.value));
        const calculate = () => {
            const scale=factor(num(qty.value),unit.value);
            const value=scale*num(rate.value);
            const grams=MealTools.servingWeight(original);
            const basis = unit.value==='portion' ? MealTools.servingLabel(original)+(grams?' ('+grams+' g)':'') : '100 '+unit.value;
            $('[data-rate-label]').textContent='kcal / '+basis;
            $('[data-basis-preview]').textContent=rate.readOnly?fmt(num(rate.value))+' kcal / '+basis:'';
            $('[data-macro-basis]').textContent=t('Dinh dưỡng (g) / ','Nutrients (g) / ')+basis;
            const rates=readMacros();
            $('.macro-preview').innerHTML=macroLabels.map((key,i)=>{
                const v=rates[i];
                return `<span class="macro-${i}">${key} ${Number.isFinite(v)&&v>=0&&Number.isFinite(scale)&&scale>0?formatGrams(v*scale):'—'}</span>`;
            }).join(' · ');
            const kcal=Math.round(value*100)/100;
            $('output').textContent=Number.isFinite(kcal) && kcal>=0 ? fmt(kcal)+' kcal' : '—';
            return kcal;
        };
        const manual=$('[data-manual]'),portion=$('.portion-view');
        let original=null, quantityEdited=false;
        function showQuantityInSearch() {
            unit.disabled=false;
            unit.querySelector('[value=portion]').textContent=units().portion;
            unit.querySelector('[value=ml]').disabled=false;
            qty.enterKeyHint='next';
            if(!quantityEdited){unit.value='g';qty.value='100'}
        }
        function lock() {
            const locked=!manual.checked;
            const grams=MealTools.servingWeight(original);
            unit.querySelector('[value=portion]').textContent=MealTools.servingLabel(original);
            unit.querySelector('[value=ml]').disabled=!!grams && locked;
            if(locked) {
                name.value=original.name;
                if(!grams || unit.value==='ml')unit.value=original.unit;
                const ratio=unit.value===original.unit?1:unit.value==='g'?100/grams:grams/100;
                rate.value=original.rate*ratio;
                const rates=MealTools.macroRates(original);
                macroInputs.forEach((el,i)=>el.value=rates[i]==null?'':rates[i]*ratio);
            }
            name.readOnly=rate.readOnly=locked;
            name.hidden=locked;
            $('[data-selected-name]').hidden=!locked;
            $('[data-selected-name]').textContent=name.value;
            unit.disabled=locked && !grams;
            $('[data-rate-field]').hidden=locked;
            $('.macro-fields').hidden=locked;
            for(const el of macroInputs)el.readOnly=locked;
            calculate();
        }
        function step(picking) {
            $('.food-search').hidden=$('.meal-new').hidden=!picking;
            $('.selected-food').hidden=portion.hidden=$('.food-save').hidden=picking;
            $('[data-back]').hidden=!id;
            $('[data-remove]').hidden=picking || !id;
            $('.food-save').textContent=id?t('Lưu thay đổi','Save changes'):t('Thêm món','Add food');
            for(const row of dialog.querySelectorAll('[data-record]')){
                row.classList.toggle('editing',list[row.dataset.record][0]===id);
            }
        }
        function fill(x) {
            for(const tool of dialog.querySelectorAll('.food-tools [aria-expanded=true]')) tool.click();
            info('');
            const matchingWeight=quantityEdited && MealTools.servingWeight(x) && unit.value!=='ml' && !x.manual;
            const nextUnit=matchingWeight?unit.value:x.unit;
            const sameUnit=unit.value===nextUnit;
            const keepQuantity=quantityEdited && sameUnit && num(qty.value)>0;
            qty.enterKeyHint='done';
            step(false);
            name.value=x.name;
            if(!keepQuantity)qty.value=x.qty;
            unit.value=keepQuantity?nextUnit:x.unit; rate.value=x.rate;
            if(quantityEdited && !sameUnit)info(t('Đơn vị món khác với đơn vị đã chọn. Kiểm tra lại số lượng.','This food uses a different unit. Check the amount.'));
            quantityEdited=keepQuantity;
            code=x.code || '';
            const rates=MealTools.macroRates(x);
            macroInputs.forEach((input,i)=>input.value=rates[i]??'');
            manual.checked=!!x.manual || !x.name || x.rate==='';
            manual.disabled=manual.checked && !x.sourceFood;
            original=x.sourceFood || x;
            lock();
            if(dialog.open){
                const target=!x.name?name:qty;
                target.focus();target.select();
            }
        }
        const {refresh,selectDish}=MealTools.library(dialog,fill,dish=>fill({name:dish,qty:unit.value==='portion'?1:100,unit:unit.value,rate:'',manual:true}),recent);
        const search=$('[data-dish]');
        function showSearch() {
            for(const tool of dialog.querySelectorAll('.food-tools [aria-expanded=true]')) tool.click();
            info('');step(true);showQuantityInSearch();search.value='';refresh();
        }
        $('.change-food').onclick=()=>{showSearch();search.focus()};
        $('.meal-new').onclick=selectDish;
        $('.meal-items').onclick=e=>{
            const row=e.target.closest('[data-record]');
            if(!row)return;
            [id,item]=list[row.dataset.record];
            quantityEdited=false;
            fill(item);
        };
        $('[data-back]').onclick=()=>{
            const row=list.findIndex(([key])=>key===id);
            id=item=undefined;
            quantityEdited=false;
            showSearch();
            $(`[data-record="${row}"]`)?.focus();
        };
        if(item)fill(item);else showQuantityInSearch();
        manual.onchange=lock;
        qty.oninput=()=>{quantityEdited=true;calculate()};
        qty.onkeydown=e=>{
            if(portion.hidden && e.key==='Enter'){e.preventDefault();selectDish()}
        };
        rate.oninput=calculate;
        unit.onchange=()=>{
            if(portion.hidden && !quantityEdited)qty.value=unit.value==='portion'?'1':'100';
            const grams=MealTools.servingWeight(original);
            if(!portion.hidden && grams && !manual.checked){
                const converted=num(qty.value)*(unit.value==='g'?grams:1/grams);
                if(converted>0)qty.value=String(Number(converted.toFixed(6)));
                lock();
            } else calculate();
        };
        macroInputs.forEach(input=>input.oninput=calculate);
        $('[data-close]').onclick=()=>dialog.close();
        dialog.onclose=()=>{stop();dialog.remove()};
        dialog.showModal();
        stop=connectTools(dialog,fill,codes,recent,info);
        function commit(entry) {
            const current=appData.members.find(m=>m.id===member.id);
            if (!current || group!==window.currentGroupCode || (id && JSON.stringify(current.meals?.[date]?.[id])!==JSON.stringify(item))) {
                info(t('Dữ liệu đã thay đổi. Hãy đóng và mở lại bữa ăn.','Data changed. Close and reopen this meal.'));
                return;
            }
            current.meals ??= {};
            const day=current.meals[date] ??= {};
            if (entry) {
                const key=id || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
                day[key]=entry;
            } else delete day[id];
            persistData();
            dialog.close();
            renderContent();
        }
        $('[data-remove]').onclick=()=>{
            if(id && confirm(t('Xóa món này khỏi bữa ăn?','Remove this item?'))) commit(null);
        };
        form.onsubmit=e=>{
            e.preventDefault();
            if(portion.hidden)return;
            const kcal=calculate();
            if(!name.value.trim()) return name.focus();
            const macros=readMacros();
            for (const input of macroInputs) {
                if(input.value.trim() && !/^\d+(?:[.,]\d+)?$/.test(input.value.trim())){
                    input.focus();info(t('Nhập số gam không âm hoặc để trống.','Enter nonnegative grams or leave blank.'));return;
                }
            }
            for(const el of [qty,rate]) {
                if(!/^\d+(?:[.,]\d+)?$/.test(el.value.trim()) || (el===qty && num(el.value)<=0)) {
                    el.focus();info(t('Kiểm tra số lượng và kcal.','Check amount and calories.'));return;
                }
            }
            if (!Number.isSafeInteger(Math.round(kcal*100))) return info(t('Giá trị quá lớn.','Value too large.'));
            const dish=original.dishId?{dishId:original.dishId}:{};
            commit({name:name.value.trim(),...(!manual.checked?dish:{}),meal:mealKey(index),qty:num(qty.value),unit:unit.value,rate:num(rate.value),macros,kcal,...(manual.checked?{manual:true}:{}),
                ...(manual.checked && !manual.disabled ? {sourceFood:{...dish,name:original.name,rate:original.rate,unit:original.unit,macros:MealTools.macroRates(original)}}:{}),created:item?.created||Date.now(),...(code?{code}:{})});
        };
    }

    function decodeFrame(source,width,height) {
        const Z=window.ZXing, canvas=document.createElement('canvas');
        const scale=Math.min(1,1800/Math.max(width,height));
        canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
        canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);
        const hints=new Map([[Z.DecodeHintType.TRY_HARDER,true],[Z.DecodeHintType.POSSIBLE_FORMATS,
            [Z.BarcodeFormat.EAN_13,Z.BarcodeFormat.EAN_8,Z.BarcodeFormat.UPC_A,Z.BarcodeFormat.UPC_E]]]);
        const bitmap=new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(canvas)));
        return new Z.MultiFormatReader().decode(bitmap,hints).getText();
    }

    function connectTools(dialog,fill,codes,recent,info) {
        const $=s=>dialog.querySelector(s);
        const bar=$('[data-bar]'), talk=$('[data-talk]'), scan=$('[data-scan]'), voice=$('[data-voice]');
        const file=$('[type=file]'), video=$('video'), field=$('[data-code]'), words=$('[data-words]');
        let stream,timer,mic,request,sequence=0;
        function stop() {
            sequence++;
            clearTimeout(timer);
            if(stream) stream.getTracks().forEach(track=>track.stop());
            stream=null;video.srcObject=null;video.hidden=true;
            if(mic) mic.abort();
            mic=null;
            request?.abort();
            request=null;
        }
        function panel(which) {
            stop();info('');
            bar.hidden=which!==bar;talk.hidden=which!==talk;
            $('.meal-entry').hidden=!!which;
            scan.setAttribute('aria-expanded',String(!bar.hidden));
            voice.setAttribute('aria-expanded',String(!talk.hidden));
        }
        scan.onclick=()=>panel(bar.hidden?bar:null);
        function useFood(x,message) {
            panel(null);fill(x);info(message);
        }
        async function lookup(raw) {
            stop();
            const code=raw.replace(/\s/g,'');
            field.value=code;
            if(!/^(?:\d{8}|\d{12,14})$/.test(code)) return info(t('Kiểm tra lại số trên mã vạch.','Check the barcode number.'));
            if(codes.has(code)) return useFood(codes.get(code),t('Đã điền từ lần ghi trước. Kiểm tra lượng ăn.','Loaded from history. Check your portion.'));
            const seq=sequence;
            info(t('Đang tra mã…','Looking up barcode…'));
            const controller=new AbortController();
            request=controller;
            const timeout=setTimeout(()=>controller.abort(),10000);
            let product;
            try {
                const url='https://world.openfoodfacts.org/api/v2/product/'+code+'.json?fields=product_name_vi,product_name,brands,nutriments,product_quantity_unit';
                const res=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
                if(res.ok) product=(await res.json()).product;
            } catch (_) { /* Offer label entry below. */ }
            finally {clearTimeout(timeout)}
            if(sequence!==seq || !dialog.open) return;
            const rawRate=product?.nutriments?.['energy-kcal_100g'];
            const valid=rawRate!=null && rawRate!=='' && Number.isFinite(Number(rawRate)) && Number(rawRate)>=0;
            const label=product?.product_name_vi || product?.product_name || product?.brands || '';
            useFood({name:label,code,macros:MealTools.fromSource(product,true),unit:/^(ml|l|cl)$/i.test(product?.product_quantity_unit)?'ml':'g',qty:100,rate:valid?Number(rawRate):''},
                code+' · '+(valid?t('Open Food Facts. Kiểm tra đơn vị và lượng ăn theo nhãn.','Open Food Facts. Check units and amount against label.'):
                t('Chưa tra được kcal. Nhập theo nhãn để dùng lại lần sau.','No calories found. Enter label data to reuse next time.')));
        }
        field.oninput=()=>{stop();info('')};
        $('[data-lookup]').onclick=()=>lookup(field.value);
        field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();lookup(field.value)}};
        function chooseFile(capture) {
            stop();file.value='';
            if(capture) file.setAttribute('capture','environment');else file.removeAttribute('capture');
            file.click();
        }
        $('[data-photo]').onclick=()=>chooseFile(false);
        file.onchange=async()=>{
            if (!file.files[0]) return;
            const seq=sequence, url=URL.createObjectURL(file.files[0]);
            info(t('Đang đọc ảnh…','Reading image…'));
            try {
                const img=new Image();img.src=url;
                await img.decode();
                if(seq!==sequence) return;
                lookup(decodeFrame(img,img.naturalWidth,img.naturalHeight));
            } catch (_) {
                if(seq===sequence) info(t('Chưa đọc được mã. Chụp rõ toàn bộ sọc mã vạch hoặc gõ dãy số.','Try a sharper photo of the full barcode or enter its digits.'));
            } finally {URL.revokeObjectURL(url)}
        };
        $('[data-camera]').onclick=async()=>{
            if (!navigator.mediaDevices?.getUserMedia) return chooseFile(true);
            if(stream) {stop();info('');return}
            stop();
            const seq=sequence;
            try {
                const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false});
                if(seq!==sequence || !dialog.open) {media.getTracks().forEach(track=>track.stop());return}
                stream=media;video.srcObject=stream;video.hidden=false;await video.play();
                if(seq!==sequence)return;
                info(t('Đưa mã vạch vào giữa khung hình.','Center the barcode in the frame.'));
                const tick=()=>{
                    if(seq!==sequence || !stream) return;
                    try {lookup(decodeFrame(video,video.videoWidth,video.videoHeight))}
                    catch (_) {timer=setTimeout(tick,350)}
                };
                tick();
            } catch (_) {
                if(seq===sequence) {stop();info(t('Không mở được camera. Chọn ảnh hoặc nhập mã.','Camera unavailable. Choose a photo or type the code.'))}
            }
        };
        const fallback=()=>{
            words.focus();
            info(t('Dùng micro trên bàn phím để đọc tên món và kcal, rồi ấn “Điền vào món”.','Dictate with the keyboard microphone, then tap “Use text”.'));
        };
        function parse() {
            const text=words.value.trim().replace(/[.!?]+$/,'');
            if(!text) return fallback();
            const suffix=text.match(/(\d+(?:[.,]\d+)?)\s*(?:kcal|ca\s*lo(?:ries?)?|cal|kilo\s*calories?)?$/i);
            const dish=(suffix?text.slice(0,suffix.index):text).trim().replace(/[,，:-]$/,'').trim();
            if(!dish) return info(t('Hãy đọc cả tên món.','Include a food name.'));
            const known=recent.get(dish.toLocaleLowerCase());
            if(!suffix && known) return useFood(known,t('Đã điền từ lần ghi trước.','Loaded from history.'));
            useFood({name:dish,manual:true,qty:1,unit:'portion',rate:suffix?num(suffix[1]):''},suffix?
                t('Kiểm tra món và kcal trước khi lưu.','Review name and calories before saving.'):
                t('Nhập thêm kcal cho món này.','Enter calories for this food.'));
        }
        function listen() {
            stop();
            const Speech=window.SpeechRecognition || window.webkitSpeechRecognition;
            if(!Speech) return fallback();
            const seq=sequence;
            try {
                mic=new Speech();
                mic.lang=isEnglish()?'en-US':'vi-VN';mic.continuous=false;mic.interimResults=false;
                mic.onresult=e=>{
                    if(seq!==sequence)return;
                    words.value=e.results[0][0].transcript;
                    parse();
                };
                mic.onerror=()=>{if(seq===sequence) {stop();fallback()}};
                mic.onend=()=>{if(seq===sequence){mic=null;fallback()}};
                mic.start();
                info(t('Đang nghe…','Listening…'));
            } catch (_) {stop();fallback()}
        }
        voice.onclick=()=>{panel(talk.hidden?talk:null);if(!talk.hidden)listen()};
        $('[data-listen]').onclick=listen;
        $('[data-parse]').onclick=parse;
        words.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();parse()}};
        const onHide=()=>{if(document.hidden) stop()};
        dialog.addEventListener('cancel',stop);
        for(const input of dialog.querySelectorAll('[data-dish],[data-qty],[data-rate],[data-unit],[data-macro]')) {
            input.addEventListener('input',()=>{if(!talk.hidden||!bar.hidden) panel(null)});
        }
        document.addEventListener('visibilitychange',onHide);
        return ()=>{stop();document.removeEventListener('visibilitychange',onHide)};
    }
    return {render,summary,openToday,checkDay};
})();

