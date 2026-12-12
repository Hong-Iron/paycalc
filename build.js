#!/usr/bin/env node
// 정적 사이트 빌드: node build.js  →  dist/
// 의존성 없음. 계산 결과를 HTML에 미리 그려 넣어 검색엔진과 느린 기기에서도 바로 보이게 한다.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const C = require("./src/assets/js/calc.js");
const V = require("./src/assets/js/view.js");
const CFG = require("./site.config.js");

const SRC = path.join(__dirname, "src");
const OUT = path.join(__dirname, "dist");
// configure-pages가 커스텀 도메인 주소를 http://로 넘겨줄 때가 있어 https로 맞춘다
const SITE_URL = (process.env.SITE_URL || CFG.siteUrl).replace(/\/+$/, "").replace(/^http:\/\/(?!localhost|127\.0\.0\.1)/, "https://");
const BASE_PATH = new URL(SITE_URL + "/").pathname;
// 한국 날짜 기준. AS_OF=2027-01-01 처럼 주면 그날 기준으로 미리 만들어 볼 수 있다
const TODAY = C.todayKST();
const AS_OF = process.env.AS_OF || TODAY;
const R = C.setDate(AS_OF);
const Y = R.year;
const pctOf = (x) => C.rateText(x);
// sitemap lastmod: 요율 시행일과 마지막 커밋 날짜 중 늦은 날 (매일 다시 빌드해도 바뀌지 않게)
let LASTMOD = R.from;
try {
  const commit = require("child_process").execSync("git log -1 --format=%cs", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(commit) && commit > LASTMOD) LASTMOD = commit;
} catch (e) {}
const NAME = CFG.name;
const won = V.won,
  man = V.man,
  esc = V.esc;

// ── 파일 유틸 ────────────────────────────────────────────
function rmrf(p) {
  fs.rmSync(p, { recursive: true, force: true });
}
function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name),
      b = path.join(to, e.name);
    if (e.isDirectory()) copyDir(a, b);
    else fs.copyFileSync(a, b);
  }
}
function write(rel, content) {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}
const hashCache = {};
function asset(root, rel) {
  if (!hashCache[rel]) {
    const buf = fs.readFileSync(path.join(SRC, rel));
    hashCache[rel] = crypto.createHash("md5").update(buf).digest("hex").slice(0, 8);
  }
  return `${root}${rel}?v=${hashCache[rel]}`;
}

// ── 공통 조각 ────────────────────────────────────────────
const NAV = [
  { key: "salary", href: "", label: "연봉 실수령액" },
  { key: "table", href: "salary-table/", label: "연봉표" },
  { key: "severance", href: "severance/", label: "퇴직금" },
  { key: "hourly", href: "hourly/", label: "알바 월급" },
  { key: "loan", href: "loan/", label: "대출 이자" },
  { key: "savings", href: "savings/", label: "적금 이자" },
];

const ICON = {
  save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4m0 0L8 8m4-4 4 4"/><path d="M6 12H5a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-6a1 1 0 0 0-1-1h-1"/></svg>',
  mark: '<svg viewBox="0 0 22 26" aria-hidden="true"><path d="M1 3.5a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0V25H1z" fill="currentColor" opacity=".14"/><path d="M1 3.5a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0V25H1z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 11h12M5 15h8" stroke="currentColor" stroke-width="1.6"/><path d="M5 20h12" stroke="#1f6146" stroke-width="2.4"/></svg>',
};

