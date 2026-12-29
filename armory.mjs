// Nur der öffentliche Charakter Greatshock Hurts (EU). Kein Login und keine Cookies aus einem Benutzerprofil.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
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
  const spec = specs.find(s=>new RegExp('(?:^|\\s)'+s+'(?=\\s|$)','i').test(raw.active));
  check(spec && /aktive spezialisierung/i.test(raw.active) && specs.filter(s=>norm(raw.active).includes(norm(s))).length===1,'Aktive Skillung nicht eindeutig.');
  const spent = raw.active.match(/(\d+)\s*(?:points?\s+spent|punkte?\s+(?:verteilt|vergeben|investiert|ausgegeben))/i);
  check(spent && +spent[1]>0 && +spent[1]<=level-9,'Talentpunkte unvollständig.');
  check(Array.isArray(raw.items) && raw.items.length===19,'Das Arsenal hat sein Ausrüstungslayout geändert.');
  const gear=position.map(index=>{
    const lines=raw.items[index].split('\n').map(clean).filter(Boolean).filter(s=>!/^\d+$/.test(s));
    check(lines.length<=5 && (lines[0]||'').length<145 && !/^verzaubert/i.test(lines[0]||''),'Ungültige Gegenstandsdaten.');
    const id=raw.ids?.[index];
    return {id:Number.isSafeInteger(id)&&id>0?id:null,name:lines[0]||'Frei',enchant:lines.slice(1).join(' · ').replace(/^Verzaubert:\s*/i,'')};
  });
  check(gear.filter(g=>g.name!=='Frei').length>=8 && gear[14].name!=='Frei','Zu wenige Gegenstände für einen sicheren Abgleich.');
  const talents=raw.talents.map(s=>{
    const parts=clean(s).match(/^(.+?)(?:\s*Rang\s*(\d+))?$/i);
    check(parts&&parts[1].length<100 && +(parts[2]||1)>=1 && +(parts[2]||1)<=5,'Ungültige Talentdaten.');
    return [parts[1].trim(),Number(parts[2]||1)];
  });
  check(new Set(talents.map(([name])=>norm(name))).size===talents.length,"Doppelte Talentzeilen.");
  const sum=talents.reduce((total,t)=>total+t[1],0);
  check(talents.length>0&&sum>=Number(spent[1])&&sum<=level-9,'Die Talentansicht ist nicht vollständig.');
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
  return {url,stamp:date.getTime(),date:time,level,character:'Greatshock Hurts',race:'Orc',class:bio[2],spec,points:sum,talents,slots,gear,changes,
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
    throw new Error(reason);
  };
  const activeRE = /\baktive\s+spezialisierung\b/i;
  const pointsRE = /(\d+)\s*(?:points?\s+spent|punkte?\s+(?:verteilt|vergeben|investiert|ausgegeben))/i;
  const talentList = () => shown('.SummaryTalents-ModalListItem');
  function profileData() {
    const slots = shown('.CharacterProfile-itemLink');
    if (slots.length !== 19) return;
    const buttons = shown('button, [role="button"], .ControlledModalToggle')
      .filter(el => activeRE.test(el.innerText))
      .map(el => el.closest('button, [role="button"]') || el.querySelector('button, [role="button"]') || el);
    const unique = [...new Set(buttons)];
    if (unique.length !== 1 || unique[0].disabled) return;
    const button = unique[0], active = button.innerText;
    const spent = Number(active.match(pointsRE)?.[1]);
    const items = slots.map(el => el.innerText);
    if (!spent || !items[16].trim() || items.filter(s => s.trim()).length < 8) return;
    const body = doc.body.innerText;
    if (!/^Greatshock\s+Hurts\s*$/im.test(body) || !/\d{1,2}\s*Orc\s*Schaman(?:e|in)\b/i.test(body)) return;
    return {slots, button, active, spent, items, body};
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
  const {slots, button, active, spent, items, body} = await poll(profileData, 25000,
    'Blizzard hat das Profil, die Ausrüstung oder die aktive Skillung nicht vollständig geladen. Öffne das Arsenal und prüfe die Anzeige.');
  const ids = slots.map((slot, i) => items[i].trim() ? itemId(slot) : null);
  const alreadyOpen = talentList().length > 0;
    if (!alreadyOpen) button.click();
    const talents = await poll(() => {
      const rows = talentList().map(el => el.innerText);
      const points = rows.reduce((sum, s) => sum + Number(s.match(/Rang\s*(\d+)\s*$/i)?.[1] || 1), 0);
      if (points >= spent && rows.every(s => s.trim())) return rows;
    }, 12000, 'Die Talentliste blieb unvollständig. Prüfe, ob sich die aktive Spezialisierung im Arsenal öffnen lässt.');
    if (!current() || !button.isConnected || button.innerText !== active ||
        slots.some((el, i) => !el.isConnected || el.innerText !== items[i])) {
      throw new Error('Das Profil hat sich während des Abrufs geändert. Bitte erneut aktualisieren.');
    }
  return {url:current(), items, body, active, talents, ids};
}

export function publicSnapshot(raw,previous,at=new Date()){
 const parsed=parse(raw,previous,at);
 if(parsed.level<34||parsed.gear.some(x=>x.enchant.length>300)||parsed.gear.some(x=>x.name.length>150))throw Error('Profil unvollständig.');
 if(parsed.talents.some(([t])=>t.length>95))throw Error('Talent nicht eindeutig.');
 const {character,url,race,level,spec,points,talents,slots,gear,date,stamp,source}=parsed;
 return {character,url,race,class:parsed.class,level,spec,points,talents,slots,gear,date,stamp,source};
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
  writeFileSync(path,JSON.stringify(next,null,2)+'\n');
  console.log(next.character,'·',next.date,'· Stufe',next.level,'·',next.spec,'·',next.points,'Talentpunkte');
 }finally{await browser.close()}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await refresh();

