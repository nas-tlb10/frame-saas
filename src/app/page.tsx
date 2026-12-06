import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";

// The marketing landing page (index.html of the prototype) comes later.
export default async function Home() {
  redirect((await getUser()) ? "/app" : "/login");
}
