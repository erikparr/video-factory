# Video Production Pipeline — Simplified Architecture

## Philosophy

**Fast iteration over perfect infrastructure.**

This architecture prioritizes:
- Instant feedback loops
- Minimal dependencies
- Easy debugging
- Claude Code can generate any part quickly

---

## Stack Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                         FRONTEND                                 │
│                   React + Vite + Zustand                        │
│                                                                  │
│   Timeline Editor  ·  Preview  ·  3D Config  ·  Job Status      │
│                                                                  │
│                     http://localhost:5173                        │
└─────────────────────────────────────────────────────────────────┘
                                │
                                │ fetch() + EventSource (SSE)
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                         BACKEND                                  │
│                    FastAPI (Python)                             │
│                                                                  │
│   /api/upload  ·  /api/render  ·  /api/jobs  ·  /api/stream     │
│                                                                  │
│              ┌─────────────────────────────────┐                │
│              │     BackgroundTasks             │                │
│              │  (no Celery, no Redis needed)   │                │
│              └─────────────────────────────────┘                │
│                                                                  │
│                     http://localhost:8000                        │
└─────────────────────────────────────────────────────────────────┘
                                │
                ┌───────────────┴───────────────┐
                ▼                               ▼
┌───────────────────────────┐   ┌───────────────────────────────┐
│       MoviePy             │   │     Remotion CLI              │
│    (Python library)       │   │   (npx remotion render)       │
│                           │   │                               │
│  • Video editing          │   │  • Three.js overlays          │
│  • Text overlays          │   │  • React animations           │
│  • Transitions            │   │  • ProRes + alpha             │
│  • Audio mixing           │   │                               │
└───────────────────────────┘   └───────────────────────────────┘
                │                               │
                └───────────────┬───────────────┘
                                ▼
                    ┌───────────────────────┐
                    │       FFmpeg          │
                    │   (subprocess call)   │
                    │                       │
                    │  Composite layers     │
                    │  Final encode         │
                    └───────────────────────┘
                                │
                                ▼
                    ┌───────────────────────┐
                    │   ./storage/outputs   │
                    │      final.mp4        │
                    └───────────────────────┘
```

---

## Project Structure

```
video-pipeline/
│
├── frontend/                    # React + Vite
│   ├── src/
│   │   ├── components/
│   │   │   ├── Timeline.tsx     # Clip arrangement
│   │   │   ├── Preview.tsx      # Video player
│   │   │   ├── AssetPanel.tsx   # File uploads
│   │   │   ├── ThreeConfig.tsx  # 3D overlay settings
│   │   │   └── JobStatus.tsx    # Render progress
│   │   ├── stores/
│   │   │   └── store.ts         # Single Zustand store
│   │   ├── api.ts               # API client
│   │   └── App.tsx
│   ├── package.json
│   └── vite.config.ts
│
├── backend/                     # FastAPI
│   ├── app/
│   │   ├── main.py              # FastAPI app + routes
│   │   ├── render.py            # Render pipeline logic
│   │   ├── moviepy_ops.py       # MoviePy operations
│   │   ├── remotion_ops.py      # Remotion CLI wrapper
│   │   └── models.py            # Pydantic models
│   └── requirements.txt
│
├── remotion/                    # Remotion project (not a service)
│   ├── src/
│   │   ├── Root.tsx
│   │   ├── ThreeOverlay.tsx     # Three.js composition
│   │   ├── TextAnimation.tsx
│   │   └── index.ts
│   ├── remotion.config.ts
│   └── package.json
│
├── storage/                     # All files live here
│   ├── uploads/                 # User uploads
│   ├── temp/                    # Processing temp files
│   └── outputs/                 # Final renders
│
└── run.sh                       # Start everything
```

---

## Startup Script

```bash
#!/bin/bash
# run.sh - Start the whole stack

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}Starting Video Pipeline...${NC}\n"

# Check dependencies
command -v ffmpeg >/dev/null 2>&1 || { echo -e "${RED}FFmpeg not found. Install with: brew install ffmpeg${NC}"; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo -e "${RED}Python not found${NC}"; exit 1; }
command -v node >/dev/null 2>&1 || { echo -e "${RED}Node.js not found${NC}"; exit 1; }

