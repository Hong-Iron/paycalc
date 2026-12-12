/*! 월급계산소 화면 동작 — 입력 즉시 재계산, URL 공유, 이미지 저장 */
(function () {
  "use strict";
  var C = window.PayCalc,
    V = window.PayView,
    SITE = window.SITE || {};
  // AS_OF로 빌드한 미리보기에서만 기준일을 고정한다 (평소에는 오늘 한국 날짜)
  if (SITE.asOf) C.setDate(SITE.asOf);
  var doc = document;
  function $(s, el) {
    return (el || doc).querySelector(s);
  }
  function $$(s, el) {
    return Array.prototype.slice.call((el || doc).querySelectorAll(s));
  }
  var reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ── 숫자 입력 ───────────────────────────────────────────
  function digits(s) {
    return String(s).replace(/[^\d]/g, "");
  }
  function readMoney(el) {
    var d = digits(el.value);
    return d ? parseInt(d, 10) : 0;
  }
  function readNum(el) {
    var v = parseFloat(String(el.value).replace(/[^\d.]/g, ""));
    return isFinite(v) ? v : 0;
  }
  function setMoney(el, n) {
    el.value = n ? Number(n).toLocaleString("ko-KR") : "";
    autosize(el);
  }
  function autosize(el) {
    if (el.closest(".big-field")) el.style.setProperty("--ch", Math.max(1, el.value.length));
  }
  // 콤마 자동 삽입 + 커서 위치 유지
  function bindMoney(el, onChange) {
    var maxDigits = parseInt(el.getAttribute("data-max-digits") || "12", 10);
    el.addEventListener("input", function () {
      var pos = el.selectionStart == null ? el.value.length : el.selectionStart;
      var right = digits(el.value.slice(pos)).length;
      var d = digits(el.value).replace(/^0+(?=\d)/, "").slice(0, maxDigits);
      var f = d ? Number(d).toLocaleString("ko-KR") : "";
      el.value = f;
      var i = f.length,
        cnt = 0;
      while (i > 0 && cnt < right) {
        i--;
        if (/\d/.test(f.charAt(i))) cnt++;
      }
      try {
        el.setSelectionRange(i, i);
      } catch (e) {}
      autosize(el);
      onChange();
    });
    autosize(el);
  }
  function bindNum(el, onChange) {
    el.addEventListener("input", onChange);
  }

  // ── 세그먼트·스테퍼 ─────────────────────────────────────
  function seg(name) {
    var on = $('[data-seg="' + name + '"] [aria-pressed="true"]');
    return on ? on.getAttribute("data-value") : null;
  }
  function setSeg(name, value) {
    $$('[data-seg="' + name + '"] button').forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-value") === String(value)));
    });
  }
  function bindSeg(name, onChange) {
    var g = $('[data-seg="' + name + '"]');
    if (!g)
      return;
    g.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-value]");
      if (!b) return;
      setSeg(name, b.getAttribute("data-value"));
      onChange();
    });
  }
  function step(name) {
    var s = $('[data-stepper="' + name + '"]');
    return s ? parseInt(s.getAttribute("data-value"), 10) : 0;
  }
  function setStep(name, v) {
    var s = $('[data-stepper="' + name + '"]');
    if (!s) return;
    var min = parseInt(s.getAttribute("data-min"), 10),
      max = parseInt(s.getAttribute("data-max"), 10);
    v = Math.min(max, Math.max(min, v | 0));
    s.setAttribute("data-value", v);
    $("output", s).innerHTML = v + "<small>" + (s.getAttribute("data-unit") || "") + "</small>";
    $('[data-step="-1"]', s).disabled = v <= min;
    $('[data-step="1"]', s).disabled = v >= max;
  }
  function bindStep(name, onChange) {
    var s = $('[data-stepper="' + name + '"]');
    if (!s) return;
    s.addEventListener("click", function (e) {
      var b = e.target.closest("[data-step]");
      if (!b) return;
      setStep(name, step(name) + parseInt(b.getAttribute("data-step"), 10));
      onChange();
    });
    setStep(name, step(name));
  }

  // ── URL·저장소 ──────────────────────────────────────────
  var params = new URLSearchParams(location.search);
  function param(k) {
    return params.has(k) ? params.get(k) : null;
  }
  var urlTimer;
  function writeURL(obj) {
    clearTimeout(urlTimer);
    urlTimer = setTimeout(function () {
      var p = new URLSearchParams();
      Object.keys(obj).forEach(function (k) {
        if (obj[k] !== null && obj[k] !== undefined && obj[k] !== "") p.set(k, obj[k]);
      });
      var q = p.toString();
      history.replaceState(null, "", location.pathname + (q ? "?" + q : "") + location.hash);
    }, 250);
  }
  function load(key) {
    try {
      return JSON.parse(localStorage.getItem("pc:" + key) || "null");
    } catch (e) {
      return null;
    }
  }
  function save(key, v) {
    try {
      localStorage.setItem("pc:" + key, JSON.stringify(v));
    } catch (e) {}
  }

  // ── 명세서 그리기 ───────────────────────────────────────
  var current = { model: null, filename: "월급계산소.png", shareText: "" };
  function renderStub(host, model) {
    var prevEl = $(".num.big", host);
    var prev = prevEl ? parseInt(prevEl.getAttribute("data-value"), 10) : null;
    host.innerHTML = V.renderStubHTML(model);
    current.model = model;
    var el = $(".num.big", host);
    if (el && prev !== null && !reduceMotion) countUp(el, prev, parseInt(el.getAttribute("data-value"), 10));
    announce(model.total ? model.total.label + " " + V.won(model.total.value) + "원" : "");
  }
  function countUp(el, from, to) {
    if (from === to || !isFinite(from)) return;
    var t0 = performance.now(),
      dur = 320;
    function frame(t) {
      var p = Math.min(1, (t - t0) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      el.textContent = V.won(from + (to - from) * e);
      if (p < 1 && el.isConnected) requestAnimationFrame(frame);
      else el.textContent = V.won(to);
    }
    requestAnimationFrame(frame);
  }
  var liveTimer;
  function announce(text) {
    var live = $("#live");
    if (!live) return;
    clearTimeout(liveTimer);
    liveTimer = setTimeout(function () {
      live.textContent = text;
    }, 700);
  }

  // ── 토스트 ─────────────────────────────────────────────
  var toastEl, toastTimer;
  function toast(msg) {
    if (!toastEl) {
      toastEl = doc.createElement("div");
      toastEl.className = "toast";
      toastEl.setAttribute("role", "status");
      doc.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("show");
    }, 1800);
  }

  // ── 공유·복사·이미지 ───────────────────────────────────
  function copyText(text, msg) {
    function fallback() {
      var ta = doc.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      doc.body.appendChild(ta);
      ta.select();
      try {
        doc.execCommand("copy");
        toast(msg);
      } catch (e) {
        toast("복사하지 못했어요. 주소창의 링크를 직접 복사해 주세요.");
      }
      ta.remove();
    }
    if (navigator.clipboard && window.isSecureContext)
      navigator.clipboard.writeText(text).then(function () {
        toast(msg);
      }, fallback);
    else fallback();
  }

  function drawStub(m) {
    var W = 1080,
      X = 72,
      SW = W - X * 2,
      P = 64;
    var sans = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    var num = 'Archivo, ' + sans;
    var col = { paper: "#eef1ec", sheet: "#ffffff", ink: "#17212b", ink2: "#4b5763", ink3: "#7f8a94", rule: "#d5dbd4", green: "#1f6146", seal: "#c23b2e" };
    var canvas = doc.createElement("canvas");
    var ctx = canvas.getContext("2d");

    function layout(draw) {
      var y = 120 + P;
      function text(str, x, yy, font, color, align) {
        if (!draw) return;
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.textAlign = align || "left";
        ctx.fillText(str, x, yy);
      }
      function line(yy, color, w, dash) {
        if (!draw) return;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        if (dash) ctx.setLineDash(dash);
        ctx.beginPath();
        ctx.moveTo(X + P, yy);
        ctx.lineTo(X + SW - P, yy);
        ctx.stroke();
        ctx.restore();
      }
      text(m.title, X + P, y + 40, "800 50px " + sans, col.ink);
      y += 80;
      (m.meta || []).forEach(function (p) {
        text(p[0], X + P, y + 30, "500 30px " + sans, col.ink3);
        text(p[1], X + P + 150, y + 30, "500 30px " + sans, col.ink2);
        y += 46;
      });
      (m.groups || []).forEach(function (g) {
        y += 34;
        line(y, col.rule, 2, [8, 8]);
        y += 30;
        text(g.name, X + P, y + 26, "700 27px " + sans, col.ink3);
        y += 46;
        g.rows.forEach(function (r) {
          var c = r.sub ? col.ink3 : col.ink;
          text((r.sub ? "  " : "") + r.label, X + P, y + 30, "500 33px " + sans, c);
          text(V.won(r.value) + (r.unit ? " " + r.unit : ""), X + SW - P, y + 30, "600 34px " + num, c, "right");
          y += 54;
        });
        if (g.sum) {
          y += 8;
          line(y, col.rule, 2);
          y += 16;
          text(g.sum.label, X + P, y + 30, "700 33px " + sans, col.ink);
          text(V.won(g.sum.value), X + SW - P, y + 30, "700 34px " + num, col.ink, "right");
          y += 54;
        }
      });
      if (m.total) {
        y += 30;
        line(y, col.ink, 4);
        y += 26;
        text(m.total.label, X + P, y + 34, "700 34px " + sans, col.ink);
        y += 60;
        if (draw) {
          ctx.textAlign = "right";
          ctx.font = "700 44px " + sans;
          var uw = ctx.measureText("원").width;
          text("원", X + SW - P, y + 96, "700 44px " + sans, col.green, "right");
          text(V.won(m.total.value), X + SW - P - uw - 10, y + 96, "800 120px " + num, col.green, "right");
        }
        y += 128;
      }
      if (m.foot && m.foot.length) {
        y += 18;
        text(m.foot.join("   "), X + P, y + 30, "500 28px " + sans, col.ink2);
        y += 44;
      }
      return y + P;
    }

    var sheetBottom = layout(false);
    var H = sheetBottom + 150;
    canvas.width = W;
    canvas.height = H;
    ctx.fillStyle = col.paper;
    ctx.fillRect(0, 0, W, H);
    // 종이
    ctx.save();
    ctx.shadowColor = "rgba(23,33,43,0.18)";
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = col.sheet;
    ctx.fillRect(X, 120, SW, sheetBottom - 120);
    ctx.restore();
    // 절취선 구멍
    ctx.fillStyle = col.paper;
    for (var hx = X + 16; hx < X + SW - 8; hx += 32) {
      ctx.beginPath();
      ctx.arc(hx, 120, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    // 도장
    if (m.stamp) {
      ctx.save();
      ctx.translate(X + SW - P - 70, 120 + P + 60);
      ctx.rotate((-13 * Math.PI) / 180);
      ctx.strokeStyle = col.seal;
      ctx.globalAlpha = 0.86;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 76, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 64, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = col.seal;
      ctx.textAlign = "center";
      ctx.font = "800 34px " + num;
      ctx.fillText(m.stamp[0], 0, -2);
      ctx.font = "800 30px " + sans;
      ctx.fillText(m.stamp[1], 0, 36);
      ctx.restore();
    }
    layout(true);
    // 워터마크
    ctx.textAlign = "center";
    ctx.fillStyle = col.ink;
    ctx.font = "800 34px " + sans;
    ctx.fillText(SITE.name || "월급계산소", W / 2, H - 78);
    ctx.fillStyle = col.ink3;
    ctx.font = "500 26px " + sans;
    ctx.fillText(location.host + location.pathname.replace(/index\.html$/, ""), W / 2, H - 38);
    return canvas;
  }

  function saveImage() {
    if (!current.model) return;
    var fontsReady = doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve();
    fontsReady.then(function () {
      var canvas = drawStub(current.model);
      canvas.toBlob(function (blob) {
        if (!blob) return toast("이미지를 만들지 못했어요.");
        var file;
        try {
          file = new File([blob], current.filename, { type: "image/png" });
        } catch (e) {}
        var touch = matchMedia("(pointer: coarse)").matches;
        if (touch && file && navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: current.model.title }).then(thank, function () {});
          return;
        }
        if (touch) return previewImage(canvas.toDataURL("image/png"));
        var a = doc.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = current.filename;
        doc.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () {
          URL.revokeObjectURL(a.href);
        }, 4000);
        toast("이미지를 저장했어요");
        thank();
      }, "image/png");
    });
  }
  // 인앱 브라우저(카카오톡 등)처럼 다운로드가 막힌 환경
  function previewImage(src) {
    var wrap = doc.createElement("div");
    wrap.className = "sheet-preview";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-label", "이미지 저장");
    wrap.innerHTML = '<img alt="계산 결과 이미지"><p>이미지를 길게 눌러 저장하세요.</p><button type="button" class="btn">닫기</button>';
    $("img", wrap).src = src;
    function close() {
      wrap.remove();
    }
    $("button", wrap).addEventListener("click", close);
    wrap.addEventListener("click", function (e) {
      if (e.target === wrap) close();
    });
    doc.body.appendChild(wrap);
    $("button", wrap).focus();
    thank();
  }

  function shareLink() {
    var url = location.href;
    if (navigator.share) {
      navigator.share({ title: doc.title, text: current.shareText, url: url }).then(thank, function () {});
    } else {
      copyText(url, "링크를 복사했어요");
      thank();
    }
  }

  // 결과를 얻은 직후(공유·저장)나 여러 번 방문한 사용자에게만 후원 안내를 조용히 보여 준다
  function thank() {
    var t = $(".thanks");
    if (t) t.hidden = false;
  }
  (function visits() {
    var n = (load("visits") || 0) + 1;
    save("visits", n);
    if (n >= 4) thank();
  })();

  function bindActions() {
    $$("[data-action]").forEach(function (b) {
      var a = b.getAttribute("data-action");
      // 공유 시트가 없는 데스크톱에서는 '링크 복사'와 겹치므로 숨긴다
      if (a === "share" && !navigator.share) {
        b.hidden = true;
        b.parentNode.style.gridTemplateColumns = "repeat(2, minmax(0, 1fr))";
        return;
      }
      b.addEventListener("click", function () {
        if (a === "save") saveImage();
        else if (a === "share") shareLink();
        else if (a === "copy") {
          copyText(location.href, "링크를 복사했어요");
          thank();
        }
      });
    });
  }

  // ── 페이지: 연봉 실수령액 ───────────────────────────────
  function initSalary(main) {
    var annualEl = $("#annual"),
      ntEl = $("#nonTaxable"),
      cmpEl = $("#compare");
    var stub = $("#stub"),
      sumText = $("#condSummary"),
      cmpOut = $("#compareOut");
    var fixed = main.getAttribute("data-annual"); // pSEO 페이지는 고정 연봉으로 시작
    var stored = fixed ? null : load("salary");
    var s = stored || {};
    function pick(k, d) {
      var u = param(k);
      return u !== null ? u : s[k] != null ? s[k] : d;
    }
    var initialAnnual = param("y") || (fixed ? parseInt(fixed, 10) / 10000 : s.y || 4000);
    setMoney(annualEl, parseInt(initialAnnual, 10));
    setMoney(ntEl, parseInt(pick("nt", 200000), 10));
    setStep("family", parseInt(pick("f", 1), 10));
    setStep("children", parseInt(pick("c", 0), 10));
    setSeg("sev", pick("s", "0"));
    setSeg("ratio", pick("r", "100"));
    if (param("cmp") || s.cmp) setMoney(cmpEl, parseInt(param("cmp") || s.cmp, 10));

    function input() {
      return {
        annual: readMoney(annualEl) * 10000,
        nonTaxable: readMoney(ntEl),
        family: step("family"),
        children: Math.min(step("children"), step("family") - 1),
        severanceIncluded: seg("sev") === "1",
        ratio: parseInt(seg("ratio"), 10),
      };
    }
    function update() {
      // 자녀 수는 부양가족 수 - 1 을 넘을 수 없다
      var cs = $('[data-stepper="children"]');
      cs.setAttribute("data-max", Math.max(0, step("family") - 1));
      setStep("children", step("children"));

      var inp = input();
      var r = C.salary(inp);
      renderStub(stub, V.salaryModel(inp, r));
      var y = readMoney(annualEl);
      current.filename = "월급계산소_연봉" + y + "만원.png";
      current.shareText = "연봉 " + V.man(inp.annual) + " 실수령액은 월 " + V.won(r.net) + "원";

      $$(".chip[data-annual]").forEach(function (c) {
        c.setAttribute("aria-pressed", String(parseInt(c.getAttribute("data-annual"), 10) === y));
      });
      sumText.textContent =
        "비과세 " + V.man(inp.nonTaxable) + ", 가족 " + inp.family + "명" + (inp.children ? ", 자녀 " + inp.children + "명" : "") + (inp.severanceIncluded ? ", 퇴직금 포함" : "") + (inp.ratio !== 100 ? ", 원천징수 " + inp.ratio + "%" : "");

      var cy = readMoney(cmpEl);
      if (cy > 0 && y > 0) {
        var other = C.salary(Object.assign({}, inp, { annual: cy * 10000 }));
        var d = V.compareSalary(r, other);
        var word = d.diffNet >= 0 ? "더" : "덜";
        var html =
          "연봉 " + V.man(cy * 10000) + "이면 월 <strong>" + V.won(other.net) + "원</strong>을 받아요. 지금보다 매달 <strong>" + V.won(Math.abs(d.diffNet)) + "원</strong> " + word + " 받는 셈이고, 1년이면 " + V.man(Math.abs(d.diffAnnualNet)) + "이에요.";
        if (cy > y) html += " 세전 인상분 중 <strong>" + V.percent(d.keepRate, 0) + "</strong>가 실제로 손에 남아요.";
        cmpOut.innerHTML = html;
        cmpOut.hidden = false;
      } else cmpOut.hidden = true;

      var state = { y: y, nt: inp.nonTaxable, f: inp.family, c: inp.children, s: seg("sev"), r: seg("ratio"), cmp: cy || "" };
      if (!fixed) save("salary", state);
      // 기본값은 URL에서 생략해 공유 링크를 짧게
      writeURL({
        y: fixed && y === parseInt(fixed, 10) / 10000 ? "" : y,
        nt: inp.nonTaxable === 200000 ? "" : inp.nonTaxable,
        f: inp.family === 1 ? "" : inp.family,
        c: inp.children || "",
        s: state.s === "1" ? 1 : "",
        r: state.r === "100" ? "" : state.r,
        cmp: cy || "",
      });
    }
    bindMoney(annualEl, update);
    bindMoney(ntEl, update);
    bindMoney(cmpEl, update);
    bindStep("family", update);
    bindStep("children", update);
    bindSeg("sev", update);
    bindSeg("ratio", update);
    $$(".chip[data-annual]").forEach(function (c) {
      c.addEventListener("click", function () {
        setMoney(annualEl, parseInt(c.getAttribute("data-annual"), 10));
        update();
      });
    });
    var cond = $(".cond");
    if (cond && matchMedia("(min-width: 961px)").matches) cond.open = true;
    update();
  }

  // ── 페이지: 연봉표 ─────────────────────────────────────
  function initSalaryTable() {
    var tbody = $("#salaryTable tbody");
    function update() {
      var f = parseInt(seg("tableFamily"), 10);
      $$("tr[data-annual]", tbody).forEach(function (tr) {
        var r = C.salary({ annual: parseInt(tr.getAttribute("data-annual"), 10), nonTaxable: 200000, family: f, children: 0 });
        var tds = tr.children;
        tds[1].textContent = V.won(r.gross);
        tds[2].textContent = V.won(r.insurance);
        tds[3].textContent = V.won(r.incomeTax + r.localTax);
        tds[4].textContent = V.won(r.net);
        tds[5].textContent = V.man(r.annualNet);
      });
    }
    bindSeg("tableFamily", update);
  }

  // ── 페이지: 퇴직금 ─────────────────────────────────────
  function isoToday(offsetYears) {
    var d = new Date();
    d.setFullYear(d.getFullYear() + (offsetYears || 0));
    var m = d.getMonth() + 1,
      day = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  }
  function initSeverance() {
    var startEl = $("#start"),
      endEl = $("#end"),
      payEl = $("#monthlyPay"),
      bonusEl = $("#annualBonus"),
      leaveEl = $("#leavePay"),
      stub = $("#stub");
    var s = load("severance") || {};
    startEl.value = param("from") || s.from || isoToday(-3);
    endEl.value = param("to") || s.to || isoToday(0);
    setMoney(payEl, parseInt(param("pay") || s.pay || 3500000, 10));
    setMoney(bonusEl, parseInt(param("bonus") || s.bonus || 0, 10));
    setMoney(leaveEl, parseInt(param("leave") || s.leave || 0, 10));
    function update() {
      var inp = { start: startEl.value, end: endEl.value, monthlyPay: readMoney(payEl), annualBonus: readMoney(bonusEl), leavePay: readMoney(leaveEl) };
      var r = C.severance(inp);
      renderStub(stub, V.severanceModel(inp, r));
      current.filename = "월급계산소_퇴직금.png";
      current.shareText = r.error ? "" : "예상 퇴직금 " + V.won(r.net) + "원";
      var st = { from: inp.start, to: inp.end, pay: inp.monthlyPay, bonus: inp.annualBonus || "", leave: inp.leavePay || "" };
      save("severance", st);
      writeURL(st);
    }
    [startEl, endEl].forEach(function (el) {
      el.addEventListener("change", update);
      el.addEventListener("input", update);
    });
    [payEl, bonusEl, leaveEl].forEach(function (el) {
      bindMoney(el, update);
    });
    update();
  }

  // ── 페이지: 시급·주휴수당 ──────────────────────────────
  function initHourly() {
    var wageEl = $("#wage"),
      hoursEl = $("#hoursPerDay"),
      stub = $("#stub");
    var s = load("hourly") || {};
    // 지난해 최저시급이 저장돼 있으면 올해 최저시급으로 바꿔 보여 준다
    var pastMins = C.RATE_SETS.map(function (x) {
      return x.minWage;
    });
    if (s.w && s.w !== C.RATES.minWage && pastMins.indexOf(s.w) !== -1) s.w = null;
    setMoney(wageEl, parseInt(param("w") || s.w || C.RATES.minWage, 10));
    hoursEl.value = param("h") || s.h || 8;
    setStep("days", parseInt(param("d") || s.d || 5, 10));
    setSeg("ded", param("ded") || s.ded || "none");
    function update() {
      var inp = { wage: readMoney(wageEl), hoursPerDay: readNum(hoursEl), daysPerWeek: step("days"), deduction: seg("ded") };
      var r = C.hourly(inp);
      renderStub(stub, V.hourlyModel(inp, r));
      current.filename = "월급계산소_알바월급.png";
      current.shareText = "시급 " + V.won(r.wage) + "원, 월 " + V.won(r.net) + "원";
      var st = { w: inp.wage, h: inp.hoursPerDay, d: inp.daysPerWeek, ded: inp.deduction };
      save("hourly", st);
      writeURL({ w: st.w === C.RATES.minWage ? "" : st.w, h: st.h === 8 ? "" : st.h, d: st.d === 5 ? "" : st.d, ded: st.ded === "none" ? "" : st.ded });
    }
    bindMoney(wageEl, update);
    bindNum(hoursEl, update);
    bindStep("days", update);
    bindSeg("ded", update);
    update();
  }

  // ── 페이지: 대출 ───────────────────────────────────────
  function initLoan() {
    var pEl = $("#principal"),
      rateEl = $("#rate"),
      termEl = $("#term"),
      stub = $("#stub");
    var s = load("loan") || {};
    setMoney(pEl, parseInt(param("p") || s.p || 10000, 10));
    rateEl.value = param("rate") || s.rate || 4.5;
    termEl.value = param("t") || s.t || 30;
    setSeg("unit", param("u") || s.u || "y");
    setSeg("method", param("m") || s.m || "annuity");
    var schedule = $("#schedule"),
      last = null;
    function input() {
      var t = readNum(termEl);
      return { principal: readMoney(pEl) * 10000, rate: readNum(rateEl), months: Math.round(seg("unit") === "y" ? t * 12 : t), method: seg("method") };
    }
    function update() {
      var inp = input();
      var r = C.loan(inp);
      last = r;
      renderStub(stub, V.loanModel(inp, r));
      current.filename = "월급계산소_대출이자.png";
      current.shareText = V.man(inp.principal) + " 대출, 총 이자 " + V.man(r.totalInterest);
      // 방식 비교표
      var rows = ["annuity", "equal", "bullet"].map(function (m) {
        var x = m === inp.method ? r : C.loan(Object.assign({}, inp, { method: m }));
        return (
          '<tr class="' + (m === inp.method ? "is-current" : "") + '"><td>' + V.LOAN_METHOD[m] + '</td><td class="num">' + V.won(x.firstPayment) + '</td><td class="num">' + V.won(x.lastPayment) + '</td><td class="num">' + V.won(x.totalInterest) + "</td></tr>"
        );
      });
      $("#loanCompare tbody").innerHTML = rows.join("");
      if (schedule.open) renderSchedule();
      var st = { p: readMoney(pEl), rate: inp.rate, t: readNum(termEl), u: seg("unit"), m: inp.method };
      save("loan", st);
      writeURL(st);
    }
    function renderSchedule() {
      if (!last) return;
      var h = "";
      last.rows.forEach(function (x) {
        h += '<tr><td>' + x.k + '회</td><td class="num">' + V.won(x.payment) + '</td><td class="num">' + V.won(x.principal) + '</td><td class="num">' + V.won(x.interest) + '</td><td class="num">' + V.won(x.balance) + "</td></tr>";
      });
      $("tbody", schedule).innerHTML = h;
    }
    schedule.addEventListener("toggle", function () {
      if (schedule.open) renderSchedule();
    });
    bindMoney(pEl, update);
    bindNum(rateEl, update);
    bindNum(termEl, update);
    bindSeg("unit", update);
    bindSeg("method", update);
    update();
  }

  // ── 페이지: 예금·적금 ──────────────────────────────────
  function initSavings() {
    var amountEl = $("#amount"),
      monthsEl = $("#months"),
      rateEl = $("#srate"),
      stub = $("#stub"),
      amountLab = $("#amountLabel");
    var s = load("savings") || {};
    setSeg("stype", param("type") || s.type || "installment");
    setMoney(amountEl, parseInt(param("a") || s.a || 500000, 10));
    monthsEl.value = param("n") || s.n || 12;
    rateEl.value = param("rate") || s.rate || 3.5;
    setSeg("comp", param("comp") || s.comp || "0");
    setSeg("tax", param("tax") || s.tax || "normal");
    var lastType = seg("stype");
    function update() {
      var type = seg("stype");
      // 상품을 바꿨는데 금액이 이전 상품의 기본값 그대로면 새 상품의 기본값으로 바꿔 준다
      if (type !== lastType) {
        var a = readMoney(amountEl);
        if (type === "deposit" && a === 500000) setMoney(amountEl, 10000000);
        if (type === "installment" && a === 10000000) setMoney(amountEl, 500000);
        lastType = type;
      }
      amountLab.textContent = type === "deposit" ? "예치금" : "월 납입액";
      var inp = { type: type, amount: readMoney(amountEl), months: readNum(monthsEl), rate: readNum(rateEl), compound: seg("comp") === "1", tax: seg("tax") };
      var r = C.savings(inp);
      renderStub(stub, V.savingsModel(inp, r));
      current.filename = "월급계산소_" + (type === "deposit" ? "예금" : "적금") + "이자.png";
      current.shareText = (type === "deposit" ? "예금" : "적금") + " 만기 수령액 " + V.won(r.maturity) + "원";
      var st = { type: type, a: inp.amount, n: inp.months, rate: inp.rate, comp: seg("comp"), tax: inp.tax };
      save("savings", st);
      writeURL(st);
    }
    bindSeg("stype", update);
    bindMoney(amountEl, update);
    bindNum(monthsEl, update);
    bindNum(rateEl, update);
    bindSeg("comp", update);
    bindSeg("tax", update);
    update();
  }

  // ── 시작 ───────────────────────────────────────────────
  var main = $("main[data-page]");
  if (!main) return;
  var page = main.getAttribute("data-page");
  try {
    if (page === "salary") initSalary(main);
    else if (page === "salary-table") initSalaryTable();
    else if (page === "severance") initSeverance();
    else if (page === "hourly") initHourly();
    else if (page === "loan") initLoan();
    else if (page === "savings") initSavings();
  } catch (e) {
    // 미리 그려 둔 HTML 결과는 그대로 남는다
    if (window.console) console.error(e);
  }
  bindActions();
})();
