/* イベントチラシ（案内・報告）を組み立てる共通のスクリプト。
 * こちらの PDF 作り（generator/render.py）と、Web で仕上げる画面（gas/index.html）の両方で使う。
 * 見た目は flyer.css。並びと中身だけをここで作る。デザインは 2026-12-07 の A2案（社長決定）。
 *
 *   FlyerBuild(root, data, opt) … root の中にチラシ1枚（.page）を作る
 *     data: data.json と同じ形
 *     opt.cfg: generator/config.json の中身（事業所の固定情報・決まった文）
 *     opt.photoUrl(file, slotIndex, k): 写真の URL を返す
 *     opt.assetBase: ロゴ・QR・イラストの置き場所（最後に / を付ける）。中身は template/assets/
 *     opt.assetQuery: 画像の名前の後ろに付ける文字（入力画面が版ごとに '?v=…' を渡す。無くてよい）
 *   FlyerFit(root) … 枠に入りきらない文字を縮める。入りきらなかった所の一覧を返す
 *   FlyerPlace(pic, c) … 写真を枠の中に置く。c は {x, y, zoom}（null なら写真の形でおまかせ）
 *     zoom 1＝枠いっぱい。1 より小さいと縮む（FlyerZoomRange の whole で写真の全体が入る）
 */
