import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { canUserAccessMenu } from "@/lib/rbac";
import { PaketPelatihanClient } from "@/components/pelatihan/PaketPelatihanClient";

export default async function PaketPelatihanPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    redirect("/login");
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.paket_pelatihan"
  );
  if (!allowed) {
    redirect("/dashboard");
  }

  return <PaketPelatihanClient userRole={session.user.role} />;
}
