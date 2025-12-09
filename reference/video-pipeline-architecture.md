# Video Production Pipeline Architecture

## Overview

A full-stack video composition and rendering system combining:
- **MoviePy** (Python) for rapid video composition
- **Remotion + Three.js** (Node.js) for 3D graphics overlays
- **React + Zustand + Vite** for frontend UI
- **FastAPI** for orchestration and API

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              FRONTEND                                        │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  React + Vite + Zustand                                              │   │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐               │   │
│  │  │  Timeline    │  │  Preview     │  │  Asset       │               │   │
│  │  │  Editor      │  │  Player      │  │  Manager     │               │   │
│  │  └──────────────┘  └──────────────┘  └──────────────┘               │   │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐               │   │
│  │  │  3D Scene    │  │  Job Queue   │  │  Export      │               │   │
│  │  │  Configurator│  │  Monitor     │  │  Settings    │               │   │
│  │  └──────────────┘  └──────────────┘  └──────────────┘               │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    │ REST API + WebSocket
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           ORCHESTRATION LAYER                                │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  FastAPI (Python)                                                    │   │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐               │   │
│  │  │  /api/jobs   │  │  /api/assets │  │  /api/render │               │   │
│  │  │  Job CRUD    │  │  Upload/List │  │  Trigger     │               │   │
│  │  └──────────────┘  └──────────────┘  └──────────────┘               │   │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐               │   │
│  │  │  /ws/progress│  │  /api/preview│  │  /api/comps  │               │   │
│  │  │  Real-time   │  │  Quick render│  │  Compositions│               │   │
│  │  └──────────────┘  └──────────────┘  └──────────────┘               │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                    ┌───────────────┴───────────────┐
                    ▼                               ▼
┌───────────────────────────────┐   ┌───────────────────────────────────────┐
│     PYTHON WORKER POOL        │   │         NODE.JS RENDER SERVICE        │
│  ┌─────────────────────────┐  │   │  ┌─────────────────────────────────┐  │
│  │  Celery + Redis         │  │   │  │  Express + Remotion             │  │
│  │  ┌───────────────────┐  │  │   │  │  ┌─────────────────────────┐    │  │
│  │  │  MoviePy Tasks    │  │  │   │  │  │  @remotion/renderer     │    │  │
│  │  │  - cut/trim       │  │  │   │  │  │  - renderMedia()        │    │  │
│  │  │  - concatenate    │  │  │   │  │  │  - renderFrames()       │    │  │
│  │  │  - text overlay   │  │  │   │  │  └─────────────────────────┘    │  │
│  │  │  - transitions    │  │  │   │  │  ┌─────────────────────────┐    │  │
│  │  │  - audio mix      │  │  │   │  │  │  Three.js Compositions  │    │  │
│  │  │  - effects        │  │  │   │  │  │  - 3D overlays          │    │  │
│  │  └───────────────────┘  │  │   │  │  │  - particle effects     │    │  │
│  │  ┌───────────────────┐  │  │   │  │  │  - animated graphics    │    │  │
│  │  │  FFmpeg Tasks     │  │  │   │  │  └─────────────────────────┘    │  │
│  │  │  - encode         │  │  │   │  └─────────────────────────────────┘  │
│  │  │  - transcode      │  │  │   │  ┌─────────────────────────────────┐  │
│  │  │  - mux            │  │  │   │  │  Bull Queue (Redis)             │  │
│  │  └───────────────────┘  │  │   │  │  - Job management               │  │
│  └─────────────────────────┘  │   │  │  - Progress tracking            │  │
└───────────────────────────────┘   │  └─────────────────────────────────┘  │
                                    └───────────────────────────────────────┘
                    │                               │
                    └───────────────┬───────────────┘
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                            SHARED STORAGE                                    │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  Local Filesystem / S3 / MinIO                                       │   │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐               │   │
│  │  │  /uploads    │  │  /processing │  │  /outputs    │               │   │
│  │  │  Raw assets  │  │  Temp files  │  │  Final videos│               │   │
│  │  └──────────────┘  └──────────────┘  └──────────────┘               │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Project Structure

