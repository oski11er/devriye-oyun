const fs=require('fs');const path=require('path');const {JSDOM}=require('jsdom');
const dir=path.join(__dirname,'..','extension');
const dom=new JSDOM(`<!DOCTYPE html><body><ytd-watch-metadata><h1><yt-formatted-string id="t">Kurtlar Vadisi Pusu 1. Bölüm</yt-formatted-string></h1></ytd-watch-metadata><div id="movie_player" class="html5-video-player" style="width:900px"><video class="html5-main-video"></video><button class="ytp-next-button"></button></div><div id="secondary"><a href="/watch?v=AAAAAAAAAAA" title="Kurtlar Vadisi Pusu 2. Bölüm Fragmanı">x</a><a href="/watch?v=BBBBBBBBBBB" title="Alakasız Komik Video">x</a><a href="/watch?v=CCCCCCCCCCC">45:10</a><a href="/watch?v=CCCCCCCCCCC" title="Kurtlar Vadisi Pusu 2. Bölüm | Full HD">x</a></div></body>`,{url:'https://www.youtube.com/watch?v=abc12345678&list=PL1',runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window;
// Kapalı shadow root'u testte okuyabilmek için yakala (yalnızca test ortamı).
const origAS=w.Element.prototype.attachShadow;w.Element.prototype.attachShadow=function(o){const r=origAS.call(this,o);this.__root=r;return r};
// chrome mock
const mk=()=>{let d={};const ls=[];return{_d:()=>d,get:async k=>{if(k==null)return {...d};if(typeof k==='string')return k in d?{[k]:d[k]}:{};const o={};k.forEach(x=>{if(x in d)o[x]=d[x]});return o},set:async o=>{Object.assign(d,JSON.parse(JSON.stringify(o)))},remove:async k=>{delete d[k]},clear:async()=>{d={}}}};
const listeners=[];
let findNextReply=null;const findCalls=[];w.chrome={i18n:require('./i18n-mock')('tr'),runtime:{id:'x',sendMessage:async m=>{findCalls.push(m);return findNextReply},onMessage:{addListener:f=>w.__msg=f}},storage:{sync:mk(),local:mk(),onChanged:{addListener:f=>listeners.push(f)}}};
const v=w.document.querySelector('video');
let st={dur:30,cur:0,paused:false,muted:false};
Object.defineProperty(v,'duration',{get:()=>st.dur});
Object.defineProperty(v,'currentTime',{get:()=>st.cur,set:x=>st.cur=x});
Object.defineProperty(v,'paused',{get:()=>st.paused});
Object.defineProperty(v,'ended',{get:()=>false});
Object.defineProperty(v,'readyState',{get:()=>4});
Object.defineProperty(v,'muted',{get:()=>st.muted,set:x=>st.muted=x});
v.pause=()=>{st.paused=true};v.play=async()=>{st.paused=false};
const p=w.document.getElementById('movie_player');
Object.defineProperty(p,'clientWidth',{get:()=>900});
for(const f of ['src/config.js','src/storage.js','src/questions.js','src/content.js'])w.eval(fs.readFileSync(dir+'/'+f,'utf8'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const sr=()=>w.document.getElementById('kesintisiz-izle')?.__root;
let fails=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++};
(async()=>{
 await sleep(700);
 ok(!!sr(),'overlay created');ok(w.document.getElementById('kesintisiz-izle').shadowRoot===null,'shadow root is closed to page scripts');
 // ad start
 p.classList.add('ad-showing');await sleep(300);
 ok(st.muted===true,'muted during ad');
 const g=sr().getElementById('game');
 ok(!g.hidden,'game visible during ad');
 ok(sr().getElementById('emo').textContent.length>0,'emoji shown');
 const opts=[...sr().getElementById('opts').children];ok(opts.length===3,'3 options');
 // YouTube re-unmutes between pod ads (no user action)
 st.muted=false;await sleep(600);ok(st.muted===true,'re-muted after YouTube unmute');
 opts[0].click();await sleep(100);
 ok(opts.some(b=>b.className.includes('ok')),'answer feedback shown');
 // ad end
 p.classList.remove('ad-showing');await sleep(300);
 ok(st.muted===false,'sound restored after ad');
 ok(g.classList.contains('done')||g.hidden,'game summary/closed after ad');
 const game=w.chrome.storage.sync._d().game;ok(game&&game.right+0>=0,'game stats saved');
 // countdown
 st.dur=600;st.cur=595;st.paused=false;await sleep(5200);
 const n=sr().getElementById('next');
 ok(!n.hidden,'next-episode countdown visible');
 ok(sr().getElementById('nname').textContent==='Kurtlar Vadisi Pusu 2. Bölüm | Full HD','card shows the real next episode (not trailer/unrelated)');
 sr().getElementById('ncancel').click();st.cur=599.7;await sleep(700);
 ok(st.paused===true,'paused at end after cancel');
 // position saving
 st.cur=200;st.paused=false;await sleep(5600);
 w.dispatchEvent(new w.Event('pagehide'));await sleep(200);
 const pos=w.chrome.storage.sync._d().pos;ok(pos&&pos.abc12345678&&pos.abc12345678[0]===200,'position synced: '+JSON.stringify(pos));
 // continue-watching dialog
 st.paused=true;
 const pc=w.document.createElement('ytd-popup-container');const dl=w.document.createElement('yt-confirm-dialog-renderer');
 const cb=w.document.createElement('div');cb.id='confirm-button';const bt=w.document.createElement('button');let clicked=0;bt.onclick=()=>clicked++;cb.appendChild(bt);dl.appendChild(cb);pc.appendChild(dl);w.document.body.appendChild(pc);
 dl.getClientRects=()=>[1];
 await sleep(700);ok(clicked===1,'continue dialog confirmed');
 await sleep(400);ok(st.paused===false,'playback resumed');
 // message info
 const info=await new Promise(r=>w.__msg({cmd:'info'},{id:'x'},r));ok(info.vid==='abc12345678'&&info.listId==='PL1','info message');
 const add=await new Promise(r=>{w.__msg({cmd:'addList',what:'video'},{id:'x'},r);});ok(add.ok&&w.chrome.storage.sync._d()['L:abc12345678'],'add to Listem');

 // güvenlik: yabancı göndericiler ve bilinmeyen komutlar reddedilir
 let answered=false;w.__msg({cmd:'info'},{id:'baska-eklenti'},()=>answered=true);w.__msg({cmd:'info'},{id:'x',tab:{id:3}},()=>answered=true);w.__msg({cmd:'eval',code:'1'},{id:'x'},()=>answered=true);w.__msg({cmd:'addList',what:'<img>'},{id:'x'},()=>answered=true);
 await sleep(50);ok(!answered,'foreign/unknown messages rejected');
 // güvenlik: depoya kötü niyetli veri yazılsa bile URL üretilmez
 ok(w.KI.watchUrl('javascript:alert(1)')===null&&w.KI.watchUrl('abc"><x')===null&&w.KI.playlistUrl('PL1&x=<y>')===null,'malicious ids rejected');
 ok(w.KI.watchUrl('abc123DEF_-','PL1',90)==='https://www.youtube.com/watch?v=abc123DEF_-&list=PL1&t=90s','valid url built');
 // otomatik atla: yeni "clean-player" düzenindeki buton
 await w.chrome.storage.sync.set({settings:{autoSkip:true}});listeners.forEach(f=>f({settings:{newValue:{autoSkip:true}}},'sync'));
 const sk=w.document.createElement('button');sk.className='ytp-skip-ad-button ytp-skip-ad-button--clean-player';sk.getClientRects=()=>[1];let skipped=0;sk.onclick=()=>skipped++;p.appendChild(sk);
 const fake=w.document.createElement('button');fake.className='ytp-skip-ad-button';fake.getClientRects=()=>[1];let fakeClicked=0;fake.onclick=()=>fakeClicked++;w.document.body.appendChild(fake);
 p.classList.add('ad-interrupting');st.dur=20;st.cur=1;await sleep(700);
 ok(skipped>=1,'clean-player skip button clicked (ad-interrupting detected)');
 ok(fakeClicked===0,'skip-like button outside the player ignored');
 p.classList.remove('ad-interrupting');await sleep(300);

 // akıllı sonraki bölüm: başka videoya geç ve otomatik geçişi doğrula
 const navs=[];w.document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a');if(a&&a.hidden){navs.push(a.getAttribute('href'));e.preventDefault();}},true);
 const sec=w.document.getElementById('secondary');
 const setPage=(id,title,links)=>{w.history.pushState({},'', '/watch?v='+id);w.document.getElementById('t').textContent=title;sec.textContent='';links.forEach(([i,tt])=>{const a=w.document.createElement('a');a.href='/watch?v='+i;a.title=tt;a.textContent='x';sec.appendChild(a)});w.document.dispatchEvent(new w.Event('yt-navigate-finish'));};
 setPage('CCCCCCCCCCC','Kurtlar Vadisi Pusu 2. Bölüm | Full HD',[['GGGGGGGGGGG','Kurtlar Vadisi Pusu 4. Bölüm'],['EEEEEEEEEEE','Kurtlar Vadisi Pusu 3. Bölüm'],['HHHHHHHHHHH','Arka Sokaklar 3. Bölüm']]);
 st.dur=2700;st.cur=10;st.paused=false;await sleep(3800);
 st.cur=2695;await sleep(700);ok(!sr().getElementById('next').hidden&&sr().getElementById('nname').textContent==='Kurtlar Vadisi Pusu 3. Bölüm','episode 2 → card for episode 3');
 st.cur=2699.5;await sleep(700);ok(navs.length===1&&navs[0].includes('v=EEEEEEEEEEE'),'auto-navigated to episode 3: '+navs);
 // sayfada yoksa arka plandaki aramaya sorulur
 setPage('EEEEEEEEEEE','Kurtlar Vadisi Pusu 3. Bölüm',[['BBBBBBBBBBB','Alakasız Komik Video']]);
 findNextReply={id:'GGGGGGGGGGG',title:'Kurtlar Vadisi Pusu 4. Bölüm'};
 st.cur=10;st.paused=false;await sleep(3800);
 ok(findCalls.length>=1&&findCalls[findCalls.length-1].cmd==='findNext','search requested when not on page');
 st.cur=2699.5;await sleep(700);ok(navs.length===2&&navs[1].includes('v=GGGGGGGGGGG'),'navigated to search result');
 // hiçbir yerde yoksa alakasız videoya geçmez, durur
 setPage('GGGGGGGGGGG','Kurtlar Vadisi Pusu 4. Bölüm',[['BBBBBBBBBBB','Alakasız Komik Video']]);
 findNextReply=null;st.cur=10;st.paused=false;await sleep(4500);
 st.cur=2699.5;await sleep(700);ok(navs.length===2&&st.paused===true,'no next episode found → paused, no unrelated video');
 // dizi bölümü olmayan videoda hiçbir şey yapmaz
 setPage('JJJJJJJJJJJ','Kedimin komik anları',[['BBBBBBBBBBB','Alakasız Komik Video']]);
 st.cur=10;st.paused=false;await sleep(3800);st.cur=2699.5;await sleep(700);ok(navs.length===2&&st.paused===false,'non-episode video left to YouTube');
 console.log(fails?fails+' FAILED':'ALL PASSED');process.exit(fails?1:0);
})();
