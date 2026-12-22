// ============================================================
// i18n.js — Turns engine reason codes into text in the chosen language.
//
//   var i18n = NavI18n.make(NavLocales, 'hi');
//   i18n.t('nav.title')                         -> text with {placeholders} filled
//   i18n.reason({ code:'INCOME_ABOVE', params }) -> sentence
//   i18n.warning(w, { ruleName })               -> sentence
//   i18n.date('2026-12-31')                     -> '31 Dec 2026' / '31 दिस॰ 2026'
//
// Works in the browser (window.NavI18n) and in Node (require).
// ============================================================
(function (root, factory) {
  var deps = (typeof module === 'object' && module.exports)
    ? [require('./states.js')]
    : [root.NavStates];
  var api = factory.apply(null, deps);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NavI18n = api;
})(typeof self !== 'undefined' ? self : this, function (NavStates) {

  var NUM = typeof Intl !== 'undefined' ? new Intl.NumberFormat('en-IN') : { format: String };

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function make(locales, initialLang) {
    var lang = locales[initialLang] ? initialLang : 'en';

    function raw(key) {
      var s = locales[lang][key];
      if (s === undefined) s = locales.en[key];
      return s;
    }

    function has(key) { return raw(key) !== undefined; }

    /** Looks up a key and fills {placeholders}. Missing keys come back as the key itself. */
    function t(key, params) {
      var s = raw(key);
      if (s === undefined) return key;
      return s.replace(/\{(\w+)\}/g, function (m, name) {
        return params && params[name] !== undefined ? params[name] : m;
      });
    }

    function money(n) { return '₹' + NUM.format(n); }

    function date(iso) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
      if (!m) return iso || '';
      var months = raw('months').split(',');
      return +m[3] + ' ' + months[+m[2] - 1] + ' ' + m[1];
    }

    function stateName(code) {
      var s = NavStates.byCode(code);
      return s ? (s[lang] || s.en) : code;
    }

    function groupLabel(code) { return code === 'minority' ? t('group.minority') : t('category.' + code); }

    function list(codes, labelFn) { return codes.map(labelFn).join(', '); }

    /** Converts raw engine params into display text for the placeholders. */
    function display(code, p) {
      var out = {};
      Object.keys(p || {}).forEach(function (k) { out[k] = p[k]; });
      ['income', 'max', 'total'].forEach(function (k) { if (typeof out[k] === 'number') out[k] = money(out[k]); });
      if (out.allowed && code === 'LEVEL_MISMATCH') out.allowed = list(out.allowed, function (c) { return t('level.' + c); });
      if (out.allowed && code === 'GROUP_MISMATCH') out.allowed = list(out.allowed, groupLabel);
      if (out.groups) out.groups = list(out.groups, groupLabel);
      if (out.special) out.special = list(out.special, function (c) { return t('special.' + c); });
      if (out.required && code === 'SPECIAL_MISMATCH') out.required = list(out.required, function (c) { return t('special.' + c); });
      if (out.states) out.states = list(out.states, stateName);
      ['date', 'issued', 'expiresOn', 'deadline', 'termEnd', 'today'].forEach(function (k) { if (out[k]) out[k] = date(out[k]); });
      return out;
    }

    /** One reason from engine.evaluate / legacy-matcher as a sentence. */
    function reason(r) {
      var p = r.params || {};
      var key = 'reason.' + r.code;
      if (r.code === 'GENDER_MISMATCH') key += '.' + p.required;
      else if (r.code === 'DOMICILE_MISMATCH' && p.region) key += '.' + p.region;
      else if (r.code === 'INCOME_ABOVE' && p.strict) key += '.strict';
      return t(key, display(r.code, p));
    }

    function confirm(c) { return t('confirm.' + c.code, display(c.code, c.params)); }
    function notice(n) { return t('notice.' + n.code); }
    function missing(fact) { return t('missing.' + fact); }

    /** A checklist warning. `ctx.ruleName(id)` supplies scheme names. */
    function warning(w, ctx) {
      var p = display(w.code, w.params);
      if (w.itemId) p.item = t('item.' + w.itemId);
      if (w.ruleId !== undefined && ctx && ctx.ruleName) p.scheme = ctx.ruleName(w.ruleId);
      return t('warn.' + w.code, p);
    }

    return {
      get lang() { return lang; },
      setLang: function (l) { if (locales[l]) lang = l; return lang; },
      t: t, has: has, money: money, date: date, stateName: stateName,
      reason: reason, confirm: confirm, notice: notice, missing: missing, warning: warning,
      display: display, escapeHtml: escapeHtml
    };
  }

  return { make: make, escapeHtml: escapeHtml };
});
