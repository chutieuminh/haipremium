export function confirmAction(message, options = {}) {
  const {
    title = 'Xác nhận thao tác',
    confirmLabel = 'Xác nhận',
    cancelLabel = 'Hủy',
    danger = false,
  } = options;
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'admin-confirm-dialog';
    dialog.setAttribute('aria-label', title);
    const heading = document.createElement('h2');
    heading.textContent = title;
    const content = document.createElement('p');
    content.textContent = message;
    const form = document.createElement('form');
    form.method = 'dialog';
    const cancel = document.createElement('button');
    cancel.type = 'submit';
    cancel.value = 'cancel';
    cancel.textContent = cancelLabel;
    cancel.className = 'button button--ghost';
    cancel.autofocus = true;
    const confirm = document.createElement('button');
    confirm.type = 'submit';
    confirm.value = 'confirm';
    confirm.textContent = confirmLabel;
    confirm.className = danger ? 'button button--danger' : 'button button--primary';
    form.append(cancel, confirm);
    dialog.append(heading, content, form);
    dialog.addEventListener('close', () => {
      const accepted = dialog.returnValue === 'confirm';
      dialog.remove();
      resolve(accepted);
    }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
  });
}
