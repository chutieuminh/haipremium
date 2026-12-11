import { ServerPagination } from '../shared/ServerPagination.jsx';
import { useEffect, useMemo, useState } from 'react';

import { CheckCircle2, Eye, EyeOff, Info, Layers, Package, Plus, Search, ShieldCheck, Tag, Tags, X } from 'lucide-react';
import { api, assetUrl, getAllPages } from "../../../services/api/client";
import { formatCurrency } from "../../catalog/productData";
import { warrantyLabel } from '../../catalog/packageDisplay';
import { extractApiError } from "../../auth/authValidation";

import { confirmAction } from '../shared/confirmAction';
import { AdminActionMenu, AdminCrudModal, Field } from '../shared/Shared';
import { kpiTilt, ACCOUNT_TYPES, calcDiscountPercent } from './packages.helpers.js';
import PackageDetailModal from './PackageDetailModal.jsx';
import PackageDescriptionEditor from './PackageDescriptionEditor.jsx';

export function PackagesAdminCrud({ serverMeta,serverLoading,setServerPage,setServerQuery,data = [], products = [], reload, notify, refreshBase }) {
  const initial = {
    productId: products[0]?.id || '',
    name: '',
    duration: '1 tháng',
    accountType: 'Tài khoản riêng',
    description: '',
    originalPrice: '',
    salePrice: '',
    costPrice: '',
    warrantyDays: 30,
    warrantyMode: 'days',
    sharedUsers: '',
    sortOrder: 0,
    isActive: true,
    components: [],
  };

  const [form, setForm] = useState(initial);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formTab, setFormTab] = useState('basic');
  const [statusFilter, setStatusFilter] = useState('all');
  const [packageQuery, setPackageQuery] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('all');
  const [sortBy, setSortBy] = useState('product');
  const [comboQuery, setComboQuery] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [allComponents,setAllComponents]=useState([]);
  const [componentsLoading,setComponentsLoading]=useState(false);
  const [componentsError,setComponentsError]=useState('');
  useEffect(()=>{
    if(!formOpen || formTab!=='combo')return;
    let active=true;setComponentsLoading(true);setComponentsError('');
    getAllPages('/admin/packages?limit=100',{auth:true}).then(p=>{if(active)setAllComponents(p.data);}).catch(e=>{if(active)setComponentsError(e.message);}).finally(()=>{if(active)setComponentsLoading(false);});
    return()=>{active=false;};
  },[formOpen,formTab]);

  useEffect(() => {
    if (!form.productId && products[0]) {
      setForm((current) => ({ ...current, productId: products[0].id }));
    }
  }, [products, form.productId]);

  const stats = useMemo(() => {
    if(serverMeta?.summary) return serverMeta.summary;
    let active = 0;
    let inactive = 0;
    let combo = 0;
    for (const item of data) {
      if (item.isActive === false) inactive += 1;
      else active += 1;
      if ((item.components || []).length > 0) combo += 1;
    }
    return { total: data.length, active, inactive, combo };
  }, [data,serverMeta]);

  const productFilters = useMemo(() => {
    if(serverMeta?.summary?.productCounts) return products.filter(p=>serverMeta.summary.productCounts[p.id]).map(p=>({id:String(p.id),name:p.name,logo:p.logo,count:serverMeta.summary.productCounts[p.id]})).sort((a,b)=>a.name.localeCompare(b.name,'vi'));
    const productMap = new Map();
    data.forEach((item) => {
      const key = String(item.product?.id || item.productId || 'unknown');
      if (!productMap.has(key)) {
        productMap.set(key, {
          id: key,
          name: item.product?.name || 'Chưa gắn sản phẩm',
          logo: item.product?.logo || '',
          count: 0,
        });
      }
      productMap.get(key).count += 1;
    });
    return Array.from(productMap.values()).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [data,serverMeta,products]);

  useEffect(() => {
    const timer = setTimeout(() => setServerQuery?.(statusFilter, sortBy, packageQuery.trim(), selectedProductId), 200);
    return () => clearTimeout(timer);
  }, [statusFilter, sortBy, packageQuery, selectedProductId, setServerQuery]);
  const pageRows = data;
  const pageControls = <ServerPagination meta={serverMeta} loading={serverLoading} onPage={setServerPage} />;

  const groupedPackages = useMemo(() => {
    const groups = new Map();
    pageRows.forEach((item) => {
      const key = String(item.product?.id || item.productId || 'unknown');
      if (!groups.has(key)) {
        groups.set(key, {
          id: key,
          name: item.product?.name || 'Chưa gắn sản phẩm',
          logo: item.product?.logo || '',
          items: [],
        });
      }
      groups.get(key).items.push(item);
    });
    return Array.from(groups.values()).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [pageRows]);

  const reset = () => {
    setEditing(null);
    setViewing(null);
    setFormOpen(false);
    setComboQuery('');
    setForm({ ...initial, productId: products[0]?.id || '' });
  };

  const create = () => {
    if (!products.length) {
      notify('Cần có ít nhất một sản phẩm trước khi tạo gói.', 'error');
      return;
    }
    setEditing(null);
    setViewing(null);
    setFormTab('basic');
    setComboQuery('');
    setForm({ ...initial, productId: products[0]?.id || '' });
    setFormOpen(true);
  };

  const view = (item) => {
    setViewing(item);
    setEditing(null);
    setFormOpen(false);
  };

  const edit = (item) => {
    setEditing(item);
    setViewing(null);
    setFormTab('basic');
    setComboQuery('');
    setFormOpen(true);
    setForm({
      productId: item.productId || item.product?.id || '',
      name: item.name || '',
      duration: item.duration || '',
      accountType: item.accountType || 'Tài khoản riêng',
      description: item.description || '',
      originalPrice: item.originalPrice ? item.originalPrice : '',
      salePrice: item.salePrice || 0,
      costPrice: item.costPrice ?? '',
      warrantyDays: item.warrantyDays ?? 30,
      warrantyMode: item.warrantyMode || (Number(item.warrantyDays) ? (/bảo hành\s+trọn\s+(gói|thời hạn)/i.test(item.name||'')?'full':'days') : 'none'),
      sharedUsers: item.sharedUsers || '',
      sortOrder: item.sortOrder ?? 0,
      isActive: item.isActive !== false,
      components: (item.components || []).map((component) => ({
        packageId: String(component.packageId),
        quantity: component.quantity || 1,
      })),
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    if(String(form.salePrice).trim()===''){notify('Vui lòng nhập giá bán.','error');return;}
    const formPayload = {
      ...form,
      productId: Number(form.productId),
      name: String(form.name || '').trim(),
      duration: String(form.duration || '').trim(),
      description: String(form.description || '').trim(),
      originalPrice: Number(form.originalPrice || 0),
      salePrice: Number(form.salePrice || 0),
      costPrice: String(form.costPrice).trim()===''?null:Number(form.costPrice),
      warrantyDays: form.warrantyMode==='none'?0:Number(form.warrantyDays || 0),
      sortOrder: Number(form.sortOrder || 0),
      sharedUsers: form.accountType==='Tài khoản dùng chung'?String(form.sharedUsers||'').trim():null,
      components: (form.components || []).map((component) => ({
        packageId: Number(component.packageId),
        quantity: Number(component.quantity || 1),
      })),
    };
    if (!Number.isSafeInteger(formPayload.productId) || formPayload.productId < 1) {
      notify('Vui lòng chọn sản phẩm cho gói.', 'error');
      return;
    }
    if (editing && formPayload.productId !== Number(editing.productId || editing.product?.id)) {
      notify('Không thể chuyển gói hiện có sang sản phẩm khác.', 'error');
      return;
    }
    if (!formPayload.name || formPayload.name.length > 200 || !formPayload.duration || formPayload.duration.length > 80) {
      notify('Tên gói và thời hạn không được để trống hoặc vượt quá giới hạn.', 'error');
      return;
    }
    if (!ACCOUNT_TYPES.includes(formPayload.accountType)) {
      notify('Loại tài khoản không hợp lệ.', 'error');
      return;
    }
    if (!Number.isFinite(formPayload.salePrice) || formPayload.salePrice < 0
      || !Number.isFinite(formPayload.originalPrice) || formPayload.originalPrice < 0) {
      notify('Giá bán và giá gốc phải là số không âm.', 'error');
      return;
    }
    if (formPayload.originalPrice > 0 && formPayload.originalPrice < formPayload.salePrice) {
      notify('Giá gốc không được nhỏ hơn giá bán.', 'error');
      return;
    }
    if (!Number.isSafeInteger(formPayload.warrantyDays) || formPayload.warrantyDays < 0 || (form.warrantyMode === 'days' && formPayload.warrantyDays === 0)) {
      notify(form.warrantyMode === 'days' ? 'Số ngày bảo hành phải lớn hơn 0.' : 'Số ngày bảo hành phải là số nguyên không âm.', 'error');
      return;
    }
    if (formPayload.components.length > 12) {
      notify('Một gói combo chỉ được ghép tối đa 12 gói thành phần.', 'error');
      return;
    }
    if (formPayload.components.some((component) => !Number.isSafeInteger(component.packageId)
      || component.packageId < 1 || !Number.isSafeInteger(component.quantity)
      || component.quantity < 1 || component.quantity > 99)) {
      notify('Thông tin gói combo chưa hợp lệ.', 'error');
      return;
    }
    try {
      const result = editing
        ? await api.put(`/admin/packages/${editing.id}`, formPayload, { auth: true })
        : await api.post('/admin/packages', formPayload, { auth: true });
      notify(result.message);
      reset();
      await Promise.all([reload(), refreshBase?.()]);
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const toggleActive = async (item) => {
    setBusyId(item.id);
    try {
      const nextActive = item.isActive === false;
      const payload = await api.put(`/admin/packages/${item.id}`, { isActive: nextActive }, { auth: true });
      notify(payload.message);
      setViewing((current) => (current?.id === item.id ? { ...current, isActive: nextActive } : current));
      await Promise.all([reload(), refreshBase?.()]);
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (item) => {
    if (!(await confirmAction(`Xóa gói ${item.name}? Gói sẽ không còn hiển thị; lịch sử đơn hàng vẫn được giữ lại.`))) return;
    setBusyId(item.id);
    try {
      const payload = await api.delete(`/admin/packages/${item.id}`, { auth: true });
      notify(payload.message);
      setViewing(null);
      await Promise.all([reload(), refreshBase?.()]);
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const selectedComponents = useMemo(
    () => new Map((form.components || []).map((component) => [String(component.packageId), component])),
    [form.components],
  );

  const componentOptions = useMemo(() => {
    const q = comboQuery.trim().toLowerCase();
    const list = allComponents.filter((item) => {
      const id = String(item.id);
      const isSelected = selectedComponents.has(id);
      if (!item.isActive && !isSelected) return false;
      if (String(item.productId || item.product?.id) === String(form.productId)) return false;
      if ((item.components || []).length > 0) return false;
      if (!q) return true;
      return `${item.product?.name || ''} ${item.name || ''}`.toLowerCase().includes(q);
    });
    const knownIds = new Set(list.map((item) => String(item.id)));
    // Include any already-attached deleted/hidden components so admin can uncheck them.
    for (const [id, comp] of selectedComponents.entries()) {
      if (!knownIds.has(id)) {
        const snapshot = (editing?.components || []).find((c) => String(c.packageId) === id);
        list.unshift({
          id,
          isActive: false,
          name: snapshot?.packageName || `Gói #${id}`,
          salePrice: 0,
          product: { name: snapshot?.productName || 'Gói đã ẩn/xóa' },
          quantity: comp.quantity,
        });
      }
    }
    return list;
  }, [allComponents, form.productId, comboQuery, selectedComponents, editing]);

  const toggleComponent = (packageId) => {
    const key = String(packageId);
    const next = new Map(selectedComponents);
    if (next.has(key)) next.delete(key);
    else {
      if (next.size >= 12) {
        notify('Một gói combo chỉ được ghép tối đa 12 gói thành phần.', 'error');
        return;
      }
      next.set(key, { packageId: key, quantity: 1 });
    }
    setForm({ ...form, components: [...next.values()] });
  };

  const setComponentQuantity = (packageId, quantity) => {
    const key = String(packageId);
    const qty = Math.min(99, Math.max(1, Number(quantity) || 1));
    setForm((current) => ({
      ...current,
      components: (current.components || []).map((c) => (String(c.packageId) === key ? { ...c, quantity: qty } : c)),
    }));
  };

  const kpiCards = [
    {
      key: 'all',
      icon: Tags,
      tone: 'brand',
      label: 'Tổng gói sản phẩm',
      value: stats.total,
      sub: `${productFilters.length} sản phẩm đang có gói`,
    },
    {
      key: 'active',
      icon: CheckCircle2,
      tone: 'emerald',
      label: 'Đang bật',
      value: stats.active,
      sub: 'Đang mở bán trên cửa hàng',
    },
    {
      key: 'inactive',
      icon: EyeOff,
      tone: 'amber',
      label: 'Đang ẩn',
      value: stats.inactive,
      sub: stats.inactive > 0 ? 'Tạm ngừng hiển thị' : 'Tất cả đang bật',
    },
    {
      key: 'combo',
      icon: Layers,
      tone: 'sky',
      label: 'Gói Combo',
      value: stats.combo,
      sub: 'Gói gộp nhiều dịch vụ',
    },
  ];

  const filterTabs = [
    ['all', 'Tất cả', stats.total],
    ['active', 'Đang bật', stats.active],
    ['inactive', 'Đã ẩn', stats.inactive],
    ['combo', 'Combo', stats.combo],
  ];

  const renderPackageRow = (item, showProductName = false) => {
    const isActive = item.isActive !== false;
    const isCombo = (item.components || []).length > 0;
    const discountPct = calcDiscountPercent(item.originalPrice, item.salePrice);
    const isBusy = busyId === item.id;

    return (
      <article
        key={item.id}
        className={`ap-row apk-row ${isActive ? '' : 'is-hidden'}`}
        role="button"
        tabIndex={0}
        onClick={() => view(item)}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            view(item);
          }
        }}
      >
        <div className="apk-cell-name">
          <div className="ap-cell-product__title">
            <strong title={item.name}>{item.name}</strong>
            {isCombo && <span className="ap-badge-pill">Combo {item.components.length} gói</span>}
          </div>
          <small>
            {showProductName && item.product?.name ? `${item.product.name} · ` : ''}
            {item.duration || '-'} · {item.accountType || '-'} · {warrantyLabel(item)}
          </small>
        </div>
        <div className="ap-cell-price">
          <div className="ap-cell-price__main">
            <strong>{formatCurrency(item.salePrice)}</strong>
            {Number(item.originalPrice || 0) > Number(item.salePrice || 0) && <del>{formatCurrency(item.originalPrice)}</del>}
          </div>
          {discountPct > 0 ? <small className="ao-discount-tag">Giảm {discountPct}%</small> : <small>Giá niêm yết</small>}
        </div>
        <div className="ap-cell-status">
          <span className={`status-badge ${isActive ? 'status-badge--completed' : 'status-badge--cancelled'}`}>
            {isActive ? 'Đang bật' : 'Đã ẩn'}
          </span>
        </div>
        <div className="ap-cell-actions" onClick={(event) => event.stopPropagation()}>
          <button
            type="button"
            className={`ao-quick-btn ${isActive ? 'ao-quick-btn--view' : 'ao-quick-btn--confirm'} pressable`}
            disabled={isBusy}
            onClick={() => toggleActive(item)}
            title={isActive ? 'Ẩn gói khỏi cửa hàng' : 'Bật lại gói trên cửa hàng'}
          >
            {isActive ? <EyeOff size={13} /> : <Eye size={13} />}
            {isActive ? 'Ẩn' : 'Bật'}
          </button>
          <AdminActionMenu
            items={[
              { label: 'Xem thông tin', icon: Info, onClick: () => view(item) },
              { label: 'Sửa', onClick: () => edit(item) },
                { label: isActive ? 'Ẩn gói' : 'Bật lại gói', onClick: () => toggleActive(item) },
                { label: 'Xóa gói sản phẩm', danger: true, onClick: () => remove(item) },
            ]}
          />
        </div>
      </article>
    );
  };

  const modalDiscountPct = calcDiscountPercent(form.originalPrice, form.salePrice);

  return (
    <>
      <div className="ap-workspace">
        <div className="ao-kpi-grid">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            const selected = statusFilter === card.key;
            return (
              <article
                key={card.key}
                className={`ao-kpi-card ao-kpi-card--${card.tone} tactile-3d is-resting ${selected ? 'is-selected' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => setStatusFilter(card.key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setStatusFilter(card.key);
                  }
                }}
                {...kpiTilt}
              >
                <span className="ao-kpi-card__icon"><Icon size={20} /></span>
                <div className="ao-kpi-card__body">
                  <small>{card.label}</small>
                  <strong>{card.value}</strong>
                  <span>{card.sub}</span>
                </div>
              </article>
            );
          })}
        </div>

        <section className="admin-panel ao-panel">
          <div className="admin-panel__head ao-panel__head">
            <div>
              <h2>Danh sách gói sản phẩm</h2>
              <p>Nhấn vào bất kỳ gói nào để xem chi tiết, hoặc bật/ẩn nhanh ở cột thao tác.</p>
            </div>
            <button className="button button--primary pressable" type="button" onClick={create}>
              <Plus size={16} /> Thêm gói mới
            </button>
          </div>

          <div className="ao-toolbar ap-toolbar">
            <div className="sp-filter-pills" role="tablist" aria-label="Lọc trạng thái gói">
              {filterTabs.map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === key}
                  className={statusFilter === key ? 'is-active' : ''}
                  onClick={() => setStatusFilter(key)}
                >
                  {label}
                  <span>{count}</span>
                </button>
              ))}
            </div>

            <div className="ap-toolbar__right">
              <div className="apk-inline-search">
                <Search size={15} />
                <input
                  value={packageQuery}
                  onChange={(event) => setPackageQuery(event.target.value)}
                  placeholder="Tìm tên gói, loại TK..."
                  aria-label="Tìm kiếm gói sản phẩm"
                />
                {packageQuery && (
                  <button type="button" onClick={() => setPackageQuery('')} aria-label="Xóa từ khóa">
                    <X size={13} />
                  </button>
                )}
              </div>

              <label className="ao-sort-select">
                <span>Sản phẩm</span>
                <select
                  value={selectedProductId}
                  onChange={(event) => setSelectedProductId(event.target.value)}
                  aria-label="Lọc theo sản phẩm"
                >
                  <option value="all">Tất cả ({stats.total})</option>
                  {productFilters.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} ({product.count})
                    </option>
                  ))}
                </select>
              </label>

              <label className="ao-sort-select">
                <span>Sắp xếp</span>
                <select
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value)}
                  aria-label="Sắp xếp gói sản phẩm"
                >
                  <option value="product">Nhóm theo sản phẩm</option>
                  <option value="price_asc">Giá thấp đến cao</option>
                  <option value="price_desc">Giá cao đến thấp</option>
                  <option value="warranty">Bảo hành lâu nhất</option>
                </select>
              </label>
            </div>
          </div>

          {pageRows.length === 0 ? (
            <div className="admin-empty-box">
              <Package size={26} />
              <strong>Không tìm thấy gói sản phẩm phù hợp</strong>
              <span>Thử đổi bộ lọc hoặc tạo gói mới cho sản phẩm.</span>
            </div>
          ) : sortBy === 'product' ? (
            <div className="ap-groups">
              {groupedPackages.map((group) => (
                <section key={group.id} className="ap-group">
                  <header className="ap-group__head">
                    <div className="ap-group__title">
                      {group.logo ? (
                        <img src={assetUrl(group.logo)} alt="" className="apk-group-logo" />
                      ) : (
                        <span className="ap-group__dot" style={{ background: '#2445b5' }} />
                      )}
                      <h3>{group.name}</h3>
                    </div>
                    <span className="ap-group__count">{group.items.length} gói</span>
                  </header>
                  <div className="ap-table-wrap">
                    <div className="ap-table-head">
                      <span>Tên gói &amp; thông số</span>
                      <span>Giá bán</span>
                      <span>Trạng thái</span>
                      <span>Thao tác</span>
                    </div>
                    <div className="ap-rows">
                      {group.items.map((item) => renderPackageRow(item, false))}
                    </div>
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="ap-table-wrap ap-table-wrap--standalone">
              <div className="ap-table-head">
                <span>Tên gói &amp; thông số</span>
                <span>Giá bán</span>
                <span>Trạng thái</span>
                <span>Thao tác</span>
              </div>
              <div className="ap-rows">
                {pageRows.map((item) => renderPackageRow(item, true))}
              </div>
            </div>
          )}
        {pageControls}
        </section>
      </div>

      {viewing && (
        <PackageDetailModal
          item={viewing}
          onClose={() => setViewing(null)}
          onEdit={edit}
          onToggle={toggleActive}
            onDelete={remove}
        />
      )}

      {formOpen && (
        <AdminCrudModal
          title={editing ? 'Chỉnh sửa gói sản phẩm' : 'Thêm gói sản phẩm mới'}
          description={editing ? `${editing.product?.name || ''} · ${editing.name}` : 'Thiết lập thời hạn, giá bán và thành phần combo (nếu có).'}
          submitLabel={editing ? 'Lưu thay đổi' : 'Thêm gói'}
          className="ao-order-crud-modal ap-crud-modal"
          onClose={reset}
          onSubmit={submit}
        >
          <div className="ap-modal-content">
            <div className="ap-modal-tabs apk-modal-tabs" role="tablist" aria-label="Nhóm thông tin gói">
              <button
                type="button"
                role="tab"
                aria-selected={formTab === 'basic'}
                className={formTab === 'basic' ? 'is-active' : ''}
                onClick={() => setFormTab('basic')}
              >
                <Tag size={14} />
                <span>Thông tin &amp; Giá</span>
              </button>
              <button type="button" role="tab" aria-selected={formTab==='description'} className={formTab==='description'?'is-active':''} onClick={()=>setFormTab('description')}>
                <Info size={14}/><span>Mô tả gói</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={formTab === 'combo'}
                className={formTab === 'combo' ? 'is-active' : ''}
                onClick={() => setFormTab('combo')}
              >
                <Layers size={14} />
                <span>Thành phần Combo ({form.components.length})</span>
              </button>
            </div>

            {formTab === 'basic' && (
              <div className="ap-tab-pane">
                <div className="ap-inline-2">
                  <Field label="Sản phẩm">
                    <select
                      value={form.productId}
                      disabled={Boolean(editing)}
                      onChange={(e) => setForm({ ...form, productId: e.target.value, components: [] })}
                    >
                      {products.map((item) => (
                        <option key={item.id} value={item.id}>{item.name}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Tên gói">
                    <input
                      required
                      maxLength={200}
                      value={form.name}
                      placeholder="VD: Dùng chung 2–4 người, Bảo hành trọn gói..."
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                  </Field>
                </div>

                <div className="ap-inline-3">
                  <Field label="Thời hạn">
                    <input
                      required
                      maxLength={80}
                      value={form.duration}
                      placeholder="VD: 1 tháng"
                      onChange={(e) => setForm({ ...form, duration: e.target.value })}
                    />
                  </Field>
                  <Field label="Loại tài khoản">
                    <select
                      value={form.accountType}
                      onChange={(e) => setForm({ ...form, accountType: e.target.value })}
                    >
                      {ACCOUNT_TYPES.map((value) => (
                        <option key={value} value={value}>{value}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Hình thức bảo hành">
                    <select value={form.warrantyMode} onChange={e=>setForm({...form,warrantyMode:e.target.value})}>
                      <option value="none">Không bảo hành</option><option value="days">Theo số ngày</option><option value="full">Trọn thời hạn sử dụng</option>
                    </select>
                  </Field>
                  {form.warrantyMode==='days'&&<Field label="Bảo hành (ngày)">
                    <input
                      type="number"
                      min="1"
                      max="4294967295"
                      step="1"
                      required
                      value={form.warrantyDays}
                      onChange={(e) => setForm({ ...form, warrantyDays: e.target.value })}
                    />
                  </Field>}
                </div>
                <div className="ap-inline-2">
                  {form.accountType==='Tài khoản dùng chung'&&<Field label="Số người dùng chung (không bắt buộc)"><input value={form.sharedUsers} maxLength={40} placeholder="VD: 2–4 người" onChange={e=>setForm({...form,sharedUsers:e.target.value})}/></Field>}
                  <Field label="Thứ tự hiển thị (số nhỏ đứng trước)"><input type="number" min="0" step="1" required value={form.sortOrder} onChange={e=>setForm({...form,sortOrder:e.target.value})}/></Field>
                </div>

                <div className="ap-inline-3">
                  <Field label="Giá bán (VNĐ)">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={form.salePrice}
                      onChange={(e) => setForm({ ...form, salePrice: e.target.value })}
                    />
                  </Field>
                  <Field label="Giá vốn (VND, nội bộ)"><input type="number" min="0" step="0.01" value={form.costPrice} placeholder="Chưa xác định" onChange={e=>setForm({...form,costPrice:e.target.value})}/></Field>
                  <Field label="Giá gốc (không bắt buộc)">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.originalPrice}
                      onChange={(e) => setForm({ ...form, originalPrice: e.target.value })}
                    />
                  </Field>
                  <div className="form-field">
                    <span>Trạng thái bán</span>
                    <label className={`ap-toggle-pill apk-full-toggle ${form.isActive ? 'is-on' : ''}`}>
                      <input
                        type="checkbox"
                        checked={form.isActive}
                        onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                      />
                      <span>{form.isActive ? 'Đang bật bán' : 'Đang tạm ẩn'}</span>
                    </label>
                  </div>
                </div>

                {modalDiscountPct > 0 && (
                  <div className="ao-order-preview">
                    <span>
                      <ShieldCheck size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
                      Khách tiết kiệm so với giá gốc ({formatCurrency(Number(form.originalPrice) - Number(form.salePrice))})
                    </span>
                    <strong>Giảm {modalDiscountPct}%</strong>
                  </div>
                )}

              </div>
            )}

            {formTab==='description'&&<div className="ap-tab-pane"><PackageDescriptionEditor value={form.description} onChange={description=>setForm(current=>({...current,description}))}/></div>}

            {formTab === 'combo' && (
              <div className="ap-tab-pane">
                {componentsLoading&&<p role="status">Đang tải toàn bộ gói sản phẩm...</p>}
                {componentsError&&<p role="alert">{componentsError}</p>}
                <div className="apk-combo-bar">
                  <div className="apk-inline-search apk-inline-search--wide">
                    <Search size={15} />
                    <input
                      value={comboQuery}
                      onChange={(e) => setComboQuery(e.target.value)}
                      placeholder="Tìm gói thường để ghép vào combo..."
                    />
                    {comboQuery && (
                      <button type="button" onClick={() => setComboQuery('')} aria-label="Xóa tìm kiếm">
                        <X size={13} />
                      </button>
                    )}
                  </div>
                  <small>Bỏ chọn tất cả nếu đây là gói đơn bình thường.</small>
                </div>

                {componentOptions.length === 0 ? (
                  <div className="admin-empty-box">
                    <Layers size={22} />
                    <strong>Chưa có gói thành phần phù hợp</strong>
                    <span>Chỉ các gói đơn đang bật của sản phẩm khác mới ghép được vào combo.</span>
                  </div>
                ) : (
                  <div className="apk-combo-grid">
                    {componentOptions.map((item) => {
                      const id = String(item.id);
                      const selected = selectedComponents.get(id);
                      const checked = Boolean(selected);
                      return (
                        <div key={id} className={`apk-combo-option ${checked ? 'is-selected' : ''}`}>
                          <label className="apk-combo-option__main">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleComponent(id)}
                            />
                            <div>
                              <strong>
                                {item.product?.name}
                                {!item.isActive && <span className="ap-badge-pill hp-admin-badge-gap">Đã ẩn</span>}
                              </strong>
                              <small>{item.name}{item.salePrice ? ` · ${formatCurrency(item.salePrice)}` : ''}</small>
                            </div>
                          </label>
                          {checked && (
                            <input
                              type="number"
                              min="1"
                              max="99"
                              step="1"
                              aria-label={`Số lượng ${item.name}`}
                              value={selected.quantity || 1}
                              onChange={(e) => setComponentQuantity(id, e.target.value)}
                              className="apk-combo-option__qty"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </AdminCrudModal>
      )}
    </>
  );
}
