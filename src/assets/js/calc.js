/*! 월급계산소 계산 엔진 — 브라우저와 Node(빌드·테스트)에서 같이 쓰는 순수 함수 모음 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./taxtable.js"));
  else root.PayCalc = factory(root.TAX_TABLE);
})(typeof self !== "undefined" ? self : this, function (TAX_TABLE) {
  "use strict";

  // ── 시행일별 기준값 ─────────────────────────────────────────────
  // 오늘(한국 시간) 날짜보다 시행일이 늦지 않은 것 중 가장 최근 묶음을 쓴다.
  // 새 요율이 확정되면 묶음 하나를 뒤에 더하면 되고, 그날 0시부터 브라우저 계산이 저절로 바뀐다.
  // 요율은 10만분율 정수로 둬서 부동소수점 오차 없이 10원 미만을 버린다.
  var RATE_SETS = [
    {
      from: "2026-07-01",
      year: 2026,
      effective: "2026년 7월 1일",
      pension: 4750, // 국민연금 근로자 4.75%
      pensionTotal: "9.5%",
      pensionMin: 410000, // 기준소득월액 하한 (2026.7~2027.6)
      pensionMax: 6590000, // 기준소득월액 상한 (2026.7~2027.6)
      pensionPeriod: "2026. 7. ~ 2027. 6.",
      health: 3595, // 건강보험 근로자 3.595%
      healthTotal: "7.19%",
      care: 13140, // 장기요양 = 건강보험료의 13.14%
      careIncome: "0.9448%",
      employment: 900, // 고용보험(실업급여) 근로자 0.9%
      minWage: 10320,
      minWagePrev: 10030,
      minWageNotice: "고용노동부 고시 제2025-47호",
      nonTaxableMeal: 200000, // 식대 비과세 한도(월)
      taxTableRevised: "2026. 2. 27.",
      changes:
        "국민연금 요율이 9%에서 9.5%(근로자 4.75%)로, 건강보험은 7.09%에서 7.19%로 올랐어요. 3월부터는 8~20세 자녀 공제가 커졌고, 7월부터 국민연금 기준소득월액 상한이 659만원으로 올랐어요.",
      next: "2027년 1월 1일부터 국민연금 요율이 10%(근로자 5%)로, 장기요양보험은 건강보험료의 13.90%로 오르고, 최저시급이 10,700원이 돼요. 이날 0시부터 계산에 자동으로 반영돼요. 고용보험료율 인상안(근로자 0.9% → 1.0%)은 시행령이 확정되면 반영할게요.",
    },
    {
      from: "2027-01-01",
      year: 2027,
      effective: "2027년 1월 1일",
      pension: 5000, // 국민연금 근로자 5% (국민연금법 부칙, 매년 0.5%p 인상)
      pensionTotal: "10%",
      pensionMin: 410000, // 2027년 7월에 다시 고시됨
      pensionMax: 6590000,
      pensionPeriod: "2026. 7. ~ 2027. 6.",
      health: 3595, // 2027년 동결 (2026. 9. 8. 건정심)
      healthTotal: "7.19%",
      care: 13900, // 건강보험료의 13.90% = 소득의 0.9994% (2026. 10. 30. 장기요양위원회)
      careIncome: "0.9994%",
      employment: 900, // 1.0% 인상안은 시행령 공포 전이라 아직 반영하지 않음
      minWage: 10700, // 고용노동부 고시 제2026-60호
      minWagePrev: 10320,
      minWageNotice: "고용노동부 고시 제2026-60호",
      nonTaxableMeal: 200000,
      taxTableRevised: "2026. 2. 27.",
      changes:
        "국민연금 요율이 9.5%에서 10%(근로자 5%)로, 장기요양보험은 건강보험료의 13.14%에서 13.90%로 올랐어요. 건강보험료율은 7.19%로 동결됐고, 최저시급은 10,700원이 됐어요.",
      next: "7월에 국민연금 기준소득월액 상·하한이 바뀌어요. 고용보험료율 인상안(근로자 0.9% → 1.0%)과 간이세액표 개정은 확정되는 대로 반영할게요.",
    },
  ];

  function todayKST() {
    var d = new Date();
    try {
      return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(d);
    } catch (e) {
      var k = new Date(d.getTime() + (d.getTimezoneOffset() + 540) * 60000);
      var m = k.getMonth() + 1,
        day = k.getDate();
      return k.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
    }
  }
  function ratesFor(iso) {
    var r = RATE_SETS[0];
    for (var i = 1; i < RATE_SETS.length; i++) if (RATE_SETS[i].from <= iso) r = RATE_SETS[i];
    return r;
  }
  var RATES = ratesFor(todayKST());
  // 4750 → "4.75%"
  function rateText(x) {
    return String(x / 1000) + "%";
  }

  function floor10(x) {
    return Math.floor(x / 10) * 10;
  }
  // base × rate/100000 을 10원 미만 절사
  function pct(base, rate) {
    return Math.floor((base * rate) / 1000000) * 10;
  }
  function clamp(x, lo, hi) {
    return Math.min(hi, Math.max(lo, x));
  }
  function toInt(x, fallback) {
    var n = Number(x);
    return isFinite(n) ? n : fallback || 0;
  }

  // ── 근로소득 간이세액표 ─────────────────────────────────────────
  // col: 0~10 (공제대상가족 1~11명)
  function tableTaxForColumn(monthly, col) {
    var k = monthly / 1000;
    var lo = TAX_TABLE.lo;
    if (k < lo[0]) return 0;
    if (monthly < 10000000) {
      var a = 0,
        b = lo.length - 1;
      while (a < b) {
        var mid = (a + b + 1) >> 1;
        if (lo[mid] <= k) a = mid;
        else b = mid - 1;
      }
      return TAX_TABLE.v[a][col] * 10;
    }
    var top = TAX_TABLE.top[col];
    if (monthly === 10000000) return top;
    var m = monthly,
      extra;
    if (m <= 14000000) extra = (m - 10000000) * 0.98 * 0.35 + 25000;
    else if (m <= 28000000) extra = 1397000 + (m - 14000000) * 0.98 * 0.38;
    else if (m <= 30000000) extra = 6610600 + (m - 28000000) * 0.98 * 0.4;
    else if (m <= 45000000) extra = 7394600 + (m - 30000000) * 0.4;
    else if (m <= 87000000) extra = 13394600 + (m - 45000000) * 0.42;
    else extra = 31034600 + (m - 87000000) * 0.45;
    return floor10(top + extra);
  }

  function childCredit(children) {
    if (children <= 0) return 0;
    if (children === 1) return 20830;
    return 45830 + (children - 2) * 33330;
  }

  /**
   * 월 소득세(간이세액) — 비과세 제외 월급여, 공제대상가족 수(본인 포함), 8~20세 자녀 수, 원천징수 비율(80/100/120)
   */
  function incomeTax(monthlyTaxable, family, children, ratio) {
    family = Math.max(1, Math.floor(family || 1));
    children = Math.max(0, Math.floor(children || 0));
    var base;
    if (family <= 11) base = tableTaxForColumn(monthlyTaxable, family - 1);
    else {
      var t11 = tableTaxForColumn(monthlyTaxable, 10);
      var t10 = tableTaxForColumn(monthlyTaxable, 9);
      base = Math.max(0, t11 - (t10 - t11) * (family - 11));
    }
    var tax = Math.max(0, base - childCredit(children));
    var r = ratio === 80 || ratio === 120 ? ratio : 100;
    return floor10((tax * r) / 100);
  }

  // ── 연봉 실수령액 ──────────────────────────────────────────────
  function salary(input) {
    var annual = Math.max(0, toInt(input.annual));
    var months = input.severanceIncluded ? 13 : 12;
    var gross = input.monthly != null ? Math.max(0, Math.floor(toInt(input.monthly))) : Math.floor(annual / months);
    var nonTaxable = Math.min(gross, Math.max(0, toInt(input.nonTaxable, RATES.nonTaxableMeal)));
    var taxable = gross - nonTaxable;
    var family = Math.max(1, Math.floor(toInt(input.family, 1)));
    var children = clamp(Math.floor(toInt(input.children, 0)), 0, family - 1);
    var ratio = toInt(input.ratio, 100);

    var pensionBase = taxable > 0 ? clamp(Math.floor(taxable / 1000) * 1000, RATES.pensionMin, RATES.pensionMax) : 0;
    var pension = pct(pensionBase, RATES.pension);
    var health = pct(taxable, RATES.health);
    var care = pct(health, RATES.care);
    var employment = pct(taxable, RATES.employment);
    var tax = incomeTax(taxable, family, children, ratio);
    var localTax = floor10(tax * 0.1);

    var insurance = pension + health + care + employment;
    var deductions = insurance + tax + localTax;
    var net = gross - deductions;
    return {
      annual: annual,
      months: months,
      gross: gross,
      nonTaxable: nonTaxable,
      taxable: taxable,
      family: family,
      children: children,
      ratio: ratio === 80 || ratio === 120 ? ratio : 100,
      pensionBase: pensionBase,
      pension: pension,
      health: health,
      care: care,
      employment: employment,
      insurance: insurance,
      incomeTax: tax,
      localTax: localTax,
      deductions: deductions,
      net: net,
      annualNet: net * 12,
      deductionRate: gross > 0 ? deductions / gross : 0,
    };
  }

  // ── 날짜 유틸 (UTC 기준, 'YYYY-MM-DD') ─────────────────────────
  function parseDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return isNaN(d) ? null : d;
  }
  function diffDays(a, b) {
    return Math.round((b - a) / 86400000);
  }
  function addMonths(d, n) {
    var y = d.getUTCFullYear(),
      m = d.getUTCMonth() + n,
      day = d.getUTCDate();
    var t = new Date(Date.UTC(y, m, 1));
    var last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
    t.setUTCDate(Math.min(day, last));
    return t;
  }

  // ── 종합소득세 기본세율 (2023년 이후) ─────────────────────────
  var BRACKETS = [
    [14000000, 0.06, 0],
    [50000000, 0.15, 840000],
    [88000000, 0.24, 6240000],
    [150000000, 0.35, 15360000],
    [300000000, 0.38, 37060000],
    [500000000, 0.4, 94060000],
    [1000000000, 0.42, 174060000],
    [Infinity, 0.45, 384060000],
  ];
  function basicTax(base) {
    if (base <= 0) return 0;
    var prev = 0;
    for (var i = 0; i < BRACKETS.length; i++) {
      if (base <= BRACKETS[i][0]) return BRACKETS[i][2] + (base - prev) * BRACKETS[i][1];
      prev = BRACKETS[i][0];
    }
    return 0;
  }

  function tenureDeduction(years) {
    if (years <= 5) return 1000000 * years;
    if (years <= 10) return 5000000 + 2000000 * (years - 5);
    if (years <= 20) return 15000000 + 2500000 * (years - 10);
    return 40000000 + 3000000 * (years - 20);
  }
  function convertedPayDeduction(x) {
    if (x <= 8000000) return x;
    if (x <= 70000000) return 8000000 + (x - 8000000) * 0.6;
    if (x <= 100000000) return 45200000 + (x - 70000000) * 0.55;
    if (x <= 300000000) return 61700000 + (x - 100000000) * 0.45;
    return 151700000 + (x - 300000000) * 0.35;
  }

  /** 퇴직소득세 — 퇴직급여(원), 근속연수(1년 미만 올림) */
  function retirementTax(pay, years) {
    if (pay <= 0 || years <= 0) return { tax: 0, localTax: 0, tenureDeduction: 0, converted: 0, convertedDeduction: 0, taxBase: 0 };
    var td = Math.min(pay, tenureDeduction(years));
    var converted = ((pay - td) * 12) / years;
    var cd = convertedPayDeduction(converted);
    var taxBase = Math.max(0, converted - cd);
    var tax = floor10((basicTax(taxBase) * years) / 12);
    return {
      tax: tax,
      localTax: floor10(tax * 0.1),
      tenureDeduction: td,
      converted: Math.floor(converted),
      convertedDeduction: Math.floor(cd),
      taxBase: Math.floor(taxBase),
    };
  }

  // ── 퇴직금 ────────────────────────────────────────────────────
  /**
   * start: 입사일, end: 퇴직일(마지막 근무일의 다음 날)
   * monthlyPay: 퇴직 전 3개월 월평균 임금(세전), annualBonus: 연간 상여금, leavePay: 연차수당(연간)
   */
  function severance(input) {
    var s = parseDate(input.start),
      e = parseDate(input.end);
    if (!s || !e || e <= s) return { error: "입사일보다 퇴직일이 뒤여야 해요." };
    var days = diffDays(s, e);
    var from = addMonths(e, -3);
    var periodDays = diffDays(from, e);
    var monthly = Math.max(0, toInt(input.monthlyPay));
    var wage3 = monthly * 3;
    var bonus3 = (Math.max(0, toInt(input.annualBonus)) * 3) / 12;
    var leave3 = (Math.max(0, toInt(input.leavePay)) * 3) / 12;
    var avgDaily = (wage3 + bonus3 + leave3) / periodDays;
    var pay = Math.floor((avgDaily * 30 * days) / 365);

    // 근속연수: 1년 미만 끝수는 1년으로
    var years = e.getUTCFullYear() - s.getUTCFullYear();
    var anniv = addMonths(s, years * 12);
    if (anniv > e) {
      years -= 1;
      anniv = addMonths(s, years * 12);
    }
    if (anniv < e) years += 1;
    years = Math.max(1, years);

    var t = retirementTax(pay, years);
    return {
      days: days,
      periodDays: periodDays,
      periodFrom: from.toISOString().slice(0, 10),
      wage3: wage3,
      bonus3: Math.floor(bonus3),
      leave3: Math.floor(leave3),
      avgDaily: Math.floor(avgDaily),
      pay: pay,
      eligible: days >= 365,
      years: years,
      tax: t.tax,
      localTax: t.localTax,
      taxDetail: t,
      net: pay - t.tax - t.localTax,
    };
  }

  // ── 시급·주휴수당 ─────────────────────────────────────────────
  function hourly(input) {
    var wage = Math.max(0, toInt(input.wage, RATES.minWage));
    var perDay = clamp(toInt(input.hoursPerDay, 8), 0, 24);
    var days = clamp(toInt(input.daysPerWeek, 5), 0, 7);
    var weekly = Math.round(perDay * days * 100) / 100;
    var holidayHours = weekly >= 15 ? Math.round((Math.min(weekly, 40) / 40) * 8 * 100) / 100 : 0;
    var weeklyPay = Math.round(wage * weekly);
    var holidayPay = Math.round(wage * holidayHours);
    var monthlyHours = Math.round(((weekly + holidayHours) * 365) / 84);
    var monthlyPay = Math.round(wage * monthlyHours);
    var mode = input.deduction || "none";
    var deductions = 0,
      detail = null;
    if (mode === "freelance") {
      var it = floor10(monthlyPay * 0.03);
      var lt = floor10(it * 0.1);
      deductions = it + lt;
      detail = { incomeTax: it, localTax: lt };
    } else if (mode === "insured") {
      detail = salary({ monthly: monthlyPay, nonTaxable: 0, family: 1, children: 0 });
      deductions = detail.deductions;
    }
    return {
      wage: wage,
      hoursPerDay: perDay,
      daysPerWeek: days,
      weeklyHours: weekly,
      holidayHours: holidayHours,
      weeklyPay: weeklyPay,
      holidayPay: holidayPay,
      weeklyTotal: weeklyPay + holidayPay,
      monthlyHours: monthlyHours,
      monthlyPay: monthlyPay,
      deduction: mode,
      deductionDetail: detail,
      deductions: deductions,
      net: monthlyPay - deductions,
      belowMinimum: wage < RATES.minWage,
      holidayEligible: weekly >= 15,
    };
  }

  // ── 대출 상환 ─────────────────────────────────────────────────
  function loan(input) {
    var P = Math.max(0, toInt(input.principal));
    var n = Math.max(1, Math.floor(toInt(input.months, 12)));
    var r = Math.max(0, toInt(input.rate)) / 100 / 12;
    var method = input.method || "annuity";
    var rows = [],
      balance = P,
      totalInterest = 0;
    var annuity = r === 0 ? P / n : (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    for (var k = 1; k <= n; k++) {
      var interest = Math.round(balance * r);
      var principal;
      if (method === "annuity") principal = k === n ? balance : Math.round(annuity) - interest;
      else if (method === "equal") principal = k === n ? balance : Math.round(P / n);
      else principal = k === n ? balance : 0;
      principal = Math.min(balance, Math.max(0, principal));
      balance -= principal;
      totalInterest += interest;
      rows.push({ k: k, payment: principal + interest, principal: principal, interest: interest, balance: balance });
    }
    var max = 0;
    for (var i = 0; i < rows.length; i++) max = Math.max(max, rows[i].payment);
    return {
      principal: P,
      months: n,
      rate: toInt(input.rate),
      method: method,
      rows: rows,
      firstPayment: rows[0].payment,
      lastPayment: rows[rows.length - 1].payment,
      maxPayment: max,
      totalInterest: totalInterest,
      totalPayment: P + totalInterest,
    };
  }

  // ── 예금·적금 이자 ────────────────────────────────────────────
  var SAVINGS_TAX = {
    normal: { label: "일반과세 15.4%", income: 0.14, extra: 0 },
    preferential: { label: "세금우대 9.5%", income: 0.09, extra: 0.005 },
    exempt: { label: "비과세", income: 0, extra: 0 },
  };
  function savings(input) {
    var type = input.type === "deposit" ? "deposit" : "installment";
    var amount = Math.max(0, toInt(input.amount));
    var n = Math.max(1, Math.floor(toInt(input.months, 12)));
    var rate = Math.max(0, toInt(input.rate));
    var r = rate / 100;
    var compound = !!input.compound;
    var interest;
    if (type === "installment") {
      if (compound) {
        interest = 0;
        for (var k = 1; k <= n; k++) interest += amount * (Math.pow(1 + r / 12, k) - 1);
      } else interest = (amount * (r / 12) * n * (n + 1)) / 2;
    } else {
      interest = compound ? amount * (Math.pow(1 + r / 12, n) - 1) : (amount * r * n) / 12;
    }
    interest = Math.floor(interest);
    var t = SAVINGS_TAX[input.tax] || SAVINGS_TAX.normal;
    var incomeTaxAmt = floor10(interest * t.income);
    var localTax = input.tax === "preferential" ? floor10(interest * t.extra) : floor10(incomeTaxAmt * 0.1);
    var tax = incomeTaxAmt + localTax;
    var principalTotal = type === "installment" ? amount * n : amount;
    return {
      type: type,
      amount: amount,
      months: n,
      rate: rate,
      compound: compound,
      taxType: SAVINGS_TAX[input.tax] ? input.tax : "normal",
      taxLabel: t.label,
      principalTotal: principalTotal,
      interest: interest,
      incomeTax: incomeTaxAmt,
      localTax: localTax,
      tax: tax,
      afterTaxInterest: interest - tax,
      maturity: principalTotal + interest - tax,
      effectiveRate: principalTotal > 0 ? (interest - tax) / principalTotal : 0,
    };
  }

  var api = {
    RATES: RATES,
    RATE_SETS: RATE_SETS,
    ratesFor: ratesFor,
    todayKST: todayKST,
    rateText: rateText,
    // 특정 날짜 기준으로 계산하기 (빌드·테스트용). 'YYYY-MM-DD'
    setDate: function (iso) {
      RATES = ratesFor(iso);
      api.RATES = RATES;
      return RATES;
    },
    floor10: floor10,
    incomeTax: incomeTax,
    childCredit: childCredit,
    salary: salary,
    severance: severance,
    retirementTax: retirementTax,
    basicTax: basicTax,
    hourly: hourly,
    loan: loan,
    savings: savings,
    SAVINGS_TAX: SAVINGS_TAX,
    addMonths: addMonths,
    parseDate: parseDate,
  };
  return api;
});
