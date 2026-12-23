// Shared XSS-safe plain-text auto-formatter for Wallet (#wallet-terms-dialog, #home-banner-detail) and Admin Live Preview.
// Uses strictly document.createElement + textContent (ZERO innerHTML).

function cleanLine(s) {
  return String(s || '').replace(/\s{2,}/g, ' ').trim();
}

function isHeadingLine(line) {
  if (/^#{1,3}\s+/.test(line)) return true;
  if (line.length <= 68 && /^[০-৯0-9]+[.)]\s+\S/.test(line)) return true;
  if (line.length <= 68 && /^(?:ধারা|Section|Clause|Part)\s+[০-৯0-9]+[:.\s]/i.test(line)) return true;
  if (line.length <= 56 && line.endsWith(':') && !line.slice(0, -1).includes(':')) return true;
  return false;
}

function isBulletLine(line) {
  return /^[-•*—]\s+/.test(line);
}

function matchKeyValue(line) {
  const idx = line.indexOf(':');
  if (idx <= 0 || idx > 32) return null;
  if (line.includes('://')) return null;
  const label = line.slice(0, idx).trim();
  const value = line.slice(idx + 1).trim();
  if (!label || !value || label.length > 32) return null;
  if (/^[০-৯0-9]+[.)]/.test(label)) return null;
  return { label, value };
}

export function renderSafeTermsText(container, rawText) {
  container.replaceChildren();
  const normalized = String(rawText || '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) return;

  const lines = normalized.split('\n');
  let listEl = null;
  let paraBuf = [];

  const flushPara = () => {
    if (!paraBuf.length) return;
    const p = document.createElement('p');
    p.className = 'gp-terms-p';
    p.textContent = paraBuf.join(' ');
    container.append(p);
    paraBuf = [];
  };

  const flushList = () => {
    if (listEl) {
      container.append(listEl);
      listEl = null;
    }
  };

  for (const raw of lines) {
    const line = cleanLine(raw);
    if (!line) {
      flushPara();
      flushList();
      continue;
    }
    if (isBulletLine(line)) {
      flushPara();
      if (!listEl) {
        listEl = document.createElement('ul');
        listEl.className = 'gp-terms-ul';
      }
      const li = document.createElement('li');
      li.textContent = line.replace(/^[-•*—]\s+/, '').trim();
      listEl.append(li);
      continue;
    }
    flushList();
    if (isHeadingLine(line)) {
      flushPara();
      const h = document.createElement('h4');
      h.className = 'gp-terms-h4';
      h.textContent = line.replace(/^#{1,3}\s+/, '').replace(/:$/, '').trim();
      container.append(h);
      continue;
    }
    const kv = matchKeyValue(line);
    if (kv) {
      flushPara();
      const row = document.createElement('div');
      row.className = 'gp-terms-kv';
      const k = document.createElement('strong');
      k.textContent = kv.label + ':';
      const v = document.createElement('span');
      v.textContent = ' ' + kv.value;
      row.append(k, v);
      container.append(row);
      continue;
    }
    paraBuf.push(line);
  }
  flushPara();
  flushList();
}

function makeShieldIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const p1 = document.createElementNS(ns, 'path');
  p1.setAttribute('d', 'M12 2l7 4v6c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-4z');
  const p2 = document.createElementNS(ns, 'path');
  p2.setAttribute('d', 'M9 12l2 2 4-4');
  svg.append(p1, p2);
  return svg;
}

export function hasCustomTerms(data) {
  if (!data) return false;
  return Boolean(
    String(data.custom_title_bn || '').trim() ||
    String(data.custom_title_en || '').trim() ||
    String(data.custom_body_bn || '').trim() ||
    String(data.custom_body_en || '').trim() ||
    String(data.custom_badge_bn || '').trim() ||
    String(data.custom_badge_en || '').trim() ||
    String(data.custom_ref || '').trim()
  );
}

export function renderTermsContent(container, data, lang = 'bn') {
  container.replaceChildren();
  if (!data) return;
  const isEn = lang === 'en';
  const pick = (bn, en) => {
    const a = String(isEn ? en : bn || '').trim();
    const b = String(isEn ? bn : en || '').trim();
    return a || b;
  };

  // Optional custom/verification card (rendered ONLY when at least one custom_* field is non-empty)
  if (hasCustomTerms(data)) {
    const card = document.createElement('section');
    card.className = 'gp-terms-custom-card';
    const top = document.createElement('div');
    top.className = 'gp-terms-custom-top';
    const iconWrap = document.createElement('span');
    iconWrap.className = 'gp-terms-custom-icon';
    iconWrap.append(makeShieldIcon());
    top.append(iconWrap);

    const badgeText = pick(data.custom_badge_bn, data.custom_badge_en);
    if (badgeText) {
      const badge = document.createElement('span');
      badge.className = 'gp-terms-custom-badge';
      badge.textContent = badgeText;
      top.append(badge);
    }
    card.append(top);

    const cTitle = pick(data.custom_title_bn, data.custom_title_en);
    if (cTitle) {
      const h3 = document.createElement('h3');
      h3.className = 'gp-terms-custom-title';
      h3.textContent = cTitle;
      card.append(h3);
    }

    const cRef = String(data.custom_ref || '').trim();
    if (cRef) {
      const refEl = document.createElement('div');
      refEl.className = 'gp-terms-custom-ref';
      refEl.textContent = cRef;
      card.append(refEl);
    }

    const cBody = pick(data.custom_body_bn, data.custom_body_en);
    if (cBody) {
      const bodyWrap = document.createElement('div');
      bodyWrap.className = 'gp-terms-custom-body';
      renderSafeTermsText(bodyWrap, cBody);
      card.append(bodyWrap);
    }
    container.append(card);
  }

  // Main Terms body
  const mainBody = pick(data.body_bn, data.body_en);
  if (mainBody) {
    const mainWrap = document.createElement('div');
    mainWrap.className = 'gp-terms-main-body';
    renderSafeTermsText(mainWrap, mainBody);
    container.append(mainWrap);
  }
}
