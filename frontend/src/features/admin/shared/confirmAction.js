export function confirmAction(message) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'admin-confirm-dialog';
    dialog.setAttribute('aria-label', 'Xác nhận thao tác');
    const heading = document.createElement('h2');
    heading.textContent = 'Xác nhận thao tác';
    const content = document.createElement('p');
    content.textContent = message;
    const form = document.createElement('form');
    form.method = 'dialog';
    const cancel = document.createElement('button');
    cancel.type = 'submit'; cancel.value = 'cancel'; cancel.textContent = 'Hủy';
    cancel.className = 'button button--ghost'; cancel.autofocus = true;
    const confirm = document.createElement('button');
    confirm.type = 'submit'; confirm.value = 'confirm'; confirm.textContent = 'Xác nhận';
    confirm.className = 'button button--primary';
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
