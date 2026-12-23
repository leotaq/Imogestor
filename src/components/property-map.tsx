"use client";

import { useState } from "react";
import { ExternalLink, MapPin } from "lucide-react";
import { propertyCities } from "@/lib/property-validation";
import { mapLocation, type MapAddress } from "@/lib/property-map";

export function PropertyMap({ property }: { property: MapAddress }) {
  const [city, setCity] = useState("");
  const location = mapLocation(property, city);
  if (!property.street?.trim() && !property.address?.trim()) return null;
  return (
    <section id="localizacao" className="mt-5 min-w-0 overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-semibold">
            <MapPin className="size-5 text-primary" aria-hidden/>Localização do imóvel
          </h2>
          <p className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">
            {location?.address ?? "Selecione a cidade para ver o mapa sem alterar o cadastro."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!property.city?.trim() && (
            <select aria-label="Cidade para visualizar o mapa" value={city}
              onChange={event => setCity(event.target.value)}
              className="h-10 rounded-md border bg-card px-3 text-sm">
              <option value="">Selecione a cidade</option>
              {propertyCities.map(name => <option key={name}>{name}</option>)}
            </select>
          )}
          {location && <a href={location.link} target="_blank" rel="noopener noreferrer"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-secondary px-3 text-sm font-semibold text-primary hover:underline">
            Abrir no Google Maps <ExternalLink className="size-4" aria-hidden/>
          </a>}
        </div>
      </div>
      {location && <>
        <iframe title={"Mapa de " + location.address} src={location.embed} loading="lazy"
          referrerPolicy="no-referrer" allowFullScreen className="block h-64 w-full border-0 border-t sm:h-80"/>
        <p className="border-t px-5 py-3 text-xs text-muted-foreground">Localização aproximada pelo endereço. Confira o número antes da visita.</p>
      </>}
    </section>
  );
}
