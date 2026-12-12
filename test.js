// 계산 엔진 검증: node test.js
// 기대값은 법령 예시, 공개 계산 사례, 손으로 검산한 값입니다.
const assert = require("assert");
const C = require("./src/assets/js/calc.js");

// ── 2026년 기준 ──
C.setDate("2026-12-12");

let passed = 0;
function check(name, actual, expected) {
  assert.strictEqual(actual, expected, `${name}: 기대 ${expected}, 실제 ${actual}`);
  passed++;
}

// 1) 간이세액표 원문 값 (소득세법 시행령 별표2, 2026.2.27 개정)
check("월 350만원, 가족 4명", C.incomeTax(3500000, 4, 0), 49340);
check("월 350만원, 가족 4명, 자녀 2명 (법령 예시)", C.incomeTax(3500000, 4, 2), 3510);
check("월 200만원, 가족 1명", C.incomeTax(2000000, 1, 0), 19520);
check("월 500만원, 가족 1명", C.incomeTax(5000000, 1, 0), 335470);
check("월 1,000만원, 가족 1명", C.incomeTax(10000000, 1, 0), 1507400);
check("월 106만원 미만은 0원", C.incomeTax(1050000, 1, 0), 0);
// 1,000만원 초과: 10,000천원 세액 + (초과분×98%×35%) + 25,000원
check("월 1,200만원, 가족 1명", C.incomeTax(12000000, 1, 0), C.floor10(1507400 + 2000000 * 0.98 * 0.35 + 25000));
check("원천징수 80%", C.incomeTax(5000000, 1, 0, 80), C.floor10(335470 * 0.8));
check("자녀공제가 세액보다 크면 0원", C.incomeTax(2000000, 3, 2), 0);
check("자녀 3명 공제액", C.childCredit(3), 79160);

// 2) 연봉 4,000만원, 비과세 20만원, 본인 1명 — 공개 계산기들과 소득세 84,620원 일치
const s = C.salary({ annual: 40000000, nonTaxable: 200000, family: 1, children: 0 });
check("월 세전", s.gross, 3333333);
check("과세 대상", s.taxable, 3133333);
check("국민연금 (기준소득월액 천원 미만 절사)", s.pension, 148810);
check("건강보험", s.health, 112640);
check("장기요양", s.care, 14800);
check("고용보험 (3,133,333×0.9%=28,199.99 → 10원 미만 절사)", s.employment, 28190);
check("소득세", s.incomeTax, 84620);
check("지방소득세", s.localTax, 8460);
check("공제 합계 (잡코리아 2026 계산기 공개 결과 397,520원과 일치)", s.deductions, 397520);
check("월 실수령", s.net, 2935813);

// 국민연금 상한 659만원 × 4.75%
const rich = C.salary({ annual: 120000000, nonTaxable: 200000, family: 1 });
check("국민연금 상한 적용", rich.pension, 313020);
check("퇴직금 포함이면 13분할", C.salary({ annual: 39000000, severanceIncluded: true }).gross, 3000000);

// 3) 퇴직소득세 — 근속 10년, 퇴직금 6,000만원이면 산출세액 1,250,000원
check("퇴직소득세 예시", C.retirementTax(60000000, 10).tax, 1250000);
const sv = C.severance({ start: "2021-01-01", end: "2026-01-01", monthlyPay: 3000000, annualBonus: 0, leavePay: 0 });
check("근속연수 5년", sv.years, 5);
check("재직일수", sv.days, 1826);
check("3개월 일수 (10/1~12/31)", sv.periodDays, 92);
check("퇴직금", sv.pay, Math.floor((9000000 / 92) * 30 * 1826 / 365));
const sv2 = C.severance({ start: "2025-03-02", end: "2026-03-01", monthlyPay: 3000000 });
check("1년 미만은 대상 아님", sv2.eligible, false);
check("1년 미만 근속연수는 1년", sv2.years, 1);

