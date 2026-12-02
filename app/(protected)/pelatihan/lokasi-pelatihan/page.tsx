import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { canUserAccessMenu } from "@/lib/rbac";
import { LokasiPelatihanClient } from "@/components/pelatihan/LokasiPelatihanClient";

export default async function LokasiPelatihanPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    redirect("/login");
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.lokasi_pelatihan"
  );
  if (!allowed) {
    redirect("/dashboard");
  }

  return <LokasiPelatihanClient userRole={session.user.role} />;
}
