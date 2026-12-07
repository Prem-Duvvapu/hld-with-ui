package com.hld.catalog;

/** A local, readable experiment route; publication status is never authored in workshop JSON. */
public record ExperimentDestination(String topicId, String status, String path) {
    public ExperimentDestination {
        if (!WorkshopValidator.identifier(topicId) || !route(topicId, status).equals(path)) {
            throw new IllegalArgumentException("Experiment destination must match its topic and publication status");
        }
    }

    static ExperimentDestination fromTopic(CatalogEntry topic) {
        if (topic == null || !"topic".equals(topic.kind()) || topic.capabilities() == null
                || !(topic.capabilities().contains("simulation") || topic.capabilities().contains("estimator"))) {
            throw new IllegalArgumentException("Experiment destination requires a simulation or estimator topic");
        }
        return new ExperimentDestination(topic.id(), topic.status(), route(topic.id(), topic.status()));
    }

    private static String route(String topicId, String status) {
        if ("published".equals(status)) return "/topics/" + topicId;
        if ("draft".equals(status)) return "/draft/topics/" + topicId;
        throw new IllegalArgumentException("Experiment destination requires published or draft status");
    }
}
