import { redirect } from "next/navigation";

export default function Home() {
  redirect("/trades"); // dashboard replaces this in step 2
}
