# SA-Final-Project-Group15
系統分析期末專題-第15組


# 國立臺北護理健康大學智慧校園與課務整合平台
> **系統分析與設計（SA）期末專題 — 第 15 組**

本專案為專為國立臺北護理健康大學（NTUNHS）設計之全端智慧校園與課務管理系統，採用前後端分離與三層式軟體架構（展示層、應用邏輯層、資料持久層），支援北護全校 12 個系所與各學制（四技、二技、碩士班、博士班等）課表解析、學生端預選排課、視覺化課程評價與獨立教務處後台管理。

---

## 一、 系統目錄架構

```text
SA-Final-Project-Group15/
├── backend/                     # 【後端系統層】Python Flask + SQLite
│   ├── main.py                  # RESTful API 路由、北護課表代碼解碼引擎、前後台頁面分發
│   ├── ntunhs_courses.db        # SQLite 關聯式資料庫（儲存全校課程與學生修課評價）
│   └── requirements.txt         # Python 相依套件清單（flask, openpyxl, xlrd）
│
└── frontend/                    # 【前端展示層】Tailwind CSS + Vanilla JS
    ├── index.html               # 學生／教師端前台（個人首頁、課程檢索、預選課表、修課評價）
    └── admin.html               # 教務處課務管理後台（全校數據統計、Excel 批次匯入、課程維護）
