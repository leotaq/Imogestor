"use client";

import { PropertyCode } from "@/components/property-code";
import { useActionState, useEffect, useState, useTransition } from "react";
import {matchingContracts} from "@/app/contratos/actions";
import { previousInspections, requestInspection, searchInspectionProperties } from "@/app/vistorias/actions";
import { inspectionTypes } from "@/lib/inspections";
import type { InspectionType } from "@/generated/prisma/enums";
import { CalendarDays, Check, ClipboardList, KeyRound, MapPin, Search } from "lucide-react";
import { icons } from "./icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Property={id:string;code:string;address:string};
type Previous={id:string;protocol:string;type:InspectionType};
const field="grid min-w-0 gap-1.5 text-sm font-medium";
const control="h-10 min-w-0 rounded-md border bg-card px-2";
export function InspectionRequestForm({inspectors,initialProperty,today}:{inspectors:{id:string;name:string}[];initialProperty?:Property;today:string}) {
  const [result,submit,pending]=useActionState(requestInspection,{});
  const [property,setProperty]=useState<Property|undefined>(initialProperty);
  const [term,setTerm]=useState("");
  const [found,setFound]=useState<Property[]>([]);
  const [previous,setPrevious]=useState<Previous[]>([]);
  const [contracts,options]=useState<Awaited<ReturnType<typeof matchingContracts>>>([]);
  const [contract,select]=useState("");
  const [type,setType]=useState<InspectionType>("OCUPACAO");
  const deadline=type==="OCUPACAO"?contracts.find(c=>c.id===contract)?.due:"";

  const [searching,startSearch]=useTransition();
  const [searched,setSearched]=useState("");
  useEffect(()=>{
    if(!property) return;
    let active=true;
    void matchingContracts(property.id).then(rows=>{if(active)options(rows)});
    void previousInspections(property.id).then(rows=>{if(active) setPrevious(rows);});
    return ()=>{active=false;};
  },[property]);
  function search() {
    if(searching || term.trim().length<2) return;
    startSearch(async()=>{
      setFound(await searchInspectionProperties(term));
      setSearched(term);
    });
  }
  const card="grid min-w-0 gap-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5";
  const heading="flex items-center gap-2 text-base font-semibold [&>svg]:size-5 [&>svg]:text-primary";
  const notes="min-w-0 rounded-md border bg-card p-3 font-normal placeholder:text-muted-foreground";
  return <form action={submit} className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
    <div className="grid min-w-0 gap-5">
      <section className={card}>
        <h2 className={heading}><MapPin aria-hidden/>Imóvel</h2>
        {property ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-secondary p-3 text-sm">
          <input type="hidden" name="propertyId" value={property.id}/>
          <span className="font-medium [overflow-wrap:anywhere]"><PropertyCode code={property.code}/>  · {property.address}</span>
          <button type="button" className="font-medium text-primary underline underline-offset-4" onClick={()=>{setProperty(undefined);options([]);select("");setPrevious([]);setSearched("");setFound([]);}}>Trocar</button>
        </div> : <div className="grid gap-2">
          <div className="flex min-w-0 gap-2">
            <Input aria-label="Imóvel" value={term} onChange={e=>setTerm(e.target.value)} placeholder="COD ou endereço do imóvel"
              onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();search();}}}/>
            <Button type="button" variant="outline" disabled={searching || term.trim().length<2} onClick={search}>
              <Search aria-hidden/>{searching?"Buscando…":"Buscar"}
            </Button>
          </div>
          {searched && searched===term && !searching && <div className="grid max-h-52 gap-1 overflow-auto text-sm">
            {!found.length && <p role="status" className="text-muted-foreground">Nenhum imóvel encontrado. Confira o COD ou endereço.</p>}
            {found.map(p=><button type="button" key={p.id} onClick={()=>setProperty(p)} className="rounded-md border p-3 text-left hover:bg-secondary"><PropertyCode code={p.code}/> · {p.address}</button>)}
          </div>}
        </div>}
        <fieldset className="min-w-0 border-t pt-3">
          <legend className="float-left mb-3 flex w-full items-center gap-2 font-semibold"><ClipboardList className="size-5 text-primary" aria-hidden/>Tipo de vistoria</legend>
          <div className="clear-both grid grid-cols-2 gap-2 sm:grid-cols-5">
            {(Object.keys(inspectionTypes) as InspectionType[]).map(key=>{
              const Icon=icons[key];
              return <label key={key} className={`relative flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border px-1 py-3 text-center text-sm font-medium leading-4 transition-colors focus-within:ring-2 focus-within:ring-ring ${type===key?"border-primary bg-secondary text-primary":"hover:bg-secondary/60"}`}>
                <input type="radio" name="type" className="sr-only" value={key} checked={type===key} onChange={()=>setType(key)}/>
                <Icon className="size-5 text-primary" aria-hidden/>{inspectionTypes[key]}
                {type===key && <Check className="absolute right-2 top-2 size-3.5" aria-hidden/>}
              </label>;
            })}
          </div>
        </fieldset>
        {property&&type==="OCUPACAO"&&contracts.length>0&&<label className={field}>Contrato do imóvel
        <select name="contractId" className={control+" w-full"} value={contract} onChange={e=>select(e.target.value)}><option value="">Sem vínculo</option>{contracts.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select>
        {contracts.find(c=>c.id===contract)?.label}{deadline&&deadline<today&&" · Prazo vencido"}</label>}
        {type==="REVISTORIA" && <div key={property?.id} className="grid gap-3 rounded-lg bg-secondary/60 p-3">
          <label className={field}>Vistoria anterior<select name="relatedId" className={control} defaultValue="">
            <option value="">Referência externa</option>{previous.map(p=><option key={p.id} value={p.id}>{p.protocol} · {inspectionTypes[p.type]}</option>)}
          </select></label>
          <label className={field}>Referência externa ou observação<Input name="reference" maxLength={300} placeholder="Protocolo anterior, se estiver fora do sistema"/></label>
        </div>}
        <label className={field}>Orientações da vistoria<textarea name="instructions" maxLength={2000} rows={2} className={notes} placeholder="O que o vistoriador precisa saber?"/></label>
      </section>
      <section className={card}>
        <h2 className={heading}><KeyRound aria-hidden/>Acesso ao imóvel</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={field}>Retirada das chaves<Input name="keyPickup" placeholder="Ex. Portaria do prédio" maxLength={250}/></label>
          <label className={field}>Contato para acesso<Input name="accessContact" placeholder="Nome e telefone" maxLength={200}/></label>
        </div>
        <label className={field}>Instruções de acesso<textarea name="accessNotes" maxLength={1000} rows={2} className={notes} placeholder="Horários de entrada, autorização ou outras restrições"/></label>
      </section>
    </div>
    <aside className={card}>
      <h2 className={heading}><CalendarDays aria-hidden/>Responsável e prazo</h2>
      <label className={field}>Vistoriador inicial<select name="inspectorId" className={control} defaultValue="">
        <option value="">Atribuir depois</option>{inspectors.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
      <label className={field}>Prazo desejado<Input key={deadline||"none"} defaultValue={deadline&&deadline>=today?deadline:""} name="desiredBy" type="date" min={today}/></label>
      <label className="flex cursor-pointer items-center gap-2 text-sm font-medium"><input type="checkbox" className="size-4 accent-primary" name="priority"/>Prioridade alta</label>
      <p className="rounded-lg bg-secondary/70 p-3 text-sm leading-5 text-muted-foreground">O prazo é uma preferência. Reserve o horário nos detalhes da vistoria após criar a solicitação.</p>
      {result.error && <p role="alert" className="text-sm text-destructive">{result.error}</p>}
      <Button disabled={pending || !property} className="min-h-10 w-full">{pending?"Criando…":"Criar solicitação"}</Button>
      {!property && <p className="text-center text-xs text-muted-foreground">Selecione um imóvel para continuar.</p>}
    </aside>
  </form>;
}