function head({ root, title, description, canonical, jsonld, noindex, base }) {
  const fontPretendard = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";
  const fontArchivo = "https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,500..800&display=swap&text=" + encodeURIComponent("0123456789,.%+-−");
  const ld = (jsonld || []).map((o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`).join("\n");
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${base ? `<base href="${base}">` : ""}
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${canonical}">`}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(NAME)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE_URL}/assets/img/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#eef1ec" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#131916" media="(prefers-color-scheme: dark)">
<meta name="format-detection" content="telephone=no">
${CFG.googleVerification ? `<meta name="google-site-verification" content="${esc(CFG.googleVerification)}">` : ""}
${CFG.naverVerification ? `<meta name="naver-site-verification" content="${esc(CFG.naverVerification)}">` : ""}
<link rel="icon" href="${root}assets/img/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${root}assets/img/icon-180.png">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${fontPretendard}" media="print" onload="this.media='all'">
<link rel="stylesheet" href="${fontArchivo}" media="print" onload="this.media='all'">
<noscript><link rel="stylesheet" href="${fontPretendard}"><link rel="stylesheet" href="${fontArchivo}"></noscript>
<link rel="stylesheet" href="${asset(root, "assets/css/style.css")}">
${CFG.adsenseClient ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${esc(CFG.adsenseClient)}" crossorigin="anonymous"></script>` : ""}
${ld}
</head>`;
}

function header(root, navKey) {
  const links = NAV.map((n) => `<a href="${root}${n.href}"${n.key === navKey ? ' aria-current="page"' : ""}>${n.label}</a>`).join("");
  return `<header class="site-head"><div class="wrap">
<a class="brand" href="${root}">${ICON.mark}<span>${esc(NAME)}</span></a>
<nav class="nav" aria-label="계산기">${links}</nav>
</div></header>`;
}

function footer(root) {
  const contact = CFG.contactEmail;
  const sponsor = CFG.sponsorEmail || CFG.contactEmail;
  return `<footer class="site-foot"><div class="wrap cols">
<div>
<p><strong>${esc(NAME)}</strong>는 ${Y}년 4대보험 요율과 국세청 근로소득 간이세액표(${R.taxTableRevised} 개정)를 그대로 적용한 계산기예요.</p>
<p>결과는 참고용 예상치예요. 회사의 급여 규정, 비과세 항목, 연말정산 결과에 따라 실제 금액과 다를 수 있어요. 입력한 숫자는 서버로 보내지 않아요.</p>
<p>${R.effective}부터 적용되는 요율 기준. 바뀌는 날 0시에 계산이 자동으로 새 요율로 넘어가요.</p>
</div>
<ul>
<li><a href="${root}about/">계산 기준과 출처</a></li>
<li><a href="${root}salary-table/">${Y} 연봉 실수령액 표</a></li>
${contact ? `<li><a href="mailto:${esc(contact)}?subject=${encodeURIComponent("[" + NAME + "] 오류 제보")}">오류 제보</a></li>` : ""}
${sponsor ? `<li><a href="mailto:${esc(sponsor)}?subject=${encodeURIComponent("[" + NAME + "] 광고·제휴 문의")}">광고·제휴 문의</a></li>` : ""}
${CFG.donateUrl ? `<li><a href="${esc(CFG.donateUrl)}" target="_blank" rel="noopener">후원하기</a></li>` : ""}
</ul>
</div></footer>`;
}

function scripts(root, list) {
  const site = `<script>window.SITE=${JSON.stringify(process.env.AS_OF ? { name: NAME, asOf: AS_OF } : { name: NAME })};</script>`;
  const js = list.map((n) => `<script src="${asset(root, "assets/js/" + n + ".js")}" defer></script>`).join("\n");
  const gc = CFG.goatcounter ? `<script data-goatcounter="https://${esc(CFG.goatcounter)}.goatcounter.com/count" async src="//gc.zgo.at/count.js"></script>` : "";
  return site + "\n" + js + "\n" + gc;
}

function page(p) {
  const depth = p.path.split("/").filter(Boolean).length;
  const root = p.base ? "" : depth ? "../".repeat(depth) : "./";
  const canonical = SITE_URL + "/" + p.path;
  const html = `${head({ root, title: p.title, description: p.description, canonical, jsonld: p.jsonld, noindex: p.noindex, base: p.base })}
<body>
<a class="sr-only" href="#main">본문으로 건너뛰기</a>
${header(root, p.nav)}
<main id="main"${p.dataPage ? ` data-page="${p.dataPage}"` : ""}${p.dataAttrs || ""}>
${p.body(root)}
</main>
${footer(root)}
${p.scripts ? scripts(root, p.scripts) : ""}
</body>
</html>
`;
  write(p.file || path.join(p.path, "index.html"), html.replace(/\n{2,}/g, "\n"));
  if (!p.noindex) sitemap.push(canonical);
}
const sitemap = [];

// ── 공용 블록 ────────────────────────────────────────────
function actions() {
  return `<div class="stub-actions">
<button type="button" class="btn btn-primary" data-action="save">${ICON.save}<span>이미지 저장</span></button>
<button type="button" class="btn" data-action="copy">${ICON.link}<span>링크 복사</span></button>
<button type="button" class="btn" data-action="share">${ICON.share}<span>공유</span></button>
</div>
<p class="privacy">입력한 숫자는 서버로 보내지 않고 이 브라우저에서만 계산해요.</p>
${
  CFG.donateUrl
    ? `<p class="thanks" hidden>${CFG.adsenseClient ? "이 계산기는 한 사람이 만들고 매년 세율을 직접 반영해요." : "이 계산기는 한 사람이 광고 없이 만들고, 매년 바뀌는 세율을 직접 반영해요."} 계산이 도움이 됐다면 서버비를 보태 주세요. <a href="${esc(CFG.donateUrl)}" target="_blank" rel="noopener">커피 한 잔 후원하기</a></p>`
    : ""
}`;
}
function adSlot() {
  if (!CFG.adsenseClient || !CFG.adsenseSlot) return "";
  return `<div class="wrap"><div class="ad-slot"><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(CFG.adsenseClient)}" data-ad-slot="${esc(CFG.adsenseSlot)}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></div></div>`;
}
function stepper(name, label, value, min, max, unit) {
  return `<div class="stepper" data-stepper="${name}" data-min="${min}" data-max="${max}" data-value="${value}" data-unit="${unit}" role="group" aria-label="${label}">
<button type="button" data-step="-1" aria-label="${label} 줄이기">−</button><output>${value}<small>${unit}</small></output><button type="button" data-step="1" aria-label="${label} 늘리기">+</button></div>`;
}
function segment(name, label, options, value) {
  return `<div class="seg" data-seg="${name}" role="group" aria-label="${label}">${options
    .map(([v, t]) => `<button type="button" data-value="${v}" aria-pressed="${String(v) === String(value)}">${t}</button>`)
    .join("")}</div>`;
}
function moneyField(id, label, value, unit, hint, extra) {
  return `<div class="field${extra || ""}"><label for="${id}">${label}</label><div class="input"><input id="${id}" inputmode="numeric" autocomplete="off" value="${value ? won(value) : ""}"><span class="u">${unit}</span></div>${hint ? `<p class="hint">${hint}</p>` : ""}</div>`;
}
function numField(id, label, value, unit, attrs, hint) {
  return `<div class="field"><label for="${id}">${label}</label><div class="input"><input id="${id}" type="number" inputmode="decimal" ${attrs || ""} value="${value}"><span class="u">${unit}</span></div>${hint ? `<p class="hint">${hint}</p>` : ""}</div>`;
}
function faqBlock(items) {
  return `<div class="faq">${items.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${a}</p></details>`).join("")}</div>`;
}
function faqLD(items) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a.replace(/<[^>]+>/g, "") } })),
  };
}
function appLD(name, url, description) {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name,
    url,
    description,
    applicationCategory: "FinanceApplication",
    operatingSystem: "Any",
    inLanguage: "ko",
    offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" },
  };
}
function crumbLD(items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, url], i) => ({ "@type": "ListItem", position: i + 1, name, item: url })),
  };
}

// ── 연봉 실수령액 계산기 (홈 + 연봉별 페이지) ───────────────
const DEFAULT = { nonTaxable: 200000, family: 1, children: 0, ratio: 100 };
function sal(annualMan, extra) {
  return C.salary(Object.assign({ annual: annualMan * 10000 }, DEFAULT, extra || {}));
}
const CHIPS = [3000, 4000, 5000, 6000, 8000, 10000];
const SALARY_PAGES = [];
for (let m = 2000; m <= 10000; m += 100) SALARY_PAGES.push(m);
for (let m = 10500; m <= 20000; m += 500) SALARY_PAGES.push(m);
const manLabel = (m) => man(m * 10000);
const plain = (m) => String(m); // 검색어 형태 "연봉 4000"

function salaryCalc(root, annualMan, h1) {
  const r = sal(annualMan);
  const model = V.salaryModel({}, r);
  return `<div class="wrap">
<section class="calc" aria-label="연봉 실수령액 계산기">
<div class="calc-intro">
<h1>${h1}</h1>
<p class="ask"><label for="annual">연봉</label> <span class="big-field"><input id="annual" inputmode="numeric" autocomplete="off" data-max-digits="6" value="${won(annualMan)}" aria-label="연봉 (만원)"><span class="unit">만원</span></span>이면
<span class="ask-tail">한 달에 받는 돈은</span></p>
<ul class="chips" aria-label="자주 찾는 연봉">
${CHIPS.map((c) => `<li><button type="button" class="chip" data-annual="${c}" aria-pressed="${c === annualMan}">${manLabel(c).replace("원", "")}</button></li>`).join("\n")}
</ul>
</div>
<div class="calc-result"><div class="calc-result-inner">
<div id="stub">${V.renderStubHTML(model)}</div>
${actions()}
</div></div>
<div class="calc-options">
<details class="cond">
<summary>조건 <span class="sum-text" id="condSummary">비과세 20만원, 가족 1명</span></summary>
<div class="fields">
${moneyField("nonTaxable", "비과세 (월)", 200000, "원", "식대는 월 20만원까지 비과세예요. 차량유지비·보육수당이 있으면 더해 주세요.")}
<div class="field"><span class="lab">부양가족 (본인 포함)</span>${stepper("family", "부양가족", 1, 1, 11, "명")}<p class="hint">본인, 배우자, 소득 없는 부모·자녀를 셉니다.</p></div>
<div class="field"><span class="lab">8~20세 자녀</span>${stepper("children", "8~20세 자녀", 0, 0, 10, "명")}<p class="hint">부양가족 수에 포함된 자녀 중 해당 나이만.</p></div>
<div class="field"><span class="lab">퇴직금</span>${segment("sev", "퇴직금", [["0", "별도"], ["1", "연봉에 포함"]], "0")}<p class="hint">포함이면 연봉을 13으로 나눠요.</p></div>
<div class="field span-2"><span class="lab">소득세 원천징수 비율</span>${segment("ratio", "원천징수 비율", [["80", "80%"], ["100", "100%"], ["120", "120%"]], "100")}<p class="hint">80%를 고르면 매달 받는 돈은 늘고, 연말정산 환급은 그만큼 줄어요.</p></div>
</div>
</details>
<div class="compare">
<p class="compare-head"><label for="compare">이직·인상 연봉과 비교</label></p>
<div class="input"><input id="compare" inputmode="numeric" autocomplete="off" data-max-digits="6" placeholder="예: ${won(annualMan + 500)}"><span class="u">만원</span></div>
<p class="compare-out" id="compareOut" hidden></p>
</div>
</div>
</section>
<p id="live" class="sr-only" aria-live="polite"></p>
</div>
${adSlot()}`;
}

