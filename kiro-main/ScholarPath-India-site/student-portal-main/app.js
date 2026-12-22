// ============================================================
// app.js — Main Application Logic
// ScholarPath India Student Portal
// ============================================================

// ── DOM READY ──
document.addEventListener('DOMContentLoaded', () => {
  initNavbar();
  initBackToTop();
  renderScholarships(SCHOLARSHIPS);
  renderLoans();
  renderSubsidies();
  renderHelplines();
  initScholarshipFilters();
  initScholarshipModal();
  initTabSwitcher();
  // The eligibility navigator starts itself from navigator.js.
});

// ══════════════════════════════════════════════
// NAVBAR — Mobile Hamburger
// ══════════════════════════════════════════════
function initNavbar() {
  const hamburger = document.getElementById('hamburger');
  const navLinks = document.getElementById('navLinks');
  if (!hamburger || !navLinks) return;
  const views = [...document.querySelectorAll('body > section')];
  const menu = open => {
    navLinks.classList.toggle('open', open);
    hamburger.setAttribute('aria-expanded', String(open));
  };
  hamburger.onclick = () => menu(!navLinks.classList.contains('open'));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && navLinks.classList.contains('open')) {
      menu(false);
      hamburger.focus();
    }
  });
  function renderView() {
    const requested = location.hash.replace(/^#\/?/, '');
    const route = views.some(v => v.id && v.id === requested) ? requested : 'top';
    views.forEach(v => v.hidden = (v.id || 'top') !== route);
    for (const link of navLinks.children) {
      if (link.hash === '#/' + route) {
        link.setAttribute('aria-current', 'page');
        document.title = link.textContent + ' | ScholarPath India';
      } else link.removeAttribute('aria-current');
    }
    menu(false);
    const heading = document.querySelector('section:not([hidden]) :is(h1,h2)');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({preventScroll:true});
    }
    window.scrollTo(0,0);
  }
  history.scrollRestoration = 'manual';
  window.addEventListener('hashchange', renderView);
  document.addEventListener('click', e => {
    const link = e.target.closest('a[href^="#/"]');
    if (link && link.hash === location.hash) renderView();
    if (!e.target.closest('.navbar')) menu(false);
  });
  renderView();
}

// ══════════════════════════════════════════════
// BACK TO TOP
// ══════════════════════════════════════════════
function initBackToTop() {
  const btn = document.getElementById('backToTop');
  if (!btn) return;
  window.addEventListener('scroll', () => {
    btn.classList.toggle('visible', window.scrollY > 400);
  });
}

// ══════════════════════════════════════════════
// SCHOLARSHIP RENDERING
// ══════════════════════════════════════════════

/** Application window of a data.js record, worked out from today's date. */
function effectiveWindow(s) {
  if (typeof NavLegacy === 'undefined' || typeof NavEngine === 'undefined') return { state: 'unknown' };
  return NavLegacy.windowFor(s, NavEngine.todayISO());
}

function renderScholarships(list) {
  const grid = document.getElementById('scholarshipGrid');
  if (!grid) return;
  grid.innerHTML = '';

  if (list.length === 0) {
    grid.innerHTML = '<div style="color:var(--text3);text-align:center;grid-column:1/-1;padding:40px">No scholarships match the selected filter.</div>';
    return;
  }

  list.forEach(s => {
    const card = document.createElement('div');
    card.className = 'scholarship-card';
    card.dataset.id = s.id;

    // A record can say "open" long after its last date. Work the badge out from the date.
    const win = effectiveWindow(s);
    const statusBadge = win.state === 'passed'
      ? '<span class="badge badge-closed">🔴 Closed / date passed</span>'
      : s.status === 'open'
      ? '<span class="badge badge-open">🟢 Open</span>'
      : s.status === 'closed'
      ? '<span class="badge badge-closed">🔴 Closed</span>'
      : '<span class="badge badge-verify">🟡 Verify</span>';

    const typeBadges = s.type.map(t => {
      if (t === 'central') return '<span class="badge badge-central">🏛️ Central</span>';
      if (t === 'rajasthan') return '<span class="badge badge-rajasthan">🏜️ Rajasthan</span>';
      if (t === 'private') return '<span class="badge badge-private">🏢 Private</span>';
      if (t === 'girl') return '<span class="badge badge-girl">👩 Girls</span>';
      if (t === 'pwd') return '<span class="badge badge-pwd">♿ PwD</span>';
      if (t === 'merit') return '<span class="badge badge-merit">🌟 Merit</span>';
      if (t === 'minority') return '<span class="badge badge-central">🕌 Minority</span>';
      return '';
    }).join('');

    card.innerHTML = `
      <div class="sc-badges">
        ${typeBadges}
        ${statusBadge}
      </div>
      <div class="sc-title">${s.name}</div>
      <div class="sc-provider">🏢 ${s.provider}</div>
      <div class="sc-amount">${s.amountShort}</div>
      <div class="sc-mini-details">
        <div class="sc-mini-row"><span class="sc-mini-label">Income Limit:</span><span class="sc-mini-val">${s.income}</span></div>
        <div class="sc-mini-row"><span class="sc-mini-label">Deadline:</span><span class="sc-mini-val">${s.deadline}</span></div>
        <div class="sc-mini-row"><span class="sc-mini-label">Who:</span><span class="sc-mini-val">${s.category}</span></div>
      </div>
      <span class="sc-view-btn">View Full Details →</span>
    `;

    card.addEventListener('click', () => openScholarshipModal(s));
    grid.appendChild(card);
  });
}

