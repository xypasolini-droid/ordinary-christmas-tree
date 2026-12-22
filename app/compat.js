// Small fallbacks for the APIs used by the tree in older embedded browsers.
if (typeof window.ResizeObserver !== 'function') {
  window.ResizeObserver = class {
    constructor(resize) { this.resize = () => resize(); }
    observe() { window.addEventListener('resize', this.resize); }
    disconnect() { window.removeEventListener('resize', this.resize); }
  };
}

if (!HTMLImageElement.prototype.decode) {
  HTMLImageElement.prototype.decode = function () {
    return new Promise((resolve, reject) => {
      const done = () => {
        this.removeEventListener('load', done);
        this.removeEventListener('error', done);
        if (this.naturalWidth) resolve();
        else reject(new Error('无法读取这张照片'));
      };
      if (this.complete) done();
      else {
        this.addEventListener('load', done);
        this.addEventListener('error', done);
      }
    });
  };
}

if (!Element.prototype.replaceChildren) {
  Element.prototype.replaceChildren = function (...nodes) {
    this.textContent = '';
    for (const node of nodes) this.appendChild(typeof node === 'string' ? document.createTextNode(node) : node);
  };
}
if (!Element.prototype.getAnimations) Element.prototype.getAnimations = () => [];
if (!Element.prototype.animate) {
  document.documentElement.classList.add('no-motion-api');
  // CSS provides the resting appearance. Keep asynchronous close callbacks working.
  Element.prototype.animate = function () {
    const animation = { cancel() { animation.onfinish = null; } };
    Promise.resolve().then(() => animation.onfinish?.());
    return animation;
  };
}

for (const dialog of document.querySelectorAll('dialog')) {
  if (dialog.showModal && dialog.close) continue;
  dialog.classList.add('basic-dialog');
  dialog.setAttribute('role','dialog');
  dialog.setAttribute('aria-modal','true');
  const shade = document.createElement('div');
  shade.className = 'dialog-shade';
  if (!('open' in dialog)) {
    Object.defineProperty(dialog, 'open', { get: () => dialog.hasAttribute('open') });
  }
  let previous;
  const cancel = () => {
    if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
  };
  shade.onclick = cancel;
  const onKey = event => {
    if (event.key === 'Escape') { event.preventDefault(); cancel(); }
    if (event.key !== 'Tab') return;
    const items = Array.from(dialog.querySelectorAll('a[href],button,input,select'))
      .filter(el => !el.disabled && el.offsetWidth);
    if (!items.length) { event.preventDefault(); return; }
    const first = items[0], last = items[items.length - 1];
    if (document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  };
  dialog.showModal = () => {
    if (dialog.open) return;
    previous = document.activeElement;
    document.body.appendChild(shade);
    dialog.setAttribute('open','');
    document.addEventListener('keydown', onKey);
    dialog.querySelector('.close')?.focus();
  };
  dialog.close = () => {
    if (!dialog.open) return;
    dialog.removeAttribute('open');
    shade.remove();
    document.removeEventListener('keydown', onKey);
    previous?.focus();
    dialog.dispatchEvent(new Event('close'));
  };
}