(function (g) {
  'use strict';

  var DEFAULT_CROP = { x: 50, y: 35, zoom: 1 };
  // 種類ごとのイラスト: 見出しの横のザカさん／文の横のザカさん。種類を増やすときはここと flyer.css の色を足す
  var ART = { annai: { head: 'z_mega.png', msg: 'z_douzo.png' }, houkoku: { head: 'z_cam.png', msg: 'z_clap.png' } };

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
  function txt(s) { return document.createTextNode(s); }
  function clamp(v, lo, hi, def) {
    var n = Number(v);
    if (v === null || v === undefined || v === '' || !isFinite(n)) return def;
    return Math.max(lo, Math.min(hi, n));
  }
  function cropOf(c) {
    c = c || {};
    return { x: clamp(c.x, 0, 100, DEFAULT_CROP.x), y: clamp(c.y, 0, 100, DEFAULT_CROP.y), zoom: clamp(c.zoom, 0.05, 4, DEFAULT_CROP.zoom) };
  }
  // 写真の形ごとの見せる所の初期値（デザインレビューの仕様）: 縦長は上から22%、正方形は33%、横長は40%
  function defaultCrop(w, h) {
    var r = (w || 1) / (h || 1);
    return { x: 50, y: r < 0.9 ? 22 : (r <= 1.1 ? 33 : 40), zoom: 1 };
  }
  // 枠いっぱいを 1 としたときの、全体がちょうど入る大きさ（whole）と、いちばん小さくできる大きさ（min）
  function zoomRange(pic) {
    var im = pic.querySelector('img'), a = pic.offsetWidth / (im.naturalWidth || 1), b = pic.offsetHeight / (im.naturalHeight || 1);
    var whole = Math.min(a, b) / Math.max(a, b) || 1;
    return { whole: whole, min: Math.max(0.05, whole * 0.7) };
  }
  // 写真の大きさと位置を、枠に対する % で決める。x, y は余り（はみ出し）の振り分けなので、枠より小さいときも同じ式で置ける
  function place(pic, c) {
    if (c !== undefined) pic._crop = c;
    var im = pic.querySelector('img'), W = pic.offsetWidth, H = pic.offsetHeight, iw = im.naturalWidth, ih = im.naturalHeight;
    if (!W || !H || !iw || !ih) return;
    c = pic._crop ? cropOf(pic._crop) : defaultCrop(iw, ih);
    var s = Math.max(W / iw, H / ih) * c.zoom, w = iw * s / W * 100, h = ih * s / H * 100;
    im.style.cssText = 'width:' + w + '%;height:' + h + '%;left:' + (100 - w) * c.x / 100 + '%;top:' + (100 - h) * c.y / 100 + '%';
  }

  function art(opt, name, cls) {
    var im = el('img', cls);
    im.alt = '';
    im.draggable = false;
    im.src = (opt.assetBase || '') + name + (opt.assetQuery || '');
    return im;
  }

  // 題名: 2行になるときに言葉の途中で切れないよう、記号のうしろと「 の前を切れ目にし、短い「…」の中は切らない
  function titleEl(s) {
    var h = el('span', 'mk'), re = /「[^」]{1,10}」|[♡♥☆★♪！!？?」』]/g, at = 0, m;
    s = String(s || '');
    while ((m = re.exec(s))) {
      if (m.index > at) add(h, txt(s.slice(at, m.index)));
      if (m[0].length > 1) add(h, el('wbr'), el('span', 'nb', m[0])); else add(h, txt(m[0]));
      at = m.index + m[0].length;
      if (at < s.length) add(h, el('wbr'));
    }
    if (at < s.length) add(h, txt(s.slice(at)));
    return add(el('h1', 'title'), h);   // .mk は黄色の線を敷く範囲（文字の長さに合わせる）
  }

  // ヘッダー: 1段目＝種類（案内・報告）とロゴ、2段目＝題名、3段目＝日付
  function header(type, data, opt, heading) {
    var ev = data.event, hd = el('header', 'hd'), top = el('div', 'top');
    // heading が3つに分かれているとき（イベント内覧会）は、まん中の言葉を大きく見せる
    var parts = Array.isArray(heading), kd = el('p', 'kind', parts ? null : heading);
    if (parts) { add(kd, add(el('span', 'in'), el('span', 's', heading[0]), el('span', 'b', heading[1]), el('span', 'g', heading[2]))); hd.className += ' nairan'; }
    add(top, kd, art(opt, ART[type].head, 'z'), art(opt, 'i_hata.png', 'hata'), art(opt, 'logo.png', 'logo'));
    var d = /^\d{4}-(\d{2})-(\d{2})$/.exec(ev.date || ''), w = /[(（](.)[)）]/.exec(ev.dateLabel || '');
    var when = el('div', 'when');
    add(when, el('span', 'y', ev.year || ''));
    if (d) add(when, el('b', 'n', String(+d[1])), txt('月'), el('b', 'n', String(+d[2])), txt('日'));
    if (w) add(when, el('span', 'w', w[1]));
    add(hd, top, titleEl(ev.title), when);
    return { el: hd, when: when };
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
        pic._crop = crops[k] || null;
        im.addEventListener('load', function () { place(pic); });
        im.src = opt.photoUrl(f, i, k);
        add(box, add(pic, im));
      });
      add(grid, add(el('div', 'cell c' + (i + 1)), box, add(el('div', ph.caption ? 'cap' : 'cap none'), el('span', 'fit-line', ph.caption || ''))));
    });
    return grid;
  }

  function bigNo(label, no) { return add(el('strong'), el('small', null, label), txt(no)); }

  // 連絡先（案内・報告とも同じ形）
  function footer(fx, opt) {
    var who = el('div', 'who');
    add(who, el('b', null, fx.nameFull), el('span', null, fx.zip + ' ' + fx.address + '　担当 ' + fx.staff),
      el('span', null, 'TEL ' + fx.tel + '　FAX ' + fx.fax + '　事業所番号 ' + fx.officeNo));
    return add(el('footer', 'foot'), who, add(el('div', 'insta'), art(opt, 'i_neko.png', 'cat'), art(opt, 'qr.png', 'qr')));
  }

  function buildAnnai(page, data, opt) {
    var fx = opt.cfg.fixed, tx = opt.cfg.annai, ev = data.event, ms = data.message || {};
    var hd = header('annai', data, opt, data.kind === 'nairan' && tx.nairanHeading ? tx.nairanHeading : tx.heading);
    var fee = add(el('span', 'fee'), el('small', null, '参加費'), txt(ev.fee || ''));
    add(hd.when, el('span', 'time', String(ev.time || '').replace(/：/g, ':').replace(/～/g, '〜')), fee);
    add(page, hd.el, photoGrid(data, opt));

    // その回だけのメッセージを、定型文の上に置く（2026-12-08 社長）
    var t = add(el('div', 'txt'), ms.extra ? el('p', 'extra', ms.extra) : null, el('p', 'fit-box', String(ms.template || '').replace(/^　/, '')));
    add(page, add(el('section', 'msg'), art(opt, ART.annai.msg, 'z'), t));

    var ah = el('div', 'ah');
    add(ah, el('h2', null, tx.applyHeading), el('p', null, tx.faxLead), art(opt, 'i_fax.png', 'fax'), bigNo('FAX', fx.fax));
    var form = el('div', 'form');
    function f(cls, label, tail, tailTag) { return add(el('div', 'f ' + cls), el('b', null, label), tail ? el(tailTag, null, tail) : null); }
    add(form, f('f1', '貴事業所名'), f('f2', 'お電話番号'), f('f3', 'ご参加者お名前'), f('f4', 'ご参加人数', '名様', 'i'), f('f5', 'ご要望・その他', tx.applyNote, 'small'));
    add(page, add(el('section', 'apply'), ah, form));

    add(page, footer(fx, opt));
  }

  function buildHoukoku(page, data, opt) {
    var fx = opt.cfg.fixed, tx = opt.cfg.houkoku;
    var hd = header('houkoku', data, opt, tx.heading);
    add(hd.when, el('span', 'did', tx.titleSuffix));
    add(page, hd.el, photoGrid(data, opt));

    var t = add(el('div', 'txt'), el('h2', null, tx.reportHeading), el('p', 'fit-box', (data.report && data.report.body) || ''));
    add(page, add(el('section', 'msg'), art(opt, ART.houkoku.msg, 'z'), t));

    // 呼びかけと電話番号（2026-12-08 社長: 説明より「お待ちしています」。文は短く、字は大きく）
    // 1段目: 見出し／電話のひとこと（同じ高さ）、2段目: 文／電話番号
    add(page, add(el('section', 'invite'), el('h2', null, tx.callHeading), el('p', 'lead', tx.contactLead), el('p', 'intro', tx.intro), bigNo('TEL', fx.tel)), footer(fx, opt));
  }

  function FlyerBuild(root, data, opt) {
    root.innerHTML = '';
    var page = el('div', 'page t-' + data.type);
    page.lang = 'ja';
    if (data.type === 'houkoku') buildHoukoku(page, data, opt); else buildAnnai(page, data, opt);
    root.appendChild(page);
    return page;
  }

  // ---- 文字の収め方: 文字を少しずつ小さくして収める。文が長い回は、写真の段が低くなって吸収する ----
  var PT = 96 / 72, MM = 96 / 25.4;   // 1pt・1mm が何 px か
  function px(pt) { return (pt * PT) + 'px'; }
  function wide(e) { return e.scrollWidth > e.clientWidth + 1; }
  function lines(e) { return Math.round(e.offsetHeight / parseFloat(getComputedStyle(e).lineHeight)); }

  // 題名: まず1行（26pt → 17pt）。入らなければ2行（17pt → 13pt）
  function fitTitle(e, warns) {
    var s;
    e.classList.add('oneline');
    e.classList.remove('short');
    for (s = 26; s >= 17; s -= 0.5) {
      e.style.fontSize = px(s);
      if (!wide(e)) { if (e.firstChild.offsetWidth < 155 * MM) e.classList.add('short'); return; }   // 両脇が空く長さなら、短い線を添える
    }
    e.classList.remove('oneline');
    for (s = 17; s >= 13; s -= 0.5) { e.style.fontSize = px(s); if (lines(e) <= 2 && !wide(e)) return; }
    warns.push('題名が長くて入りきりません: ' + e.textContent.slice(0, 20) + '…');
  }
  // 写真のコメント: いちばん長いものに合わせて、4枠とも同じ大きさにする（10.5pt → 7.5pt）
  function fitCaps(caps, warns) {
    for (var s = 10.5; s >= 7.5; s -= 0.5) {
      caps.forEach(function (c) { c.style.fontSize = px(s); });
      if (!caps.some(wide)) return;
    }
    caps.filter(wide).forEach(function (c) { warns.push('写真のコメントが長くて入りきりません: ' + c.textContent.slice(0, 20) + '…'); });
  }
  // 文: 書いた行のまま収まる大きさを探す（10.5pt → 9.5pt）。収まらなければ 10pt で自然に折り返す
  function fitText(e, page, warns) {
    var src = e.textContent.trim().split('\n').length, ph = page.querySelector('.ph'), s, ok = false, start = 10.5;
    // 報告の文が短い回（改行が1つまで）は、3行に収まる範囲で大きめ（12.5pt まで）にする
    if (src <= 2 && page.classList.contains('t-houkoku')) { start = 12.5; src = 3; }
    e.style.paddingRight = '2mm';   // PDF にするとき文字の幅がわずかに変わっても折れないよう、2mm の余裕を見て測る
    for (s = start; s >= 9.5; s -= 0.25) { e.style.fontSize = px(s); if (lines(e) <= src) { ok = true; break; } }
    e.style.paddingRight = '';
    if (!ok) e.style.fontSize = px(10);
    // 文が多くて写真が低くなりすぎるとき（高さ 48mm 未満）は、文をさらに小さくする
    var ex = page.querySelector('.extra');
    if (ex) ex.style.fontSize = e.style.fontSize;
    for (s = 9.5; s >= 8 && ph.offsetHeight < 48 * MM; s -= 0.5) { e.style.fontSize = px(s); if (ex) ex.style.fontSize = px(s); }
    if (ph.offsetHeight < 40 * MM) warns.push('文が長くて、写真が小さくなっています');
  }

  // 時間と参加費（案内）: 1行に入らなければ小さくする
  function fitWhen(w, warns) {
    var t = w.querySelector('.time'), f = w.querySelector('.fee'), s;
    for (s = 15; t && f && s >= 9.5 && wide(w); s -= 0.5) { t.style.fontSize = px(s); f.style.fontSize = px(s); }
    if (wide(w)) warns.push('時間か参加費が長くて入りきりません');
  }
  // 文が短くて写真の下が 10mm より空くときは、その分だけ写真を高くする（写真の段 168mm まで）
  function fillGap(page) {
    var p = page.querySelector('.photos'), gap = page.querySelector('.msg').offsetTop - (p.offsetTop + p.offsetHeight);
    if (gap > 10 * MM) p.style.maxHeight = Math.min(168 * MM, p.offsetHeight + gap - 6 * MM) + 'px';
  }

  function FlyerFit(root) {
    var warns = [], page = root.querySelector('.page');
    if (!page) return warns;
    page.querySelector('.photos').style.maxHeight = '';
    fitTitle(page.querySelector('.title'), warns);
    fitWhen(page.querySelector('.when'), warns);
    fitCaps(Array.prototype.slice.call(page.querySelectorAll('.cap .fit-line')), warns);
    fitText(page.querySelector('.fit-box'), page, warns);
    fillGap(page);
    Array.prototype.forEach.call(page.querySelectorAll('.pic'), function (pic) { place(pic); });   // 枠の高さが決まったので置き直す
    if (page.scrollHeight > page.clientHeight + 1 || page.scrollWidth > page.clientWidth + 1) warns.push('ページからはみ出しています');
    return warns;
  }

  // 写真が小さすぎないか（印刷したときの細かさ）。枠の幅(mm)に対して 96dpi 未満なら知らせる
  function FlyerPhotoWarnings(root) {
    var warns = [];
    Array.prototype.forEach.call(root.querySelectorAll('.pic'), function (pic) {
      var im = pic.querySelector('img');
      if (!im || !im.naturalWidth) return;
      var cover = im.offsetWidth / MM / im.naturalWidth;   // 写真1ピクセルが何 mm になるか
      var dpi = 25.4 / cover;
      if (dpi < 96) warns.push('写真' + (+pic.getAttribute('data-slot') + 1) + 'が小さいので、印刷すると粗く出ます（約' + Math.round(dpi) + 'dpi）');
    });
    return warns;
  }

  g.FlyerBuild = FlyerBuild;
  g.FlyerFit = FlyerFit;
  g.FlyerPlace = place;
  g.FlyerZoomRange = zoomRange;
  g.FlyerCropOf = cropOf;
  g.FlyerDefaultCrop = defaultCrop;
  g.FlyerPhotoWarnings = FlyerPhotoWarnings;
})(window);
