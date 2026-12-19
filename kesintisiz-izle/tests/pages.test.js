const fs=require('fs');const path=require('path');const {JSDOM}=require('jsdom');const dir=path.join(__dirname,'..','extension');
const mk=d=>({_d:()=>d,get:async k=>{if(k==null)return {...d};if(typeof k==='string')return k in d?{[k]:d[k]}:{};const o={};k.forEach(x=>{if(x in d)o[x]=d[x]});return o},set:async o=>Object.assign(d,o),remove:async k=>{delete d[k]},clear:async()=>{for(const k in d)delete d[k]}});
const today=new Date();const pad=n=>String(n).padStart(2,'0');const tk=today.getFullYear()+'-'+pad(today.getMonth()+1)+'-'+pad(today.getDate());
const syncD={pos:{abc12345678:[300,1200,Date.now(),'Kurtlar Vadisi 12. Bölüm','PL1'],'bad id':[1,2,3,'x','']},'L:abc12345678':{type:'video',id:'abc12345678',title:'Test',channel:'Kanal',url:'javascript:alert(1)',thumb:'abc12345678',added:1},'L:evil':{type:'video',id:'javascript:alert(1)',title:'x',added:2},'F:PL1':{id:'PL1',title:'Kurtlar Vadisi',channel:'Kanal',thumb:'abc12345678',added:1,watched:['e1aaaaaaaaa']},game:{best:42,right:12,total:300,bestStreak:21,streak:3}};
const localD={daily:{[tk]:{sec:5400,eps:6,night:true}},'EP:PL1':{title:'KV',eps:[{id:'e1aaaaaaaaa',t:'Bölüm 1'},{id:'abc12345678',t:'Bölüm 2'},{id:'e3aaaaaaaaa',t:'Bölüm 3'},{id:'<script>',t:'kötü'}]}};
let fails=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++};
async function load(file,hash){
 const html=fs.readFileSync(dir+'/'+file,'utf8').replace(/<script src="[^"]+"><\/script>/g,'').replace(/<link[^>]+>/g,'');
 const dom=new JSDOM(html,{url:'chrome-extension://x/'+file+(hash||''),runScripts:'outside-only',pretendToBeVisual:true});const w=dom.window;
 const errs=[];w.addEventListener('error',e=>errs.push(e.message));
 w.chrome={storage:{sync:mk(syncD),local:mk(localD),onChanged:{addListener(){}}},tabs:{query:async()=>[{id:1,url:'https://www.youtube.com/watch?v=abc12345678&list=PL1'}],sendMessage:async(id,m)=>m.cmd==='info'?{vid:'abc12345678',listId:'PL1',title:'Kurtlar Vadisi 12',channel:'Kanal',cur:300,dur:1200}:{ok:true},create(){}},runtime:{sendMessage:async()=>({ok:true})}};
 w.eval(fs.readFileSync(dir+'/src/storage.js','utf8'));w.eval(fs.readFileSync(dir+'/'+file.replace('.html','.js'),'utf8'));
 await new Promise(r=>setTimeout(r,300));return {w,errs};
}
(async()=>{
 for(const h of ['#devam','#listem','#diziler','#istatistik','#ayarlar','#hosgeldin']){
  const {w,errs}=await load('dashboard.html',h);
  const view=w.document.querySelector('.view.on');
  ok(errs.length===0&&view&&view.id==='v-'+h.slice(1),'dashboard '+h+(errs.length?' '+errs:''));
  if(h==='#diziler')ok(w.document.querySelectorAll('.ep').length===3&&w.document.querySelector('.ep.w')&&w.document.querySelector('.ep.p'),'episode grid states');
  if(h==='#istatistik'){ok(w.document.querySelectorAll('.badge.got').length>=3,'badges earned: '+w.document.querySelectorAll('.badge.got').length);ok(w.document.getElementById('statTitle').textContent.includes('1 sa 30 dk'),'title: '+w.document.getElementById('statTitle').textContent)}
  if(h==='#devam')ok(w.document.querySelectorAll('#contGrid .tile').length===1,'continue tile (invalid id filtered)');
  if(h==='#listem'){const links=[...w.document.querySelectorAll('#listGrid a')].map(a=>a.href);ok(links.length===1&&links.every(u=>u.startsWith('https://www.youtube.com/')),'Listem links safe: '+links)}
 }
 const {w,errs}=await load('popup.html');await new Promise(r=>setTimeout(r,300));
 ok(errs.length===0&&w.document.querySelectorAll('#nowBody button').length===3,'popup actions');
 ok(w.document.querySelectorAll('#cont a').length===1,'popup continue');
 w.document.querySelector('[data-s="30"]').click();await new Promise(r=>setTimeout(r,100));
 ok(localD.sleep&&localD.sleep.mode==='time','sleep set: '+w.document.getElementById('sleepState').textContent);
 // feed regex
 const xml='<feed><entry><id>yt:video:AAA</id><yt:videoId>AAA</yt:videoId><yt:channelId>C</yt:channelId><title>Bölüm 5 &amp; Final</title></entry><entry><yt:videoId>BBB</yt:videoId><title>Bölüm 6</title></entry></feed>';
 const items=[...xml.matchAll(/<entry>[\s\S]*?<yt:videoId>([^<]+)<\/yt:videoId>[\s\S]*?<title>([^<]*)<\/title>/g)].map(m=>[m[1],m[2]]);
 ok(items.length===2&&items[0][0]==='AAA'&&items[1][1]==='Bölüm 6','feed parse');
 console.log(fails?fails+' FAILED':'ALL PASSED');process.exit(fails?1:0);
})();
