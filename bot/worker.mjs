// Telegram inline-бот «Сніжної кулі» для Cloudflare Workers. Як запустити: README.md поруч.
// Тексти людей ніде не зберігаються й не потрапляють у логи.

const SITE='https://leonardonedavinci.github.io/snow-globe/';
const LT=28;

/* ---------- Кодування посилань: скопійовано з index.html без змін (test.mjs це перевіряє) ---------- */
const EXT='’ʼ«»„“”…—–№♥❤☺★☆✦✨';
const enc=t=>{let r=enc1(t);while(/[-.]$/.test(r))r=enc1(t+=' ');return r;};
const enc1=t=>{const b=[];for(const c of t){const k=c.codePointAt(0),e=EXT.indexOf(c);
    if(k<128)b.push(k);else if(k>=0x401&&k<=0x45F)b.push(k-0x400+128);else if(k===0x490)b.push(224);else if(k===0x491)b.push(225);
    else if(e>=0)b.push(226+e);else return '~'+b64(new TextEncoder().encode(t));}return b64(b);};
const b64=b=>btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'.').replace(/=+$/,'');
const clean=(t,n=28)=>[...t.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim()].slice(0,n).join('').trim();
const LM=36,cleanM=t=>clean(t,LM);
const toHash=(t,m)=>t||m?'#'+(t?enc(t):'')+(m?'/'+enc(m):''):'';

/* ---------- Тексти ---------- */
const TEXT={
uk:{path:'',image:'preview.jpg',
  ready:[['Веселих свят!','З Різдвом!'],['Моїм рідним','Обіймаю вас!'],['Дорогій людині','Зі святами!'],['Слава Україні!','Героям слава!']],   // [на підставці, у снігу]
  base:t=>`На підставці: ${t||'святкове вітання'}`,
  card:'Сніжна куля для тебе',open:'Відкрити кулю',
  longSnow:n=>`Послання задовге: ${n} із ${LM} символів`,longBase:n=>`Підставка задовга: ${n} із ${LT} символів`,noSnow:'Допиши послання після « / »',
  start:`Я надсилаю сніжні кулі з прихованим посланням. Друг торкнеться кулі, і сніжинки складуться в твої слова.

1. У будь-якому чаті введи моє ім’я з @ і пробіл.
2. Вибери готову кулю або допиши своє: спершу напис на підставці, потім послання в снігу.
Наприклад: Моїм рідним / Обіймаю вас!

Без « / » увесь текст буде посланням. У ньому до ${LM} символів, на підставці до ${LT}.`,
  pick:'Вибрати чат',
  profile:bot=>({Name:{name:'Сніжна куля'},ShortDescription:{short_description:'Сніжна куля з прихованим посланням для друга'},
    Description:{description:`Надішли другові сніжну кулю з прихованим посланням. Друг торкнеться кулі, і сніжинки складуться в твої слова.

У будь-якому чаті введи @${bot} і пробіл.`},
    Commands:{commands:[{command:'start',description:'Як користуватися'}]}})},
en:{path:'en/',image:'preview-en.jpg',
  ready:[['Happy Holidays!','Merry Christmas!'],['To my family','Sending you hugs!'],['To someone dear','Season’s greetings!'],['Glory to Ukraine!','Glory to the heroes!']],
  base:t=>`On the base: ${t||'a holiday greeting'}`,
  card:'A snow globe for you',open:'Open the globe',
  longSnow:n=>`Message too long: ${n} of ${LM} characters`,longBase:n=>`Base text too long: ${n} of ${LT} characters`,noSnow:'Add a message after “ / ”',
  start:`I send snow globes with a hidden message. Your friend taps the globe and the snowflakes spell out your words.

1. In any chat, type my name with @ and a space.
2. Pick a ready-made globe or write your own: the text on the base first, then the message in the snow.
For example: To my family / Sending you hugs!

Without “ / ” the whole text becomes the message. It can have up to ${LM} characters, the base up to ${LT}.`,
  pick:'Choose a chat',
  profile:bot=>({Name:{name:'Snow Globe'},ShortDescription:{short_description:'A snow globe with a hidden message for a friend'},
    Description:{description:`Send a friend a snow globe with a hidden message. They tap the globe, and the snowflakes spell out your words.

In any chat, type @${bot} and a space.`},
    Commands:{commands:[{command:'start',description:'How to use'}]}})}};
const textFor=user=>TEXT[/^(uk|ru)/i.test(user?.language_code||'')?'uk':'en'];      // так само, як на сайті

/* ---------- Відповіді ---------- */
// у чат іде лише загальна фраза: послання закодоване в адресі, а відкритим його бачить тільки відправник у списку
function card(T,id,base,snow){const url=SITE+T.path+toHash(base,snow);
  return{type:'article',id,title:snow,description:T.base(base),thumbnail_url:SITE+T.image,
    input_message_content:{message_text:T.card,link_preview_options:{url,prefer_large_media:true}},
    reply_markup:{inline_keyboard:[[{text:T.open,url}]]}};}

