import SupportThreadView from "@/components/support/SupportThreadView";

export default async function SupportThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SupportThreadView ticketId={id} />;
}
