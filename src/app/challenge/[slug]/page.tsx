import { permanentRedirect } from "next/navigation";

interface LegacyChallengePageProps {
  params: Promise<{
    slug: string;
  }>;
}

export default async function LegacyChallengePage({ params }: LegacyChallengePageProps) {
  const { slug } = await params;
  permanentRedirect(`/jam/${slug}`);
}
