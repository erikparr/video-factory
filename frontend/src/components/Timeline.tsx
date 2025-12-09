import React, { useState } from "react";
import { useProjectStore } from "../stores/projectStore";

export const Timeline: React.FC = () => {
  const { tracks, addTrack, removeTrack, addClip, removeClip } = useProjectStore();
  const [newText, setNewText] = useState("");

  const handleAddText = () => {
    if (!newText.trim()) return;

    let textTrack = tracks.find((t) => t.type === "text");
    if (!textTrack) {
      addTrack("text");
      textTrack = useProjectStore.getState().tracks.find((t) => t.type === "text");
    }

    if (textTrack) {
      const lastClip = textTrack.clips[textTrack.clips.length - 1];
      const startTime = lastClip ? lastClip.end : 0;

      addClip(textTrack.id, {
        type: "text",
        start: startTime,
        end: startTime + 5,
        props: {
          text: newText,
          font: "Arial",
          fontSize: 48,
          color: "white",
          position: "center",
        },
      });
      setNewText("");
    }
  };

  const getTrackColor = (type: string) => {
    switch (type) {
      case "video": return "#4f46e5";
      case "audio": return "#059669";
      case "text": return "#d97706";
      default: return "#6b7280";
    }
  };

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <h2>Timeline</h2>
        <div style={{ display: "flex", gap: "8px" }}>
          <button className="btn-secondary" onClick={() => addTrack("video")}>+ Video</button>
          <button className="btn-secondary" onClick={() => addTrack("audio")}>+ Audio</button>
          <button className="btn-secondary" onClick={() => addTrack("text")}>+ Text</button>
        </div>
      </div>

      {/* Text input */}
      <div style={{ display: "flex", gap: "8px", marginBottom: "20px" }}>
        <input
          type="text"
          placeholder="Add text overlay..."
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleAddText()}
          style={{
            flex: 1,
            padding: "10px",
            borderRadius: "6px",
            border: "1px solid #374151",
            backgroundColor: "#1a1a2e",
            color: "#fff",
          }}
        />
        <button className="btn-primary" onClick={handleAddText}>Add Text</button>
      </div>

      {/* Tracks */}
      {tracks.length === 0 ? (
        <p style={{ color: "#888", textAlign: "center", padding: "40px" }}>
          No tracks. Upload assets or add tracks above.
        </p>
      ) : (
        tracks.map((track) => (
          <div
            key={track.id}
            style={{
              backgroundColor: "#1a1a2e",
              borderRadius: "6px",
              marginBottom: "12px",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "10px 12px",
                backgroundColor: getTrackColor(track.type),
              }}
            >
              <span style={{ fontWeight: 500, textTransform: "capitalize" }}>
                {track.type}
              </span>
              <button
                onClick={() => removeTrack(track.id)}
                style={{
                  background: "rgba(0,0,0,0.3)",
                  border: "none",
                  color: "#fff",
                  padding: "4px 8px",
                  borderRadius: "4px",
                  cursor: "pointer",
                }}
              >
                Remove
              </button>
            </div>

            <div style={{ padding: "12px", minHeight: "50px" }}>
              {track.clips.length === 0 ? (
                <p style={{ color: "#666", fontSize: "12px" }}>No clips</p>
              ) : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  {track.clips.map((clip) => (
                    <div
                      key={clip.id}
                      style={{
                        backgroundColor: getTrackColor(track.type),
                        opacity: 0.8,
                        padding: "8px 12px",
                        borderRadius: "4px",
                        fontSize: "12px",
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                      }}
                    >
                      <span>
                        {track.type === "text"
                          ? `"${String(clip.props.text || "").substring(0, 15)}..."`
                          : clip.source?.split("/").pop()
                        }
                      </span>
                      <span style={{ color: "rgba(255,255,255,0.7)" }}>
                        {clip.start.toFixed(1)}s - {clip.end.toFixed(1)}s
                      </span>
                      <button
                        onClick={() => removeClip(clip.id)}
                        style={{
                          background: "rgba(0,0,0,0.3)",
                          border: "none",
                          color: "#fff",
                          padding: "2px 6px",
                          borderRadius: "3px",
                          cursor: "pointer",
                          fontSize: "10px",
                        }}
                      >
                        X
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))
      )}
    </div>
  );
};