function miniSalaryTable(root, list, current) {
  return `<div class="table-wrap"><table>
<thead><tr><th scope="col">연봉</th><th scope="col">월 세전</th><th scope="col">공제 합계</th><th scope="col">월 실수령액</th></tr></thead>
<tbody>${list
    .map((m) => {
      const r = sal(m);
      const href = SALARY_PAGES.includes(m) ? `${root}salary/${m}/` : null;
      return `<tr${m === current ? ' class="is-current"' : ""}><td>${href && m !== current ? `<a href="${href}">${manLabel(m)}</a>` : manLabel(m)}</td><td class="num">${won(r.gross)}</td><td class="num">${won(r.deductions)}</td><td class="num hl">${won(r.net)}</td></tr>`;
    })
    .join("")}</tbody></table></div>`;
}

const METHOD = `<ol>
<li><strong>월 급여</strong>: 연봉을 12로 나눠요. 퇴직금이 연봉에 포함돼 있으면 13으로 나눠요.</li>
<li><strong>과세 대상</strong>: 식대 같은 비과세 금액을 빼요. 4대보험과 소득세는 이 금액을 기준으로 매겨요.</li>
<li><strong>4대보험</strong>: 국민연금 ${pctOf(R.pension)}(기준소득월액 ${man(R.pensionMin, { bare: true })}~${man(R.pensionMax)} 범위, 천원 미만 절사), 건강보험 ${pctOf(R.health)}, 장기요양보험은 건강보험료의 ${pctOf(R.care)}, 고용보험 ${pctOf(R.employment)}. 모두 10원 미만은 버려요.</li>
<li><strong>소득세</strong>: 국세청 근로소득 간이세액표(소득세법 시행령 별표2, ${R.taxTableRevised} 개정)에서 월급여와 부양가족 수에 맞는 칸을 그대로 찾아요. 8~20세 자녀가 있으면 1명 20,830원, 2명 45,830원, 3명부터 1명당 33,330원을 더 빼요.</li>
<li><strong>지방소득세</strong>: 소득세의 10%.</li>
</ol>`;

const SALARY_FAQ = [
  ["실수령액은 어떻게 계산하나요?", "월 급여(세전)에서 국민연금·건강보험·장기요양보험·고용보험과 소득세·지방소득세를 뺀 금액이에요. 소득세는 근사식이 아니라 국세청 근로소득 간이세액표 원문 값을 그대로 씁니다."],
  ["다른 계산기와 결과가 몇십 원 다른 이유는요?", "국민연금은 기준소득월액의 천원 미만을 버린 뒤 요율을 곱하고, 모든 보험료는 10원 미만을 버립니다. 이 절사 순서를 생략한 계산기와는 몇십 원 차이가 날 수 있어요."],
  ["비과세 20만원은 무엇인가요?", "회사에서 주는 식대는 월 20만원까지 세금과 4대보험을 매기지 않아요. 자가운전보조금(월 20만원), 6세 이하 자녀 보육수당(월 20만원) 같은 항목이 더 있으면 합쳐서 입력하세요."],
  ["부양가족 수에는 누가 들어가나요?", "본인을 포함해 배우자, 연소득 100만원 이하인 부모·자녀·형제자매 등 기본공제 대상자를 셉니다. 맞벌이라면 보통 자녀를 한쪽에만 넣어요."],
  ["원천징수 80%와 120%는 무엇인가요?", "매달 떼는 소득세를 간이세액표의 80%, 100%, 120% 중에서 근로자가 고를 수 있어요. 80%면 월급이 조금 늘지만 연말정산에서 돌려받는 돈이 줄거나 더 낼 수 있어요."],
  ["연말정산을 하면 금액이 달라지나요?", "매달 떼는 소득세는 미리 내는 세금이에요. 실제 세금은 다음 해 2월 연말정산에서 카드 사용액, 보험료, 의료비 등을 반영해 확정되고, 차액은 환급받거나 추가로 냅니다."],
  [`${Y}년에 무엇이 바뀌었나요?`, R.changes],
  ["앞으로 바뀌는 것은요?", R.next],
];

function buildHome() {
  const title = `연봉 실수령액 계산기 ${Y} - 월급 실수령액 원 단위 계산 | ${NAME}`;
  const description = `${Y}년 4대보험 요율과 국세청 근로소득 간이세액표(${R.taxTableRevised} 개정)를 그대로 적용해 연봉·월급 실수령액을 원 단위로 계산해요. 가입 없이, 입력값은 서버로 보내지 않아요.`;
  page({
    path: "",
    nav: "salary",
    title,
    description,
    dataPage: "salary",
    scripts: ["taxtable", "calc", "view", "app"],
    jsonld: [
      { "@context": "https://schema.org", "@type": "WebSite", name: NAME, url: SITE_URL + "/", inLanguage: "ko" },
      appLD("연봉 실수령액 계산기", SITE_URL + "/", description),
      faqLD(SALARY_FAQ),
    ],
    body: (root) => `${salaryCalc(root, 4000, `${Y}년 연봉 실수령액 계산기`)}
<section class="section"><div class="wrap">
<h2>연봉별 실수령액</h2>
<p class="lede">비과세 식대 20만원, 부양가족 1명(본인) 기준이에요. 연봉을 누르면 부양가족별 금액과 공제 내역을 자세히 볼 수 있어요.</p>
${miniSalaryTable(root, [2600, 3000, 3500, 4000, 4500, 5000, 6000, 7000, 8000, 10000])}
<p class="more"><a href="${root}salary-table/">2,000만원부터 2억원까지 전체 연봉표 보기</a></p>
</div></section>
<section class="section"><div class="wrap split">
<div class="prose"><h2>이렇게 계산해요</h2>${METHOD}<p>요율과 출처는 <a href="${root}about/">계산 기준</a>에 모두 적어 두었어요.</p></div>
<div><h2>자주 묻는 질문</h2>${faqBlock(SALARY_FAQ)}</div>
</div></section>`,
  });
}

