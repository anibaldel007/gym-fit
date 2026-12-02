"use client";

import { useEffect, useState, type RefObject } from "react";
import { Maximize, Minimize } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

type FullscreenToggleProps = {
  targetRef: RefObject<HTMLElement | null>;
};

/**
 * Pantalla completa sobre el contenedor de recepción, sin crear una ruta
 * nueva. El estado se sincroniza con `fullscreenchange` para reflejar también
 * la salida con Esc.
 */
export function FullscreenToggle({ targetRef }: FullscreenToggleProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onChange = () => {
      setIsFullscreen(document.fullscreenElement === targetRef.current);
    };

    document.addEventListener("fullscreenchange", onChange);

    return () => document.removeEventListener("fullscreenchange", onChange);
  }, [targetRef]);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }

      const target = targetRef.current;

      if (!target) {
        return;
      }

      await target.requestFullscreen();
    } catch {
      toast.error("No se pudo cambiar el modo de pantalla completa.");
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={toggleFullscreen}
      aria-label={
        isFullscreen ? "Salir de pantalla completa" : "Activar pantalla completa"
      }
    >
      {isFullscreen ? (
        <Minimize aria-hidden="true" />
      ) : (
        <Maximize aria-hidden="true" />
      )}
      <span className="hidden sm:inline">
        {isFullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
      </span>
    </Button>
  );
}
