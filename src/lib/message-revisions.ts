import { createHash } from "node:crypto";
import type { Template } from "./messages";

export function modelRevision(model:Template,source:string){
  return createHash("sha256").update(model+"\n"+source).digest("hex").slice(0,12);
}
