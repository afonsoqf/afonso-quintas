// The Email link in the top-right menu opens a small menu: open in Gmail (new tab), or copy the address.
// Without JavaScript the link simply opens Gmail in a new tab.

export function emailMenu(link, address) {
  const gmail = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + address;

  const pop = document.createElement('div');
  pop.className = 'email-pop';
  pop.id = 'email-pop';
  pop.setAttribute('role', 'menu');
  pop.setAttribute('aria-label', 'Email ' + address);
  pop.hidden = true;

  const item = (tag, label, icon) => {
    const el = document.createElement(tag);
    el.className = 'email-item';
    el.setAttribute('role', 'menuitem');
    el.tabIndex = -1;
    el.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true">' + icon + '</svg><span></span>';
    el.querySelector('span').textContent = label;
    return el;
  };
  const toGmail = item('a', 'Open in Gmail', '<path d="M2.5 4.5h11v7h-11zM2.5 4.5 8 9l5.5-4.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 2.5h3.5V6M13.5 2.5 9.5 6.5" fill="none" stroke="currentColor" stroke-width="1.4"/>');
  toGmail.href = gmail; toGmail.target = '_blank'; toGmail.rel = 'noopener noreferrer';
  const copy = item('button', 'Copy email address', '<path d="M5.5 5.5h7v8h-7z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3.5 10.5v-8h6" fill="none" stroke="currentColor" stroke-width="1.5"/>');
  copy.type = 'button';
  const addr = document.createElement('div');
  addr.className = 'email-addr';
  addr.textContent = address;
  addr.setAttribute('aria-hidden', 'true');
  const live = document.createElement('span');
  live.className = 'sr-only';
  live.setAttribute('aria-live', 'polite');

  const items = [toGmail, copy];
  pop.append(addr, ...items, live);
  link.parentNode.appendChild(pop);

  link.setAttribute('role', 'button');
  link.setAttribute('aria-haspopup', 'menu');
  link.setAttribute('aria-expanded', 'false');
  link.setAttribute('aria-controls', pop.id);

  let open = false, copiedT = 0;
  function show(focusIndex) {
    if (open) return;
    open = true;
    pop.hidden = false;
    link.setAttribute('aria-expanded', 'true');
    link.classList.add('open');
    requestAnimationFrame(() => pop.classList.add('on'));
    if (focusIndex != null) items[(focusIndex + items.length) % items.length].focus({ preventScroll: true });
  }
  function hide(returnFocus) {
    if (!open) return;
    open = false;
    link.setAttribute('aria-expanded', 'false');
    link.classList.remove('open');
    pop.classList.remove('on');
    setTimeout(() => { if (!open) pop.hidden = true; }, 220);
    if (returnFocus) link.focus({ preventScroll: true });
  }

  link.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return; // let a modified click open Gmail in a new tab as usual
    e.preventDefault();
    if (open) hide(false); else show(e.detail === 0 ? 0 : null); // keyboard "click" (Enter) moves into the menu
  });
  link.addEventListener('keydown', (e) => {
    if (/^(Arrow| )/.test(e.key)) e.stopPropagation();
    if (e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); show(0); items[0].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); show(items.length - 1); items[items.length - 1].focus(); }
  });

  pop.addEventListener('keydown', (e) => {
    // keys used here must not also reach the page (slide changes, panning)
    if (/^(Arrow|Home|End|PageUp|PageDown| )/.test(e.key)) e.stopPropagation();
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
    else if (e.key === 'Tab') hide(false);
    else if (e.key === ' ' && document.activeElement.tagName === 'A') { e.preventDefault(); document.activeElement.click(); }
  });

  // Escape closes the menu (and only the menu: it must not also act as Go Back)
  document.addEventListener('keydown', (e) => {
    if (open && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hide(true); }
  }, true);
  // a click or tap anywhere outside closes it
  document.addEventListener('pointerdown', (e) => {
    if (open && !pop.contains(e.target) && !link.contains(e.target)) hide(false);
  }, true);
  addEventListener('blur', () => hide(false));

  toGmail.addEventListener('click', () => setTimeout(() => hide(false), 0));

  async function writeClipboard(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) { /* fall back below */ }
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    ta.remove();
    return ok;
  }
  copy.addEventListener('click', async () => {
    const ok = await writeClipboard(address);
    const label = copy.querySelector('span');
    label.textContent = ok ? 'Copied' : 'Copy failed';
    copy.classList.toggle('done', ok);
    live.textContent = ok ? 'Email address copied' : 'The address could not be copied';
    clearTimeout(copiedT);
    copiedT = setTimeout(() => {
      label.textContent = 'Copy email address';
      copy.classList.remove('done');
      live.textContent = '';
      if (ok) hide(document.activeElement === copy);
    }, 1400);
  });

  return { close: () => hide(false) };
}