```
video-pipeline/
├── frontend/                     # React + Vite + Zustand
│   ├── src/
│   │   ├── components/
│   │   │   ├── Timeline/         # Timeline editor components
│   │   │   ├── Preview/          # Video preview player
│   │   │   ├── Assets/           # Asset manager
│   │   │   ├── ThreeConfig/      # 3D scene configurator
│   │   │   └── JobMonitor/       # Render queue UI
│   │   ├── stores/
│   │   │   ├── projectStore.ts   # Zustand - project state
│   │   │   ├── timelineStore.ts  # Zustand - timeline state
│   │   │   ├── jobStore.ts       # Zustand - job queue state
│   │   │   └── assetStore.ts     # Zustand - assets state
│   │   ├── api/
│   │   │   └── client.ts         # API client
│   │   ├── hooks/
│   │   │   └── useWebSocket.ts   # Real-time updates
│   │   └── types/
│   │       └── composition.ts    # Shared types
│   ├── package.json
│   └── vite.config.ts
│
├── backend/                      # FastAPI orchestration
│   ├── app/
│   │   ├── main.py              # FastAPI app
│   │   ├── api/
│   │   │   ├── routes/
│   │   │   │   ├── jobs.py      # Job management
│   │   │   │   ├── assets.py    # Asset upload/management
│   │   │   │   ├── render.py    # Render triggers
│   │   │   │   ├── preview.py   # Quick preview generation
│   │   │   │   └── compositions.py
│   │   │   └── websocket.py     # WebSocket for progress
│   │   ├── services/
│   │   │   ├── orchestrator.py  # Pipeline orchestration
│   │   │   ├── moviepy_service.py
│   │   │   └── remotion_service.py
│   │   ├── models/
│   │   │   ├── job.py
│   │   │   ├── composition.py
│   │   │   └── asset.py
│   │   ├── workers/
│   │   │   ├── celery_app.py    # Celery configuration
│   │   │   └── tasks/
│   │   │       ├── moviepy_tasks.py
│   │   │       └── ffmpeg_tasks.py
│   │   └── config.py
│   ├── requirements.txt
│   └── Dockerfile
│
├── remotion-service/             # Node.js Remotion renderer
│   ├── src/
│   │   ├── server.ts            # Express server
│   │   ├── renderer.ts          # Remotion render logic
│   │   ├── queue.ts             # Bull queue
│   │   └── compositions/        # Remotion compositions
│   │       ├── index.ts
│   │       ├── ThreeOverlay.tsx # Three.js overlay comp
│   │       ├── TextAnimation.tsx
│   │       └── ParticleEffect.tsx
│   ├── remotion/                # Remotion project files
│   │   ├── Root.tsx
│   │   └── index.ts
│   ├── package.json
│   └── Dockerfile
│
├── shared/                       # Shared resources
│   ├── composition-schema.json  # JSON schema for compositions
│   └── types/                   # Shared TypeScript types
│
├── storage/                      # Mounted volume
│   ├── uploads/
│   ├── processing/
│   └── outputs/
│
├── docker-compose.yml
└── README.md
```

---

## Core Data Model: Composition Schema

The composition schema is the contract between all services. Both MoviePy and Remotion consume this format.

```json
{
  "$schema": "composition-schema.json",
  "id": "comp_abc123",
  "name": "My Video Project",
  "settings": {
    "width": 1920,
    "height": 1080,
    "fps": 30,
    "duration": 120
  },
  "timeline": {
    "tracks": [
      {
        "id": "track_video_1",
        "type": "video",
        "clips": [
          {
            "id": "clip_1",
            "source": "/uploads/intro.mp4",
            "start": 0,
            "end": 30,
            "inPoint": 0,
            "outPoint": 30,
            "effects": [
              { "type": "fadeIn", "duration": 1 },
              { "type": "fadeOut", "duration": 1 }
            ]
          }
        ]
      },
      {
        "id": "track_overlay_3d",
        "type": "remotion",
        "clips": [
          {
            "id": "overlay_1",
            "compositionId": "ThreeOverlay",
            "start": 5,
            "end": 25,
            "props": {
              "text": "Welcome!",
              "model": "/uploads/logo.glb",
              "animation": "rotate",
              "position": { "x": 0.8, "y": 0.1 }
            }
          }
        ]
      },
      {
        "id": "track_text",
        "type": "text",
        "clips": [
          {
            "id": "text_1",
            "content": "Subscribe Now!",
            "start": 10,
            "end": 20,
            "style": {
              "font": "Arial",
              "size": 48,
              "color": "#ffffff",
              "position": "bottom-center"
            },
            "effects": [
              { "type": "typewriter", "speed": 0.1 }
            ]
          }
        ]
      },
      {
        "id": "track_audio_1",
        "type": "audio",
        "clips": [
          {
            "id": "audio_1",
            "source": "/uploads/bgm.mp3",
            "start": 0,
            "end": 120,
            "volume": 0.7
          }
        ]
      }
    ]
  },
  "renderSettings": {
    "codec": "h264",
    "quality": "high",
    "format": "mp4"
  }
}
```

