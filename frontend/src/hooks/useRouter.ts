import { useCallback, useEffect, useState } from "react";

export interface RouteMatch {
  pathname: string;
  search: string;
}

export function useRouter() {
  const [location, setLocation] = useState<RouteMatch>(() => ({
    pathname: window.location.pathname || "/",
    search: window.location.search || "",
  }));

  useEffect(() => {
    const onPopState = () => {
      setLocation({
        pathname: window.location.pathname || "/",
        search: window.location.search || "",
      });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((to: string) => {
    const url = new URL(to, window.location.origin);
    if (
      url.pathname === window.location.pathname &&
      url.search === window.location.search
    ) {
      return;
    }
    window.history.pushState({}, "", `${url.pathname}${url.search}`);
    setLocation({ pathname: url.pathname, search: url.search });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  return {
    pathname: location.pathname,
    search: location.search,
    navigate,
  };
}
