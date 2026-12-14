import { ServerPagination } from '../shared/ServerPagination.jsx';
import { useEffect, useMemo, useState } from 'react';

import { ImagePlus, Package } from 'lucide-react';
import { api, assetUrl } from "../../../services/api/client";
import { formatCurrency } from "../../catalog/productData";
import { extractApiError } from "../../auth/authValidation";

import { confirmAction } from '../shared/confirmAction';
import { AdminActionMenu, AdminCrudModal, AdminSearchInput, Field } from '../shared/Shared';
import { BADGE_OPTIONS } from './products.helpers.js';
import ProductDetailModal from './ProductDetailModal.jsx';

export function ProductsAdminCrud({ serverMeta, serverLoading, setServerPage, setServerQuery, data = [], categories = [], reload, notify }) {
  const initial = {
    categoryId: categories[0]?.id || '',
    name: '',
    shortDescription: '',
    logo: '',
    badge: '',
    isFeatured: false,
    isBestSeller: false,
    sortOrder: 0,
    status: 'active',
  };

  const [form, setForm] = useState(initial);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('sold');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => () => { if (logoPreview) URL.revokeObjectURL(logoPreview); }, [logoPreview]);
  useEffect(() => {
    if (!form.categoryId && categories[0]) {
      setForm((current) => ({ ...current, categoryId: categories[0].id }));
    }
  }, [categories, form.categoryId]);
  const stats = useMemo(() => {
    if(serverMeta?.summary) return serverMeta.summary;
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
  }, [data,serverMeta]);

  useEffect(() => {
    const t = setTimeout(() => setServerQuery?.(statusFilter, sortBy, searchQuery.trim()), 180);
    return () => clearTimeout(t);
  }, [statusFilter, sortBy, searchQuery, setServerQuery]);
  const pageRows = data;
  const pageControls = <ServerPagination meta={serverMeta} loading={serverLoading} onPage={setServerPage} />;

  const reset = () => {
    setEditing(null);
    setViewing(null);
    setFormOpen(false);
    setLogoFile(null);
    setLogoPreview('');
    setForm({ ...initial, categoryId: categories[0]?.id || '' });
  };

  const create = () => {
    setEditing(null);
    setViewing(null);
    setLogoFile(null);
    setLogoPreview('');
    setForm({ ...initial, categoryId: categories[0]?.id || '' });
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
    setFormOpen(true);
    setForm({
      categoryId: product.categoryDbId || product.category?.id || categories[0]?.id || '',
      name: product.name || '',
      shortDescription: product.shortDescription || '',
      logo: product.logo || '',
      badge: product.badge || '',
      isFeatured: Boolean(product.isFeatured || product.featured),
      isBestSeller: Boolean(product.isBestSeller),
      sortOrder: product.sortOrder ?? 0,
      status: product.status || 'active',
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!String(form.name || '').trim()) {
      notify('Vui lòng nhập tên sản phẩm.', 'error');
      return;
    }
    try {
      const prepared = {
        ...form,
        name: String(form.name || '').trim(),
        shortDescription: String(form.shortDescription || '').trim(),
        logo: String(form.logo || '').trim(),
        sortOrder: Number(form.sortOrder || 0),
        isFeatured: Boolean(form.isFeatured),
        isBestSeller: Boolean(form.isBestSeller),
      };
      if (!prepared.categoryId) delete prepared.categoryId;
      let body = prepared;
      if (logoFile) {
        body = new FormData();
        Object.entries(prepared).forEach(([key, value]) => body.append(key, value == null ? '' : String(value)));
        body.append('logoFile', logoFile);
      }
      const payload = editing
        ? await api.put(`/admin/products/${editing.id}`, body, { auth: true })
        : await api.post('/admin/products', body, { auth: true });
      notify(payload.message);
      reset();
      await reload();
    } catch (error) {
      notify(extractApiError(error), 'error');
    }
  };

  const toggle = async (product) => {
    setBusyId(product.id);
    try {
      const nextStatus = product.status === 'active' ? 'inactive' : 'active';
      const payload = await api.put(`/admin/products/${product.id}`, { status: nextStatus }, { auth: true });
      notify(payload.message);
      setViewing((current) => (current?.id === product.id ? { ...current, status: nextStatus } : current));
      await reload();
    } catch (error) {
      notify(extractApiError(error), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (product) => {
    if (!(await confirmAction(`Xóa sản phẩm ${product.name}? Sản phẩm và các gói sẽ không còn hiển thị; lịch sử đơn hàng vẫn được giữ lại.`, { title: 'Xác nhận xóa sản phẩm', confirmLabel: 'Xóa sản phẩm', danger: true }))) return;
    setBusyId(product.id);
    try {
      const payload = await api.delete(`/admin/products/${product.id}`, { auth: true });
      notify(payload.message);
      setViewing(null);
      await reload();
    } catch (error) {
      notify(extractApiError(error), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const kpiCards = [
    {
      key: 'all',
      tone: 'brand',
      label: 'Tổng sản phẩm',
      value: stats.total,
      sub: 'Trong toàn bộ cửa hàng',
    },
    {
      key: 'active',
      tone: 'emerald',
      label: 'Hiển thị',
      value: stats.active,
      sub: 'Đang mở bán trên cửa hàng',
    },
    {
      key: 'inactive',
      tone: 'amber',
      label: 'Đã ẩn',
      value: stats.hidden,
      sub: stats.hidden > 0 ? 'Tạm ẩn khỏi khách hàng' : 'Tất cả đang hiển thị',
    },
    {
      key: 'sold',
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
          {product.logo ? <img src={assetUrl(product.logo)} alt="" /> : <Package size={22} />}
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

            {isActive ? 'Ẩn' : 'Hiện'}
          </button>

          <AdminActionMenu
            items={[
              { label: 'Xem thông tin',  onClick: () => view(product) },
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
            const clickable = card.key !== 'sold';
            const selected = clickable && statusFilter === card.key;
            return (
              <article
                key={card.key}
                className={`ao-kpi-card ao-kpi-card--${card.tone} ${clickable ? '' : 'is-static'} ${selected ? 'is-selected' : ''}`}
                role={clickable ? 'button' : undefined}
                tabIndex={clickable ? 0 : undefined}
                onClick={clickable ? () => setStatusFilter(card.key) : undefined}
                onKeyDown={clickable ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setStatusFilter(card.key);
                  }
                } : undefined}
              >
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
              Thêm sản phẩm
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
              <AdminSearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Tìm tên sản phẩm, mô tả..."
                ariaLabel="Tìm sản phẩm"
              />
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

          {pageRows.length === 0 ? (
            <div className="admin-empty-box">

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
              <div className="ap-rows ap-rows--portrait-grid">
                {pageRows.map(renderProductRow)}
              </div>
            </div>
          )}
        {pageControls}
        </section>
      </div>

      {viewing && (
        <ProductDetailModal
          product={viewing}
          busy={busyId === viewing.id}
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
                    <div className="ap-logo-box__controls">
                      <div className="ap-logo-box__actions">
                        <label className="ap-file-btn">
                          <span>{logoFile ? 'Đổi ảnh' : 'Tải logo'}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              if (!file) return;
                              if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
                                notify('Chỉ chấp nhận ảnh JPEG, PNG hoặc WEBP.', 'error');
                                return;
                              }
                              if (file.size > 5 * 1024 * 1024) {
                                notify('Ảnh tải lên không được vượt quá 5 MB.', 'error');
                                return;
                              }
                              setLogoFile(file);
                              setLogoPreview(URL.createObjectURL(file));
                            }}
                          />
                        </label>
                        {(logoPreview || form.logo) && (
                          <button
                            type="button"
                            className="as-upload-clear"
                            onClick={() => {
                              setLogoFile(null);
                              setLogoPreview('');
                              setForm((current) => ({ ...current, logo: '' }));
                            }}
                          >
                            Xóa ảnh
                          </button>
                        )}
                      </div>
                      <small>JPG, PNG, WEBP · tối đa 5 MB</small>
                    </div>
                  </div>

                  <div className="ap-basic-fields">
                    <Field label="Tên sản phẩm">
                      <input
                        required
                        maxLength={180}
                        value={form.name}
                        placeholder="VD: Canva Pro, ChatGPT Plus..."
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                      />
                    </Field>
                    <Field label="Đường dẫn ảnh (URL)">
                      <input
                        type="text"
                        maxLength={255}
                        value={form.logo}
                        onChange={(event) => setForm({ ...form, logo: event.target.value })}
                        placeholder="/logo/chatgpt-logo.jpg"
                      />
                    </Field>
                  </div>
                </div>

                <Field label="Mô tả ngắn">
                  <textarea
                    className="ap-short-description"
                    rows={2}
                    maxLength={500}
                    value={form.shortDescription}
                    placeholder="Tóm tắt ngắn hiển thị ở thẻ sản phẩm..."
                    onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                  />
                </Field>

                <div className="ap-inline-3">
                  {categories.length > 0 && (
                    <Field label="Danh mục" className="ap-field-wide-mobile">
                      <select
                        value={form.categoryId}
                        onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                      >
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>{cat.name}</option>
                        ))}
                      </select>
                    </Field>
                  )}
                  <Field label="Nhãn nổi bật">
                    <select
                      value={form.badge}
                      onChange={(e) => setForm({ ...form, badge: e.target.value })}
                    >
                      {BADGE_OPTIONS.map(([val, label]) => (
                        <option key={val || 'none'} value={val}>{label}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Thứ tự hiển thị">
                    <input type="number" min="0" max="4294967295" step="1" required value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} />
                  </Field>
                </div>

                <div className="ap-inline-3">
                  <Field label="Trạng thái" className="ap-field-wide-mobile">
                    <select
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value })}
                    >
                      <option value="active">Hiển thị</option>
                      <option value="inactive">Đã ẩn</option>
                    </select>
                  </Field>
                  <div className="form-field">
                    <span>Nổi bật</span>
                    <label className={`ap-toggle-pill apk-full-toggle ${form.isFeatured ? 'is-on' : ''}`}>
                      <input type="checkbox" aria-label="Sản phẩm nổi bật" checked={form.isFeatured} onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })} />
                      <span>{form.isFeatured ? 'Có' : 'Không'}</span>
                    </label>
                  </div>
                  <div className="form-field">
                    <span>Bán chạy</span>
                    <label className={`ap-toggle-pill apk-full-toggle ${form.isBestSeller ? 'is-on' : ''}`}>
                      <input type="checkbox" aria-label="Sản phẩm bán chạy" checked={form.isBestSeller} onChange={(e) => setForm({ ...form, isBestSeller: e.target.checked })} />
                      <span>{form.isBestSeller ? 'Có' : 'Không'}</span>
                    </label>
                  </div>
                </div>

                <p className="ap-field-hint">Giá tự động lấy từ gói đang mở bán có giá thấp nhất. Thiết lập giá tại mục Gói sản phẩm.</p>
            </div>
          </div>
        </AdminCrudModal>
      )}
    </>
  );
}