function buildSalaryPages() {
  SALARY_PAGES.forEach((m, idx) => {
    const r = sal(m);
    const label = manLabel(m);
    const url = `${SITE_URL}/salary/${m}/`;
    const prev = SALARY_PAGES[idx - 1],
      next = SALARY_PAGES[idx + 1];
    const sev = sal(m, { severanceIncluded: true });
    const hourlyWage = Math.floor(r.gross / 209);
    const title = `연봉 ${plain(m)} 실수령액 ${Y} - 월 ${won(r.net)}원 | ${NAME}`;
    const description = `${Y}년 기준 연봉 ${label}의 월 실수령액은 ${won(r.net)}원이에요. 국민연금 ${won(r.pension)}원, 건강보험 ${won(r.health)}원, 소득세 ${won(r.incomeTax)}원 등 공제 내역과 부양가족별 실수령액을 확인하세요.`;

    // 부양가족·자녀별 표
    const famRows = [
      [1, 0, "본인만"],
      [2, 0, "배우자"],
      [3, 1, "배우자, 자녀 1명"],
      [4, 2, "배우자, 자녀 2명"],
    ]
      .map(([f, c, who]) => {
        const x = sal(m, { family: f, children: c });
        return `<tr><td>${f}명 <span class="note">(${who})</span></td><td class="num">${won(x.incomeTax + x.localTax)}</td><td class="num hl">${won(x.net)}</td><td class="num">${V.signed(x.net - r.net)}</td></tr>`;
      })
      .join("");

    // 주변 연봉
    const near = [];
    for (let d = -500; d <= 500; d += 100) if (m + d >= 1500) near.push(m + d);

    const faq = [
      [`연봉 ${label}이면 월급은 얼마인가요?`, `세전 월급은 ${won(r.gross)}원이고, 4대보험과 소득세를 떼면 실수령액은 월 ${won(r.net)}원이에요. 1년이면 약 ${man(r.annualNet)}이에요. (비과세 식대 20만원, 부양가족 1명 기준)`],
      [`연봉 ${label}의 4대보험료는 얼마인가요?`, `매달 국민연금 ${won(r.pension)}원, 건강보험 ${won(r.health)}원, 장기요양보험 ${won(r.care)}원, 고용보험 ${won(r.employment)}원으로 합계 ${won(r.insurance)}원이에요.`],
      [`연봉 ${label}의 소득세는 얼마인가요?`, `부양가족 1명이면 소득세 ${won(r.incomeTax)}원과 지방소득세 ${won(r.localTax)}원을 매달 떼요. 부양가족이 늘거나 8~20세 자녀가 있으면 줄어들어요.`],
      [`퇴직금 포함 연봉 ${label}이면 실수령액은요?`, `퇴직금이 포함된 연봉은 13으로 나누기 때문에 세전 월급이 ${won(sev.gross)}원, 실수령액은 월 ${won(sev.net)}원이에요.`],
      [`연봉 ${label}은 시급으로 얼마인가요?`, `주 40시간 기준 월 209시간으로 나누면 시급 약 ${won(hourlyWage)}원이에요. ${Y}년 최저시급은 ${won(R.minWage)}원이에요.`],
    ];

    page({
      path: `salary/${m}/`,
      nav: "table",
      title,
      description,
      dataPage: "salary",
      dataAttrs: ` data-annual="${m * 10000}"`,
      scripts: ["taxtable", "calc", "view", "app"],
      jsonld: [faqLD(faq), crumbLD([[NAME, SITE_URL + "/"], ["연봉표", SITE_URL + "/salary-table/"], [`연봉 ${label} 실수령액`, url]])],
      body: (root) => `${salaryCalc(root, m, `연봉 ${label} 실수령액 (${Y}년 기준)`)}
<section class="section"><div class="wrap split">
<div class="prose">
<h2>연봉 ${label}, 매달 얼마가 빠지나요</h2>
<p>${Y}년 기준 연봉 ${label}의 세전 월급은 <strong>${won(r.gross)}원</strong>이고, 실제로 받는 돈은 <strong>월 ${won(r.net)}원</strong>이에요. 매달 ${won(r.deductions)}원, 세전 월급의 ${V.percent(r.deductionRate)}가 공제됩니다.</p>
<p>공제액 중 ${won(r.insurance)}원은 4대보험이고 ${won(r.incomeTax + r.localTax)}원은 소득세와 지방소득세예요. 소득세는 연말정산에서 다시 정산되므로 실제로 내는 세금은 공제 항목에 따라 달라져요.</p>
<ul>
<li>연 실수령액: 약 ${man(r.annualNet)}</li>
<li>퇴직금 포함 연봉이라면: 월 ${won(sev.net)}원</li>
<li>시급 환산(월 209시간): 약 ${won(hourlyWage)}원</li>
</ul>
</div>
<div>
<h2>부양가족에 따라 달라지는 금액</h2>
<div class="table-wrap"><table>
<thead><tr><th scope="col">부양가족</th><th scope="col">소득세·지방세</th><th scope="col">월 실수령액</th><th scope="col">본인만일 때와 차이</th></tr></thead>
<tbody>${famRows}</tbody></table></div>
</div>
</div></section>
<section class="section"><div class="wrap">
<h2>연봉 ${label} 전후 비교</h2>
<p class="lede">연봉이 100만원 오를 때 월 실수령액은 얼마나 늘어나는지 확인해 보세요.</p>
${miniSalaryTable(root, near, m)}
<nav class="pager" aria-label="이전·다음 연봉">
${prev ? `<a class="btn" href="${root}salary/${prev}/">연봉 ${manLabel(prev)}</a>` : "<span></span>"}
${next ? `<a class="btn" href="${root}salary/${next}/">연봉 ${manLabel(next)}</a>` : "<span></span>"}
</nav>
</div></section>
<section class="section"><div class="wrap split">
<div><h2>자주 묻는 질문</h2>${faqBlock(faq)}</div>
<div class="prose"><h2>이렇게 계산해요</h2>${METHOD}</div>
</div></section>`,
    });
  });
}