---

## Pipeline Execution Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    RENDER PIPELINE STAGES                        │
└─────────────────────────────────────────────────────────────────┘

User submits composition
         │
         ▼
┌─────────────────────────────────────────────────────────────────┐
│  STAGE 1: VALIDATION & PLANNING                                  │
│  FastAPI orchestrator analyzes composition                       │
│  - Validates all asset references exist                         │
│  - Identifies which tracks need MoviePy vs Remotion             │
│  - Creates execution plan with dependencies                     │
└─────────────────────────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────────────┐
│  STAGE 2: PARALLEL PROCESSING                                    │
│                                                                  │
│  ┌─────────────────────┐     ┌─────────────────────┐            │
│  │  MoviePy Worker     │     │  Remotion Worker    │            │
│  │                     │     │                     │            │
│  │  • Process video    │     │  • Render 3D        │            │
│  │    tracks           │     │    overlays         │            │
│  │  • Apply effects    │     │  • Export as        │            │
│  │  • Add text layers  │     │    ProRes+Alpha    │            │
│  │  • Export base.mp4  │     │  • overlay.mov      │            │
│  └─────────────────────┘     └─────────────────────┘            │
│            │                           │                         │
│            └───────────┬───────────────┘                         │
│                        ▼                                         │
└─────────────────────────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────────────┐
│  STAGE 3: COMPOSITING                                            │
│  FFmpeg combines all layers                                      │
│  - base.mp4 (from MoviePy)                                      │
│  - overlay.mov with alpha (from Remotion)                       │
│  - Audio tracks                                                 │
│  → final_output.mp4                                             │
└─────────────────────────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────────────┐
│  STAGE 4: DELIVERY                                               │
│  - Move to /outputs                                             │
│  - Generate thumbnail                                           │
│  - Notify frontend via WebSocket                                │
│  - Cleanup temp files                                           │
└─────────────────────────────────────────────────────────────────┘
```

---

## Key Implementation Files

### 1. FastAPI Orchestrator

```python
# backend/app/services/orchestrator.py

from celery import chain, group
from app.workers.tasks import moviepy_tasks, ffmpeg_tasks
from app.services.remotion_service import RemotionService

class RenderOrchestrator:
    def __init__(self):
        self.remotion = RemotionService()
    
    async def execute_render(self, composition: dict, job_id: str):
        """
        Orchestrate the full render pipeline
        """
        plan = self._analyze_composition(composition)
        
        # Create parallel task groups
        tasks = []
        
        # MoviePy tasks for video/text tracks
        if plan["moviepy_tracks"]:
            moviepy_task = moviepy_tasks.process_tracks.s(
                job_id=job_id,
                tracks=plan["moviepy_tracks"],
                settings=composition["settings"]
            )
            tasks.append(moviepy_task)
        
        # Remotion tasks for 3D overlays
        if plan["remotion_tracks"]:
            remotion_task = self._trigger_remotion_render(
                job_id=job_id,
                tracks=plan["remotion_tracks"],
                settings=composition["settings"]
            )
            tasks.append(remotion_task)
        
        # Execute in parallel, then composite
        pipeline = chain(
            group(*tasks),
            ffmpeg_tasks.composite_layers.s(job_id=job_id),
            ffmpeg_tasks.finalize_output.s(job_id=job_id)
        )
        
        return pipeline.apply_async()
    
    def _analyze_composition(self, composition: dict) -> dict:
        """Separate tracks by processing engine"""
        plan = {
            "moviepy_tracks": [],
            "remotion_tracks": [],
            "audio_tracks": []
        }
        
        for track in composition["timeline"]["tracks"]:
            if track["type"] == "remotion":
                plan["remotion_tracks"].append(track)
            elif track["type"] == "audio":
                plan["audio_tracks"].append(track)
            else:
                plan["moviepy_tracks"].append(track)
        
        return plan
    
    async def _trigger_remotion_render(self, job_id, tracks, settings):
        """Call Remotion service"""
        return await self.remotion.render({
            "jobId": job_id,
            "tracks": tracks,
            "settings": settings,
            "outputFormat": "prores",  # For alpha channel
            "transparent": True
        })
