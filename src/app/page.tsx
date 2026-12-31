import { Suspense } from "react";
import { HomeWorkspace } from "@/components/chat/HomeWorkspace";
import { WorkspaceSkeleton } from "@/components/ui/Skeletons";

export default function HomePage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <HomeWorkspace />
    </Suspense>
  );
}
