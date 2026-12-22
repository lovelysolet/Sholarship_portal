// ============================================================
// auth.js — Google OAuth Sign-In ONLY for ScholarPath India.
// Uses Google Identity Services (https://accounts.google.com/gsi/client).
// Manual/unverified Gmail entry is disabled.
// ============================================================
(function () {
  var USER_KEY = 'scholarpath.user.v1';
  var GOOGLE_CLIENT_ID = '1098238883744-fp743tteud78qu6gv9362lau026tat84.apps.googleusercontent.com';

  function $(id) { return document.getElementById(id); }

  function getLocale() {
    var lang = document.documentElement.lang === 'hi' ? 'hi' : 'en';
    return (window.NavLocales && window.NavLocales[lang]) || (window.NavLocales && window.NavLocales.en) || {};
  }

  function t(key, fallback) {
    var dict = getLocale();
    return dict[key] || fallback || key;
  }

  function getSavedUser() {
    try {
      var raw = localStorage.getItem(USER_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      // Only allow sessions verified by real Google OAuth
      if (!parsed || !parsed.email || parsed.provider !== 'google-oauth' || !parsed.emailVerified) {
        localStorage.removeItem(USER_KEY);
        return null;
      }
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function saveUser(user) {
    try {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch (e) {}
  }

  function clearUser() {
    try {
      localStorage.removeItem(USER_KEY);
    } catch (e) {}
  }

  function decodeJwtPayload(token) {
    try {
      var parts = String(token || '').split('.');
      if (parts.length < 2) return null;
      var base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      var json = decodeURIComponent(
        atob(base64)
          .split('')
          .map(function (c) {
            return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
          })
          .join('')
      );
      return JSON.parse(json);
    } catch (e) {
      return null;
    }
  }

  function showNotice(msg, isError) {
    var box = $('loginNotice');
    if (!box) return;
    if (!msg) {
      box.classList.add('hidden');
      box.textContent = '';
      return;
    }
    box.textContent = msg;
    box.className = 'nav-notice ' + (isError ? 'login-notice-err' : 'login-notice-ok');
  }

  function updateNavLink(user) {
    var link = $('navLoginLink');
    if (!link) return;
    if (user) {
      var first = (user.name || user.email.split('@')[0]).split(' ')[0];
      link.textContent = '👤 ' + first;
      link.classList.add('nav-user-pill');
    } else {
      link.textContent = t('nav.login', 'Login');
      link.classList.remove('nav-user-pill');
    }
  }

  function renderAuthState() {
    var user = getSavedUser();
    var signedOutView = $('loginSignedOut');
    var signedInView = $('loginSignedIn');
    updateNavLink(user);

    if (!signedOutView || !signedInView) return;

    if (user) {
      signedOutView.classList.add('hidden');
      signedInView.classList.remove('hidden');

      var avatar = $('loginUserAvatar');
      var initial = $('loginUserInitial');
      var nameEl = $('loginUserName');
      var emailEl = $('loginUserEmail');
      var badgeEl = $('loginAuthBadge');

      if (nameEl) nameEl.textContent = user.name || user.email.split('@')[0];
      if (emailEl) emailEl.textContent = user.email;
      if (badgeEl) badgeEl.textContent = t('login.badgeGoogle', 'Verified via Google Sign-In');
      if (avatar && initial) {
        if (user.picture) {
          avatar.src = user.picture;
          avatar.classList.remove('hidden');
          initial.classList.add('hidden');
        } else {
          avatar.classList.add('hidden');
          initial.classList.remove('hidden');
          initial.textContent = ((user.name || user.email)[0] || 'G').toUpperCase();
        }
      }
    } else {
      signedInView.classList.add('hidden');
      signedOutView.classList.remove('hidden');
      renderGoogleButton();
    }
  }

  var gsiLoaded = false;
  function loadGsiScript(cb) {
    if (window.google && window.google.accounts && window.google.accounts.id) {
      return cb();
    }
    if (gsiLoaded) return;
    gsiLoaded = true;
    var s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.onload = cb;
    s.onerror = function () {
      showNotice(t('login.errGoogle', 'Could not verify Google account. Please try again.'), true);
    };
    document.head.appendChild(s);
  }

  function handleGoogleCredential(response) {
    var payload = decodeJwtPayload(response && response.credential);
    if (!payload || !payload.email || payload.email_verified !== true) {
      showNotice(t('login.errGoogle', 'Could not verify Google account. Please try again.'), true);
      return;
    }
    if (payload.aud && payload.aud !== GOOGLE_CLIENT_ID) {
      showNotice(t('login.errGoogle', 'Could not verify Google account. Please try again.'), true);
      return;
    }
    saveUser({
      email: payload.email,
      name: payload.name || payload.email.split('@')[0],
      picture: payload.picture || '',
      emailVerified: true,
      provider: 'google-oauth',
      signedInAt: new Date().toISOString()
    });
    showNotice('', false);
    renderAuthState();
  }

  function renderGoogleButton() {
    var slot = $('googleSignInSlot');
    if (!slot) return;
    loadGsiScript(function () {
      if (!window.google || !window.google.accounts || !window.google.accounts.id) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleGoogleCredential
      });
      slot.innerHTML = '';
      window.google.accounts.id.renderButton(slot, {
        theme: 'outline',
        size: 'large',
        width: 320,
        text: 'continue_with',
        shape: 'pill'
      });
    });
  }

  function init() {
    var logoutBtn = $('loginSignOutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', function () {
        clearUser();
        if (window.google && window.google.accounts && window.google.accounts.id) {
          try { window.google.accounts.id.disableAutoSelect(); } catch (e) {}
        }
        showNotice(t('login.signedOutMsg', 'You have been signed out.'), false);
        renderAuthState();
      });
    }

    // Re-sync navbar text when language is toggled
    document.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('.lang-btn')) {
        setTimeout(renderAuthState, 0);
      }
    });

    renderAuthState();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
