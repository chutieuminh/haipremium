import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Copy, Package, RefreshCw, Search, ClipboardList, Clock3, CheckCircle2, XCircle } from 'lucide-react';
import { api, assetUrl } from "../../../services/api/client";
import { invalidateOrderHistory, ordersApi } from '../../../services/api/orders';
import { useCatalog } from '../../catalog/CatalogContext';
import { getSupportLinks } from '../../../shared/constants/contact';
import ConfirmDialog from '../../../shared/components/ConfirmDialog';
import { formatCurrency } from "../../catalog/productData";
import { ORDER_STATES, orderState, orderLabel, displayDate, summarizeOrders, buildOrderSupportMessage } from "../orderHistory";

const PAGE_SIZE=8;
const EMPTY_ORDERS = [];
const EMPTY_SUMMARY = summarizeOrders(EMPTY_ORDERS);
const statusIcon={pending:Clock3,processing:RefreshCw,completed:CheckCircle2,cancelled:XCircle,unknown:ClipboardList};
function Status({order}) {
  const state=orderState(order.orderStatus), Icon=statusIcon[state];
  return <span className={`oh-status oh-status--${state}`}><Icon size={14} aria-hidden="true"/>{orderLabel(order)}</span>;
}
function Progress({order}) {
  const state=orderState(order.orderStatus);
  if(state==='cancelled'||state==='unknown')return <div className="oh-progress-closed"><XCircle size={18}/>{state==='unknown'?'Trạng thái đơn chưa xác định.': 'Đơn hàng đã đóng, không tiếp tục xử lý.'}</div>;
  const current={pending:0,processing:1,completed:2}[state];
  return <ol className="oh-progress" aria-label="Tiến độ đơn hàng">{['Đã đặt đơn','Đang xử lý','Hoàn thành'].map((label,i)=><li key={label} className={i<=current?'is-reached':''} aria-current={i===current?'step':undefined}><span>{i<=current?<Check size={14}/>:i+1}</span><small>{label}</small></li>)}</ol>;
}
function OrderDetail({order,onCopy,detailId,onCancel,cancelling}) {
  const { settings } = useCatalog();
  const { zalo: zaloUrl } = getSupportLinks(settings);
  const [copyingSupport, setCopyingSupport] = useState(false);
  const [supportMessage, setSupportMessage] = useState('');

  const contactSupport = async () => {
    const message = buildOrderSupportMessage(order);
    setCopyingSupport(true);
    try {
      await navigator.clipboard.writeText(message);
    } catch {
      setSupportMessage(message);
      return;
    } finally {
      setCopyingSupport(false);
    }
    window.location.assign(zaloUrl);
  };

  return <div className="oh-detail" id={detailId}>
    <Progress order={order}/>
    <div className="oh-detail-grid">
      <div><h4>Thông tin đơn hàng</h4><dl><dt>Mã đơn</dt><dd>{order.orderCode}</dd><dt>Ngày đặt</dt><dd>{displayDate(order.createdAt)}</dd>{order.completedAt&&<><dt>Hoàn thành</dt><dd>{displayDate(order.completedAt)}</dd></>}<dt>Người nhận</dt><dd>{order.customerName||'—'}</dd><dt>Email</dt><dd>{order.customerEmail||'—'}</dd><dt>Điện thoại</dt><dd>{order.customerPhone||'—'}</dd>{order.note&&<><dt>Ghi chú</dt><dd>{order.note}</dd></>}</dl></div>
      <div><h4>Chi tiết sản phẩm</h4><div className="oh-items">{(order.items||[]).map((item,i)=><div key={item.id??i}><div><strong>{item.productName}</strong><small>{item.packageName} · {item.accountType} · SL {item.quantity}</small>{item.components?.length>0&&<small>Combo gồm: {item.components.map(component=>`${component.productName} — ${component.packageName}${component.quantity>1?` × ${component.quantity}`:''}`).join('; ')}</small>}<small>{formatCurrency(item.unitPrice)} / gói</small></div><strong>{formatCurrency(item.lineTotal)}</strong></div>)}</div><dl className="oh-totals"><dt>Tạm tính</dt><dd>{formatCurrency(order.subtotal||0)}</dd><dt>Giảm giá</dt><dd>−{formatCurrency(order.discountAmount||0)}</dd><dt>Tổng tiền</dt><dd className="oh-total">{formatCurrency(order.total||0)}</dd></dl></div>
    </div>
    {zaloUrl && supportMessage && (
      <div className="oh-support-message">
        <p role="status">Hãy sao chép tin nhắn mẫu bên dưới, rồi mở Zalo để dán và gửi.</p>
        <textarea
          aria-label="Tin nhắn hỗ trợ theo đơn hàng"
          value={supportMessage}
          onFocus={(event) => event.currentTarget.select()}
          readOnly
          rows={5}
        />
      </div>
    )}
    <div className="oh-detail-actions">
      {settings.customer_cancel === 'true' && order.orderStatus === 'pending' && (
        <button type="button" className="oh-button" disabled={cancelling} onClick={() => onCancel(order)}>
          {cancelling ? 'Đang hủy...' : 'Hủy đơn'}
        </button>
      )}
      <button type="button" className="oh-button" onClick={() => onCopy(order.orderCode)}>
        <Copy size={15}/> Sao chép mã
      </button>
      {zaloUrl && (supportMessage ? (
        <a className="oh-button oh-button--zalo" href={zaloUrl} target="_blank" rel="noreferrer">
          <img src="/assets/zalo_icon.svg" alt="" width="16" height="16"/> Mở Zalo
        </a>
      ) : (
        <button type="button" className="oh-button oh-button--zalo" disabled={copyingSupport} onClick={contactSupport}>
          <img src="/assets/zalo_icon.svg" alt="" width="16" height="16"/>
          {copyingSupport ? 'Đang sao chép…' : 'Sao chép tin nhắn và mở Zalo'}
        </button>
      ))}
    </div>
  </div>;
}
export default function OrderHistory({ notify, initialOrderCode = null }) {
  const [query,setQuery]=useState(''),[status,setStatus]=useState('all'),[period,setPeriod]=useState('all'),[sort,setSort]=useState('newest'),[page,setPage]=useState(1),[expanded,setExpanded]=useState(null);
  const [remote,setRemote]=useState(null),[remoteLoading,setRemoteLoading]=useState(true),[remoteError,setRemoteError]=useState(''),[version,setVersion]=useState(0);
  const [cancellingCode,setCancellingCode]=useState('');
  const [confirmCancelOrder,setConfirmCancelOrder]=useState(null);
  const orders = remote?.data || EMPTY_ORDERS;
  const refresh = () => setVersion((value) => value + 1);
  useEffect(()=>{if(initialOrderCode){setQuery(initialOrderCode);setPage(1);setStatus('all');setPeriod('all');}},[initialOrderCode]);
  useEffect(()=>{
    let active=true;const controller=new AbortController();setRemoteLoading(true);setRemoteError('');
    const timer=setTimeout(()=>ordersApi.page({page,limit:PAGE_SIZE,query,status,period,sort},{signal:controller.signal}).then(result=>{if(active){setRemote(result);const max=result.pagination?.totalPages||1;if(page>max)setPage(max);}}).catch(error=>{if(active)setRemoteError(error.message);}).finally(()=>{if(active)setRemoteLoading(false);}),query?200:0);
    return()=>{active=false;clearTimeout(timer);controller.abort();};
  },[query,status,period,sort,page,version]);
  const openedCode=useRef(null);
  useEffect(()=>{if(!initialOrderCode){openedCode.current=null;return;}if(openedCode.current===initialOrderCode)return;const order=orders.find(o=>o.orderCode===initialOrderCode);if(order){openedCode.current=initialOrderCode;setQuery(initialOrderCode);setStatus('all');setPeriod('all');setPage(1);setExpanded(order.id);}},[initialOrderCode,orders]);
  const summary = remote?.pagination?.summary || EMPTY_SUMMARY;
  const totalItems = remote?.pagination?.totalItems || 0;
  const totalPages = remote?.pagination?.totalPages || 1;
  const currentPage = remote?.pagination?.page || Math.min(page, totalPages);
  const cancel=async order=>{
    if(!order||cancellingCode)return;
    setCancellingCode(order.orderCode);
    try{
      await api.patch('/orders/'+encodeURIComponent(order.orderCode)+'/cancel',{}, {auth:true});
      invalidateOrderHistory();
      setConfirmCancelOrder(null);
      notify('Đã hủy đơn hàng.');
      refresh();
    }catch(e){
      notify(e.message,'error');
    }finally{
      setCancellingCode('');
    }
  };
  const reset=()=>{setQuery('');setStatus('all');setPeriod('all');setSort('newest');setPage(1);};
  const copy=async code=>{try{await navigator.clipboard.writeText(code);notify('Đã sao chép mã đơn hàng.');}catch{notify('Không thể sao chép tự động. Hãy chọn và sao chép mã đơn.', 'error');}};
  return <div className="oh-root">
    <div className="oh-summary"><div><span>Tổng đơn hàng</span><strong>{summary.counts.all}</strong></div><div><span>Đang hoạt động</span><strong>{summary.counts.pending+summary.counts.processing}</strong></div><div><span>Hoàn thành</span><strong>{summary.counts.completed}</strong></div><div><span>Tổng chi tiêu</span><strong>{formatCurrency(summary.spent)}</strong></div></div>
    <div className="oh-tabs" role="group" aria-label="Lọc trạng thái">{ORDER_STATES.map(s=><button type="button" key={s.value} className={status===s.value?'is-active':''} aria-pressed={status===s.value} onClick={()=>{setStatus(s.value);setPage(1);}}>{s.label}<span>{summary.counts[s.value]}</span></button>)}</div>
    <div className="oh-filters"><label className="oh-search"><Search size={17}/><input aria-label="Tìm kiếm đơn hàng" placeholder="Tìm mã đơn, sản phẩm hoặc gói..." value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/></label><select aria-label="Khoảng thời gian" value={period} onChange={e=>{setPeriod(e.target.value);setPage(1);}}><option value="all">Mọi thời gian</option><option value="7">7 ngày qua</option><option value="30">30 ngày qua</option><option value="90">90 ngày qua</option></select><select aria-label="Sắp xếp" value={sort} onChange={e=>{setSort(e.target.value);setPage(1);}}><option value="newest">Mới nhất</option><option value="oldest">Cũ nhất</option><option value="highest">Giá trị cao nhất</option><option value="lowest">Giá trị thấp nhất</option></select><button type="button" className="oh-button" disabled={remoteLoading} onClick={refresh}><RefreshCw size={16} className={remoteLoading?'oh-spin':undefined}/> {remoteLoading?'Đang cập nhật':'Làm mới'}</button></div>
    {remoteError&&<div className="api-warning" role="alert"><span>{remoteError}</span><button type="button" onClick={refresh}>Thử lại</button></div>}{remoteLoading&&!remote?<div className="loading-panel">Đang tải đơn hàng...</div>:remoteError&&!orders.length?null:!orders.length?<div className="account-placeholder"><Package size={38}/><h3>{summary.counts.all?'Không tìm thấy đơn phù hợp':'Chưa có đơn hàng'}</h3>{summary.counts.all?<button type="button" className="oh-button" onClick={reset}>Xóa bộ lọc</button>:<Link to="/products" className="button button--primary">Xem sản phẩm</Link>}</div>:<div className="oh-list">{orders.map(order=>{const first=order.items?.[0],open=expanded===order.id,detailId=`oh-all-${order.id}`;return <article className="oh-order" key={order.id}><div className="oh-order-row"><div className="oh-product"><div className="oh-logo">{first?.product?.logo?<img src={assetUrl(first.product.logo)} alt="" loading="lazy" onError={e=>{e.currentTarget.src='/assets/brand-icon.svg';}}/>:<Package size={23}/>}</div><div><strong>{first?.productName||'Đơn hàng'}</strong><small>{first?.packageName||'Chi tiết đơn hàng'}{(order.items?.length||0)>1?` +${order.items.length-1} sản phẩm`:''}</small><span className="oh-code">{order.orderCode}</span></div></div><div className="oh-date"><small>Ngày đặt</small><span>{displayDate(order.createdAt)}</span></div><div className="oh-price"><small>Tổng tiền</small><strong>{formatCurrency(order.total)}</strong></div><Status order={order}/><button type="button" className="oh-button oh-view" aria-expanded={open} aria-controls={open?detailId:undefined} onClick={()=>setExpanded(open?null:order.id)}>{open?'Thu gọn':'Chi tiết'}<ChevronDown size={16} className={open?'is-open':''}/></button></div>{open&&<OrderDetail order={order} detailId={detailId} onCopy={copy} onCancel={setConfirmCancelOrder} cancelling={cancellingCode===order.orderCode}/>}</article>})}</div>}
    {totalItems>0&&<div className="oh-pagination"><span>Hiển thị {(currentPage-1)*PAGE_SIZE+1}–{Math.min(currentPage*PAGE_SIZE,totalItems)} / {totalItems} đơn</span><div><button type="button" className="oh-button" aria-label="Trang trước" disabled={remoteLoading||currentPage===1} onClick={()=>{setPage(currentPage-1);setExpanded(null)}}><ChevronLeft size={17}/></button><span>Trang {currentPage}/{totalPages}</span><button type="button" className="oh-button" aria-label="Trang sau" disabled={remoteLoading||currentPage===totalPages} onClick={()=>{setPage(currentPage+1);setExpanded(null)}}><ChevronRight size={17}/></button></div></div>}
    <ConfirmDialog
      open={Boolean(confirmCancelOrder)}
      title={confirmCancelOrder ? `Hủy đơn ${confirmCancelOrder.orderCode}?` : 'Hủy đơn hàng?'}
      message="Đơn hàng sau khi hủy sẽ không thể khôi phục. Bạn có chắc muốn hủy đơn này?"
      confirmLabel={cancellingCode ? 'Đang hủy...' : 'Xác nhận hủy đơn'}
      cancelLabel="Giữ lại đơn"
      danger
      busy={Boolean(cancellingCode)}
      onCancel={() => !cancellingCode && setConfirmCancelOrder(null)}
      onConfirm={() => cancel(confirmCancelOrder)}
    />
  </div>;
}
