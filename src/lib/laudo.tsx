import { propertyCodeLabel } from "./property-code";
import {
  Document, Image as PdfImage, Page, StyleSheet, Text, View,
} from "@react-pdf/renderer";
import { photoRows } from "./laudo-history";
import { currency, dateTime, shortDate, statusLabel } from "@/lib/tickets";

export type LaudoPhoto = { src: Buffer; stage: "Antes" | "Depois" };
type ApprovedQuote = {
  provider: string; description: string; labor: number; material: number; total: number;
  estimatedDays: number; warrantyDays: number; approvedAt: Date | null; approvedBy: string | null; ip: string | null;
};
export type LaudoData = {
  claim?:{protocol:string;provider:string};
  repair: { owner: string | null; deadline: Date | null } | null;
  protocol: string; propertyCode: string; address: string; category: string; urgency: string;
  description: string; requesterLabel: string; requester: string; responsibility: string; createdAt: Date;
  finalizedAt: Date | null; scheduledStartAt: Date | null; scheduledEndAt: Date | null;
  paymentPayer: string; paymentDocument: string; paymentPaidAt: Date | null; quote: ApprovedQuote | null;
  logs: { action: string; details: string; date: Date; author: string | null }[];
  photos: LaudoPhoto[]; omittedPhotos: number;
};

