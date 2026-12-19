// La Cucina – små förbättringar ovanpå en helt statisk sida.
document.documentElement.classList.add('js');

/* ---------- Header: solid bakgrund efter hero, mobilmeny ---------- */
(() => {
  const header = document.querySelector('.site-header');
  const hero = document.querySelector('.hero');
  const nav = document.getElementById('nav');
  const toggle = document.querySelector('.nav-toggle');
  if (!header || !nav || !toggle) return;

  const update = () => {
    const pastHero = hero ? window.scrollY > hero.offsetHeight - header.offsetHeight - 10 : true;
    header.classList.toggle('is-solid', pastHero || nav.classList.contains('is-open'));
  };
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { update(); ticking = false; });
  }, { passive: true });
  window.addEventListener('resize', update);
  update();

  const setOpen = (open) => {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.querySelector('.sr-only').textContent = open ? 'Stäng meny' : 'Visa meny';
    update();
  };
  toggle.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) { setOpen(false); toggle.focus(); }
  });
})();

/* ---------- Öppettider: "Öppet nu", dagens rad och tillfälliga tider ----------
   Tiderna läses från HTML:en (data-days / data-dates / data-hours), så de bara
   behöver ändras på ett ställe. Allt räknas i svensk tid. */
(() => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date()).map((p) => [p.type, p.value])
  );
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const nowMin = Number(parts.hour) * 60 + Number(parts.minute);

  const weekday = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();
  const addDays = (iso, n) => {
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  // "16-22" eller "16:30-22" → [960, 1320] (minuter); "stängt" → null
  const parseHours = (s) => {
    if (!s || /stängt/i.test(s)) return null;
    return s.split('-').map((t) => {
      const [h, m = '0'] = t.trim().split(':');
      return Number(h) * 60 + Number(m);
    });
  };
  const fmt = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  const dayNames = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'];

  // Dölj tillfälliga block (t.ex. jul & nyår) efter sitt slutdatum
  document.querySelectorAll('[data-until]').forEach((el) => {
    if (today > el.dataset.until) el.hidden = true;
  });

  const special = {};
  document.querySelectorAll('[data-dates]').forEach((li) => {
    if (li.closest('[hidden]')) return;
    li.dataset.dates.split(',').forEach((d) => { special[d.trim()] = { hours: parseHours(li.dataset.hours), el: li }; });
  });
  const regular = {};
  document.querySelectorAll('[data-days]').forEach((li) => {
    li.dataset.days.split(',').forEach((d) => { regular[Number(d)] = { hours: parseHours(li.dataset.hours), el: li }; });
  });
  const lookup = (iso) => special[iso] || regular[weekday(iso)];

  const t = lookup(today);
  if (!t) return;
  t.el.classList.add('is-today');

  let text = '';
  let open = false;
  if (t.hours) {
    const [o, c] = t.hours;
    if (nowMin < o) text = `Öppnar idag kl. ${fmt(o)}`;
    else if (nowMin < c) { text = `Öppet nu · till ${fmt(c)}`; open = true; }
  }
  if (!text) {
    const prefix = t.hours ? 'Stängt för idag' : 'Stängt idag';
    text = prefix;
    for (let i = 1; i <= 14; i++) {
      const iso = addDays(today, i);
      const n = lookup(iso);
      if (n && n.hours) {
        const when = i === 1 ? 'imorgon' : dayNames[weekday(iso)];
        text = `${prefix} · öppnar ${when} kl. ${fmt(n.hours[0])}`;
        break;
      }
    }
  }

  document.querySelectorAll('[data-status]').forEach((el) => {
    el.querySelector('[data-status-text]').textContent = text;
    el.classList.toggle('is-closed', !open);
    el.hidden = false;
  });
})();

/* ---------- Menyn: markera aktiv kategori ---------- */
(() => {
  const strip = document.querySelector('.menu-nav-inner');
  if (!strip || !('IntersectionObserver' in window)) return;
  const links = [...strip.querySelectorAll('a')];
  const byId = Object.fromEntries(links.map((a) => [a.getAttribute('href').slice(1), a]));
  let current = null;

  const activate = (id) => {
    const link = byId[id];
    if (!link || link === current) return;
    current?.classList.remove('is-active');
    current?.removeAttribute('aria-current');
    link.classList.add('is-active');
    link.setAttribute('aria-current', 'true');
    current = link;
    // Håll aktiv flik synlig i den horisontella listan (mobil) utan att flytta sidan
    const left = link.offsetLeft - (strip.clientWidth - link.offsetWidth) / 2;
    strip.scrollTo({ left, behavior: 'smooth' });
  };

  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) activate(e.target.id); });
  }, { rootMargin: '-35% 0px -60% 0px' });
  document.querySelectorAll('.menu-cat').forEach((s) => io.observe(s));
})();

/* ---------- Mjuk inzoning av sektioner ---------- */
(() => {
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('is-in'));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -40px 0px' });
  items.forEach((el) => io.observe(el));
})();
