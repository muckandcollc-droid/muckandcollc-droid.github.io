/* Muck & Co LLC — Commercial Storefront Interactive Controls (Vanilla JS) */
(function () {
  // 1. Mobile nav drawer
  var menuBtn = document.querySelector('.mc-menu-btn');
  var nav = document.getElementById('mc-primary-nav');
  if (menuBtn && nav) {
    menuBtn.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
  }

  // 2. Mega-menu dropdowns (click + keyboard Escape + outside click)
  var navItems = Array.prototype.slice.call(document.querySelectorAll('.mc-nav-item[data-dropdown]'));
  function closeAll(except) {
    navItems.forEach(function (item) {
      if (item !== except) {
        item.classList.remove('is-open');
        var btn = item.querySelector('.mc-nav-trigger');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      }
    });
  }
  navItems.forEach(function (item) {
    var btn = item.querySelector('.mc-nav-trigger');
    if (!btn) return;
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      var willOpen = !item.classList.contains('is-open');
      closeAll(item);
      item.classList.toggle('is-open', willOpen);
      btn.setAttribute('aria-expanded', String(willOpen));
    });
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.mc-nav-item[data-dropdown]')) closeAll(null);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeAll(null);
      if (nav && nav.classList.contains('is-open')) {
        nav.classList.remove('is-open');
        if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
      }
    }
  });

  // 3. Product 2-view screenshot gallery switchers
  document.querySelectorAll('[data-gallery]').forEach(function (card) {
    var btns = Array.prototype.slice.call(card.querySelectorAll('.prod-view-btn'));
    var imgs = Array.prototype.slice.call(card.querySelectorAll('.prod-screen img'));
    var preload = function () {};
    if (imgs.length > 1) {
      var preloaded = false;
      preload = function () {
        if (preloaded) return;
        preloaded = true;
        imgs.forEach(function (img) {
          img.loading = 'eager';
          if (img.decode) img.decode().catch(function () {});
        });
      };
      ['pointerenter', 'pointerdown', 'focusin', 'touchstart'].forEach(function (type) {
        card.addEventListener(type, preload, { passive: true });
      });
    }
    btns.forEach(function (btn, idx) {
      btn.addEventListener('click', function () {
        preload();
        btns.forEach(function (b, i) {
          var active = i === idx;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        imgs.forEach(function (img, i) {
          img.classList.toggle('is-hidden', i !== idx);
        });
      });
    });
  });

  // 4. Resources hub industry filter
  var filterBtns = Array.prototype.slice.call(document.querySelectorAll('.filter-btn[data-filter]'));
  var resCards = Array.prototype.slice.call(document.querySelectorAll('.res-card[data-cat]'));
  var countEl = document.getElementById('res-count');
  if (filterBtns.length && resCards.length) {
    filterBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var cat = btn.getAttribute('data-filter');
        filterBtns.forEach(function (b) {
          var active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        var shown = 0;
        resCards.forEach(function (card) {
          var cats = (card.getAttribute('data-cat') || '').split(' ');
          var match = cat === 'all' || cats.indexOf(cat) !== -1;
          card.classList.toggle('is-hidden', !match);
          if (match) shown++;
        });
        if (countEl) countEl.textContent = shown + (shown === 1 ? ' resource' : ' resources');
      });
    });
  }

  // 5. Auto-populate data-label on responsive tables for stacked mobile cards
  document.querySelectorAll('table.mc-table, table.pricing-table').forEach(function (tbl) {
    var headers = Array.prototype.slice.call(tbl.querySelectorAll('thead th')).map(function (th) {
      return (th.textContent || '').trim();
    });
    if (!headers.length) return;
    tbl.querySelectorAll('tbody tr').forEach(function (tr) {
      Array.prototype.slice.call(tr.querySelectorAll('td')).forEach(function (td, i) {
        if (!td.getAttribute('data-label') && headers[i]) {
          td.setAttribute('data-label', headers[i]);
        }
      });
    });
  });
})();
