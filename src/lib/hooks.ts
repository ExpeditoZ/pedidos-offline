import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { db, getSettings } from "../data/db";
import { DEFAULT_SETTINGS } from "../domain/types";

export function useSettings() {
  return useLiveQuery(() => getSettings(), [], DEFAULT_SETTINGS);
}

export function useProducts() {
  return useLiveQuery(() => db.products.orderBy("name").toArray(), [], undefined);
}

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
}

/** Botão "Instalar app": o navegador avisa quando o PWA pode ser instalado. */
export function useInstallPrompt() {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);
  return event
    ? async () => {
        await event.prompt();
        setEvent(null);
      }
    : null;
}

/** URL temporária para exibir a foto (Blob) de um produto. */
export function useBlobUrl(blob?: Blob) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}