# Create storage directories
mkdir -p storage/{uploads,temp,outputs}

# Start backend
echo -e "${GREEN}Starting FastAPI backend...${NC}"
cd backend
source venv/bin/activate 2>/dev/null || python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt -q
uvicorn app.main:app --reload --port 8000 &
BACKEND_PID=$!
cd ..

# Start frontend
echo -e "${GREEN}Starting Vite frontend...${NC}"
cd frontend
npm install -q
npm run dev &
FRONTEND_PID=$!
cd ..

echo -e "\n${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}✓ Frontend:${NC} http://localhost:5173"
echo -e "${GREEN}✓ Backend:${NC}  http://localhost:8000"
echo -e "${GREEN}✓ API Docs:${NC} http://localhost:8000/docs"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "\nPress Ctrl+C to stop all services\n"

# Cleanup on exit
trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null" EXIT

# Wait
wait
```

---

## Core Implementation

### 1. FastAPI Backend (Single File to Start)

```python
# backend/app/main.py

from fastapi import FastAPI, UploadFile, BackgroundTasks, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import Optional
import uuid
import json
import asyncio
from pathlib import Path

from app.render import RenderPipeline

app = FastAPI(title="Video Pipeline API")

# CORS for local dev
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve output files
app.mount("/files", StaticFiles(directory="storage"), name="files")

# In-memory job tracking (swap for SQLite later if needed)
jobs: dict = {}

# ─────────────────────────────────────────────────────────────
# Models
# ─────────────────────────────────────────────────────────────

class Clip(BaseModel):
    id: str
    type: str  # video, audio, text, remotion
    source: Optional[str] = None
    start: float
    end: float
    props: Optional[dict] = {}

class Track(BaseModel):
    id: str
    type: str
    clips: list[Clip]

class Composition(BaseModel):
    name: str
    width: int = 1920
    height: int = 1080
    fps: int = 30
    tracks: list[Track]

class RenderRequest(BaseModel):
    composition: Composition
    output_name: Optional[str] = None

# ─────────────────────────────────────────────────────────────
# Routes
# ─────────────────────────────────────────────────────────────

@app.get("/")
def health():
    return {"status": "ok", "service": "video-pipeline"}


@app.post("/api/upload")
async def upload_file(file: UploadFile):
    """Upload a media file"""
    file_id = str(uuid.uuid4())[:8]
    ext = Path(file.filename).suffix
    filename = f"{file_id}{ext}"
    path = Path("storage/uploads") / filename
    
    with open(path, "wb") as f:
        content = await file.read()
        f.write(content)
    
    return {
        "id": file_id,
        "filename": filename,
        "path": f"/files/uploads/{filename}",
        "size": len(content)
    }


@app.get("/api/assets")
def list_assets():
    """List all uploaded assets"""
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


@app.post("/api/render")
async def start_render(request: RenderRequest, background_tasks: BackgroundTasks):
    """Start a render job"""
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
        request.composition.model_dump(),
        request.output_name
    )
    
    return {"job_id": job_id, "status": "queued"}


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str):
    """Get job status"""
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")
    return jobs[job_id]


@app.get("/api/jobs")
def list_jobs():
    """List all jobs"""
    return {"jobs": list(jobs.values())}


@app.get("/api/jobs/{job_id}/stream")
async def stream_job_progress(job_id: str):
    """Server-Sent Events for real-time progress"""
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
        media_type="text/event-stream"
    )


# ─────────────────────────────────────────────────────────────
# Background Render Task
# ─────────────────────────────────────────────────────────────

async def run_render(job_id: str, composition: dict, output_name: str = None):
    """Execute the render pipeline"""
    pipeline = RenderPipeline(job_id, composition, jobs)
    
    try:
        output_path = await pipeline.execute()
        jobs[job_id]["status"] = "complete"
        jobs[job_id]["progress"] = 100
        jobs[job_id]["output"] = f"/files/outputs/{Path(output_path).name}"
    except Exception as e:
        jobs[job_id]["status"] = "error"
        jobs[job_id]["error"] = str(e)
```

### 2. Render Pipeline

```python
# backend/app/render.py

