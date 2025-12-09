import React, { useCallback, useState } from "react";
import { api } from "../api/client";
import { useProjectStore } from "../stores/projectStore";

export const AssetUpload: React.FC = () => {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const { assets, addAsset, removeAsset, addTrack, addClip, tracks } = useProjectStore();

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    await uploadFiles(files);
  }, []);

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    await uploadFiles(files);
    e.target.value = "";
  }, []);

  const uploadFiles = async (files: File[]) => {
    setIsUploading(true);
    try {
      for (const file of files) {
        const asset = await api.upload(file);
        addAsset(asset);
      }
    } catch (error) {
      console.error("Upload failed:", error);
      alert("Upload failed. Please try again.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddToTimeline = (asset: typeof assets[0]) => {
    // Determine type from extension
    const ext = asset.filename.split(".").pop()?.toLowerCase() || "";
    const videoExts = ["mp4", "mov", "avi", "mkv", "webm"];
    const audioExts = ["mp3", "wav", "aac", "ogg", "m4a"];
    const type = videoExts.includes(ext) ? "video" : audioExts.includes(ext) ? "audio" : "video";

    // Find or create track
    let track = tracks.find((t) => t.type === type);
    if (!track) {
      addTrack(type);
      track = useProjectStore.getState().tracks.find((t) => t.type === type);
    }

    if (track) {
      const lastClip = track.clips[track.clips.length - 1];
      const startTime = lastClip ? lastClip.end : 0;
      const duration = asset.duration || 5;

      addClip(track.id, {
        type: type as "video" | "audio",
        source: asset.path,
        start: startTime,
        end: startTime + duration,
        props: {
          inPoint: 0,
          outPoint: duration,
        },
      });
    }
  };

  const handleDelete = async (filename: string) => {
    try {
      await api.deleteAsset(filename);
      removeAsset(filename);
    } catch (error) {
      console.error("Delete failed:", error);
    }
  };

  return (
    <div className="card">
      <h2>Assets</h2>

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        style={{
          border: "2px dashed #4f46e5",
          borderRadius: "8px",
          padding: "40px",
          textAlign: "center",
          backgroundColor: isDragging ? "rgba(79, 70, 229, 0.1)" : "transparent",
          marginBottom: "20px",
          transition: "all 0.2s",
        }}
      >
        {isUploading ? (
          <p>Uploading...</p>
        ) : (
          <>
            <p>Drag & drop files here</p>
            <p style={{ fontSize: "12px", color: "#888", marginTop: "8px" }}>or</p>
            <label
              className="btn-primary"
              style={{ display: "inline-block", marginTop: "8px", cursor: "pointer" }}
            >
              Browse Files
              <input
                type="file"
                multiple
                accept="video/*,audio/*"
                onChange={handleFileSelect}
                style={{ display: "none" }}
              />
            </label>
          </>
        )}
      </div>

      <div className="asset-list">
        {!assets || assets.length === 0 ? (
          <p style={{ color: "#888", textAlign: "center" }}>No assets uploaded</p>
        ) : (
          assets.map((asset) => (
            <div
              key={asset.filename}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "12px",
                backgroundColor: "#1a1a2e",
                borderRadius: "6px",
                marginBottom: "8px",
              }}
            >
              <div>
                <span>{asset.filename}</span>
                {asset.duration && (
                  <span style={{ color: "#888", marginLeft: "10px", fontSize: "12px" }}>
                    {asset.duration.toFixed(1)}s
                  </span>
                )}
              </div>
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  className="btn-primary"
                  onClick={() => handleAddToTimeline(asset)}
                  style={{ padding: "6px 12px", fontSize: "12px" }}
                >
                  + Timeline
                </button>
                <button
                  className="btn-danger"
                  onClick={() => handleDelete(asset.filename)}
                  style={{ padding: "6px 12px", fontSize: "12px" }}
                >
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
