import React, { useEffect, useRef } from "react";
import { useProjectStore } from "../stores/projectStore";
import { api } from "../api/client";

export const JobStatus: React.FC = () => {
  const { tracks, getComposition, currentJob, setCurrentJob, updateJob } = useProjectStore();
  const cleanupRef = useRef<(() => void) | null>(null);

  const hasClips = tracks.some((t) => t.clips.length > 0);

  useEffect(() => {
    return () => {
      if (cleanupRef.current) {
        cleanupRef.current();
      }
    };
  }, []);

  const handleRender = async () => {
    if (!hasClips) {
      alert("Add some clips to the timeline first!");
      return;
    }

    try {
      const composition = getComposition();
      const result = await api.startRender(composition);

      setCurrentJob({
        id: result.job_id,
        status: "queued",
        progress: 0,
        stage: "Queued",
      });

      // Cleanup previous stream
      if (cleanupRef.current) {
        cleanupRef.current();
      }

      // Start SSE stream
      cleanupRef.current = api.streamJob(result.job_id, (data) => {
        updateJob(data);
      });
    } catch (error) {
      console.error("Failed to start render:", error);
      alert("Failed to start render. Is the backend running?");
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "queued": return "#f59e0b";
      case "processing": return "#3b82f6";
      case "complete": return "#10b981";
      case "error": return "#ef4444";
      default: return "#6b7280";
    }
  };

  const isRendering = currentJob?.status === "queued" || currentJob?.status === "processing";

  return (
    <div className="card">
      <h2>Render</h2>

      <button
        className="btn-primary"
        onClick={handleRender}
        disabled={!hasClips || isRendering}
        style={{ width: "100%", padding: "16px", fontSize: "16px", marginBottom: "20px" }}
      >
        {isRendering ? "Rendering..." : "Start Render"}
      </button>

      {currentJob && (
        <div style={{ backgroundColor: "#1a1a2e", borderRadius: "6px", padding: "16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "12px" }}>
            <span>Status:</span>
            <span
              style={{
                color: getStatusColor(currentJob.status),
                fontWeight: 500,
                textTransform: "capitalize",
              }}
            >
              {currentJob.status}
            </span>
          </div>

          <div style={{ marginBottom: "12px" }}>
            <span style={{ color: "#888", fontSize: "14px" }}>{currentJob.stage}</span>
          </div>

          {/* Progress bar */}
          <div
            style={{
              backgroundColor: "#374151",
              borderRadius: "4px",
              overflow: "hidden",
              height: "8px",
              marginBottom: "8px",
            }}
          >
            <div
              style={{
                backgroundColor: getStatusColor(currentJob.status),
                height: "100%",
                width: `${currentJob.progress}%`,
                transition: "width 0.3s ease",
              }}
            />
          </div>

          <div style={{ textAlign: "right", fontSize: "12px", color: "#888" }}>
            {currentJob.progress}%
          </div>

          {currentJob.error && (
            <div
              style={{
                marginTop: "12px",
                padding: "12px",
                backgroundColor: "rgba(239, 68, 68, 0.1)",
                borderRadius: "4px",
                color: "#ef4444",
                fontSize: "14px",
              }}
            >
              Error: {currentJob.error}
            </div>
          )}

          {currentJob.status === "complete" && currentJob.output && (
            <a
              href={`http://localhost:8000${currentJob.output}`}
              download
              className="btn-primary"
              style={{
                display: "block",
                textAlign: "center",
                marginTop: "16px",
                textDecoration: "none",
                padding: "12px",
              }}
            >
              Download Video
            </a>
          )}
        </div>
      )}
    </div>
  );
};
