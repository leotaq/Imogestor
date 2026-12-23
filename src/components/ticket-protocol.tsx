"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

export function TicketProtocol({ protocol }: { protocol: string }) {
  const [feedback, setFeedback] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (feedback !== "copied") return;
    const timer = setTimeout(() => setFeedback("idle"), 3000);
    return () => clearTimeout(timer);
  }, [feedback]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(protocol);
      setFeedback("copied");
    } catch {
      setFeedback("failed");
    }
  }

  return <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
    <span>Protocolo <strong className="select-all break-all text-primary">{protocol}</strong></span>
    <Button type="button" variant="outline" size="sm" onClick={copy}
      aria-label={feedback === "copied" ? "Protocolo copiado" : "Copiar protocolo " + protocol}>
      {feedback === "copied" ? <Check /> : <Copy />}
      {feedback === "copied" ? "Copiado" : "Copiar"}
    </Button>
    <span role="status" className={feedback === "failed" ? "w-full text-muted-foreground" : "sr-only"}>
      {feedback === "failed" ? "Selecione o protocolo e copie manualmente." : feedback === "copied" ? "Protocolo copiado." : ""}
    </span>
  </div>;
}
