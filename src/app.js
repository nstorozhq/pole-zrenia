const PHOTO='/*PHOTO*/';
const root=document.querySelector('#root'),badge=document.querySelector('#badge');
const params=new URLSearchParams(location.hash.slice(1));
const offline=location.protocol==='file:', personal=params.get('p'), master=params.get('admin');
const titles={photo:'Фотография продукта',memoryRange:'Числа на экране'};
const choices={horizontal:'Горизонтально',vertical:'Вертикально',equal:'Одинаково'};
const names=['слева вверху','справа вверху','слева внизу','справа внизу'];
let seat=1, saved={}, demo=!offline&&!personal, localKey='', timer, exposure=false, active=null, submitting=false;
const el=id=>document.getElementById(id);
function view(html){clearTimeout(timer);exposure=false;root.innerHTML=html;window.scrollTo(0,0);}
function click(id,fn){el(id).onclick=fn;}
function btn(id,label,cls=''){return '<button id="'+id+'" class="'+cls+'">'+label+'</button>';}
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
function note(text){const node=el('notice');if(node)node.textContent=text;}
function status(){return '<p id="notice" role="status" class="status"></p>';}
async function api(path,token,body){
  const res=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  if(!res.ok)throw Error('HTTP '+res.status); return res.json();
}
function home(){
  active=null;
  badge.textContent=demo?'Пробный режим':'Участник '+String(seat).padStart(2,'0');
  const order=seat%4===0||seat%4===1?['memoryRange','photo']:['photo','memoryRange'];
  const desc={photo:'Сравните два изображения и сделайте один выбор.',memoryRange:'Запомните четыре числа и введите одно из них.'};
  view('<h1>Два коротких опыта</h1><p class="lead">'+(demo?'Здесь можно попробовать задания. Для участия в исследовании откройте свою персональную ссылку.':'Пройдите оба задания в указанном порядке на одном устройстве. Имена и контакты не запрашиваются.')+'</p><div class="cards">'+order.map((t,i)=>'<section class="entry"><div class="icon" aria-hidden="true">'+(t==='photo'?'◉':'⠿')+'</div><p class="meta">Задание '+(i+1)+' · '+(t==='photo'?'до 30 секунд':'около 2 минут')+'</p><h2>'+titles[t]+'</h2><p>'+desc[t]+'</p>'+(saved[t]!==undefined?'<b class="ok">Готово</b>':btn(t,'Начать'))+'</section>').join('')+'</div>'+(Object.keys(saved).length===2?'<div class="notice"><b>Оба задания завершены.</b> '+(demo?'Спасибо за пробное прохождение.':offline?'Скопируйте строку результатов и передайте организатору, если проходили на своём устройстве.':'Ответы получены. Спасибо за участие!')+'</div>':'')+(offline&&Object.keys(saved).length?'<div class="line">'+btn('receipt','Скопировать результат','quiet')+btn('next','Другой участник','quiet')+'</div>'+status():'')+(offline?'<p class="foot"><a href="#organizer">Организатору</a></p>':''));
  order.forEach(t=>{if(el(t))click(t,t==='photo'?photo:memoryIntro);});
  if(el('receipt'))click('receipt',()=>copy(JSON.stringify({seat,...saved})));
  if(el('next'))click('next',()=>{location.hash='';location.reload();});
}
function photo(){
  active='photo';
  const options=seat%2?['horizontal','vertical']:['vertical','horizontal'];
  view('<div class="panel"><div class="meta">Один выбор</div><h1>На каком фото сосиски выглядят аппетитнее?</h1><p>Нажмите на фото или выберите «Одинаково».</p><div class="pair">'+options.map((v,i)=>'<button class="pic" id="pick'+i+'"><img class="'+(v==='vertical'?'rot':'')+'" src="'+PHOTO+'" alt="Упаковка сосисок '+(i?'справа':'слева')+'"><span>'+(i?'Правое фото':'Левое фото')+'</span></button>').join('')+'</div><div class="line">'+btn('equal','Одинаково','quiet')+'</div></div>');
  options.forEach((v,i)=>click('pick'+i,()=>finish('photo',v)));click('equal',()=>finish('photo','equal'));
}
let trial=0, answers=[], practice=true, rounds=[], activeRound;
function memoryIntro(){
  active='memoryRange';trial=0;answers=[];practice=true;rounds=makeRounds(seat);
  const old=demo?null:read(localKey+'-memoryRange-progress',null);
  if(Array.isArray(old)&&old.length<=8&&old.every(validMemoryAnswer)){answers=old;trial=old.length;practice=false;}
  if(trial===8){finish('memoryRange',answers);return;}
  view('<div class="panel"><div class="meta">Память · 8 раундов</div><h1>Запомните четыре числа</h1><p>Посмотрите на крест в центре. На две секунды появятся четыре числа. Когда они исчезнут, одна ячейка выделится. Введите число, которое в ней было.</p><p>Если забыли, нажмите «Не помню». '+(practice?'Сначала будет тренировочный раунд.':'Вы продолжите с раунда '+(trial+1)+'.')+'</p>'+btn('start',practice?'Начать тренировку':'Продолжить')+'</div>');
  click('start',startRound);
}
function board(content,focus=false){return '<div class="board">'+(focus?'<div class="fix">+</div>':content)+'</div>';}
function cells(grid,pos=-1){return grid.map((v,j)=>'<div class="cell'+(pos===j?' target':'')+'">'+v+'</div>').join('');}
function frame(content){return '<div class="panel"><p class="meta">'+(practice?'Тренировка':'Раунд '+(trial+1)+' из 8')+'</p><div class="progress"><i style="width:'+((practice?0:trial)/8*100)+'%"></i></div>'+content+'</div>';}
function startRound(){
  activeRound=practice?{grid:[476,61,53,28],pos:1}:rounds[trial];
  view(frame('<h2>Смотрите в центр</h2>'+board('',true)));exposure=true;
  timer=setTimeout(()=>{if(document.hidden){interrupted();return;}view(frame('<h2>Запомните числа</h2>'+board(cells(activeRound.grid))));exposure=true;
    timer=setTimeout(()=>{if(document.hidden){interrupted();return;}answerScreen();},2000);
  },650);
}
function interrupted(){
  if(!exposure)return;view(frame('<h2>Показ прерван</h2><p>'+(practice?'Начните тренировку снова.':'Этот раунд будет записан как пропуск. У каждого участника одинаковое время просмотра.')+'</p>'+btn('resume','Продолжить')));
  click('resume',practice?startRound:()=>record(null));
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&exposure)interrupted();});
function answerScreen(){
  view(frame('<h2>Какое число было '+names[activeRound.pos]+'?</h2>'+board(cells(['','','',''].map((_,i)=>i===activeRound.pos?'?':''),activeRound.pos))+'<form id="answerForm"><label for="num">Ваш ответ</label><div class="line"><input id="num" class="code" inputmode="numeric" autocomplete="off" maxlength="3" pattern="[1-9][0-9]{0,2}" required><button>Ответить</button><button type="button" class="quiet" id="skip">Не помню</button></div></form>'));
  el('answerForm').onsubmit=e=>{e.preventDefault();if(/^[1-9]\d{0,2}$/.test(el('num').value))record(Number(el('num').value));};click('skip',()=>record(null));el('num').focus({preventScroll:true});
}
function record(value){
  if(practice){practice=false;view(frame('<h2>Тренировка завершена</h2><p>В выделенной ячейке было число <b>'+activeRound.grid[activeRound.pos]+'</b>. Теперь начнутся восемь зачётных раундов.</p>'+btn('start','Начать тест')));click('start',startRound);return;}
  answers.push(value);trial++;if(!demo)write(localKey+'-memoryRange-progress',answers);
  if(trial===8){finish('memoryRange',answers);return;}
  view('<div class="panel"><p class="meta">Ответ записан</p><h2>Раунд '+(trial+1)+' из 8</h2>'+btn('start','Показать числа')+'</div>');click('start',startRound);
}
async function finish(test,value){
  if(submitting)return;submitting=true;
  view('<h2>Сохраняем ответ…</h2>');
  try{
    if(personal&&!offline){const row=await api('answer',personal,{test,value});value=row.value;}
    saved[test]=value;
    if(offline&&!write(localKey,{...read(localKey,{}),...saved})){view('<h2>Сохраните строку результата</h2><p>Хранилище браузера недоступно. Передайте строку организатору.</p><textarea id="out" readonly></textarea>'+btn('back','К заданиям'));el('out').value=JSON.stringify({seat,...saved});click('back',home);return;}
    if(test==='memoryRange'&&!demo)write(localKey+'-memoryRange-progress',null);
    home();
  }catch{view('<h2>Не удалось отправить ответ</h2><p>Проверьте интернет и повторите отправку. Ответ сохранён на этой странице.</p>'+btn('retry','Отправить ещё раз'));click('retry',()=>finish(test,value));}finally{submitting=false;}
}
async function copy(value){
  try{await navigator.clipboard.writeText(value);note('Скопировано.');}catch{let field=el('copyFallback');if(!field){field=document.createElement('textarea');field.id='copyFallback';root.append(field);}field.value=value;field.select();note('Выделенный текст можно скопировать вручную.');}
}
function saveFile(filename,data,type){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function localStart(){
  badge.textContent='Локальная версия';view('<h1>Два коротких опыта</h1><p class="lead">Введите номер от 1 до 20, полученный у организатора. После двух заданий можно скопировать строку результата.</p><form id="join"><label for="seat">Номер участника</label><div class="line"><input id="seat" class="code" type="number" min="1" max="20" required><button>Начать</button></div></form><p class="foot"><a href="#organizer">Организатору</a></p>');el('join').onsubmit=e=>{e.preventDefault();location.hash='local='+el('seat').value;};
}
function method(){
 return '<details><summary>Методика и гипотезы</summary><div class="section"><h3>Фотография продукта</h3><p><b>Гипотеза.</b> Более половины участников выберут фото, где сосиски лежат горизонтально.</p><p>Один снимок в двух ориентациях, один выбор. Насыщенность, масштаб и кадр одинаковы. У десяти человек горизонтальный вариант слева, у десяти справа. Основной показатель — число выбравших горизонтальный вариант, делённое на число ответивших. «Одинаково» входит в знаменатель. При 20 ответах 11 и более согласуются с прогнозом описательно.</p><h3>Числа на экране</h3><p><b>Гипотеза.</b> Число, которое отличается от трёх остальных количеством цифр, участники вспоминают чаще.</p><p>Например, в наборе 42, 57, 6, 73 выделяется 6, а в наборе 42, 57, 681, 73 выделяется 681. За две секунды участник видит четыре числа. Когда они исчезают, нужно ввести число из указанной ячейки. До показа ячейка неизвестна.</p><p>У каждого участника одна тренировка и восемь зачётных раундов. В четырёх спрашиваем выделяющееся число, в четырёх — одно из трёх обычных. В каждом условии спрашиваем одно однозначное, два двузначных и одно трёхзначное число. Каждую ячейку спрашиваем по одному разу в каждом условии. У соседних по номеру участников наборы одинаковые, вопросы разные.</p><p><b>Основной показатель.</b> Для каждого участника из процента верных ответов про выделяющееся число вычитаем процент верных ответов про обычное. Ошибка и «Не помню» дают ноль. Усредняем разницу по завершившим тест. Если участник вспомнил выделяющееся число в 3 раундах из 4, а обычное в 2 из 4, его разница равна +25 процентным пунктам.</p><p>Пилот рассчитан на 20 человек. Используйте один номер на человека и по возможности одинаковые экраны. Положительная средняя разница соответствует гипотезе в этой группе. В этом опыте вместе меняются величина и количество цифр в записи числа.</p></div></details>';
}
function csv(rows){
 const out=[['participant','test','round','photo_horizontal_side','choice','target_cell','target_type','odd_cell','shown_tl','shown_tr','shown_bl','shown_br','correct_number','answer','correct']];
 for(const r of rows){
   if(r.photo!==undefined)out.push([r.seat,'photo',1,r.seat%2?'left':'right',r.photo,'','','','','','','','','','']);
   if(r.memoryRange)makeRounds(r.seat).forEach(({pos,grid,isOdd,oddPos},i)=>out.push([r.seat,'memoryRange',i+1,'','','TL TR BL BR'.split(' ')[pos],isOdd?'odd':'usual','TL TR BL BR'.split(' ')[oddPos],...grid,grid[pos],r.memoryRange[i]??'',Number(r.memoryRange[i]===grid[pos])]));
 }
 return '\uFEFF'+out.map(row=>row.join(';')).join('\r\n');
}
function currentTests(data){
 const result={};
 for(const test of ['photo','memoryRange'])if(data && validResponse(test,data[test]))result[test]=data[test];
 return result;
}
function validateLocal(row){
 if(!row||!Number.isInteger(row.seat)||row.seat<1||row.seat>20)throw Error();
 const clean={};for(const test of ['memoryRange','photo'])if(row[test]!==undefined){if(!validResponse(test,row[test]))throw Error();clean[test]=row[test];}
 if(!Object.keys(clean).length)throw Error();return clean;
}
function importRows(raw){
 const lines=raw.trim().split(/\n+/).filter(Boolean);if(!lines.length)throw Error();
 const staged=new Map();
 for(const line of lines){const row=JSON.parse(line),v=validateLocal(row),key='field-lab-v1-'+row.seat;const old=staged.get(key)||read(key,{});
   for(const name of Object.keys(v))if(old[name]!==undefined&&JSON.stringify(old[name])!==JSON.stringify(v[name]))throw Error();
   staged.set(key,{...old,...v});}
 staged.forEach((v,k)=>{if(!write(k,v))throw Error();});
}
async function organizer(){
 badge.textContent='Организатор';view('<h2>Открываем результаты…</h2>');
 const all=Array.from({length:20},(_,i)=>({seat:i+1})),links=[];
 try{
 if(offline){for(const r of all)Object.assign(r,currentTests(read('field-lab-v1-'+r.seat,{})));}
 else{const entries=await api('results',master);for(const r of entries){if(all[r.seat-1]&&validResponse(r.test,r.value))all[r.seat-1][r.test]=r.value;}
 for(const r of all)links.push(location.origin+'/#p='+await digest(master+'|'+r.seat));}
 }catch{view('<h2>Кабинет недоступен</h2><p>Проверьте соединение и личную ссылку организатора.</p>'+btn('retry','Обновить'));click('retry',organizer);return;}
 const photos=all.filter(r=>r.photo!==undefined),mem=all.filter(r=>r.memoryRange),hc=photos.filter(r=>r.photo==='horizontal').length,vc=photos.filter(r=>r.photo==='vertical').length;
 const sums={odd:0,usual:0};
 for(const row of mem){const correct=score(row.seat,row.memoryRange);sums.odd+=correct.odd;sums.usual+=correct.usual;}
 const fmt=v=>new Intl.NumberFormat('ru',{maximumFractionDigits:1}).format(v);
 const rate=(v,n)=>n?fmt(100*v/n)+'%':'—';
 view('<h1>Результаты группы</h1><p class="lead">'+(offline?'Для очного теста назначьте каждому номер от 1 до 20. На одном устройстве результаты появляются здесь автоматически. Если участники открыли файл на своих устройствах, вставьте их строки результатов ниже.':'Отправьте каждому участнику одну персональную ссылку. По ней открываются оба опыта. Сводка обновляется кнопкой ниже.')+'</p><div class="cards"><div class="box"><h3>Фотография продукта</h3><strong>'+hc+' из '+photos.length+' · '+rate(hc,photos.length)+'</strong><p>Выбрали горизонтальный вариант</p><small>Вертикальный — '+vc+' · Одинаково — '+(photos.length-hc-vc)+'</small></div><div class="box"><h3>Числа на экране</h3><strong>Выделяющееся — '+rate(sums.odd,4*mem.length)+'<br>Обычное — '+rate(sums.usual,4*mem.length)+'</strong><p>Доля точных ответов</p><small>Участников — '+mem.length+' · Разница — '+(mem.length?fmt(25*(sums.odd-sums.usual)/mem.length)+' п. п.':'—')+'</small></div></div><div class="line">'+btn('reload','Обновить','quiet')+btn('csv','Скачать CSV','quiet')+(offline?'':btn('copyall','Скопировать 20 ссылок','quiet'))+'</div>'+status()+method()+(offline?'<details><summary>Добавить результаты с других устройств</summary><p>Каждая строка — один результат участника.</p><textarea id="import" rows="3"></textarea>'+btn('load','Добавить')+'<p id="importStatus" role="status"></p></details>':'')+'<div class="section scroll"><table><thead><tr><th>№</th><th>Фото</th><th>Память, верно из 4<br><small>Выделяющееся / обычное</small></th><th>Участник</th></tr></thead><tbody>'+all.map(r=>'<tr><td>'+r.seat+'</td><td>'+(choices[r.photo]||'—')+'</td><td>'+(r.memoryRange?Object.values(score(r.seat,r.memoryRange)).join(' / '):'—')+'</td><td>'+(offline?'<a href="#local='+r.seat+'">Открыть</a>':btn('link'+r.seat,'Ссылка '+r.seat,'quiet'))+'</td></tr>').join('')+'</tbody></table></div>');
 click('reload',organizer);click('csv',()=>saveFile('pole-zreniya.csv',csv(all),'text/csv;charset=utf-8'));
 if(offline)click('load',async()=>{try{importRows(el('import').value);await organizer();note('Результаты добавлены.');}catch{el('importStatus').textContent='Проверьте формат строк и номера. Для занятого номера можно добавить только совпадающие ответы или новый тест.';}});
 else{click('copyall',()=>copy(links.map((link,i)=>String(i+1).padStart(2,'0')+' '+link).join('\n')));all.forEach(r=>click('link'+r.seat,()=>copy(links[r.seat-1])));}
}
async function boot(){
 if((offline&&location.hash==='#organizer')||(!offline&&master)){await organizer();return;}
 if(offline){const n=Number(params.get('local'));if(!Number.isInteger(n)||n<1||n>20){localStart();return;}seat=n;demo=false;localKey='field-lab-v1-'+seat;saved=currentTests(read(localKey,{}));}
 else if(personal){
   try{const state=await api('session',personal);seat=state.seat;localKey='field-lab-remote-'+personal;for(const t of ['photo','memoryRange'])if(state[t]!==undefined)saved[t]=state[t];}
   catch{view('<h1>Не удалось открыть задания</h1><p>Проверьте интернет и персональную ссылку участника.</p>'+btn('retry','Попробовать снова'));click('retry',boot);return;}
 }
 home();
}
window.addEventListener('hashchange',()=>location.reload());
boot();