const styles = StyleSheet.create({
  page: { paddingTop: 34, paddingHorizontal: 38, paddingBottom: 48, fontFamily: "Helvetica", fontSize: 10, color: "#202c25", lineHeight: 1.38 },
  brand: { color: "#18543f", fontFamily: "Helvetica-Bold", fontSize: 12 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingBottom: 7, borderBottomWidth: 1, borderBottomColor: "#b7cec4" },
  header: { marginVertical: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontFamily: "Helvetica-Bold", fontSize: 23, lineHeight: 1.16 },
  badge: { color: "#13533d", fontFamily: "Helvetica-Bold", fontSize: 9, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 12, backgroundColor: "#dff1e7" },
  heading: { color: "#18543f", fontFamily: "Helvetica-Bold", fontSize: 13, marginTop: 10, marginBottom: 5 },
  metadata: { backgroundColor: "#eff5f1", paddingVertical: 7, paddingHorizontal: 12, borderRadius: 5 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: { width: "50%", paddingVertical: 3, paddingRight: 5 },
  caption: { color: "#496357", fontSize: 8, marginBottom: 1 },
  item: { fontFamily: "Helvetica-Bold", fontSize: 9.5 },
  field: { flexDirection: "row", paddingVertical: 3 },
  label: { width: 140, color: "#4d5e54", fontSize: 9 },
  value: { flex: 1, fontFamily: "Helvetica-Bold", fontSize: 9.5 },
  text: { marginBottom: 5 },
  moneyRow: { flexDirection: "row", marginTop: 7, marginBottom: 7 },
  money: { flex: 1, borderBottomWidth: 0.7, borderBottomColor: "#cbd8d0", paddingBottom: 4 },
  total: { color: "#205941", fontFamily: "Helvetica-Bold", fontSize: 11 },
  event: { flexDirection: "row", paddingVertical: 4, borderTopWidth: 0.5, borderTopColor: "#dae5df" },
  eventTitle: { fontFamily: "Helvetica-Bold", fontSize: 9.5 },
  eventTime: { width: 107, color: "#486457", fontSize: 8.5, paddingTop: 1 },
  eventBody: { flex: 1, fontSize: 9, lineHeight: 1.33 },
  author: { color: "#27654d", fontFamily: "Helvetica", fontSize: 9 },
  photoRow: { flexDirection: "row", marginBottom: 9 },
  photoCell: { width: "50%", paddingHorizontal: 4 },
  photoLabel: { fontSize: 9, fontFamily: "Helvetica-Bold", color: "#205941", marginBottom: 3 },
  photo: { width: "100%", height: 154, objectFit: "contain", backgroundColor: "#eef3ef" },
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
  return photoRows(photos).map((row, index) => <View key={index} wrap={false}>
    {index===0 && <Text style={styles.heading}>Registro fotográfico</Text>}
    <View style={styles.photoRow}>
    {row.map(({photo,number}) => <View key={photo.stage+number} style={styles.photoCell}>
      <PdfImage src={{ data: photo.src, format: "jpg" }} style={styles.photo} />
      <Text style={styles.photoLabel}>{photo.stage} da execução · foto {number}</Text>
    </View>)}
    </View>
  </View>);
}

function Cell({label,value,compact=false}:{label:string;value:string;compact?:boolean}) {
  return <View style={compact ? [styles.cell,{width:"33.33%"}] : styles.cell} wrap={false}>
    <Text style={styles.caption}>{label}</Text>
    <Text style={styles.item}>{text(value)}</Text>
  </View>;
}

export function LaudoDocument({ data }: { data: LaudoData }) {
  const { quote, repair } = data;
  return <Document title={`Laudo de manutenção ${data.protocol}`} author="Novo Gestor" language="pt-BR">
    <Page size="A4" style={styles.page}>
      <View style={styles.footerRule} fixed />
      <Text style={styles.footer} fixed>{data.protocol} · Laudo de manutenção</Text>
      <Text style={styles.pageNumber} fixed render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
      <View style={styles.top}>
        <Text style={styles.brand}>Novo Gestor</Text>
        <Text style={styles.item}>{data.protocol}</Text>
      </View>
      <View style={styles.header}>
        <Text style={styles.title}>Laudo de manutenção</Text>
        <Text style={styles.badge}>{statusLabel({covered:!!data.claim,status:"FINALIZADO",ownerCompleted:!!repair,paid:!!data.paymentPaidAt})}</Text>
      </View>
      {repair ? <View style={[styles.metadata,styles.grid]}>
        <Cell label="Imóvel" value={propertyCodeLabel(data.propertyCode)+" · "+data.address}/>
        <Cell label="Categoria e urgência" value={data.category+" · "+data.urgency}/>
        <Cell label={data.requesterLabel} value={data.requester}/>
        <Cell label="Responsabilidade pelo reparo" value={repair.owner ?? "Proprietário"}/>
        <Cell compact label="Abertura" value={dateTime.format(data.createdAt)}/>
        {repair.deadline && <Cell compact label="Prazo acordado" value={dateTime.format(repair.deadline)}/>}
        {data.finalizedAt && <Cell compact label="Finalização" value={dateTime.format(data.finalizedAt)}/>}
      </View> : <View style={styles.metadata}>
        <Field label="Imóvel" value={`${propertyCodeLabel(data.propertyCode)} · ${data.address}`} />
        <Field label={data.requesterLabel} value={data.requester} />
        <Field label="Categoria e urgência" value={`${data.category} · ${data.urgency}`} />
        <Field label="Responsabilidade" value={data.responsibility} />
        <Field label="Abertura" value={dateTime.format(data.createdAt)} />
        {data.scheduledStartAt && <Field label="Período do serviço" value={`${shortDate.format(data.scheduledStartAt)}${data.scheduledEndAt && data.scheduledEndAt.getTime() !== data.scheduledStartAt.getTime() ? ` a ${shortDate.format(data.scheduledEndAt)}` : ""}`} />}
        {!data.claim && <><Field label="Responsável pelo pagamento" value={data.paymentPayer} />
        <Field label="Nota ou recibo" value={data.paymentDocument} /></>}
        {data.paymentPaidAt && <Field label="Pagamento confirmado" value={dateTime.format(data.paymentPaidAt)} />}
        {data.finalizedAt && <Field label="Finalização" value={dateTime.format(data.finalizedAt)} />}
      </View>}
      <Text style={styles.heading} minPresenceAhead={16}>Ocorrência</Text>
      <Text style={styles.text}>{text(data.description)}</Text>

      {data.claim && <><Field label="Garantia da ordem" value={data.claim.protocol}/><Field label="Prestador" value={data.claim.provider}/><Field label="Cobrança" value="Sem custo adicional"/></>}
      {!repair && !data.claim && <>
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

      </>}
      <Text style={styles.heading} minPresenceAhead={32}>Histórico da manutenção</Text>
      {data.logs.map((log, index) => <View key={index} style={styles.event} wrap={log.details.length > 500}>
        <Text style={styles.eventTime}>{dateTime.format(log.date)}</Text>
        <View style={styles.eventBody}>
          <Text style={styles.eventTitle}>{text(log.action)}{log.author && <Text style={styles.author}> · {text(log.author)}</Text>}</Text>
          {log.details && <Text>{text(log.details)}</Text>}
        </View>
      </View>)}
      {!data.logs.length && <Text style={styles.text}>Nenhum evento público registrado.</Text>}

      {!data.photos.length && <Text style={styles.heading} minPresenceAhead={14}>Registro fotográfico</Text>}
      <Gallery photos={data.photos} />
      {!data.photos.length && <Text style={styles.text}>Nenhuma foto de execução disponível.</Text>}
      {data.omittedPhotos > 0 && <Text style={styles.footnote}>{data.omittedPhotos} foto(s) adicional(is) ou indisponível(is) para inclusão. Consulte os anexos da ordem.</Text>}
    </Page>
  </Document>;
}