// ══════════════════════════════════════════════
// SCHOLARSHIP FILTERS
// ══════════════════════════════════════════════
function initScholarshipFilters() {
  const filterBtns = document.querySelectorAll('.filter-btn');
  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const filter = btn.dataset.filter;
      if (filter === 'all') {
        renderScholarships(SCHOLARSHIPS);
      } else if (filter === 'overseas') {
        renderScholarships(SCHOLARSHIPS.filter(s => s.type.includes('overseas') || (s.tags && s.tags.includes('overseas'))));
      } else {
        renderScholarships(SCHOLARSHIPS.filter(s => s.type.includes(filter)));
      }
    });
  });
}

// ══════════════════════════════════════════════
// SCHOLARSHIP MODAL
// ══════════════════════════════════════════════
function initScholarshipModal() {
  const modal = document.getElementById('scholarshipModal');
  const closeBtn = document.getElementById('modalClose');
  if (!modal || !closeBtn) return;

  closeBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
}

function openScholarshipModal(s) {
  const modal = document.getElementById('scholarshipModal');
  const content = document.getElementById('modalContent');
  if (!modal || !content) return;

  const passed = effectiveWindow(s).state === 'passed';
  const statusClass = passed ? 'badge-closed' : s.status === 'open' ? 'badge-open' : s.status === 'closed' ? 'badge-closed' : 'badge-verify';
  const statusText = passed ? '🔴 Last date has passed (check the portal for extensions)' : s.status === 'open' ? '🟢 Applications Open' : s.status === 'closed' ? '🔴 Applications Closed' : '🟡 Verify Status';

  const docsList = s.documents.map(d => `<li>${d}</li>`).join('');

  content.innerHTML = `
    <div class="sc-badges" style="margin-bottom:10px">
      ${s.type.map(t => {
        if (t === 'central') return '<span class="badge badge-central">🏛️ Central Govt</span>';
        if (t === 'rajasthan') return '<span class="badge badge-rajasthan">🏜️ Rajasthan State</span>';
        if (t === 'private') return '<span class="badge badge-private">🏢 Private / CSR</span>';
        if (t === 'girl') return '<span class="badge badge-girl">👩 For Girls</span>';
        if (t === 'pwd') return '<span class="badge badge-pwd">♿ For PwD</span>';
        if (t === 'merit') return '<span class="badge badge-merit">🌟 Merit Based</span>';
        if (t === 'minority') return '<span class="badge badge-central">🕌 Minority</span>';
        return '';
      }).join('')}
      <span class="badge ${statusClass}">${statusText}</span>
    </div>
    <div class="modal-title">${s.name}</div>
    <div class="modal-provider">📋 ${s.provider} · Portal: ${s.portal}</div>

    <div class="modal-section-title">💰 Benefit & Eligibility</div>
    <div class="modal-detail-grid">
      <div class="modal-detail">
        <div class="modal-detail-label">Award Amount</div>
        <div class="modal-detail-val">${s.amount}</div>
      </div>
      <div class="modal-detail">
        <div class="modal-detail-label">Application Deadline</div>
        <div class="modal-detail-val">${s.deadline}</div>
      </div>
      <div class="modal-detail">
        <div class="modal-detail-label">Income Limit</div>
        <div class="modal-detail-val">${s.income}</div>
      </div>
      <div class="modal-detail">
        <div class="modal-detail-label">Minimum Marks</div>
        <div class="modal-detail-val">${s.marks}</div>
      </div>
      <div class="modal-detail">
        <div class="modal-detail-label">Eligible Courses</div>
        <div class="modal-detail-val">${s.course}</div>
      </div>
      <div class="modal-detail">
        <div class="modal-detail-label">Category</div>
        <div class="modal-detail-val">${s.category}</div>
      </div>
      <div class="modal-detail">
        <div class="modal-detail-label">Gender</div>
        <div class="modal-detail-val">${s.gender}</div>
      </div>
      <div class="modal-detail">
        <div class="modal-detail-label">Domicile</div>
        <div class="modal-detail-val">${s.domicile}</div>
      </div>
    </div>

    <div class="modal-section-title">📄 Required Documents</div>
    <ul class="modal-docs-list">${docsList}</ul>

    <div class="modal-section-title">📞 Contact</div>
    <div class="modal-detail-grid">
      <div class="modal-detail">
        <div class="modal-detail-label">Helpline</div>
        <div class="modal-detail-val">${s.helpPhone}</div>
      </div>
      <div class="modal-detail">
        <div class="modal-detail-label">Email</div>
        <div class="modal-detail-val">${s.helpEmail}</div>
      </div>
    </div>

    ${s.notes ? `
    <div style="margin-top:16px;padding:14px;background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.3);border-radius:10px;font-size:0.85rem;color:#FFB347;">
      ℹ️ <strong>Important Note:</strong> ${s.notes}
    </div>` : ''}

    <a href="${s.officialURL}" target="_blank" rel="noopener" class="modal-official-link">
      🔗 Visit Official Portal / Apply Now
    </a>

    <div class="modal-disclaimer">
      ⚠️ <strong>Disclaimer:</strong> This information is for guidance only. Data verified ${s.lastVerified}. Always confirm eligibility, deadline and amount on the official portal before applying. This portal does not guarantee selection, approval or payment.
    </div>
  `;

  modal.classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  const modal = document.getElementById('scholarshipModal');
  if (modal) modal.classList.remove('active');
  document.body.style.overflow = '';
}

