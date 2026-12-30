# RoadVision AI - Backend (Step 1)

This backend converts the existing Google Colab road-lane detection notebook into an HTTP API.

## Requirements
- Python 3.10+
- pip

## Run locally (Windows PowerShell)

```powershell
cd backend
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

If PowerShell blocks activation, run:
```powershell
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

## Test
Open:
- http://127.0.0.1:8000/health
- http://127.0.0.1:8000/docs

In `/docs`, expand `POST /api/process-video`, choose a road video, and click **Execute**. The response is the processed MP4.

## API
- `GET /` - backend status
- `GET /health` - health check
- `POST /api/process-video` - upload a video and receive the processed MP4

Accepted formats: MP4, MOV, AVI, M4V. Maximum upload size: 100 MB.

## Notes
- The processing logic is based on the supplied `CV_CCP.ipynb` notebook.
- YOLO and Google Colab-specific imports have been removed.
- Sobel is calculated as in the notebook; Canny edges are used as input to Hough line detection.
- This first milestone is a local API, not yet a complete SaaS. Authentication, persistent storage, user history, background jobs, frontend and billing are later steps.
- For production, add stronger file validation, authentication, quotas, persistent object storage and a background worker before accepting public uploads.
