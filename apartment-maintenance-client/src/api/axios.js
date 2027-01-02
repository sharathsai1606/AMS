import axios from "axios";
import { shrinkImages } from "../utils/images";

const API = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  withCredentials: true, // the session lives in an HttpOnly cookie, not in JavaScript
  headers: { "X-Requested-With": "XMLHttpRequest" },
});

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (handler) => {
  onUnauthorized = handler;
};

API.interceptors.request.use(async (config) => {
  if (config.data instanceof FormData) config.data = await shrinkImages(config.data);
  return config;
});

API.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || "";
    if (error.response?.status === 401 && !["/auth/login", "/auth/session"].includes(url)) onUnauthorized();
    return Promise.reject(error);
  }
);

export const errorMessage = (error) => {
  if (error.response?.data?.message) return error.response.data.message;
  if (error.response) return "The request could not be completed.";
  return "Cannot reach the server. Check your connection and try again.";
};

/** Downloads a protected file through the authenticated client. */
export const download = async (url, filename, params) => {
  const res = await API.get(url, { responseType: "blob", params });
  const href = URL.createObjectURL(res.data);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
};

/** Drops empty filter values so they are not sent to the API. */
export const clean = (object) =>
  Object.fromEntries(Object.entries(object).filter(([, v]) => v !== "" && v !== undefined && v !== null));

export const toFormData = (object) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(clean(object))) {
    for (const item of value instanceof FileList || Array.isArray(value) ? Array.from(value) : [value]) {
      form.append(key, item);
    }
  }
  return form;
};

export default API;
