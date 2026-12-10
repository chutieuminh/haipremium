import { useEffect, useMemo, useState } from 'react';

import { CheckCircle2, Eye, EyeOff, ImagePlus, Info, Layers, Package, Plus, ShieldCheck, TrendingUp } from 'lucide-react';
import { api, assetUrl } from "../../../services/api/client";
import { formatCurrency } from "../../catalog/productData";

import { confirmAction } from './confirmAction';
import { AdminActionMenu, AdminCrudModal, Field } from './Shared';
import { kpiTilt, BADGE_OPTIONS } from './products.helpers.js';
import ProductDetailModal from './ProductDetailModal.jsx';

export function ProductsAdminCrud({ data = [], reload, notify, refreshBase }) {
  const initial = {
    name: '',
    shortDescription: '',
    description: '',
    logo: '/logo/chatgpt-logo.jpg',
    basePrice: 99000,
    originalPrice: 199000,
    badge: '',
    status: 'active',
    isFeatured: false,
    isBestSeller: false,
    warrantyDescription: '',
    usageInstructions: '',
    terms: '',
    features: '',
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
      shortDescription: product.shortDescription || '',
      description: product.description || '',
      logo: product.logo || '',
      basePrice: product.basePrice || product.price || 0,
      originalPrice: product.originalPrice || 0,
      badge: product.badge || '',
      status: product.status || 'active',
      isFeatured: Boolean(product.isFeatured || product.featured),
      isBestSeller: Boolean(product.isBestSeller),
      warrantyDescription: product.warrantyDescription || product.warranty || '',
      usageInstructions: product.usageInstructions || '',
      terms: product.terms || '',
      features: Array.isArray(product.features) ? product.features.join('\n') : '',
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
    if (!(await confirmAction(`Xóa mềm ${product.name}?`))) return;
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
            <small title={product.shortDescription || 'Sản phẩm số'}>
              {product.shortDescription || 'Sản phẩm số'}
            </small>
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
              { label: 'Xóa', danger: true, onClick: () => remove(product) },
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
            <div className="ap-modal-tabs" role="tablist" aria-label="Nhóm thông tin sản phẩm">
              {[
                ['basic', Package, 'Cơ bản & Giá'],
                ['content', Layers, 'Mô tả & Tính năng'],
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

                <div className="ap-inline-3">
                  <Field label="Giá bán (VNĐ)">
                    <input
                      type="number"
                      min="0"
                      value={form.basePrice}
                      onChange={(e) => setForm({ ...form, basePrice: e.target.value })}
                    />
                  </Field>
                  <Field label="Giá gốc (VNĐ)">
                    <input
                      type="number"
                      min="0"
                      value={form.originalPrice}
                      onChange={(e) => setForm({ ...form, originalPrice: e.target.value })}
                    />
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

                <div className="ap-meta-row">
                  <div className="form-field">
                    <span>Nhãn nổi bật</span>
                    <div className="ap-chip-row">
                      {BADGE_OPTIONS.map(([val, text]) => (
                        <button
                          key={text}
                          type="button"
                          className={`ap-chip-btn ${form.badge === val ? 'is-active' : ''}`}
                          onClick={() => setForm({ ...form, badge: val })}
                        >
                          {val === '' ? 'Không' : text}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="form-field">
                    <span>Đánh dấu hiển thị</span>
                    <div className="ap-toggle-row">
                      <label className={`ap-toggle-pill ${form.isFeatured ? 'is-on' : ''}`}>
                        <input
                          type="checkbox"
                          checked={form.isFeatured}
                          onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                        />
                        <span>Nổi bật</span>
                      </label>
                      <label className={`ap-toggle-pill ${form.isBestSeller ? 'is-on' : ''}`}>
                        <input
                          type="checkbox"
                          checked={form.isBestSeller}
                          onChange={(e) => setForm({ ...form, isBestSeller: e.target.checked })}
                        />
                        <span>Bán chạy</span>
                      </label>
                    </div>
                  </div>
                </div>

                <Field label="Mô tả ngắn">
                  <input
                    value={form.shortDescription}
                    placeholder="Tóm tắt 1 câu hiển thị dưới tên sản phẩm..."
                    onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                  />
                </Field>
              </div>
            )}

            {formTab === 'content' && (
              <div className="ap-tab-pane">
                <Field label="Mô tả chi tiết">
                  <textarea
                    rows={5}
                    value={form.description}
                    placeholder="Giới thiệu chi tiết về tài khoản / dịch vụ..."
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </Field>
                <Field label="Danh sách tính năng (mỗi dòng 1 ý)">
                  <textarea
                    rows={5}
                    value={form.features}
                    placeholder="Nâng cấp chính chủ&#10;Bảo hành 1 đổi 1 suốt thời gian sử dụng"
                    onChange={(e) => setForm({ ...form, features: e.target.value })}
                  />
                </Field>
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
