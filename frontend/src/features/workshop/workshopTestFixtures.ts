import catalog from "../../../../content/catalog.json";
import workshop from "../../../../content/case-studies/url-shortener/workshop.json";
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

// Keep the second workshop's explicit metadata fixture in one place.
export { notificationDetail } from "../../api/notificationWorkshopTestFixture";
