import { useEffect, useState } from "react";
import { api, ApiClientError } from "../api/client";
import type { ScalingStateDescriptor, TopicDetail } from "../api/types";
import { ErrorState, LoadingState } from "../components/AsyncState";
import { ModuleShell } from "../components/ModuleShell";
import { StudyView } from "../features/learning/StudyView";
import { PracticeView } from "../features/learning/PracticeView";
import { ScalingGuided } from "../features/scaling/ScalingGuided";
import { ScalingArchitectureView } from "../features/scaling/ScalingArchitectureView";
import { ScalingSequenceView } from "../features/scaling/ScalingSequenceView";
import { ScalingPlayground } from "../features/scaling/ScalingPlayground";
import { NotFoundPage } from "./NotFoundPage";
const id = "scaling-state";
export function ScalingStatePage() {
  const [data, setData] = useState<{
    topic: TopicDetail;
    descriptor: ScalingStateDescriptor;
  } | null>(null);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const request = new AbortController();
    Promise.all([
      api.draftTopic(id, request.signal),
      api.getScalingState(request.signal),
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
            "This draft Scaling & State module is incompatible with this app. Refresh and try again.",
          );
          return;
        }
        const { assertScalingCheckpoints } =
          await import("../api/scalingCompatibility");
        assertScalingCheckpoints(topic.checkpoints, descriptor);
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
        <LoadingState label="Loading the draft Scaling & State module" />
      </div>
    );
  return (
    <>
      <section
        className="page-width scaling-draft"
        aria-label="Draft Scaling & State module"
      >
        <p className="eyebrow">Draft learning module</p>
        <p>
          Locate the state a request needs before adding application nodes.
          Explore the Java evidence through this direct review link. Human,
          hosted and publication review remain pending.
        </p>
      </section>
      <ModuleShell
        topic={data.topic.topic}
        tabs={[
          { id: "playground", label: "Playground" },
          { id: "guided", label: "Guided" },
          { id: "architecture", label: "Architecture" },
          { id: "sequence", label: "Request sequence" },
          { id: "study", label: "Study" },
          { id: "practice", label: "Practice" },
        ]}
        defaultView="playground"
        panels={{
          playground: (
            <ScalingPlayground
              key={`${data.topic.topic.contentVersion}/${data.descriptor.modelVersion}`}
              descriptor={data.descriptor}
            />
          ),
          guided: (
            <ScalingGuided
              checkpoints={data.topic.checkpoints}
              descriptor={data.descriptor}
              contentVersion={data.topic.topic.contentVersion}
            />
          ),
          architecture: <ScalingArchitectureView />,
          sequence: <ScalingSequenceView descriptor={data.descriptor} />,
          study: (
            <StudyView
              markdown={data.topic.lessonMarkdown}
              title="Can another node answer this request?"
              guidance="Follow one small workload, locate its state, and explain the first bottleneck before choosing a change."
            />
          ),
          practice: (
            <PracticeView
              questions={data.topic.questions}
              topicId={id}
              contentVersion={data.topic.topic.contentVersion}
              topicTitle={data.topic.topic.title}
              title="Explain useful capacity and state ownership"
              description="Use Java evidence to defend a placement, diagnose a failure and respond to one changed condition."
            />
          ),
        }}
      />
    </>
  );
}
