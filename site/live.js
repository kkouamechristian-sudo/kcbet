/* Scores et pronostics en direct, lus depuis le navigateur du visiteur. */
const ESPN="https://site.api.espn.com/apis/site/v2/sports/soccer/";
const SLUGS={INT_ASIE:"afc.asian.cup",INT_CAN:"caf.nations",INT_CDM:"fifa.world",INT_COPA:"conmebol.america",INT_EURO:"uefa.euro",INT_GOLD:"concacaf.gold",E0:"eng.1",E1:"eng.2",E2:"eng.3",E3:"eng.4",EC:"eng.5",SP1:"esp.1",SP2:"esp.2",D1:"ger.1",D2:"ger.2",I1:"ita.1",I2:"ita.2",F1:"fra.1",F2:"fra.2",SC0:"sco.1",SC1:"sco.2",SC2:"sco.3",SC3:"sco.4",N1:"ned.1",B1:"bel.1",P1:"por.1",T1:"tur.1",G1:"gre.1",ARG:"arg.1",AUT:"aut.1",BRA:"bra.1",CHN:"chn.1",DNK:"den.1",FIN:"fin.1",IRL:"irl.1",JPN:"jpn.1",MEX:"mex.1",NOR:"nor.1",ROU:"rou.1",SWE:"swe.1",SWZ:"sui.1",USA:"usa.1",UCL:"uefa.champions",UEL:"uefa.europa",UECL:"uefa.europa.conf",INT_UNL:"uefa.nations",INT_CANQ:"caf.nations_qual",INT_CNL:"concacaf.nations.league",INT_AMI:"fifa.friendly",INT_WCQ_CAF:"fifa.worldq.caf",INT_WCQ_UEFA:"fifa.worldq.uefa"};
const CUPS={"uefa.champions":"Europe · Ligue des champions","uefa.europa":"Europe · Ligue Europa","uefa.europa.conf":"Europe · Ligue Conférence","caf.champions":"Afrique · Ligue des champions CAF","caf.confed":"Afrique · Coupe de la Confédération"};
const SLUG2LG=Object.fromEntries(Object.entries(SLUGS).map(([k,v])=>[v,k]));
const slugOf=lg=>SLUGS[lg]||(lg&&lg.startsWith("E_")?lg.slice(2):null);
[...D.fixtures,...AUT].forEach(f=>{const sl=slugOf(f.lg);if(sl&&!SLUG2LG[sl])SLUG2LG[sl]=f.lg});
const V={events:new Map(),open:new Set(),tab:"",err:false,at:0,full:0,timer:null,busy:false};
const normName=s=>String(s).normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^a-z0-9 ]/g," ").replace(/\b(fc|afc|cf|sc|ac|as|ssc|sv|vfb|vfl|tsg|rc|ud|cd|ca|sd|fk|club|de|the|city|united|town|real|atletico|ath|athletic|rj|mg|pr)\b/g," ").replace(/\s+/g," ").trim();
function bi(s){const o=new Set();const t=s.replace(/ /g,"");for(let i=0;i<t.length-1;i++)o.add(t.slice(i,i+2));return o}
function sim(a,b){a=normName(a);b=normName(b);if(!a||!b)return 0;if(a===b||a.includes(b)||b.includes(a))return 1;const x=bi(a),y=bi(b);let n=0;x.forEach(v=>{if(y.has(v))n++});return x.size+y.size?2*n/(x.size+y.size):0}
function findFixture(lg,home,away,date){if(!lg)return null;const day=new Date(date).getTime();let best=null,bs=0;
  for(const f of D.fixtures){if(f.lg!==lg||(f.far&&!f.intl&&!f.est))continue;if(Math.abs(new Date(f.ko).getTime()-day)>864e5)continue;const a=sim(f.home,home),b=sim(f.away,away),s=a+b;
    /* une equipe ne joue qu'une fois par jour : un nom sur deux tres proche suffit dans le meme championnat */
    if((Math.max(a,b)>=.7||Math.min(a,b)>=.5)&&s>bs){bs=s;best=f}}
  return best}
