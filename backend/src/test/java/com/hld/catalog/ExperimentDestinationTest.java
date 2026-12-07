package com.hld.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

class ExperimentDestinationTest {
    private static CatalogEntry topic(String kind, String status, List<String> capabilities) {
        return new CatalogEntry("example", kind, "Title", "Summary", "Foundations", "Beginner", 1,
                status, List.of(), List.of("Explain"), capabilities, null, null, null, null, null,
                List.of(), List.of(), "1.0.0", "2026-12-07", List.of());
    }

    @Test void derivesRoutesOnlyForActualPublishedOrDraftExecutableTopics() {
        for (String capability : List.of("simulation", "estimator")) {
            assertThat(ExperimentDestination.fromTopic(topic("topic", "published", List.of(capability))))
                    .isEqualTo(new ExperimentDestination("example", "published", "/topics/example"));
            assertThat(ExperimentDestination.fromTopic(topic("topic", "draft", List.of(capability))))
                    .isEqualTo(new ExperimentDestination("example", "draft", "/draft/topics/example"));
        }
        for (var invalid : List.of(topic("topic", "planned", List.of("simulation")),
                topic("case-study", "draft", List.of("simulation")),
                topic("topic", "draft", List.of("study")), topic("topic", "published", List.of()))) {
            assertThatIllegalArgumentException().isThrownBy(() -> ExperimentDestination.fromTopic(invalid));
        }
        assertThatIllegalArgumentException().isThrownBy(() -> ExperimentDestination.fromTopic(null));
    }

    @Test void rejectsMalformedIdentityUnknownStatusAndAnyNonmatchingOrExternalRoute() {
        for (String id : new String[] {null, "", "Upper", "../example", "example/extra", "example\n", "e".repeat(101)}) {
            assertThatIllegalArgumentException().isThrownBy(() -> new ExperimentDestination(id, "draft", "/draft/topics/" + id));
        }
        assertThat(new ExperimentDestination("e".repeat(100), "draft", "/draft/topics/" + "e".repeat(100)).topicId()).hasSize(100);
        for (String status : new String[] {null, "", "planned", "Published", "published\n"}) {
            assertThatIllegalArgumentException().isThrownBy(() -> new ExperimentDestination("example", status, "/topics/example"));
        }
        for (String path : new String[] {null, "", "/topics/example", "//example.com/draft/topics/example",
                "https://example.com/draft/topics/example", "/draft/topics/other", "/draft/topics/example/extra",
                "/draft/topics/example?view=study", "/draft/topics/example#study", "/draft/topics/%65xample"}) {
            assertThatIllegalArgumentException().isThrownBy(() -> new ExperimentDestination("example", "draft", path));
        }
        assertThatIllegalArgumentException().isThrownBy(() -> new ExperimentDestination("example", "published", "/draft/topics/example"));
    }

    @Test void deliveredDestinationsAreRequiredDefensiveImmutableBoundedAndUniqueByTopicId() {
        var destination = new ExperimentDestination("example", "draft", "/draft/topics/example");
        var supplied = new ArrayList<>(List.of(destination));
        var detail = new CaseStudyDetail(null, null, supplied);
        supplied.clear();
        assertThat(detail.experimentDestinations()).containsExactly(destination);
        assertThatThrownBy(() -> detail.experimentDestinations().clear()).isInstanceOf(UnsupportedOperationException.class);
        assertThatThrownBy(() -> new CaseStudyDetail(null, null, null)).isInstanceOf(NullPointerException.class);
        assertThatThrownBy(() -> new CaseStudyDetail(null, null, Arrays.asList((ExperimentDestination) null))).isInstanceOf(NullPointerException.class);
        assertThatIllegalArgumentException().isThrownBy(() -> new CaseStudyDetail(null, null,
                List.of(destination, new ExperimentDestination("example", "published", "/topics/example"))));
        var maximum = IntStream.range(0, 200)
                .mapToObj(index -> new ExperimentDestination("topic-" + index, "published", "/topics/topic-" + index)).toList();
        assertThat(new CaseStudyDetail(null, null, maximum).experimentDestinations()).hasSize(200);
        var oversized = new ArrayList<>(maximum);
        oversized.add(new ExperimentDestination("topic-200", "published", "/topics/topic-200"));
        assertThatIllegalArgumentException().isThrownBy(() -> new CaseStudyDetail(null, null, oversized));
    }
}
