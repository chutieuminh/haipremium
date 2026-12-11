import { useEffect, useMemo, useState } from 'react';
import { api, assetUrl } from '../../../services/api/client';
import schema from './websiteSettings.json';
import { Field } from '../shared/Shared';
const fields=schema.flatMap(g=>g[2]);
const names={featured:'Nổi bật', 'price-asc':'Giá tăng dần','price-desc':'Giá giảm dần',discount:'Giảm nhiều nhất',general:'Thông báo chung',promotion:'Khuyến mãi',policy:'Thay đổi chính sách'};
const parse=(value,fallback=[])=>{try{return JSON.parse(value)||fallback;}catch{return fallback;}};
function ListEditor({value,onChange,type}){
  const rows=parse(value);
  const change=(i,patch)=>onChange(JSON.stringify(rows.map((r,n)=>n===i?{...r,...patch}:r)));
  const move=(i,d)=>{const copy=[...rows];[copy[i],copy[i+d]]=[copy[i+d],copy[i]];onChange(JSON.stringify(copy));};
  return <div className="as-list-editor">{rows.map((r,i)=><div className="as-list-row" key={i}>
    <Field label={type==='faq'?'Câu hỏi':'Tiêu đề bước'}><input value={type==='faq'?r.q:r.title} onChange={e=>change(i,{[type==='faq'?'q':'title']:e.target.value})}/></Field>
    <Field label={type==='faq'?'Câu trả lời':'Mô tả'}><textarea rows={3} value={type==='faq'?r.a:r.desc} onChange={e=>change(i,{[type==='faq'?'a':'desc']:e.target.value})}/></Field>
    {type==='faq'&&<div className="as-grid-2"><select aria-label="Phân loại" value={r.category} onChange={e=>change(i,{category:e.target.value})}><option value="order">Đặt hàng</option><option value="account">Tài khoản</option><option value="warranty">Dịch vụ & gia hạn</option></select><label><input type="checkbox" checked={r.visible} onChange={e=>change(i,{visible:e.target.checked})}/> Hiển thị</label></div>}
    <div className="hp-admin-actions-inline"><button type="button" className="ao-foot-btn" disabled={!i} onClick={()=>move(i,-1)}>Lên</button><button type="button" className="ao-foot-btn" disabled={i===rows.length-1} onClick={()=>move(i,1)}>Xuống</button><button type="button" className="ao-foot-btn ao-foot-btn--danger" onClick={()=>onChange(JSON.stringify(rows.filter((_,n)=>n!==i)))}>Xóa</button></div>
  </div>)}<button type="button" className="ao-foot-btn" disabled={rows.length>=60} onClick={()=>onChange(JSON.stringify([...rows,type==='faq'?{q:'',a:'',category:'order',visible:true}:{title:'',desc:''}]))}>Thêm {type==='faq'?'câu hỏi':'bước'}</button></div>;
}
export function SettingsAdmin({data,notify,reload,products=[]}){
  const baseline=useMemo(()=>Object.fromEntries(fields.map(([key,,,def])=>[key,data?.[key]?.value??def])),[data]);
  const [form,setForm]=useState(baseline),[tab,setTab]=useState('general'),[saving,setSaving]=useState(false);
  const [uploading,setUploading]=useState('');
  useEffect(()=>setForm(baseline),[baseline]);
  const dirty=fields.filter(([key])=>form[key]!==baseline[key]);
  const group=schema.find(g=>g[0]===tab);
  const update=(key,value)=>setForm(old=>({...old,[key]:value}));
  const upload=async(key,file)=>{if(!file)return;setUploading(key);try{const body=new FormData();body.append('image',file);const result=await api.post('/admin/settings/image',body,{auth:true});update(key,result.data.url);notify('Đã tải ảnh, hãy lưu cấu hình.');}catch(e){notify(e.message,'error');}finally{setUploading('');}};
  const save=async e=>{e.preventDefault();if(saving||!dirty.length)return;setSaving(true);try{const result=await api.put('/admin/settings',Object.fromEntries(dirty.map(([key])=>[key,{value:form[key]}])),{auth:true});notify(result.message);await reload?.();}catch(e){notify(e.message,'error');}finally{setSaving(false);}};
  const render=([key,label,type,def,min,max])=>{
    const value=form[key]??def;
    const onChange=v=>update(key,v);
    if(type==='boolean')return <label className="as-option" key={key}><span>{label}</span><input type="checkbox" checked={value==='true'} onChange={e=>onChange(String(e.target.checked))}/></label>;
    if(type==='faq'||type==='steps')return <Field key={key} label={label}><ListEditor type={type} value={value} onChange={onChange}/></Field>;
    if(type==='days')return <Field key={key} label={label}><div className="as-days">{[['1','T2'],['2','T3'],['3','T4'],['4','T5'],['5','T6'],['6','T7'],['0','CN']].map(([day,name])=><label key={day}><input type="checkbox" checked={value.split(',').includes(day)} onChange={e=>onChange(e.target.checked?[...value.split(',').filter(Boolean),day].join(','):value.split(',').filter(x=>x!==day).join(','))}/>{name}</label>)}</div></Field>;
    if(type==='image')return <Field key={key} label={label}><div className="as-image-edit">{value&&<img src={assetUrl(value)} alt={label}/>}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={Boolean(uploading)} onChange={e=>upload(key,e.target.files?.[0])}/><input value={value} placeholder="URL HTTPS hoặc tải ảnh" onChange={e=>onChange(e.target.value)}/>{uploading===key&&<small>Đang tải ảnh...</small>}</div></Field>;
    if(key==='default_product')return <Field key={key} label={label}><select value={value} onChange={e=>onChange(e.target.value)}><option value="">Sản phẩm đầu tiên</option>{value&&!products.some(p=>p.slug===value)&&<option value={value}>{value}</option>}{products.map(p=><option key={p.id} value={p.slug}>{p.name}</option>)}</select></Field>;
    return <Field key={key} label={label}>{type==='textarea'?<textarea rows={4} maxLength={10000} value={value} onChange={e=>onChange(e.target.value)}/>:type==='select'?<select value={value} onChange={e=>onChange(e.target.value)}>{min.map(v=><option key={v} value={v}>{names[v]||v}</option>)}</select>:<input type={type==='datetime'?'datetime-local':['number','time','date','email','url'].includes(type)?type:'text'} min={type==='number'?min:undefined} max={type==='number'?max:undefined} value={value} onChange={e=>onChange(e.target.value)}/>}</Field>;
  };
  return <form className="as-workspace" onSubmit={save}><div className="as-topbar"><div className="as-topbar__status"><strong>{dirty.length?dirty.length+' mục chưa lưu':'Đã đồng bộ cấu hình'}</strong><small>Thay đổi áp dụng cho website sau khi lưu.</small></div><div className="as-topbar__actions"><button type="button" className="ao-foot-btn" disabled={!dirty.length||saving} onClick={()=>setForm(baseline)}>Hoàn tác</button><button className="ao-foot-btn ao-foot-btn--primary" disabled={!dirty.length||saving||Boolean(uploading)}>{saving?'Đang lưu...':'Lưu thay đổi'}</button></div></div>
    <div className="as-config-layout"><nav className="as-config-nav" aria-label="Nhóm cấu hình">{schema.map(([id,label])=><button type="button" key={id} className={tab===id?'is-active':''} onClick={()=>setTab(id)}>{label}</button>)}</nav><section className="admin-panel as-card"><div className="as-card__head"><div><h2>{group[1]}</h2><p>Chỉnh sửa cấu hình và lưu khi hoàn tất.</p></div></div><div className="as-stack">{group[2].map(render)}</div>{tab==='seo'&&<div className="as-seo-preview"><strong>{form.seo_title||form.site_name+' - '+form.slogan}</strong><small>{form.canonical_url||'Địa chỉ website'}</small><p>{form.seo_description||form.site_description||form.slogan}</p></div>}{tab==='general'&&<div className="as-preview"><img width="48" src={form.site_logo?assetUrl(form.site_logo):'/assets/brand-icon.svg'} alt="Logo"/><strong>{form.site_name}</strong><small>{form.slogan}</small></div>}</section></div></form>;
}
