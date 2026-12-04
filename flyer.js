/* イベントチラシ（案内・報告）を組み立てる共通の部品。
 * こちらの PDF 作り（generator/render.py）と、Web で仕上げる画面（gas/index.html）の両方で使う。
 * 見た目は flyer.css。並びと中身だけをここで作る。
 *
 *   FlyerBuild(root, data, opt) … root の中にチラシ1枚（.page）を作る
 *     data: data.json と同じ形
 *     opt.cfg: generator/config.json の中身（事業所の固定情報・決まった文）
 *     opt.photoUrl(file, slotIndex, k): 写真の URL を返す
 *     opt.assets: { logo, qr, bg }（無ければ文字のロゴなど）
 *   FlyerFit(root) … 枠に入りきらない文字を縮める。入りきらなかった所の一覧を返す
 *   FlyerCropStyle(c) … 写真の切り方 {x, y, zoom} を img の style にする
 */
(function (g) {
  'use strict';

  var DEFAULT_CROP = { x: 50, y: 35, zoom: 1 };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function add(parent) {
    for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]);
    return parent;
  }
  function clamp(v, lo, hi, def) {
    var n = Number(v);
    if (v === null || v === undefined || v === '' || !isFinite(n)) return def;
    return Math.max(lo, Math.min(hi, n));
  }
  function cropOf(c) {
    c = c || {};
    return { x: clamp(c.x, 0, 100, DEFAULT_CROP.x), y: clamp(c.y, 0, 100, DEFAULT_CROP.y), zoom: clamp(c.zoom, 1, 4, DEFAULT_CROP.zoom) };
  }
  // 写真の形ごとの見せる所の初期値（デザインレビューの仕様）: 縦長は上から22%、正方形は33%、横長は40%
  function defaultCrop(w, h) {
    var r = (w || 1) / (h || 1);
    return { x: 50, y: r < 0.9 ? 22 : (r <= 1.1 ? 33 : 40), zoom: 1 };
  }
  function cropStyle(c) {
    c = cropOf(c);
    return 'object-position:' + c.x + '% ' + c.y + '%;transform:scale(' + c.zoom + ');transform-origin:' + c.x + '% ' + c.y + '%';
  }

  function logoBlock(assets) {
    var box = el('div', 'lead-logo');
    if (assets && assets.logo) {
      var im = el('img'); im.src = assets.logo; im.alt = '';
      return add(box, im);
    }
    var lm = el('span', 'logo-main', 'だんらんの');
    add(lm, el('em', null, '家'));
    return add(box, el('span', 'logo-sub', '生きる力を育む介護'), lm);
  }

  function orgRow(fx) {
    var no = el('span', 'org-no');
    add(no, el('small', null, '事業所番号'), el('b', null, fx.officeNo));
    return add(el('div', 'org'), el('span', 'org-kind', fx.kind), el('span', 'org-name', fx.name), no);
  }

  function photoGrid(data, opt) {
    var grid = el('div', 'photos');
    (data.photos || []).slice(0, 4).forEach(function (ph, i) {
      var files = (ph.files || [ph.file]).filter(Boolean).slice(0, 2);
      var crops = ph.crops || [];
      var box = el('div', 'ph ' + (files.length === 2 ? 'n2' : 'n1'));
      files.forEach(function (f, k) {
        var pic = el('div', 'pic');
        pic.setAttribute('data-slot', i);
        pic.setAttribute('data-k', k);
        var im = el('img');
        im.alt = '';
        im.draggable = false;
        if (crops[k]) {
          im.setAttribute('style', cropStyle(crops[k]));
        } else {
          // 指定がなければ、写真の形で見せる所を決める（縦長は頭から胸、横長は少し上）
          pic.setAttribute('data-auto', '1');
          im.setAttribute('style', cropStyle(DEFAULT_CROP));
          im.addEventListener('load', function () {
            if (pic.getAttribute('data-auto') === '1') im.setAttribute('style', cropStyle(defaultCrop(im.naturalWidth, im.naturalHeight)));
          });
        }
        im.src = opt.photoUrl(f, i, k);
        add(box, add(pic, im));
      });
      var cap = add(el('div', 'cap'), el('span', 'fit-line', ph.caption || ''));
      add(grid, add(el('div', 'cell'), box, cap));
    });
    return grid;
  }

  function buildAnnai(page, data, opt) {
    var fx = opt.cfg.fixed, tx = opt.cfg.annai, ev = data.event;
    add(page, add(el('header', 'hd'), el('h1', 'hd-title', tx.heading)));
    add(page, orgRow(fx));
    var lead = el('div', 'lead');
    add(lead, add(el('div', 'lead-date'), el('span', null, ev.dateLabel), el('small', null, 'は')));
    add(lead, add(el('div', 'lead-title'), el('span', 'fit-line', ev.title)));
    add(lead, logoBlock(opt.assets));
    add(page, lead);
    add(page, photoGrid(data, opt));
    var box = el('div', 'fit-box', (data.message && data.message.template) || '');
    if (data.message && data.message.extra) add(box, el('span', 'extra', data.message.extra));
    add(page, add(el('div', 'msg'), box));

    var info = el('table', 'info');
    var r1 = el('tr'); add(r1, el('th', null, 'イベント実施日時'), el('td', null, ev.dateLabelFull + '　' + (ev.time || '')));
    var r2 = el('tr'); add(r2, el('th', null, '参加費用'), el('td', 'fee', ev.fee || ''));
    add(page, add(info, r1, r2));

    var apply = el('div', 'apply');
    add(apply, el('h2', 'apply-title', '参加申込み ご記入欄'));
    var t = el('table');
    var cg = el('colgroup');
    ['c1', 'c2', 'c3', 'c4'].forEach(function (c) { add(cg, el('col', c)); });
    add(t, cg);
    var a1 = el('tr'); add(a1, el('th', null, '貴事業所名'), el('td'), el('th', null, 'お電話番号'), el('td'));
    var a2 = el('tr'); add(a2, el('th', null, 'ご参加者お名前'), el('td'), el('th', null, 'ご参加人数'), el('td', 'unit', '名様'));
    var a3 = el('tr', 'tall'); var note = el('td', 'note', tx.applyNote); note.colSpan = 3;
    add(a3, el('th', null, 'ご要望・その他'), note);
    add(page, add(apply, add(t, a1, a2, a3)));

    var foot = el('footer', 'foot');
    var who = el('div', 'foot-who'); add(who, el('div', 'foot-name', fx.nameFull), el('div', 'foot-staff', '担当　' + fx.staff));
    var adr = el('div', 'foot-adr'); add(adr, el('div', null, fx.zip + ' ' + fx.address), el('div', null, 'TEL：' + fx.tel + '　FAX：' + fx.fax));
    add(page, add(foot, who, adr));
    var fl = el('div', 'faxline');
    add(fl, el('span', 'faxline-lead', tx.faxLead), el('span', 'faxline-no', 'FAX ' + fx.fax));
    add(page, fl);
  }

  function buildHoukoku(page, data, opt) {
    var fx = opt.cfg.fixed, tx = opt.cfg.houkoku, ev = data.event;
    add(page, add(el('header', 'hd'), el('h1', 'hd-title', tx.heading)));
    add(page, orgRow(fx));
    var lead = el('div', 'lead');
    add(lead, add(el('div', 'lead-date'), el('small', null, ev.year || ''), el('span', null, ev.dateLabel)));
    add(lead, add(el('div', 'lead-title'), el('span', 'fit-line', ev.title), el('small', 'lead-suffix', tx.titleSuffix)));
    add(lead, logoBlock(opt.assets));
    add(page, lead);
    add(page, photoGrid(data, opt));
    var rep = el('section', 'sec rep');
    add(rep, el('h2', 'sec-h', tx.reportHeading), add(el('div', 'sec-body'), el('div', 'fit-box', (data.report && data.report.body) || '')));
    add(page, rep);
    var intro = el('section', 'sec intro');
    add(intro, el('h2', 'sec-h', tx.introHeading), add(el('div', 'sec-body'), el('div', 'fit-box', tx.intro)));
    add(page, intro);
    var foot = el('footer', 'rfoot');
    if (opt.assets && opt.assets.qr) { var q = el('img', 'rfoot-qr'); q.src = opt.assets.qr; q.alt = ''; add(foot, q); }
    var mid = el('div', 'rfoot-mid');
    add(mid, el('div', 'foot-name', fx.nameFull), el('div', null, fx.zip + ' ' + fx.address), el('div', null, '担当　' + fx.staff));
    var con = el('div', 'rfoot-con');
    add(con, el('div', 'rfoot-lead', tx.contactLead), el('div', 'rfoot-tel', 'TEL ' + fx.tel), el('div', 'rfoot-fax', 'FAX ' + fx.fax));
    add(page, add(foot, mid, con));
  }

  function FlyerBuild(root, data, opt) {
    root.innerHTML = '';
    var page = el('div', 'page t-' + data.type + (opt.assets && opt.assets.bg ? ' has-bg' : ''));
    if (opt.assets && opt.assets.bg) page.style.setProperty('--bg', 'url("' + opt.assets.bg + '")');
    if (data.type === 'houkoku') buildHoukoku(page, data, opt); else buildAnnai(page, data, opt);
    root.appendChild(page);
    return page;
  }

  // ---- 文字の収め方（デザインレビューの仕様）。箱の大きさは動かさず、文字の大きさを段階で下げる ----
  var PT = 96 / 72;   // 1pt = 1.333px
  function px(pt) { return (pt * PT) + 'px'; }
  function wide(e) { return e.scrollWidth > e.clientWidth + 1; }
  // 箱（余白を除いた中身の高さ）に、子の文が入っているか
  function fitsBox(child) {
    var box = child.parentNode, cs = getComputedStyle(box);
    var avail = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    return child.offsetHeight <= avail + 0.5 && !wide(child);
  }
  // 文の箱: [文字pt, 行間] を順に試す
  function stepBox(e, steps, warns, name) {
    if (!e) return;
    for (var n = 0; n < steps.length; n++) {
      e.style.fontSize = px(steps[n][0]); e.style.lineHeight = String(steps[n][1]);
      if (fitsBox(e)) return;
    }
    warns.push(name + 'が長くて入りきりません: ' + e.textContent.trim().slice(0, 20) + '…');
  }
  // タイトル: 1行のまま oneMin pt まで下げ、だめなら2行で twoStart から twoMin まで下げる
  function fitTitle(e, start, oneMin, twoStart, twoMin, warns) {
    if (!e) return;
    var box = e.parentNode, avail;
    e.classList.remove('two');
    for (var s = start; s >= oneMin; s -= 0.5) { e.style.fontSize = px(s); if (!wide(e)) return; }
    e.classList.add('two');
    avail = box.clientHeight - parseFloat(getComputedStyle(box).paddingTop) - parseFloat(getComputedStyle(box).paddingBottom);
    var sfx = box.querySelector('.lead-suffix');
    if (sfx) avail -= sfx.offsetHeight;
    for (var t = twoStart; t >= twoMin; t -= 0.5) { e.style.fontSize = px(t); if (e.offsetHeight <= avail + 0.5 && !wide(e)) return; }
    warns.push('タイトルが長くて入りきりません: ' + e.textContent.slice(0, 20) + '…');
  }

  function FlyerFit(root) {
    var warns = [], page = root.querySelector('.page');
    if (!page) return warns;
    var houkoku = page.classList.contains('t-houkoku');

    // タイトル
    var title = page.querySelector('.lead-title .fit-line');
    if (houkoku) fitTitle(title, 18, 14, 13, 11, warns);
    else fitTitle(title, 20, 15, 14.5, 11.5, warns);

    // 写真のコメント: 1つでも 11pt の1行に入らなければ、4枠とも 8.5pt の2行にそろえる
    var grid = page.querySelector('.photos'), caps = Array.prototype.slice.call(page.querySelectorAll('.cap .fit-line'));
    grid.classList.remove('cap2');
    caps.forEach(function (c) { c.style.fontSize = ''; });
    if (caps.some(wide)) {
      grid.classList.add('cap2');
      caps.forEach(function (c) {
        for (var s = 8.5; s >= 7; s -= 0.5) { c.style.fontSize = px(s); if (fitsBox(c)) return; }
        warns.push('写真のコメントが長くて入りきりません: ' + c.textContent.slice(0, 20) + '…');
      });
    }

    // 文の箱
    if (houkoku) {
      stepBox(page.querySelector('.rep .fit-box'), [[10.5, 1.6], [10, 1.55], [9.5, 1.48], [9, 1.42], [8.5, 1.38]], warns, 'ご様子報告');
      stepBox(page.querySelector('.intro .fit-box'), [[9, 1.5], [8.5, 1.45], [8, 1.4]], warns, '事業所紹介');
    } else {
      stepBox(page.querySelector('.msg .fit-box'), [[10.5, 1.6], [10, 1.5], [9, 1.45], [8.5, 1.4], [8, 1.35]], warns, 'メッセージ');
    }

    if (page.scrollHeight > page.clientHeight + 1 || page.scrollWidth > page.clientWidth + 1) warns.push('ページからはみ出しています');
    return warns;
  }

  // 写真が小さすぎないか（印刷したときの細かさ）。枠の幅(mm)に対して 96dpi 未満なら知らせる
  function FlyerPhotoWarnings(root) {
    var warns = [];
    Array.prototype.forEach.call(root.querySelectorAll('.pic'), function (pic) {
      var im = pic.querySelector('img');
      if (!im || !im.naturalWidth) return;
      var wmm = pic.offsetWidth / (96 / 25.4), hmm = pic.offsetHeight / (96 / 25.4);
      var cover = Math.max(wmm / im.naturalWidth, hmm / im.naturalHeight);   // 写真1ピクセルが何 mm になるか
      var dpi = 25.4 / cover;
      if (dpi < 96) warns.push('写真' + (+pic.getAttribute('data-slot') + 1) + 'が小さいので、印刷すると粗く出ます（約' + Math.round(dpi) + 'dpi）');
    });
    return warns;
  }

  g.FlyerBuild = FlyerBuild;
  g.FlyerFit = FlyerFit;
  g.FlyerCropStyle = cropStyle;
  g.FlyerCropOf = cropOf;
  g.FlyerDefaultCrop = defaultCrop;
  g.FlyerPhotoWarnings = FlyerPhotoWarnings;
})(window);
