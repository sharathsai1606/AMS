import { useCallback, useEffect, useState } from "react";
import API, { clean, errorMessage } from "../api/axios";

/** Loads a GET endpoint; ignores responses that arrive after the inputs changed. */
export default function useFetch(url, params) {
  const [state, setState] = useState({ data: null, error: "", loading: Boolean(url) });
  const [version, setVersion] = useState(0);
  const query = JSON.stringify(params ? clean(params) : {});

  useEffect(() => {
    if (!url) return undefined;
    let current = true;
    setState((s) => ({ ...s, loading: true, error: "" }));
    API.get(url, { params: JSON.parse(query) })
      .then((res) => current && setState({ data: res.data, error: "", loading: false }))
      .catch((err) => current && setState({ data: null, error: errorMessage(err), loading: false }));
    return () => {
      current = false;
    };
  }, [url, query, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reload };
}
