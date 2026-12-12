// 사이트 설정 — 배포 전에 필요한 값만 채우세요. 비워 둔 기능은 화면에 나타나지 않습니다.
module.exports = {
  name: "월급계산소",

  // GitHub Actions로 배포하면 SITE_URL 환경변수(저장소의 Pages 주소)가 자동으로 우선 적용됩니다.
  // 커스텀 도메인을 연결했다면 여기에 적으세요. 예: "https://wolgeup.kr"
  siteUrl: "https://example.github.io/paycalc",

  // 후원 링크 — 결과를 공유·저장한 직후나 4번째 방문부터 조용히 한 줄로 보여 줍니다.
  // 예: "https://ko-fi.com/아이디", "https://buymeacoffee.com/아이디", 팬딩·투네이션 페이지
  donateUrl: "",

  // 오류 제보·문의 이메일, 광고·제휴 문의 이메일(비우면 contactEmail을 씀)
  contactEmail: "",
  sponsorEmail: "",

  // Google AdSense — 승인 후 채우면 결과 아래에 광고 한 칸이 생깁니다(레이아웃 밀림 방지용 높이 확보).
  adsenseClient: "", // 예: "ca-pub-1234567890123456"
  adsenseSlot: "", // 예: "1234567890"

  // 검색엔진 소유 확인 (Google Search Console, 네이버 서치어드바이저)
  googleVerification: "",
  naverVerification: "",

  // 쿠키 없는 방문 통계 GoatCounter 코드 (https://코드.goatcounter.com)
  goatcounter: "",
};
