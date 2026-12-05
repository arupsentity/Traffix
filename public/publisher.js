(() => {
  const script = document.currentScript;
  if (!script || script.dataset.loaded === '1') return;
  const key = script.dataset.key;
  if (!key) return;
  script.dataset.loaded = '1';
  const frame = document.createElement('iframe');
  const base = new URL(script.src, window.location.href);
  frame.src = new URL('/publisher/frame/' + encodeURIComponent(key), base.origin).toString();
  frame.title = 'Sponsored website recommendation';
  frame.width = '320';
  frame.height = '100';
  frame.loading = 'lazy';
  frame.referrerPolicy = 'no-referrer';
  frame.style.cssText = 'display:block;width:100%;max-width:320px;height:100px;border:0;overflow:hidden';
  script.insertAdjacentElement('afterend', frame);
})();
