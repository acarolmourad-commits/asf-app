/* ASF interface standard, 2026-12-09.
   Presentation only: preserve application nodes, destinations and event handlers.
   This module does not load data, use storage or register a service worker. */
(function () {
  'use strict';

  var VERSION = '20261209';
  var LABELS = {
    skip: ['Pular para o conteúdo', 'Skip to content'],
    back: ['Voltar à ASF', 'Back to ASF'],
    guide: ['Guia de apps', 'App guide'],
    forecast: ['Previsão', 'Forecast'],
    network: ['Navegação da rede ASF', 'ASF network navigation'],
    more: ['Mais apps', 'More apps'],
    table: ['Tabela: deslize para ver todas as colunas', 'Table: scroll to view all columns']
  };

  function ready(callback) {
    // This file is deferred. Inline app menus register their DOMContentLoaded
    // callbacks during parsing; let them mount before adapting their own nodes.
    if (document.readyState !== 'complete') {
      document.addEventListener('DOMContentLoaded', callback, { once: true });
    } else callback();
  }

  function isEnglish() {
    return /^en(?:-|$)/i.test(document.documentElement.lang || '') ||
      new URLSearchParams(location.search).get('lang') === 'en';
  }

  function text(key) { return LABELS[key][isEnglish() ? 1 : 0]; }

  function uniqueId(base) {
    var id = base, suffix = 2;
    while (document.getElementById(id)) id = base + '-' + suffix++;
    return id;
  }

  function pageKey(value) {
    try {
      var url = new URL(value, location.href);
      if (!/^https?:$/.test(url.protocol)) return null;
      url.searchParams.sort();
      return url.origin + url.pathname + url.search;
    } catch (_) { return null; }
  }

  function markCurrent(container) {
    var current = pageKey(location.href), matched = false;
    container.querySelectorAll('a[href]').forEach(function (link) {
      var href = link.getAttribute('href');
      // In-page section links are not the current page in a site/language menu.
      var localSection = href.charAt(0) === '#';
      var match = !localSection && pageKey(link.href) === current;
      if (link.getAttribute('aria-current') === 'page') link.removeAttribute('aria-current');
      if (match && !matched) {
        link.setAttribute('aria-current', 'page');
        matched = true;
      }
    });
  }

  function primaryContent() {
    var main = document.querySelector('main') || document.querySelector('[role="main"]');
    if (main) return main;
    if (document.body.dataset.asfLayout === 'utility') {
      var card = document.querySelector('body > .card');
      if (card) { card.setAttribute('role', 'main'); return card; }
    }
    var candidates = document.querySelectorAll('.content, body > .wrap, body > .container, body > .app-container, body > #app');
    for (var i = 0; i < candidates.length; i++) {
      if (!candidates[i].closest('header, nav, footer, [role="navigation"]')) return candidates[i];
    }
    if (document.body.dataset.asfLayout === 'document') {
      var content = Array.prototype.filter.call(document.body.children, function (node) {
        return !node.matches('script, style, link, header, nav, footer, noscript, [role="navigation"], .skip-link, .asf-skip-link');
      });
      if (content.length) {
        main = document.createElement('main');
        document.body.insertBefore(main, content[0]);
        content.forEach(function (node) { main.appendChild(node); });
        return main;
      }
    }
    return document.body;
  }

  function prepareSkip(main) {
    var candidates = document.querySelectorAll('a.asf-skip-link, a.skip-link, a.skip-to-content');
    var skip = candidates[0];
    if (!skip) {
      skip = Array.prototype.find.call(document.querySelectorAll('a[href^="#"]'), function (link) {
        return /^(?:pular|ir) para (?:o |as )?(?:conte[uú]do|previsões)|^skip to (?:main|content|forecast)/i.test(link.textContent.trim());
      });
    }
    if (!main.id) main.id = uniqueId('asf-main');
    if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
    if (main !== document.body) main.classList.add('asf-standard-content');
    if (!skip) {
      skip = document.createElement('a');
      skip.dataset.asfLabel = 'skip';
      skip.textContent = text('skip');
    }
    skip.classList.add('asf-skip-link');
    skip.href = '#' + encodeURIComponent(main.id);
    // The content shortcut should be the first keyboard stop on every page.
    document.body.insertBefore(skip, document.body.firstChild);
    return skip;
  }

  function makeLink(key, className) {
    var link = document.createElement('a');
    link.className = className || '';
    link.dataset.asfLink = key;
    var label = document.createElement('span');
    label.dataset.asfLabel = key === 'home' ? 'back' : key;
    label.textContent = text(label.dataset.asfLabel);
    link.appendChild(label);
    return link;
  }

  function makeBar(skip) {
    var body = document.body;
    if (body.dataset.asfLayout === 'home' || body.classList.contains('asf-home-page')) return;
    if (document.querySelector('.asf-standard-bar')) return;
    var legacy = document.querySelector('nav.asf-sat-nav');
    var bar = document.createElement('div');
    bar.className = 'asf-standard-bar';
    bar.setAttribute('role', 'navigation');
    bar.dataset.asfAriaLabel = 'network';
    bar.setAttribute('aria-label', text('network'));
    var brand = makeLink('home', 'asf-standard-brand');
    var mark = document.createElement('span');
    mark.className = 'asf-standard-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = 'ASF';
    brand.insertBefore(mark, brand.firstChild);
    bar.appendChild(brand);
    var links = document.createElement('div');
    links.className = 'asf-standard-links';
    links.appendChild(makeLink('guide'));
    links.appendChild(makeLink('forecast'));
    bar.appendChild(links);
    body.insertBefore(bar, skip.nextSibling);

    if (legacy) {
      // Move the original navigation, including its listeners and nested menus.
      // Only this explicitly identified legacy network menu is relocated.
      var menu = document.createElement('details');
      menu.className = 'asf-standard-menu';
      var summary = document.createElement('summary');
      summary.dataset.asfLabel = 'more';
      summary.textContent = text('more');
      menu.appendChild(summary);
      legacy.classList.add('asf-standard-nav', 'asf-standard-legacy-links');
      menu.appendChild(legacy);
      links.appendChild(menu);
      menu.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && menu.open) {
          menu.open = false;
          summary.focus();
          event.stopPropagation();
        }
      });
      menu.addEventListener('click', function (event) {
        if (event.target.closest('a[href]')) menu.open = false;
      });
      document.addEventListener('click', function (event) {
        if (menu.open && !menu.contains(event.target)) menu.open = false;
      });
    }
  }

  function isLanguageMenu(nav) {
    var links = Array.prototype.slice.call(nav.querySelectorAll('a[href]'));
    if (!links.length || nav.querySelector('button, input, select, textarea, [role="tab"]')) return false;
    var name = nav.getAttribute('aria-label') || '';
    if (/idioma|language|língua|lingua/i.test(name)) return true;
    return links.length > 1 && links.every(function (link) {
      return link.hasAttribute('hreflang') || link.hasAttribute('lang') ||
        /^(?:portugu[eê]s|english|pt(?:-br)?|en)$/i.test(link.textContent.trim());
    });
  }

  function prepareNavigation() {
    // The hub homepage already has its own tested navigation and app sections.
    if (document.body.dataset.asfLayout === 'home') return;
    document.querySelectorAll('nav, [role="navigation"], .language-switch, .lang-switch').forEach(function (nav) {
      if (nav.matches('.asf-standard-bar, #asf-network-bar, .bottom-nav, .asf-bottom-nav') ||
          nav.closest('#header-menu, .bottom-nav, .asf-bottom-nav') ||
          nav.id === 'header-menu') return;
      if (document.body.dataset.asfLayout === 'partner' && nav.matches('.top')) return;
      if (isLanguageMenu(nav)) {
        nav.classList.add('asf-standard-language');
        markCurrent(nav);
        return;
      }
      // Button-based tabs, filters and application toolbars keep their own layout.
      if (!nav.querySelector('a[href]') || nav.querySelector('button, input, select, textarea, [role="tab"]')) return;
      nav.classList.add('asf-standard-nav');
      markCurrent(nav);
    });
  }

  function prepareHero() {
    var body = document.body;
    if (body.dataset.asfLayout === 'home' || body.dataset.asfLayout === 'partner' || body.classList.contains('asf-home-page')) return;
    var header = document.querySelector('body > header');
    if (!header || !header.querySelector('h1')) return;
    if (header.matches('.partner-hero, .cover') || header.querySelector('picture, img, video, canvas, iframe')) return;
    var withBackground = [header].concat(Array.prototype.slice.call(header.querySelectorAll('[style*="background"], .hero-image, .cover')));
    if (withBackground.some(function (el) { return /url\(/i.test(getComputedStyle(el).backgroundImage); })) return;
    header.classList.add('asf-standard-hero');
  }

  function tableContainer(table, main) {
    for (var node = table.parentElement; node && node !== main && node !== document.body; node = node.parentElement) {
      if (node.matches('.asf-standard-table, .table-scroll, .table-wrap, .table-wrapper, .table-responsive')) return node;
      if (/^(?:auto|scroll)$/.test(getComputedStyle(node).overflowX)) return node;
    }
    return null;
  }

  function prepareTables(main) {
    document.querySelectorAll('table').forEach(function (table) {
      if (table.matches('[role="presentation"], [role="none"]') || table.closest('[hidden], [aria-hidden="true"], template')) return;
      var wrapper = tableContainer(table, main);
      if (!wrapper) {
        wrapper = document.createElement('div');
        table.parentNode.insertBefore(wrapper, table);
        wrapper.appendChild(table);
      }
      wrapper.classList.add('asf-standard-table');
      if (!wrapper.hasAttribute('tabindex')) wrapper.setAttribute('tabindex', '0');
      if (!wrapper.hasAttribute('role')) wrapper.setAttribute('role', 'region');
      if (!wrapper.hasAttribute('aria-label') && !wrapper.hasAttribute('aria-labelledby')) {
        var caption = table.querySelector('caption');
        if (caption && caption.textContent.trim()) {
          if (!caption.id) caption.id = uniqueId('asf-table-caption');
          wrapper.setAttribute('aria-labelledby', caption.id);
        } else {
          wrapper.dataset.asfAriaLabel = 'table';
          wrapper.setAttribute('aria-label', text('table'));
        }
      }
    });
  }

  function prepareFooter() {
    var body = document.body;
    var mains = document.querySelectorAll('main');
    var main = mains.length === 1 ? mains[0] : null;
    if (main) {
      document.querySelectorAll('section.faq, div.faq, section#faq').forEach(function (faq) {
        if (!main.contains(faq) && !faq.closest('article, header, nav, footer, form, dialog')) main.appendChild(faq);
      });
    }
    var footers = Array.prototype.filter.call(body.children, function (node) { return node.tagName === 'FOOTER'; });
    if (!footers.length) return;
    var footer = footers[footers.length - 1];
    footer.classList.add('asf-standard-footer');
    var groups = document.createDocumentFragment();
    footers.slice(0, -1).forEach(function (earlier) {
      var group = document.createElement('div');
      Array.prototype.forEach.call(earlier.attributes, function (attribute) {
        if (attribute.name !== 'role') group.setAttribute(attribute.name, attribute.value);
      });
      group.classList.add('asf-standard-footer-group');
      while (earlier.firstChild) group.appendChild(earlier.firstChild);
      groups.appendChild(group);
      earlier.remove();
    });
    footer.insertBefore(groups, footer.firstChild);
    if (main && (main.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_PRECEDING)) {
      main.insertAdjacentElement('afterend', footer);
    }
    var network = document.getElementById('asf-network-bar');
    if (network && network.parentNode === body && footer.parentNode === body) body.insertBefore(network, footer);
  }

  function updateLabels() {
    document.querySelectorAll('[data-asf-label]').forEach(function (node) {
      var key = node.dataset.asfLabel;
      if (LABELS[key]) node.textContent = text(key);
    });
    document.querySelectorAll('[data-asf-aria-label]').forEach(function (node) {
      var key = node.dataset.asfAriaLabel;
      if (LABELS[key]) node.setAttribute('aria-label', text(key));
    });
    var suffix = isEnglish() ? '?lang=en' : '';
    var destinations = {
      home: 'https://asf.surf/' + suffix,
      guide: 'https://asf.surf/guia-apps.html' + suffix,
      forecast: 'https://previsao.asf.surf/' + suffix
    };
    document.querySelectorAll('.asf-standard-bar a[data-asf-link]').forEach(function (link) {
      if (destinations[link.dataset.asfLink]) link.href = destinations[link.dataset.asfLink];
    });
    document.querySelectorAll('.asf-standard-language').forEach(markCurrent);
  }

  ready(function () {
    var body = document.body;
    if (!body || !body.classList.contains('asf-standard') || body.dataset.asfStandardReady === VERSION) return;
    body.dataset.asfStandardReady = VERSION;
    var main = primaryContent();
    var skip = prepareSkip(main);
    makeBar(skip);
    prepareHero();
    prepareNavigation();
    prepareTables(main);
    prepareFooter();
    updateLabels();
    // Existing translation modules dispatch this event; no broad DOM observer.
    window.addEventListener('asf:languagechange', updateLabels);
  });
})();