function inline(q){const T=textFor(q.from),all=clean(q.query,Infinity);
  // is_personal: той самий запит українською та англійською дає різні кулі, тому спільного кешу немає
  const answer=(results,cache_time,hint)=>({method:'answerInlineQuery',inline_query_id:q.id,results,cache_time,is_personal:true,
    ...(hint&&{button:{text:hint,start_parameter:'help'}})});
  if(!all)return answer(T.ready.map(([t,m],i)=>card(T,'ready'+i,t,m)),86400);
  const cut=all.match(/(?:^| )\/(?: |$)/);
  const base=cut?clean(all.slice(0,cut.index),Infinity):'',snow=cut?clean(all.slice(cut.index+cut[0].length),Infinity):all;
  const nt=[...base].length,nm=[...snow].length;
  const hint=nt>LT?T.longBase(nt):nm>LM?T.longSnow(nm):!nm?T.noSnow:'';
  return hint?answer([],300,hint):answer([card(T,'own',clean(base),cleanM(snow))],300);}

function message(m){if(m.chat.type!=='private'||!/^\/start(\s|$)/.test(m.text||''))return null;const T=textFor(m.from);
  return{method:'sendMessage',chat_id:m.chat.id,text:T.start,reply_markup:{inline_keyboard:[[{text:T.pick,switch_inline_query:''}]]}};}

/* ---------- Webhook ---------- */
// секрет webhook виводимо з токена: Telegram надсилає його в кожному запиті, а зберігати треба лише токен
async function secretOf(token){const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('snow-globe-webhook:'+token));
  return[...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');}
const say=(text,status=200)=>new Response(text,{status,headers:{'content-type':'text/plain; charset=utf-8'}});

// Назва, опис і команди в профілі бота: Telegram показує кожному текст його мовою, а порожній код мови означає «для всіх інших».
// Записуємо лише те, що змінилося: Telegram обмежує, як часто можна міняти профіль. Повертає помилку або порожній рядок.
async function profile(api,bot){let failed='';
  const fill=async language_code=>{for(const [what,want] of Object.entries(textFor({language_code}).profile(bot))){const [[key,value]]=Object.entries(want);
    const {result}=await api('getMy'+what,{language_code});
    const now=Array.isArray(result)?result.map(({command,description})=>({command,description})):result?.[key];
    if(JSON.stringify(now)===JSON.stringify(value))continue;
    const set=await api('setMy'+what,{...want,language_code});if(!set.ok)failed=`${what}: ${set.description}`;}};
  await fill('');                                                      // спершу спільний текст: мова без свого тексту повертає саме його
  await Promise.all(['uk','ru'].map(fill));return failed;}

// Відкрити /setup можна скільки завгодно разів і кому завгодно: він лише під’єднує цього бота до цієї ж адреси, оновлює його профіль
// й показує, що про нього каже Telegram. Текстів людей і токена у відповіді немає.
async function setup(origin,token){
  const api=async(method,body={})=>(await fetch(`https://api.telegram.org/bot${token}/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})).json();
  try{
    const me=await api('getMe');if(!me.ok)return say(`Telegram відмовив: ${me.description}. Перевір секрет BOT_TOKEN.`,502);
    const {result:was={}}=await api('getWebhookInfo');                 // до setWebhook, щоб побачити стару помилку
    const set=await api('setWebhook',{url:origin+'/',secret_token:await secretOf(token),allowed_updates:['inline_query','message']});
    if(!set.ok)return say(`Telegram відмовив: ${set.description}`,502);
    // запиту з номером 0 немає, тож Telegram відмовить саме через номер; інша причина означає, що йому не подобаються шаблони
    const {method,...body}=inline({id:'0',from:{language_code:'uk'},query:''}),probe=await api(method,body);
    const failed=await profile(api,me.result.username).catch(()=>'Telegram не відповів');      // бот працює й без цього
    return say([`Готово, бот працює: @${me.result.username}`,
      `Inline-режим: ${me.result.supports_inline_queries?'увімкнено':'ВИМКНЕНО. Надішли @BotFather команду /setinline і вибери цього бота'}`,
      `Шаблони: ${/query/i.test(probe.description||'')?'Telegram приймає':probe.description}`,
      `Профіль: ${failed?`не оновлено (${failed})`:'українською та англійською'}`,
      `Чекають доставки: ${was.pending_update_count||0}`,
      `Остання помилка доставки: ${was.last_error_message?`${was.last_error_message} (${new Date(was.last_error_date*1000).toISOString()})`:'немає'}`].join('\n'));}
  catch(e){return say('Telegram не відповів. Спробуй ще раз за хвилину.',502);}}

export default{async fetch(request,env){
  const {pathname,origin}=new URL(request.url),token=(env.BOT_TOKEN||'').trim();
  if(request.method==='GET'&&pathname==='/setup')return token?setup(origin,token):say('Немає секрету BOT_TOKEN. Додай його в налаштуваннях Worker.',500);
  if(request.method!=='POST'||pathname!=='/')return say('Not found',404);
  if(!token||request.headers.get('x-telegram-bot-api-secret-token')!==await secretOf(token))return say('Forbidden',403);
  let u;try{u=await request.json();}catch(e){return say('Bad request',400);}
  const reply=u.inline_query?inline(u.inline_query):u.message?message(u.message):null;
  return reply?Response.json(reply):new Response(null,{status:200});}};
