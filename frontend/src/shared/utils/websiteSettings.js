export const parseList=(raw,fallback=[])=>{try{const list=JSON.parse(raw);return Array.isArray(list)?list:fallback;}catch{return fallback;}};
export const lines=(raw,fallback=[])=>typeof raw==='string'&&raw.trim()?raw.split('\n').map(x=>x.trim()).filter(Boolean):fallback;
export const scheduled=(settings,prefix,now=Date.now())=>settings[prefix+'_enabled']==='true'&&(!settings[prefix+'_start']||Date.parse(settings[prefix+'_start']+'+07:00')<=now)&&(!settings[prefix+'_end']||Date.parse(settings[prefix+'_end']+'+07:00')>now);
export function supportOpen(settings,now=Date.now()){
  const date=new Date(now+7*3600000);
  const time=date.getUTCHours()*60+date.getUTCMinutes();
  const toMinutes=v=>{const [h,m]=v.split(':').map(Number);return h*60+m;};
  const start=toMinutes(settings.support_open||'08:00'),end=toMinutes(settings.support_close||'23:00');
  const days=(settings.support_days??'1,2,3,4,5,6,0').split(',');
  if(start<=end)return days.includes(String(date.getUTCDay()))&&time>=start&&time<end;
  return time>=start?days.includes(String(date.getUTCDay())):time<end&&days.includes(String((date.getUTCDay()+6)%7));
}
