import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import Footer from "@/components/Footer";
import Landing3D from "@/components/landing/Landing3D";
import LandingClassic from "@/components/landing/LandingClassic";

// Kill switch for the 3D landing page.
//
// Set NEXT_PUBLIC_LANDING_3D=off in Vercel and redeploy to fall straight
// back to the previous landing page, which is kept intact in
// components/landing/LandingClassic.tsx. No code change, no git surgery.
// Anything other than "off" (including unset) keeps the 3D version.
const use3D = process.env.NEXT_PUBLIC_LANDING_3D !== "off";

export default async function Home() {
  const session = await auth();
  if (session?.user) redirect("/dashboard");

  if (!use3D) {
    return (
      <>
        <LandingClassic />
        <Footer />
      </>
    );
  }

  return (
    <main className="relative">
      <Landing3D />
      {/* Sits after the snapped panels, so it is reachable but never steals
          a snap position. */}
      <div className="relative z-10">
        <Footer />
      </div>
    </main>
  );
}
