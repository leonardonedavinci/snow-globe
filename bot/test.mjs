// Запуск: node bot/test.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from './worker.mjs';

const read=f=>readFileSync(new URL(f,import.meta.url),'utf8').replace(/\r/g,'');
const html=read('../index.html'),code=read('./worker.mjs');
let n=0;const test=async(name,f)=>{await f();n++;console.log('✓',name);};

/* Справжні функції сайту, взяті прямо з index.html */
const part=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>0&&j>i,a);return html.slice(i,j);};
const site=new Function('location',part("const EXT='",'/* ---------- Випадковість')+';return{toHash,fromHash,clean,cleanM};');
const loc={hash:''},S=site(loc),open=h=>{loc.hash=h;return S.fromHash();};
const I18N=new Function(part('const I18N={','const guess=')+';return I18N;')();

/* Бот так, як його бачить Telegram */
const TOKEN='123456:TEST-token',HOST='https://bot.example';let hook;
// профіль бота в Telegram: без тексту своєю мовою людина бачить текст для всіх інших
let saved={},writes=0;const myProfile=(op,what,{language_code:l,...value})=>{if(op==='s'){(saved[what]??={})[l]=value;writes++;return{ok:true,result:true};}
  const v=saved[what]?.[l]||saved[what]?.['']||{};return{ok:true,result:what==='Commands'?v.commands||[]:v};};
const realFetch=globalThis.fetch;
const telegram=(over={})=>async(url,o)=>{const method=url.split('/').pop(),body=JSON.parse(o.body);if(method==='setWebhook')hook={url,body};
  const my=method.match(/^([gs])etMy(\w+)$/);if(my&&!over[method])return Response.json(myProfile(my[1],my[2],body));
  return Response.json(over[method]||{getMe:{ok:true,result:{username:'test_bot',supports_inline_queries:true}},getWebhookInfo:{ok:true,result:{pending_update_count:0}},
    setWebhook:{ok:true,result:true},answerInlineQuery:{ok:false,description:'Bad Request: query is too old and response timeout expired or query ID is invalid'}}[method]);};
globalThis.fetch=telegram();
const get=(path,env={BOT_TOKEN:TOKEN})=>worker.fetch(new Request(HOST+path),env);
const setupReply=await get('/setup');globalThis.fetch=realFetch;
const post=(body,secret=hook.body.secret_token,env={BOT_TOKEN:TOKEN})=>worker.fetch(new Request(HOST+'/',{method:'POST',
  headers:secret===null?{}:{'x-telegram-bot-api-secret-token':secret},body:typeof body==='string'?body:JSON.stringify(body)}),env);
const ask=async(query,language_code='uk')=>(await post({update_id:1,inline_query:{id:'q1',from:{id:1,language_code},query,offset:''}})).json();
const HOME={uk:'https://leonardonedavinci.github.io/snow-globe/',en:'https://leonardonedavinci.github.io/snow-globe/en/'};
const linkOf=r=>r.reply_markup.inline_keyboard[0][0].url;
function same(r,lang,base,snow){const u=linkOf(r);
  assert.equal(u,HOME[lang]+S.toHash(base,snow));                                   // те саме, що дав би сайт
  assert.equal(r.input_message_content.link_preview_options.url,u);
  assert.deepEqual(open(new URL(u).hash),[base,snow]);                              // і сайт читає його назад
  assert.equal(r.title,snow);}

await test('функції кодування збігаються з index.html дослівно',()=>{
  for(const a of ["const EXT='",'const enc=','const enc1=','const b64=','const clean=','const LM=','const toHash=']){
    const from=html.indexOf('\n'+a)+1;assert(from>0,a);
    const end=a==='const enc1='?html.indexOf('return b64(b);};',from)+16:html.indexOf('\n',from);
    assert(code.includes('\n'+html.slice(from,end)+'\n'),a);}});

await test('шаблони ті самі, що на сайті, обома мовами',async()=>{
  for(const lang of ['uk','en'])for(const q of ['','   ']){const a=await ask(q,lang);
    assert.equal(a.results.length,4);assert.equal(a.cache_time,86400);assert.equal(a.is_personal,true);assert.equal(a.button,undefined);
    assert.equal(new Set(a.results.map(r=>r.id)).size,4);
    a.results.forEach((r,i)=>same(r,lang,...I18N[lang].chips[i]));}});

await test('мова: uk і ru українською, решта англійською',async()=>{
  for(const [l,want] of [['uk','uk'],['ru','uk'],['uk-UA','uk'],['ru-RU','uk'],['en','en'],['pl','en'],['de','en'],[undefined,'en'],['','en']]){
    const a=(await (await post({inline_query:{id:'1',from:{id:1,language_code:l},query:'Привіт'}})).json());same(a.results[0],want,'','Привіт');}});

