# CIVIC LENS

AI-powered civic issue detection, automatic department routing, and public accountability tracking.

**Live demo: https://civic-lens-blr3.onrender.com** · **Source: https://github.com/AnshumanjoshiVITBPL/civic-lens**

CIVIC LENS turns a single street photo into a routed civic complaint. A fine-tuned MobileNetV2 classifier identifies the issue, native PyTorch Grad-CAM explains the prediction, and the report is pinned to a live city map with a one-click status workflow.

## Features

- **Six civic categories**: pothole, damaged road, broken road sign, illegal parking, littering/garbage, vandalism.
- **Photo quality gate**: OpenCV Laplacian variance rejects blurry images; grayscale mean rejects dark/overexposed photos before inference.
- **Explainable AI**: Grad-CAM generated with native PyTorch forward/backward hooks, blended with the original photo.
- **Automatic routing**: category maps to severity, department, and a formal complaint description.
- **Manual-review flag** when model confidence is below 60%.
- **Live command center**: KPIs, category filters, Leaflet map with color-coded pins, incident feed, Original/Grad-CAM toggle, one-click status updates.
- **Field intake**: drag-and-drop photo, live AI preview, device GPS or click-to-pin location, citizen notes.
- **FastAPI + SQLite** persistence with `/api/reports`, `/api/stats`, status updates, and generated OpenAPI docs.

## Architecture

```
ml/train_civic_model.py     Kaggle download, 80/20 split, MobileNetV2 fine-tuning
ml/evaluate_civic_model.py  Held-out accuracy, per-class metrics, confusion matrix
backend/inference_engine.py Quality gate + classifier + native Grad-CAM + routing
backend/main.py             FastAPI, SQLite, REST API, serves the built frontend
frontend/                   React 18 + Vite + Tailwind + Leaflet dashboard
```

The frontend build is served by FastAPI in production, so the whole product runs from one process and one URL.

## Model performance

Held-out validation split: 1,896 images (20%, seed 42).

| Metric | Result |
|---|---|
| Top-1 accuracy | 97.57% |
| Top-2 accuracy | 99.84% |
| Macro F1 | 95.04% |
| Weighted F1 | 97.55% |

| Class | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| Broken Road Sign | 100.00% | 96.38% | 98.16% | 359 |
| Damaged Road | 91.67% | 88.97% | 90.30% | 136 |
| Illegal Parking | 100.00% | 76.19% | 86.49% | 21 |
| Littering & Garbage | 98.95% | 99.65% | 99.30% | 284 |
| Pothole | 97.77% | 98.36% | 98.07% | 670 |
| Vandalism | 96.15% | 99.77% | 97.93% | 426 |

Full report: `ml/evaluation_results.json`.

## Quick start

Prerequisites: Python 3.10+, Node.js 18+.

```bash
# backend (from the project root)
cd backend
python -m venv venv
venv/Scripts/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
python -m uvicorn main:app --host 127.0.0.1 --port 8000

# frontend (second terminal)
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The Vite dev server proxies API calls to `http://localhost:8000`.

The trained weights are committed at `backend/model/civic_mobilenetv2.pth`, so the app runs without retraining.

## Training from scratch

```bash
python ml/train_civic_model.py
```

The dataset (`programmerrdai/road-issues-detection-dataset`) is downloaded with kagglehub. Set `DATA_DIR` to use a local copy. The script skips `Mixed Issues`, ignores folders with fewer than 50 images, and writes the weights and class list to `backend/model/`.

Evaluate the saved model:

```bash
cd ml
python evaluate_civic_model.py
```

## Testing the AI quickly

`frontend/public/samples/` contains six correctly classified street photos plus `blurry-demo.jpg` and `dark-demo.jpg` for testing the quality gate.

## API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/analyze` | Quality gate + prediction + Grad-CAM preview, no database write |
| POST | `/api/report` | Analyze and persist a report (`image`, `latitude`, `longitude`, `notes`) |
| GET | `/api/reports` | List reports, optional `category` and `status` filters |
| PATCH | `/api/reports/{id}/status` | Set status to `Reported`, `In Progress`, or `Resolved` |
| GET | `/api/stats` | Totals, resolved rate, high-severity count, category/status breakdown |
| GET | `/api/health` | Service and model status |

Interactive docs: `/docs`.

## Docker / permanent deployment

The included multi-stage `Dockerfile` builds the frontend and serves it from FastAPI on the port in `$PORT` (default 7860):

```bash
docker build -t civic-lens .
docker run -p 7860:7860 civic-lens
```

The live demo runs on Render's free tier as a Docker web service built from this repository. Render gives each service a permanent `*.onrender.com` URL; free instances sleep after 15 minutes without traffic and take about a minute to wake, and their local filesystem (including the SQLite file) is reset on redeploy or sleep — expected for a demo. `modal_app.py` is kept as an alternative one-command deployment (`modal deploy modal_app.py`) on Modal's serverless platform.

## Notes

- Grad-CAM is implemented directly with `register_forward_hook` and `register_full_backward_hook`; no `pytorch_grad_cam` dependency.
- Inference runs on CPU in roughly one second per image.
- The app has no authentication because it is a public civic-reporting demo.