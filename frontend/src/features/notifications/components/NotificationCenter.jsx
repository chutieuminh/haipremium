import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, BellOff, CheckCheck, ChevronLeft, ChevronRight, Package, MessageCircle, RefreshCw, X } from 'lucide-react';
import { api } from "../../../services/api/client";
import { displayDate } from "../../orders/orderHistory";
import { useNotify } from "../../checkout/StoreContext";
const PAGE_SIZE=10;
const safeLink=link=>typeof link==='string' && (/^\/(?:account|orders|renew)(?:\?|$)/.test(link)||/^\/checkout\?order=/.test(link))?link:null;
export default function NotificationCenter() {
  const [open,setOpen]=useState(false),[items,setItems]=useState([]),[unread,setUnread]=useState(0),[page,setPage]=useState(1),[totalPages,setTotalPages]=useState(1),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(false),[onlyUnread,setOnlyUnread]=useState(false);
  const root=useRef(null),trigger=useRef(null),serial=useRef(0),alive=useRef(true),action=useRef(false);
  const notify=useNotify();const navigate=useNavigate();const location=useLocation();
  const load=useCallback(async({quiet=false}={})=>{
    const id=++serial.current;if(!quiet)setLoading(true);
    try{const response=await api.get(`/notifications?page=${page}&limit=${PAGE_SIZE}${onlyUnread?'&unread=true':''}`,{auth:true});if(!alive.current||id!==serial.current)return;const max=response.pagination?.totalPages||1;if(page>max){setPage(max);return;}setItems(response.data||[]);setUnread(Number(response.pagination?.unread)||0);setTotalPages(max);setError('');}
    catch(e){if(alive.current&&id===serial.current)setError(e.message||'Không tải được thông báo.');}
    finally{if(alive.current&&id===serial.current)setLoading(false);}
  },[page,onlyUnread]);
  useEffect(()=>{alive.current=true;load();let last=Date.now();const refresh=()=>{if(document.visibilityState==='visible' && Date.now()-last>=5000){last=Date.now();load({quiet:true});}};const timer=setInterval(refresh,30000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{alive.current=false;serial.current++;clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};},[load]);
  useEffect(()=>{setOpen(false);},[location.pathname,location.search]);
  useEffect(()=>{if(!open)return;const outside=e=>{if(!root.current?.contains(e.target))setOpen(false);};const escape=e=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus();}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};},[open]);
  const mark=async item=>{if(action.current)return;action.current=true;setBusy(true);try{if(!item.isRead){await api.put(`/notifications/${item.id}/read`,{}, {auth:true});if(alive.current){setItems(list=>list.map(n=>n.id===item.id?{...n,isRead:true}:n));setUnread(n=>Math.max(0,n-1));}}if(!alive.current)return;const link=safeLink(item.link);if(link){setOpen(false);navigate(link);}await load({quiet:true});}catch(e){notify(e.message,'error');}finally{action.current=false;if(alive.current)setBusy(false);}};
  const markAll=async()=>{if(action.current)return;action.current=true;setBusy(true);try{await api.put('/notifications/read-all',{}, {auth:true});if(alive.current){setUnread(0);setItems(list=>list.map(item=>({...item,isRead:true})));}await load({quiet:true});}catch(e){notify(e.message,'error');}finally{action.current=false;if(alive.current)setBusy(false);}};
  return <div className="hp-notifications" ref={root}>
    <button ref={trigger} type="button" className="hp-notifications__bell" aria-label={`Thông báo${unread?`, ${unread} chưa đọc`:''}`} aria-expanded={open} aria-controls="hp-notification-panel" onClick={()=>{setOpen(v=>!v);if(!open)load({quiet:true});}} title="Thông báo"><Bell size={20}/>{unread>0&&<span className="hp-notifications__badge">{unread>99?'99+':unread}</span>}</button>
    {open&&<section id="hp-notification-panel" className="hp-notifications__panel" aria-label="Thông báo">
      <header className="hp-notifications__header"><div><h2>Thông báo</h2><p>{unread?`${unread} thông báo chưa đọc`:'Bạn đã xem tất cả thông báo'}</p></div><button type="button" aria-label="Đóng thông báo" onClick={()=>{setOpen(false);trigger.current?.focus();}}><X size={18}/></button></header>
      <div className="hp-notifications__toolbar"><div role="group" aria-label="Lọc thông báo"><button type="button" aria-pressed={!onlyUnread} onClick={()=>{setOnlyUnread(false);setPage(1);}}>Tất cả</button><button type="button" aria-pressed={onlyUnread} onClick={()=>{setOnlyUnread(true);setPage(1);}}>Chưa đọc</button></div><button type="button" disabled={busy||!unread} onClick={markAll}><CheckCheck size={15}/> Đọc tất cả</button></div>
      {error&&<div className="hp-notifications__error" role="alert">{error}<button type="button" onClick={()=>load()}><RefreshCw size={14}/> Thử lại</button></div>}
      <div className="hp-notifications__list" aria-busy={loading}>
        {loading?<div className="hp-notifications__empty">Đang tải thông báo...</div>:!items.length?<div className="hp-notifications__empty"><BellOff size={28}/><strong>{onlyUnread?'Không có thông báo chưa đọc':'Chưa có thông báo'}</strong><span>Những cập nhật mới sẽ xuất hiện tại đây.</span></div>:items.map(item=>{const Icon=item.type==='order'?Package:MessageCircle;return <button type="button" disabled={busy} key={item.id} className={`hp-notifications__item ${item.isRead?'':'is-unread'}`} onClick={()=>mark(item)}><span className="hp-notifications__icon"><Icon size={19}/></span><span className="hp-notifications__copy"><strong>{item.title}</strong><span>{item.message}</span><small>{displayDate(item.createdAt)}</small></span>{!item.isRead&&<span className="hp-notifications__dot" aria-label="Chưa đọc"/>}</button>})}
      </div>
      {totalPages>1&&<footer className="hp-notifications__paging"><button type="button" aria-label="Trang trước" disabled={page===1||loading} onClick={()=>setPage(n=>n-1)}><ChevronLeft size={16}/></button><span>{page}/{totalPages}</span><button type="button" aria-label="Trang sau" disabled={page===totalPages||loading} onClick={()=>setPage(n=>n+1)}><ChevronRight size={16}/></button></footer>}
    </section>}
  </div>;
}
