/*! 월급계산소 뷰 — 계산 결과를 '명세서' 모델로 바꾸고 HTML로 그린다. 빌드(Node)와 브라우저 공용 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./calc.js"));
  else root.PayView = factory(root.PayCalc);
})(typeof self !== "undefined" ? self : this, function (C) {
  "use strict";

  function won(n) {
    return Math.round(n).toLocaleString("ko-KR");
  }
  // 원 → "1억 2,000만원"
  function man(n, opts) {
    var v = Math.round(n / 10000);
    var neg = v < 0;
    v = Math.abs(v);
    var eok = Math.floor(v / 10000),
      rest = v % 10000,
      s = "";
    if (eok) s += eok.toLocaleString("ko-KR") + "억";
    if (rest) s += (s ? " " : "") + rest.toLocaleString("ko-KR") + "만";
    if (!s) s = "0";
    return (neg ? "-" : "") + s + (opts && opts.bare ? "" : "원");
  }
  function percent(x, digits) {
    return (x * 100).toFixed(digits == null ? 1 : digits).replace(/\.0+$/, "") + "%";
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function signed(n) {
    return (n > 0 ? "+" : n < 0 ? "−" : "") + won(Math.abs(n));
  }

  // ── 명세서 모델 ─────────────────────────────────────────────
  function salaryModel(input, r) {
    var meta = [
      ["연봉", man(r.annual)],
      ["부양가족", r.family + "명" + (r.children ? " (8~20세 자녀 " + r.children + "명)" : "")],
      ["비과세", "월 " + won(r.nonTaxable) + "원"],
    ];
    if (r.months === 13) meta.push(["퇴직금", "연봉에 포함 (13분할)"]);
    if (r.ratio !== 100) meta.push(["원천징수", r.ratio + "%"]);
    return {
      kind: "salary",
      title: "급여명세서",
      tag: "예상",
      stamp: [String(C.RATES.year), "기준"],
      meta: meta,
      groups: [
        {
          name: "지급",
          rows: [
            { label: "월 급여 (세전)", value: r.gross },
            { label: "이 중 비과세", value: r.nonTaxable, sub: true },
          ],
        },
        {
          name: "공제",
          rows: [
            { label: "국민연금", note: C.rateText(C.RATES.pension), value: r.pension },
            { label: "건강보험", note: C.rateText(C.RATES.health), value: r.health },
            { label: "장기요양보험", note: "건강보험료의 " + C.rateText(C.RATES.care), value: r.care },
            { label: "고용보험", note: C.rateText(C.RATES.employment), value: r.employment },
            { label: "소득세", note: "간이세액표", value: r.incomeTax },
            { label: "지방소득세", note: "소득세의 10%", value: r.localTax },
          ],
          sum: { label: "공제 합계", value: r.deductions },
        },
      ],
      total: { label: "월 실수령액", value: r.net },
      foot: ["연 실수령 약 " + man(r.annualNet), "공제율 " + percent(r.deductionRate)],
    };
  }

  function severanceModel(input, r) {
    if (r.error) return { kind: "severance", title: "퇴직금 정산서", tag: "예상", error: r.error, groups: [], meta: [] };
    var groups = [
      {
        name: "평균임금",
        rows: [
          { label: "3개월 임금 총액", value: r.wage3 },
          { label: "상여금 가산", note: "연간 × 3/12", value: r.bonus3 },
          { label: "연차수당 가산", note: "연간 × 3/12", value: r.leave3 },
          { label: "1일 평균임금", note: r.periodDays + "일로 나눔", value: r.avgDaily },
        ],
      },
      {
        name: "세금",
        rows: [
          { label: "퇴직금 (세전)", value: r.pay },
          { label: "퇴직소득세", note: "근속 " + r.years + "년", value: r.tax },
          { label: "지방소득세", note: "소득세의 10%", value: r.localTax },
        ],
      },
    ];
    return {
      kind: "severance",
      title: "퇴직금 정산서",
      tag: "예상",
      stamp: [String(C.RATES.year), "기준"],
      meta: [
        ["근무 기간", input.start + " ~ " + input.end],
        ["재직일수", won(r.days) + "일"],
      ],
      groups: groups,
      warn: r.eligible ? null : "재직일수가 1년(365일) 미만이면 법정 퇴직금 지급 대상이 아니에요.",
      total: { label: "받는 퇴직금", value: r.net },
      foot: ["세전 퇴직금 " + man(r.pay), "세금 " + won(r.tax + r.localTax) + "원"],
    };
  }

  function hourlyModel(input, r) {
    var ded = [];
    if (r.deduction === "freelance") {
      ded = [
        { label: "소득세", note: "3%", value: r.deductionDetail.incomeTax },
        { label: "지방소득세", note: "0.3%", value: r.deductionDetail.localTax },
      ];
    } else if (r.deduction === "insured") {
      var d = r.deductionDetail;
      ded = [
        { label: "4대보험", note: "국민·건강·장기요양·고용", value: d.insurance },
        { label: "소득세·지방소득세", note: "간이세액표", value: d.incomeTax + d.localTax },
      ];
    }
    var groups = [
      {
        name: "한 주",
        rows: [
          { label: "근무 시간", note: r.hoursPerDay + "시간 × " + r.daysPerWeek + "일", value: r.weeklyHours, unit: "시간" },
          { label: "기본급", value: r.weeklyPay },
          { label: "주휴수당", note: r.holidayEligible ? r.holidayHours + "시간분" : "주 15시간 미만", value: r.holidayPay },
        ],
        sum: { label: "주급", value: r.weeklyTotal },
      },
      {
        name: "한 달",
        rows: [
          { label: "유급 시간", note: "주휴 포함", value: r.monthlyHours, unit: "시간" },
          { label: "월급 (세전)", value: r.monthlyPay },
        ].concat(ded),
      },
    ];
    return {
      kind: "hourly",
      title: "알바 급여명세서",
      tag: "예상",
      stamp: [String(C.RATES.year), "기준"],
      meta: [
        ["시급", won(r.wage) + "원"],
        ["공제", { none: "없음", freelance: "3.3% (사업소득)", insured: "4대보험 가입" }[r.deduction]],
      ],
      groups: groups,
      warn: r.belowMinimum ? C.RATES.year + "년 최저시급은 " + won(C.RATES.minWage) + "원이에요. 입력한 시급이 최저임금보다 낮아요." : null,
      total: { label: r.deduction === "none" ? "월 예상 급여" : "월 실수령액", value: r.net },
      foot: ["주급 " + won(r.weeklyTotal) + "원", "월 " + r.monthlyHours + "시간 기준"],
    };
  }

  var LOAN_METHOD = { annuity: "원리금균등", equal: "원금균등", bullet: "만기일시" };
  function loanModel(input, r) {
    var payLabel = r.method === "bullet" ? "매달 이자" : r.method === "equal" ? "첫 달 상환액" : "매달 상환액";
    var payValue = r.method === "bullet" ? r.rows[0].interest : r.firstPayment;
    var rows = [
      { label: "대출 원금", value: r.principal },
      { label: "총 이자", value: r.totalInterest },
    ];
    if (r.method === "equal") rows.push({ label: "마지막 달 상환액", value: r.lastPayment });
    if (r.method === "bullet") rows.push({ label: "만기에 갚을 원금", value: r.principal });
    return {
      kind: "loan",
      title: "대출 상환 계획",
      tag: LOAN_METHOD[r.method],
      stamp: [String(C.RATES.year), "기준"],
      meta: [
        ["대출금", man(r.principal)],
        ["금리", "연 " + r.rate + "%"],
        ["기간", r.months % 12 === 0 ? r.months / 12 + "년 (" + r.months + "개월)" : r.months + "개월"],
      ],
      groups: [{ name: "상환", rows: rows, sum: { label: "총 상환액", value: r.totalPayment } }],
      total: { label: payLabel, value: payValue },
      foot: ["이자 비중 " + percent(r.totalPayment ? r.totalInterest / r.totalPayment : 0), LOAN_METHOD[r.method] + " 방식"],
    };
  }

  function savingsModel(input, r) {
    var isDeposit = r.type === "deposit";
    return {
      kind: "savings",
      title: isDeposit ? "예금 만기 명세" : "적금 만기 명세",
      tag: r.compound ? "월복리" : "단리",
      stamp: [String(C.RATES.year), "기준"],
      meta: [
        [isDeposit ? "예치금" : "월 납입", won(r.amount) + "원"],
        ["기간·금리", r.months + "개월, 연 " + r.rate + "%"],
        ["과세", r.taxLabel],
      ],
      groups: [
        {
          name: "만기",
          rows: [
            { label: "원금 합계", value: r.principalTotal },
            { label: "세전 이자", value: r.interest },
            { label: "이자소득세", value: r.incomeTax },
            { label: r.taxType === "preferential" ? "농어촌특별세" : "지방소득세", value: r.localTax },
          ],
          sum: { label: "세후 이자", value: r.afterTaxInterest },
        },
      ],
      total: { label: "만기 수령액", value: r.maturity },
      foot: ["원금 대비 세후 수익률 " + percent(r.effectiveRate, 2)],
    };
  }

  // ── 명세서 HTML ─────────────────────────────────────────────
  function rowHTML(row) {
    var v = row.unit ? won(row.value) + '<span class="u">' + esc(row.unit) + "</span>" : won(row.value);
    return (
      '<div class="stub-row' +
      (row.sub ? " is-sub" : "") +
      '"><dt>' +
      esc(row.label) +
      (row.note ? ' <span class="note">' + esc(row.note) + "</span>" : "") +
      '</dt><dd class="num">' +
      v +
      "</dd></div>"
    );
  }

  function renderStubHTML(m) {
    var h = '<article class="stub" aria-label="' + esc(m.title) + '">';
    if (m.stamp) h += '<div class="stub-stamp" aria-hidden="true"><span>' + esc(m.stamp[0]) + "</span><span>" + esc(m.stamp[1]) + "</span></div>";
    h += '<header class="stub-head"><p class="stub-title">' + esc(m.title) + (m.tag ? ' <span class="stub-tag">' + esc(m.tag) + "</span>" : "") + "</p>";
    if (m.meta && m.meta.length) {
      h += '<dl class="stub-meta">';
      m.meta.forEach(function (p) {
        h += "<div><dt>" + esc(p[0]) + "</dt><dd>" + esc(p[1]) + "</dd></div>";
      });
      h += "</dl>";
    }
    h += "</header>";
    if (m.error) return h + '<p class="stub-error">' + esc(m.error) + "</p></article>";
    m.groups.forEach(function (g) {
      h += '<section class="stub-group"><h3>' + esc(g.name) + '</h3><dl class="stub-rows">';
      g.rows.forEach(function (r) {
        h += rowHTML(r);
      });
      if (g.sum) h += '<div class="stub-row is-sum"><dt>' + esc(g.sum.label) + '</dt><dd class="num">' + won(g.sum.value) + "</dd></div>";
      h += "</dl></section>";
    });
    if (m.warn) h += '<p class="stub-warn">' + esc(m.warn) + "</p>";
    h +=
      '<div class="stub-total"><p class="stub-total-label">' +
      esc(m.total.label) +
      '</p><p class="stub-total-value"><span class="num big" data-value="' +
      Math.round(m.total.value) +
      '">' +
      won(m.total.value) +
      '</span><span class="u">원</span></p></div>';
    if (m.foot && m.foot.length) {
      h += '<ul class="stub-foot">';
      m.foot.forEach(function (f) {
        h += "<li>" + esc(f) + "</li>";
      });
      h += "</ul>";
    }
    return h + "</article>";
  }

  // 연봉 비교 문장 데이터
  function compareSalary(base, other) {
    var diffNet = other.net - base.net;
    var diffGross = other.gross - base.gross;
    return {
      diffNet: diffNet,
      diffAnnualNet: diffNet * 12,
      keepRate: diffGross !== 0 ? diffNet / diffGross : 0,
    };
  }

  return {
    won: won,
    man: man,
    percent: percent,
    signed: signed,
    esc: esc,
    salaryModel: salaryModel,
    severanceModel: severanceModel,
    hourlyModel: hourlyModel,
    loanModel: loanModel,
    savingsModel: savingsModel,
    renderStubHTML: renderStubHTML,
    compareSalary: compareSalary,
    LOAN_METHOD: LOAN_METHOD,
  };
});
