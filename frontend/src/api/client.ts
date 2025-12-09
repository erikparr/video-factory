const API_BASE = "http://localhost:8000";

export interface Asset {
  id?: string;
  filename: string;
  path: string;
  size?: number;
  duration?: number;
  width?: number;
  height?: number;
}

export interface Clip {
  id: string;
  type: "video" | "audio" | "text";
  source?: string;
  start: number;
  end: number;
  props: Record<string, unknown>;
}

export interface Track {
  id: string;
  type: string;
  clips: Clip[];
}

export interface Composition {
  name: string;
  width: number;
  height: number;
  fps: number;
  tracks: Track[];
}

export interface Job {
  id: string;
  status: "queued" | "processing" | "complete" | "error";
  progress: number;
  stage: string;
  output?: string;
  error?: string;
}

export const api = {
  // Upload a file
  async upload(file: File): Promise<Asset> {
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch(`${API_BASE}/api/upload`, {
      method: "POST",
      body: formData,
    });
    return res.json();
  },

  // List assets
  async getAssets(): Promise<{ assets: Asset[] }> {
    const res = await fetch(`${API_BASE}/api/assets`);
    return res.json();
  },

  // Delete asset
  async deleteAsset(filename: string): Promise<void> {
    await fetch(`${API_BASE}/api/assets/${filename}`, {
      method: "DELETE",
    });
  },

  // Start render
  async startRender(composition: Composition): Promise<{ job_id: string }> {
    const res = await fetch(`${API_BASE}/api/render`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ composition }),
    });
    return res.json();
  },

  // Get job status
  async getJob(jobId: string): Promise<Job> {
    const res = await fetch(`${API_BASE}/api/jobs/${jobId}`);
    return res.json();
  },

  // Stream job progress (SSE)
  streamJob(jobId: string, onProgress: (data: Job) => void): () => void {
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
