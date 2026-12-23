import {dateTime,parseSaoPauloDate,saoPauloDateInput} from "./tickets";

const dateOnly=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short"});
const midnight=(d:Date)=>parseSaoPauloDate(saoPauloDateInput(d))?.getTime()===d.getTime();
export function visitEnd(start:Date|null|undefined,end:Date|null){
  return start && end && midnight(start) && midnight(end) ? new Date(end.getTime()+86400000) : end;
}
export function visitPeriod(start:Date|null,end:Date|null){
  if(!start) return "horário a combinar";
  const last=end && end>=start ? end : start;
  if(midnight(start) && midnight(last)) return dateOnly.formatRange(start,last)+" (horário a combinar)";
  return dateTime.formatRange(start,last);
}
export function visitTime(day:string,time:string){
  const date=parseSaoPauloDate(day);
  if(!date || !time) return date;
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [h,m]=time.split(":").map(Number);
  return new Date(date.getTime()+(h*60+m)*60000);
}