```

### 2. MoviePy Worker Tasks

```python
# backend/app/workers/tasks/moviepy_tasks.py

from celery import shared_task
from moviepy import (
    VideoFileClip, TextClip, CompositeVideoClip,
    concatenate_videoclips, AudioFileClip
)
import os

@shared_task(bind=True)
def process_tracks(self, job_id: str, tracks: list, settings: dict):
    """
    Process video and text tracks with MoviePy
    """
    width, height = settings["width"], settings["height"]
    fps = settings["fps"]
    
    video_clips = []
    
    for track in tracks:
        if track["type"] == "video":
            clips = process_video_track(track, settings)
            video_clips.extend(clips)
        elif track["type"] == "text":
            clips = process_text_track(track, settings)
            video_clips.extend(clips)
    
    # Composite all clips
    final = CompositeVideoClip(video_clips, size=(width, height))
    
    output_path = f"/storage/processing/{job_id}/base.mp4"
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    
    final.write_videofile(
        output_path,
        fps=fps,
        codec="libx264",
        audio_codec="aac"
    )
    
    # Report progress via Celery
    self.update_state(state="PROGRESS", meta={"stage": "moviepy_complete"})
    
    return {"base_video": output_path}


def process_video_track(track: dict, settings: dict) -> list:
    """Process a video track's clips"""
    clips = []
    
    for clip_data in track["clips"]:
        clip = VideoFileClip(clip_data["source"])
        
        # Trim to in/out points
        clip = clip.subclipped(
            clip_data.get("inPoint", 0),
            clip_data.get("outPoint", clip.duration)
        )
        
        # Apply effects
        for effect in clip_data.get("effects", []):
            clip = apply_effect(clip, effect)
        
        # Position in timeline
        clip = clip.with_start(clip_data["start"])
        clips.append(clip)
    
    return clips


def process_text_track(track: dict, settings: dict) -> list:
    """Process text overlay track"""
    clips = []
    
    for clip_data in track["clips"]:
        style = clip_data.get("style", {})
        
        text_clip = TextClip(
            text=clip_data["content"],
            font=style.get("font", "Arial"),
            font_size=style.get("size", 48),
            color=style.get("color", "white")
        )
        
        # Position
        position = style.get("position", "center")
        text_clip = text_clip.with_position(position)
        
        # Duration and timing
        duration = clip_data["end"] - clip_data["start"]
        text_clip = text_clip.with_duration(duration)
        text_clip = text_clip.with_start(clip_data["start"])
        
        # Apply effects
        for effect in clip_data.get("effects", []):
            text_clip = apply_text_effect(text_clip, effect)
        
        clips.append(text_clip)
    
    return clips


def apply_effect(clip, effect: dict):
    """Apply video effects"""
    effect_type = effect["type"]
    
    if effect_type == "fadeIn":
        return clip.with_effects([vfx.FadeIn(effect["duration"])])
    elif effect_type == "fadeOut":
        return clip.with_effects([vfx.FadeOut(effect["duration"])])
    elif effect_type == "crossfade":
        return clip.crossfadein(effect["duration"])
    
    return clip
```

### 3. Remotion Service (Node.js)

```typescript
// remotion-service/src/renderer.ts

import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import path from "path";

interface RenderRequest {
  jobId: string;
  tracks: any[];
  settings: {
    width: number;
    height: number;
    fps: number;
    duration: number;
  };
  outputFormat: string;
  transparent: boolean;
}

