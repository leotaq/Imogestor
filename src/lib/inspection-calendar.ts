import { parseSaoPauloDate, saoPauloDateInput } from "./tickets";

export function addDays(day:string,amount:number) {
  const date=new Date(day+"T12:00:00Z");
  date.setUTCDate(date.getUTCDate()+amount);
  return date.toISOString().slice(0,10);
}
export function weekOf(value:unknown,today=saoPauloDateInput(new Date())) {
  const day=typeof value==="string" && parseSaoPauloDate(value)?value:today;
  const weekday=new Date(day+"T12:00:00Z").getUTCDay();
  return addDays(day,-((weekday+6)%7));
}
export function calendarBounds(start:string) {
  return {gte:parseSaoPauloDate(start)!,lt:parseSaoPauloDate(addDays(start,7))!};
}
