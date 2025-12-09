import React, { useEffect } from "react";
import { AssetUpload } from "./components/AssetUpload";
import { Timeline } from "./components/Timeline";
import { JobStatus } from "./components/JobStatus";
import { api } from "./api/client";
import { useProjectStore } from "./stores/projectStore";

function App() {
  const { setAssets } = useProjectStore();

  useEffect(() => {
    const loadAssets = async () => {
      try {
        const result = await api.getAssets();
        setAssets(result.assets || []);
      } catch (error) {
        console.error("Failed to load assets:", error);
        setAssets([]);
      }
    };
    loadAssets();
  }, [setAssets]);

  return (
    <div className="container">
      <header style={{ marginBottom: "30px", paddingTop: "20px" }}>
        <h1 style={{ fontSize: "28px", fontWeight: 600 }}>Video Pipeline</h1>
        <p style={{ color: "#888", marginTop: "4px" }}>
          Upload videos, arrange on timeline, render
        </p>
      </header>

      <div className="grid grid-2">
        <div>
          <AssetUpload />
          <Timeline />
        </div>
        <div>
          <JobStatus />
        </div>
      </div>
    </div>
  );
}

export default App;