import asyncio
import subprocess
from pathlib import Path
from app.moviepy_ops import process_moviepy_tracks
from app.remotion_ops import render_remotion_tracks

class RenderPipeline:
    def __init__(self, job_id: str, composition: dict, jobs_ref: dict):
        self.job_id = job_id
        self.composition = composition
        self.jobs = jobs_ref
        self.temp_dir = Path(f"storage/temp/{job_id}")
        self.temp_dir.mkdir(parents=True, exist_ok=True)
    
    def update(self, stage: str, progress: int):
        """Update job status"""
        self.jobs[self.job_id].update({
            "stage": stage,
            "progress": progress,
            "status": "processing"
        })
    
    async def execute(self) -> str:
        """Run the full pipeline"""
        
        # 1. Analyze tracks
        self.update("analyzing", 5)
        moviepy_tracks = []
        remotion_tracks = []
        
        for track in self.composition["tracks"]:
            if track["type"] == "remotion":
                remotion_tracks.append(track)
            else:
                moviepy_tracks.append(track)
        
        outputs = []
        
        # 2. Process MoviePy tracks
        if moviepy_tracks:
            self.update("processing_video", 10)
            base_video = await process_moviepy_tracks(
                tracks=moviepy_tracks,
                settings=self.composition,
                output_path=self.temp_dir / "base.mp4",
                progress_callback=lambda p: self.update("processing_video", 10 + int(p * 40))
            )
            outputs.append(("base", base_video))
        
        # 3. Process Remotion tracks (if any)
        if remotion_tracks:
            self.update("rendering_3d", 50)
            overlay_video = await render_remotion_tracks(
                tracks=remotion_tracks,
                settings=self.composition,
                output_path=self.temp_dir / "overlay.mov",
                progress_callback=lambda p: self.update("rendering_3d", 50 + int(p * 30))
            )
            outputs.append(("overlay", overlay_video))
        
        # 4. Composite if needed
        self.update("compositing", 85)
        if len(outputs) > 1:
            final_path = await self.composite_layers(outputs)
        else:
            final_path = outputs[0][1]
        
        # 5. Move to outputs
        self.update("finalizing", 95)
        output_filename = f"{self.job_id}_final.mp4"
        output_path = Path("storage/outputs") / output_filename
        
        # Copy or move final file
        import shutil
        shutil.copy(final_path, output_path)
        
        # Cleanup temp
        shutil.rmtree(self.temp_dir, ignore_errors=True)
        
        return str(output_path)
    
    async def composite_layers(self, outputs: list) -> str:
        """Use FFmpeg to composite base + overlay"""
        base = next(p for t, p in outputs if t == "base")
        overlay = next(p for t, p in outputs if t == "overlay")
        
        output_path = self.temp_dir / "composited.mp4"
        
        cmd = [
            "ffmpeg", "-y",
            "-i", str(base),
            "-i", str(overlay),
            "-filter_complex", "[0:v][1:v]overlay=0:0:format=auto[out]",
            "-map", "[out]",
            "-map", "0:a?",
            "-c:v", "libx264",
            "-preset", "fast",
            "-crf", "18",
            "-c:a", "aac",
            str(output_path)
        ]
        
        process = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE
        )
        await process.communicate()
        
        return str(output_path)
```

### 3. MoviePy Operations

```python
# backend/app/moviepy_ops.py

import asyncio
from pathlib import Path
from moviepy import (
    VideoFileClip, TextClip, AudioFileClip,
    CompositeVideoClip, concatenate_videoclips,
    vfx
)

