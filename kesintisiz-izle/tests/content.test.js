const fs=require('fs');const path=require('path');const {JSDOM}=require('jsdom');
const dir=path.join(__dirname,'..','extension');
const dom=new JSDOM(`<!DOCTYPE html><body><div id="movie_player" class="html5-video-player" style="width:900px"><video class="html5-main-video"></video><button class="ytp-next-button"></button></div></body>`,{url:'https://www.youtube.com/watch?v=abc12345678&list=PL1',runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window;
// Kapalı shadow root'u testte okuyabilmek için yakala (yalnızca test ortamı).
const origAS=w.Element.prototype.attachShadow;w.Element.prototype.attachShadow=function(o){const r=origAS.call(this,o);this.__root=r;return r};
// chrome mock
const mk=()=>{let d={};const ls=[];return{_d:()=>d,get:async k=>{if(k==null)return {...d};if(typeof k==='string')return k in d?{[k]:d[k]}:{};const o={};k.forEach(x=>{if(x in d)o[x]=d[x]});return o},set:async o=>{Object.assign(d,JSON.parse(JSON.stringify(o)))},remove:async k=>{delete d[k]},clear:async()=>{d={}}}};
const listeners=[];
w.chrome={runtime:{id:'x',onMessage:{addListener:f=>w.__msg=f}},storage:{sync:mk(),local:mk(),onChanged:{addListener:f=>listeners.push(f)}}};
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
 // sleep timer episode
 await w.chrome.storage.local.set({sleep:{mode:'episode'}});listeners.forEach(f=>f({sleep:{newValue:{mode:'episode'}}},'local'));
 st.cur=599.5;st.paused=false;await sleep(700);ok(st.paused===true,'sleep timer paused at episode end');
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
 console.log(fails?fails+' FAILED':'ALL PASSED');process.exit(fails?1:0);
})();
