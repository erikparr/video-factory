from fastapi import FastAPI, UploadFile, File, BackgroundTasks, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import StreamingResponse
from pathlib import Path
import uuid
import json
import asyncio
import aiofiles

from app.models import RenderRequest
from app.render import RenderPipeline

app = FastAPI(title="Video Pipeline API")

# CORS for local dev
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Ensure storage directories exist
Path("storage/uploads").mkdir(parents=True, exist_ok=True)
Path("storage/temp").mkdir(parents=True, exist_ok=True)
Path("storage/outputs").mkdir(parents=True, exist_ok=True)

# Serve static files
app.mount("/files", StaticFiles(directory="storage"), name="files")

# In-memory job tracking
jobs: dict = {}


# ─────────────────────────────────────────────────────────────
# Routes
# ─────────────────────────────────────────────────────────────

@app.get("/")
def health():
    return {"status": "ok", "service": "video-pipeline"}


@app.post("/api/upload")
async def upload_file(file: UploadFile = File(...)):
    """Upload a media file."""
    file_id = str(uuid.uuid4())[:8]
    ext = Path(file.filename).suffix
    filename = f"{file_id}{ext}"
    filepath = Path("storage/uploads") / filename

    async with aiofiles.open(filepath, "wb") as f:
        content = await file.read()
        await f.write(content)

    # Get video metadata
    duration = None
    width = None
    height = None

    if ext.lower() in [".mp4", ".mov", ".avi", ".mkv", ".webm"]:
        try:
            from moviepy import VideoFileClip
            clip = VideoFileClip(str(filepath))
            duration = clip.duration
            width = clip.w
            height = clip.h
            clip.close()
        except Exception:
            pass

    return {
        "id": file_id,
        "filename": file.filename,
        "path": f"/files/uploads/{filename}",
        "size": len(content),
        "duration": duration,
        "width": width,
        "height": height,
    }


@app.get("/api/assets")
def list_assets():
    """List all uploaded assets."""
    uploads = Path("storage/uploads")
    files = []
    for f in uploads.iterdir():
        if f.is_file():
            files.append({
                "filename": f.name,
                "path": f"/files/uploads/{f.name}",
                "size": f.stat().st_size
            })
    return {"assets": files}


@app.delete("/api/assets/{filename}")
def delete_asset(filename: str):
    """Delete an uploaded asset."""
    filepath = Path("storage/uploads") / filename
    if not filepath.exists():
        raise HTTPException(404, "Asset not found")
    filepath.unlink()
    return {"message": "Deleted"}


@app.post("/api/render")
async def start_render(request: RenderRequest, background_tasks: BackgroundTasks):
    """Start a render job."""
    job_id = str(uuid.uuid4())[:8]

    jobs[job_id] = {
        "id": job_id,
        "status": "queued",
        "progress": 0,
        "stage": "initializing",
        "output": None,
        "error": None
    }

    # Run in background
    background_tasks.add_task(
        run_render,
        job_id,
        request.composition.model_dump()
    )

    return {"job_id": job_id, "status": "queued"}


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str):
    """Get job status."""
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")
    return jobs[job_id]


@app.get("/api/jobs")
def list_jobs():
    """List all jobs."""
    return {"jobs": list(jobs.values())}


@app.get("/api/jobs/{job_id}/stream")
async def stream_job_progress(job_id: str):
    """Server-Sent Events for real-time progress."""
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")

    async def event_generator():
        while True:
            job = jobs.get(job_id)
            if not job:
                break

            yield f"data: {json.dumps(job)}\n\n"

            if job["status"] in ["complete", "error"]:
                break

            await asyncio.sleep(0.5)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
        }
    )


# ─────────────────────────────────────────────────────────────
# Background Render Task
# ─────────────────────────────────────────────────────────────

async def run_render(job_id: str, composition: dict):
    """Execute the render pipeline."""
    pipeline = RenderPipeline(job_id, composition, jobs)

    try:
        output_path = await pipeline.execute()
        jobs[job_id]["status"] = "complete"
        jobs[job_id]["progress"] = 100
        jobs[job_id]["output"] = f"/files/outputs/{Path(output_path).name}"
    except Exception as e:
        jobs[job_id]["status"] = "error"
        jobs[job_id]["error"] = str(e)
        print(f"Render error: {e}")
