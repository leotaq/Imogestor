import {
  Document, Image as PdfImage, Page, StyleSheet, Text, View,
} from "@react-pdf/renderer";
import { currency, dateTime, shortDate } from "@/lib/tickets";

export type LaudoPhoto = { src: Buffer; stage: "Antes" | "Depois" };
type ApprovedQuote = {
  provider: string; description: string; labor: number; material: number; total: number;
  estimatedDays: number; warrantyDays: number; approvedAt: Date | null; approvedBy: string | null; ip: string | null;
};
export type LaudoData = {
  protocol: string; propertyCode: string; address: string; category: string; urgency: string;
  description: string; requesterLabel: string; requester: string; responsibility: string; createdAt: Date;
  finalizedAt: Date | null; scheduledStartAt: Date | null; scheduledEndAt: Date | null;
  paymentPayer: string; paymentDocument: string; paymentPaidAt: Date | null; quote: ApprovedQuote | null;
  logs: { action: string; details: string; date: Date; author: string | null }[];
  photos: LaudoPhoto[]; omittedPhotos: number;
};

const styles = StyleSheet.create({
  page: { paddingTop: 34, paddingHorizontal: 38, paddingBottom: 48, fontFamily: "Helvetica", fontSize: 10, color: "#202c25", lineHeight: 1.38 },
  brand: { color: "#205941", fontFamily: "Helvetica-Bold", fontSize: 12, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: "#cbd8d0" },
  header: { marginBottom: 18, marginTop: 15 },
  title: { fontFamily: "Helvetica-Bold", fontSize: 25, lineHeight: 1.16, marginBottom: 5 },
  subtitle: { color: "#4d5e54", fontSize: 10 },
  heading: { color: "#205941", fontFamily: "Helvetica-Bold", fontSize: 13, marginTop: 13, marginBottom: 6 },
  metadata: { backgroundColor: "#eff4ef", paddingVertical: 6, paddingHorizontal: 11 },
  field: { flexDirection: "row", paddingVertical: 3 },
  label: { width: 115, color: "#4d5e54", fontSize: 9 },
  value: { flex: 1, fontFamily: "Helvetica-Bold", fontSize: 9.5 },
  text: { marginBottom: 5 },
  moneyRow: { flexDirection: "row", marginTop: 7, marginBottom: 7 },
  money: { flex: 1, borderBottomWidth: 0.7, borderBottomColor: "#cbd8d0", paddingBottom: 4 },
  total: { color: "#205941", fontFamily: "Helvetica-Bold", fontSize: 11 },
  event: { borderLeftWidth: 1, borderLeftColor: "#b7cbbd", paddingLeft: 9, marginBottom: 9 },
  eventTitle: { fontFamily: "Helvetica-Bold", fontSize: 10 },
  eventTime: { color: "#4d5e54", fontSize: 8, marginBottom: 2 },
  photoRow: { flexDirection: "row", marginBottom: 9 },
  photoCell: { width: "50%", paddingHorizontal: 4 },
  photoLabel: { fontSize: 9, fontFamily: "Helvetica-Bold", color: "#205941", marginBottom: 3 },
  photo: { width: "100%", height: 135, objectFit: "contain", backgroundColor: "#eef3ef" },
  footnote: { color: "#4d5e54", fontSize: 8 },
  footerRule: { position: "absolute", left: 38, right: 38, top: 805, borderTopColor: "#cbd8d0", borderTopWidth: 0.7 },
  footer: { position: "absolute", top: 812, left: 38, fontSize: 8, color: "#4d5e54" },
  pageNumber: { position: "absolute", top: 812, right: 38, fontSize: 8, color: "#4d5e54", textAlign: "right" },
});

function text(value: string) {
  return value.replace(/→/g, " > ").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
}

function Field({ label, value }: { label: string; value: string }) {
  return <View style={styles.field} wrap={false}><Text style={styles.label}>{label}</Text><Text style={styles.value}>{text(value)}</Text></View>;
}

function Gallery({ photos }: { photos: LaudoPhoto[] }) {
  const before = photos.filter(({ stage }) => stage === "Antes");
  const after = photos.filter(({ stage }) => stage === "Depois");
  const rows = Array.from({ length: Math.max(before.length, after.length) }, (_, index) => [before[index], after[index]]);
  return rows.map((row, index) => <View key={index} style={styles.photoRow} wrap={false}>
    {row.map((photo, side) => <View key={side} style={styles.photoCell}>
      {photo && <><Text style={styles.photoLabel}>{photo.stage} da execução · foto {index + 1}</Text>
        <PdfImage src={{ data: photo.src, format: "jpg" }} style={styles.photo} /></>}
    </View>)}
  </View>);
}

