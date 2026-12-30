import { useSyncExternalStore } from "react"

const QUERY = "(max-width: 767px)"

const subscribe = (notify: () => void) => {
  const query = window.matchMedia(QUERY)
  query.addEventListener("change", notify)
  return () => query.removeEventListener("change", notify)
}

export const useIsMobile = () =>
  useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false)