// 4) 시급 — 2026 최저시급 주 40시간이면 월 209시간, 2,156,880원
const h = C.hourly({ wage: 10320, hoursPerDay: 8, daysPerWeek: 5 });
check("주휴시간", h.holidayHours, 8);
check("월 환산 시간", h.monthlyHours, 209);
check("최저임금 월급", h.monthlyPay, 2156880);
check("주 15시간 미만은 주휴 없음", C.hourly({ wage: 10320, hoursPerDay: 7, daysPerWeek: 2 }).holidayHours, 0);
check("주 20시간이면 주휴 4시간", C.hourly({ wage: 10320, hoursPerDay: 4, daysPerWeek: 5 }).holidayHours, 4);
check("3.3% 공제", C.hourly({ wage: 10320, hoursPerDay: 8, daysPerWeek: 5, deduction: "freelance" }).deductions, 64700 + 6470);

// 5) 대출 — 1억, 연 4%, 30년 원리금균등 월 477,415원
const l = C.loan({ principal: 100000000, rate: 4, months: 360, method: "annuity" });
check("원리금균등 월 상환액", l.firstPayment, 477415);
check("상환 후 잔액 0", l.rows[l.rows.length - 1].balance, 0);
const le = C.loan({ principal: 12000000, rate: 6, months: 12, method: "equal" });
check("원금균등 첫 달", le.firstPayment, 1000000 + 60000);
check("원금균등 총이자", le.totalInterest, 390000);
const lb = C.loan({ principal: 10000000, rate: 6, months: 12, method: "bullet" });
check("만기일시 마지막 달", lb.lastPayment, 10000000 + 50000);

// 6) 적금 — 월 10만원, 12개월, 연 3% 단리: 이자 19,500원, 세금 3,000원
const sa = C.savings({ type: "installment", amount: 100000, months: 12, rate: 3, tax: "normal" });
check("적금 단리 이자", sa.interest, 19500);
check("이자과세 15.4%", sa.tax, 3000);
check("만기 수령액", sa.maturity, 1216500);
const de = C.savings({ type: "deposit", amount: 10000000, months: 12, rate: 3.5, tax: "exempt" });
check("예금 비과세", de.maturity, 10350000);

// 7) 기준일 전환
check("2026-12-31은 2026년 요율", C.setDate("2026-12-31").year, 2026);
check("2027-01-01은 2027년 요율", C.setDate("2027-01-01").year, 2027);
check("시행일 이전 날짜는 가장 이른 묶음", C.ratesFor("2026-01-01").year, 2026);

// ── 2027년 기준 (국민연금 5%, 장기요양 13.90%, 최저시급 10,700원) ──
C.setDate("2027-01-01");
const s27 = C.salary({ annual: 40000000, nonTaxable: 200000, family: 1, children: 0 });
check("2027 국민연금 3,133,000×5%", s27.pension, 156650);
check("2027 건강보험 (동결)", s27.health, 112640);
check("2027 장기요양 112,640×13.90%", s27.care, 15650);
check("2027 고용보험 (인상안 미확정, 0.9%)", s27.employment, 28190);
check("2027 소득세 (간이세액표 동일)", s27.incomeTax, 84620);
check("2027 월 실수령", s27.net, 3333333 - (156650 + 112640 + 15650 + 28190 + 84620 + 8460));
check("2027 국민연금 상한 659만원×5%", C.salary({ annual: 120000000 }).pension, 329500);
const h27 = C.hourly({ hoursPerDay: 8, daysPerWeek: 5 });
check("2027 기본 시급", h27.wage, 10700);
check("2027 최저임금 월급 (공식 2,236,300원)", h27.monthlyPay, 2236300);
check("2027 최저임금 미만 경고", C.hourly({ wage: 10320, hoursPerDay: 8, daysPerWeek: 5 }).belowMinimum, true);

console.log(`✓ ${passed}개 검증 통과`);
