import json
import html
from collections import Counter
from datetime import datetime
from pathlib import Path

JSON_FILE = Path("semgrep-report.json")
OUTPUT_HTML = Path("OWASP_Top10_SAST_Report.html")
PROJECT_NAME = "SA-Final-Project-Group15"

# 嚴重度對應（貼近 Fortify 風格）
SEVERITY_MAP = {
    "ERROR": "High",
    "WARNING": "Medium",
    "INFO": "Low",
}
SEVERITY_COLOR = {
    "Critical": "#c9302c",
    "High": "#ec971f",
    "Medium": "#f0c22f",
    "Low": "#c5c946",
}

def extract_owasp(metadata: dict) -> str:
    owasp = metadata.get("owasp", [])
    if isinstance(owasp, list) and owasp:
        return str(owasp[0])
    if isinstance(owasp, str) and owasp:
        return owasp
    return "Other / Unclassified"

def main():
    if not JSON_FILE.exists():
        print(f"找不到 {JSON_FILE}，請先執行 semgrep 掃描指令。")
        return

    data = json.loads(JSON_FILE.read_text(encoding="utf-8"))
    results = data.get("results", [])
    scanned_files = data.get("paths", {}).get("scanned", [])

    sev_counter = Counter({"Critical": 0, "High": 0, "Medium": 0, "Low": 0})
    owasp_counter = Counter()
    owasp_sev_breakdown = {}

    for item in results:
        meta = item.get("extra", {}).get("metadata", {})
        raw_sev = item.get("extra", {}).get("severity", "INFO").upper()
        sev = SEVERITY_MAP.get(raw_sev, "Low")
        owasp_cat = extract_owasp(meta)

        sev_counter[sev] += 1
        owasp_counter[owasp_cat] += 1
        if owasp_cat not in owasp_sev_breakdown:
            owasp_sev_breakdown[owasp_cat] = Counter({"Critical": 0, "High": 0, "Medium": 0, "Low": 0})
        owasp_sev_breakdown[owasp_cat][sev] += 1

    total_issues = len(results)
    scan_time = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    # 產生 OWASP 長條圖資料（純 SVG，免連外網也能正常列印 PDF）
    sorted_owasp = sorted(owasp_counter.items(), key=lambda x: x[0])
    max_count = max([c for _, c in sorted_owasp], default=1)

    bars_html = ""
    for cat, count in sorted_owasp:
        height_pct = (count / max_count) * 100
        short_label = cat.split(":")[0] if ":" in cat else cat[:12]
        bars_html += f"""
        <div class="bar-col">
            <div class="bar-count">{count}</div>
            <div class="bar-track">
                <div class="bar-fill" style="height: {height_pct:.1f}%;"></div>
            </div>
            <div class="bar-label" title="{html.escape(cat)}">{html.escape(short_label)}</div>
        </div>
        """

    if not bars_html:
        bars_html = '<div class="empty-note">本次掃描未發現符合 OWASP Top 10 之弱點（0 Issues）</div>'

    # 產生 Issue Breakdown 表格
    breakdown_rows = ""
    for cat, _ in sorted_owasp:
        c = owasp_sev_breakdown[cat]
        total_cat = sum(c.values())
        breakdown_rows += f"""
        <tr class="cat-header">
            <td colspan="2">{html.escape(cat)}</td>
            <td class="num">{total_cat}</td>
        </tr>
        <tr><td class="sev-cell" style="background:#c9302c;">Critical</td><td>嚴重</td><td class="num">{c['Critical']}</td></tr>
        <tr><td class="sev-cell" style="background:#ec971f;">High</td><td>高風險</td><td class="num">{c['High']}</td></tr>
        <tr><td class="sev-cell" style="background:#f0c22f;color:#222;">Medium</td><td>中風險</td><td class="num">{c['Medium']}</td></tr>
        <tr><td class="sev-cell" style="background:#c5c946;color:#222;">Low</td><td>低風險</td><td class="num">{c['Low']}</td></tr>
        """

    # 產生詳細弱點清單（含程式碼片段）
    details_html = ""
    for idx, item in enumerate(results, start=1):
        extra = item.get("extra", {})
        meta = extra.get("metadata", {})
        raw_sev = extra.get("severity", "INFO").upper()
        sev = SEVERITY_MAP.get(raw_sev, "Low")
        color = SEVERITY_COLOR[sev]
        text_color = "#fff" if sev in ("Critical", "High") else "#222"

        check_id = item.get("check_id", "")
        path = item.get("path", "")
        start_line = item.get("start", {}).get("line", "")
        end_line = item.get("end", {}).get("line", "")
        message = extra.get("message", "")
        code_snippet = extra.get("lines", "").strip()
        owasp_cat = extract_owasp(meta)
        cwe = meta.get("cwe", "")
        if isinstance(cwe, list):
            cwe = ", ".join(str(x) for x in cwe)

        details_html += f"""
        <div class="issue-card">
            <div class="issue-head">
                <span class="issue-title">#{idx} {html.escape(check_id.split('.')[-1])}</span>
                <span class="sev-badge" style="background:{color};color:{text_color};">{sev}</span>
            </div>
            <div class="issue-meta">
                <div><strong>檔案位置：</strong>{html.escape(path)}（第 {start_line}–{end_line} 行）</div>
                <div><strong>OWASP 分類：</strong>{html.escape(owasp_cat)}</div>
                {f'<div><strong>CWE：</strong>{html.escape(str(cwe))}</div>' if cwe else ''}
            </div>
            <div class="issue-desc"><strong>風險說明與建議：</strong><br>{html.escape(message)}</div>
            <pre class="code-box">{html.escape(code_snippet)}</pre>
        </div>
        """

    if not details_html:
        details_html = '<div class="empty-note">恭喜！本次掃描沒有偵測到任何弱點。</div>'

    html_content = f"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="UTF-8">