// ══════════════════════════════════════════════
// LOANS RENDERING
// ══════════════════════════════════════════════
function renderLoans() {
  const grid = document.getElementById('loansGrid');
  if (!grid) return;

  LOANS.forEach(loan => {
    const card = document.createElement('div');
    card.className = 'loan-card';
    card.innerHTML = `
      <div class="loan-bank">🏦 ${loan.lender}</div>
      <div class="loan-name">${loan.productName}</div>
      <div class="loan-rate">${loan.rateDisplay} <span>per year</span></div>
      <div class="loan-rate-note">📅 ${loan.rateNote}</div>
      <div class="loan-details-grid">
        <div class="loan-detail">
          <div class="loan-detail-label">Max Loan</div>
          <div class="loan-detail-val">${loan.maxAmount.split('·')[0].trim()}</div>
        </div>
        <div class="loan-detail">
          <div class="loan-detail-label">Collateral</div>
          <div class="loan-detail-val">${loan.collateral.split('.')[0]}</div>
        </div>
        <div class="loan-detail">
          <div class="loan-detail-label">Margin</div>
          <div class="loan-detail-val">${loan.margin}</div>
        </div>
        <div class="loan-detail">
          <div class="loan-detail-label">Moratorium</div>
          <div class="loan-detail-val">${loan.moratorium}</div>
        </div>
        <div class="loan-detail">
          <div class="loan-detail-label">Repayment</div>
          <div class="loan-detail-val">${loan.repayment}</div>
        </div>
        <div class="loan-detail">
          <div class="loan-detail-label">Processing Fee</div>
          <div class="loan-detail-val">${loan.processingFee.split('·')[0].trim()}</div>
        </div>
      </div>
      <div style="font-size:0.8rem;color:var(--text3);margin-bottom:8px">
        <strong style="color:var(--text2)">Expenses Covered:</strong> ${loan.expenses.substring(0,100)}...
      </div>
      ${loan.girlConcession ? `<div style="font-size:0.8rem;color:var(--secondary);margin-bottom:8px">👩 ${loan.girlConcession}</div>` : ''}
      ${loan.subsidy ? `<div style="font-size:0.8rem;color:var(--accent);margin-bottom:8px">🏛️ ${loan.subsidy}</div>` : ''}
      <a href="${loan.officialURL}" target="_blank" rel="noopener" class="loan-link">🔗 Official Product Page →</a>
    `;
    grid.appendChild(card);
  });
}