function buildSalaryTable() {
  const title = `${Y} 연봉 실수령액 표 - 2,000만원부터 2억까지 | ${NAME}`;
  const description = `${Y}년 4대보험 요율과 근로소득 간이세액표를 반영한 연봉별 월 실수령액 표예요. 부양가족 수를 바꾸면 표 전체가 다시 계산돼요.`;
  const faq = [
    ["표의 기준은 무엇인가요?", "비과세 식대 월 20만원, 8~20세 자녀 없음, 퇴직금 별도, 원천징수 100% 기준이에요. 부양가족 수는 표 위에서 바꿀 수 있어요."],
    ["연봉 협상 때 어떻게 쓰나요?", "제안받은 연봉과 지금 연봉의 월 실수령액 차이를 보세요. 세전 인상분이 모두 손에 남지는 않아요. 홈 화면의 비교 칸에 두 연봉을 넣으면 차이를 바로 계산해 줘요."],
  ];
  page({
    path: "salary-table/",
    nav: "table",
    title,
    description,
    dataPage: "salary-table",
    scripts: ["taxtable", "calc", "view", "app"],
    jsonld: [faqLD(faq)],
    body: (root) => `<div class="wrap"><section class="section" style="border-top:0">
<h1 class="ask" style="font-size:clamp(28px,4vw,44px)">${Y} 연봉 실수령액 표</h1>
<p class="lede" style="margin-top:14px">비과세 식대 월 20만원 기준이에요. 연봉을 누르면 공제 내역과 부양가족별 금액을 자세히 볼 수 있어요.</p>
<div class="table-tools"><span class="lab">부양가족 (본인 포함)</span>${segment("tableFamily", "부양가족", [["1", "1명"], ["2", "2명"], ["3", "3명"], ["4", "4명"]], "1")}</div>
<div class="table-wrap"><table id="salaryTable">
<thead><tr><th scope="col">연봉</th><th scope="col">월 세전</th><th scope="col">4대보험</th><th scope="col">소득세·지방세</th><th scope="col">월 실수령액</th><th scope="col">연 실수령액</th></tr></thead>
<tbody>${SALARY_PAGES.map((m) => {
      const r = sal(m);
      return `<tr data-annual="${m * 10000}"><td><a href="${root}salary/${m}/">${manLabel(m)}</a></td><td class="num">${won(r.gross)}</td><td class="num">${won(r.insurance)}</td><td class="num">${won(r.incomeTax + r.localTax)}</td><td class="num hl">${won(r.net)}</td><td class="num">${man(r.annualNet)}</td></tr>`;
    }).join("\n")}</tbody></table></div>
</section></div>
<section class="section"><div class="wrap split">
<div><h2>자주 묻는 질문</h2>${faqBlock(faq)}</div>
<div class="prose"><h2>이렇게 계산해요</h2>${METHOD}</div>
</div></section>`,
  });
}

// ── 퇴직금 ───────────────────────────────────────────────
function buildSeverance() {
  const end = TODAY;
  const start = String(+end.slice(0, 4) - 3) + end.slice(4);
  const inp = { start, end, monthlyPay: 3500000, annualBonus: 0, leavePay: 0 };
  const r = C.severance(inp);
  const title = `퇴직금 계산기 ${Y} - 퇴직소득세까지 실수령 퇴직금 계산 | ${NAME}`;
  const description = "입사일, 퇴직일, 월급만 넣으면 법정 퇴직금과 퇴직소득세, 실제로 받는 퇴직금을 바로 계산해요. 1일 평균임금 산정 과정과 근속연수공제까지 보여 줘요.";
  const faq = [
    ["퇴직금은 누가 받을 수 있나요?", "같은 사업장에서 1년(365일) 이상, 4주 평균 주 15시간 이상 일한 근로자라면 정규직·계약직·아르바이트 구분 없이 받을 수 있어요."],
    ["퇴직금은 어떻게 계산하나요?", "퇴직 전 3개월 동안 받은 임금 총액(상여금·연차수당은 연간 금액의 3/12)을 그 기간 일수로 나눠 1일 평균임금을 구하고, 여기에 30일과 재직일수/365를 곱해요."],
    ["퇴직일은 언제로 넣어야 하나요?", "마지막으로 일한 날의 다음 날이에요. 12월 31일까지 근무했다면 퇴직일은 1월 1일이에요."],
    ["퇴직소득세는 얼마나 되나요?", "퇴직금에서 근속연수공제를 빼고 12배로 환산한 뒤 환산급여공제를 적용해 세율을 매기고, 다시 근속연수만큼 나눠요. 오래 일할수록 세금이 크게 줄어요. IRP 계좌로 받으면 퇴직소득세를 바로 내지 않고 연금으로 받을 때 30~40% 감면받을 수 있어요."],
    ["평균임금이 통상임금보다 적으면요?", "근로기준법에 따라 평균임금이 통상임금보다 적으면 통상임금을 평균임금으로 봐요. 이 계산기는 평균임금만 계산하니 휴직 등으로 3개월 임금이 적었다면 회사에 확인하세요."],
  ];
  page({
    path: "severance/",
    nav: "severance",
    title,
    description,
    dataPage: "severance",
    scripts: ["taxtable", "calc", "view", "app"],
    jsonld: [appLD("퇴직금 계산기", SITE_URL + "/severance/", description), faqLD(faq)],
    body: (root) => `<div class="wrap">
<section class="calc" aria-label="퇴직금 계산기">
<div class="calc-intro">
<h1>${Y}년 퇴직금 계산기</h1>
<p class="ask"><label for="monthlyPay">월급</label> <span class="big-field"><input id="monthlyPay" inputmode="numeric" autocomplete="off" data-max-digits="10" value="${won(inp.monthlyPay)}" aria-label="퇴직 전 3개월 월평균 임금 (원)"><span class="unit">원</span></span>
<span class="ask-tail">받다가 그만두면 받는 퇴직금은</span></p>
<div class="fields duo" style="margin-top:32px">
<div class="field"><label for="start">입사일</label><div class="input"><input id="start" type="date" value="${start}"></div></div>
<div class="field"><label for="end">퇴직일</label><div class="input"><input id="end" type="date" value="${end}"></div><p class="hint">마지막 근무일의 다음 날</p></div>
${moneyField("annualBonus", "연간 상여금", 0, "원", "지난 1년 동안 받은 상여금 합계")}
${moneyField("leavePay", "연차수당", 0, "원", "지난 1년 동안 받은 연차수당")}
</div>
</div>
<div class="calc-result"><div class="calc-result-inner">
<div id="stub">${V.renderStubHTML(V.severanceModel(inp, r))}</div>
${actions()}
</div></div>
</section>
<p id="live" class="sr-only" aria-live="polite"></p>
</div>
${adSlot()}
<section class="section"><div class="wrap split">
<div class="prose"><h2>이렇게 계산해요</h2>
<ol>
<li><strong>1일 평균임금</strong> = (3개월 임금 총액 + 연간 상여금 × 3/12 + 연차수당 × 3/12) ÷ 3개월 일수</li>
<li><strong>퇴직금</strong> = 1일 평균임금 × 30일 × 재직일수 ÷ 365</li>
<li><strong>퇴직소득세</strong>: 근속연수공제(5년 이하 연 100만원, 10년 이하 500만원 + 초과 연 200만원 등) 후 12배 환산 → 환산급여공제 → 기본세율 → 근속연수 비율로 다시 나눔</li>
<li><strong>지방소득세</strong>: 퇴직소득세의 10%</li>
</ol>
<p>퇴직금은 퇴직일로부터 14일 안에 지급해야 해요. 늦어지면 고용노동부에 진정할 수 있어요.</p></div>
<div><h2>자주 묻는 질문</h2>${faqBlock(faq)}</div>
</div></section>`,
  });
}