async def process_moviepy_tracks(
    tracks: list,
    settings: dict,
    output_path: Path,
    progress_callback=None
) -> str:
    """
    Process video, text, and audio tracks with MoviePy
    """
    width = settings.get("width", 1920)
    height = settings.get("height", 1080)
    fps = settings.get("fps", 30)
    
    all_clips = []
    audio_clips = []
    
    total_clips = sum(len(t["clips"]) for t in tracks)
    processed = 0
    
    for track in tracks:
        track_type = track["type"]
        
        for clip_data in track["clips"]:
            if track_type == "video":
                clip = process_video_clip(clip_data)
                all_clips.append(clip)
            
            elif track_type == "text":
                clip = process_text_clip(clip_data, width, height)
                all_clips.append(clip)
            
            elif track_type == "audio":
                clip = process_audio_clip(clip_data)
                audio_clips.append(clip)
            
            processed += 1
            if progress_callback:
                progress_callback(processed / total_clips * 0.8)
    
    # Composite all visual clips
    if all_clips:
        final = CompositeVideoClip(all_clips, size=(width, height))
    else:
        # Create blank if no video clips
        from moviepy import ColorClip
        duration = max(c.end for t in tracks for c in t.get("clips", []))
        final = ColorClip(size=(width, height), color=(0, 0, 0), duration=duration)
    
    # Add audio
    if audio_clips:
        from moviepy import CompositeAudioClip
        final = final.with_audio(CompositeAudioClip(audio_clips))
    
    # Export
    if progress_callback:
        progress_callback(0.9)
    
    # Run in thread pool to not block
    loop = asyncio.get_event_loop()
    await loop.run_in_executor(
        None,
        lambda: final.write_videofile(
            str(output_path),
            fps=fps,
            codec="libx264",
            audio_codec="aac",
            logger=None  # Suppress moviepy output
        )
    )
    
    if progress_callback:
        progress_callback(1.0)
    
    return str(output_path)


def process_video_clip(clip_data: dict):
    """Process a single video clip"""
    source = clip_data["source"]
    # Handle both /files/uploads/... URLs and direct paths
    if source.startswith("/files/"):
        source = "storage" + source[6:]  # /files/uploads/x.mp4 -> storage/uploads/x.mp4
    
    clip = VideoFileClip(source)
    
    # Trim to in/out points if specified
    in_point = clip_data.get("props", {}).get("inPoint", 0)
    out_point = clip_data.get("props", {}).get("outPoint", clip.duration)
    clip = clip.subclipped(in_point, out_point)
    
    # Apply effects
    for effect in clip_data.get("props", {}).get("effects", []):
        clip = apply_video_effect(clip, effect)
    
    # Position in timeline
    clip = clip.with_start(clip_data["start"])
    
    return clip


def process_text_clip(clip_data: dict, width: int, height: int):
    """Process a text overlay clip"""
    props = clip_data.get("props", {})
    
    text_clip = TextClip(
        text=props.get("text", ""),
        font=props.get("font", "Arial"),
        font_size=props.get("fontSize", 48),
        color=props.get("color", "white"),
        stroke_color=props.get("strokeColor"),
        stroke_width=props.get("strokeWidth", 0),
    )
    
    # Position
    position = props.get("position", "center")
    text_clip = text_clip.with_position(position)
    
    # Timing
    duration = clip_data["end"] - clip_data["start"]
    text_clip = text_clip.with_duration(duration)
    text_clip = text_clip.with_start(clip_data["start"])
    
    # Effects
    for effect in props.get("effects", []):
        text_clip = apply_text_effect(text_clip, effect)
    
    return text_clip


def process_audio_clip(clip_data: dict):
    """Process an audio clip"""
    source = clip_data["source"]
    if source.startswith("/files/"):
        source = "storage" + source[6:]
    
    clip = AudioFileClip(source)
    
    props = clip_data.get("props", {})
    
    # Volume adjustment
    volume = props.get("volume", 1.0)
    if volume != 1.0:
        clip = clip.with_effects([afx.MultiplyVolume(volume)])
    
    # Timing
    clip = clip.with_start(clip_data["start"])
    
    return clip


def apply_video_effect(clip, effect: dict):
    """Apply a video effect"""
    effect_type = effect.get("type")
    
    if effect_type == "fadeIn":
        duration = effect.get("duration", 1)
        return clip.with_effects([vfx.FadeIn(duration)])
    
    elif effect_type == "fadeOut":
        duration = effect.get("duration", 1)
        return clip.with_effects([vfx.FadeOut(duration)])
    
    elif effect_type == "resize":
        scale = effect.get("scale", 1.0)
        return clip.resized(scale)
    
    return clip


def apply_text_effect(clip, effect: dict):
    """Apply text-specific effects"""
    effect_type = effect.get("type")
    
    if effect_type == "fadeIn":
        duration = effect.get("duration", 0.5)
        return clip.with_effects([vfx.FadeIn(duration)])
    
    elif effect_type == "fadeOut":
        duration = effect.get("duration", 0.5)
        return clip.with_effects([vfx.FadeOut(duration)])
    
    return clip
