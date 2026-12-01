import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { canUserAccessMenu } from "@/lib/rbac";
import { InstrukturOutsourcingClient } from "@/components/pelatihan/InstrukturOutsourcingClient";

export default async function InstrukturOutsourcingPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    redirect("/login");
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.instruktur_outsourcing"
  );
  if (!allowed) {
    redirect("/dashboard");
  }

  return <InstrukturOutsourcingClient userRole={session.user.role} />;
}
