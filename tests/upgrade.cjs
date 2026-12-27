// Checks that upgrading from every earlier version in git history keeps all saved data.
// Usage: node tests/upgrade.cjs [path-to-chromium]   (needs the playwright package)
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),A=require('assert'),{execSync}=require('child_process');
const root=path.join(__dirname,'..'),F=['index.html','sw.js','manifest.json','icon.svg'];
const revs=execSync('git log --reverse --format=%h -- index.html',{cwd:root,encoding:'utf8'}).trim().split('\n');
const old=r=>Object.fromEntries(F.map(f=>[f,execSync(`git show ${r}:${f}`,{cwd:root})])),now=Object.fromEntries(F.map(f=>[f,fs.readFileSync(path.join(root,f))]));
const type={html:'text/html',js:'text/javascript',json:'application/json',svg:'image/svg+xml'};
const name=n=>({Benkpress:'Bench press','Markløft':'Deadlift','Knebøy':'Squat','1/4 knebøy':'1/4 squat'})[n]||n;
const sets=x=>x.log.map(s=>[name(s.ex),s.w,s.r,s.t].join('|')).sort();
let site;const srv=http.createServer((q,s)=>{const f=q.url.split('?')[0].slice(1)||'index.html';if(!site[f]){s.writeHead(404);return s.end()}s.writeHead(200,{'content-type':type[f.split('.').pop()]});s.end(site[f])});
(async()=>{await new Promise(r=>srv.listen(0,r));const url=`http://localhost:${srv.address().port}/`,b=await chromium.launch({executablePath:process.argv[2]});
const store=p=>p.evaluate(()=>localStorage.getItem('tj-data'));
async function use(p,n){for(let i=0;i<n;i++){await p.fill('#w'+i,String(50+i*2.5));await p.fill('#r'+i,String(5+i));await p.locator('.card').nth(i).locator('.pri').click();await p.waitForTimeout(5)}}
async function upgrade(p,to,isNow){const before=await store(p);site=to;await p.reload();
// The oldest version serves its cached copy first and swaps itself out after a few seconds.
const want=to['index.html'].toString();for(let i=0;;i++){A(i<40,'upgrade did not arrive');await p.waitForTimeout(400);if(await p.evaluate(async w=>(await (await fetch('index.html')).text())===w&&!(await caches.keys()).includes('tj-v1'),want).catch(()=>false))break}
await p.reload();await p.waitForTimeout(300);
const after=await store(p),a=JSON.parse(after),o=JSON.parse(before);A.deepEqual(sets(a),sets(o));for(const e of o.ex)A(a.ex.includes(name(e)),'lost exercise '+e);
if(isNow){A(a.app,'new version did not load');const k=await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('tj-backup-')).map(k=>localStorage[k]));A(k.includes(before),'no exact backup');A.equal(await p.locator('#log .set').count(),a.log.length)}}
try{for(const r of revs){if(JSON.stringify(old(r)['index.html'])===JSON.stringify(now['index.html']))continue;const c=await b.newContext(),p=await c.newPage(),er=[];p.on('pageerror',e=>er.push(e.message));site=old(r);await p.goto(url);await p.evaluate(()=>navigator.serviceWorker.ready);await use(p,3);await upgrade(p,now,true);A.deepEqual(er,[]);await c.close();console.log('OK',r,'-> current')}
const c=await b.newContext(),p=await c.newPage();site=old(revs[0]);await p.goto(url);await p.evaluate(()=>navigator.serviceWorker.ready);await use(p,3);for(const r of revs.slice(1)){await upgrade(p,old(r));await use(p,2)}await upgrade(p,now,true);console.log('OK through every version,',JSON.parse(await store(p)).log.length,'sets kept');
// two windows
const q=await c.newPage();await q.goto(url);const n=JSON.parse(await store(p)).log.length;await use(q,1);await p.waitForTimeout(200);await use(p,1);A.equal(JSON.parse(await store(p)).log.length,n+2);console.log('OK two windows')}
finally{await b.close();srv.close()}})().catch(e=>{console.error(e);process.exit(1)});
