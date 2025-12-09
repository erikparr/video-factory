from pydantic import BaseModel
from typing import Optional


class Clip(BaseModel):
    id: str
    type: str  # video, audio, text
    source: Optional[str] = None
    start: float
    end: float
    props: dict = {}


class Track(BaseModel):
    id: str
    type: str
    clips: list[Clip]


class Composition(BaseModel):
    name: str = "Untitled"
    width: int = 1920
    height: int = 1080
    fps: int = 30
    tracks: list[Track]


class RenderRequest(BaseModel):
    composition: Composition