// ══════════════════════════════════════════════
// SUBSIDY RENDERING
// ══════════════════════════════════════════════
function renderSubsidies() {
  const grid = document.getElementById('subsidyGrid');
  if (!grid) return;

  SUBSIDIES.forEach(sub => {
    const card = document.createElement('div');
    card.className = 'subsidy-card';
    card.innerHTML = `
      <div class="subsidy-name">${sub.name}</div>
      <div class="subsidy-desc">${sub.summary}</div>
      <div style="font-size:0.78rem;color:var(--text2);margin-bottom:6px">
        <strong>Income:</strong> ${sub.income} &nbsp;|&nbsp; <strong>Loan Cap:</strong> ${sub.loanCap}
      </div>
      ${sub.important ? `<div style="font-size:0.78rem;padding:8px;background:rgba(245,158,11,0.1);border-radius:6px;color:#FFB347;margin-bottom:10px">${sub.important}</div>` : ''}
      <div style="font-size:0.78rem;color:var(--text3)">
        📞 ${sub.phone} &nbsp;|&nbsp; ✉️ ${sub.email}
      </div>
      <a href="${sub.portal}" target="_blank" rel="noopener" style="font-size:0.8rem;color:var(--accent);display:inline-block;margin-top:8px">🔗 Official Portal →</a>
    `;
    grid.appendChild(card);
  });
}

// ══════════════════════════════════════════════
// HELPLINES RENDERING
// ══════════════════════════════════════════════
function renderHelplines() {
  const grid = document.getElementById('helplinesGrid');
  if (!grid) return;

  HELPLINES.forEach(h => {
    const card = document.createElement('div');
    card.className = 'helpline-card';
    card.innerHTML = `
      <div class="helpline-name">🏢 ${h.name}</div>
      <div class="helpline-contact">
        <div class="contact-row">
          <div class="contact-icon contact-phone">📞</div>
          <div class="contact-info">
            <span class="contact-label">Phone</span>
            <span class="contact-val">${h.phone}</span>
          </div>
        </div>
        <div class="contact-row">
          <div class="contact-icon contact-hours">🕐</div>
          <div class="contact-info">
            <span class="contact-label">Hours</span>
            <span class="contact-val">${h.hours}</span>
          </div>
        </div>
        <div class="contact-row">
          <div class="contact-icon contact-email">✉️</div>
          <div class="contact-info">
            <span class="contact-label">Email</span>
            <span class="contact-val"><a href="mailto:${h.email}">${h.email}</a></span>
          </div>
        </div>
        <div class="contact-row">
          <div class="contact-icon contact-web">🌐</div>
          <div class="contact-info">
            <span class="contact-label">Website</span>
            <span class="contact-val"><a href="${h.website}" target="_blank" rel="noopener">${h.website.replace('https://','').replace('http://','').split('/')[0]}</a></span>
          </div>
        </div>
      </div>
      ${h.note ? `<div style="margin-top:12px;font-size:0.78rem;color:var(--text3);padding:8px;background:var(--bg);border-radius:6px">${h.note}</div>` : ''}
    `;
    grid.appendChild(card);
  });
}