// ── 시급·주휴수당 ────────────────────────────────────────
function buildHourly() {
  const inp = { wage: R.minWage, hoursPerDay: 8, daysPerWeek: 5, deduction: "none" };
  const r = C.hourly(inp);
  const title = `알바 월급 계산기 ${Y} - 최저시급 ${won(R.minWage)}원, 주휴수당 포함 | ${NAME}`;
  const description = `시급과 근무 시간만 넣으면 주휴수당을 포함한 주급·월급, 3.3% 또는 4대보험 공제 후 실수령액을 계산해요. ${Y}년 최저시급 ${won(R.minWage)}원 기준.`;
  const mw = R.minWage;
  const faq = [
    ["주휴수당은 누가 받나요?", "1주 소정근로시간이 15시간 이상이고, 그 주에 정해진 근무일을 모두 출근했다면 받아요. 주 40시간이면 8시간분, 그보다 적으면 근무시간에 비례해요 (주 근무시간 ÷ 40 × 8시간)."],
    [`${Y}년 최저임금 월급은 얼마인가요?`, `시급 ${won(mw)}원, 주 40시간 기준 월 209시간(주휴 포함)으로 ${won(mw * 209)}원이에요. 일급(8시간)은 ${won(mw * 8)}원이에요.`],
    ["3.3%와 4대보험 중 무엇을 골라야 하나요?", "근로계약서를 쓰고 주 15시간 이상 일하면 원칙적으로 4대보험 대상이에요. 3.3%는 사업소득(프리랜서)으로 신고할 때 떼는 세금이고, 5월 종합소득세 신고로 대부분 돌려받을 수 있어요."],
    ["월 환산 시간은 어떻게 계산하나요?", "(주 근무시간 + 주휴시간) × 365일 ÷ 7일 ÷ 12개월을 반올림해요. 주 40시간이면 (40 + 8) × 4.345 ≒ 209시간이에요."],
  ];
  page({
    path: "hourly/",
    nav: "hourly",
    title,
    description,
    dataPage: "hourly",
    scripts: ["taxtable", "calc", "view", "app"],
    jsonld: [appLD("알바 월급·주휴수당 계산기", SITE_URL + "/hourly/", description), faqLD(faq)],
    body: (root) => `<div class="wrap">
<section class="calc" aria-label="알바 월급 계산기">
<div class="calc-intro">
<h1>${Y}년 알바 월급·주휴수당 계산기</h1>
<p class="ask"><label for="wage">시급</label> <span class="big-field"><input id="wage" inputmode="numeric" autocomplete="off" data-max-digits="7" value="${won(inp.wage)}" aria-label="시급 (원)"><span class="unit">원</span></span>으로
<span class="ask-tail">한 달 일하면 받는 돈은</span></p>
<div class="fields duo" style="margin-top:32px">
${numField("hoursPerDay", "하루 근무시간", 8, "시간", 'min="0" max="24" step="0.5"')}
<div class="field"><span class="lab">주 근무일</span>${stepper("days", "주 근무일", 5, 1, 7, "일")}</div>
<div class="field span-2"><span class="lab">공제</span>${segment("ded", "공제 방식", [["none", "공제 없음"], ["freelance", "3.3%"], ["insured", "4대보험"]], "none")}</div>
</div>
</div>
<div class="calc-result"><div class="calc-result-inner">
<div id="stub">${V.renderStubHTML(V.hourlyModel(inp, r))}</div>
${actions()}
</div></div>
</section>
<p id="live" class="sr-only" aria-live="polite"></p>
</div>
${adSlot()}
<section class="section"><div class="wrap split">
<div>
<h2>${Y}년 최저임금 환산표</h2>
<div class="table-wrap"><table>
<thead><tr><th scope="col">기준</th><th scope="col">금액</th></tr></thead>
<tbody>
<tr><td>시급</td><td class="num hl">${won(mw)}원</td></tr>
<tr><td>일급 (8시간)</td><td class="num">${won(mw * 8)}원</td></tr>
<tr><td>주급 (40시간 + 주휴 8시간)</td><td class="num">${won(mw * 48)}원</td></tr>
<tr><td>월급 (209시간)</td><td class="num hl">${won(mw * 209)}원</td></tr>
<tr><td>연봉 환산</td><td class="num">${won(mw * 209 * 12)}원</td></tr>
</tbody></table></div>
<p class="lede" style="margin-top:14px">${R.minWageNotice}. ${Y - 1}년 ${won(R.minWagePrev)}원에서 ${((R.minWage / R.minWagePrev - 1) * 100).toFixed(1)}% 올랐어요.</p>
</div>
<div><h2>자주 묻는 질문</h2>${faqBlock(faq)}</div>
</div></section>`,
  });
}

