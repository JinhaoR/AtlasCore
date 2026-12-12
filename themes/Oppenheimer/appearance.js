// Local presentation preferences. Only validated numeric values reach WebGL.
const orbitalKey='atlas-oppenheimer-v1';
const durationLimits={hold:[.25,60],morph:[.25,15]};
const inks=['cool','amber','highlight'];
const homeInks={cool:[.47,.60,.78],amber:[.90,.53,.36],highlight:[1,.94,.87]};
const hex=rgb=>'#'+rgb.map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('');
function orbitalAppearance(changed) {
  const form=document.querySelector('#orbital-settings'), status=form.querySelector('[role=status]');
  const defaults={...orbitalDefaults,...Object.fromEntries(inks.map(k=>[k,hex(homeInks[k])]))};
  const controls=Object.fromEntries(Object.keys(defaults).map(k=>[k,form.elements.namedItem(k)]));
  for (const n of particleCounts) controls.count.add(new Option(n.toLocaleString(),String(n)));
  for (const [k,[min,max]] of Object.entries(durationLimits)) {
    controls[k].min=min;controls[k].max=max;
  }
  function read() {
    const raw=localStorage.getItem(orbitalKey);
    const obj=raw===null ? {} : JSON.parse(raw);
    const value={...defaults};
    if (particleCounts.includes(obj?.count)) value.count=obj.count;
    for (const [k,[min,max]] of Object.entries(durationLimits))
      if (Number.isFinite(obj?.[k]) && obj[k]>=min && obj[k]<=max) value[k]=obj[k];
    for (const k of inks) if (typeof obj?.[k]==='string' && /^#[0-9a-f]{6}$/i.test(obj[k])) value[k]=obj[k].toLowerCase();
    return value;
  }
  let saved=defaults, editing=false;
  function populate() {
    for (const [k,control] of Object.entries(controls)) control.value=saved[k];
  }
  function refresh() {
    try {saved=read();status.textContent=editing?'Settings changed in another window. Review before saving.':'';}
    catch {status.textContent='Orbital settings could not be read.';}
    if (!editing) populate();
    changed();
  }
  form.addEventListener('input',()=>{editing=true;status.textContent='';});
  form.addEventListener('submit',e=>{
    e.preventDefault();
    if (!form.reportValidity()) return;
    const next={count:Number(controls.count.value),hold:controls.hold.valueAsNumber,morph:controls.morph.valueAsNumber};
    for (const k of inks) next[k]=controls[k].value;
    const result=savePresentation(()=>localStorage,orbitalKey,JSON.stringify(next));
    if (result==='SAVED') {saved=next;editing=false;changed();status.textContent='Orbital settings saved.';}
    else status.textContent=result==='UNCERTAIN'?'The save could not be verified. Your edits are here.':'Could not save. Your edits are here.';
  });
  window.addEventListener('storage',e=>{if ((e.key===orbitalKey || e.key===null) && e.storageArea===localStorage) refresh();});
  refresh();
  return ()=>({...saved,...Object.fromEntries(inks.map(k=>[k,saved[k]===defaults[k] ? homeInks[k]
    : saved[k].slice(1).match(/../g).map(channel=>parseInt(channel,16)/255)]))});
}