// ══════════════════════════════════════════════
// EMI CALCULATOR
// ══════════════════════════════════════════════
function calculateEMI() {
  const amount = parseFloat(document.getElementById('calcAmount').value);
  const rate = parseFloat(document.getElementById('calcRate').value);
  const tenure = parseFloat(document.getElementById('calcTenure').value);
  const moratoriumMonths = parseFloat(document.getElementById('calcMoratorium').value) || 0;

  const resultEl = document.getElementById('calcResult');

  if (!amount || !rate || !tenure) {
    resultEl.classList.remove('hidden');
    resultEl.innerHTML = '<div style="color:var(--danger)">Please fill in Loan Amount, Interest Rate and Tenure.</div>';
    return;
  }

  const monthlyRate = rate / 100 / 12;
  const tenureMonths = tenure * 12;

  // Interest during moratorium (simple accumulation for estimation)
  const moratoriumInterest = amount * monthlyRate * moratoriumMonths;
  const principalAfterMoratorium = amount + moratoriumInterest;

  // EMI calculation
  let emi = 0;
  if (monthlyRate === 0) {
    emi = principalAfterMoratorium / tenureMonths;
  } else {
    emi = principalAfterMoratorium * monthlyRate * Math.pow(1 + monthlyRate, tenureMonths) / (Math.pow(1 + monthlyRate, tenureMonths) - 1);
  }

  const totalPayable = emi * tenureMonths;
  const totalInterest = totalPayable - principalAfterMoratorium + moratoriumInterest;

  const fmt = (n) => '₹' + Math.round(n).toLocaleString('en-IN');

  resultEl.classList.remove('hidden');
  resultEl.innerHTML = `
    <div class="calc-row"><span>Loan Amount</span><span>${fmt(amount)}</span></div>
    <div class="calc-row"><span>Interest Rate</span><span>${rate}% per year (floating)</span></div>
    <div class="calc-row"><span>Moratorium Period</span><span>${moratoriumMonths} months</span></div>
    <div class="calc-row"><span>Est. Interest During Moratorium</span><span>${fmt(moratoriumInterest)}</span></div>
    <div class="calc-row"><span>Principal After Moratorium</span><span>${fmt(principalAfterMoratorium)}</span></div>
    <div class="calc-row"><span>Repayment Tenure</span><span>${tenure} years (${tenureMonths} EMIs)</span></div>
    <div class="calc-row"><span>Total Interest Payable</span><span>${fmt(totalInterest)}</span></div>
    <div class="calc-row"><span>Total Amount Payable</span><span>${fmt(totalPayable)}</span></div>
    <div class="calc-row"><span>📌 Estimated Monthly EMI</span><span>${fmt(emi)}</span></div>
    <div style="font-size:0.75rem;color:var(--text3);margin-top:10px">⚠️ This is an estimate only — not a lender quote. Floating rates may change. Consult your bank for the actual repayment schedule.</div>
  `;
}

// ══════════════════════════════════════════════
// EMAIL COMPOSER
// ══════════════════════════════════════════════
function draftEmail() {
  const dept = document.getElementById('emailDept').value;
  const queryType = document.getElementById('emailQueryType').value;
  const name = document.getElementById('emailName').value || '[Your Name & Application Number]';
  const draftEl = document.getElementById('emailDraft');

  if (!dept) {
    draftEl.classList.remove('hidden');
    draftEl.textContent = '⚠️ Please select a department first.';
    return;
  }

  const contact = EMAIL_CONTACTS[dept];
  if (!contact) return;

  const queryDescriptions = {
    status: 'check the current status of my application',
    payment: 'enquire about a pending scholarship payment',
    eligibility: 'clarify my eligibility for a scheme',
    document: 'confirm the documents required and submission process',
    renewal: 'understand the renewal process for my scholarship',
    other: 'get assistance with a query'
  };

  // The draft contains text the user typed, so it is only ever put in the page as text
  // (textContent), never as HTML or inside an inline onclick attribute.
  const draft = `To: ${contact.email}
Subject: ${contact.subject} — ${name}

Respected Team,

I am writing to ${queryDescriptions[queryType] || 'get assistance'}.

Name & Application/Reference: ${name}
Query Type: ${queryDescriptions[queryType] || queryType}

[Please add your specific details here — scheme name, application number, academic year, the issue you are facing, and any reference numbers you have received.]

I would appreciate a response at the earliest. Please let me know if any additional information or documents are required.

Thank you for your time.

Yours sincerely,
${name.split(',')[0] || '[Your Name]'}
[Your Mobile Number]
[Your Email Address]
[Date: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}]

---
Contact found on: ScholarPath India Portal | Official contact source: ${contact.name}`;

  draftEl.classList.remove('hidden');
  draftEl.textContent = '';

  const warn = document.createElement('div');
  warn.style.cssText = 'margin-bottom:10px;font-size:0.8rem;color:var(--warning)';
  warn.textContent = '⚠️ Review this draft carefully before sending. This is a template — fill in your specific details.';

  const pre = document.createElement('pre');
  pre.style.cssText = 'white-space:pre-wrap;font-family:monospace;font-size:0.82rem;line-height:1.7';
  pre.textContent = draft;

  const copyBtn = document.createElement('button');
  copyBtn.className = 'copy-btn';
  copyBtn.textContent = '📋 Copy to Clipboard';
  copyBtn.addEventListener('click', () => copyEmailDraft(copyBtn, draft));

  const sendTo = document.createElement('div');
  sendTo.style.cssText = 'margin-top:12px;font-size:0.8rem;color:var(--text3)';
  sendTo.append('📧 Send to: ');
  const strong = document.createElement('strong');
  strong.textContent = contact.email;
  sendTo.append(strong);

  draftEl.append(warn, pre, copyBtn, sendTo);
}

