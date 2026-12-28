import { S, chromium } from './lib.mjs'; const N=+process.argv[2], what=process.argv[3]||'race';
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await b.newPage({viewport:{width:1280,height:720}});let errs=0;
p.on('pageerror',e=>{errs++;console.log(N,'PAGEERR',e.message,e.stack.slice(0,400))});p.on('console',m=>m.type()==='error'&&console.log(N,'ERR',m.text().slice(0,300)));
await p.addInitScript(()=>{localStorage.setItem('dmr-opt',JSON.stringify({gfx:'low',route:'banteer-kanturk'}));window.pad=[];window.mkpad=i=>{pad[i]={index:i,connected:true,id:'t'+i,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))}};navigator.getGamepads=()=>[0,1,2,3].map(i=>pad[i]||null);
 window.hit=(i,b)=>{const d=__dmr,f=d.mode==='menu'?d.padMenu:null;pad[i].buttons[b]={value:1,pressed:true};d.readPads();if(f)f();else if(d.mode==='pause')d.padCard();else d.inputs();pad[i].buttons[b]={value:0,pressed:false};d.readPads();if(d.mode==='pause')d.padCard()}});
await p.goto('http://127.0.0.1:8080/#test');await p.waitForFunction(()=>window.__dmr?.mode==='menu',null,{timeout:60000});await p.evaluate(()=>{__dmr.hook.manual=true;__dmr.setGfx('low')});
const L=(...a)=>console.log(N,...a);
await p.evaluate(n=>{for(let i=0;i<n;i++)mkpad(i);__dmr.readPads();__dmr.padMenu();document.getElementById('splitgo').click()},N);if(N===2)L('menu button:',await p.textContent('#splitgo'));
await p.evaluate(n=>{for(let i=0;i<n;i++)hit(i,0)},N);await p.evaluate(()=>{hit(1,15);hit(1,13)});L('seats:',(await p.innerText('#sps')).replace(/\n+/g,' | '));if(N===3)await p.screenshot({path:S+'sp_join.png'});
await p.evaluate(()=>hit(0,9));await p.waitForFunction(()=>__dmr.mode==='drive',null,{timeout:50000});
L('players',await p.evaluate(()=>__dmr.players.length),'rivals',await p.evaluate(()=>__dmr.rivals.length));
// each pad must move only its own car
if(what==='own'){L('own pad only:',await p.evaluate(()=>{const d=__dmr;for(let i=0;i<490;i++)d.sim(d.inputs());const x=d.players.map(q=>[q.car.x,q.car.z]);const out=[];pad[1].buttons[7]={value:1,pressed:true};pad[1].axes[0]=0;for(let i=0;i<200;i++){d.readPads();d.sim(d.inputs())}return JSON.stringify(d.players.map((q,i)=>+Math.hypot(q.car.x-x[i][0],q.car.z-x[i][1]).toFixed(1)))}));
 L('view button:',await p.evaluate(()=>{hit(1,3);__dmr.sync();return JSON.stringify(__dmr.players.map(q=>q.camMode))}));
 await p.evaluate(()=>{window.keep=pad[1];pad[1]=null;__dmr.readPads();__dmr.inputs()});L('unplugged:',await p.textContent('#pt'),'|',await p.textContent('#res'),'|',await p.evaluate(()=>__dmr.mode));
 await p.evaluate(()=>{mkpad(3);__dmr.readPads();__dmr.padCard();hit(3,2)});L('taken over by pad',await p.evaluate(()=>__dmr.players[1].src),'title',await p.textContent('#pt'));await p.waitForTimeout(800);await p.evaluate(()=>hit(0,9));L('resumed',await p.evaluate(()=>__dmr.mode));
 await b.close();process.exit()}
const run=(secs,mus)=>p.evaluate(([secs,mus])=>{const d=__dmr,r=d.route||d.byId['banteer-kanturk'];window.pr??=mus.map(m=>r.profile(m,55,4,4.5));let i=0;for(;i<secs*120&&d.mode==='drive'&&!d.over;i++){d.sync();d.sim(d.players.map((q,k)=>mus[k]?d.autopilot(q.car,r,q.prog,pr[k]):{throttle:0,brake:1,steer:0}))}d.sync();return d.players.map(q=>[Math.round(q.prog),+q.time.toFixed(1),q.finish])},[secs,mus]);
const mus=[.62,.55,.5,0].slice(0,N);await run(14,mus);await p.evaluate(()=>{const d=__dmr;for(let i=0;i<400&&(d.follow(40)||d.scenery.farMissing);i++);d.draw()});await p.screenshot({path:S+`sp_${N}.png`});
L('draw ms/calls/tris',await p.evaluate(()=>{const i=__dmr.renderer.info.render;return [i.calls,i.triangles].join(' ')}),'near chunks',await p.evaluate(()=>__dmr.scenery.near.size));
let r;for(let k=0;k<40;k++){r=await run(12,mus);if(await p.evaluate(()=>!!__dmr.over))break}L('end',JSON.stringify(r),'race clock',await p.evaluate(()=>__dmr.raceT.toFixed(1)));
await p.waitForFunction(()=>__dmr.mode==='pause',null,{timeout:6000});L('card:',await p.textContent('#pt'),'|',(await p.innerText('#res')).replace(/\n+/g,' '));await p.screenshot({path:S+`sp_${N}_res.png`});
await p.waitForTimeout(800);await p.evaluate(()=>{hit(1,13);hit(1,13);});L('focus after d-pad:',await p.evaluate(()=>document.activeElement.id));await p.evaluate(()=>hit(1,0));await p.waitForFunction(()=>__dmr.mode==='menu',null,{timeout:40000});L('back in menu, players',await p.evaluate(()=>__dmr.players.length),'huds',await p.evaluate(()=>document.querySelectorAll('.part').length),'errors',errs);await b.close();