// ── 대출 이자 ────────────────────────────────────────────
function buildLoan() {
  const inp = { principal: 100000000, rate: 4.5, months: 360, method: "annuity" };
  const r = C.loan(inp);
  const title = `대출 이자 계산기 - 원리금균등·원금균등·만기일시 비교 | ${NAME}`;
  const description = "대출금, 금리, 기간을 넣으면 원리금균등·원금균등·만기일시 상환의 월 상환액과 총 이자를 한 번에 비교하고, 월별 상환 스케줄까지 보여 줘요.";
  const cmp = ["annuity", "equal", "bullet"].map((m) => [m, C.loan(Object.assign({}, inp, { method: m }))]);
  const faq = [
    ["원리금균등과 원금균등은 무엇이 다른가요?", "원리금균등은 매달 같은 금액을 갚아 계획 세우기가 쉬워요. 원금균등은 원금을 똑같이 나눠 갚기 때문에 초반 부담이 크지만 총 이자가 더 적어요."],
    ["만기일시 상환은 언제 쓰나요?", "기간 동안 이자만 내고 만기에 원금을 한 번에 갚아요. 전세자금대출이나 신용대출에서 흔하고, 총 이자는 세 방식 중 가장 많아요."],
    ["계산 결과와 은행 금액이 다른 이유는요?", "은행은 실제 일수(일할 계산), 중도상환수수료, 금리 변동, 거치기간을 반영해요. 이 계산기는 고정금리로 매달 1/12씩 이자를 계산한 예상치예요."],
  ];
  const cmpRows = cmp
    .map(([m, x]) => `<tr${m === inp.method ? ' class="is-current"' : ""}><td>${V.LOAN_METHOD[m]}</td><td class="num">${won(x.firstPayment)}</td><td class="num">${won(x.lastPayment)}</td><td class="num">${won(x.totalInterest)}</td></tr>`)
    .join("");
  page({
    path: "loan/",
    nav: "loan",
    title,
    description,
    dataPage: "loan",
    scripts: ["calc", "view", "app"],
    jsonld: [appLD("대출 이자 계산기", SITE_URL + "/loan/", description), faqLD(faq)],
    body: (root) => `<div class="wrap">
<section class="calc" aria-label="대출 이자 계산기">
<div class="calc-intro">
<h1>대출 이자 계산기</h1>
<p class="ask"><span class="big-field"><input id="principal" inputmode="numeric" autocomplete="off" data-max-digits="7" value="${won(10000)}" aria-label="대출금 (만원)"><span class="unit">만원</span></span>을 빌리면
<span class="ask-tail">매달 갚을 돈은</span></p>
<div class="fields" style="margin-top:32px">
${numField("rate", "금리", 4.5, "% (연)", 'min="0" max="30" step="0.01"')}
<div class="field"><label for="term">기간</label><div style="display:flex;gap:8px"><div class="input" style="flex:1"><input id="term" type="number" inputmode="numeric" min="1" max="600" value="30"></div>${segment("unit", "기간 단위", [["y", "년"], ["m", "개월"]], "y")}</div></div>
<div class="field span-2"><span class="lab">상환 방식</span>${segment("method", "상환 방식", [["annuity", "원리금균등"], ["equal", "원금균등"], ["bullet", "만기일시"]], "annuity")}</div>
</div>
</div>
<div class="calc-result"><div class="calc-result-inner">
<div id="stub">${V.renderStubHTML(V.loanModel(inp, r))}</div>
${actions()}
</div></div>
<div class="calc-options">
<div class="compare" style="margin-top:28px">
<p class="compare-head">상환 방식별 비교</p>
<div class="table-wrap"><table id="loanCompare">
<thead><tr><th scope="col">방식</th><th scope="col">첫 달</th><th scope="col">마지막 달</th><th scope="col">총 이자</th></tr></thead>
<tbody>${cmpRows}</tbody></table></div>
</div>
<details class="schedule" id="schedule"><summary>월별 상환 스케줄 보기</summary>
<div class="table-wrap"><table><thead><tr><th scope="col">회차</th><th scope="col">상환액</th><th scope="col">원금</th><th scope="col">이자</th><th scope="col">남은 원금</th></tr></thead><tbody></tbody></table></div>
</details>
</div>
</section>
<p id="live" class="sr-only" aria-live="polite"></p>
</div>
${adSlot()}
<section class="section"><div class="wrap split">
<div class="prose"><h2>이렇게 계산해요</h2>
<ul>
<li><strong>원리금균등</strong>: 월 상환액 = 원금 × r × (1 + r)ⁿ ÷ ((1 + r)ⁿ − 1), r은 연이율 ÷ 12, n은 개월 수</li>
<li><strong>원금균등</strong>: 매달 원금 ÷ n을 갚고, 이자는 남은 원금 × r</li>
<li><strong>만기일시</strong>: 매달 원금 × r만 내고 마지막 달에 원금 전액</li>
</ul>
<p>매달 이자는 원 단위로 반올림했어요. 마지막 회차에서 남은 원금을 모두 정리해요.</p></div>
<div><h2>자주 묻는 질문</h2>${faqBlock(faq)}</div>
</div></section>`,
  });
}

// ── 예금·적금 ────────────────────────────────────────────
function buildSavings() {
  const inp = { type: "installment", amount: 500000, months: 12, rate: 3.5, compound: false, tax: "normal" };
  const r = C.savings(inp);
  const title = `적금 이자 계산기 - 예금·적금 세후 만기 수령액 | ${NAME}`;
  const description = "월 납입액(예치금), 기간, 금리를 넣으면 단리·월복리 이자와 15.4% 이자소득세를 뺀 세후 만기 수령액을 계산해요. 세금우대·비과세도 비교할 수 있어요.";
  const faq = [
    ["적금 연 5%면 이자를 5% 받나요?", "아니에요. 적금은 매달 넣은 돈이 예치되는 기간이 달라서, 1년 단리 적금의 실제 이자는 원금 합계의 약 절반 수준(연 5%면 약 2.7%)이에요. 예금은 처음부터 전액이 예치돼 표시 금리대로 받아요."],
    ["이자소득세 15.4%는 어떻게 떼나요?", "이자에 소득세 14%와 지방소득세 1.4%가 붙어요. 세금우대 상품은 9.5%(소득세 9% + 농어촌특별세 0.5%), 비과세종합저축·청년도약계좌 같은 상품은 세금이 없어요."],
    ["단리와 월복리 차이는 큰가요?", "기간이 짧고 금리가 낮으면 차이가 작아요. 기간이 길수록 이자에 이자가 붙는 월복리가 유리해져요. 실제 상품이 어느 방식인지 약관을 확인하세요."],
  ];
  page({
    path: "savings/",
    nav: "savings",
    title,
    description,
    dataPage: "savings",
    scripts: ["calc", "view", "app"],
    jsonld: [appLD("예금·적금 이자 계산기", SITE_URL + "/savings/", description), faqLD(faq)],
    body: (root) => `<div class="wrap">
<section class="calc" aria-label="예금·적금 이자 계산기">
<div class="calc-intro">
<h1>예금·적금 이자 계산기</h1>
<p class="ask"><label for="amount" id="amountLabel">월 납입액</label> <span class="big-field"><input id="amount" inputmode="numeric" autocomplete="off" data-max-digits="11" value="${won(inp.amount)}"><span class="unit">원</span></span>
<span class="ask-tail">만기에 받는 돈은</span></p>
<div class="fields duo" style="margin-top:32px">
<div class="field"><span class="lab">상품</span>${segment("stype", "상품 종류", [["installment", "적금"], ["deposit", "예금"]], "installment")}</div>
<div class="field"><span class="lab">이자 방식</span>${segment("comp", "이자 방식", [["0", "단리"], ["1", "월복리"]], "0")}</div>
${numField("months", "기간", 12, "개월", 'min="1" max="600" step="1"')}
${numField("srate", "금리", 3.5, "% (연)", 'min="0" max="30" step="0.01"')}
<div class="field span-2"><span class="lab">과세</span>${segment("tax", "과세 방식", [["normal", "일반 15.4%"], ["preferential", "세금우대 9.5%"], ["exempt", "비과세"]], "normal")}</div>
</div>
</div>
<div class="calc-result"><div class="calc-result-inner">
<div id="stub">${V.renderStubHTML(V.savingsModel(inp, r))}</div>
${actions()}
</div></div>
</section>
<p id="live" class="sr-only" aria-live="polite"></p>
</div>
${adSlot()}
<section class="section"><div class="wrap split">
<div class="prose"><h2>이렇게 계산해요</h2>
<ul>
<li><strong>적금 단리</strong>: 월 납입액 × 연이율 ÷ 12 × n(n + 1) ÷ 2</li>
<li><strong>적금 월복리</strong>: 매달 넣은 돈마다 (1 + 연이율 ÷ 12)<sup>남은 개월</sup> − 1을 곱해 더함</li>
<li><strong>예금 단리</strong>: 예치금 × 연이율 × 개월 ÷ 12</li>
<li><strong>예금 월복리</strong>: 예치금 × ((1 + 연이율 ÷ 12)ⁿ − 1)</li>
<li><strong>세금</strong>: 이자 × 14%(소득세)와 그 10%(지방소득세), 각각 10원 미만 절사</li>
</ul></div>
<div><h2>자주 묻는 질문</h2>${faqBlock(faq)}</div>
</div></section>`,
  });
}

