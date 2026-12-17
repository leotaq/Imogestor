import { redirect } from "next/navigation";

export default function TeamPage() {
  redirect("/pessoas?grupo=equipe");
}
