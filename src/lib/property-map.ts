import type { NovabaseProperty } from "./novabase-catalog";

export type MapAddress = Pick<NovabaseProperty, "street" | "number" | "neighborhood" | "city" | "address">;

export function mapLocation(property: MapAddress, selectedCity = "") {
  const city = property.city?.trim() || selectedCity.trim();
  const street = property.street?.trim();
  const line = street
    ? [street, property.number?.trim(), property.neighborhood?.trim()].filter(Boolean).join(", ")
    : property.address?.trim();
  if (!city || !line) return null;
  const address = [line, ...(line.toLowerCase().endsWith(", " + city.toLowerCase()) ? [] : [city]), "RS", "Brasil"].join(", ");
  const query = encodeURIComponent(address);
  return {
    address,
    embed: "https://www.google.com/maps?q=" + query + "&hl=pt-BR&z=16&output=embed",
    link: "https://www.google.com/maps/search/?api=1&query=" + query,
  };
}
