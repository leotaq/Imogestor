import { Download, FileText } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { type fileSelection, received, reopened } from "@/lib/finance";
import { dateTime, paymentDocuments } from "@/lib/tickets";

type DocumentFile = Prisma.FinancialDocumentGetPayload<{ select: typeof fileSelection }>;

function FileLinks({ file }: { file: DocumentFile }) {
  const url = "/api/documentos/" + file.id;
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
    <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-2 font-medium text-primary hover:underline">
      <FileText className="size-4" /> Abrir {paymentDocuments[file.kind].toLowerCase()}
    </a>
    <a href={url + "?baixar=1"} className="inline-flex min-h-10 items-center gap-1 text-primary hover:underline">
      <Download className="size-4" /> Baixar
    </a>
    <span className="text-xs text-muted-foreground">{dateTime.format(file.createdAt)} · {file.mime.split("/")[1].toUpperCase()} · {Math.ceil(file.sizeBytes / 1024)} KB</span>
  </div>;
}

export function FinancialFiles({ files, action }: { files: DocumentFile[]; action?: string }) {
  const [latest, ...older] = files;
  const done = action === received;
  return <div className="space-y-1">
    <span className={done ? "text-sm font-semibold text-primary" : "text-sm font-semibold text-amber-900"}>
      {done ? "Recebimento confirmado" : action === reopened ? "Pendência reaberta" : latest ? "A conferir" : "Aguardando envio"}
    </span>
    {latest && <FileLinks file={latest} />}
    {older.length > 0 && <details>
      <summary className="cursor-pointer py-2 text-xs font-medium text-muted-foreground">Versões anteriores · {older.length}</summary>
      {older.map(file => <FileLinks file={file} key={file.id} />)}
    </details>}
  </div>;
}
