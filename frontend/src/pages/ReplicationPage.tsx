import { useEffect, useState } from "react";
import { api, ApiClientError } from "../api/client";
import type { ReplicationDescriptor, TopicDetail } from "../api/types";
import { ErrorState, LoadingState } from "../components/AsyncState";
import { ModuleShell } from "../components/ModuleShell";
import { StudyView } from "../features/learning/StudyView";
import { PracticeView } from "../features/learning/PracticeView";
import { ReplicationPlayground } from "../features/replication/ReplicationPlayground";
import { ReplicationGuided } from "../features/replication/ReplicationGuided";
import { NotFoundPage } from "./NotFoundPage";
const id = "replication";
export function ReplicationPage() {
  const [data, setData] = useState<{
    topic: TopicDetail;
    descriptor: ReplicationDescriptor;
  } | null>(null);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const request = new AbortController();
    Promise.all([
      api.draftTopic(id, request.signal),
      api.getReplication(request.signal),
    ])
      .then(async ([topic, descriptor]) => {
        if (!active) return;
        if (
          topic.topic?.id !== id ||
          topic.topic.kind !== "topic" ||
          topic.topic.status !== "draft" ||
          !Array.isArray(topic.topic.capabilities) ||
          topic.topic.capabilities.length !== 4 ||
          !(["study", "simulation", "guided", "practice"] as const).every(
            (capability) => topic.topic.capabilities.includes(capability),
          ) ||
          !Array.isArray(topic.topic.simulationIds) ||
          topic.topic.simulationIds.length !== 1 ||
          topic.topic.simulationIds[0] !== id ||
          typeof topic.lessonMarkdown !== "string" ||
          !topic.lessonMarkdown.trim() ||
          !Array.isArray(topic.questions) ||
          !topic.questions.length ||
          topic.questions.some(
            (question) =>
              question.topicId !== id || typeof question.id !== "string",
          ) ||
          !Array.isArray(topic.checkpoints) ||
          !topic.checkpoints.length ||
          descriptor.id !== id
        ) {
          setError(
            "This draft Replication module is incompatible with this app. Refresh and try again.",
          );
          return;
        }
        const { assertReplicationCheckpoints } =
          await import("../api/replicationCompatibility");
        assertReplicationCheckpoints(topic.checkpoints, descriptor);
        if (active) setData({ topic, descriptor });
      })
      .catch((cause: unknown) => {
        if (!active) return;
        if (cause instanceof ApiClientError && cause.status === 404)
          setMissing(true);
        else
          setError(
            cause instanceof Error
              ? cause.message
              : "This draft could not be loaded. Try again.",
          );
      });
    return () => {
      active = false;
      request.abort();
    };
  }, [attempt]);
  if (missing) return <NotFoundPage />;
  if (error)
    return (
      <div className="page-width standalone-state">
        <ErrorState
          message={error}
          retry={() => {
            setData(null);
            setError("");
            setMissing(false);
            setAttempt((previous) => previous + 1);
          }}
        />
      </div>
    );
  if (!data)
    return (
      <div className="page-width standalone-state">
        <LoadingState label="Loading the draft Replication module" />
      </div>
    );
  return (
    <>
      <section
        className="page-width replication-draft"
        aria-label="Draft Replication module"
      >
        <p className="eyebrow">Draft learning module</p>
        <p>
          Separate a successful write response from a fresh follower read.
          Explore the Java evidence through this direct review link.
          Architecture and sequence views are not available yet; human, hosted
          and publication review remain pending.
        </p>
      </section>
      <ModuleShell
        topic={data.topic.topic}
        tabs={[
          { id: "playground", label: "Playground" },
          { id: "guided", label: "Guided" },
          { id: "study", label: "Study" },
          { id: "practice", label: "Practice" },
        ]}
        defaultView="playground"
        panels={{
          playground: (
            <ReplicationPlayground
              key={`${data.topic.topic.contentVersion}/${data.descriptor.modelVersion}`}
              descriptor={data.descriptor}
            />
          ),
          guided: (
            <ReplicationGuided
              checkpoints={data.topic.checkpoints}
              descriptor={data.descriptor}
              contentVersion={data.topic.topic.contentVersion}
            />
          ),
          study: (
            <StudyView
              markdown={data.topic.lessonMarkdown}
              title="What did the write response promise?"
              guidance="Follow one write through receipt and application, then explain what a read and a promotion can see."
            />
          ),
          practice: (
            <PracticeView
              questions={data.topic.questions}
              topicId={id}
              contentVersion={data.topic.topic.contentVersion}
              topicTitle={data.topic.topic.title}
              title="Explain acknowledgment, freshness and promotion"
              description="Use Java evidence to predict reads, diagnose a missing write and choose a response condition."
            />
          ),
        }}
      />
    </>
  );
}
