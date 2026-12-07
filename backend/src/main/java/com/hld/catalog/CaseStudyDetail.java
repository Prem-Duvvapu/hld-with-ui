package com.hld.catalog;

import java.util.List;

/** Authored workshop with destinations resolved from the current canonical catalog. */
public record CaseStudyDetail(CatalogEntry entry, Workshop workshop,
        List<ExperimentDestination> experimentDestinations) {
    public CaseStudyDetail {
        experimentDestinations = List.copyOf(experimentDestinations);
        if (experimentDestinations.size() > 200
                || experimentDestinations.stream().map(ExperimentDestination::topicId).distinct().count()
                    != experimentDestinations.size()) {
            throw new IllegalArgumentException("Workshop experiment destinations must be bounded and unique");
        }
    }
}
