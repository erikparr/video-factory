import shutil
from pathlib import Path
from app.moviepy_ops import process_tracks


class RenderPipeline:
    """Orchestrates the render pipeline."""

    def __init__(self, job_id: str, composition: dict, jobs_ref: dict):
        self.job_id = job_id
        self.composition = composition
        self.jobs = jobs_ref
        self.temp_dir = Path(f"storage/temp/{job_id}")
        self.temp_dir.mkdir(parents=True, exist_ok=True)

    def update(self, stage: str, progress: int):
        """Update job status."""
        self.jobs[self.job_id].update({
            "stage": stage,
            "progress": progress,
            "status": "processing"
        })

    async def execute(self) -> str:
        """Run the full render pipeline."""

        # 1. Analyze tracks
        self.update("analyzing", 5)
        tracks = self.composition.get("tracks", [])

        if not tracks:
            raise ValueError("No tracks to render")

        # 2. Process all tracks with MoviePy
        self.update("processing", 10)

        output_temp = self.temp_dir / "output.mp4"

        await process_tracks(
            tracks=tracks,
            settings=self.composition,
            output_path=output_temp,
            progress_callback=lambda p: self.update("processing", 10 + int(p * 0.8))
        )

        # 3. Move to outputs
        self.update("finalizing", 95)
        output_filename = f"{self.job_id}.mp4"
        output_path = Path("storage/outputs") / output_filename
        output_path.parent.mkdir(parents=True, exist_ok=True)

        shutil.move(str(output_temp), str(output_path))

        # 4. Cleanup temp
        shutil.rmtree(self.temp_dir, ignore_errors=True)

        return str(output_path)
