# 월급계산소

2026년 연봉 실수령액, 퇴직금, 알바 월급(주휴수당), 대출 이자, 예금·적금 이자 계산기입니다.
서버 없이 동작하는 정적 사이트라 GitHub Pages에 무료로 올릴 수 있습니다.

## 왜 이 주제인가

`viral_retention_monetization_playbook.md`의 기준을 그대로 적용해 골랐습니다.

| 플레이북 기준 | 이 사이트에서 |
| --- | --- |
| AI 요약이 대체 못 하는 "실행·계산형" 수요 (5.1) | 내 숫자를 넣어야 답이 나오는 계산기 |
| 고관여·금전 의사결정 직전 검색, 최상급 CPC (5.2-2) | 연봉 협상, 이직, 퇴사, 대출, 적금 |
| pSEO 매트릭스 (5.3-4) | `연봉 2000`부터 `연봉 2억`까지 101개 페이지, 각 페이지마다 고유한 공제 내역·가족별 표·FAQ |
| 첫 화면이 곧 작동하는 도구, TTV < 3초 (3.2, 4.2-2) | 첫 화면 문장 자체가 입력칸. 버튼 없이 입력하는 즉시 재계산 |
| 공유 가능한 결과물 (1.3, 3.2-4) | 결과를 '급여명세서' 이미지로 저장, 입력값이 담긴 링크 복사·공유 |
| 리스크 제로 마이크로카피 (4.2-6) | "입력한 숫자는 서버로 보내지 않아요" (실제로 보내지 않음) |
| 투자형 리텐션 (2.1) | 마지막 입력값을 브라우저에 저장해 다음 방문 때 그대로 복원 |
| 호혜성 피크 후원 (6.2-1) | 결과를 저장·공유한 직후나 4번째 방문부터 후원 안내 한 줄 |
| 신뢰 (3.1, 4.1-2) | 국세청 간이세액표 원문 646행을 그대로 내장, 출처·끝자리 처리 규칙 공개 |

## 정확도

- **소득세**: 근사식이 아니라 소득세법 시행령 [별표 2] 근로소득 간이세액표(2026. 2. 27. 개정) 원문 PDF에서 646개 구간 × 가족 1~11명 값을 추출해 그대로 씁니다. 8~20세 자녀 공제(1명 20,830원, 2명 45,830원)도 개정분입니다.
- **4대보험**: 국민연금 4.75%(기준소득월액 41만~659만원, 천원 미만 절사), 건강보험 3.595%, 장기요양 13.14%, 고용보험 0.9%. 모두 10원 미만은 버립니다.
- `node test.js`로 44개 항목을 검증합니다. 법령 예시(월 350만원·가족 4명·자녀 2명 → 3,510원)와 공개 계산기 결과(연봉 4,000만원 공제 합계 397,520원)가 일치합니다.

## 배포 (GitHub Pages)

1. GitHub에 새 저장소를 만들고 이 폴더를 올립니다.
   ```bash
   git init && git add . && git commit -m "월급계산소"
   git branch -M main
   git remote add origin https://github.com/<아이디>/<저장소>.git
   git push -u origin main
   ```
2. 저장소의 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 바꿉니다.
3. `main`에 푸시할 때마다 `.github/workflows/pages.yml`이 테스트 → 빌드 → 배포를 합니다. 저장소의 Pages 주소가 canonical, sitemap, 공유 미리보기 주소에 자동으로 들어갑니다.

커스텀 도메인을 쓰면 `site.config.js`의 `siteUrl`에 적고, Pages 설정에서 도메인을 연결하세요.

## 로컬에서 보기

```bash
npm run serve
```

`http://localhost:4173`에서 확인합니다. Node 18 이상, 다른 의존성은 없습니다.

## 설정 (`site.config.js`)

비워 둔 기능은 화면에 나타나지 않습니다.

| 항목 | 용도 |
| --- | --- |
| `donateUrl` | Ko-fi, Buy Me a Coffee, 팬딩 등 후원 링크 |
| `contactEmail`, `sponsorEmail` | 오류 제보, 광고·제휴 문의 (바닥글에 표시) |
| `adsenseClient`, `adsenseSlot` | AdSense 승인 후 결과 아래 광고 한 칸 (높이 확보로 레이아웃 밀림 방지) |
| `googleVerification`, `naverVerification` | Search Console, 네이버 서치어드바이저 소유 확인 |
| `goatcounter` | 쿠키 없는 방문 통계 |

## 구조

```
src/assets/js/taxtable.js  간이세액표 원문 데이터
src/assets/js/calc.js      계산 엔진 (브라우저·Node 공용 순수 함수)
src/assets/js/view.js      결과 → 명세서 모델 → HTML
src/assets/js/app.js       입력 바인딩, URL 상태, 이미지 저장, 공유
src/assets/css/style.css   디자인
build.js                   모든 페이지를 dist/에 생성 (결과를 HTML에 미리 렌더링)
test.js                    계산 검증
tools/make-images.js       공유 미리보기 이미지(og.png)·아이콘 생성
```

## 해마다 할 일

**2027년 1월 1일 전에** `src/assets/js/calc.js`의 `RATES`를 고쳐야 합니다.
국민연금 10%(근로자 5%), 최저시급 10,700원이 예정돼 있고, 건강보험·장기요양·고용보험 요율과 간이세액표 개정 여부는 고시를 확인하세요. 7월에는 국민연금 기준소득월액 상·하한이 바뀝니다. 고친 뒤 `test.js`의 기대값도 같이 바꾸세요.
