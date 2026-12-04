import { getProject, getQuestionnaire, getSession, inviteByToken, listAnswers } from "@/lib/repo";
import { SurveyPage } from "./survey-page";

export const dynamic = "force-dynamic";

// Own URL so a reload during the questionnaire doesn't lose the session.
export default async function Page({ params }: { params: Promise<{ token: string; sessionId: string }> }) {
  const { token, sessionId } = await params;
  const inv = inviteByToken(token);
  const s = getSession(sessionId);
  if (!inv || !s || s.invite_id !== inv.id) {
    return <main className="min-h-screen grid place-items-center p-6"><div className="card">This session link isn&apos;t valid.</div></main>;
  }
  // Always the same client component, with "already submitted" as a prop: a server refresh right after submit
  // (dev HMR, router.refresh) then keeps the client's thank-you state instead of swapping the whole tree.
  // Questions and saved drafts are rendered with the page (issue #44): the tester never sees an empty
  // "0 of 0 answered" shell while the first reminders request is in flight.
  const q = getQuestionnaire(s.questionnaire_id)!;
  const answers = listAnswers(sessionId).map((a) => ({ questionId: a.question_id, text: a.text, rating: a.rating, promptIds: JSON.parse(a.prompt_ids_json) as string[] }));
  return (
    <SurveyPage
      token={token} sessionId={sessionId} projectName={getProject(s.project_id)!.name} audioOnly={s.capture_mode === "mic"}
      alreadySubmitted={Boolean(s.submitted_at)} initial={{ title: q.title, questions: q.questions, answers }}
    />
  );
}
