import catalog from "../../../../content/catalog.json";
import workshop from "../../../../content/case-studies/url-shortener/workshop.json";
import notificationWorkshop from "../../../../content/case-studies/notification-service/workshop.json";
import type { CaseStudyDetail } from "../../api/types";

/** Canonical URL-shortener content with its expected catalog-resolved API destinations. */
export const urlShortenerDetail: CaseStudyDetail = {
  entry: catalog.find(
    (entry) => entry.id === "url-shortener",
  )! as CaseStudyDetail["entry"],
  workshop: workshop as CaseStudyDetail["workshop"],
  experimentDestinations: [
    {
      topicId: "capacity-estimation",
      status: "published",
      path: "/topics/capacity-estimation",
    },
    {
      topicId: "cache-aside",
      status: "published",
      path: "/topics/cache-aside",
    },
    {
      topicId: "request-flow",
      status: "published",
      path: "/topics/request-flow",
    },
    {
      topicId: "distributed-rate-limiter",
      status: "published",
      path: "/topics/distributed-rate-limiter",
    },
  ],
};

/** The first notification stage links three implemented drafts and one published topic. */
export const notificationDetail: CaseStudyDetail = {
  entry: catalog.find(
    (entry) => entry.id === "notification-service",
  )! as CaseStudyDetail["entry"],
  workshop: notificationWorkshop as CaseStudyDetail["workshop"],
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
  ],
};
