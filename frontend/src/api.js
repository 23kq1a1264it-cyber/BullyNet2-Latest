
const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  "https://bullynet2-backend.onrender.com/api";

export async function apiRequest(endpoint, options = {}) {
  const token = localStorage.getItem("bullynet_token");

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || data.msg || "API request failed");
  }

  return data;
}

export default API_BASE_URL;