export async function renderRemotionOverlay(request: RenderRequest): Promise<string> {
  const { jobId, tracks, settings } = request;
  
  // Bundle the Remotion project
  const bundleLocation = await bundle({
    entryPoint: path.resolve("./remotion/index.ts"),
    webpackOverride: (config) => config,
  });
  
  // Process each Remotion track
  const outputs: string[] = [];
  
  for (const track of tracks) {
    for (const clip of track.clips) {
      const composition = await selectComposition({
        serveUrl: bundleLocation,
        id: clip.compositionId,
        inputProps: {
          ...clip.props,
          width: settings.width,
          height: settings.height,
        },
      });
      
      const outputPath = `/storage/processing/${jobId}/overlay_${clip.id}.mov`;
      
      await renderMedia({
        composition,
        serveUrl: bundleLocation,
        codec: "prores",
        proResProfile: "4444", // Supports alpha
        outputLocation: outputPath,
        inputProps: clip.props,
        onProgress: ({ progress }) => {
          // Report progress back to FastAPI via HTTP or Redis
          reportProgress(jobId, clip.id, progress);
        },
      });
      
      outputs.push(outputPath);
    }
  }
  
  return outputs[0]; // Or composite multiple overlays
}
```

### 4. Three.js Composition (Remotion)

```tsx
// remotion-service/src/compositions/ThreeOverlay.tsx

import { ThreeCanvas } from "@remotion/three";
import { useCurrentFrame, useVideoConfig, spring } from "remotion";
import { useRef } from "react";
import * as THREE from "three";

interface ThreeOverlayProps {
  text: string;
  model?: string;
  animation: "rotate" | "bounce" | "float";
  position: { x: number; y: number };
}

export const ThreeOverlay: React.FC<ThreeOverlayProps> = ({
  text,
  model,
  animation,
  position,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  
  // Spring animation for smooth motion
  const scale = spring({
    frame,
    fps,
    config: { damping: 100 },
  });
  
  // Calculate rotation based on animation type
  const getRotation = () => {
    switch (animation) {
      case "rotate":
        return [0, frame * 0.02, 0];
      case "bounce":
        return [Math.sin(frame * 0.1) * 0.2, 0, 0];
      case "float":
        return [0, 0, Math.sin(frame * 0.05) * 0.1];
      default:
        return [0, 0, 0];
    }
  };
  
  return (
    <ThreeCanvas
      width={width}
      height={height}
      style={{ backgroundColor: "transparent" }}
    >
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 10, 5]} />
      
      <group
        position={[
          (position.x - 0.5) * 10,
          (position.y - 0.5) * 5,
          0,
        ]}
        rotation={getRotation() as [number, number, number]}
        scale={[scale, scale, scale]}
      >
        {/* 3D Text */}
        <Text3D text={text} />
        
        {/* Optional 3D Model */}
        {model && <ModelLoader url={model} />}
      </group>
    </ThreeCanvas>
  );
};

// Helper component for 3D text
const Text3D: React.FC<{ text: string }> = ({ text }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  
  return (
    <mesh ref={meshRef}>
      <boxGeometry args={[2, 0.5, 0.1]} />
      <meshStandardMaterial color="#00ff88" />
      {/* In production, use @react-three/drei's Text3D */}
    </mesh>
  );
};
```

### 5. FFmpeg Compositing Task

```python
# backend/app/workers/tasks/ffmpeg_tasks.py

from celery import shared_task
import subprocess
import os

@shared_task(bind=True)
def composite_layers(self, previous_results: list, job_id: str):
    """
    Composite MoviePy output with Remotion overlays using FFmpeg
    """
    base_video = None
    overlays = []
    
    for result in previous_results:
        if isinstance(result, dict):
            if "base_video" in result:
                base_video = result["base_video"]
            if "overlay" in result:
                overlays.append(result["overlay"])
    
    if not base_video:
        raise ValueError("No base video found")
    
    output_path = f"/storage/processing/{job_id}/composited.mp4"
    
    if overlays:
        # Build FFmpeg filter for overlay compositing
        filter_complex = build_overlay_filter(len(overlays))
        
        cmd = [
            "ffmpeg", "-y",
            "-i", base_video,
        ]
        
        for overlay in overlays:
            cmd.extend(["-i", overlay])
        
        cmd.extend([
            "-filter_complex", filter_complex,
            "-c:v", "libx264",
            "-preset", "fast",
            "-crf", "18",
            "-c:a", "aac",
            output_path
        ])
        
        subprocess.run(cmd, check=True)
    else:
        # No overlays, just copy
        os.rename(base_video, output_path)
    
    self.update_state(state="PROGRESS", meta={"stage": "composite_complete"})
    
    return {"composited": output_path}


