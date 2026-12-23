"use client";

import Image from "next/image";
import { Camera, Images, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

const limit=5;
const bytesPerPhoto=Math.floor(4*1024*1024/limit);

async function preparePhoto(file:File) {
  if (!file.size || file.size>10*1024*1024) throw Error("Escolha uma foto de até 10 MB.");
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)) throw Error("Escolha uma foto em JPEG, PNG ou WebP.");
  const photo=new window.Image();
  const url=URL.createObjectURL(file);
  try {
    photo.src=url;
    await photo.decode().catch(()=>{throw Error("Não foi possível ler a foto. Tente uma imagem JPEG, PNG ou WebP.");});
    const canvas=document.createElement("canvas");
    const ctx=canvas.getContext("2d");
    if (!ctx) throw Error("Não foi possível preparar a foto neste aparelho.");
    for (const edge of [2048,1600,1280,960]) {
      const scale=Math.min(1,edge/Math.max(photo.naturalWidth,photo.naturalHeight));
      canvas.width=Math.max(1,Math.round(photo.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(photo.naturalHeight*scale));
      ctx.fillStyle="#fff";
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(photo,0,0,canvas.width,canvas.height);
      const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",edge>1280 ? 0.85 : 0.75));
      if (blob && blob.size<=bytesPerPhoto) return new File([blob],"conclusao.jpg",{type:"image/jpeg"});
    }
    throw Error("Use uma imagem de menor resolução.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Thumbnail({photo,index,remove}:{photo:File;index:number;remove:()=>void}) {
  const [src,setSrc]=useState("");
  useEffect(()=>{
    const reader=new FileReader();
    reader.onload=()=>setSrc(String(reader.result));
    reader.readAsDataURL(photo);
    return ()=>reader.abort();
  },[photo]);
  return <li className="relative overflow-hidden rounded-lg border bg-secondary">
    <div className="relative aspect-square">{src && <Image src={src} alt={"Prévia da foto "+index} fill unoptimized className="object-contain"/>}</div>
    <button type="button" onClick={remove} aria-label={"Remover foto "+index} className="absolute top-1 right-1 grid size-9 cursor-pointer place-items-center rounded-full bg-black/75 text-white"><X size={18}/></button>
  </li>;
}

export function Photos({required,files,onChange,busy,setBusy,disabled}:{
  required:boolean;files:File[];onChange:(files:File[])=>void;busy:boolean;setBusy:(busy:boolean)=>void;disabled:boolean;
}){
  const camera=useRef<HTMLInputElement>(null);
  const gallery=useRef<HTMLInputElement>(null);
  const [error,setError]=useState("");
  async function add(input:HTMLInputElement){
    const selected=Array.from(input.files??[]);
    input.value="";
    setError("");
    if (files.length+selected.length>limit) {setError("Escolha até cinco fotos ao todo.");return;}
    setBusy(true);
    try {
      const next=[...files];
      for (const f of selected) next.push(await preparePhoto(f));
      onChange(next);
    }catch(e){setError(e instanceof Error ? e.message : "Não foi possível preparar a foto.");}
    finally{setBusy(false);}
  }
  return <fieldset disabled={busy||disabled} className="min-w-0 space-y-3 rounded-xl border bg-card p-4">
    <legend className="px-2 font-semibold">Fotos da conclusão · {required?"Obrigatórias":"Opcionais"}</legend>
    <p>{required?"Anexe pelo menos uma foto que mostre o reparo concluído.":"Você pode incluir fotos do serviço realizado."}</p>
    <input hidden type="file" ref={camera} accept="image/*" capture="environment" onChange={e=>add(e.currentTarget)}/>
    <input hidden type="file" ref={gallery} accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple onChange={e=>add(e.currentTarget)}/>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" type="button" disabled={files.length===limit} onClick={()=>camera.current?.click()}><Camera/>Tirar foto</Button>
      <Button variant="outline" type="button" disabled={files.length===limit} onClick={()=>gallery.current?.click()}><Images/>Escolher da galeria</Button>
    </div>
    <p className="text-xs text-muted-foreground" role="status">{busy?"Preparando fotos…":files.length+" de 5 fotos · Até 10 MB por foto antes da redução automática."}</p>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {!!files.length && <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">{files.map((file,i)=>
      <Thumbnail key={i} photo={file} index={i+1} remove={()=>{setError("");onChange(files.filter(f=>f!==file));}}/>)}</ul>}
  </fieldset>;
}
