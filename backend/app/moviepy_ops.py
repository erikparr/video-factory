import asyncio
from pathlib import Path
from moviepy import (
    VideoFileClip, TextClip, AudioFileClip,
    CompositeVideoClip, ColorClip, vfx
)


async def process_tracks(
    tracks: list,
    settings: dict,
    output_path: Path,
    progress_callback=None
) -> str:
    """
    Process video, text, and audio tracks with MoviePy.
    """
    width = settings.get("width", 1920)
    height = settings.get("height", 1080)
    fps = settings.get("fps", 30)

    all_clips = []
    audio_clips = []
    max_duration = 0

    total_clips = sum(len(t["clips"]) for t in tracks)
    processed = 0

    for track in tracks:
        track_type = track["type"]

        for clip_data in track["clips"]:
            if track_type == "video":
                clip = process_video_clip(clip_data, width, height)
                if clip:
                    all_clips.append(clip)
                    max_duration = max(max_duration, clip_data["end"])

            elif track_type == "text":
                clip = process_text_clip(clip_data)
                if clip:
                    all_clips.append(clip)
                    max_duration = max(max_duration, clip_data["end"])

            elif track_type == "audio":
                clip = process_audio_clip(clip_data)
                if clip:
                    audio_clips.append(clip)

            processed += 1
            if progress_callback:
                progress_callback(int(processed / total_clips * 70))

    # Create final composite
    if all_clips:
        final = CompositeVideoClip(all_clips, size=(width, height))
    else:
        # Black background if no video clips
        final = ColorClip(size=(width, height), color=(0, 0, 0), duration=max_duration or 5)

    # Set duration
    if max_duration > 0:
        final = final.with_duration(max_duration)

    # Add audio
    if audio_clips:
        from moviepy import CompositeAudioClip
        final = final.with_audio(CompositeAudioClip(audio_clips))

    if progress_callback:
        progress_callback(75)

    # Export in thread pool to not block
    loop = asyncio.get_event_loop()
    await loop.run_in_executor(
        None,
        lambda: final.write_videofile(
            str(output_path),
            fps=fps,
            codec="libx264",
            audio_codec="aac",
            preset="medium",
            logger=None
        )
    )

    # Cleanup
    final.close()
    for clip in all_clips:
        try:
            clip.close()
        except Exception:
            pass

    return str(output_path)


def process_video_clip(clip_data: dict, width: int, height: int):
    """Process a single video clip."""
    source = clip_data.get("source")
    if not source:
        return None

    # Handle /files/uploads/... paths
    if source.startswith("/files/"):
        source = "storage" + source[6:]

    try:
        clip = VideoFileClip(source)

        # Trim to in/out points
        props = clip_data.get("props", {})
        in_point = props.get("inPoint", 0)
        out_point = props.get("outPoint", clip.duration)
        clip = clip.subclipped(in_point, out_point)

        # Resize to fit composition
        clip = clip.resized((width, height))

        # Apply effects
        for effect in props.get("effects", []):
            clip = apply_effect(clip, effect)

        # Position in timeline
        clip = clip.with_start(clip_data["start"])

        return clip
    except Exception as e:
        print(f"Error processing video clip: {e}")
        return None


def process_text_clip(clip_data: dict):
    """Process a text overlay clip."""
    props = clip_data.get("props", {})
    text = props.get("text", "")
    if not text:
        return None

    try:
        text_clip = TextClip(
            text=text,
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
            text_clip = apply_effect(text_clip, effect)

        return text_clip
    except Exception as e:
        print(f"Error processing text clip: {e}")
        return None


def process_audio_clip(clip_data: dict):
    """Process an audio clip."""
    source = clip_data.get("source")
    if not source:
        return None

    if source.startswith("/files/"):
        source = "storage" + source[6:]

    try:
        clip = AudioFileClip(source)

        props = clip_data.get("props", {})
        volume = props.get("volume", 1.0)
        if volume != 1.0:
            from moviepy import afx
            clip = clip.with_effects([afx.MultiplyVolume(volume)])

        clip = clip.with_start(clip_data["start"])

        return clip
    except Exception as e:
        print(f"Error processing audio clip: {e}")
        return None


def apply_effect(clip, effect: dict):
    """Apply video/text effects."""
    effect_type = effect.get("type")

    if effect_type == "fadeIn":
        duration = effect.get("duration", 1)
        return clip.with_effects([vfx.FadeIn(duration)])

    elif effect_type == "fadeOut":
        duration = effect.get("duration", 1)
        return clip.with_effects([vfx.FadeOut(duration)])

    return clip