```

### 4. Remotion Operations

```python
# backend/app/remotion_ops.py

import asyncio
import subprocess
import json
from pathlib import Path

async def render_remotion_tracks(
    tracks: list,
    settings: dict,
    output_path: Path,
    progress_callback=None
) -> str:
    """
    Render Remotion compositions via CLI
    """
    # For each remotion clip, we call the Remotion CLI
    # This assumes the remotion/ folder is set up
    
    remotion_project = Path("remotion")
    
    for track in tracks:
        for clip_data in track["clips"]:
            composition_id = clip_data.get("props", {}).get("compositionId", "ThreeOverlay")
            
            # Build input props JSON
            input_props = json.dumps({
                **clip_data.get("props", {}),
                "width": settings.get("width", 1920),
                "height": settings.get("height", 1080),
                "durationInFrames": int((clip_data["end"] - clip_data["start"]) * settings.get("fps", 30)),
            })
            
            cmd = [
                "npx", "remotion", "render",
                str(remotion_project / "src" / "index.ts"),
                composition_id,
                str(output_path),
                "--props", input_props,
                "--codec", "prores",
                "--prores-profile", "4444",  # Supports alpha
                "--log", "error"
            ]
            
            process = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                cwd=str(remotion_project)
            )
            
            stdout, stderr = await process.communicate()
            
            if process.returncode != 0:
                raise RuntimeError(f"Remotion render failed: {stderr.decode()}")
            
            if progress_callback:
                progress_callback(1.0)
    
    return str(output_path)
```

### 5. Remotion Three.js Composition

```tsx
// remotion/src/ThreeOverlay.tsx

import { ThreeCanvas } from "@remotion/three";
import { useCurrentFrame, useVideoConfig, spring, interpolate } from "remotion";
import { useRef } from "react";
import * as THREE from "three";

// Main composition that gets rendered
export const ThreeOverlay: React.FC<{
  text?: string;
  animation?: "rotate" | "bounce" | "pulse";
  color?: string;
  position?: { x: number; y: number };
}> = ({
  text = "Hello",
  animation = "rotate",
  color = "#00ff88",
  position = { x: 0.5, y: 0.5 },
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();

  // Smooth entrance animation
  const entrance = spring({
    frame,
    fps,
    config: { damping: 50, stiffness: 100 },
  });

  // Exit animation
  const exit = spring({
    frame: frame - (durationInFrames - 15),
    fps,
    config: { damping: 50 },
  });
  const exitScale = interpolate(exit, [0, 1], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const scale = entrance * exitScale;

  // Animation-specific rotation
  const getRotation = (): [number, number, number] => {
    switch (animation) {
      case "rotate":
        return [0, frame * 0.03, 0];
      case "bounce":
        return [Math.sin(frame * 0.1) * 0.3, frame * 0.02, 0];
      case "pulse":
        return [0, 0, 0];
      default:
        return [0, 0, 0];
    }
  };

  const getPulseScale = () => {
    if (animation === "pulse") {
      return 1 + Math.sin(frame * 0.15) * 0.1;
    }
    return 1;
  };

  return (
    <ThreeCanvas
      width={width}
      height={height}
      camera={{ position: [0, 0, 5], fov: 75 }}
      style={{ backgroundColor: "transparent" }}
    >
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 5, 5]} intensity={1} />
      <pointLight position={[-5, -5, -5]} intensity={0.5} />

      <group
        position={[
          (position.x - 0.5) * 8,
          (position.y - 0.5) * 4,
          0,
        ]}
        rotation={getRotation()}
        scale={scale * getPulseScale()}
      >
        {/* Main 3D object */}
        <mesh>
          <boxGeometry args={[2, 2, 2]} />
          <meshStandardMaterial
            color={color}
            metalness={0.3}
            roughness={0.4}
          />
        </mesh>

        {/* Wireframe overlay */}
        <mesh>
          <boxGeometry args={[2.1, 2.1, 2.1]} />
          <meshBasicMaterial color={color} wireframe transparent opacity={0.3} />
        </mesh>
      </group>
    </ThreeCanvas>
  );
};
```

```tsx
// remotion/src/Root.tsx

