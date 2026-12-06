import StoreChatThread from "@/components/chat/StoreChatThread";

export default async function MessageThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StoreChatThread chatId={id} />;
}