await test('розбір «підставка / сніг»',async()=>{
  for(const [q,b,s] of [['Моїм рідним / Обіймаю вас!','Моїм рідним','Обіймаю вас!'],['Обіймаю вас!','','Обіймаю вас!'],['/ Обіймаю','','Обіймаю'],
    [' /  Обіймаю ','','Обіймаю'],['24/7 поруч','','24/7 поруч'],['24/7 / 1/2','24/7','1/2'],['a / b / c','a','b / c'],['  Мамі   /   люблю \n тебе ','Мамі','люблю тебе'],['druzi','','druzi']]){
    const a=await ask(q);assert.equal(a.results.length,1,q);assert.equal(a.is_personal,true);same(a.results[0],'uk',b,s);}});

await test('без підставки адреса починається з #/',async()=>{assert(linkOf((await ask('Привіт')).results[0]).startsWith(HOME.uk+'#/'));});

await test('ліміти: рівно 36 і 28 можна, більше дає підказку без варіантів',async()=>{
  const ok=await ask('п'.repeat(28)+' / '+'с'.repeat(36));same(ok.results[0],'uk','п'.repeat(28),'с'.repeat(36));
  same((await ask('🎄'.repeat(28)+' / '+'❄'.repeat(36))).results[0],'uk','🎄'.repeat(28),'❄'.repeat(36));
  for(const [q,l,want] of [['с'.repeat(37),'uk','37 із 36'],['x'.repeat(37),'en','37 of 36'],['п'.repeat(29)+' / ок','uk','29 із 28'],['b'.repeat(29)+' / ok','en','29 of 28'],
    ['Мамі / ','uk','Допиши'],['Мамі /','uk','Допиши'],['/','uk','Допиши'],['Mom /','en','Add a message'],['я'.repeat(256),'uk','256 із 36']]){
    const a=await ask(q,l);assert.deepEqual(a.results,[],q);assert(a.button.text.includes(want),a.button.text);
    assert.match(a.button.start_parameter,/^[\w-]{1,64}$/);}});

await test('послання й підставки немає в надісланій картці',async()=>{
  for(const l of ['uk','en'])for(const q of ['','Секретна підставка / Секретне послання','Секретне послання']){
    for(const r of (await ask(q,l)).results){const {input_message_content:c,reply_markup:k}=r;
      const sent=JSON.stringify([c,k]).replaceAll(linkOf(r),'');
      assert(!sent.includes(r.title));assert(!/Секретн/.test(sent));
      assert(!decodeURIComponent(linkOf(r)).includes(r.title));
      assert.equal(c.message_text,l==='uk'?'Сніжна куля для тебе':'A snow globe for you');}}});

await test('5000 випадкових написів: посилання = toHash сайту, fromHash повертає той самий текст',async()=>{
  let seed=20261223;const rnd=k=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/2**32*k);};
  const sets=['абвгґдеєжзиіїйклмнопрстуфхцчшщьюяАБВГҐДЕЄЖЗИІЇЙЬЮЯёыэъ','abcdefghijklmnopqrstuvwxyzABCXYZ0123456789','!?.,;:-_~#%&+=/\\\'"()[]{}<>|@$^*`','’ʼ«»„“”…—–№♥❤☺★☆✦✨',
    'äöüßéñçøłžšğ','中文日本語한국어العربية','Ѐѐѝџ¿¡€\u00a0\u200b\u200d'].map(x=>[...x]);sets.push(['🎄','❄️','👨‍👩‍👧','🇺🇦','👍🏽','🎅']);
  const word=max=>{const mix=rnd(4)===0,s=sets[rnd(sets.length)],len=1+rnd(max);let out=[];
    while(out.length<len){const from=mix?sets[rnd(sets.length)]:s;out.push(...(rnd(6)?from[rnd(from.length)]:' '));}
    return S.clean(out.join(''),max);};
  let done=0,utf=0;while(done<5000){const base=rnd(3)?word(28):'',snow=word(36);
    if(!snow||/(^| )\/( |$)/.test(base)||(!base&&/(^| )\/( |$)/.test(snow)))continue;       // тут « / » уже розділювач, це перевірено вище
    const l=rnd(2)?'uk':'en',a=await ask(base?base+' / '+snow:snow,l);same(a.results[0],l,base,snow);if(linkOf(a.results[0]).includes('~'))utf++;done++;}
  assert(utf>500&&utf<4900);});

