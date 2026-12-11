import io
import json
import sqlite3
from datetime import datetime
import xlrd
import openpyxl
from flask import Flask, request, jsonify, send_from_directory

app = Flask(__name__, static_folder="../frontend", static_url_path="/static")
DB_PATH = "ntunhs_courses.db"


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
            summary TEXT
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS reviews (
            id TEXT PRIMARY KEY,
            course_id TEXT,
            dept TEXT,
            semester TEXT,
            author TEXT,
            rating REAL,
            workload INTEGER,
            sweetness INTEGER,
            clarity INTEGER,
            comment TEXT,
            tags_json TEXT,
            created_at TEXT
        )
    ''')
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
            div_code = code_str[2]   # 第 3 碼：部別 (1日間部, 3進修部, 4碩專班, 8國際生)
            prog_code = code_str[3]  # 第 4 碼：學制 (2二技, 4四技, 6碩士班, 7博士班)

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

    rev_rows = c.execute("SELECT * FROM reviews ORDER BY created_at DESC").fetchall()
    conn.close()

    reviews_by_course = {}
    for rev in rev_rows:
        cid = rev["course_id"]
        reviews_by_course.setdefault(cid, []).append({
            "id": rev["id"],
            "dept": rev["dept"] or "全校學生",
            "semester": rev["semester"] or "115-1",
            "author": rev["author"],
            "rating": rev["rating"],
            "workload": rev["workload"],
            "sweetness": rev["sweetness"],
            "clarity": rev["clarity"] or 5,
            "comment": rev["comment"],
            "tags": json.loads(rev["tags_json"] or "[]"),
            "date": rev["created_at"]
        })

    result = []
    for r in rows:
        item = dict(r)
        item["schedule"] = json.loads(item.pop("schedule_json"))
        item["image"] = "https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=900&q=80"
        item["isDemoSyllabus"] = False
        item["objectives"] = []
        item["textbooks"] = []
        item["weeklyPlan"] = []
        item["grading"] = []
        item["reviews"] = reviews_by_course.get(item["id"], [])
        result.append(item)
    return jsonify(result)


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

            c.execute("SELECT id FROM courses WHERE id = ?", (course_id,))
            exists = c.fetchone()

            c.execute('''
                INSERT OR REPLACE INTO courses 
                (id, semester, code, title, subtitle, department, instructor, credits, type, language, schedule_json, location, capacity, enrolled, status, summary)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ''', (
                course_id, semester, code, title, subtitle, dept, teacher, credits,
                course_type, language, json.dumps(schedule, ensure_ascii=False),
                location, 60, enrolled, "active", summary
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
    c = conn.cursor()
    c.execute("DELETE FROM courses WHERE id = ?", (course_id,))
    deleted = c.rowcount
    conn.commit()
    conn.close()
    if deleted == 0:
        return jsonify({"detail": "找不到該筆課程"}), 404
    return jsonify({"status": "deleted", "id": course_id})


@app.route("/api/courses/<course_id>/reviews", methods=["POST"])
def add_course_review(course_id):
    data = request.get_json(silent=True) or {}
    comment = str(data.get("comment", "")).strip()
    if not comment:
        return jsonify({"detail": "請填寫修課心得內容"}), 400

    review_id = f"rev_{int(datetime.now().timestamp() * 1000)}"
    dept = str(data.get("dept", "全校學生")).strip() or "全校學生"
    semester = str(data.get("semester", "115-1")).strip() or "115-1"
    author = str(data.get("author", "匿名同學")).strip() or "匿名同學"
    rating = float(data.get("rating", 5.0))
    workload = int(data.get("workload", 3))
    sweetness = int(data.get("sweetness", 4))
    clarity = int(data.get("clarity", 5))
    tags = data.get("tags", [])
    created_at = datetime.now().strftime("%Y-%m-%d")

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('''
        INSERT INTO reviews (id, course_id, dept, semester, author, rating, workload, sweetness, clarity, comment, tags_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', (
        review_id, course_id, dept, semester, author, rating, workload, sweetness, clarity,
        comment, json.dumps(tags, ensure_ascii=False), created_at
    ))
    conn.commit()
    conn.close()

    return jsonify({
        "id": review_id,
        "dept": dept,
        "semester": semester,
        "author": author,
        "rating": rating,
        "workload": workload,
        "sweetness": sweetness,
        "clarity": clarity,
        "comment": comment,
        "tags": tags,
        "date": created_at
    }), 201


@app.route("/admin")
def serve_admin():
    return send_from_directory("../frontend", "admin.html")


@app.route("/")
def serve_home():
    return send_from_directory("../frontend", "index.html")


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8000, debug=True)
