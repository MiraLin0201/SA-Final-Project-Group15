import io
import os
import json
import sqlite3
import time
from datetime import datetime
from urllib.parse import unquote
import xlrd
import openpyxl
from flask import Flask, request, jsonify, send_from_directory

app = Flask(__name__, static_folder="../frontend", static_url_path="/static")
DB_PATH = "ntunhs_courses.db"

# 3小時修改/刪除時效限制（秒）
EDIT_WINDOW_SECONDS = 3 * 60 * 60

# 不良／不雅字眼過濾詞庫（可依需求隨時擴充）
BANNED_WORDS = [
    "幹你", "幹您", "操你", "靠北", "靠杯", "媽的", "他媽", "智障", "白痴", "白癡",
    "腦殘", "低能", "去死", "垃圾老師", "廢物", "神經病", "混蛋", "王八蛋", "畜生",
    "妓女", "破麻", "婊子", "賤人", "fuck", "shit", "bitch", "asshole", "idiot",
    "你媽", "肏你媽", "你他媽", "🖕", "💩", "幹你娘"
]


def contains_profanity(text: str) -> bool:
    if not text:
        return False
    normalized = text.lower().replace(" ", "")
    return any(bad in normalized for bad in BANNED_WORDS)


def init_db():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS courses (
            id TEXT PRIMARY KEY,
            semester TEXT,
            code TEXT,
            title TEXT,
            subtitle TEXT,
            department TEXT,
            instructor TEXT,
            credits REAL,
            type TEXT,
            language TEXT,
            schedule_json TEXT,
            location TEXT,
            capacity INTEGER,
            enrolled INTEGER,
            status TEXT,
            summary TEXT,
            syllabus_json TEXT,
            grading_json TEXT
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS reviews (
            id TEXT PRIMARY KEY,
            course_id TEXT,
            dept TEXT,
            semester TEXT,
            author TEXT,
            author_token TEXT,
            rating REAL,
            workload INTEGER,
            sweetness INTEGER,
            clarity INTEGER,
            comment TEXT,
            tags_json TEXT,
            created_at TEXT,
            created_ts REAL
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS review_reports (
            id TEXT PRIMARY KEY,
            review_id TEXT NOT NULL,
            course_id TEXT NOT NULL,
            reporter_id TEXT,
            reason TEXT NOT NULL,
            status TEXT DEFAULT 'pending',
            created_at TEXT
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS users (
            account_id TEXT PRIMARY KEY,
            password TEXT NOT NULL,
            name TEXT NOT NULL,
            department TEXT,
            role TEXT NOT NULL,
            phone TEXT,
            backup_email TEXT,
            is_active INTEGER DEFAULT 1
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS enrollments (
            account_id TEXT NOT NULL,
            course_id TEXT NOT NULL,
            created_at TEXT,
            PRIMARY KEY (account_id, course_id)
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS favorites (
            account_id TEXT NOT NULL,
            course_id TEXT NOT NULL,
            created_at TEXT,
            PRIMARY KEY (account_id, course_id)
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS iclass_items (
            id TEXT PRIMARY KEY,
            course_id TEXT NOT NULL,
            kind TEXT NOT NULL,
            title TEXT NOT NULL,
            content TEXT,
            due_date TEXT,
            weight INTEGER DEFAULT 0,
            is_pinned INTEGER DEFAULT 0,
            submissions_json TEXT,
            created_at TEXT
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS grades (
            id TEXT PRIMARY KEY,
            account_id TEXT NOT NULL,
            semester TEXT NOT NULL,
            code TEXT NOT NULL,
            title TEXT NOT NULL,
            type TEXT,
            credits REAL,
            score REAL NOT NULL
        )
    ''')

    # 舊資料庫無痛自動補齊新欄位（若已存在則略過）
    existing_course_cols = [row[1] for row in c.execute("PRAGMA table_info(courses)").fetchall()]
    if "syllabus_json" not in existing_course_cols:
        c.execute("ALTER TABLE courses ADD COLUMN syllabus_json TEXT")
    if "grading_json" not in existing_course_cols:
        c.execute("ALTER TABLE courses ADD COLUMN grading_json TEXT")

    existing_review_cols = [row[1] for row in c.execute("PRAGMA table_info(reviews)").fetchall()]
    if "author_token" not in existing_review_cols:
        c.execute("ALTER TABLE reviews ADD COLUMN author_token TEXT")
    if "created_ts" not in existing_review_cols:
        c.execute("ALTER TABLE reviews ADD COLUMN created_ts REAL")

    # 寫入系統預設測試帳號（若已存在則保留後台既有的姓名與系級設定）
    default_users = [
        ('admin01', '123456', '王教務管理員', '教務處課務組', 'admin', '02-28227101 #2310', 'admin@ntunhs.edu.tw', 1),
        ('prof01', '123456', '林淑芬 教授', '護理系', 'teacher', '02-28227101 #3105', 'sflin@ntunhs.edu.tw', 1),
        ('11214001', '123456', '陳怡君', '護理系 三年級', 'student', '0912-345-678', '11214001@ntunhs.edu.tw', 1),
        ('132214206', '123456', '小翰', '健康事業管理系 4年級', 'student', '', '132214206@ntunhs.edu.tw', 1),
        ('132214222', '123456', '廷翰 碩士生', '資訊管理系', 'student', '', '132214222@ntunhs.edu.tw', 1),
        ('132214233', '123456', '毅', '運動保健系 3年級', 'student', '', '132214233@ntunhs.edu.tw', 1),
        ('132214236', '123456', '阿道', '資訊管理系', 'student', '', '132214236@ntunhs.edu.tw', 1),
    ]
    for u in default_users:
        c.execute('''
            INSERT OR IGNORE INTO users
            (account_id, password, name, department, role, phone, backup_email, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ''', u)

    # 預先寫入全體組員測試學生帳號的專屬歷年成績單（不會刪除或覆蓋任何現有帳號）
    default_grades = [
        # 1. 陳怡君 (11214001) - 護理系
        ('g_11214001_1', '11214001', '114-1', 'NUR-101', '基礎護理學', '專業必修', 3, 85),
        ('g_11214001_2', '11214001', '114-1', 'PHA-201', '臨床藥理學', '專業必修', 3, 54),
        ('g_11214001_3', '11214001', '114-2', 'GEN-118', '醫療人文與倫理', '通識', 2, 91),
        ('g_11214001_4', '11214001', '114-2', 'BIO-204', '病理生理學', '專業必修', 3, 52),

        # 2. 小翰 (132214206) - 健康事業管理系
        ('g_132214206_1', '132214206', '114-1', 'HCM-101', '健康事業管理概論', '專業必修', 3, 84),
        ('g_132214206_2', '132214206', '114-2', 'HCM-204', '醫療品質管理', '專業必修', 3, 57),
        ('g_132214206_3', '132214206', '114-2', 'GEN-110', '健康經濟學導論', '通識', 2, 88),

        # 3. 廷翰 碩士生 (132214222) - 資訊管理系（全科及格對照組）
        ('g_132214222_1', '132214222', '114-1', 'MIS-501', '高等系統分析與設計', '專業必修', 3, 92),
        ('g_132214222_2', '132214222', '114-2', 'MIS-508', '健康大數據探勘專題', '專業選修', 3, 90),

        # 4. 毅 (132214233) - 運動保健系
        ('g_132214233_1', '132214233', '114-1', 'ESH-101', '運動保健學概論', '專業必修', 3, 86),
        ('g_132214233_2', '132214233', '114-2', 'ESH-203', '運動生理學', '專業必修', 3, 56),
        ('g_132214233_3', '132214233', '114-2', 'GEN-112', '健康生活與壓力調適', '通識', 2, 90),

        # 5. 阿道 (132214236) - 資訊管理系（資料庫系統被當 55 分）
        ('g_132214236_1', '132214236', '114-1', 'MIS-101', '計算機概論', '專業必修', 3, 82),
        ('g_132214236_2', '132214236', '114-1', 'MIS-202', '程式設計', '專業必修', 3, 78),
        ('g_132214236_3', '132214236', '114-2', 'MIS-205', '資料庫系統', '專業必修', 3, 55),
        ('g_132214236_4', '132214236', '114-2', 'GEN-105', '資訊倫理與法規', '通識', 2, 89),
    ]
    for g in default_grades:
        c.execute('''
            INSERT OR IGNORE INTO grades
            (id, account_id, semester, code, title, type, credits, score)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ''', g)

    conn.commit()
    conn.close()


init_db()

# 北護全校系所前兩碼對照表
PREFIX_DEPT_MAP = {
    "11": "護理系",
    "13": "高齡健康照護系",
    "1C": "護理助產及婦女健康系",
    "1D": "醫護教育暨數位學習系",
    "20": "健康科技學院",
    "21": "健康事業管理系",
    "22": "資訊管理系",
    "23": "休閒產業與健康促進系",
    "24": "長期照護系",
    "25": "語言治療與聽力學系",
    "26": "國際健康科技碩士學位學程",
    "30": "人類發展與健康學院",
    "31": "嬰幼兒保育系",
    "32": "運動保健系",
    "33": "生死與健康心理諮商系",
    "41": "人類發展與健康學院學程",
    "42": "健康科技學院學程",
    "43": "健康大數據學程"
}

# 第 4 碼：學制代碼對照表
PROGRAM_MAP = {
    "1": "二專",
    "2": "二技",
    "3": "二技進修部",
    "4": "四技",
    "5": "學士後",
    "6": "碩士班",
    "7": "博士班",
    "8": "學士後",
    "9": "學士後系"
}


def map_department(dept_code: str, course_type: str) -> str:
    if "通識" in course_type:
        return "通識教育中心"
    code_str = str(dept_code).strip()
    if len(code_str) >= 2:
        prefix = code_str[:2]
        dept_name = PREFIX_DEPT_MAP.get(prefix, f"其他單位({prefix})")

        if len(code_str) >= 4:
            div_code = code_str[2]
            prog_code = code_str[3]

            if div_code == "4" and prog_code == "6":
                prog = "碩士在職專班"
            elif div_code == "8":
                prog = f"國際生{PROGRAM_MAP.get(prog_code, '學程')}"
            elif div_code == "3":
                prog = "二技進修部"
            else:
                prog = PROGRAM_MAP.get(prog_code, "")
        else:
            prog = ""

        return f"{dept_name} ({prog})" if prog else dept_name
    return "全校性課程"


def format_semester(raw_sem: str) -> str:
    s = str(raw_sem).strip()
    if s.endswith(".0"):
        s = s[:-2]
    if len(s) == 4 and s.isdigit():
        return f"{s[:3]}-{s[3]}"
    return s


def read_excel_rows(filename: str, content: bytes):
    rows = []
    if filename.lower().endswith(".xls"):
        wb = xlrd.open_workbook(file_contents=content)
        sheet = wb.sheet_by_index(0)
        for r in range(sheet.nrows):
            rows.append([sheet.cell_value(r, c) for c in range(sheet.ncols)])
    else:
        wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True)
        sheet = wb.active
        for r in sheet.iter_rows(values_only=True):
            rows.append(list(r))
    return rows


def serialize_review(rev) -> dict:
    return {
        "id": rev["id"],
        "dept": rev["dept"] or "全校學生",
        "semester": rev["semester"] or "115-2",
        "author": rev["author"] or "匿名同學",
        "authorToken": rev["author_token"] or "",
        "rating": rev["rating"],
        "workload": rev["workload"],
        "sweetness": rev["sweetness"],  # 評分友善度
        "clarity": rev["clarity"] or 5,
        "comment": rev["comment"],
        "tags": json.loads(rev["tags_json"] or "[]"),
        "date": rev["created_at"],
        "createdTs": rev["created_ts"] or 0
    }


def serialize_user(u) -> dict:
    return {
        "accountId": u["account_id"],
        "name": u["name"],
        "department": u["department"] or "",
        "role": u["role"],
        "phone": u["phone"] or "",
        "backupEmail": u["backup_email"] or "",
        "isActive": bool(u["is_active"])
    }


def get_default_grading(course_type: str, title: str) -> list:
    t = f"{course_type} {title}"
    if any(k in t for k in ["實習", "實驗", "實作", "專題", "臨床"]):
        return [
            {"item": "實作／臨床表現", "percentage": 40, "note": "依實務操作與出席狀況評量（系統參考範本）"},
            {"item": "期中報告／測驗", "percentage": 25, "note": "階段性成果檢核（系統參考範本）"},
            {"item": "期末專案／總結評量", "percentage": 35, "note": "期末綜合報告或技能考核（系統參考範本）"}
        ]
    if "通識" in t:
        return [
            {"item": "課堂參與與出席", "percentage": 30, "note": "含討論發言與隨堂回饋（系統參考範本）"},
            {"item": "期中作業／心得", "percentage": 30, "note": "指定閱讀或主題報告（系統參考範本）"},
            {"item": "期末分組報告", "percentage": 40, "note": "期末口頭或書面專題（系統參考範本）"}
        ]
    return [
        {"item": "平時成績與出席", "percentage": 20, "note": "課堂參與、小考與作業（系統參考範本）"},
        {"item": "期中評量", "percentage": 35, "note": "期中筆試或專題報告（系統參考範本）"},
        {"item": "期末評量", "percentage": 45, "note": "期末考或總結性報告（系統參考範本）"}
    ]


def is_teacher_course_owner(req_role: str, req_name: str, instructor_text: str) -> bool:
    if req_role != "teacher":
        return True
    clean_teacher = req_name
    for title_suffix in ("特聘教授", "講座教授", "副教授", "助理教授", "教授", "講師", "老師"):
        clean_teacher = clean_teacher.replace(title_suffix, "")
    clean_teacher = clean_teacher.strip()
    return bool(clean_teacher and clean_teacher in str(instructor_text or ""))


# ==================== 課程與教學計畫 API ====================

@app.route("/api/courses", methods=["GET"])
def get_courses():
    semester = request.args.get("semester")
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    if semester and semester != "ALL":
        c.execute("SELECT * FROM courses WHERE semester = ?", (semester,))
    else:
        c.execute("SELECT * FROM courses")
    rows = c.fetchall()

    rev_rows = c.execute("SELECT * FROM reviews ORDER BY created_ts DESC, created_at DESC").fetchall()
    conn.close()

    reviews_by_course = {}
    for rev in rev_rows:
        cid = rev["course_id"]
        reviews_by_course.setdefault(cid, []).append(serialize_review(rev))

    result = []
    for r in rows:
        item = dict(r)
        # 通識的開課單位與課號對應的系所、學制分開保留。
        code = str(item.get("code") or "").strip()
        item["targetDepartment"] = item["department"]
        if (item["department"] == "通識教育中心" or "通識" in (item["type"] or "")) and len(code) == 14 and code[:2] in PREFIX_DEPT_MAP:
            item["targetDepartment"] = map_department(code[:4], "")
        item["schedule"] = json.loads(item.pop("schedule_json") or "[]")
        syllabus_data = json.loads(item.pop("syllabus_json") or "{}")
        grading_data = json.loads(item.pop("grading_json") or "[]")

        is_default_grading = False
        if not grading_data:
            grading_data = get_default_grading(item.get("type", ""), item.get("title", ""))
            is_default_grading = True

        item["image"] = "https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=900&q=80"
        item["isDemoSyllabus"] = False
        item["isDefaultGrading"] = is_default_grading
        item["objectives"] = syllabus_data.get("objectives", [])
        item["textbooks"] = syllabus_data.get("textbooks", [])
        item["weeklyPlan"] = syllabus_data.get("weeklyPlan", [])
        item["grading"] = grading_data
        item["reviews"] = reviews_by_course.get(item["id"], [])
        result.append(item)
    return jsonify(result)


@app.route("/api/courses", methods=["POST"])
def create_course():
    data = request.get_json(silent=True) or {}
    semester = str(data.get("semester", "115-2")).strip()
    code = str(data.get("code", "")).strip()
    title = str(data.get("title", "")).strip()
    if not code or not title:
        return jsonify({"detail": "請填寫科目代碼與課程名稱"}), 400

    course_id = f"{semester.replace('-', '')}_{code}"
    syllabus_json = json.dumps({
        "objectives": data.get("objectives", []),
        "textbooks": data.get("textbooks", []),
        "weeklyPlan": data.get("weeklyPlan", [])
    }, ensure_ascii=False)
    grading_json = json.dumps(data.get("grading", []), ensure_ascii=False)
    schedule_json = json.dumps(data.get("schedule", []), ensure_ascii=False)

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('''
        INSERT OR REPLACE INTO courses
        (id, semester, code, title, subtitle, department, instructor, credits, type, language, schedule_json, location, capacity, enrolled, status, summary, syllabus_json, grading_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', (
        course_id,
        semester,
        code,
        title,
        str(data.get("subtitle", "")).strip(),
        str(data.get("department", "全校性課程")).strip(),
        str(data.get("instructor", "教師未定")).strip(),
        float(data.get("credits", 2)),
        str(data.get("type", "專業選修")).strip(),
        str(data.get("language", "中文授課")).strip(),
        schedule_json,
        str(data.get("location", "教室未定")).strip(),
        int(data.get("capacity", 60)),
        int(data.get("enrolled", 0)),
        str(data.get("status", "active")).strip(),
        str(data.get("summary", "尚無課程中文摘要。")).strip(),
        syllabus_json,
        grading_json
    ))
    conn.commit()
    conn.close()
    return jsonify({"status": "created", "id": course_id}), 201


@app.route("/api/courses/<course_id>", methods=["PUT"])
def update_course(course_id):
    data = request.get_json(silent=True) or {}

    if "grading" in data and isinstance(data["grading"], list) and len(data["grading"]) > 0:
        total_pct = sum(float(item.get("percentage", 0)) for item in data["grading"])
        if abs(total_pct - 100.0) > 0.01:
            return jsonify({"detail": f"計分比例合計目前為 {total_pct}%，必須等於 100% 才能儲存"}), 400

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    row = c.execute("SELECT * FROM courses WHERE id = ?", (course_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({"detail": "找不到該筆課程"}), 404

    req_role = str(request.headers.get("X-User-Role", "")).strip()
    req_name = unquote(str(request.headers.get("X-User-Name", ""))).strip()
    if not is_teacher_course_owner(req_role, req_name, row["instructor"]):
        conn.close()
        return jsonify({"detail": "權限不足：您只能編輯自己開授的課程"}), 403

    existing_syllabus = json.loads(row["syllabus_json"] or "{}")
    new_syllabus = {
        "objectives": data.get("objectives", existing_syllabus.get("objectives", [])),
        "textbooks": data.get("textbooks", existing_syllabus.get("textbooks", [])),
        "weeklyPlan": data.get("weeklyPlan", existing_syllabus.get("weeklyPlan", []))
    }
    new_grading = data.get("grading", json.loads(row["grading_json"] or "[]"))
    new_schedule = data.get("schedule", json.loads(row["schedule_json"] or "[]"))

    c.execute('''
        UPDATE courses SET
            title = ?,
            subtitle = ?,
            department = ?,
            instructor = ?,
            credits = ?,
            type = ?,
            language = ?,
            schedule_json = ?,
            location = ?,
            capacity = ?,
            enrolled = ?,
            status = ?,
            summary = ?,
            syllabus_json = ?,
            grading_json = ?
        WHERE id = ?
    ''', (
        data.get("title", row["title"]),
        data.get("subtitle", row["subtitle"]),
        data.get("department", row["department"]),
        data.get("instructor", row["instructor"]),
        float(data.get("credits", row["credits"])),
        data.get("type", row["type"]),
        data.get("language", row["language"]),
        json.dumps(new_schedule, ensure_ascii=False),
        data.get("location", row["location"]),
        int(data.get("capacity", row["capacity"])),
        int(data.get("enrolled", row["enrolled"])),
        data.get("status", row["status"]),
        data.get("summary", row["summary"]),
        json.dumps(new_syllabus, ensure_ascii=False),
        json.dumps(new_grading, ensure_ascii=False),
        course_id
    ))
    conn.commit()
    conn.close()
    return jsonify({"status": "updated", "id": course_id})


@app.route("/api/courses/import", methods=["POST"])
def import_ntunhs_excel():
    if "file" not in request.files:
        return jsonify({"detail": "請選擇要上傳的檔案"}), 400
    file = request.files["file"]
    if not file.filename.lower().endswith((".xls", ".xlsx")):
        return jsonify({"detail": "僅支援 .xls 或 .xlsx 檔案"}), 400

    content = file.read()
    try:
        all_rows = read_excel_rows(file.filename, content)
        header_idx = 0
        headers = []
        for idx, row in enumerate(all_rows[:12]):
            row_strs = [str(v).strip() for v in row]
            if "科目代碼(新碼全碼)" in row_strs or ("科目代碼" in " ".join(row_strs) and "科目中文名稱" in " ".join(row_strs)):
                header_idx = idx
                headers = row_strs
                break

        if not headers:
            raise ValueError("找不到「科目代碼」與「科目中文名稱」標題列")
    except Exception as e:
        return jsonify({"detail": f"Excel 解析失敗: {str(e)}"}), 400

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    inserted, updated, failed = 0, 0, 0
    errors = []

    for idx in range(header_idx + 1, len(all_rows)):
        row_vals = all_rows[idx]
        r = {headers[i]: (row_vals[i] if i < len(row_vals) else "") for i in range(len(headers))}
        try:
            raw_sem = str(r.get("學期", "")).strip()
            if raw_sem.endswith(".0"):
                raw_sem = raw_sem[:-2]
            code = str(r.get("科目代碼(新碼全碼)", "")).strip()
            if code.endswith(".0"):
                code = code[:-2]
            title = str(r.get("科目中文名稱", "")).strip()

            if not raw_sem or not code or not title or code in ("None", "nan"):
                continue

            semester = format_semester(raw_sem)
            course_id = f"{raw_sem}_{code}"
            subtitle = str(r.get("科目英文名稱", "") or "").strip()
            teacher = str(r.get("授課教師姓名", "") or "").strip() or "教師未定"
            location = str(r.get("上課地點", "") or "").strip() or "教室未定"
            course_type = str(r.get("課別名稱", "專業選修") or "專業選修").strip()
            dept_code = str(r.get("系所代碼", "") or "").strip()
            if dept_code.endswith(".0"):
                dept_code = dept_code[:-2]
            dept = map_department(dept_code, course_type)
            summary = str(r.get("課程中文摘要", "") or "").strip() or "尚無課程中文摘要。"

            credits_raw = r.get("學分數", 0)
            credits = float(credits_raw) if credits_raw not in ("", None) else 0.0

            enrolled_raw = r.get("上課人數", 0)
            enrolled = int(float(enrolled_raw)) if enrolled_raw not in ("", None) else 0

            day_raw = r.get("上課星期", "")
            periods_str = str(r.get("上課節次", "") or "").strip()
            schedule = []
            if day_raw not in ("", None) and periods_str:
                day = int(float(day_raw))
                periods = [int(float(p.strip())) for p in periods_str.split(",") if p.strip().replace(".", "").isdigit()]
                if periods:
                    schedule.append({"day": day, "periods": periods})

            note_str = str(r.get("課表備註", "") or "")
            language = "全英語 EMI" if ("英語" in note_str or "EMI" in note_str) else "中文授課"

            c.execute("SELECT syllabus_json, grading_json FROM courses WHERE id = ?", (course_id,))
            exists = c.fetchone()
            keep_syllabus = exists[0] if exists else None
            keep_grading = exists[1] if exists else None

            c.execute('''
                INSERT OR REPLACE INTO courses 
                (id, semester, code, title, subtitle, department, instructor, credits, type, language, schedule_json, location, capacity, enrolled, status, summary, syllabus_json, grading_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ''', (
                course_id, semester, code, title, subtitle, dept, teacher, credits,
                course_type, language, json.dumps(schedule, ensure_ascii=False),
                location, 60, enrolled, "active", summary, keep_syllabus, keep_grading
            ))

            if exists:
                updated += 1
            else:
                inserted += 1

        except Exception as e:
            failed += 1
            errors.append({"row": idx + 1, "reason": str(e)})

    conn.commit()
    conn.close()

    return jsonify({
        "total": inserted + updated + failed,
        "inserted": inserted,
        "updated": updated,
        "failed": failed,
        "errors": errors[:20]
    })


@app.route("/api/courses/<course_id>", methods=["DELETE"])
def delete_course(course_id):
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    row = c.execute("SELECT instructor FROM courses WHERE id = ?", (course_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({"detail": "找不到該筆課程"}), 404

    req_role = str(request.headers.get("X-User-Role", "")).strip()
    req_name = unquote(str(request.headers.get("X-User-Name", ""))).strip()
    if not is_teacher_course_owner(req_role, req_name, row["instructor"]):
        conn.close()
        return jsonify({"detail": "權限不足：您只能刪除自己開授的課程"}), 403

    c.execute("DELETE FROM courses WHERE id = ?", (course_id,))
    c.execute("DELETE FROM enrollments WHERE course_id = ?", (course_id,))
    c.execute("DELETE FROM iclass_items WHERE course_id = ?", (course_id,))
    conn.commit()
    conn.close()
    return jsonify({"status": "deleted", "id": course_id})


# ==================== 課程評價、留言過濾與檢舉審核 API ====================

@app.route("/api/courses/<course_id>/reviews", methods=["POST"])
def add_course_review(course_id):
    data = request.get_json(silent=True) or {}
    comment = str(data.get("comment", "")).strip()
    is_anonymous = bool(data.get("isAnonymous", True))
    raw_author = str(data.get("author", "匿名同學")).strip() or "匿名同學"
    author = "匿名同學" if is_anonymous else raw_author
    tags = data.get("tags", [])

    if not comment:
        return jsonify({"detail": "請填寫修課心得內容"}), 400

    if contains_profanity(comment) or contains_profanity(author) or any(contains_profanity(str(t)) for t in tags):
        return jsonify({"detail": "留言或暱稱包含不當／不雅字眼，系統已自動攔截，請修正後再送出。"}), 400

    now_ts = time.time()
    review_id = f"rev_{int(now_ts * 1000)}"
    dept = str(data.get("dept", "全校學生")).strip() or "全校學生"
    semester = str(data.get("semester", "115-2")).strip() or "115-2"
    author_token = str(data.get("authorToken", "")).strip()
    rating = float(data.get("rating", 5.0))
    workload = int(data.get("workload", 3))
    sweetness = int(data.get("sweetness", 4))
    clarity = int(data.get("clarity", 5))
    created_at = datetime.now().strftime("%Y-%m-%d %H:%M")

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('''
        INSERT INTO reviews (id, course_id, dept, semester, author, author_token, rating, workload, sweetness, clarity, comment, tags_json, created_at, created_ts)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', (
        review_id, course_id, dept, semester, author, author_token, rating, workload, sweetness, clarity,
        comment, json.dumps(tags, ensure_ascii=False), created_at, now_ts
    ))
    conn.commit()
    conn.close()

    return jsonify({
        "id": review_id,
        "dept": dept,
        "semester": semester,
        "author": author,
        "authorToken": author_token,
        "rating": rating,
        "workload": workload,
        "sweetness": sweetness,
        "clarity": clarity,
        "comment": comment,
        "tags": tags,
        "date": created_at,
        "createdTs": now_ts
    }), 201


@app.route("/api/courses/<course_id>/reviews/<review_id>", methods=["PUT"])
def edit_course_review(course_id, review_id):
    data = request.get_json(silent=True) or {}
    comment = str(data.get("comment", "")).strip()
    author_token = str(data.get("authorToken", "")).strip()
    tags = data.get("tags", [])

    if not comment:
        return jsonify({"detail": "請填寫修課心得內容"}), 400

    if contains_profanity(comment) or any(contains_profanity(str(t)) for t in tags):
        return jsonify({"detail": "修改內容包含不當／不雅字眼，系統已自動攔截。"}), 400

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    rev = c.execute("SELECT * FROM reviews WHERE id = ? AND course_id = ?", (review_id, course_id)).fetchone()
    if not rev:
        conn.close()
        return jsonify({"detail": "找不到該則評價"}), 404

    if not author_token or rev["author_token"] != author_token:
        conn.close()
        return jsonify({"detail": "無權限編輯他人的評價"}), 403

    created_ts = float(rev["created_ts"] or 0)
    if created_ts <= 0 or (time.time() - created_ts) > EDIT_WINDOW_SECONDS:
        conn.close()
        return jsonify({"detail": "已超過發表後 3 小時編輯時限，無法再修改此評價。"}), 403

    rating = float(data.get("rating", rev["rating"]))
    workload = int(data.get("workload", rev["workload"]))
    sweetness = int(data.get("sweetness", rev["sweetness"]))
    clarity = int(data.get("clarity", rev["clarity"] or 5))

    c.execute('''
        UPDATE reviews SET
            rating = ?,
            workload = ?,
            sweetness = ?,
            clarity = ?,
            comment = ?,
            tags_json = ?
        WHERE id = ?
    ''', (rating, workload, sweetness, clarity, comment, json.dumps(tags, ensure_ascii=False), review_id))
    conn.commit()
    updated_rev = c.execute("SELECT * FROM reviews WHERE id = ?", (review_id,)).fetchone()
    conn.close()

    return jsonify(serialize_review(updated_rev))


@app.route("/api/courses/<course_id>/reviews/<review_id>", methods=["DELETE"])
def delete_course_review(course_id, review_id):
    data = request.get_json(silent=True) or {}
    author_token = str(data.get("authorToken") or request.args.get("authorToken", "")).strip()

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    rev = c.execute("SELECT * FROM reviews WHERE id = ? AND course_id = ?", (review_id, course_id)).fetchone()
    if not rev:
        conn.close()
        return jsonify({"detail": "找不到該則評價"}), 404

    if not author_token or rev["author_token"] != author_token:
        conn.close()
        return jsonify({"detail": "無權限刪除他人的評價"}), 403

    created_ts = float(rev["created_ts"] or 0)
    if created_ts <= 0 or (time.time() - created_ts) > EDIT_WINDOW_SECONDS:
        conn.close()
        return jsonify({"detail": "已超過發表後 3 小時刪除時限，無法再刪除此評價。"}), 403

    c.execute("DELETE FROM reviews WHERE id = ?", (review_id,))
    conn.commit()
    conn.close()
    return jsonify({"status": "deleted", "id": review_id})


@app.route("/api/admin/reviews/<review_id>", methods=["DELETE"])
def admin_delete_review(review_id):
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("DELETE FROM reviews WHERE id = ?", (review_id,))
    deleted = c.rowcount
    conn.commit()
    conn.close()
    if deleted == 0:
        return jsonify({"detail": "找不到該則評價"}), 404
    return jsonify({"status": "deleted", "id": review_id})


@app.route("/api/courses/<course_id>/reviews/<review_id>/report", methods=["POST"])
def report_course_review(course_id, review_id):
    data = request.get_json(silent=True) or {}
    reason = str(data.get("reason", "")).strip()
    reporter_id = str(data.get("reporterId", "anonymous")).strip() or "anonymous"

    if not reason:
        return jsonify({"detail": "請選擇或填寫檢舉原因"}), 400

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    exists = c.execute("SELECT 1 FROM reviews WHERE id = ? AND course_id = ?", (review_id, course_id)).fetchone()
    if not exists:
        conn.close()
        return jsonify({"detail": "找不到該則評價"}), 404

    report_id = f"rep_{int(time.time() * 1000)}"
    created_at = datetime.now().strftime("%Y-%m-%d %H:%M")
    c.execute('''
        INSERT INTO review_reports (id, review_id, course_id, reporter_id, reason, status, created_at)
        VALUES (?, ?, ?, ?, ?, 'pending', ?)
    ''', (report_id, review_id, course_id, reporter_id, reason, created_at))
    conn.commit()
    conn.close()
    return jsonify({"status": "reported", "id": report_id}), 201


@app.route("/api/admin/reports", methods=["GET"])
def get_admin_reports():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    rows = conn.execute('''
        SELECT
            rr.id,
            rr.review_id,
            rr.course_id,
            rr.reporter_id,
            rr.reason,
            rr.status,
            rr.created_at,
            r.comment AS review_comment,
            r.author AS review_author,
            r.dept AS review_dept,
            r.created_at AS review_date,
            c.title AS course_title,
            c.code AS course_code
        FROM review_reports rr
        LEFT JOIN reviews r ON rr.review_id = r.id
        LEFT JOIN courses c ON rr.course_id = c.id
        ORDER BY
            CASE WHEN rr.status = 'pending' THEN 0 ELSE 1 END,
            rr.created_at DESC
    ''').fetchall()
    conn.close()

    reports = []
    pending_count = 0
    for row in rows:
        if row["status"] == "pending":
            pending_count += 1
        reports.append({
            "id": row["id"],
            "reviewId": row["review_id"],
            "courseId": row["course_id"],
            "courseCode": row["course_code"] or "",
            "courseTitle": row["course_title"] or "（課程已刪除）",
            "reporterId": row["reporter_id"] or "anonymous",
            "reason": row["reason"],
            "status": row["status"],
            "createdAt": row["created_at"],
            "reviewComment": row["review_comment"] or "（該留言已被刪除）",
            "reviewAuthor": row["review_author"] or "匿名同學",
            "reviewDept": row["review_dept"] or "",
            "reviewDate": row["review_date"] or "",
        })
    return jsonify({"pendingCount": pending_count, "reports": reports})


@app.route("/api/admin/reports/<report_id>", methods=["PATCH"])
def resolve_admin_report(report_id):
    data = request.get_json(silent=True) or {}
    action = str(data.get("action", "")).strip()  # 'delete_review' 或 'dismiss'

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    rep = c.execute("SELECT * FROM review_reports WHERE id = ?", (report_id,)).fetchone()
    if not rep:
        conn.close()
        return jsonify({"detail": "找不到該筆檢舉紀錄"}), 404

    if action == "delete_review":
        c.execute("DELETE FROM reviews WHERE id = ?", (rep["review_id"],))
        c.execute("UPDATE review_reports SET status = 'resolved' WHERE review_id = ?", (rep["review_id"],))
    elif action == "dismiss":
        c.execute("UPDATE review_reports SET status = 'dismissed' WHERE id = ?", (report_id,))
    else:
        conn.close()
        return jsonify({"detail": "無效的處理動作"}), 400

    conn.commit()
    conn.close()
    return jsonify({"status": "ok", "action": action, "id": report_id})


# ==================== 登入驗證、師生帳號與個人選課 API ====================

@app.route("/api/auth/login", methods=["POST"])
def auth_login():
    data = request.get_json(silent=True) or {}
    acc = str(data.get("accountId", "")).strip()
    pwd = str(data.get("password", ""))
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    u = conn.execute("SELECT * FROM users WHERE account_id = ? AND password = ?", (acc, pwd)).fetchone()
    conn.close()
    if not u:
        return jsonify({"detail": "ePortfolio 帳號或密碼錯誤"}), 401
    if not u["is_active"]:
        return jsonify({"detail": "此帳號已被教務處停用，請洽管理員"}), 403
    return jsonify(serialize_user(u))


@app.route("/api/users/<account_id>/enrollments", methods=["GET"])
def get_user_enrollments(account_id):
    conn = sqlite3.connect(DB_PATH)
    rows = conn.execute("SELECT course_id FROM enrollments WHERE account_id = ?", (account_id,)).fetchall()
    conn.close()
    return jsonify([r[0] for r in rows])


@app.route("/api/users/<account_id>/enrollments", methods=["PUT"])
def save_user_enrollments(account_id):
    data = request.get_json(silent=True) or {}
    course_ids = data.get("courseIds", [])
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("DELETE FROM enrollments WHERE account_id = ?", (account_id,))
    for cid in course_ids:
        c.execute(
            "INSERT OR IGNORE INTO enrollments (account_id, course_id, created_at) VALUES (?, ?, ?)",
            (account_id, str(cid), now_str)
        )
    conn.commit()
    conn.close()
    return jsonify({"status": "saved", "count": len(course_ids)})


@app.route("/api/users/<account_id>/favorites", methods=["GET"])
def get_user_favorites(account_id):
    conn = sqlite3.connect(DB_PATH)
    rows = conn.execute(
        "SELECT course_id FROM favorites WHERE account_id = ? ORDER BY created_at DESC",
        (account_id,)
    ).fetchall()
    conn.close()
    return jsonify([r[0] for r in rows])


@app.route("/api/users/<account_id>/favorites", methods=["PUT"])
def save_user_favorites(account_id):
    data = request.get_json(silent=True) or {}
    course_ids = data.get("courseIds", [])
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("DELETE FROM favorites WHERE account_id = ?", (account_id,))
    for cid in course_ids:
        c.execute(
            "INSERT OR IGNORE INTO favorites (account_id, course_id, created_at) VALUES (?, ?, ?)",
            (account_id, str(cid), now_str)
        )
    conn.commit()
    conn.close()
    return jsonify({"status": "saved", "count": len(course_ids)})


@app.route("/api/users/<account_id>/favorites/<course_id>", methods=["POST", "DELETE"])
def toggle_user_favorite(account_id, course_id):
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()

    if request.method == "DELETE":
        c.execute(
            "DELETE FROM favorites WHERE account_id = ? AND course_id = ?",
            (account_id, course_id)
        )
        favorited = False
    else:
        exists = c.execute(
            "SELECT 1 FROM favorites WHERE account_id = ? AND course_id = ?",
            (account_id, course_id)
        ).fetchone()
        if exists:
            c.execute(
                "DELETE FROM favorites WHERE account_id = ? AND course_id = ?",
                (account_id, course_id)
            )
            favorited = False
        else:
            c.execute(
                "INSERT OR IGNORE INTO favorites (account_id, course_id, created_at) VALUES (?, ?, ?)",
                (account_id, course_id, now_str)
            )
            favorited = True

    rows = c.execute(
        "SELECT course_id FROM favorites WHERE account_id = ? ORDER BY created_at DESC",
        (account_id,)
    ).fetchall()
    conn.commit()
    conn.close()
    return jsonify({
        "status": "ok",
        "favorited": favorited,
        "courseIds": [r[0] for r in rows]
    })


@app.route("/api/users/<account_id>/grades", methods=["GET"])
def get_user_grades(account_id):
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    rows = c.execute(
        "SELECT * FROM grades WHERE account_id = ? ORDER BY semester ASC, code ASC",
        (account_id,)
    ).fetchall()

    # 若為新建立的學生帳號尚無成績紀錄，自動補發一組含待重修科目的預設歷年成績單
    if not rows:
        fallback = [
            (f"g_{account_id}_1", account_id, "114-1", "GEN-101", "大學國文與思辨", "通識", 2, 84),
            (f"g_{account_id}_2", account_id, "114-2", "MIS-205", "資料庫系統", "專業必修", 3, 55),
            (f"g_{account_id}_3", account_id, "114-2", "ENG-102", "實用護理英文", "共同必修", 2, 79),
        ]
        for item in fallback:
            c.execute('''
                INSERT OR IGNORE INTO grades
                (id, account_id, semester, code, title, type, credits, score)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ''', item)
        conn.commit()
        rows = c.execute(
            "SELECT * FROM grades WHERE account_id = ? ORDER BY semester ASC, code ASC",
            (account_id,)
        ).fetchall()

    conn.close()
    return jsonify([dict(r) for r in rows])


@app.route("/api/users/<account_id>/grades", methods=["POST"])
def upsert_user_grade(account_id):
    data = request.get_json(silent=True) or {}
    semester = str(data.get("semester", "114-2")).strip()
    code = str(data.get("code", "")).strip()
    title = str(data.get("title", "")).strip()
    course_type = str(data.get("type", "專業必修")).strip()
    credits = float(data.get("credits", 3))
    score = float(data.get("score", 60))

    if not code or not title:
        return jsonify({"detail": "請填寫科目代碼與名稱"}), 400

    grade_id = f"g_{account_id}_{semester}_{code}"
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('''
        INSERT OR REPLACE INTO grades (id, account_id, semester, code, title, type, credits, score)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ''', (grade_id, account_id, semester, code, title, course_type, credits, score))
    conn.commit()
    conn.close()
    return jsonify({"status": "saved", "id": grade_id}), 201


@app.route("/api/users", methods=["GET"])
def get_users():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    rows = conn.execute("SELECT * FROM users ORDER BY role ASC, account_id ASC").fetchall()
    conn.close()
    return jsonify([serialize_user(r) for r in rows])


@app.route("/api/users", methods=["POST"])
def create_user():
    data = request.get_json(silent=True) or {}
    acc = str(data.get("accountId", "")).strip()
    name = str(data.get("name", "")).strip()
    pwd = str(data.get("password", "123456")).strip() or "123456"
    role = str(data.get("role", "student")).strip()
    dept = str(data.get("department", "")).strip()
    phone = str(data.get("phone", "")).strip()
    email = str(data.get("backupEmail", "")).strip()

    if not acc or not name:
        return jsonify({"detail": "請填寫帳號（學號／職編）與姓名"}), 400
    if role not in ("student", "teacher", "admin"):
        return jsonify({"detail": "無效的身分權限角色"}), 400

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    exists = c.execute("SELECT 1 FROM users WHERE account_id = ?", (acc,)).fetchone()
    if exists:
        conn.close()
        return jsonify({"detail": f"帳號 {acc} 已存在，請勿重複建立"}), 409

    c.execute('''
        INSERT INTO users (account_id, password, name, department, role, phone, backup_email, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    ''', (acc, pwd, name, dept, role, phone, email))
    conn.commit()
    conn.close()
    return jsonify({"status": "created", "accountId": acc}), 201


@app.route("/api/users/<account_id>", methods=["PUT"])
def update_user(account_id):
    data = request.get_json(silent=True) or {}
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    u = c.execute("SELECT * FROM users WHERE account_id = ?", (account_id,)).fetchone()
    if not u:
        conn.close()
        return jsonify({"detail": "找不到該帳號"}), 404

    new_name = str(data.get("name", u["name"])).strip() or u["name"]
    new_dept = str(data.get("department", u["department"] or "")).strip()
    new_role = str(data.get("role", u["role"])).strip()
    new_phone = str(data.get("phone", u["phone"] or "")).strip()
    new_email = str(data.get("backupEmail", u["backup_email"] or "")).strip()
    new_active = 1 if data.get("isActive", bool(u["is_active"])) else 0
    new_pwd = str(data.get("password", "")).strip() or u["password"]

    c.execute('''
        UPDATE users SET
            name = ?, department = ?, role = ?, phone = ?, backup_email = ?, is_active = ?, password = ?
        WHERE account_id = ?
    ''', (new_name, new_dept, new_role, new_phone, new_email, new_active, new_pwd, account_id))
    conn.commit()
    conn.close()
    return jsonify({"status": "updated", "accountId": account_id})


@app.route("/api/users/<account_id>", methods=["DELETE"])
def delete_user(account_id):
    if account_id == "admin01":
        return jsonify({"detail": "系統預設最高管理員（admin01）不可刪除"}), 400
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("DELETE FROM users WHERE account_id = ?", (account_id,))
    deleted = c.rowcount
    conn.commit()
    conn.close()
    if deleted == 0:
        return jsonify({"detail": "找不到該帳號"}), 404
    return jsonify({"status": "deleted", "accountId": account_id})


@app.route("/api/users/sync-teachers", methods=["POST"])
def sync_teachers_from_courses():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    rows = c.execute("SELECT DISTINCT instructor, department FROM courses WHERE instructor IS NOT NULL AND instructor != ''").fetchall()
    existing_names = {r[0] for r in c.execute("SELECT name FROM users WHERE role = 'teacher'").fetchall()}

    added = 0
    idx = 100
    for instructor_raw, dept in rows:
        for name in [n.strip() for n in str(instructor_raw).split(",") if n.strip() and n.strip() != "教師未定"]:
            if name in existing_names:
                continue
            acc = f"t{idx:04d}"
            while c.execute("SELECT 1 FROM users WHERE account_id = ?", (acc,)).fetchone():
                idx += 1
                acc = f"t{idx:04d}"
            c.execute('''
                INSERT INTO users (account_id, password, name, department, role, phone, backup_email, is_active)
                VALUES (?, '123456', ?, ?, 'teacher', '', ?, 1)
            ''', (acc, name, dept or "全校教師", f"{acc}@ntunhs.edu.tw"))
            existing_names.add(name)
            added += 1
            idx += 1

    conn.commit()
    conn.close()
    return jsonify({"added": added})


# ==================== 互動式 iClass 教學平台 API ====================

@app.route("/api/iclass/<course_id>", methods=["GET"])
def get_iclass_items(course_id):
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    rows = conn.execute(
        "SELECT * FROM iclass_items WHERE course_id = ? ORDER BY is_pinned DESC, created_at DESC",
        (course_id,)
    ).fetchall()
    conn.close()

    items = []
    for r in rows:
        items.append({
            "id": r["id"],
            "courseId": r["course_id"],
            "kind": r["kind"],
            "title": r["title"],
            "content": r["content"] or "",
            "dueDate": r["due_date"] or "",
            "weight": r["weight"] or 0,
            "isPinned": bool(r["is_pinned"]),
            "submissions": json.loads(r["submissions_json"] or "{}"),
            "createdAt": r["created_at"] or ""
        })
    return jsonify(items)


@app.route("/api/iclass/<course_id>", methods=["POST"])
def create_iclass_item(course_id):
    data = request.get_json(silent=True) or {}
    kind = str(data.get("kind", "")).strip()
    title = str(data.get("title", "")).strip()
    if kind not in ("announcement", "material", "assignment") or not title:
        return jsonify({"detail": "請填寫完整的項目類型與標題"}), 400

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    course_row = c.execute("SELECT instructor FROM courses WHERE id = ?", (course_id,)).fetchone()
    if not course_row:
        conn.close()
        return jsonify({"detail": "找不到指定課程"}), 404

    req_role = str(request.headers.get("X-User-Role", "")).strip()
    req_name = unquote(str(request.headers.get("X-User-Name", ""))).strip()
    if not is_teacher_course_owner(req_role, req_name, course_row["instructor"]):
        conn.close()
        return jsonify({"detail": "權限不足：僅該課程授課教師可發布內容"}), 403

    item_id = f"ic_{int(time.time() * 1000)}"
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")
    c.execute('''
        INSERT INTO iclass_items (id, course_id, kind, title, content, due_date, weight, is_pinned, submissions_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', (
        item_id,
        course_id,
        kind,
        title,
        str(data.get("content", "")).strip(),
        str(data.get("dueDate", "")).strip(),
        int(data.get("weight", 0) or 0),
        1 if data.get("isPinned") else 0,
        json.dumps({}, ensure_ascii=False),
        now_str
    ))
    conn.commit()
    conn.close()
    return jsonify({"status": "created", "id": item_id}), 201


@app.route("/api/iclass/items/<item_id>", methods=["DELETE"])
def delete_iclass_item(item_id):
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("DELETE FROM iclass_items WHERE id = ?", (item_id,))
    deleted = c.rowcount
    conn.commit()
    conn.close()
    if deleted == 0:
        return jsonify({"detail": "找不到該項目"}), 404
    return jsonify({"status": "deleted", "id": item_id})


@app.route("/api/iclass/assignments/<item_id>/submit", methods=["POST"])
def submit_iclass_assignment(item_id):
    data = request.get_json(silent=True) or {}
    account_id = str(data.get("accountId", "")).strip()
    student_name = str(data.get("studentName", "")).strip()
    file_name = str(data.get("fileName", "")).strip()
    note = str(data.get("note", "")).strip()

    if not account_id or not file_name:
        return jsonify({"detail": "請登入學生帳號並選擇作業檔案"}), 400

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    row = c.execute("SELECT submissions_json FROM iclass_items WHERE id = ? AND kind = 'assignment'", (item_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({"detail": "找不到該作業項目"}), 404

    subs = json.loads(row["submissions_json"] or "{}")
    existing = subs.get(account_id, {})
    subs[account_id] = {
        "accountId": account_id,
        "studentName": student_name or account_id,
        "fileName": file_name,
        "note": note,
        "submittedAt": datetime.now().strftime("%Y-%m-%d %H:%M"),
        "score": existing.get("score"),
        "feedback": existing.get("feedback", "")
    }
    c.execute("UPDATE iclass_items SET submissions_json = ? WHERE id = ?", (json.dumps(subs, ensure_ascii=False), item_id))
    conn.commit()
    conn.close()
    return jsonify({"status": "submitted", "submission": subs[account_id]})


@app.route("/api/iclass/assignments/<item_id>/grade", methods=["PUT"])
def grade_iclass_assignment(item_id):
    data = request.get_json(silent=True) or {}
    account_id = str(data.get("accountId", "")).strip()
    score = data.get("score")
    feedback = str(data.get("feedback", "")).strip()

    if not account_id or score is None:
        return jsonify({"detail": "請指定學生與分數"}), 400

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    row = c.execute("SELECT submissions_json FROM iclass_items WHERE id = ? AND kind = 'assignment'", (item_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({"detail": "找不到該作業項目"}), 404

    subs = json.loads(row["submissions_json"] or "{}")
    if account_id not in subs:
        subs[account_id] = {
            "accountId": account_id,
            "studentName": str(data.get("studentName", account_id)),
            "fileName": "未繳交（教師直接登分）",
            "note": "",
            "submittedAt": "-"
        }
    subs[account_id]["score"] = float(score)
    subs[account_id]["feedback"] = feedback
    subs[account_id]["gradedAt"] = datetime.now().strftime("%Y-%m-%d %H:%M")

    c.execute("UPDATE iclass_items SET submissions_json = ? WHERE id = ?", (json.dumps(subs, ensure_ascii=False), item_id))
    conn.commit()
    conn.close()
    return jsonify({"status": "graded", "submission": subs[account_id]})


# ==================== 頁面路由 ====================

@app.route("/admin")
def serve_admin():
    return send_from_directory("../frontend", "admin.html")


@app.route("/")
def serve_home():
    return send_from_directory("../frontend", "index.html")


if __name__ == "__main__":
    debug_mode = os.getenv("FLASK_DEBUG", "false").lower() == "true"
    app.run(debug=debug_mode)