/* Cotes DraftKings relayees par ESPN : avant le match (close), puis pendant le match (current). */
function dec(a){a=String(a==null?"":a).trim().toUpperCase();if(a==="EVEN"||a==="EV")return 2;const v=parseFloat(a);return!v?null:v>0?1+v/100:1-100/v}
function oddsOf(c,state){const o=(c.odds||[])[0];if(!o||!o.moneyline||state==="post")return null;const k=state==="in"?"current":"close",m=o.moneyline,g=s=>s&&(s[k]||k==="close"&&s.open)||null,q=[m.home,m.draw,m.away].map(s=>{const x=g(s);return x?dec(x.odds):null});
  if(!q[1]&&state==="pre"&&o.drawOdds)q[1]=dec(o.drawOdds.moneyLine);if(!q.every(v=>v>1))return null;const inv=q.map(v=>1/v),t=inv[0]+inv[1]+inv[2];if(t<1||t>1.35)return null;
  const T0=o.total||{},ov=g(T0.over),un=g(T0.under),a=ov&&dec(ov.odds),b=un&&dec(un.odds),line=ov&&parseFloat(String(ov.line||"").replace(/[^\d.]/g,""));
  return{o:q,p:inv.map(v=>v/t),line:a&&b&&line%1===.5?line:null,po:a&&b&&line%1===.5?(1/a)/(1/a+1/b):null,ou:[a,b]}}
const OH=(()=>{try{return JSON.parse(sessionStorage.getItem("kc-oh")||"{}")}catch(e){return{}}})();
D.fixtures.forEach(f=>{const x=OH[f.key];if(x&&f.odds)f.hist=[...(f.hist||[]),...x.filter(r=>r[0]>D.generated)]});
/* Nouvelle cote avant match : le pronostic, le pari le plus sur et la courbe suivent. */
function setOdds(f,od){if(!f.espn){f.dk=od.o;return}
  const r=od.o.map(v=>+v.toFixed(2));if(f.odds&&f.odds.every((v,i)=>Math.abs(v-r[i])<.006))return;
  const c25=od.line===2.5;Object.assign(f,{odds:r,max:r,market:od.p,model:od.p,far:false,est:false,club:false,ao25:c25?od.ou[0]:null,au25:c25?od.ou[1]:null,rho:-.08});
  f.lam=fitLam(od.p,0,0,od.line,od.po,f.rho);f.xg=f.lam;const c=scoreCells(f.lam[0],f.lam[1],f.rho),b=c.reduce((a,x)=>x.p>a.p?x:a);f.o25=sumIf(c,x=>x.h+x.a>2);f.btts=sumIf(c,x=>x.h&&x.a);f.score=b.h+"-"+b.a;f.sure=sureOf(f,D.code_calib);
  const z=f.hist&&f.hist[f.hist.length-1];if(z&&r.every((v,i)=>Math.abs(v-z[i+1])<.006))return;
  const pt=[new Date().toISOString(),...r];f.hist=[...(f.hist||[]),pt];(OH[f.key]=OH[f.key]||[]).push(pt);try{sessionStorage.setItem("kc-oh",JSON.stringify(OH))}catch(e){}}
