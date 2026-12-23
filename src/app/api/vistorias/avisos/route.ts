import { auth } from "@/auth";
import { getDatabase } from "@/lib/db";
import { inspectionScope } from "@/lib/inspection-queries";
import { inspectionRoles } from "@/lib/roles";

export async function GET() {
  const user=(await auth())?.user;
  if(!user || !inspectionRoles.includes(user.role)) return new Response(null,{status:403});
  const rows=await getDatabase().inspectionNotice.findMany({
    where:{recipientId:user.id,recipientRole:user.role,event:{inspection:inspectionScope(user)},readAt:null,supersededAt:null},
    orderBy:{createdAt:"desc"},take:50,select:{id:true,event:{select:{action:true,inspection:{select:{id:true,protocol:true}}}}},
  });
  return Response.json(rows.map(r=>({id:r.id,inspectionId:r.event.inspection.id,protocol:r.event.inspection.protocol,title:r.event.action})),
    {headers:{"Cache-Control":"private, no-store"}});
}
