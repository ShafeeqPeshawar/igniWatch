import { redirect } from "next/navigation";

/** /owner → the dashboard (which itself sends signed-out visitors to sign in). */
export default function OwnerIndexPage() {
  redirect("/owner/analytics");
}
