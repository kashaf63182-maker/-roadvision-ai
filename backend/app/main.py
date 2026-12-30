
import os
import tempfile
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask

from .processing import process_video


app = FastAPI(
    title="RoadVision AI API",
    description="Road lane detection using OpenCV, Canny, Sobel and Hough Transform.",
    version="1.0.0"
)


# CORS configuration
frontend_origin = os.getenv(
    "FRONTEND_ORIGIN",
    "http://localhost:5174"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        frontend_origin,
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


# Upload configuration
MAX_UPLOAD_BYTES = 100 * 1024 * 1024

ALLOWED_EXTENSIONS = {
    ".mp4",
    ".mov",
    ".avi",
    ".m4v"
}


@app.get("/")
def root():
    return {
        "message": "RoadVision AI backend is running."
    }


@app.get("/health")
def health():
    return {
        "status": "ok"
    }


@app.post("/api/process-video")
async def process_uploaded_video(
    file: UploadFile = File(...)
):

    input_path = None
    output_path = None

    try:

        # Validate filename
        if not file.filename:
            raise HTTPException(
                status_code=400,
                detail="No video file selected."
            )

        extension = Path(file.filename).suffix.lower()

        if extension not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail="Unsupported video format."
            )

        # Read uploaded video
        contents = await file.read()

        if not contents:
            raise HTTPException(
                status_code=400,
                detail="Uploaded video is empty."
            )

        if len(contents) > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=413,
                detail="Video size exceeds 100 MB."
            )

        # Create temporary files
        with tempfile.NamedTemporaryFile(
            delete=False,
            suffix=extension
        ) as input_file:

            input_file.write(contents)
            input_path = input_file.name

        output_file = tempfile.NamedTemporaryFile(
            delete=False,
            suffix=".mp4"
        )

        output_path = output_file.name
        output_file.close()

        # Process video
        metadata = process_video(
            input_path,
            output_path
        )

        # Check processed video
        if not os.path.exists(output_path):
            raise RuntimeError(
                "Processed video was not created."
            )

        if os.path.getsize(output_path) == 0:
            raise RuntimeError(
                "Processed video is empty."
            )

        # Clean temporary files after download
        def cleanup():
            for path in (input_path, output_path):
                if path and os.path.exists(path):
                    try:
                        os.remove(path)
                    except OSError:
                        pass

        return FileResponse(
            path=output_path,
            media_type="video/mp4",
            filename="roadvision_processed.mp4",
            background=BackgroundTask(cleanup),
            headers={
                "X-Processed-Frames": str(
                    metadata["processed_frames"]
                )
            }
        )

    except HTTPException:
        raise

    except Exception as error:

        for path in (input_path, output_path):
            if path and os.path.exists(path):
                try:
                    os.remove(path)
                except OSError:
                    pass

        raise HTTPException(
            status_code=500,
            detail=f"Video processing failed: {str(error)}"
        )

    finally:
        await file.close()
