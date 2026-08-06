import { redirect } from "next/navigation";
import { CreatorProfileManager } from "@/components/CreatorProfileManager";
import { parseCreatorProfile } from "@/lib/creatorProfile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?status=sign-in-required&next=%2Fprofile");
  const { data, error } = await supabase.rpc("get_my_creator_profile");
  if (error) throw new Error("Your creator profile could not be loaded.");
  const profile = data === null ? null : parseCreatorProfile(data);
  if (data !== null && !profile) throw new Error("Your creator profile state is invalid.");
  return (
    <main id="main-content" className="owner-profile-page">
      <header className="owner-profile-header">
        <h1 className="page-title">Creator Profile</h1>
        <p>Put your name on your work. Choose what people see on your creator page and beside your listed Jams.</p>
      </header>
      <CreatorProfileManager initialProfile={profile} />
    </main>
  );
}
