"""CIVIC LENS API: civic issue reports, AI analysis, Grad-CAM and status tracking."""

import os
import sqlite3
from contextlib import asynccontextmanager, closing
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal, Optional

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from inference_engine import analyze_civic_image, engine_status

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.environ.get("CIVICLENS_DB_PATH", str(BASE_DIR / "civiclens.db")))
FRONTEND_DIST_CANDIDATES = (
    BASE_DIR.parent / "frontend" / "dist",
    BASE_DIR / "frontend_dist",
)
FRONTEND_DIST = next(
    (path for path in FRONTEND_DIST_CANDIDATES if path.is_dir()),
    FRONTEND_DIST_CANDIDATES[0],
)
MAX_UPLOAD_BYTES = 25 * 1024 * 1024
VALID_STATUSES = ("Reported", "In Progress", "Resolved")

CREATE_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    department TEXT NOT NULL,
    severity TEXT NOT NULL,
    confidence REAL NOT NULL,
    description TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    original_image_b64 TEXT NOT NULL,
    gradcam_image_b64 TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Reported',
    created_at TEXT NOT NULL
)
"""


class StatusUpdate(BaseModel):
    status: Literal["Reported", "In Progress", "Resolved"]


class ReportCreateResponse(BaseModel):
    id: int
    title: str
    category: str
    department: str
    severity: str
    confidence: float
    description: str
    latitude: float
    longitude: float
    original_image_b64: str
    gradcam_image_b64: str
    status: str
    created_at: str
    needs_review: bool = Field(default=False)
    review_label: str = Field(default="AI Verified")


def get_connection():
    connection = sqlite3.connect(DB_PATH, timeout=15)
    connection.row_factory = sqlite3.Row
    return connection


def init_db():
    with closing(get_connection()) as connection:
        connection.execute("PRAGMA journal_mode=WAL")
        connection.execute(CREATE_TABLE_SQL)
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_reports_category ON reports(category)"
        )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status)"
        )
        connection.commit()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="CIVIC LENS API",
    description="AI-powered civic issue detection, routing and accountability.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _row_to_report(row: sqlite3.Row) -> dict:
    report = dict(row)
    report["needs_review"] = bool(report["confidence"] < 60.0)
    report["review_label"] = (
        "Needs Manual Review" if report["needs_review"] else "AI Verified"
    )
    return report


def _fetch_report(report_id: int) -> Optional[dict]:
    with closing(get_connection()) as connection:
        row = connection.execute(
            "SELECT * FROM reports WHERE id = ?", (report_id,)
        ).fetchone()
    return _row_to_report(row) if row else None


def _read_upload(image: UploadFile) -> bytes:
    data = image.file.read()
    if not data:
        raise HTTPException(status_code=400, detail="The uploaded image is empty.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Image is larger than 25 MB. Please upload a smaller photo.",
        )
    return data


def _validate_coordinates(latitude: float, longitude: float):
    if not -90.0 <= latitude <= 90.0:
        raise HTTPException(status_code=422, detail="Latitude must be between -90 and 90.")
    if not -180.0 <= longitude <= 180.0:
        raise HTTPException(
            status_code=422, detail="Longitude must be between -180 and 180."
        )


def _run_analysis(image_bytes: bytes) -> dict:
    try:
        return analyze_civic_image(image_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/", include_in_schema=False)
def root():
    index = FRONTEND_DIST / "index.html"
    if index.is_file():
        return FileResponse(index)
    return {
        "service": "CIVIC LENS API",
        "status": "online",
        "docs": "/docs",
        "engine": engine_status(),
    }


@app.get("/api/health")
def health():
    status = engine_status()
    return {
        "status": "ok",
        "database": str(DB_PATH),
        "model": status,
    }


@app.post("/api/analyze")
def analyze(image: UploadFile = File(...)):
    """Live preview endpoint: quality-gate + classify + Grad-CAM without saving."""
    data = _read_upload(image)
    return JSONResponse(content=_run_analysis(data))


@app.post("/api/report", response_model=ReportCreateResponse)
def create_report(
    image: UploadFile = File(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    notes: Optional[str] = Form(None),
):
    _validate_coordinates(latitude, longitude)
    if notes and len(notes) > 2000:
        raise HTTPException(
            status_code=422, detail="Notes must be 2000 characters or fewer."
        )
    data = _read_upload(image)
    analysis = _run_analysis(data)

    if analysis.get("status") == "REJECTED":
        raise HTTPException(
            status_code=422,
            detail={
                "status": "REJECTED",
                "message": analysis.get("message", "Image rejected by quality gate."),
                "quality": analysis.get("quality", {}),
            },
        )

    description = analysis["description"]
    clean_notes = notes.strip() if notes else ""
    if clean_notes:
        description = f"{description}\n\nCitizen note: {clean_notes}"

    created_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    title = f"{analysis['category']} reported"

    with closing(get_connection()) as connection:
        cursor = connection.execute(
            """
            INSERT INTO reports (
                title, category, department, severity, confidence, description,
                latitude, longitude, original_image_b64, gradcam_image_b64,
                status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                title,
                analysis["category"],
                analysis["department"],
                analysis["severity"],
                analysis["confidence"],
                description,
                latitude,
                longitude,
                analysis["original_image_b64"],
                analysis["gradcam_image_b64"],
                "Reported",
                created_at,
            ),
        )
        connection.commit()
        report_id = cursor.lastrowid

    report = _fetch_report(report_id)
    if report is None:
        raise HTTPException(status_code=500, detail="Report could not be stored.")
    return report


