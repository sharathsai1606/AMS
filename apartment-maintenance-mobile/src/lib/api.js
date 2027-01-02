// Talks to the same API as the website. The phone signs in with a token, kept
// in the device's secure storage.
import axios from "axios";
import * as SecureStore from "expo-secure-store";

export const API_URL = process.env.EXPO_PUBLIC_API_URL || "http://localhost:5500/api";

const KEY = "ams_token";
let token = null;
let onExpired = () => {};

export const setExpiredHandler = (handler) => {
  onExpired = handler;
};

export const loadToken = async () => {
  token = await SecureStore.getItemAsync(KEY);
  return token;
};

export const saveToken = async (value) => {
  token = value || null;
  if (token) await SecureStore.setItemAsync(KEY, token);
  else await SecureStore.deleteItemAsync(KEY);
};

export const authHeaders = () => (token ? { Authorization: `Bearer ${token}` } : {});

export const api = axios.create({ baseURL: API_URL, timeout: 20000, withCredentials: false });

api.interceptors.request.use((config) => {
  Object.assign(config.headers, authHeaders(), { "X-Requested-With": "XMLHttpRequest" });
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && token && !error.config?.url?.startsWith("/auth/")) onExpired();
    return Promise.reject(error);
  }
);

export const errorMessage = (error) => {
  if (error.response?.data?.message) return error.response.data.message;
  if (error.response) return "The request could not be completed.";
  return "Cannot reach the server. Check your connection and try again.";
};

/** Drops empty values so they are not sent to the API. */
export const clean = (object) =>
  Object.fromEntries(Object.entries(object).filter(([, v]) => v !== "" && v !== undefined && v !== null));

/** A multipart body. Photos are {uri, name, type} objects, alone or in a list. */
export const toFormData = (object) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(clean(object))) {
    for (const item of Array.isArray(value) ? value : [value]) form.append(key, item);
  }
  return form;
};

export const upload = { headers: { "Content-Type": "multipart/form-data" }, timeout: 60000 };
