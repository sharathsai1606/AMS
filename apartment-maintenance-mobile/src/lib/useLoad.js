import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { api, errorMessage } from "./api";

/** Loads a GET endpoint each time the screen is shown. A null url loads nothing. */
export default function useLoad(url, params) {
  const [state, setState] = useState({ data: null, error: "", loading: Boolean(url) });
  const latest = useRef(0);
  const key = JSON.stringify([url, params]);

  const reload = useCallback(async () => {
    if (!url) return;
    const call = (latest.current += 1);
    setState((s) => ({ ...s, loading: true }));
    try {
      const res = await api.get(url, { params });
      // Only the newest request may answer, so a quick month change cannot show old figures.
      if (call === latest.current) setState({ data: res.data, error: "", loading: false });
    } catch (error) {
      if (call === latest.current) setState((s) => ({ data: s.data, error: errorMessage(error), loading: false }));
    }
    // url and params are covered by key.
  }, [key]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  return { ...state, reload };
}