export function LaudoDocument({ data }: { data: LaudoData }) {
  const { quote } = data;
  return <Document title={`Laudo de manutenção ${data.protocol}`} author="Novo Gestor" language="pt-BR">
    <Page size="A4" style={styles.page}>
      <View style={styles.footerRule} fixed />
      <Text style={styles.footer} fixed>{data.protocol} · Prestação de contas</Text>
      <Text style={styles.pageNumber} fixed render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
      <Text style={styles.brand}>Novo Gestor</Text>
      <View style={styles.header}>
        <Text style={styles.title}>Laudo de manutenção</Text>
        <Text style={styles.subtitle}>{data.protocol} · Ordem finalizada</Text>
      </View>
      <View style={styles.metadata}>
        <Field label="Imóvel" value={`${data.propertyCode} · ${data.address}`} />
        <Field label={data.requesterLabel} value={data.requester} />
        <Field label="Categoria e urgência" value={`${data.category} · ${data.urgency}`} />
        <Field label="Responsabilidade" value={data.responsibility} />
        <Field label="Abertura" value={dateTime.format(data.createdAt)} />
        {data.scheduledStartAt && <Field label="Período do serviço" value={`${shortDate.format(data.scheduledStartAt)}${data.scheduledEndAt && data.scheduledEndAt.getTime() !== data.scheduledStartAt.getTime() ? ` a ${shortDate.format(data.scheduledEndAt)}` : ""}`} />}
        <Field label="Responsável pelo pagamento" value={data.paymentPayer} />
        <Field label="Nota ou recibo" value={data.paymentDocument} />
        {data.paymentPaidAt && <Field label="Pagamento confirmado" value={dateTime.format(data.paymentPaidAt)} />}
        {data.finalizedAt && <Field label="Finalização" value={dateTime.format(data.finalizedAt)} />}
      </View>
      <Text style={styles.heading} minPresenceAhead={16}>Ocorrência</Text>
      <Text style={styles.text}>{text(data.description)}</Text>

      <Text style={styles.heading} minPresenceAhead={36}>Orçamento aprovado</Text>
      {quote ? <>
        <Field label="Prestador" value={quote.provider} />
        <Text style={styles.text}>{text(quote.description)}</Text>
        <View style={styles.moneyRow} wrap={false}>
          {[["Mão de obra", quote.labor], ["Materiais", quote.material], ["Total aprovado", quote.total]].map(([label, amount], index) =>
            <View key={label} style={styles.money}><Text style={styles.label}>{label}</Text>
              <Text style={index === 2 ? styles.total : styles.value}>{currency.format(Number(amount))}</Text></View>)}
        </View>
        <Field label="Prazo e garantia" value={`${quote.estimatedDays} dia(s) de execução · ${quote.warrantyDays} dia(s) de garantia`} />
      </> : <Text style={styles.text}>Não há orçamento aprovado registrado nesta ordem.</Text>}

      {quote?.approvedAt && <>
        <Text style={styles.heading} minPresenceAhead={29}>Comprovante de aceite</Text>
        <Field label="Data do aceite" value={dateTime.format(quote.approvedAt)} />
        <Field label="Nome informado" value={quote.approvedBy ?? "Não registrado"} />
        {quote.ip && <Field label="IP registrado" value={quote.ip} />}
      </>}

      <Text style={styles.heading} minPresenceAhead={32}>Linha do tempo</Text>
      {data.logs.map((log, index) => <View key={index} style={styles.event} wrap={log.details.length > 500}>
        <Text style={styles.eventTitle} minPresenceAhead={23}>{text(log.action)}</Text>
        <Text style={styles.eventTime}>{dateTime.format(log.date)}{log.author ? ` · ${text(log.author)}` : ""}</Text>
        <Text>{text(log.details)}</Text>
      </View>)}
      {!data.logs.length && <Text style={styles.text}>Nenhum evento público registrado.</Text>}

      <Text style={styles.heading} minPresenceAhead={data.photos.length ? 155 : 14}>Registro fotográfico · Antes e depois</Text>
      <Gallery photos={data.photos} />
      {!data.photos.length && <Text style={styles.text}>Nenhuma foto de execução disponível.</Text>}
      {data.omittedPhotos > 0 && <Text style={styles.footnote}>{data.omittedPhotos} foto(s) adicional(is) ou indisponível(is) para inclusão. Consulte os anexos da ordem.</Text>}
    </Page>
  </Document>;
}