function copyEmailDraft(btn, text) {
  navigator.clipboard.writeText(text).then(() => {
    btn.textContent = '✅ Copied!';
    setTimeout(() => btn.textContent = '📋 Copy to Clipboard', 2000);
  }).catch(() => {
    btn.textContent = '❌ Copy failed — select manually';
  });
}

// ══════════════════════════════════════════════
// TAB SWITCHER (Document Checklist)
// ══════════════════════════════════════════════
function initTabSwitcher() {
  const tabBtns = document.querySelectorAll('.tab-btn');
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const parentCard = btn.closest('.resource-card');
      if (!parentCard) return;
      parentCard.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      parentCard.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      const tabId = 'tab-' + btn.dataset.tab;
      const tabContent = document.getElementById(tabId);
      if (tabContent) tabContent.classList.add('active');
    });
  });
}

// ══════════════════════════════════════════════
// CONTACT & FEEDBACK (ScholarPathIndia@proton.me)
// ══════════════════════════════════════════════
function copyContactEmail(btn) {
  const email = 'ScholarPathIndia@proton.me';
  const originalHTML = btn.innerHTML;

  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(email).then(() => {
      btn.innerHTML = '<span class="copy-text">✅ Copied!</span>';
      setTimeout(() => { btn.innerHTML = originalHTML; }, 2500);
    }).catch(() => fallbackCopy(email, btn, originalHTML));
  } else {
    fallbackCopy(email, btn, originalHTML);
  }
}

function fallbackCopy(text, btn, originalHTML) {
  const tempInput = document.createElement('input');
  tempInput.value = text;
  document.body.appendChild(tempInput);
  tempInput.select();
  try {
    document.execCommand('copy');
    btn.innerHTML = '<span class="copy-text">✅ Copied!</span>';
    setTimeout(() => { btn.innerHTML = originalHTML; }, 2500);
  } catch (err) {
    btn.innerHTML = '<span class="copy-text">❌ Copy failed</span>';
    setTimeout(() => { btn.innerHTML = originalHTML; }, 2500);
  }
  document.body.removeChild(tempInput);
}

function focusFeedbackForm() {
  const block = document.getElementById('feedbackFormBlock');
  if (block) {
    block.scrollIntoView({ behavior: 'instant', block: 'center' });
    const nameInput = document.getElementById('contactSenderName');
    if (nameInput) setTimeout(() => nameInput.focus(), 400);
  }
}

function handleContactSubmit(event) {
  event.preventDefault();

  const name = document.getElementById('contactSenderName').value.trim();
  const category = document.getElementById('contactCategory').value;
  const message = document.getElementById('contactMessage').value.trim();
  const resultEl = document.getElementById('contactFormResult');

  const subject = encodeURIComponent(`[ScholarPath India] ${category} from ${name}`);
  const body = encodeURIComponent(
    `Hello ScholarPath India Team,\n\n` +
    `Sender: ${name}\n` +
    `Category: ${category}\n\n` +
    `Message / Suggestion / Feedback:\n${message}\n\n` +
    `---\nSent via ScholarPath India Student Portal`
  );

  const mailtoLink = `mailto:ScholarPathIndia@proton.me?subject=${subject}&body=${body}`;

  // Open default email client
  window.location.href = mailtoLink;

  if (resultEl) {
    resultEl.classList.remove('hidden');
    resultEl.style.background = 'rgba(34, 197, 94, 0.15)';
    resultEl.style.border = '1px solid rgba(34, 197, 94, 0.35)';
    resultEl.style.color = 'var(--success)';
    resultEl.innerHTML = `
      <strong>✅ Email Client Opened!</strong><br/>
      Your message draft has been transferred to your email app ready to send to <strong>ScholarPathIndia@proton.me</strong>.<br/>
      If your email client didn't open automatically, <a href="${mailtoLink}" style="color:var(--accent);text-decoration:underline;">click here to open manually</a>.
    `;
  }
}

// ══════════════════════════════════════════════
// TERMS & LEGAL DISCLAIMER MODAL
// ══════════════════════════════════════════════
function openTermsModal() {
  const modal = document.getElementById('termsModal');
  if (!modal) return;
  modal.classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeTermsModal() {
  const modal = document.getElementById('termsModal');
  if (!modal) return;
  modal.classList.remove('active');
  document.body.style.overflow = '';
}

// Close terms modal on background click or ESC key
document.addEventListener('DOMContentLoaded', () => {
  const termsModal = document.getElementById('termsModal');
  if (termsModal) {
    termsModal.addEventListener('click', (e) => {
      if (e.target === termsModal) closeTermsModal();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeTermsModal();
  });
});
