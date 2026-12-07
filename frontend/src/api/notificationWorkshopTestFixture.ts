import catalog from "../../../content/catalog.json";
import workshop from "../../../content/case-studies/notification-service/workshop.json";
import type { CaseStudyDetail } from "./types";

/** Canonical content with explicit expected Java-resolved destinations, not a route fallback. */
export const notificationDetail: CaseStudyDetail = {
  entry: catalog.find(
    (entry) => entry.id === "notification-service",
  )! as CaseStudyDetail["entry"],
  workshop: workshop as CaseStudyDetail["workshop"],
  experimentDestinations: [
    {
      topicId: "queues-delivery",
      status: "draft",
      path: "/draft/topics/queues-delivery",
    },
    {
      topicId: "idempotency",
      status: "draft",
      path: "/draft/topics/idempotency",
    },
    {
      topicId: "timeouts-retries",
      status: "draft",
      path: "/draft/topics/timeouts-retries",
    },
    {
      topicId: "distributed-rate-limiter",
      status: "published",
      path: "/topics/distributed-rate-limiter",
    },
    {
      topicId: "capacity-estimation",
      status: "published",
      path: "/topics/capacity-estimation",
    },
    {
      topicId: "queues-tail-latency",
      status: "draft",
      path: "/draft/topics/queues-tail-latency",
    },
    {
      topicId: "data-access-models",
      status: "draft",
      path: "/draft/topics/data-access-models",
    },
  ],
};
