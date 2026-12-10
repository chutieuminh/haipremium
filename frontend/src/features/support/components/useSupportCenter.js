import { useEffect, useMemo, useRef, useState } from 'react';

import { api } from "../../../services/api/client";

export function useSupportCenter({
  user,
  orders,
  supportRequests,
  setSupportRequests,
  supportLoading,
  loadSupport,
  supportForm,
  setSupportForm,
  saving,
  sendSupport,
  zaloUrl,
  notify,
  onBackToOrders,
}) {
  const [images,setImages]=useState([]);
  const [orderPickerOpen, setOrderPickerOpen] = useState(false);
  const [orderQuery, setOrderQuery] = useState('');
  const [ticketFilter, setTicketFilter] = useState('all');
  const [ticketQuery, setTicketQuery] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [copiedId, setCopiedId] = useState('');
  const [closingId, setClosingId] = useState(null);
  const [lastTemplateText, setLastTemplateText] = useState('');

  const pickerRef = useRef(null);
  const formRef = useRef(null);
  const draftKey = user?.id ? `hp_support_draft_${user.id}` : '';

  // Restore unsent draft on mount if form is currently empty
  useEffect(() => {
    if (!draftKey) return;
    if (supportForm.subject || supportForm.message || supportForm.orderId) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(draftKey) || 'null');
      if (saved && (saved.subject || saved.message || saved.orderId)) {
        setSupportForm({
          subject: saved.subject || '',
          message: saved.message || '',
          orderId: saved.orderId || '',
        });
      }
    } catch { /* ignore storage errors */ }
  }, [draftKey]);

  // Persist draft automatically while typing
  useEffect(() => {
    if (!draftKey) return;
    try {
      if (supportForm.subject || supportForm.message || supportForm.orderId) {
        sessionStorage.setItem(draftKey, JSON.stringify(supportForm));
      } else {
        sessionStorage.removeItem(draftKey);
      }
    } catch { /* ignore storage errors */ }
  }, [draftKey, supportForm]);

  // Close custom order picker on outside click
  useEffect(() => {
    if (!orderPickerOpen) return undefined;
    const onDocClick = (event) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target)) {
        setOrderPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [orderPickerOpen]);

  const selectedOrder = useMemo(
    () => orders.find((item) => String(item.id) === String(supportForm.orderId)) || null,
    [orders, supportForm.orderId],
  );

  const filteredOrders = useMemo(() => {
    const q = orderQuery.trim().toLocaleLowerCase('vi');
    if (!q) return orders.slice(0, 12);
    return orders.filter((o) => {
      const productName = o.items?.[0]?.productName || '';
      return o.orderCode.toLocaleLowerCase('vi').includes(q)
        || productName.toLocaleLowerCase('vi').includes(q);
    }).slice(0, 12);
  }, [orders, orderQuery]);

  const counts = useMemo(() => {
    const map = { all: supportRequests.length, open: 0, in_progress: 0, resolved: 0, closed: 0 };
    supportRequests.forEach((req) => {
      const key = String(req.status || 'open').toLowerCase();
      if (key === 'pending') map.open += 1;
      else if (key === 'processing') map.in_progress += 1;
      else if (key === 'completed') map.resolved += 1;
      else if (map[key] !== undefined) map[key] += 1;
      else map.open += 1;
    });
    return map;
  }, [supportRequests]);

  const visibleTickets = useMemo(() => {
    const q = ticketQuery.trim().toLocaleLowerCase('vi');
    return supportRequests.filter((req) => {
      const rawStatus = String(req.status || 'open').toLowerCase();
      const normStatus = rawStatus === 'pending' ? 'open' : rawStatus === 'processing' ? 'in_progress' : rawStatus === 'completed' ? 'resolved' : rawStatus;
      if (ticketFilter !== 'all' && normStatus !== ticketFilter) return false;
      if (!q) return true;
      const linked = orders.find((o) => String(o.id) === String(req.orderId));
      return (req.subject || '').toLocaleLowerCase('vi').includes(q)
        || (req.message || '').toLocaleLowerCase('vi').includes(q)
        || (req.adminReply || '').toLocaleLowerCase('vi').includes(q)
        || (linked?.orderCode || '').toLocaleLowerCase('vi').includes(q)
        || String(req.id).includes(q);
    });
  }, [supportRequests, ticketFilter, ticketQuery, orders]);

  const applyTemplate = (tpl) => {
    const suffix = selectedOrder ? ` — ${selectedOrder.orderCode}` : '';
    const nextSubject = `${tpl.subject}${suffix}`;
    const builtMsg = tpl.buildMessage(selectedOrder, user?.email);
    setSupportForm((curr) => {
      const canReplaceMsg = !curr.message.trim() || curr.message.trim() === lastTemplateText.trim();
      return {
        ...curr,
        subject: nextSubject,
        message: canReplaceMsg ? builtMsg : curr.message,
      };
    });
    setLastTemplateText(builtMsg);
  };

  const selectOrder = (order) => {
    setSupportForm((curr) => ({ ...curr, orderId: order ? String(order.id) : '' }));
    setOrderPickerOpen(false);
    setOrderQuery('');
  };

  const handleCopy = async (id, text, label = 'Đã sao chép.') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      notify(label, 'info');
      setTimeout(() => setCopiedId((curr) => (curr === id ? '' : curr)), 1600);
    } catch {
      notify('Không thể sao chép tự động.', 'error');
    }
  };

  const closeTicket = async (ticket) => {
    if (closingId) return;
    setClosingId(ticket.id);
    try {
      const payload = await api.patch(`/support-requests/${ticket.id}/close`, {}, { auth: true });
      setSupportRequests((curr) => curr.map((item) => (item.id === ticket.id ? { ...item, ...payload.data, status: 'closed' } : item)));
      notify(payload.message || 'Đã đóng yêu cầu hỗ trợ.');
    } catch (error) {
      notify(error.message || 'Không thể đóng yêu cầu.', 'error');
    } finally {
      setClosingId(null);
    }
  };

  const followUpTicket = (ticket) => {
    setSupportForm({
      orderId: ticket.orderId ? String(ticket.orderId) : '',
      subject: ticket.subject.startsWith('Hỏi tiếp:') ? ticket.subject : `Hỏi tiếp: ${ticket.subject}`,
      message: `Liên quan đến yêu cầu #SR-${ticket.id}: `,
    });
    if (formRef.current && formRef.current.scrollIntoView) {
      formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const subjectLen = supportForm.subject.trim().length;
  const messageLen = supportForm.message.trim().length;
  const isValid = subjectLen >= 3 && messageLen >= 10;
  const msgPct = Math.min(100, Math.round((messageLen / 10) * 100));

  const onSubmit = async (event) => {
    if(await sendSupport(event,images)){setImages([]);setLastTemplateText('');}
  };

  
  return { images, setImages, orderPickerOpen, setOrderPickerOpen, orderQuery, setOrderQuery, ticketFilter, setTicketFilter, ticketQuery, setTicketQuery, expandedId, setExpandedId, copiedId, closingId, setLastTemplateText, pickerRef, formRef, selectedOrder, filteredOrders, counts, visibleTickets, applyTemplate, selectOrder, handleCopy, closeTicket, followUpTicket, subjectLen, messageLen, isValid, msgPct, onSubmit };
}
