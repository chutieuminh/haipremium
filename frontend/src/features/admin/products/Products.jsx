import { useEffect, useMemo, useState } from 'react';

import { CheckCircle2, Eye, EyeOff, ImagePlus, Info, Package, Plus, ShieldCheck, TrendingUp } from 'lucide-react';
import { api, assetUrl } from "../../../services/api/client";
import { formatCurrency } from "../../catalog/productData";

import { confirmAction } from '../shared/confirmAction';
import { AdminActionMenu, AdminCrudModal, Field } from '../shared/Shared';
import { kpiTilt } from './products.helpers.js';
import ProductDetailModal from './ProductDetailModal.jsx';

export function ProductsAdminCrud({ data = [], reload, notify, refreshBase }) {
  const initial = {
    name: '',
    logo: '',
    sortOrder: 0,
    status: 'active',
    warrantyDescription: '',
    usageInstructions: '',
    terms: '',
  };

  const [form, setForm] = useState(initial);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formTab, setFormTab] = useState('basic');
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('sold');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => () => { if (logoPreview) URL.revokeObjectURL(logoPreview); }, [logoPreview]);
  const stats = useMemo(() => {
    let active = 0;
    let hidden = 0;
    let sold = 0;
    let featured = 0;
    for (const item of data) {
      if (item.status === 'active') active += 1;
      else hidden += 1;
      sold += Number(item.soldCount || 0);
      if (item.isFeatured || item.featured || item.isBestSeller || item.badge) featured += 1;
    }
    return { total: data.length, active, hidden, sold, featured };
  }, [data]);

  const visibleProducts = useMemo(() => {
    let list = data;
    if (statusFilter === 'active') list = list.filter((p) => p.status === 'active');
    else if (statusFilter === 'inactive') list = list.filter((p) => p.status !== 'active');

    const copy = [...list];
    copy.sort((a, b) => {
      if (sortBy === 'sold') return Number(b.soldCount || 0) - Number(a.soldCount || 0);
      if (sortBy === 'price_desc') return Number(b.price || b.basePrice || 0) - Number(a.price || a.basePrice || 0);
      if (sortBy === 'price_asc') return Number(a.price || a.basePrice || 0) - Number(b.price || b.basePrice || 0);
      return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
    });
    return copy;
  }, [data, statusFilter, sortBy]);

  const reset = () => {
    setEditing(null);
    setViewing(null);
    setFormOpen(false);
    setLogoFile(null);
    setLogoPreview('');
    setForm({ ...initial });
  };

  const create = () => {
    setEditing(null);
    setViewing(null);
    setLogoFile(null);
    setLogoPreview('');
    setFormTab('basic');
    setForm({ ...initial });
    setFormOpen(true);
  };

  const view = (product) => {
    setViewing(product);
    setEditing(null);
    setFormOpen(false);
  };

  const edit = (product) => {
    setEditing(product);
    setViewing(null);
    setLogoFile(null);
    setLogoPreview('');
    setFormTab('basic');
    setFormOpen(true);
    setForm({
      name: product.name || '',
      logo: product.logo || '',
      sortOrder: product.sortOrder ?? 0,
      status: product.status || 'active',
      warrantyDescription: product.warrantyDescription || product.warranty || '',
      usageInstructions: product.usageInstructions || '',
      terms: product.terms || '',
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    try {
      let body = form;
      if (logoFile) {
        body = new FormData();
        Object.entries(form).forEach(([key, value]) => body.append(key, value == null ? '' : String(value)));
        body.append('logoFile', logoFile);
      }
      const payload = editing
        ? await api.put(`/admin/products/${editing.id}`, body, { auth: true })
        : await api.post('/admin/products', body, { auth: true });
      notify(payload.message);
      reset();
      await Promise.all([reload(), refreshBase?.()]);
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const toggle = async (product) => {
    setBusyId(product.id);
    try {
      const nextStatus = product.status === 'active' ? 'inactive' : 'active';
      const payload = await api.put(`/admin/products/${product.id}`, { status: nextStatus }, { auth: true });
      notify(payload.message);
      setViewing((current) => (current?.id === product.id ? { ...current, status: nextStatus } : current));
      await Promise.all([reload(), refreshBase?.()]);
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (product) => {
    if (!(await confirmAction(`Xóa sản phẩm ${product.name}? Sản phẩm và các gói sẽ không còn hiển thị; lịch sử đơn hàng vẫn được giữ lại.`))) return;
    setBusyId(product.id);
    try {
      const payload = await api.delete(`/admin/products/${product.id}`, { auth: true });
      notify(payload.message);
      setViewing(null);
      await Promise.all([reload(), refreshBase?.()]);
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const kpiCards = [
    {
      key: 'all',
      icon: Package,
      tone: 'brand',
      label: 'Tổng sản phẩm',
      value: stats.total,
      sub: 'Trong toàn bộ cửa hàng',
    },
    {
      key: 'active',
      icon: CheckCircle2,
      tone: 'emerald',
      label: 'Đang hiển thị',
      value: stats.active,
      sub: 'Đang mở bán trên cửa hàng',
    },
    {
      key: 'inactive',
      icon: EyeOff,
      tone: 'amber',
      label: 'Đang ẩn',
      value: stats.hidden,
      sub: stats.hidden > 0 ? 'Tạm ẩn khỏi khách hàng' : 'Tất cả đang hiển thị',
    },
    {
      key: 'sold',
      icon: TrendingUp,
      tone: 'sky',
      label: 'Tổng lượt bán',
      value: stats.sold,
      sub: `${stats.featured} sản phẩm nổi bật`,
    },
  ];

  const filterTabs = [
    ['all', 'Tất cả', stats.total],
    ['active', 'Hiển thị', stats.active],
    ['inactive', 'Đã ẩn', stats.hidden],
  ];

  const renderProductRow = (product) => {
    const isActive = product.status === 'active';
    const salePrice = Number(product.price || product.basePrice || 0);
    const originalPrice = Number(product.originalPrice || 0);
    const isBusy = busyId === product.id;

    return (
      <article
        key={product.id}
        className={`ap-row ${isActive ? '' : 'is-hidden'}`}
        role="button"
        tabIndex={0}
        onClick={() => view(product)}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            view(product);
          }
        }}
      >
        <div className="ap-cell-product">
          <img src={assetUrl(product.logo)} alt="" />
          <div className="ap-cell-product__copy">
            <div className="ap-cell-product__title">
              <strong title={product.name}>{product.name}</strong>
              {product.badge && (
                <span className="ap-badge-pill">
                  {product.badge === 'Hot' ? 'HOT' : product.badge}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="ap-cell-price">
          <div className="ap-cell-price__main">
            <strong>{formatCurrency(salePrice)}</strong>
            {originalPrice > salePrice && <del>{formatCurrency(originalPrice)}</del>}
          </div>
          <small>{product.soldCount || 0} đã bán</small>
        </div>

        <div className="ap-cell-status">
          <span className={`status-badge ${isActive ? 'status-badge--completed' : 'status-badge--cancelled'}`}>
            {isActive ? 'Hiển thị' : 'Đã ẩn'}
          </span>
        </div>

        <div className="ap-cell-actions" onClick={(event) => event.stopPropagation()}>
          <button
            type="button"
            className={`ao-quick-btn ${isActive ? 'ao-quick-btn--view' : 'ao-quick-btn--confirm'} pressable`}
            disabled={isBusy}
            onClick={() => toggle(product)}
            title={isActive ? 'Ẩn sản phẩm khỏi cửa hàng' : 'Hiện lại trên cửa hàng'}
          >
            {isActive ? <EyeOff size={13} /> : <Eye size={13} />}
            {isActive ? 'Ẩn' : 'Hiện'}
          </button>

          <AdminActionMenu
            items={[
              { label: 'Xem thông tin', icon: Info, onClick: () => view(product) },
              { label: 'Sửa', onClick: () => edit(product) },
              { label: isActive ? 'Ẩn sản phẩm' : 'Hiện sản phẩm', onClick: () => toggle(product) },
                { label: 'Xóa sản phẩm', danger: true, onClick: () => remove(product) },
            ]}
          />
        </div>
      </article>
    );
  };

  return (
    <>
      <div className="ap-workspace">
        <div className="ao-kpi-grid">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            const clickable = card.key !== 'sold';
            const selected = clickable && statusFilter === card.key;
            return (
              <article
                key={card.key}
                className={`ao-kpi-card ao-kpi-card--${card.tone} tactile-3d is-resting ${selected ? 'is-selected' : ''}`}
                role={clickable ? 'button' : undefined}
                tabIndex={clickable ? 0 : undefined}
                onClick={clickable ? () => setStatusFilter(card.key) : undefined}
                onKeyDown={clickable ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setStatusFilter(card.key);
                  }
                } : undefined}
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
              <h2>Danh sách sản phẩm</h2>
              <p>Nhấn vào bất kỳ sản phẩm nào để xem chi tiết, hoặc ẩn/hiện nhanh ở cột thao tác.</p>
            </div>
            <button className="button button--primary pressable" type="button" onClick={create}>
              <Plus size={16} /> Thêm sản phẩm
            </button>
          </div>

          <div className="ao-toolbar ap-toolbar">
            <div className="sp-filter-pills" role="tablist" aria-label="Lọc trạng thái sản phẩm">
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
              <label className="ao-sort-select">
                <span>Sắp xếp</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Sắp xếp sản phẩm"
                >
                  <option value="sold">Bán chạy nhất</option>
                  <option value="price_desc">Giá cao đến thấp</option>
                  <option value="price_asc">Giá thấp đến cao</option>
                  <option value="name">Tên A → Z</option>
                </select>
              </label>
            </div>
          </div>

          {visibleProducts.length === 0 ? (
            <div className="admin-empty-box">
              <Package size={26} />
              <strong>Không có sản phẩm phù hợp</strong>
              <span>Thử thay đổi bộ lọc trạng thái hoặc thêm sản phẩm mới.</span>
            </div>
          ) : (
            <div className="ap-table-wrap ap-table-wrap--standalone">
              <div className="ap-table-head">
                <span>Sản phẩm</span>
                <span>Giá &amp; lượt bán</span>
                <span>Trạng thái</span>
                <span>Thao tác</span>
              </div>
              <div className="ap-rows">
                {visibleProducts.map(renderProductRow)}
              </div>
            </div>
          )}
        </section>
      </div>

      {viewing && (
        <ProductDetailModal
          product={viewing}
          onClose={() => setViewing(null)}
          onEdit={edit}
          onToggle={toggle}
          onDelete={remove}
        />
      )}

      {formOpen && (
        <AdminCrudModal
          title={editing ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm mới'}
          description={editing ? `Đang cập nhật: ${editing.name}` : 'Tạo sản phẩm mới để mở bán trên cửa hàng.'}
          submitLabel={editing ? 'Lưu thay đổi' : 'Thêm sản phẩm'}
          className="ao-order-crud-modal ap-crud-modal"
          onClose={reset}
          onSubmit={submit}
        >
          <div className="ap-modal-content">
            <div className="ap-modal-tabs ap-modal-tabs--two" role="tablist" aria-label="Nhóm thông tin sản phẩm">
              {[
                ['basic', Package, 'Thông tin cơ bản'],
                ['policy', ShieldCheck, 'Bảo hành & Hướng dẫn'],
              ].map(([key, Icon, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={formTab === key}
                  className={formTab === key ? 'is-active' : ''}
                  onClick={() => setFormTab(key)}
                >
                  <Icon size={14} />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {formTab === 'basic' && (
              <div className="ap-tab-pane">
                <div className="ap-basic-top">
                  <div className="ap-logo-box">
                    <div className="ap-logo-box__preview">
                      {(logoPreview || form.logo) ? (
                        <img src={logoPreview || assetUrl(form.logo)} alt="Xem trước logo" />
                      ) : (
                        <ImagePlus size={22} />
                      )}
                    </div>
                    <label className="ap-file-btn">
                      <ImagePlus size={13} />
                      <span>{logoFile ? 'Đổi ảnh' : 'Tải logo'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => {
                          const file = event.target.files?.[0] || null;
                          setLogoFile(file);
                          setLogoPreview(file ? URL.createObjectURL(file) : '');
                        }}
                      />
                    </label>
                    <small>JPG, PNG, WEBP ≤ 5MB</small>
                  </div>

                  <div className="ap-basic-fields">
                    <Field label="Tên sản phẩm">
                      <input
                        required
                        value={form.name}
                        placeholder="VD: Canva Pro, ChatGPT Plus..."
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                      />
                    </Field>
                    <Field label="Đường dẫn ảnh (URL)">
                      <input
                        type="text"
                        value={form.logo}
                        onChange={(event) => setForm({ ...form, logo: event.target.value })}
                        placeholder="/logo/chatgpt-logo.jpg"
                      />
                    </Field>
                  </div>
                </div>

                <div className="ap-inline-2">
                  <Field label="Thứ tự hiển thị (số nhỏ đứng trước)">
                    <input type="number" min="0" step="1" required value={form.sortOrder} onChange={e=>setForm({...form,sortOrder:e.target.value})}/>
                  </Field>
                  <Field label="Trạng thái">
                    <select
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value })}
                    >
                      <option value="active">Hiển thị</option>
                      <option value="inactive">Tạm ẩn</option>
                    </select>
                  </Field>
                </div>

                <p className="ap-field-hint">Giá tự động lấy từ gói đang mở bán có giá thấp nhất. Thiết lập giá tại mục Gói sản phẩm.</p>
              </div>
            )}

            {formTab === 'policy' && (
              <div className="ap-tab-pane">
                <div className="ap-inline-2">
                  <Field label="Chính sách bảo hành">
                    <textarea
                      rows={4}
                      value={form.warrantyDescription}
                      placeholder="Chi tiết thời hạn và điều kiện bảo hành..."
                      onChange={(e) => setForm({ ...form, warrantyDescription: e.target.value })}
                    />
                  </Field>
                  <Field label="Điều khoản sử dụng">
                    <textarea
                      rows={4}
                      value={form.terms}
                      placeholder="Lưu ý quan trọng khi sử dụng tài khoản..."
                      onChange={(e) => setForm({ ...form, terms: e.target.value })}
                    />
                  </Field>
                </div>
                <Field label="Hướng dẫn sử dụng">
                  <textarea
                    rows={4}
                    value={form.usageInstructions}
                    placeholder="Các bước kích hoạt / đăng nhập cho khách hàng..."
                    onChange={(e) => setForm({ ...form, usageInstructions: e.target.value })}
                  />
                </Field>
              </div>
            )}
          </div>
        </AdminCrudModal>
      )}
    </>
  );
}