/* Petits championnats : scores releves toutes les 20 minutes environ, minute estimee entre deux releves. */
const DIRECT="https://raw.githubusercontent.com/kkouamechristian-sudo/kcbet/direct/direct.json",SM={at:0,m:{},read:0};
const SMALL=[...D.fixtures,...AUT].filter(f=>f.af&&Math.abs(new Date(f.ko)-Date.now())<864e5);
async function pullSmall(){const now=Date.now();if(now-SM.read>12e4&&SMALL.some(f=>{const d=now-new Date(f.ko);return d>0&&d<108e5})){SM.read=now;try{const r=await fetch(DIRECT,{cache:"no-store"});if(r.ok){const j=await r.json();SM.at=new Date(j.at).getTime();SM.m=j.m}}catch(e){}}
  const g=new Date(D.generated).getTime(),day=new Date().toDateString();
  for(const[k,v]of V.events)if(v.slug==="af")V.events.delete(k);
  for(const f of SMALL){let r=SM.m[f.af],at=SM.at;if(!r||at<g&&f.st!=="pre"){r=[f.st,"",null,f.hs,f.as_];at=g}
    const age=(now-at)/6e4,since=(now-new Date(f.ko))/6e4;if(r[0]==="pre"&&(since>0||new Date(f.ko).toDateString()!==day)||r[0]==="in"&&(age>50||r[3]==null))continue;
    const el=r[2]!=null?r[2]:Math.min(90,Math.max(1,since-age>60?since-age-17:Math.min(45,since-age))),p2=r[1]?/2H|ET|BT|P/.test(r[1]):el>45,min=Math.round(Math.min(p2?90:45,el+age));
    V.events.set("af"+f.af,{id:"af"+f.af,slug:"af",lg:f.lg,date:f.ko,state:r[0]==="off"?"post":r[0],name:r[0]==="off"?"POSTPONED":r[1]==="HT"?"HALFTIME":"",clock:min+"'",period:p2?2:1,home:f.home,away:f.away,hl:f.logos&&f.logos[0],al:f.logos&&f.logos[1],hg:+r[3]||0,ag:+r[4]||0,redH:0,redA:0,at,fx:f.market?f:null})}}
function parseEvent(e,slug){const c=e.competitions&&e.competitions[0];if(!c)return null;const t=c.competitors||[],h=t.find(x=>x.homeAway==="home"),a=t.find(x=>x.homeAway==="away");if(!h||!a)return null;
  const st=e.status||{},ty=st.type||{},reds=(c.details||[]).filter(d=>d.redCard),idH=h.team&&h.team.id,lg=SLUG2LG[slug];
  const ev={id:e.id,slug,lg,date:e.date,state:ty.state,done:ty.completed,detail:ty.description||"",clock:st.displayClock||"",period:st.period||0,name:ty.name||"",home:h.team.displayName,away:a.team.displayName,hl:h.team.logo,al:a.team.logo,hg:+h.score||0,ag:+a.score||0,redH:reds.filter(d=>d.team&&d.team.id===idH).length,redA:reds.filter(d=>d.team&&d.team.id!==idH).length};
  ev.fx=findFixture(lg,ev.home,ev.away,ev.date);const od=oddsOf(c,ev.state);if(od&&ev.fx){if(ev.state==="pre")setOdds(ev.fx,od);else{ev.od=od;ev.od0=oddsOf(c,"pre");ev.lam=fitLam(od.p,ev.hg,ev.ag,od.line,od.po,0,ev.fx.lam&&ev.fx.lam.map(v=>v*liveState(ev).left))}}return ev}
function liveState(ev){const m=parseInt(ev.clock,10)||0,ht=/HALFTIME/.test(ev.name),min=ht?45:ev.period>=2?Math.max(46,m):m;
  return{min,left:Math.max(.005,(94-min)/94),hg:ev.hg,ag:ev.ag,redH:ev.redH,redA:ev.redA,lam:ev.lam}}
function clockLabel(ev){if(ev.state==="pre")return new Date(ev.date).toLocaleTimeString(LOC,{hour:"2-digit",minute:"2-digit"});if(ev.state==="post")return/POSTPONED|CANCELED|ABANDONED/.test(ev.name)?"Reporté":"Fin";if(/HALFTIME/.test(ev.name))return"MT";return(ev.slug==="af"?"≈":"")+ev.clock.replace("'","")+"'"}
function liveProbs(ev){if(ev.state==="in"&&ev.od)return ev.od.p;if(!ev.fx||!ev.fx.lam||ev.state!=="in")return null;return result1x2(liveCells(ev.fx,liveState(ev)).cells)}
const LH=(()=>{try{return JSON.parse(sessionStorage.getItem("kc-lh")||"{}")}catch(e){return{}}})();
function liveRecord(){for(const e of V.events.values()){if(e.state!=="in")continue;const p=liveProbs(e);if(!p)continue;const m=liveState(e).min,h=LH[e.id]=LH[e.id]||[];
    const pt=[m,+p[0].toFixed(3),+p[1].toFixed(3),+p[2].toFixed(3),e.hg+"-"+e.ag,...(e.od?e.od.o.map(v=>+v.toFixed(2)):[])];const l=h[h.length-1];if(!l||l[0]!==m||l[4]!==pt[4]||l[5]!==pt[5])h.push(pt);if(h.length>120)h.shift()}
  try{sessionStorage.setItem("kc-lh",JSON.stringify(LH))}catch(e){}}