@app.get("/api/reports")
def list_reports(
    category: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
):
    clauses = []
    parameters = []
    if category:
        clauses.append("LOWER(category) = LOWER(?)")
        parameters.append(category.strip())
    if status:
        if status not in VALID_STATUSES:
            raise HTTPException(
                status_code=422,
                detail=f"Invalid status. Use one of: {', '.join(VALID_STATUSES)}.",
            )
        clauses.append("status = ?")
        parameters.append(status)

    query = "SELECT * FROM reports"
    if clauses:
        query += " WHERE " + " AND ".join(clauses)
    query += " ORDER BY created_at DESC, id DESC"

    with closing(get_connection()) as connection:
        rows = connection.execute(query, parameters).fetchall()
    return [_row_to_report(row) for row in rows]


@app.patch("/api/reports/{report_id}/status", response_model=ReportCreateResponse)
def update_status(report_id: int, payload: StatusUpdate):
    report = _fetch_report(report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found.")

    with closing(get_connection()) as connection:
        connection.execute(
            "UPDATE reports SET status = ? WHERE id = ?",
            (payload.status, report_id),
        )
        connection.commit()

    updated = _fetch_report(report_id)
    if updated is None:
        raise HTTPException(status_code=500, detail="Status update failed.")
    return updated


@app.get("/api/stats")
def stats():
    with closing(get_connection()) as connection:
        total = connection.execute("SELECT COUNT(*) FROM reports").fetchone()[0]
        resolved = connection.execute(
            "SELECT COUNT(*) FROM reports WHERE status = 'Resolved'"
        ).fetchone()[0]
        high_severity = connection.execute(
            "SELECT COUNT(*) FROM reports WHERE severity = 'High'"
        ).fetchone()[0]
        needs_review = connection.execute(
            "SELECT COUNT(*) FROM reports WHERE confidence < 60"
        ).fetchone()[0]
        category_rows = connection.execute(
            "SELECT category, COUNT(*) AS count FROM reports GROUP BY category "
            "ORDER BY count DESC"
        ).fetchall()
        status_rows = connection.execute(
            "SELECT status, COUNT(*) AS count FROM reports GROUP BY status"
        ).fetchall()

    resolved_percentage = round((resolved / total) * 100.0, 1) if total else 0.0

    return {
        "total": total,
        "resolved": resolved,
        "resolved_percentage": resolved_percentage,
        "high_severity": high_severity,
        "needs_review": needs_review,
        "by_category": {row["category"]: row["count"] for row in category_rows},
        "by_status": {row["status"]: row["count"] for row in status_rows},
    }


if FRONTEND_DIST.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=False)