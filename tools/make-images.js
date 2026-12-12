// 공유 미리보기(og.png)와 홈 화면 아이콘(icon-180.png)을 사이트 폰트 그대로 만드는 도구
// 사용: node tools/make-images.js  →  브라우저로 http://localhost:4174 열기 → 자동 저장 후 종료
const http = require("http");
const fs = require("fs");
const path = require("path");
const OUT = path.join(__dirname, "..", "src", "assets", "img");
const ALLOWED = new Set(["og.png", "icon-180.png"]);
let saved = 0;
http
  .createServer((req, res) => {
    if (req.method === "GET") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(fs.readFileSync(path.join(__dirname, "images.html")));
    }
    const name = new URL(req.url, "http://x").searchParams.get("name");
    if (req.method !== "POST" || !ALLOWED.has(name)) {
      res.writeHead(400);
      return res.end();
    }
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      fs.writeFileSync(path.join(OUT, name), Buffer.concat(chunks));
      console.log("saved", name);
      res.end("ok");
      if (++saved === ALLOWED.size) setTimeout(() => process.exit(0), 200);
    });
  })
  .listen(4174, () => console.log("http://localhost:4174"));