def build_overlay_filter(num_overlays: int) -> str:
    """
    Build FFmpeg filter_complex for multiple overlays
    """
    if num_overlays == 1:
        return "[0:v][1:v]overlay=0:0:format=auto[out]"
    
    # Chain multiple overlays
    filters = []
    current = "[0:v]"
    
    for i in range(num_overlays):
        next_stream = f"[tmp{i}]" if i < num_overlays - 1 else "[out]"
        filters.append(f"{current}[{i+1}:v]overlay=0:0:format=auto{next_stream}")
        current = f"[tmp{i}]"
    
    return ";".join(filters)


@shared_task
def finalize_output(previous_result: dict, job_id: str):
    """
    Move final output and cleanup
    """
    composited = previous_result["composited"]
    final_path = f"/storage/outputs/{job_id}/final.mp4"
    
    os.makedirs(os.path.dirname(final_path), exist_ok=True)
    os.rename(composited, final_path)
    
    # Generate thumbnail
    thumbnail_path = f"/storage/outputs/{job_id}/thumbnail.jpg"
    subprocess.run([
        "ffmpeg", "-y",
        "-i", final_path,
        "-ss", "00:00:01",
        "-vframes", "1",
        "-q:v", "2",
        thumbnail_path
    ], check=True)
    
    # Cleanup processing directory
    processing_dir = f"/storage/processing/{job_id}"
    if os.path.exists(processing_dir):
        import shutil
        shutil.rmtree(processing_dir)
    
    return {
        "output": final_path,
        "thumbnail": thumbnail_path,
        "status": "complete"
    }
```

### 6. Frontend Store (Zustand)

```typescript
// frontend/src/stores/projectStore.ts

import { create } from "zustand";
import { immer } from "zustand/middleware/immer";

interface Clip {
  id: string;
  type: "video" | "audio" | "text" | "remotion";
  source?: string;
  start: number;
  end: number;
  props?: Record<string, any>;
}

interface Track {
  id: string;
  type: string;
  clips: Clip[];
}

interface ProjectState {
  id: string | null;
  name: string;
  settings: {
    width: number;
    height: number;
    fps: number;
    duration: number;
  };
  tracks: Track[];
  selectedClipId: string | null;
  
  // Actions
  setProject: (project: Partial<ProjectState>) => void;
  addTrack: (type: string) => void;
  addClip: (trackId: string, clip: Omit<Clip, "id">) => void;
  updateClip: (clipId: string, updates: Partial<Clip>) => void;
  removeClip: (clipId: string) => void;
  selectClip: (clipId: string | null) => void;
  getComposition: () => object;
}

export const useProjectStore = create<ProjectState>()(
  immer((set, get) => ({
    id: null,
    name: "Untitled Project",
    settings: {
      width: 1920,
      height: 1080,
      fps: 30,
      duration: 60,
    },
    tracks: [],
    selectedClipId: null,
    
    setProject: (project) =>
      set((state) => {
        Object.assign(state, project);
      }),
    
    addTrack: (type) =>
      set((state) => {
        state.tracks.push({
          id: `track_${Date.now()}`,
          type,
          clips: [],
        });
      }),
    
    addClip: (trackId, clip) =>
      set((state) => {
        const track = state.tracks.find((t) => t.id === trackId);
        if (track) {
          track.clips.push({
            id: `clip_${Date.now()}`,
            ...clip,
          });
        }
      }),
    
    updateClip: (clipId, updates) =>
      set((state) => {
        for (const track of state.tracks) {
          const clip = track.clips.find((c) => c.id === clipId);
          if (clip) {
            Object.assign(clip, updates);
            break;
          }
        }
      }),
    
    removeClip: (clipId) =>
      set((state) => {
        for (const track of state.tracks) {
          track.clips = track.clips.filter((c) => c.id !== clipId);
        }
      }),
    
    selectClip: (clipId) =>
      set((state) => {
        state.selectedClipId = clipId;
      }),
    
    // Export composition for rendering
    getComposition: () => {
      const state = get();
      return {
        id: state.id,
        name: state.name,
        settings: state.settings,
        timeline: {
          tracks: state.tracks,
        },
        renderSettings: {
          codec: "h264",
          quality: "high",
          format: "mp4",
        },
      };
    },
  }))
);
```

### 7. WebSocket Progress Handler

```python
# backend/app/api/websocket.py

from fastapi import WebSocket, WebSocketDisconnect
from typing import Dict, Set
import asyncio
import json