// ── 계산 기준 ────────────────────────────────────────────
function buildAbout() {
  const rows = [
    ["국민연금", `근로자 ${pctOf(R.pension)} (총 ${R.pensionTotal}). 기준소득월액 하한 ${man(R.pensionMin)}, 상한 ${man(R.pensionMax)} (${R.pensionPeriod})`, "국민연금법, 보건복지부 고시"],
    ["건강보험", `근로자 ${pctOf(R.health)} (총 ${R.healthTotal})`, "국민건강보험법 시행령"],
    ["장기요양보험", `건강보험료의 ${pctOf(R.care)} (소득의 ${R.careIncome})`, "노인장기요양보험법 시행령"],
    ["고용보험", `근로자 ${pctOf(R.employment)} (실업급여)`, "고용보험 및 산업재해보상보험의 보험료징수 등에 관한 법률"],
    ["근로소득세", "근로소득 간이세액표 원문 값. 8~20세 자녀 1명 20,830원, 2명 45,830원, 3명 이상 2명 초과 1명당 33,330원 추가 공제", `소득세법 시행령 별표2 (${R.taxTableRevised} 개정)`],
    ["지방소득세", "소득세의 10%", "지방세법"],
    ["최저임금", `시급 ${won(R.minWage)}원, 월 ${won(R.minWage * 209)}원 (209시간)`, R.minWageNotice],
    ["퇴직소득세", "근속연수공제, 환산급여공제, 기본세율 6~45%", "소득세법 제48조, 제55조"],
    ["이자소득세", "15.4% (소득세 14% + 지방소득세 1.4%)", "소득세법 제129조"],
  ];
  page({
    path: "about/",
    nav: "",
    title: `계산 기준과 출처 | ${NAME}`,
    description: `${NAME}가 쓰는 ${Y}년 4대보험 요율, 근로소득 간이세액표, 최저임금, 퇴직소득세 기준과 근거 법령을 정리했어요.`,
    body: (root) => `<div class="wrap"><section class="section" style="border-top:0">
<h1 class="ask" style="font-size:clamp(28px,4vw,44px)">계산 기준과 출처</h1>
<p class="lede" style="margin-top:14px">모든 계산은 아래 기준을 그대로 따라요. 법령이 바뀌면 바로 고치고, 고친 날짜를 바닥글에 적어 둡니다.</p>
<div class="table-wrap"><table>
<caption>${R.effective}부터 적용하는 기준</caption>
<thead><tr><th scope="col">항목</th><th scope="col" style="text-align:left">기준</th><th scope="col" style="text-align:left">근거</th></tr></thead>
<tbody>${rows.map(([a, b, c]) => `<tr><td>${a}</td><td style="text-align:left;white-space:normal">${b}</td><td style="text-align:left;white-space:normal">${c}</td></tr>`).join("")}</tbody>
</table></div>
</section></div>
<section class="section"><div class="wrap split">
<div class="prose">
<h2>끝자리 처리</h2>
<ul>
<li>국민연금은 과세 대상 월급의 천원 미만을 버린 금액(기준소득월액)에 요율을 곱해요.</li>
<li>4대보험료, 소득세, 지방소득세는 모두 10원 미만을 버려요.</li>
<li>월급여 1,000만원 초과분의 소득세는 간이세액표에 적힌 계산식을 그대로 써요.</li>
</ul>
<h2>이 계산기가 반영하지 않는 것</h2>
<ul>
<li>연말정산 결과(카드 사용액, 의료비, 교육비, 기부금 등)</li>
<li>회사별 상여금 지급 방식, 성과급, 연장·야간 수당</li>
<li>건강보험 보수월액 상한(월 1억원대 이상 고소득자)과 두루누리 지원금</li>
</ul>
</div>
<div class="prose">
<h2>원문 확인하기</h2>
<ul>
<li><a href="https://www.law.go.kr/법령/소득세법시행령" target="_blank" rel="noopener">국가법령정보센터: 소득세법 시행령 (별표2 근로소득 간이세액표)</a></li>
<li><a href="https://www.nps.or.kr" target="_blank" rel="noopener">국민연금공단</a></li>
<li><a href="https://www.nhis.or.kr" target="_blank" rel="noopener">국민건강보험공단</a></li>
<li><a href="https://www.minimumwage.go.kr" target="_blank" rel="noopener">최저임금위원회</a></li>
<li><a href="https://www.nts.go.kr" target="_blank" rel="noopener">국세청</a></li>
</ul>
<h2>앞으로 바뀌는 것</h2>
<p>${R.next}</p>
</div>
</div></section>`,
  });
}

function build404() {
  page({
    path: "404/",
    file: "404.html",
    nav: "",
    noindex: true,
    base: BASE_PATH,
    title: `페이지를 찾을 수 없어요 | ${NAME}`,
    description: "요청한 페이지가 없어요.",
    body: () => `<div class="wrap"><section class="section" style="border-top:0;min-height:50vh">
<h1 class="ask" style="font-size:clamp(28px,4vw,44px)">이 주소에는 페이지가 없어요</h1>
<p class="lede" style="margin-top:14px">주소가 바뀌었거나 잘못 입력됐을 수 있어요. 아래 계산기로 이동해 주세요.</p>
<ul class="links">${NAV.map((n) => `<li><a href="${n.href}">${n.label}</a></li>`).join("")}</ul>
</section></div>`,
  });
}

// ── 실행 ─────────────────────────────────────────────────
rmrf(OUT);
copyDir(path.join(SRC, "assets"), path.join(OUT, "assets"));
buildHome();
buildSalaryPages();
buildSalaryTable();
buildSeverance();
buildHourly();
buildLoan();
buildSavings();
buildAbout();
build404();
write(".nojekyll", "");
write("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
write(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap
    .map((u) => `<url><loc>${u}</loc><lastmod>${LASTMOD}</lastmod></url>`)
    .join("\n")}\n</urlset>\n`
);
if (/example\.github\.io/.test(SITE_URL)) console.warn("! SITE_URL이 예시 주소예요. GitHub Actions 배포 시 자동으로 바뀌고, 로컬 미리보기에는 영향이 없어요.");
console.log(`✓ ${sitemap.length}개 페이지를 dist/에 만들었어요 (${SITE_URL}, ${AS_OF} 기준 → ${R.effective} 요율)`);
