const configuredBase = import.meta.env.VITE_API_URL;
const defaultBase = import.meta.env.DEV
  ? "http://localhost:8000"
  : window.location.origin;
const API_BASE = (configuredBase === undefined ? defaultBase : configuredBase).replace(
  /\/$/,
  ""
);

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, options);
  } catch {
    throw new Error(
      "Cannot reach the CIVIC LENS API. Make sure the backend is running on port 8000."
    );
  }

  if (!response.ok) {
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    let message = payload?.detail;
    if (message && typeof message === "object") {
      message = message.message || message.detail || JSON.stringify(message);
    }
    if (Array.isArray(message)) {
      message = message.map((item) => item.msg || String(item)).join(", ");
    }
    const error = new Error(message || `Request failed (${response.status}).`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }

  return response.json();
}

export const api = {
  baseUrl: API_BASE,

  getReports({ category, status } = {}) {
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    if (status) params.set("status", status);
    const query = params.toString();
    return request(`/api/reports${query ? `?${query}` : ""}`);
  },

  getStats() {
    return request("/api/stats");
  },

  analyzeImage(file) {
    const body = new FormData();
    body.append("image", file);
    return request("/api/analyze", { method: "POST", body });
  },

  createReport({ file, latitude, longitude, notes }) {
    const body = new FormData();
    body.append("image", file);
    body.append("latitude", String(latitude));
    body.append("longitude", String(longitude));
    if (notes) body.append("notes", notes);
    return request("/api/report", { method: "POST", body });
  },

  updateStatus(id, status) {
    return request(`/api/reports/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
  },
};