class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, Set[WebSocket]] = {}
    
    async def connect(self, websocket: WebSocket, job_id: str):
        await websocket.accept()
        if job_id not in self.active_connections:
            self.active_connections[job_id] = set()
        self.active_connections[job_id].add(websocket)
    
    def disconnect(self, websocket: WebSocket, job_id: str):
        if job_id in self.active_connections:
            self.active_connections[job_id].discard(websocket)
    
    async def broadcast_progress(self, job_id: str, progress: dict):
        if job_id in self.active_connections:
            message = json.dumps(progress)
            for connection in self.active_connections[job_id]:
                try:
                    await connection.send_text(message)
                except:
                    pass

manager = ConnectionManager()

# WebSocket endpoint
@router.websocket("/ws/jobs/{job_id}")
async def job_progress_websocket(websocket: WebSocket, job_id: str):
    await manager.connect(websocket, job_id)
    try:
        while True:
            # Keep connection alive, receive any client messages
            data = await websocket.receive_text()
            # Handle ping/pong or client commands
    except WebSocketDisconnect:
        manager.disconnect(websocket, job_id)
```

---

## Docker Compose Setup

```yaml
# docker-compose.yml

version: "3.8"

services:
  frontend:
    build: ./frontend
    ports:
      - "3000:3000"
    volumes:
      - ./frontend:/app
      - /app/node_modules
    environment:
      - VITE_API_URL=http://localhost:8000
    depends_on:
      - backend

  backend:
    build: ./backend
    ports:
      - "8000:8000"
    volumes:
      - ./backend:/app
      - ./storage:/storage
    environment:
      - REDIS_URL=redis://redis:6379
      - REMOTION_SERVICE_URL=http://remotion-service:3001
      - STORAGE_PATH=/storage
    depends_on:
      - redis
      - remotion-service

  celery-worker:
    build: ./backend
    command: celery -A app.workers.celery_app worker --loglevel=info
    volumes:
      - ./backend:/app
      - ./storage:/storage
    environment:
      - REDIS_URL=redis://redis:6379
      - STORAGE_PATH=/storage
    depends_on:
      - redis

  remotion-service:
    build: ./remotion-service
    ports:
      - "3001:3001"
    volumes:
      - ./remotion-service:/app
      - /app/node_modules
      - ./storage:/storage
    environment:
      - STORAGE_PATH=/storage
      - REDIS_URL=redis://redis:6379

  redis:
    image: redis:alpine
    ports:
      - "6379:6379"
    volumes:
      - redis-data:/data

volumes:
  redis-data:
```

---

## Quick Start Commands

```bash
# Clone and setup
git clone <repo>
cd video-pipeline

# Install dependencies
cd frontend && npm install && cd ..
cd backend && pip install -r requirements.txt && cd ..
cd remotion-service && npm install && cd ..

# Start with Docker
docker-compose up -d

# Or run locally for development
# Terminal 1: Backend
cd backend && uvicorn app.main:app --reload

# Terminal 2: Celery worker
cd backend && celery -A app.workers.celery_app worker --loglevel=info

# Terminal 3: Remotion service
cd remotion-service && npm run dev

# Terminal 4: Frontend
cd frontend && npm run dev
```

---

## API Endpoints Summary

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/assets/upload` | Upload video/audio/image assets |
| GET | `/api/assets` | List all assets |
| POST | `/api/compositions` | Create/save composition |
| GET | `/api/compositions/{id}` | Get composition |
| POST | `/api/render` | Trigger full render |
| POST | `/api/preview` | Generate quick preview (lower quality) |
| GET | `/api/jobs` | List all render jobs |
| GET | `/api/jobs/{id}` | Get job status |
| DELETE | `/api/jobs/{id}` | Cancel job |
| WS | `/ws/jobs/{id}` | Real-time progress updates |

---

## Key Benefits of This Architecture

1. **Separation of Concerns**
   - MoviePy handles what it's best at: video manipulation, text, effects
   - Remotion handles what it's best at: React-based animations, Three.js

2. **Parallel Processing**
   - MoviePy and Remotion render simultaneously
   - FFmpeg composites at the end

3. **Scalability**
   - Celery workers can scale horizontally
   - Remotion can use Lambda for burst capacity

4. **Real-time Feedback**
   - WebSocket provides live progress updates
   - Each stage reports independently

5. **Flexibility**
   - JSON composition format is extensible
   - Easy to add new effect types or renderers

6. **Claude Code Friendly**
   - Clear file structure
   - Typed interfaces
   - Modular components
