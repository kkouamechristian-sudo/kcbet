// Refait les images Google Play. Usage : node play/outils/images.js http://localhost:8123/
const {spawn}=require("child_process"),fs=require("fs"),path=require("path"),os=require("os");
const site=process.argv[2]||"https://kkouamechristian-sudo.github.io/kcbet/",out=path.join(__dirname,"..","images"),S=path.join(__dirname,"..","..","site");
const prof=fs.mkdtempSync(path.join(os.tmpdir(),"kcimg-"));
const br=spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",["--headless=new","--remote-debugging-port=9333","--user-data-dir="+prof,"--no-first-run","about:blank"],{stdio:"ignore"});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{let t;for(let i=0;i<40&&!t;i++){await wait(300);try{t=(await(await fetch("http://127.0.0.1:9333/json")).json()).find(x=>x.type==="page")}catch(e){}}
 const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const P={},errs=[];
 ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&P[d.id]){P[d.id](d);delete P[d.id]}else if(d.method==="Runtime.exceptionThrown")errs.push(d.params.exceptionDetails.exception?.description||d.params.exceptionDetails.text)};
 const c=(method,params={})=>new Promise(r=>{P[++id]=r;ws.send(JSON.stringify({id,method,params}))});
 const ev=async x=>{const r=await c("Runtime.evaluate",{expression:x,awaitPromise:true,returnByValue:true});return r.result.exceptionDetails?JSON.stringify(r.result.exceptionDetails.exception):r.result.result.value};
 const size=(w,h,s,m)=>c("Emulation.setDeviceMetricsOverride",{width:w,height:h,deviceScaleFactor:s,mobile:m});
 const shot=async(f)=>{const r=await c("Page.captureScreenshot",{format:"png"});fs.writeFileSync(f,Buffer.from(r.result.data,"base64"));console.log(f)};
 await c("Page.enable");await c("Runtime.enable");
 const url=f=>"file:///"+f.replace(/\\/g,"/").split("/").map((p,i)=>i?encodeURIComponent(p):p).join("/");
 await size(1024,500,1,false);await c("Page.navigate",{url:url(path.join(__dirname,"banniere.html"))});await wait(2500);await ev("document.fonts.ready.then(()=>1)");await shot(path.join(out,"banniere-1024x500.png"));
 await c("Page.navigate",{url:url(path.join(S,"icon.svg"))});await wait(500);
 await size(512,512,1,false);await shot(path.join(out,"icone-512.png"));await size(192,192,1,false);await wait(300);await shot(path.join(S,"icon-192.png"));
 await size(360,640,3,true);await c("Emulation.setEmulatedMedia",{features:[{name:"prefers-color-scheme",value:"dark"}]});await c("Page.navigate",{url:site});await wait(9000);
 console.log("service worker",await ev("navigator.serviceWorker.ready.then(r=>r.scope)"));
 // Ecussons masques sur la fiche : marques deposees des clubs
 await ev(`document.head.insertAdjacentHTML("beforeend","<style>#join,[data-ad],.ad,.tl{display:none!important}*{scrollbar-width:none!important}html{scroll-behavior:auto!important}</style>");for(const k in LOGO)delete LOGO[k];renderHero();clearInterval(H.timer);1`);
 const view=async(n,js)=>{console.log(n,await ev(js));await wait(900);await shot(path.join(out,n+".png"))};
 const top=s=>`(()=>{const e=${s};const y=e.getBoundingClientRect().top+scrollY-document.querySelector("header.top").offsetHeight-8;scrollTo(0,y)})()`;
 await view("1-match-du-jour",`location.hash="matchs";scrollTo(0,0);document.title`);
 await view("2-coupes",`document.querySelector("#f-kind [data-v=cup]").click();${top('document.getElementById("f-q")')};S.kind`);
 await view("3-analyse",`(()=>{S.kind="all";const f=D.fixtures.filter(f=>f.odds&&f.hist&&f.hist.length>2&&f.stats&&f.stats.h&&f.stats.h.rank&&new Date(f.ko)>Date.now()).sort((a,b)=>prio(b)-prio(a)||b.hist.length-a.hist.length)[0];S.day=f.date;S.open.add(f.key);renderMatches();window.__k=f.key;return f.home+" - "+f.away+" "+f.hist.length})()`);
 await view("3-analyse",`${top("document.querySelector('[data-open=\"'+__k+'\"]')")};1`);
 await view("4-resultats",`location.hash="resultats";scrollTo(0,0);1`);
 await view("5-preuves",`location.hash="preuves";setTimeout(()=>{${top('document.getElementById("p-calib").closest(".card")')}},300);1`);
 console.log("erreurs",errs);await c("Browser.close");await wait(500);br.kill();try{fs.rmSync(prof,{recursive:true,force:true})}catch(e){}process.exit(0)})();