<title>{PROJECT_NAME} - OWASP Top 10 SAST 檢測報告書</title>
<style>
  body {{ font-family: "Microsoft JhengHei", "Segoe UI", Arial, sans-serif; color: #222; margin: 0; padding: 32px; background: #fff; line-height: 1.5; }}
  h1 {{ font-size: 24px; border-bottom: 3px solid #0077b6; padding-bottom: 8px; margin-bottom: 16px; }}
  h2 {{ font-size: 18px; margin-top: 28px; margin-bottom: 10px; color: #005b8f; }}
  .summary-grid {{ display: grid; grid-template-columns: 1.2fr 1fr; gap: 24px; margin-top: 12px; }}
  .meta-table {{ width: 100%; border-collapse: collapse; font-size: 14px; }}
  .meta-table th, .meta-table td {{ padding: 6px 8px; text-align: left; border-bottom: 1px solid #ddd; }}
  .meta-table th {{ width: 38%; color: #444; }}
  .sev-summary {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }}
  .sev-box {{ padding: 12px 8px; text-align: center; border-radius: 4px; color: #fff; }}
  .sev-box .num {{ font-size: 24px; font-weight: bold; }}
  .chart-box {{ border: 1px solid #ddd; padding: 16px; border-radius: 4px; margin-top: 12px; }}
  .bar-chart {{ display: flex; align-items: flex-end; gap: 16px; height: 180px; padding: 12px 8px 0; border-bottom: 1px solid #888; }}
  .bar-col {{ flex: 1; display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: flex-end; }}
  .bar-track {{ width: 100%; max-width: 48px; height: 130px; display: flex; align-items: flex-end; }}
  .bar-fill {{ width: 100%; background: #ec971f; border-radius: 2px 2px 0 0; }}
  .bar-count {{ font-size: 12px; font-weight: bold; margin-bottom: 4px; }}
  .bar-label {{ font-size: 12px; margin-top: 6px; text-align: center; }}
  .breakdown-table {{ width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 10px; }}
  .breakdown-table th {{ background: #0096c7; color: #fff; padding: 8px; text-align: left; }}
  .breakdown-table td {{ padding: 6px 8px; border-bottom: 1px solid #e0e0e0; }}
  .breakdown-table .cat-header td {{ background: #6c757d; color: #fff; font-weight: bold; }}
  .breakdown-table .sev-cell {{ width: 120px; color: #fff; font-weight: bold; }}
  .num {{ text-align: right; }}
  .issue-card {{ border: 1px solid #ccc; border-radius: 4px; margin-top: 16px; page-break-inside: avoid; }}
  .issue-head {{ display: flex; justify-content: space-between; align-items: center; background: #0096c7; color: #fff; padding: 8px 12px; font-weight: bold; }}
  .sev-badge {{ padding: 2px 10px; border-radius: 3px; font-size: 12px; }}
  .issue-meta {{ padding: 8px 12px; background: #f5f7fa; font-size: 13px; border-bottom: 1px solid #e0e0e0; }}
  .issue-desc {{ padding: 10px 12px; font-size: 13px; }}
  .code-box {{ margin: 0 12px 12px; padding: 10px; background: #f8f9fa; border: 1px solid #ddd; font-family: Consolas, monospace; font-size: 12px; overflow-x: auto; white-space: pre-wrap; }}
  .empty-note {{ padding: 16px; text-align: center; color: #555; background: #f8f9fa; border: 1px dashed #ccc; }}
  @media print {{ body {{ padding: 12px; }} .issue-card {{ break-inside: avoid; }} }}
</style>
</head>
<body>
  <h1>Executive Summary（原始碼安全檢測報告書）</h1>
  <p>本報告使用開源靜態原始碼分析工具 <strong>Semgrep</strong>，套用 <strong>OWASP Top 10（p/owasp-top-ten）</strong> 規則集針對 GitHub 專案進行 SAST 檢測，彙整弱點嚴重等級分佈、風險分類與問題程式碼位置。</p>

  <div class="summary-grid">
    <table class="meta-table">
      <tr><th>專案名稱 (Project Name)</th><td>{PROJECT_NAME}</td></tr>
      <tr><th>檢測工具 (SAST Tool)</th><td>Semgrep Community (p/owasp-top-ten)</td></tr>
      <tr><th>檢測時間 (Scan Date)</th><td>{scan_time}</td></tr>
      <tr><th>已掃描檔案數</th><td>{len(scanned_files)} 個檔案</td></tr>
      <tr><th>總計發現弱點數</th><td><strong>{total_issues} 個</strong></td></tr>
    </table>
    <div>
      <div class="sev-summary">
        <div class="sev-box" style="background:#c9302c;"><div>Critical</div><div class="num">{sev_counter['Critical']}</div></div>
        <div class="sev-box" style="background:#ec971f;"><div>High</div><div class="num">{sev_counter['High']}</div></div>
        <div class="sev-box" style="background:#f0c22f;color:#222;"><div>Medium</div><div class="num">{sev_counter['Medium']}</div></div>
        <div class="sev-box" style="background:#c5c946;color:#222;"><div>Low</div><div class="num">{sev_counter['Low']}</div></div>
      </div>
    </div>
  </div>

  <h2>Issues by OWASP Top 10 Categories</h2>
  <div class="chart-box">
    <div class="bar-chart">{bars_html}</div>
  </div>

  <h2>Issue Breakdown</h2>
  <table class="breakdown-table">
    <thead>
      <tr><th>OWASP 分類 / 嚴重等級</th><th>說明</th><th class="num">Issues</th></tr>
    </thead>
    <tbody>
      {breakdown_rows if breakdown_rows else '<tr><td colspan="3" style="text-align:center;">0 Issues</td></tr>'}
    </tbody>
  </table>

  <h2>Issue Details（詳細弱點與程式碼位置）</h2>
  {details_html}
</body>
</html>
"""
    OUTPUT_HTML.write_text(html_content, encoding="utf-8")
    print(f"報告已產生：{OUTPUT_HTML.resolve()}")

if __name__ == "__main__":
    main()