import { Composition } from "remotion";
import { ThreeOverlay } from "./ThreeOverlay";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="ThreeOverlay"
        component={ThreeOverlay}
        durationInFrames={150}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          text: "Hello",
          animation: "rotate",
          color: "#00ff88",
          position: { x: 0.5, y: 0.5 },
        }}
      />
    </>
  );
};
```

### 6. Frontend Zustand Store

```typescript
// frontend/src/stores/store.ts

import { create } from "zustand";
import { nanoid } from "nanoid";

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

interface Clip {
  id: string;
  type: "video" | "audio" | "text" | "remotion";
  source?: string;
  start: number;
  end: number;
  props: Record<string, any>;
}

interface Track {
  id: string;
  type: string;
  name: string;
  clips: Clip[];
}

interface Job {
  id: string;
  status: "queued" | "processing" | "complete" | "error";
  progress: number;
  stage: string;
  output?: string;
  error?: string;
}

interface Store {
  // Project
  projectName: string;
  width: number;
  height: number;
  fps: number;
  tracks: Track[];
  
  // UI state
  selectedClipId: string | null;
  currentTime: number;
  
  // Jobs
  jobs: Job[];
  
  // Actions
  setProjectName: (name: string) => void;
  addTrack: (type: string) => void;
  removeTrack: (trackId: string) => void;
  addClip: (trackId: string, clip: Omit<Clip, "id">) => void;
  updateClip: (clipId: string, updates: Partial<Clip>) => void;
  removeClip: (clipId: string) => void;
  selectClip: (clipId: string | null) => void;
  setCurrentTime: (time: number) => void;
  
  // Job actions
  addJob: (job: Job) => void;
  updateJob: (jobId: string, updates: Partial<Job>) => void;
  
  // Export
  getComposition: () => object;
}

// ─────────────────────────────────────────────────────────────
// Store
// ─────────────────────────────────────────────────────────────

export const useStore = create<Store>((set, get) => ({
  // Initial state
  projectName: "Untitled",
  width: 1920,
  height: 1080,
  fps: 30,
  tracks: [
    { id: "track-1", type: "video", name: "Video 1", clips: [] },
    { id: "track-2", type: "text", name: "Text", clips: [] },
    { id: "track-3", type: "audio", name: "Audio", clips: [] },
  ],
  selectedClipId: null,
  currentTime: 0,
  jobs: [],

  // Project actions
  setProjectName: (name) => set({ projectName: name }),

  addTrack: (type) =>
    set((state) => ({
      tracks: [
        ...state.tracks,
        {
          id: nanoid(8),
          type,
          name: `${type.charAt(0).toUpperCase() + type.slice(1)} ${state.tracks.length + 1}`,
          clips: [],
        },
      ],
    })),

  removeTrack: (trackId) =>
    set((state) => ({
      tracks: state.tracks.filter((t) => t.id !== trackId),
    })),

  addClip: (trackId, clip) =>
    set((state) => ({
      tracks: state.tracks.map((track) =>
        track.id === trackId
          ? { ...track, clips: [...track.clips, { ...clip, id: nanoid(8) }] }
          : track
      ),
    })),

  updateClip: (clipId, updates) =>
    set((state) => ({
      tracks: state.tracks.map((track) => ({
        ...track,
        clips: track.clips.map((clip) =>
          clip.id === clipId ? { ...clip, ...updates } : clip
        ),
      })),
    })),

  removeClip: (clipId) =>
    set((state) => ({
      tracks: state.tracks.map((track) => ({
        ...track,
        clips: track.clips.filter((c) => c.id !== clipId),
      })),
      selectedClipId: state.selectedClipId === clipId ? null : state.selectedClipId,
    })),

  selectClip: (clipId) => set({ selectedClipId: clipId }),
  
  setCurrentTime: (time) => set({ currentTime: time }),

  // Job actions
  addJob: (job) =>
    set((state) => ({
      jobs: [job, ...state.jobs],
    })),

  updateJob: (jobId, updates) =>
    set((state) => ({
      jobs: state.jobs.map((job) =>
        job.id === jobId ? { ...job, ...updates } : job
      ),
    })),

  // Export composition for API
  getComposition: () => {
    const state = get();
    return {
      name: state.projectName,
      width: state.width,
      height: state.height,
      fps: state.fps,
      tracks: state.tracks,
    };
  },
}));
```

### 7. API Client

```typescript
// frontend/src/api.ts