function liveOddsHTML(e){if(!e.od)return"";const h=(LH[e.id]||[]).filter(r=>r[5]),a=e.od0?e.od0.o:e.fx.odds||(h[0]&&h[0].slice(5)),N=[e.fx.home,T("Nul","Draw"),e.fx.away];
  return `<h2>${T("Cotes en direct","Live odds")}</h2><div class="scroll"><table class="stt"><thead><tr><th>${T("Issue","Outcome")}</th><th>${T("Avant match","Pre-match")}</th><th>${T("Maintenant","Now")}</th></tr></thead><tbody>${[0,1,2].map(i=>{const v=a?e.od.o[i]/a[i]-1:0;return `<tr><td>${esc(N[i])}</td><td>${a?nf(a[i]):"–"}</td><td class="${v<-.005?"down":v>.005?"up":""}">${v<-.005?"▼":v>.005?"▲":"="} <b>${nf(e.od.o[i])}</b></td></tr>`}).join("")}</tbody></table></div><p class="lead">${T("Cotes DraftKings relayées par ESPN, relues chaque minute.","DraftKings odds relayed by ESPN, read every minute.")}</p>`}
function liveHistHTML(e){const h=LH[e.id];if(!h||h.length<2)return `<p class="lead">${T("Évolution en direct : elle se construit tant que cette page reste ouverte.","Live movement: it builds up while this page stays open.")}</p>`;
  const N=[e.fx.home,T("Nul","Draw"),e.fx.away];
  return `<h2>${T("Évolution pendant le match","In-play movement")}</h2>${lineChart([1,2,3].map((k,i)=>({name:N[i],cls:["s1","sx","s2"][i],values:h.map(r=>r[k])})),h.map(r=>`${r[0]}' (${r[4]})`),{label:T("Probabilités en direct","Live probabilities"),fmt:v=>pct(v)})}
   <p class="lead">${T("Probabilités relevées depuis l'ouverture de cette page. Cote équivalente actuelle : ","Probabilities recorded since this page was opened. Current equivalent odds: ")}${[1,2,3].map(k=>nf(1/Math.max(h[h.length-1][k],.001))).join(" · ")}.</p>`}
function marketsHTML(f,st){return allMarkets(f,st).map((g,i)=>`<details class="mk"${i===0?" open":""}><summary>${esc(g.t)}</summary><div class="scroll"><table><tbody>${g.rows.map(([l,p])=>`<tr><td>${esc(l)}</td><td>${pct(p,p<.1?1:0)}</td><td>${p>.002?nf(1/p):"–"}</td>${st?"":`<td><button class="ghost" type="button" data-mk="${f.key}" data-l="${esc(g.t+" : "+l)}" data-p="${p}">Au combiné</button></td>`}</tr>`).join("")}</tbody></table></div></details>`).join("")}
function leagueName(ev){return ev.lg?(LG[ev.lg]||(typeof D!=="undefined"&&ev.lg)):CUPS[ev.slug]||ev.slug}
function renderLive(){
  const all=[...V.events.values()],sets={in:all.filter(e=>e.state==="in"),pre:all.filter(e=>e.state==="pre"),post:all.filter(e=>e.state==="post")};
  const b=document.querySelector('[data-nav="direct"]');if(b)b.textContent=sets.in.length?`Direct (${sets.in.length})`:"Direct";
  if(!V.chosen)V.tab=sets.in.length?"in":"pre";
  chips($("l-kind"),[["in",`En direct ${sets.in.length}`],["pre",`À venir ${sets.pre.length}`],["post",`Terminés ${sets.post.length}`]],V.tab,v=>{V.tab=v;V.chosen=true;renderLive()});
  $("l-status").textContent=V.err&&!all.length?"Scores en direct indisponibles pour le moment. La page réessaie toute seule.":V.at?`Mis à jour à ${new Date(V.at).toLocaleTimeString(LOC,{hour:"2-digit",minute:"2-digit",second:"2-digit"})}. Actualisation automatique.`:"Chargement des scores…";
  const L=sets[V.tab].sort((a,b)=>String(leagueName(a)).localeCompare(String(leagueName(b)),"fr")||a.date.localeCompare(b.date)),G=new Map();L.forEach(e=>{const k=leagueName(e);if(!G.has(k))G.set(k,[]);G.get(k).push(e)});
  let h="";
  for(const[k,ms]of G){h+=`<div class="group"><span>${flagOf(k)}${esc(k)}</span><small>${ms.length}</small></div>`;
    for(const e of ms){const p=liveProbs(e),open=V.open.has(e.id),pm=e.fx&&!p?e.fx.market:p,i=pm?pm.indexOf(Math.max(...pm)):0,lab=pm&&e.fx?[e.fx.home,"Nul",e.fx.away][i]:"";
      h+=`<article class="match"><button class="mhead" type="button" data-ev="${esc(e.id)}" aria-expanded="${open}"${e.fx?"":" disabled"}>
        <span class="time ${e.state==="in"?"now":""}">${esc(clockLabel(e))}</span>
        <span class="teams"><span>${tlogo("",e.hl)}${esc(e.home)}${e.redH?` <i class="red" aria-label="${e.redH} carton rouge"></i>`:""}</span><span>${tlogo("",e.al)}${esc(e.away)}${e.redA?` <i class="red" aria-label="${e.redA} carton rouge"></i>`:""}</span>${pm?`<span class="bar" aria-hidden="true">${[["s1",0],["sx",1],["s2",2]].map(([c,k])=>`<i class="${c}" style="width:${pm[k]*100}%"></i>`).join("")}</span>`:""}</span>
        ${e.state==="pre"?"":`<span class="scoreb"><b>${e.hg}</b><b>${e.ag}</b></span>`}
        <span class="pred">${pm&&e.state!=="post"?`<b>${esc(lab)}</b><small>${pct(pm[i])}${e.state==="in"?" en direct"+(e.od?" · "+nf(e.od.o[i]):""):""}</small>`:e.state==="post"||e.fx?"":'<small>Pas de pronostic</small>'}</span></button>
        ${open&&e.fx?`<div class="detail">${e.state==="in"?`${liveOddsHTML(e)}${liveHistHTML(e)}<p class="note">${e.od?T("Pronostic tiré des cotes en direct, marge du bookmaker retirée.","Prediction taken from live odds, bookmaker margin removed."):e.slug==="af"?T("Score relevé à ","Score read at ")+new Date(e.at).toLocaleTimeString(LOC,{hour:"2-digit",minute:"2-digit"})+T(", minute estimée. Pronostic recalculé avec le score et le temps restant ; méthode non testée.",", minute estimated. Prediction recomputed from score and time left; untested method."):"Pronostic recalculé avec le score, le temps restant et les cartons rouges connus. Méthode non testée sur l'historique."}</p>${marketsHTML(e.fx,liveState(e))}`:`${marketsHTML(e.fx)}`}</div>`:""}</article>`}}
  $("l-list").innerHTML=h||'<p class="lead" style="padding:12px">Aucun match dans cette liste pour le moment.</p>';
}
async function pull(slug){const r=await fetch(ESPN+slug+"/scoreboard");if(!r.ok)throw new Error(slug);const d=await r.json();
  for(const[k,v]of V.events)if(v.slug===slug)V.events.delete(k);
  for(const e of d.events||[]){const ev=parseEvent(e,slug);if(ev)V.events.set(ev.id,ev)}}
function slugsToday(){const now=Date.now(),set=new Set(Object.keys(CUPS));for(const f of [...D.fixtures,...AUT]){if((f.far&&!f.intl&&!f.est)||!slugOf(f.lg))continue;if(Math.abs(new Date(f.ko).getTime()-now)<36*36e5)set.add(slugOf(f.lg))}return[...set]}
function activeSlugs(){const now=Date.now(),s=new Set();for(const e of V.events.values())if(e.slug!=="af"&&(e.state==="in"||(e.state==="pre"&&new Date(e.date).getTime()-now<432e5)))s.add(e.slug);return[...s]}
async function tick(){if(V.busy||document.hidden)return;V.busy=true;
  const fullRun=Date.now()-V.full>3e5,list=fullRun?slugsToday():activeSlugs();let ok=0,bad=0;
  for(let i=0;i<list.length;i+=5){const r=await Promise.allSettled(list.slice(i,i+5).map(pull));r.forEach(x=>x.status==="fulfilled"?ok++:bad++)}
  await pullSmall();
  if(fullRun)V.full=Date.now();V.err=!ok&&bad>0;if(ok)V.at=Date.now();V.busy=false;
  liveRecord();window.LIVE=new Map();for(const e of V.events.values())if(e.fx)window.LIVE.set(e.fx.key,e);
  keepOpen("l-list",renderLive);renderTicker();const at=$("m-at");if(at&&V.at){at.textContent=T("Cotes et scores relus à ","Odds and scores read at ")+new Date(V.at).toLocaleTimeString(LOC,{hour:"2-digit",minute:"2-digit",second:"2-digit"})+T(", actualisation chaque minute.",", refreshed every minute.")}if(typeof renderHero==="function")renderHero();
  const a=document.activeElement;if(!$("m-list").closest("section").hidden&&!(a&&a.closest&&a.closest("#m-list")&&a.tagName==="INPUT"))keepOpen("m-list",renderMatches)}
/* Une actualisation ne referme pas les tableaux ouverts. */
function keepOpen(id,fn){const k=d=>{const a=d.closest("article"),b=a&&a.querySelector("[data-open],[data-ev]");return(b?b.dataset.open||b.dataset.ev:"")+"|"+d.querySelector("summary").textContent},m=new Map([...$(id).querySelectorAll("details")].map(d=>[k(d),d.open])),sc=new Map([...$(id).querySelectorAll("article .scroll")].map((e,i)=>[i,e.scrollLeft]));fn();$(id).querySelectorAll("details").forEach(d=>{const v=m.get(k(d));if(v!=null)d.open=v});$(id).querySelectorAll("article .scroll").forEach((e,i)=>{if(sc.get(i))e.scrollLeft=sc.get(i)})}
$("l-list").addEventListener("click",e=>{const b=e.target.closest("[data-ev]");if(b){const k=b.dataset.ev;V.open.has(k)?V.open.delete(k):V.open.add(k);renderLive();return}
  const m=e.target.closest("[data-mk]");if(m)addMarket(m.dataset.mk,m.dataset.l,+m.dataset.p)});
let tickerText="";
function renderTicker(){
  const live=[...V.events.values()].filter(e=>e.state==="in").sort((a,b)=>(b.fx?1:0)-(a.fx?1:0));
  const box=$("ticker"),mv=$("ticker-move");
  const item=e=>{const p=liveProbs(e),i=p?p.indexOf(Math.max(...p)):-1,lab=p&&e.fx?[e.fx.home,"Nul",e.fx.away][i]:"";
    return `<button class="tk" type="button" data-tk="${esc(e.id)}"><span class="tk-min">${esc(clockLabel(e))}</span> ${tlogo("",e.hl)}${esc(e.home)} <b>${e.hg} – ${e.ag}</b> ${tlogo("",e.al)}${esc(e.away)}${p?` <span class="tk-p">${esc(lab)} ${pct(p[i])}</span>`:""}</button>`};
  const html=live.map(item).join("");
  box.hidden=!live.length;
  if(html===tickerText)return;
  tickerText=html;
  mv.innerHTML=html+html;
  mv.style.animationDuration=Math.max(20,live.length*7)+"s";
}
$("ticker").addEventListener("click",e=>{const b=e.target.closest("[data-tk]");if(!b)return;V.tab="in";V.chosen=true;V.open.add(b.dataset.tk);location.hash="direct";renderLive()});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick()});
renderLive();tick();V.timer=setInterval(tick,45000);
