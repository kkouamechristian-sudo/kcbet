const D = window.KC;
const ISSUES=["1","X","2"];
/* AUT : matchs affiches sans pronostic (source sans cote et trop peu de resultats) */
const AUT=D.autres||[],ALL=[...D.fixtures,...AUT];
const LG=Object.fromEntries(ALL.map(f=>[f.lg,(LANG==="en"&&f.cen||f.country)+" · "+f.league]));
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const nf=(x,d=2)=>Number(x).toLocaleString(LOC,{minimumFractionDigits:d,maximumFractionDigits:d});
const pct=(x,d=0)=>nf(x*100,d)+" %";
const sgn=(x,d=1)=>(x>=0?"+":"−")+nf(Math.abs(x)*100,d)+" %";
const store={get(k,f){try{const v=localStorage.getItem(k);return v==null?f:JSON.parse(v)}catch(e){return f}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const key=f=>(f.date+"|"+f.home+"|"+f.away).replace(/[^A-Za-z0-9]/g,"");
D.fixtures.forEach(f=>f.key=key(f));
const byKey=Object.fromEntries(D.fixtures.map(f=>[f.key,f]));
const LOGO=D.logos||{};
const FLAG={"Albanie":"al","Azerbaïdjan":"az","Syrie":"sy","Liban":"lb","Jamaïque":"jm","Burundi":"bi","Arménie":"am","Géorgie":"ge","Bahreïn":"bh","Palestine":"ps","Mauritanie":"mr","Bosnie":"ba","Macédoine du Nord":"mk","Monténégro":"me","Ouzbékistan":"uz","Algérie":"dz","Angola":"ao","Bénin":"bj","Bulgarie":"bg","Burkina Faso":"bf","Cameroun":"cm","RD Congo":"cd","Congo":"cg","Croatie":"hr","Égypte":"eg","Éthiopie":"et","Gabon":"ga","Gambie":"gm","Guinée":"gn","Hongrie":"hu","Indonésie":"id","Iran":"ir","Irak":"iq","Côte d'Ivoire":"ci","Jordanie":"jo","Koweït":"kw","Libye":"ly","Malaisie":"my","Mali":"ml","Malte":"mt","Maroc":"ma","Oman":"om","Qatar":"qa","Rwanda":"rw","Sénégal":"sn","Serbie":"rs","Slovaquie":"sk","Slovénie":"si","Corée du Sud":"kr","Soudan":"sd","Tanzanie":"tz","Thaïlande":"th","Togo":"tg","Tunisie":"tn","Émirats arabes unis":"ae","Ukraine":"ua","Viêt Nam":"vn","Zimbabwe":"zw","Australie":"au","Bolivie":"bo","Chili":"cl","Colombie":"co","Costa Rica":"cr","Chypre":"cy","Tchéquie":"cz","Équateur":"ec","Ghana":"gh","Guatemala":"gt","Honduras":"hn","Inde":"in","Israël":"il","Kenya":"ke","Arabie saoudite":"sa","Nigeria":"ng","Irlande du Nord":"gb-nir","Paraguay":"py","Pérou":"pe","Afrique du Sud":"za","Russie":"ru","Salvador":"sv","Ouganda":"ug","Uruguay":"uy","Venezuela":"ve","Pays de Galles":"gb-wls","Zambie":"zm","Angleterre":"gb-eng","Écosse":"gb-sct","Espagne":"es","Allemagne":"de","Italie":"it","France":"fr","Pays-Bas":"nl","Belgique":"be","Portugal":"pt","Turquie":"tr","Grèce":"gr","Argentine":"ar","Autriche":"at","Brésil":"br","Chine":"cn","Danemark":"dk","Finlande":"fi","Irlande":"ie","Japon":"jp","Mexique":"mx","Norvège":"no","Pologne":"pl","Roumanie":"ro","Suède":"se","Suisse":"ch","États-Unis":"us","Europe":"eu"};
const imgTag=(u,c)=>u?`<img class="${c}" src="${esc(u)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">`:"";
const tlogo=(n,u)=>imgTag(u||LOGO[n],"tl");
const flagOf=lab=>{const c=FLAG[String(lab).split(" · ")[0]];return c?imgTag(`https://flagcdn.com/w40/${c}.png`,"flag"):""};
const parseD=s=>{const[d,m,y]=s.split("/").map(Number);return new Date(y,m-1,d)};
const dayLabel=s=>parseD(s).toLocaleDateString(LOC,{weekday:"long",day:"numeric",month:"long"});
const STRAT=Object.fromEntries(D.table.map(t=>[t.label,t]));
const BIG=STRAT["Gros favoris (proba marche >= 73 %)"];
const big=f=>!f.far&&Math.max(...f.market)>=.73;
const DCR=D.dc.sets.all.regle_avg;
const pickLabel=f=>[f.home,"Nul",f.away][f.market.indexOf(Math.max(...f.market))];
const devig2=(a,b)=>a&&b?(1/a)/(1/a+1/b):null;

const plain=s=>String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const tr2=(a,b)=>T(a,b);
const prio=f=>f.pri||(f.cup?1:f.top?2:0);
/* ---------- Matchs ---------- */
const S={q:"",league:"all",day:"",kind:"all",open:new Set(),mine:{},ticket:store.get("jc-ticket",null),stake:store.get("jc-stake",1000),period:"all"};
function chips(el,items,cur,fn){el.innerHTML=items.map(([v,l])=>`<button class="chip" type="button" data-v="${esc(v)}" aria-pressed="${v===cur}">${esc(l)}</button>`).join("");
  el.onclick=e=>{const b=e.target.closest("button");if(b)fn(b.dataset.v)}}
function barHTML(p){return `<div class="bar" role="img" aria-label="Domicile ${pct(p[0])}, nul ${pct(p[1])}, extérieur ${pct(p[2])}">${[["s1",0],["sx",1],["s2",2]].map(([c,i])=>`<i class="${c}" style="width:${p[i]*100}%"></i>`).join("")}</div>
  <div class="legend"><span><i class="dot s1"></i>1 ${pct(p[0])}</span><span><i class="dot sx"></i>X ${pct(p[1])}</span><span><i class="dot s2"></i>2 ${pct(p[2])}</span></div>`}
function verdict(f,i){const o=parseFloat(S.mine[f.key+i]);if(!o||o<=1)return"";const ev=f.market[i]*o-1,fair=1/f.market[i];
  let t=ev>=0?`<b class="pos">${nf(o)} dépasse le juste prix de ${nf(fair)}</b> : ${sgn(ev)} estimé.`:`<b class="neg">${nf(o)} est sous le juste prix de ${nf(fair)}</b> : ${sgn(ev)} estimé.`;
  if(ev>=0)t+=o>=4?" Attention : sur le passé, ce type d'écart sur les grosses cotes a perdu de l'argent.":" Un écart positif reste une estimation, pas une preuve.";
  return `${esc(ISSUES[i])} : ${t}`}
const formChips=s=>s?[...s].map(c=>`<i class="fm fm-${c}" title="${c==="W"?T("Victoire","Win"):c==="D"?T("Nul","Draw"):T("Défaite","Loss")}">${c==="W"?T("V","W"):c==="D"?T("N","D"):T("D","L")}</i>`).join(""):"";
function lineChart(series,labels,opt){
  /* petit graphique a lignes : series = [{name,cls,values}] ; meme echelle pour toutes */
  const W=360,H=150,M={l:38,r:10,t:10,b:24},all=series.flatMap(s=>s.values).filter(v=>v!=null);if(!all.length)return"";
  let lo=Math.min(...all),hi=Math.max(...all);if(hi-lo<.05){lo-=.05;hi+=.05}const pad=(hi-lo)*.1;lo-=pad;hi+=pad;
  const n=labels.length,x=i=>M.l+(n<2?0:i*(W-M.l-M.r)/(n-1)),y=v=>M.t+(hi-v)*(H-M.t-M.b)/(hi-lo);
  const ticks=[lo+pad,(lo+hi)/2,hi-pad];
  return `<svg viewBox="0 0 ${W} ${H}" class="lc" role="img" aria-label="${esc(opt.label)}">${ticks.map(t=>`<line x1="${M.l}" x2="${W-M.r}" y1="${y(t)}" y2="${y(t)}" class="lc-grid"/><text x="${M.l-5}" y="${y(t)+4}" text-anchor="end">${opt.fmt(t)}</text>`).join("")}
   <text x="${M.l}" y="${H-6}">${esc(labels[0])}</text><text x="${W-M.r}" y="${H-6}" text-anchor="end">${esc(labels[n-1])}</text>
   ${series.map(s=>`<polyline class="lc-l ${s.cls}" points="${s.values.map((v,i)=>v==null?"":`${x(i)},${y(v)}`).filter(Boolean).join(" ")}"/>${s.values.map((v,i)=>v==null?"":`<circle class="lc-d ${s.cls}" cx="${x(i)}" cy="${y(v)}" r="${i===n-1?3.5:2}"><title>${esc(s.name)} · ${esc(labels[i])} : ${opt.fmt(v)}</title></circle>`).join("")}`).join("")}</svg>`}
const histLabel=t=>t==="open"?T("Ouverture","Opening"):new Date(t).toLocaleString(LOC,{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
function oddsTrend(f){const h=f.hist;if(!h||h.length<2)return null;const a=h[0],b=h[h.length-1];return[1,2,3].map(k=>b[k]/a[k]-1)}
function oddsHistHTML(f){const h=f.hist;if(!f.odds)return"";
  if(!h||h.length<2)return `<p class="lead">${T("Évolution des cotes : un seul relevé pour l'instant. Les suivants s'ajouteront à chaque mise à jour.","Odds movement: only one reading so far. More are added at every update.")}</p>`;
  const N=[f.home,T("Nul","Draw"),f.away],tr=oddsTrend(f);
  const chart=lineChart([1,2,3].map((k,i)=>({name:N[i],cls:["s1","sx","s2"][i],values:h.map(r=>r[k])})),h.map(r=>histLabel(r[0])),{label:T("Évolution des cotes 1 X 2","1X2 odds movement"),fmt:v=>nf(v)});
  return `<h2>${T("Évolution des cotes","Odds movement")}</h2>${chart}
   <div class="scroll"><table class="stt"><thead><tr><th>${T("Issue","Outcome")}</th><th>${esc(histLabel(h[0][0]))}</th><th>${T("Actuelle","Current")}</th><th>${T("Variation","Change")}</th></tr></thead><tbody>
   ${[1,2,3].map((k,i)=>`<tr><td><i class="dot ${["s1","sx","s2"][i]}"></i> ${esc(N[i])}</td><td>${nf(h[0][k])}</td><td>${nf(h[h.length-1][k])}</td><td class="${tr[i]<-.005?"down":tr[i]>.005?"up":""}">${tr[i]<-.005?"▼":tr[i]>.005?"▲":"="} ${sgn(tr[i])}</td></tr>`).join("")}</tbody></table></div>
   <p class="lead">${T(`${h.length} relevés. Une cote qui baisse veut dire que le marché croit davantage à cette issue.`,`${h.length} readings. Falling odds mean the market believes more in that outcome.`)}</p>`}
function statsHTML(f){const st=f.stats;if(!st||(!st.h&&!st.a))return"";
  const full=[st.h,st.a].some(x=>x&&x.gp);
  const row=(name,x)=>`<tr><td>${tlogo(name)}${esc(name)}</td>${full?`<td>${x&&x.rank?`${x.rank}<small>/${x.n||"?"}</small>`:"–"}</td><td>${x&&x.pts!=null?x.pts:"–"}</td><td>${x&&x.gp?x.gp:"–"}</td><td>${x&&x.gf!=null?nf(x.gf,1)+" – "+nf(x.ga,1):"–"}</td>`:""}<td class="fmc">${x&&x.form?formChips(x.form):"–"}</td></tr>`;
  return `<h2>${T("Statistiques des équipes","Team statistics")}</h2><div class="scroll"><table class="stt"><thead><tr><th>${T("Équipe","Team")}</th>${full?`<th>${T("Rang","Rank")}</th><th>Pts</th><th>${T("J.","P.")}</th><th>${T("Buts pour – contre","Goals for – against")}</th>`:""}<th>${T("Forme","Form")}</th></tr></thead><tbody>${row(f.home,st.h)}${row(f.away,st.a)}</tbody></table></div><p class="lead">${full?T("Classement et buts par match de la saison en cours. ","Table position and goals per match this season. "):""}${T("Forme : 5 derniers matchs, le plus récent à droite.","Form: last 5 matches, most recent on the right.")}</p>`}
function detailHTML(f){
  const e0=window.LIVE&&window.LIVE.get(f.key),lv=e0&&e0.state==="in"&&typeof liveOddsHTML==="function"?e0:null;
  const pO=devig2(f.ao25,f.au25),inT=(S.ticket||[]).filter(l=>l.key===f.key).map(l=>l.i);
  const rows=ISSUES.map((n,i)=>`<tr><td>${n==="1"?esc(f.home):n==="2"?esc(f.away):"Nul"}</td><td>${pct(f.market[i])}</td><td>${nf(1/f.market[i])}</td>${!f.odds?"":`<td>${nf(f.odds[i])}</td><td>${nf(f.max[i])}</td>`}
  ${!f.odds?"":`<td><button class="ghost" type="button" data-add="${f.key}" data-i="${i}">${inT.includes(i)?"Retirer":"Au combiné"}</button></td>`}</tr>`).join("");
  return `${statsHTML(f)}${lv?`<h2>${T("Probabilités en direct","Live probabilities")}</h2>${barHTML(liveProbs(lv)||f.market)}${liveOddsHTML(lv)}${liveHistHTML(lv)}<h2>${T("Avant le match","Before the match")}</h2>`:""}${barHTML(f.market)}${f.dk?`<p class="note">${T("Cote DraftKings en ce moment","DraftKings odds right now")} : <b>${f.dk.map(v=>nf(v)).join(" · ")}</b></p>`:""}${oddsHistHTML(f)}${f.sure?`<p class="note">Pari le plus sûr : <b>${esc(f.sure.label)}</b>, ${pct(f.sure.p)}, ${f.sure.odds?"cote "+nf(f.sure.odds):"cote équivalente "+nf(1/f.sure.p)}.</p>`:""}${f.lg==="E_club.friendly"?`<p class="warnbox">${T("Match amical : les équipes sont souvent remaniées, la prévision est peu fiable.","Friendly: line-ups are often rotated, so this forecast is weak.")}</p>`:f.moy?`<p class="warnbox">${T("Aucune cote trouvée pour ce match : probabilités tirées des buts marqués et encaissés cette saison. Méthode testée sur 1 699 matchs de 8 petits championnats en 2024 : le favori annoncé à 45 % en moyenne a gagné 44 fois sur 100.","No odds found for this match: probabilities come from goals scored and conceded this season. Tested on 1,699 matches in 8 smaller leagues in 2024: the favourite, given 45% on average, won 44 times out of 100.")}</p>`:f.club?`<p class="warnbox">${T(`Pas encore de cote pour ce match : probabilités tirées de la force des deux clubs, estimée sur leurs résultats des 24 derniers mois. Méthode testée sur ${D.club_test?D.club_test.n.toLocaleString(LOC):"?"} matchs de coupe : favori donné à ${D.club_test?pct(D.club_test.announced):"?"} en moyenne, gagnant dans ${D.club_test?pct(D.club_test.hit):"?"} des cas. Le pronostic compté dans nos résultats sera fixé quand les cotes sortiront.`,`No odds yet: probabilities come from both clubs' strength, estimated from their results over the last 24 months. Method tested on ${D.club_test?D.club_test.n.toLocaleString(LOC):"?"} cup matches: favourite given ${D.club_test?pct(D.club_test.announced):"?"} on average, won ${D.club_test?pct(D.club_test.hit):"?"} of the time. The prediction counted in our results is set once odds are published.`)}</p>`:""}${f.cup?`<p class="note">${T("Match de coupe : le pronostic porte sur les 90 minutes, sans prolongation ni tirs au but.","Cup match: the prediction covers 90 minutes, excluding extra time and penalties.")}</p>`:""}${f.est&&!f.club?`<p class="warnbox">Prévision tirée du classement actuel (buts marqués et encaissés), sans cote du marché. Méthode simple, non testée, qui ne compte pas dans nos résultats.</p>`:""}${f.uefa&&f.odds?`<p class="note">Coupe d'Europe : probabilités tirées des cotes DraftKings relayées par ESPN, marge retirée${f.ou?`, et de la ligne de buts à ${String(f.ou[0]).replace(".",",")}`:""}. Ces pronostics comptent dans nos résultats.</p>`:""}${f.intl?`<p class="warnbox">Sélections nationales : probabilités tirées du classement Elo (${f.elo[0]} contre ${f.elo[1]}), sans cote du marché. Méthode testée sur ${D.intl_test?D.intl_test.n.toLocaleString(LOC):"?"} matchs récents, plus précise que le hasard, non comparée aux cotes.</p>`:f.far&&!f.est?'<p class="warnbox">Prévision Dixon-Coles seule, sans cote du marché, donc moins précise. La date peut changer, et elle ne compte pas dans nos résultats.</p>':""}
  <div class="scroll"><table><thead><tr><th>Issue</th><th>Proba</th><th>Cote équivalente</th>${!f.odds?"":"<th>Moyenne</th><th>Meilleure</th>"}${!f.odds?"":"<th></th>"}</tr></thead><tbody>${rows}</tbody></table></div>
  
  <p class="verdict" id="v-${f.key}" role="status">${[0,1,2].map(i=>verdict(f,i)).filter(Boolean).join("<br>")}</p>
  <div class="second">
    ${pO?`<div class="kv"><b>${pct(pO)}</b><small>Plus de 2,5 buts (marché)</small></div>`:`<div class="kv"><b>${pct(f.o25)}</b><small>Plus de 2,5 buts (Dixon-Coles)</small></div>`}
    <div class="kv"><b>${pct(f.btts)}</b><small>Les deux marquent (Dixon-Coles)</small></div>
    <div class="kv"><b>${nf(f.xg[0],1)} – ${nf(f.xg[1],1)}</b><small>Buts attendus (Dixon-Coles)</small></div>
    <div class="kv"><b>${esc(f.score)}</b><small>Score le plus probable (Dixon-Coles)</small></div>
    ${f.far?"":`<div class="kv"><b>${f.model.map(x=>pct(x)).join(" · ")}</b><small>Deuxième avis 1 X 2 (Dixon-Coles, moins précis que le marché)</small></div>`}
  </div>
  ${f.thin?'<p class="note">Trop peu de matchs joués par une équipe : probabilités Dixon-Coles fragiles, pas de signal.</p>':""}
  <h2>Tous les types de paris</h2>
  <p class="lead">${f.club?T("Calculé avec la force des clubs.","Computed from club strength."):f.moy?T("Calculé avec les moyennes de buts de la saison.","Computed from season goal averages."):f.est?"Calculé avec le classement actuel.":f.intl?"Calculé avec le classement Elo.":f.far?"Calculé avec Dixon-Coles.":"Calculé à partir des cotes du match."} Colonnes : probabilité, puis cote équivalente à cette probabilité.${f.cc&&(f.cc[0]||f.cc[1])?" Corners et cartons : moyennes récentes des équipes, estimation simple non testée.":""}</p>
  ${marketsHTML(f)}
  ${big(f)&&f.top?`<p class="note">Gros favori : ${BIG.all.wins} gagnés sur ${BIG.all.n} sur l'historique, soit ${sgn(BIG.all.roi)} de rendement (fourchette ${sgn(BIG.all.lo)} à ${sgn(BIG.all.hi)}). Ce n'est pas prouvé.</p>`:""}`}
function dayChip(d,i){const t=parseD(d),now=new Date();now.setHours(0,0,0,0);const n=Math.round((t-now)/864e5);
  return n===0?"Aujourd'hui":n===1?"Demain":t.toLocaleDateString(LOC,{weekday:"short",day:"numeric",month:"short"})}
function plainRow(f,multi){const ev=typeof V!=="undefined"&&(f.espn||f.af)?V.events.get(f.espn||"af"+f.af):null,st=ev?ev.state:f.st,on=st==="in"||st==="post",a=ev?[ev.hg,ev.ag]:[f.hs,f.as_];
  const vieux=!ev&&Date.now()-new Date(f.ko)>9e6,lu=!ev&&(st==="in"||st==="pre"&&new Date(f.ko)<Date.now())?(st==="in"?T("score relevé à ","score as of ")+new Date(D.generated).toLocaleTimeString(LOC,{hour:"2-digit",minute:"2-digit"}):T("score en attente","score pending")):"";
  const tm=ev&&on?clockLabel(ev):st==="post"?"Fin":st==="off"?"Reporté":st==="in"?(vieux?T("À confirmer","Pending"):T("En cours","Live")):f.tbc?T("À fixer","TBC"):new Date(f.ko).toLocaleTimeString(LOC,{hour:"2-digit",minute:"2-digit"});
  return `<article class="match"><div class="mhead mplain"><span class="time${st==="in"&&!vieux?" now":""}">${multi&&!on?`<small class="dt">${esc(new Date(f.ko).toLocaleDateString(LOC,{day:"numeric",month:"short"}))}</small>`:""}${esc(tm)}</span>
   <span class="teams"><span>${tlogo(f.home,f.logos&&f.logos[0])}${esc(f.home)}</span><span>${tlogo(f.away,f.logos&&f.logos[1])}${esc(f.away)}</span></span>
   ${on&&a[0]!=null?`<span class="scoreb"><b>${a[0]}</b><b>${a[1]}</b></span>`:""}<span class="pred"><small>Pas de pronostic</small>${lu?`<small>${esc(lu)}</small>`:""}</span></div></article>`}
function renderMatches(){
  const have=[...new Set(ALL.map(f=>f.date))].sort((a,b)=>parseD(a)-parseD(b)),days=[];
  if(have.length){const t0=new Date();t0.setHours(0,0,0,0);const end=parseD(have[have.length-1]);for(let t=new Date(Math.min(t0,parseD(have[0])));t<=end;t.setDate(t.getDate()+1)){if(t<t0)continue;days.push(String(t.getDate()).padStart(2,"0")+"/"+String(t.getMonth()+1).padStart(2,"0")+"/"+t.getFullYear())}}
  if(!days.includes(S.day))S.day=days.find(d=>have.includes(d))||days[0]||"";
  const multi=!!S.q||S.kind==="cup",q=plain(S.q),nowT=Date.now()-3*36e5;
  const onDay=f=>S.q?plain(f.home+" "+f.away+" "+LG[f.lg]).includes(q):S.kind==="cup"?!!f.cup&&new Date(f.ko).getTime()>nowT:f.date===S.day,kindOk=f=>S.kind==="all"||S.kind==="cup"||(!f.market?false:S.kind==="big"?big(f):S.kind==="sig"?!!f.signal:S.kind==="sure"?!!(f.sure&&f.sure.p>=.7):f.far&&!f.intl&&!f.est);
  const one=new Map();ALL.forEach(f=>{if(!one.has(f.lg))one.set(f.lg,f)});
  const lgs=[...one.keys()].sort((a,b)=>{const x=one.get(a),y=one.get(b);return prio(y)-prio(x)||LG[a].localeCompare(LG[b],"fr")});
  const count=l=>ALL.filter(f=>f.lg===l&&onDay(f)&&kindOk(f)).length;
  chips($("f-day"),days.map(d=>[d,dayChip(d)]),multi?"":S.day,v=>{S.day=v;S.q="";$("f-q").value="";if(S.kind==="cup")S.kind="all";S.league="all";renderMatches()});
  $("f-day").querySelectorAll(".chip").forEach(b=>{const n=ALL.filter(f=>f.date===b.dataset.v).length;b.insertAdjacentHTML("beforeend",`<small>${n}</small>`);if(!n)b.classList.add("empty")});
  chips($("f-league"),[["all","Tous les championnats"],...lgs.filter(l=>l===S.league||count(l)>0).map(l=>[l,LG[l]])],S.league,v=>{S.league=v;renderMatches()});
  chips($("f-kind"),[["all","Tous"],["cup",T("Coupes","Cups")],["sure","Plus sûrs"],["big","Gros favoris"],["far","Prévisions"]],S.kind,v=>{S.kind=v;S.league="all";renderMatches()});
  {const n=ALL.filter(f=>f.cup&&new Date(f.ko).getTime()>nowT).length,b=$("f-kind").querySelector('[data-v="cup"]');if(b)b.insertAdjacentHTML("beforeend",`<small>${n}</small>`)}
  $("f-league").querySelectorAll(".chip").forEach(b=>{if(b.dataset.v!=="all")b.insertAdjacentHTML("afterbegin",flagOf(LG[b.dataset.v]));const v=b.dataset.v,n=v==="all"?ALL.filter(f=>onDay(f)&&kindOk(f)).length:count(v);b.insertAdjacentHTML("beforeend",`<small>${n}</small>`)});
  const L=ALL.filter(f=>onDay(f)&&kindOk(f)&&(S.league==="all"||f.lg===S.league));
  const order=[...lgs],G=new Map();L.sort((a,b)=>order.indexOf(a.lg)-order.indexOf(b.lg)||a.ko.localeCompare(b.ko)).forEach(f=>{if(!G.has(f.lg))G.set(f.lg,[]);G.get(f.lg).push(f)});
  let h=multi?`<p class="note" style="margin:8px">${S.q?T("Recherche sur tous les jours à venir.","Searching all upcoming days."):T("Toutes les coupes des 45 prochains jours. Choisissez un jour pour revenir au programme.","All cups in the next 45 days. Pick a day to go back to the schedule.")}</p>`:"";
  if(S.kind==="sure"){G.clear();if(L.length)G.set("__sure",[...L].sort((a,b)=>b.sure.p-a.sure.p))}
  h+=S.kind==="sure"&&L.length?'<p class="note" style="margin:8px">Les paris les plus probables du jour, tous types confondus. Une forte probabilité va avec une cote faible : ce n\'est pas forcément un bon pari.</p>':"";
  let gi=0;
  for(const[lg,ms]of G){if(gi&&gi%3===0&&typeof adSlot==="function")h+=adSlot("feed");gi++;h+=`<div class="group"><span>${lg==="__sure"?"Les plus sûrs":flagOf(LG[lg])+esc(LG[lg])}</span><small>${ms.length}</small></div>`;
    for(const f of ms){if(!f.market){h+=plainRow(f,multi);continue}const open=S.open.has(f.key),ev=window.LIVE&&window.LIVE.get(f.key),on=ev&&ev.state!=="pre",late=!on&&f.af&&new Date(f.ko)<Date.now(),tri=f.odds&&!on?oddsTrend(f):null;
      const lp=ev&&ev.state==="in"&&typeof liveProbs==="function"?liveProbs(ev):null,pm=lp||f.market,m=Math.max(...pm),i=pm.indexOf(m);
      const tm=on?clockLabel(ev):f.tbc?T("À fixer","TBC"):f.far&&!f.intl&&!f.est?"Prév.":new Date(f.ko).toLocaleTimeString(LOC,{hour:"2-digit",minute:"2-digit"});
      const su=f.sure;
      h+=`<article class="match${on?" live":""}"><button class="mhead" type="button" data-open="${f.key}" aria-expanded="${open}">
        <span class="time${ev&&ev.state==="in"?" now":""}">${multi&&!on?`<small class="dt">${esc(new Date(f.ko).toLocaleDateString(LOC,{day:"numeric",month:"short"}))}</small>`:""}${esc(tm)}</span>
        <span class="teams"><span>${tlogo(f.home)}${esc(f.home)}</span><span>${tlogo(f.away)}${esc(f.away)}</span><span class="bar" aria-hidden="true">${[["s1",0],["sx",1],["s2",2]].map(([c,k])=>`<i class="${c}" style="width:${pm[k]*100}%"></i>`).join("")}</span></span>
        ${on?`<span class="scoreb"><b>${ev.hg}</b><b>${ev.ag}</b></span>`:f.odds?`<span class="odds">${f.odds.map((o,k)=>{const t=oddsTrend(f),m=t&&Math.abs(t[k])>=.03?(t[k]<0?'<i class="mv down" aria-label="en baisse">▼</i>':'<i class="mv up" aria-label="en hausse">▲</i>'):"";return `<span class="${k===i?"best":""}">${nf(o)}${m}</span>`}).join("")}</span>`:""}
        <span class="pred"><b>${esc([f.home,"Nul",f.away][i])}</b><small>${pct(m)}${lp?" en direct"+(ev.od?" · "+nf(ev.od.o[i]):""):ev&&ev.state==="post"?" avant match":f.odds?` · ${nf(f.odds[i])}${tri&&Math.abs(tri[i])>=.01?tri[i]<0?' <i class="mv down">▼</i>':' <i class="mv up">▲</i>':""}`:""}</small>${late?`<small>${T("score en attente","score pending")}</small>`:""}<span class="tags">${big(f)?'<span class="tag">Favori</span>':""}</span></span>
        ${su&&!on?`<span class="surec" data-pre="${T("Plus sûr :","Safest:")}"><b>${esc(su.label)}</b><small>${pct(su.p)} · ${su.odds?nf(su.odds):"≈ "+nf(1/su.p)}</small></span>`:""}</button>
        ${open?`<div class="detail">${detailHTML(f)}</div>`:""}</article>`}}
  $("m-list").innerHTML=h||'<p class="lead" style="padding:12px">Aucun match pour ce filtre.</p>';
}
$("m-list").addEventListener("click",e=>{
  const o=e.target.closest("[data-open]"),a=e.target.closest("[data-add]");
  if(o){const k=o.dataset.open;S.open.has(k)?S.open.delete(k):S.open.add(k);renderMatches();return}
  if(a){toggleLeg(a.dataset.add,+a.dataset.i);renderMatches();return}
  const m=e.target.closest("[data-mk]");if(m)addMarket(m.dataset.mk,m.dataset.l,+m.dataset.p)
});
$("f-q").addEventListener("input",e=>{S.q=e.target.value.trim().length>1?e.target.value.trim():"";S.league="all";renderMatches()});
$("m-list").addEventListener("input",e=>{const m=e.target.dataset.mine;if(!m)return;const i=+e.target.dataset.i,f=byKey[m];S.mine[m+i]=e.target.value;
  const leg=(S.ticket||[]).find(l=>l.key===m&&l.i===i);if(leg&&parseFloat(e.target.value)>1){leg.o=parseFloat(e.target.value);saveTicket()}
  $("v-"+m).innerHTML=[0,1,2].map(j=>verdict(f,j)).filter(Boolean).join("<br>")});

/* ---------- Ticket ---------- */
let example=false;
function saveTicket(){if(!example)store.set("jc-ticket",S.ticket);renderTicket()}
function seedTicket(){if(S.ticket&&S.ticket.length)return;example=true;
  S.ticket=D.fixtures.filter(big).sort((a,b)=>Math.max(...b.market)-Math.max(...a.market)).slice(0,4).map(f=>{const i=f.market.indexOf(Math.max(...f.market));return{key:f.key,i,o:f.odds[i]}})}
function toggleLeg(k,i){if(example){S.ticket=[];example=false}S.ticket=S.ticket||[];
  const ex=S.ticket.findIndex(l=>l.key===k);const same=ex>=0&&S.ticket[ex].i===i;if(ex>=0)S.ticket.splice(ex,1);
  if(!same){const m=parseFloat(S.mine[k+i]);S.ticket.push({key:k,i,o:m>1?m:byKey[k].odds[i]})}saveTicket()}
const legP=l=>l.p!=null?l.p:byKey[l.key].market[l.i],legName=l=>l.m||ISSUES[l.i];
function addMarket(k,label,p){if(example){S.ticket=[];example=false}S.ticket=S.ticket||[];const ex=S.ticket.findIndex(l=>l.key===k);if(ex>=0)S.ticket.splice(ex,1);S.ticket.push({key:k,m:label,p,o:+(1/p).toFixed(2)});saveTicket();location.hash="ticket"}
function ticketCalc(){const L=(S.ticket||[]).filter(l=>byKey[l.key]);let p=1,o=1;for(const l of L){p*=legP(l);o*=l.o}return{L,p,o,ev:p*o-1}}
function renderTicket(){
  const{L,p,o,ev}=ticketCalc();
  const ex=$("t-example");ex.hidden=!example;if(example)ex.textContent="Exemple : les plus gros favoris de ces matchs, aux cotes moyennes. Ajoutez une sélection depuis Matchs pour commencer votre combiné.";
  $("t-legs").innerHTML=L.length?L.map((l,n)=>{const f=byKey[l.key],q=legP(l);return `<div class="leg"><div><b>${esc(f.home)} – ${esc(f.away)}</b><small>${esc(legName(l))} · ${pct(q)} · cote équivalente ${nf(1/q)}${l.est?" · cote estimée":""}</small></div>
    <input class="mini" id="tl-${l.key}" data-leg="${n}" type="number" min="1.01" step="0.01" inputmode="decimal" aria-label="Cote" value="${l.o}">
    <button class="ghost" type="button" data-del="${n}">Retirer</button></div>`}).join(""):'<p class="lead">Combiné vide. Ouvrez un match dans Matchs, puis choisissez « Au combiné ».</p>';
  const stake=parseFloat($("t-stake").value)||0;
  $("t-figs").innerHTML=L.length?`
   <div class="fig"><b>${nf(o)}</b><span>Cote totale</span></div>
   <div class="fig"><b>${pct(p,1)}</b><span>Chance que tout passe, soit ${nf(p*100,0)} combinés sur 100</span></div>
   <div class="fig"><b>${pct(1/o,1)}</b><span>Chance nécessaire pour être à l'équilibre</span></div>`:"";
}
$("t-stake").value=S.stake;
$("t-stake").addEventListener("input",()=>{store.set("jc-stake",parseFloat($("t-stake").value)||0);renderTicket()});
$("t-legs").addEventListener("input",e=>{const n=e.target.dataset.leg;if(n==null)return;const v=parseFloat(e.target.value);if(v>1){S.ticket[+n].o=v;if(!example)store.set("jc-ticket",S.ticket);
  const pos=e.target.id,val=e.target.value;renderTicket();const el=$(pos);if(el){el.value=val;el.focus()}}});
$("t-legs").addEventListener("click",e=>{const b=e.target.closest("[data-del]");if(!b)return;if(example)example=false;S.ticket.splice(+b.dataset.del,1);saveTicket();renderMatches()});

/* ---------- Generateur de ticket ---------- */
const genTypes=()=>[...document.querySelectorAll("#g-types [data-gt]")].filter(b=>b.getAttribute("aria-pressed")==="true").map(b=>b.dataset.gt);
$("g-types").addEventListener("click",e=>{const b=e.target.closest("[data-gt]");if(!b)return;const v=b.dataset.gt;const all=[...document.querySelectorAll("#g-types [data-gt]")].filter(x=>!x.dataset.gt.startsWith("__"));if(v==="__all")all.forEach(x=>x.setAttribute("aria-pressed","true"));else if(v==="__none")all.forEach(x=>x.setAttribute("aria-pressed","false"));else b.setAttribute("aria-pressed",b.getAttribute("aria-pressed")==="true"?"false":"true")});
let genUsed=new Set();
const SURE_GROUP={"1":"Résultat","X":"Résultat","2":"Résultat","1X":"Double chance","X2":"Double chance","12":"Double chance","O1.5":"Total de buts","O2.5":"Total de buts","U2.5":"Total de buts","U3.5":"Total de buts","BTTS":"Les deux équipes marquent","NOBTTS":"Les deux équipes marquent","HS":"Buts par équipe","AS":"Buts par équipe"};
function genSync(){const auto=$("g-tmode").value==="auto";$("g-target").hidden=auto;const t=$("g-types").closest(".field");if(t)t.style.opacity=$("g-pool").value==="big"?.45:1}
$("g-tmode").addEventListener("change",genSync);$("g-pool").addEventListener("change",genSync);
function genCands(period,types,scope,pool,legMin=0){
  const t0=new Date();t0.setHours(0,0,0,0);const now=Date.now(),cands=[];
  for(const f of D.fixtures){const ko=new Date(f.ko).getTime();if(ko<now+6e5||(ko-t0)/864e5>=period+1)continue;
    if(scope==="top"&&!f.top)continue;if(scope==="clubs"&&f.intl)continue;if(scope==="cups"&&!f.cup)continue;if(genUsed.has(f.key)||!f.lam)continue;
    const rows=[];
    if(pool==="big"){if(big(f)){const i=f.market.indexOf(Math.max(...f.market));if(f.market[i]>=legMin)rows.push({f,label:"Résultat : "+[f.home,"Nul",f.away][i],p:f.market[i],o:f.odds[i],est:false})}}
    else if(pool==="sure"){const u=f.sure;if(u&&u.p>=legMin&&(!types.length||types.includes(SURE_GROUP[u.code]))){const o=u.odds||Math.max(1.01,(1/u.p)*.93);if(o>=1.04)rows.push({f,label:"Plus sûr : "+u.label,p:u.p,o,est:!u.odds})}}
    else for(const g of allMarkets(f))if(types.includes(g.t))g.rows.forEach(([l,p],k)=>{if(p<Math.max(.3,legMin)||p>.96)return;
      let o=null;if(g.t==="Résultat"&&f.odds)o=f.odds[k];if(g.t==="Total de buts"&&f.ao25&&/2,5/.test(l))o=/^Plus/.test(l)?f.ao25:f.au25;
      const est=!o;if(est)o=Math.max(1.01,(1/p)*.93);if(o<1.04)return;rows.push({f,label:g.t+" : "+l,p,o,est})});
    if(rows.length)cands.push(rows)}
  return cands}
function genTop(cands,n,q){const per=[];
  for(const rows of cands){let b=null;for(const r of rows)if(r.o>=q&&(!b||r.p+(r.est?0:.01)>b.p+(b.est?0:.01)))b=r;if(b)per.push(b)}
  per.sort((x,y)=>y.p-x.p);const legs=[],perLg={};
  for(const c of per){if(legs.length>=n)break;if((perLg[c.f.lg]||0)>=2)continue;legs.push(c);perLg[c.f.lg]=(perLg[c.f.lg]||0)+1}
  return legs}
const genStat=legs=>({legs,odds:legs.reduce((m,c)=>m*c.o,1),prob:legs.reduce((m,c)=>m*c.p,1)});
function genTicket(again){
  const tAuto=$("g-tmode").value==="auto",nAuto=$("g-max").value==="auto",pool=$("g-pool").value;
  const pv=$("g-prob").value,legMin=pv.startsWith("leg:")?+pv.slice(4):0,tkMin=pv.startsWith("tk:")?+pv.slice(3):0;
  const target=tAuto?null:parseFloat(String($("g-target").value).replace(",",".")),period=+$("g-period").value,types=genTypes(),max=nAuto?null:+$("g-max").value,scope=$("g-scope").value;
  if(!tAuto&&!(target>=1.05&&target<=100000)){$("g-msg").textContent="Entrez une cote visée entre 1,05 et 100 000, par exemple 2,5.";return}
  if(pool==="all"&&!types.length){$("g-msg").textContent="Cochez au moins un type de pari.";return}
  if(!again)genUsed=new Set();
  const cands=genCands(period,types,scope,pool,legMin);
  let plan=null,how="";
  if(!tAuto&&!nAuto){
    for(let n=max;n>=Math.min(2,max)&&!plan;n--){const st=genStat(genTop(cands,n,Math.pow(target,1/n)));if(st.legs.length<n||st.odds<target*.97)continue;if(!plan||st.prob>plan.prob)plan=st}
  }else if(!tAuto&&nAuto){
    for(let n=2;n<=30;n++){const st=genStat(genTop(cands,n,Math.pow(target,1/n)));if(st.legs.length<n||st.odds<target*.97)continue;if(!plan||st.prob>plan.prob)plan=st}
    if(plan)how=`Nombre automatique : ${plan.legs.length} sélections, le nombre qui donne la meilleure chance pour cette cote. `;
  }else if(tAuto&&!nAuto){
    const st=genStat(genTop(cands,max,1.12));if(st.legs.length)plan=st;
    if(plan)how=`Cote automatique : ${nf(plan.odds)}, avec les ${plan.legs.length} paris les plus probables. `;
  }else{
    const ranked=genTop(cands,12,1.12),legs=[];let pr=1;
    const floor=tkMin||.4;
    for(const c of ranked){if(legs.length>=(tkMin?30:5))break;if(legs.length>=2&&pr*c.p<floor)break;legs.push(c);pr*=c.p}
    if(legs.length)plan=genStat(legs);
    if(plan)how=`Combiné automatique : les paris les plus probables, ajoutés tant que la chance de tout gagner reste au-dessus de ${pct(tkMin||.4)}${tkMin?"":" (5 au plus)"}. Cote obtenue : ${nf(plan.odds)}. `;
  }
  const legs=plan?plan.legs:[],odds=plan?plan.odds:0;
  const probNote=plan&&tkMin&&plan.prob<tkMin?`Attention : la chance du combiné, ${pct(plan.prob,1)}, reste sous les ${pct(tkMin)} demandés. Baissez la cote visée ou le nombre de sélections. `:"";
  const legNote=legMin?`Chaque sélection a au moins ${pct(legMin)} de chances. `:"";
  if(!legs.length){$("g-msg").textContent=!cands.length?(pool==="big"?"Aucun gros favori disponible avec ces critères. Élargissez la période ou la liste des compétitions.":"Aucun pari ne répond à ces critères. Élargissez la période ou la liste des compétitions."):pool!=="all"||legMin?`${legMin?`Avec ${pct(legMin)} minimum par sélection, l`:"L"}es ${pool==="big"?"gros favoris":pool==="sure"?"paris les plus sûrs":"paris retenus"} ont de petites cotes : ${cands.length} disponibles ne suffisent pas pour atteindre cette cote${nAuto?"":" avec ce nombre de sélections"}. Baissez la cote visée ou choisissez « Automatique ».`:"Impossible d'atteindre cette cote avec ces critères. Baissez la cote visée, ajoutez des sélections ou élargissez la période.";return}
  legs.forEach(c=>genUsed.add(c.f.key));
  S.ticket=legs.map(c=>({key:c.f.key,m:c.label,p:c.p,o:+c.o.toFixed(2),est:c.est}));example=false;saveTicket();renderMatches();
  const{p,o}=ticketCalc(),ne=legs.filter(c=>c.est).length;
  $("g-msg").innerHTML=`${probNote}${legNote}${how}${!nAuto&&!tAuto&&legs.length<max?`Seulement ${legs.length} sélections possibles pour cette cote. `:""}${!tAuto&&odds>target*1.5?"La cote dépasse nettement la cote visée : les paris de ces types ont des cotes trop élevées pour autant de sélections. ":""}${legs.length>1?`${legs.length} sélections sur ${legs.length} matchs différents`:"1 sélection"}, cote ${nf(o)}, <b>${pct(p,1)}</b> de chances que tout passe.${ne?` ${ne} cote${ne>1?"s":""} estimée${ne>1?"s":""} à partir de la probabilité.`:""}`;
}
genSync();
$("g-run").addEventListener("click",()=>genTicket(false));
$("g-again").addEventListener("click",()=>genTicket(true));

/* ---------- Preuves ---------- */
function renderProof(){
  const T=D.dc.sets.test;
  $("p-lead").textContent=`${D.dc.n.toLocaleString(LOC)} matchs rejoués avec Dixon-Coles, sans information postérieure au coup d'envoi. Son meilleur poids face au marché est de ${pct(D.dc.weight)} : les cotes moyennes restent la référence la plus précise.`;
  $("p-figs").innerHTML=`
   <div class="fig"><b>${D.dc.n.toLocaleString(LOC)}</b><span>Matchs testés, ${T.n} pour la saison ${D.test_label}</span></div>
   <div class="fig"><b>${nf(T.ll_market,3)}</b><span>Erreur du marché en ${D.test_label} (plus bas = mieux)</span></div>
   <div class="fig"><b>${nf(T.ll_dc,3)}</b><span>Erreur de Dixon-Coles sur la même saison</span></div>`;
  chips($("f-period"),[["all","Depuis "+D.first_eval],["test","Saison "+D.test_label]],S.period,v=>{S.period=v;renderProof()});
  const lo=-.8,hi=.3,x=v=>Math.max(0,Math.min(100,(v-lo)/(hi-lo)*100));
  const NAMES={"Toujours le favori":"Toujours parier le favori","Gros favoris (proba marche >= 73 %)":"Gros favoris (probabilité de 73 % ou plus)","Modele seul, avantage >= 5 %":"Écart du modèle de 5 % ou plus","Modele seul, avantage >= 10 %":"Écart du modèle de 10 % ou plus","Meilleure cote, avantage >= 2 %":"Meilleure cote, 2 % au-dessus du juste prix","Meilleure cote, avantage >= 4 %":"Meilleure cote, 4 % au-dessus du juste prix"};
  const DS=D.dc.sets[S.period];
  const DC=[["Dixon-Coles, écart de 5 à 20 %, cotes Bet365",DS.regle_b365],["Dixon-Coles, même règle, mises Kelly/4",DS.regle_b365_kelly],["Dixon-Coles, écart de 5 à 20 %, cotes moyennes",DS.regle_avg],["Dixon-Coles, 1 X 2 seul",DS["1x2_avg"]],["Dixon-Coles, écart de 10 à 20 %",DS.edge10_avg]];
  const R=[...D.table.filter(t=>t[S.period].n>0&&!t.label.startsWith("Modele")).map(t=>({l:NAMES[t.label]||t.label,...t[S.period]})),...DC.map(([l,r])=>({l,...r}))].sort((a,b)=>b.roi-a.roi);
  $("p-ranges").innerHTML=R.map(r=>`<div class="range" title="${r.n} paris, ${r.wins} gagnés, cote moyenne ${nf(r.avg_odds)}">
    <div class="rhead"><span>${esc(r.l)}</span><b class="${r.lo>0?"pos":r.hi<0?"neg":""}">${sgn(r.roi)}</b></div>
    <div class="track"><span class="zero" style="left:${x(0)}%"></span><span class="ci" style="left:${x(r.lo)}%;width:${x(r.hi)-x(r.lo)}%"></span><span class="pt" style="left:${x(r.roi)}%"></span></div>
    <div class="meta">${r.n} paris · ${pct(r.hit)} gagnés · cote moyenne ${nf(r.avg_odds)} · fourchette ${sgn(r.lo,0)} à ${sgn(r.hi,0)}</div></div>`).join("")+
   `<div class="axis-wrap" aria-hidden="true">${[-.8,-.4,0,.3].map(v=>`<span style="left:${x(v)}%">${v>0?"+":v<0?"−":""}${Math.abs(v*100)} %</span>`).join("")}</div>`;
  const W=360,H=300,M={l:34,r:12,t:10,b:30},sx=v=>M.l+v*(W-M.l-M.r),sy=v=>H-M.b-v*(H-M.t-M.b);
  const ticks=[0,.25,.5,.75,1];
  $("p-calib").innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Probabilité annoncée contre fréquence observée" style="width:100%;max-width:440px;display:block;margin:auto">
   ${ticks.map(t=>`<line x1="${M.l}" x2="${W-M.r}" y1="${sy(t)}" y2="${sy(t)}" stroke="var(--line)"/><text x="${M.l-6}" y="${sy(t)+4}" text-anchor="end">${t*100}</text><text x="${sx(t)}" y="${H-M.b+16}" text-anchor="middle">${t*100}</text>`).join("")}
   <line x1="${sx(0)}" y1="${sy(0)}" x2="${sx(1)}" y2="${sy(1)}" stroke="var(--muted)" stroke-dasharray="4 4"/>
   ${D.calib.map(c=>`<circle cx="${sx(c.pred)}" cy="${sy(c.obs)}" r="${5}" fill="var(--c1)" stroke="var(--panel)" stroke-width="2"><title>Annoncé ${pct(c.pred,1)}, observé ${pct(c.obs,1)}, ${c.n} issues</title></circle>`).join("")}
   <text x="${(M.l+W-M.r)/2}" y="${H-2}" text-anchor="middle">Probabilité annoncée (%)</text></svg>`;
  $("p-calib-table").innerHTML=`<table><thead><tr><th>Tranche</th><th>Annoncé</th><th>Observé</th><th>Issues</th></tr></thead><tbody>${D.calib.map(c=>`<tr><td>${c.lo*100} à ${c.hi*100} %</td><td>${pct(c.pred,1)}</td><td>${pct(c.obs,1)}</td><td>${c.n}</td></tr>`).join("")}</tbody></table>`;
  $("p-method").innerHTML=[
   "Les probabilités affichées viennent des cotes moyennes de plusieurs bookmakers, une fois leur marge retirée proportionnellement. Les prévisions lointaines, sans cote, viennent de Dixon-Coles seul et ne sont pas enregistrées dans nos résultats.",
   "Tous les types de paris sont calculés avec les buts attendus déduits des cotes du match. Seul le résultat 1 X 2 a été testé. Les pronostics en direct utilisent le score, le temps restant et les cartons rouges. Ils ne sont pas testés et ne comptent pas dans nos résultats.",
   "Les signaux Dixon-Coles ne sont plus affichés : sur nos 401 premiers signaux publics, ils ont réussi 34 % au lieu des 46 % annoncés, pour un rendement de −23 %. Ils restent visibles ci-dessus à titre d'historique.",
   `Les paris les plus sûrs sont corrigés par type de pari quand nos résultats réels montrent un écart sur au moins 50 matchs${D.code_calib&&Object.keys(D.code_calib).length?` (${Object.entries(D.code_calib).filter(([c,v])=>Math.abs(v.factor-1)>.01).map(([c,v])=>`${c} : ${pct(v.observed,1)} réussis pour ${pct(v.announced,1)} annoncés`).join(", ")})`:""}.`,
   "Les tests historiques ci-dessus portent sur les cinq grands championnats européens. Les autres championnats affichés n'ont pas été testés.",
   "Sélections nationales (Ligue des nations, qualifications CAN, amicaux) : probabilités tirées d'un classement Elo calculé sur l'historique international de martj42, sans cote. Ces matchs ne comptent pas dans nos résultats.",
   tr2("Coupes sans cote : la force de chaque club est estimée sur ses résultats des 24 derniers mois, puis remplacée par les cotes dès leur parution. Les pronostics portent sur 90 minutes.","Cups without odds: each club's strength is estimated from its results over the last 24 months, then replaced by odds once published. Predictions cover 90 minutes."),
   "Le deuxième avis vient de notre modèle Dixon-Coles domicile/extérieur, réajusté à chaque mise à jour. Ses signaux suivent une règle fixe : écart de 5 à 20 %, au moins 10 matchs joués par équipe.",
   `Le test de Dixon-Coles a réajusté le modèle chaque semaine, ${D.dc.fits} fois, sur les seuls matchs déjà joués, et garde le meilleur pari par match. Il date du 6 novembre 2026 et n'est pas refait à chaque mise à jour.`,
   `Le poids de Dixon-Coles est choisi sur les saisons ${D.first_label} et ${D.mid_label}, avant le test sur ${D.test_label}. La saison ${D.first_label} sert surtout de préparation.`,
   `Le xG n'est disponible que pour une partie des matchs, soit ${D.n_xg} matchs sur ${D.n_matches.toLocaleString(LOC)}.`,
   `La saison ${D.test_label} reste un petit échantillon, surtout pour les gros favoris. Un bon résultat récent peut venir du hasard.`,
   `Dernier résultat intégré : ${new Date(D.last_result).toLocaleDateString(LOC)}. Source : football-data.co.uk. Mise à jour automatique plusieurs fois par jour dès que la source publie.`
  ].map(t=>`<li>${esc(t)}</li>`).join("");
}

/* ---------- Journal ---------- */
let bets=[],col=null;
function renderJournal(){
  const done=bets.filter(b=>b.status!=="open"),st=done.reduce((a,b)=>a+b.stake,0),pnl=done.reduce((a,b)=>a+(b.status==="won"?b.stake*(b.odds-1):-b.stake),0),won=done.filter(b=>b.status==="won").length;
  const withP=done.filter(b=>b.prob),exp=withP.reduce((a,b)=>a+b.stake*(b.prob*b.odds-1),0);
  $("j-figs").innerHTML=done.length?`
   <div class="fig"><b class="${pnl>=0?"pos":"neg"}">${st?sgn(pnl/st):"–"}</b><span>Rendement sur ${done.length} pronostic${done.length>1?"s":""} réglé${done.length>1?"s":""}, en unités</span></div>
   <div class="fig"><b>${nf(pnl,0)}</b><span>Bilan en unités, pour ${nf(st,0)} unités engagées</span></div>
   <div class="fig"><b>${pct(won/done.length)}</b><span>Pronostics réussis</span></div>
   ${withP.length?`<div class="fig"><b>${nf(exp,0)}</b><span>Résultat attendu d'après les probabilités</span></div>`:""}`:"";
  $("j-list").innerHTML=bets.length?`<h2>Historique</h2>`+[...bets].sort((a,b)=>b.at-a.at).map(b=>`<div class="leg" style="grid-template-columns:minmax(0,1fr) 110px auto">
    <div><b>${esc(b.label)}</b><small>Cote ${nf(b.odds)} · ${nf(b.stake,0)} unité${b.stake>1?"s":""}${b.prob?` · ${pct(b.prob,1)}`:""}</small></div>
    <select id="st-${esc(b.id)}" data-status="${esc(b.id)}" aria-label="État du pari"><option value="open"${b.status==="open"?" selected":""}>En cours</option><option value="won"${b.status==="won"?" selected":""}>Gagné</option><option value="lost"${b.status==="lost"?" selected":""}>Perdu</option></select>
    <button class="ghost" type="button" data-rm="${esc(b.id)}">Supprimer</button></div>`).join(""):'<p class="lead">Aucun pronostic suivi pour le moment. Ajoutez le premier avec le formulaire, ou depuis le simulateur de combiné.</p>';
}
async function addBet(b){b.id="b"+Date.now()+Math.floor(Math.random()*1e4);b.at=Date.now();b.status="open";
  if(col){await col.doc(b.id).set(b)}else{bets.push(b);store.set("jc-bets",bets);renderJournal()}if(window.cloudSave)cloudSave(b)}
async function patchBet(id,patch){const b=bets.find(x=>x.id===id);if(!b)return;Object.assign(b,patch);if(col)await col.doc(id).update(patch);else store.set("jc-bets",bets);if(window.cloudSave)cloudSave(b);renderJournal()}
async function rmBet(id){bets=bets.filter(x=>x.id!==id);if(col)await col.doc(id).delete();else store.set("jc-bets",bets);if(window.cloudDel)cloudDel(id);renderJournal()}
$("j-form").addEventListener("submit",async e=>{e.preventDefault();const odds=parseFloat($("j-odds").value),stake=parseFloat($("j-stake").value),p=parseFloat($("j-prob").value);
  try{await addBet({label:$("j-label").value.trim(),odds,stake,prob:p>0?p/100:null});$("j-form").reset();$("j-msg").textContent="Pronostic ajouté."}catch(err){$("j-msg").textContent="L'enregistrement a échoué. Réessayez dans un instant."}});
$("j-list").addEventListener("change",e=>{const id=e.target.dataset.status;if(id)patchBet(id,{status:e.target.value}).catch(()=>{$("j-msg").textContent="La modification n'a pas été enregistrée."})});
$("j-list").addEventListener("click",e=>{const b=e.target.closest("[data-rm]");if(!b)return;
  if(b.dataset.sure){rmBet(b.dataset.rm).catch(()=>{$("j-msg").textContent="La suppression a échoué."})}else{b.dataset.sure="1";b.textContent="Confirmer"}});
$("t-log").addEventListener("click",async()=>{const{L,p,o}=ticketCalc(),stake=parseFloat($("t-stake").value);
  if(!L.length||!(stake>0)){$("t-msg").textContent="Ajoutez au moins une sélection.";return}
  const label=L.map(l=>`${byKey[l.key].home}–${byKey[l.key].away} (${legName(l)})`).join(", ").slice(0,120);
  try{await addBet({label,odds:+o.toFixed(3),stake,prob:p});$("t-msg").textContent="Combiné ajouté à votre suivi."}catch(err){$("t-msg").textContent="L'enregistrement a échoué. Réessayez dans un instant."}});
function bootJournal(){bets=store.get("jc-bets",[]);renderJournal()}

/* ---------- Resultats ---------- */
function renderResults(){
  const Sv=D.suivi,reg=D.registre,done=reg.filter(x=>x.result),wait=reg.filter(x=>!x.result&&!x.void);
  const first=reg.length?new Date(reg[reg.length-1].created).toLocaleDateString(LOC,{day:"numeric",month:"long",year:"numeric"}):"";
  $("r-lead").textContent=reg.length?`Chaque pronostic est enregistré avant le coup d'envoi, puis comparé au score final, sans retouche. Les scores arrivent quelques heures après le match. Suivi public depuis le ${D.suivi&&D.suivi.since?new Date(D.suivi.since).toLocaleDateString(LOC,{day:"numeric",month:"long",year:"numeric"}):first}.`:"Le suivi public commence avec les prochains matchs.";
  const fig=(r,l)=>r.n?`<div class="fig"><b class="${r.roi>=0?"pos":"neg"}">${sgn(r.roi)}</b><span>${l} : ${r.wins} gagnés sur ${r.n}, ${pct(r.hit)}, cote moyenne ${nf(r.avg_odds)}</span></div>`:"";
  $("r-figs").innerHTML=Sv.pick.n?fig(Sv.pick,"Pronostics")+(Sv.sure&&Sv.sure.n?`<div class="fig"><b>${pct(Sv.sure.hit)}</b><span>Paris les plus sûrs réussis : ${Sv.sure.wins} sur ${Sv.sure.n}, pour ${pct(Sv.sure.expected)} annoncés</span></div>`:"")+fig(Sv.big,"Gros favoris"):`<div class="fig"><b>${wait.length}</b><span>Pronostics en attente de résultat. Les résultats arrivent dans les jours suivant le match.</span></div>`;
  const row=x=>{const r=x.result,sig=x.signal;return `<div class="result"><div><b>${tlogo(x.home)}${esc(x.home)} – ${tlogo(x.away)}${esc(x.away)}</b><small>${esc(new Date(x.ko).toLocaleDateString(LOC,{day:"numeric",month:"short"}))} · ${esc(x.league)} · Pronostic ${esc(x.pick.label)}, ${pct(x.pick.p)}, cote ${nf(x.pick.odds)}${x.sure?` · Sûr : ${esc(x.sure.label)} ${pct(x.sure.p)}${r&&r.sure!=null?(r.sure?" ✓":" ✗"):""}`:""}</small></div>
   <div class="tick ${r?(r.pick?"pos":"neg"):""}">${r?`${r.hg} – ${r.ag}${r.et?T(" à 90 min"," at 90 min"):""} · ${r.pick?"Gagné":"Perdu"}`:x.void?"Annulé":new Date(x.ko)>new Date()?"À venir":"En attente"}</div></div>`};
  const past=[...done,...wait].filter(x=>new Date(x.ko)<=new Date()).sort((a,b)=>b.ko.localeCompare(a.ko)),soon=wait.filter(x=>new Date(x.ko)>new Date()).length;
  $("r-list").innerHTML=reg.length?`<h2>Historique</h2>${soon?`<p class="lead">${soon} pronostics enregistrés pour des matchs à venir.</p>`:""}`+past.slice(0,200).map(row).join(""):'<p class="lead">Aucun pronostic enregistré pour le moment.</p>';
}

/* ---------- Navigation ---------- */
const VIEWS=["apropos","compte","publicite","confidentialite","matchs","direct","resultats","ticket","preuves","journal"];
function route(){const v=VIEWS.includes(location.hash.slice(1))?location.hash.slice(1):"matchs";
  document.querySelectorAll("[data-view]").forEach(s=>s.hidden=s.dataset.view!==v);
  document.querySelectorAll("[data-nav]").forEach(a=>{if(a.dataset.nav===v)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});
  window.scrollTo(0,0)}
addEventListener("hashchange",route);

const days=[...new Set(D.fixtures.map(f=>f.date))];
const fd=new Date(D.fetched);const fetched=isNaN(fd)?"dernier relevé":fd.toLocaleString(LOC,{day:"numeric",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"UTC"})+" GMT";
const nb=D.fixtures.filter(f=>!f.far).length,nf2=D.fixtures.filter(f=>f.far).length,nl=new Set(D.fixtures.map(f=>f.lg)).size;
$("m-lead").textContent=D.fixtures.length?`${nb} matchs avec cotes et ${nf2} prévisions sur ${nl} championnats. Cotes relevées le ${fetched}. Touchez un match pour le détail.`:`Aucun match à venir dans les données relevées le ${fetched}.`;
const lastD=days.length?parseD(days[days.length-1]):null;const today=new Date();today.setHours(0,0,0,0);
if(lastD&&today>lastD){$("m-stale").hidden=false;$("m-stale").textContent="Ces matchs sont passés. De nouveaux matchs arriveront dès que la source les publiera."}
seedTicket();renderMatches();renderResults();renderTicket();renderProof();route();bootJournal();