await test('/start пояснює обома мовами, решту повідомлень бот не чіпає',async()=>{
  const m=(text,language_code,type='private')=>post({message:{message_id:1,chat:{id:7,type},from:{id:7,language_code},text}});
  for(const [l,w] of [['uk','введи моє ім'],['ru','введи моє ім'],['en','type my name']])for(const t of ['/start','/start help']){
    const a=await (await m(t,l)).json();assert.equal(a.method,'sendMessage');assert.equal(a.chat_id,7);assert(a.text.includes(w));}
  for(const r of [await m('привіт','uk'),await m('/started','uk'),await m('/start','uk','group'),await m(undefined,'uk'),await post({edited_message:{}})]){
    assert.equal(r.status,200);assert.equal(await r.text(),'');}});

await test('webhook: без правильного секрету 403, /setup під\'єднує цю ж адресу',async()=>{
  assert.equal(setupReply.status,200);assert.equal(hook.url,`https://api.telegram.org/bot${TOKEN}/setWebhook`);
  assert.equal(hook.body.url,HOST+'/');assert.match(hook.body.secret_token,/^[A-Za-z0-9_-]{1,256}$/);assert.deepEqual(hook.body.allowed_updates,['inline_query','message']);
  const q={inline_query:{id:'1',from:{id:1},query:''}};
  for(const s of [null,'','wrong',TOKEN,'undefined'])assert.equal((await post(q,s)).status,403);
  assert.equal((await post(q,null,{})).status,403);assert.equal((await post(q,hook.body.secret_token,{})).status,403);
  assert.equal((await post('не json')).status,400);assert.equal((await get('/')).status,404);assert.equal((await get('/setup',{})).status,500);});

await test('/setup показує стан бота: ім’я, inline-режим, шаблони, помилку доставки',async()=>{
  const text=async over=>{globalThis.fetch=telegram(over);const t=await (await get('/setup')).text();globalThis.fetch=realFetch;assert(!t.includes('TEST-token'));return t;};
  const ok=await text();for(const w of ['@test_bot','Inline-режим: увімкнено','Telegram приймає','помилка доставки: немає'])assert(ok.includes(w),ok);
  assert((await text({getMe:{ok:true,result:{username:'x',supports_inline_queries:false}}})).includes('ВИМКНЕНО'));
  assert((await text({answerInlineQuery:{ok:false,description:'Bad Request: BUTTON_URL_INVALID'}})).includes('BUTTON_URL_INVALID'));
  assert((await text({getWebhookInfo:{ok:true,result:{pending_update_count:3,last_error_message:'403 Forbidden',last_error_date:1}}})).includes('403 Forbidden'));});

await test('профіль бота: uk і ru українською, решта англійською, у межах лімітів Telegram',async()=>{
  const run=async over=>{globalThis.fetch=telegram(over);const r=await get('/setup'),t=await r.text();globalThis.fetch=realFetch;assert.equal(r.status,200);assert(!t.includes('TEST-token'));return t;};
  saved={Name:{'':{name:'Сніжна куля'}}};writes=0;assert((await run()).includes('Профіль: українською та англійською'));assert.equal(writes,12);
  const LIMIT={Name:['name',64],ShortDescription:['short_description',120],Description:['description',512]};
  for(const [what,[key,max]] of Object.entries(LIMIT))for(const l of ['','uk','ru']){const v=saved[what][l][key];
    assert(v&&v.length<=max,what);assert.equal(/[а-яіїєґ]/i.test(v),l!=='',what+l);if(what==='Description')assert(v.includes('@test_bot'));}
  assert.equal(saved.Commands[''].commands[0].description,'How to use');for(const l of ['uk','ru'])assert.equal(saved.Commands[l].commands[0].description,'Як користуватися');
  writes=0;await run();assert.equal(writes,0);                                       // удруге нічого не переписує
  saved.Name.uk.name='Інша';await run();assert.equal(writes,1);assert.equal(saved.Name.uk.name,'Сніжна куля');
  saved={};const t=await run({setMyName:{ok:false,description:'Too Many Requests: retry after 9'}});assert(t.includes('Готово')&&t.includes('не оновлено (Name: Too Many Requests'),t);assert(saved.Description.uk);});

await test('/setup не показує токен, коли Telegram відмовив або мовчить',async()=>{
  for(const f of [async()=>Response.json({ok:false,description:'Unauthorized'},{status:401}),async u=>{throw new Error(u);}]){
    globalThis.fetch=f;const r=await get('/setup'),t=await r.text();globalThis.fetch=realFetch;assert.equal(r.status,502);assert(!t.includes('TEST-token'));}});

console.log(`\nУсі перевірки пройдено: ${n}`);