const API_BASE = "http://localhost:8000";

export const api = {
  // Upload a file
  async upload(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    
    const res = await fetch(`${API_BASE}/api/upload`, {
      method: "POST",
      body: formData,
    });
    return res.json();
  },

  // List assets
  async getAssets() {
    const res = await fetch(`${API_BASE}/api/assets`);
    return res.json();
  },

  // Start render
  async startRender(composition: object) {
    const res = await fetch(`${API_BASE}/api/render`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ composition }),
    });
    return res.json();
  },

  // Get job status
  async getJob(jobId: string) {
    const res = await fetch(`${API_BASE}/api/jobs/${jobId}`);
    return res.json();
  },

  // Stream job progress (SSE)
  streamJob(jobId: string, onProgress: (data: any) => void) {
    const eventSource = new EventSource(`${API_BASE}/api/jobs/${jobId}/stream`);
    
    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      onProgress(data);
      
      if (data.status === "complete" || data.status === "error") {
        eventSource.close();
      }
    };
    
    eventSource.onerror = () => {
      eventSource.close();
    };
    
    return () => eventSource.close();
  },
};
```

---

## Dependencies

### Backend (requirements.txt)

```
fastapi>=0.109.0
uvicorn[standard]>=0.27.0
python-multipart>=0.0.6
moviepy>=2.0.0
pydantic>=2.0.0
```

### Frontend (package.json)

```json
{
  "name": "video-pipeline-frontend",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build"
  },
  "dependencies": {
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "zustand": "^4.5.0",
    "nanoid": "^5.0.0"
  },
  "devDependencies": {
    "@types/react": "^18.2.0",
    "@types/react-dom": "^18.2.0",
    "@vitejs/plugin-react": "^4.2.0",
    "typescript": "^5.3.0",
    "vite": "^5.0.0"
  }
}
```

### Remotion (package.json)

```json
{
  "name": "video-pipeline-remotion",
  "private": true,
  "scripts": {
    "studio": "remotion studio",
    "render": "remotion render"
  },
  "dependencies": {
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "remotion": "^4.0.0",
    "@remotion/cli": "^4.0.0",
    "@remotion/three": "^4.0.0",
    "@react-three/fiber": "^8.15.0",
    "three": "^0.160.0"
  },
  "devDependencies": {
    "@types/react": "^18.2.0",
    "@types/three": "^0.160.0",
    "typescript": "^5.3.0"
  }
}
```

---

## Quick Start

```bash
# 1. Clone/create project
mkdir video-pipeline && cd video-pipeline

# 2. Setup backend
mkdir -p backend/app storage/{uploads,temp,outputs}
cd backend
python3 -m venv venv
source venv/bin/activate
pip install fastapi uvicorn python-multipart moviepy pydantic
# Create files from above...
cd ..

# 3. Setup frontend
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install zustand nanoid
# Create files from above...
cd ..

# 4. Setup Remotion
npx create-video@latest remotion --template three
cd remotion
npm install
# Modify compositions...
cd ..

# 5. Run it
chmod +x run.sh
./run.sh
```

---

## What Claude Code Can Generate

Given this architecture, ask Claude Code to:

1. **"Add a clip to the timeline"** → Updates Zustand store + API call
2. **"Create a particle effect overlay"** → New Remotion composition
3. **"Add crossfade transition support"** → MoviePy effect function
4. **"Add progress bar to UI"** → React component using SSE stream
5. **"Support GIF export"** → Add FFmpeg output option

---

## Summary: What Changed

| Before | After |
|--------|-------|
| Docker Compose | Native processes |
| Celery + Redis | FastAPI BackgroundTasks |
| Remotion Express server | Remotion CLI subprocess |
| WebSocket | Server-Sent Events (simpler) |
| 4 terminals | 2 terminals |
| Complex orchestration | Direct function calls |

**Same capability. Half the complexity. Faster iteration.**
