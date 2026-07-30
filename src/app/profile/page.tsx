import { redirect } from "next/navigation";
import { CreatorProfileManager } from "@/components/CreatorProfileManager";
import { parseCreatorProfile } from "@/lib/creatorProfile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/sign-in?message=Sign%20in%20to%20manage%20your%20creator%20profile");
  }

  const { data, error } = await supabase.rpc("get_my_creator_profile");
  if (error) {
    throw new Error("Your creator profile could not be loaded.");
  }

  const profile = data === null ? null : parseCreatorProfile(data);
  if (data !== null && !profile) {
    throw new Error("Your creator profile state is invalid.");
  }

  return (
    <main id="main-content" className="owner-profile-page">
      <header className="owner-profile-header">
        <p className="stage-kicker">Creator profile</p>
        <h1>Put your name on your work.</h1>
        <p>Choose what people see on your creator page and beside your listed Jams.</p>
      </header>
      <CreatorProfileManager initialProfile={profile} />
    </main>
  );
}
