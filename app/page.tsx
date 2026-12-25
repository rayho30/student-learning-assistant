import ChatShell from "@/components/ChatShell";
import { getKnowledgeTopics } from "@/lib/knowledge";

export default function HomePage() {
  const topics = getKnowledgeTopics();

  return <ChatShell topics={topics} />;
}
