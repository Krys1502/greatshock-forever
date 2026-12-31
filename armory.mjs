// Nur der öffentliche Charakter Greatshock Hurts (EU). Kein Login und keine Cookies aus einem Benutzerprofil.
import {readFileSync,writeFileSync,existsSync,renameSync,rmSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
// Öffentlicher WoW-Forever-Charakter. Dieses Modul verwendet keine Anmeldedaten.
export const url = 'https://worldofwarcraft.blizzard.com/de-de/forever/eu/armory/character/greatshock-hurts';
export const slots = ['Kopf','Hals','Schultern','Rücken','Brust','Handgelenke','Hände','Taille','Beine','Füße','Ring 1','Ring 2','Schmuck 1','Schmuck 2','Waffenhand','Totem','Nebenhand'];
export const specs = ['Verstärkung','Elementar','Wiederherstellung'];
export const norm = s => String(s||'').normalize('NFC').replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim().toLowerCase();
const position = [0,1,2,3,4,7,8,9,10,11,12,13,14,15,16,18,17]; // Hemd und Wappenrock entfallen
function check(value,message) { if(!value) throw new Error(message+' Der bisherige Stand bleibt erhalten.'); }
function clean(s) {return s.replace(/[\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim()}
export function parse(raw, old, date = new Date()){
  check(raw.url?.replace(/\/$/,'')===url && /^Greatshock\s+Hurts\s*$/im.test(raw.body),'Das Profil stimmt nicht überein.');
  const bio=raw.body.match(/(?:^|\n)\s*(\d{1,2})\s*Orc\s*(Schamane|Schamanin)(?=[\s-]|$)/im);
  check(bio && +bio[1]>=10 && +bio[1]<=60,'Klasse oder Stufe fehlen.');
  const level=+bio[1];
  check(level>=old.level,'Blizzard liefert eine ältere Charakterstufe.');
  // Jede bepunktete Spezialisierung hat im Forever-Arsenal ihren eigenen Dialog.
  const cards=raw.trees??[{active:raw.active,talents:raw.talents}];
  check(Array.isArray(cards)&&cards.length>0&&cards.length<=specs.length,'Talentbäume fehlen oder sind doppelt.');
  const trees=cards.map(card=>{
    const active=clean(card.active);
    const matches=specs.filter(s=>new RegExp('(?:^|\\s)'+s+'(?=\\s|$)','i').test(active));
    check(matches.length===1&&/\baktive\s+spezialisierung\b/i.test(active),'Talentbaum nicht eindeutig.');
    const spec=matches[0];
    const spent=Number(active.match(/(\d+)\s*(?:points?\s+spent|punkte?\s+(?:verteilt|vergeben|investiert|ausgegeben))/i)?.[1]);
    check(spent>0&&spent<=level-9&&Array.isArray(card.talents),'Talentpunkte fehlen bei '+spec+'.');
    const entries=card.talents.map(s=>{
      const parts=clean(s).match(/^(.+?)(?:\s*Rang\s*(\d+))?$/i);
      const rank=Number(parts?.[2]||1);
      check(parts&&parts[1].trim()&&parts[1].length<=95&&!/\bRang\b/i.test(parts[1])&&rank>=1&&rank<=5,'Ungültiges Talent bei '+spec+'.');
      return [parts[1].trim(),rank];
    });
    const read=entries.reduce((n,t)=>n+t[1],0);
    check(read===spent,spec+' zeigt '+spent+' Punkte, die Details ergeben '+read+'.');
    return {spec,spent,entries};
  }).sort((a,b)=>b.spent-a.spent);
  check(new Set(trees.map(t=>t.spec)).size===trees.length,'Doppelter Talentbaum.');
  check(trees[0].spent!==trees[1]?.spent,'Gleichstand bei den meisten Talentpunkten. Hauptskillung nicht eindeutig.');
  const spec=trees[0].spec;
  const talents=trees.flatMap(t=>t.entries);
  const sum=trees.reduce((s,t)=>s+t.spent,0);
  check(sum<=level-9,'Zu viele Talentpunkte für Stufe '+level+'.');
  check(new Set(talents.map(([name])=>norm(name))).size===talents.length,'Doppelte Talentzeilen.');
  const distribution=trees.map(({spec,spent})=>[spec,spent]);
  check(Array.isArray(raw.items) && raw.items.length===19,'Das Arsenal hat sein Ausrüstungslayout geändert.');
  const gear=position.map(index=>{
    const lines=raw.items[index].split('\n').map(clean).filter(Boolean).filter(s=>!/^\d+$/.test(s));
    check(lines.length<=5 && (lines[0]||'').length<145 && !/^verzaubert/i.test(lines[0]||''),'Ungültige Gegenstandsdaten.');
    const id=raw.ids?.[index];
    return {id:Number.isSafeInteger(id)&&id>0?id:null,name:lines[0]||'Frei',enchant:lines.slice(1).join(' · ').replace(/^Verzaubert:\s*/i,'')};
  });
  check(gear.filter(g=>g.name!=='Frei').length>=8 && gear[14].name!=='Frei','Zu wenige Gegenstände für einen sicheren Abgleich.');
  const changes=[];
  if(level!==old.level)changes.push('Stufe '+old.level+' → '+level);
  if(old.spec!==spec)changes.push('Skillung '+old.spec+' → '+spec);
  const a=new Map(old.talents),b=new Map(talents);
  for(const name of new Set([...a.keys(),...b.keys()]))if(a.get(name)!==b.get(name))changes.push(name+' · '+(a.get(name)||0)+' → '+(b.get(name)||0));
  for(let i=0;i<gear.length;i++){
    const before=old.gear[i],now=gear[i];
    if(norm(now.name)!==norm(before.name)||(before.id&&now.id&&before.id!==now.id))changes.push(slots[i]+' · '+before.name+' → '+now.name);
    if(norm(now.enchant)!==norm(before.enchant))changes.push(slots[i]+' · Verzauberung '+(before.enchant||'keine')+' → '+(now.enchant||'keine'));
  }
  const time=new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Berlin'}).format(date);
  return {url,stamp:date.getTime(),date:time,level,character:'Greatshock Hurts',race:'Orc',class:bio[2],spec,points:sum,distribution,talents,slots,gear,changes,
    history:[{date:time,changes},...(old.history||[])].slice(0,30),source:'Blizzard-Arsenal · EU'};
}
export async function capture(doc = document) {
  const profile = 'https://worldofwarcraft.blizzard.com/de-de/forever/eu/armory/character/greatshock-hurts';
  const win = doc.defaultView;
  const current = () => {
    const u = new URL(doc.URL);
    u.hash = '';
    if (u.href.replace(/\/$/, '') !== profile) throw new Error('Das geöffnete Arsenal gehört nicht zu Greatshock Hurts.');
    return u.href;
  };
  const visible = el => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && win.getComputedStyle(el).visibility === 'visible';
  };
  const shown = (selector, root = doc) => Array.from(root.querySelectorAll(selector)).filter(visible);
  const poll = async (probe, time, reason) => {
    const end = Date.now() + time;
    do {
      current();
      const value = probe();
      if (value) return value;
      // Auch in Hintergrund-Tabs verwendbar, in denen requestAnimationFrame pausiert.
      await new Promise(resolve => setTimeout(resolve, 120));
    } while (Date.now() < end);
    throw new Error(typeof reason==='function'?reason():reason);
  };
  const activeRE = /\baktive\s+spezialisierung\b/i;
  const pointsRE = /(\d+)\s*(?:points?\s+spent|punkte?\s+(?:verteilt|vergeben|investiert|ausgegeben))/i;
  const tidy=s=>s.replace(/\s+/g,' ').trim();
  const species=['Verstärkung','Elementar','Wiederherstellung'];
  let problem='Profil noch nicht geladen.';
  const miss=reason=>{problem=reason;return null};
  function profileData(){
    const body=doc.body.innerText;
    const bio=body.match(/(?:^|\n)\s*(\d{1,2})\s*Orc\s*Schaman(?:e|in)\b/im);
    if(!/^Greatshock\s+Hurts\s*$/im.test(body)||!bio)return miss('Name, Stufe oder Klasse fehlen.');
    const slots=shown('.CharacterProfile-itemLink');
    if(slots.length!==19)return miss('Ausrüstung unvollständig. '+slots.length+' von 19 Feldern sichtbar.');
    const items=slots.map(el=>el.innerText);
    if(!items[16].trim()||items.filter(t=>t.trim()).length<8)return miss('Waffe oder Ausrüstung fehlt.');
    const nodes=shown('button,[role="button"],.ControlledModalToggle')
      .filter(el=>activeRE.test(el.innerText)&&!el.closest('.ControlledModal'))
      .map(el=>el.closest('button,[role="button"]')||el.querySelector('button,[role="button"]')||el);
    const cards=[];
    for(const button of new Set(nodes)){
      const active=tidy(button.innerText);
      const specs=species.filter(s=>new RegExp('(?:^|\\s)'+s+'(?=\\s|$)','i').test(active));
      const spent=Number(active.match(pointsRE)?.[1]);
      if(specs.length!==1||!Number.isInteger(spent)||button.disabled)return miss('Name oder Punktzahl eines Talentbaums fehlt.');
      if(spent>0)cards.push({button,active,spent,spec:specs[0]});
    }
    if(!cards.length)return miss('Kein aktiver Talentbaum mit Punkten sichtbar.');
    if(new Set(cards.map(t=>t.spec)).size!==cards.length)return miss('Talentbaum doppelt angezeigt.');
    const ids=slots.map((slot,i)=>items[i].trim()?itemId(slot):null);
    const key=JSON.stringify([bio[1],items,ids,cards.map(c=>c.active).sort()]);
    return {key,body,items,ids,cards};
  }
  function itemId(slot) {
    // Nur explizite Gegenstandskennungen verwenden. Eine Zahl im Icon ist keine ID.
    const found = new Set();
    for (const node of [slot, ...slot.querySelectorAll('a[href], [data-item-id], [data-wowhead]')]) {
      const explicit = node.getAttribute('data-item-id');
      if (/^[1-9]\d{0,8}$/.test(explicit)) found.add(Number(explicit));
      for (const key of ['href', 'data-wowhead']) {
        const match = node.getAttribute(key)?.match(/(?:^|[/?&#])item(?:=|\/)([1-9]\d{0,8})(?=$|[/?&#:])/i);
        if (match) found.add(Number(match[1]));
      }
    }
    return found.size === 1 ? [...found][0] : null;
  }
  // Keine Zwischenstände übernehmen, wenn die Seite gerade noch Daten nachlädt.
  let last, since;
  const initial=await poll(()=>{
    const state=profileData();
    if(!state||last!==state.key){last=state?.key;since=Date.now();return null}
    return Date.now()-since>=850?state:null;
  },25000,()=>problem);
  const stable=()=>{
    current();
    const snapshot=profileData();
    if(snapshot?.key!==initial.key)throw Error('Stufe, Ausrüstung oder Talentbäume haben sich während des Abrufs geändert.');
    return snapshot.cards;
  };
  const modals=()=>shown('.SummaryTalents-Modal');
  const trees=[];
  for(const {spec,spent,active} of initial.cards){
    const target=stable().find(c=>c.spec===spec);
    if(modals().length)throw Error('Ein anderes Talentfenster ist noch offen.');
    target.button.click();
    let seen=0;
    const {modal,rows}=await poll(()=>{
      const dialogs=modals();
      if(dialogs.length!==1)return;
      const modal=dialogs[0];
      const heading=tidy(modal.innerText);
      if(!activeRE.test(heading)||!heading.includes(spec)||Number(heading.match(pointsRE)?.[1])!==spent)return;
      const rows=shown('.SummaryTalents-ModalListItem',modal).map(el=>tidy(el.innerText));
      seen=rows.reduce((n,t)=>n+Number(t.match(/Rang\s*(\d+)\s*$/i)?.[1]||1),0);
      if(rows.every(Boolean)&&seen===spent)return {modal,rows};
    },12000,()=>spec+' unvollständig. '+seen+' von '+spent+' Punkten aus dem richtigen Fenster gelesen.');
    trees.push({active,talents:rows});
    const close=modal.closest('.ControlledModal')?.querySelector('.ControlledModal-close');
    if(!close||!visible(close))throw Error('Schaltfläche zum Schließen von '+spec+' fehlt.');
    close.click();
    await poll(()=>!modals().length,4000,'Talentfenster von '+spec+' bleibt offen.');
  }
  stable();
  const {items,ids,body}=initial;
  return {url:current(),items,body,ids,trees};
}

export function publicSnapshot(raw,previous,at=new Date()){
 const parsed=parse(raw,previous,at);
 if(parsed.level<34||parsed.gear.some(x=>x.enchant.length>300)||parsed.gear.some(x=>x.name.length>150))throw Error('Profil unvollständig.');
 if(parsed.talents.some(([t])=>t.length>95))throw Error('Talent nicht eindeutig.');
 const {character,url,race,level,spec,points,distribution,talents,slots,gear,date,stamp,source}=parsed;
 return {character,url,race,class:parsed.class,level,spec,points,distribution,talents,slots,gear,date,stamp,source};
}
async function refresh(){
 const path='profil.json';
 const previous=existsSync(path)?JSON.parse(readFileSync(path,'utf8')):{level:34,spec:'Verstärkung',talents:[],gear:slots.map(()=>({name:'Frei',enchant:''}))};
 if(previous.url && previous.url!==url)throw Error('Falscher Charakter.');
 const {chromium}=await import('playwright-core');
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
  const page=await browser.newPage({locale:'de-DE',viewport:{width:1440,height:1000}});
  const r=await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});
  if(!r?.ok())throw Error('Blizzard meldet HTTP '+(r?.status()||'unbekannt'));
  await page.locator('.CharacterProfile-itemLink:visible').nth(18).waitFor({state:'visible',timeout:30000});
  const no=page.getByRole('button',{name:/^(alle ablehnen|nur erforderliche cookies|optionale cookies ablehnen|ablehnen)$/i});
  if(await no.count()===1&&await no.isVisible())await no.click({timeout:4000});
  const raw=await page.evaluate(capture);
  const next=publicSnapshot(raw,previous);
  const tmp=path+'.'+process.pid+'.tmp';
  try {
   writeFileSync(tmp,JSON.stringify(next,null,2)+'\n',{flag:'wx'});
   renameSync(tmp,path);
  }finally{rmSync(tmp,{force:true})}
  console.log('Talentbäume · '+next.distribution.map(([spec,n])=>spec+' '+n).join(' · '));
  console.log(next.character,'·',next.date,'· Stufe',next.level,'·',next.spec,'·',next.points,'Talentpunkte');
 }finally{await browser.close()}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await refresh();

