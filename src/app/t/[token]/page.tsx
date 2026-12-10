import Link from "next/link";
import { Logo } from "@/components/ui";
import { getBuild, getProject, getQuestionnaire, inviteByToken } from "@/lib/repo";
import { TesterApp } from "./tester-app";

export const dynamic = "force-dynamic";

/** Minimum time on the "Wrapping up" screen after Finish (default 10 s; E2E sets 0). */
function finishMinWaitMs(): number {
  const raw = process.env.FINISH_MIN_WAIT_MS;
  const v = Number(raw);
  return raw && Number.isFinite(v) && v >= 0 ? v : 10_000;
}

export default async function TesterPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = inviteByToken(token);
  if (!inv) {
    return (
      <main className="min-h-screen grid place-items-center p-6">
        <div className="card max-w-md text-center">
          <h1 className="font-semibold">This playtest link isn&apos;t active</h1>
          <p className="text-sm text-muted mt-2">The developer may have turned it off. Ask them for a new link.</p>
          <Link href="/" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-accent hover:underline"><Logo size={20} /> Go to Playmur home</Link>
        </div>
      </main>
    );
  }
  const project = getProject(inv.project_id)!;
  const build = getBuild(inv.build_id)!;
  const q = getQuestionnaire(inv.questionnaire_id)!;
  return (
    <TesterApp
      token={token}
      projectName={project.name}
      projectDescription={project.description}
      buildLabel={build.label}
      gameUrl={`/g/${token}/${build.entry_path}`}
      questionCount={q.questions.length}
      minWaitMs={finishMinWaitMs()}
    />
  );
}
