package com.hld.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.hld.catalog.CaseStudyDetail;
import com.hld.catalog.CatalogService;
import com.hld.catalog.ExperimentDestination;
import com.hld.catalog.TopicDetail;
import com.hld.catalog.Workshop;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Third authored case: Requirements only, catalog-derived links to real experiments, outside discovery. */
@SpringBootTest
@AutoConfigureMockMvc
class RateLimiterWorkshopApiTest {
    private static final String ID = "rate-limiter-workshop";
    @Autowired MockMvc mvc;
    @Autowired CatalogService catalog;
    @Autowired ObjectMapper mapper;

    private JsonNode read(String path) throws Exception {
        var response = mvc.perform(get(path)).andExpect(status().isOk()).andReturn().getResponse();
        assertThat(response.getContentType()).startsWith("application/json");
        return mapper.readTree(response.getContentAsByteArray());
    }

    @Test void deliversOnlyTheAuthoredRequirementsStageWithExactMetadata() throws Exception {
        var body = read("/api/v1/case-studies/" + ID);
        assertThat(body.propertyNames()).containsExactlyInAnyOrder("entry", "workshop", "experimentDestinations");
        var detail = mapper.treeToValue(body, CaseStudyDetail.class);
        assertThat(detail.entry().kind()).isEqualTo("case-study");
        assertThat(detail.entry().status()).isEqualTo("draft");
        assertThat(detail.entry().contentVersion()).isEqualTo("1.0.0");
        assertThat(detail.entry().capabilities()).containsExactly("case-study");
        assertThat(detail.entry().prerequisites()).containsExactly("distributed-rate-limiter", "scaling-state", "replication");
        assertThat(detail.entry().simulationIds()).isEmpty();
        assertThat(detail.entry().estimatorIds()).isEmpty();
        assertThat(detail.workshop().id()).isEqualTo(ID);
        assertThat(detail.workshop().contentVersion()).isEqualTo(detail.entry().contentVersion());
        assertThat(detail.workshop().stages()).extracting(Workshop.WorkshopStage::id).containsExactly("requirements");
        assertThat(detail.workshop().stages().get(0).rubric()).extracting(criterion -> criterion.id())
                .containsExactly("server-side", "rules", "decisions", "hard-soft", "objectives", "explain");
        assertThat(body.path("workshop")).isEqualTo(mapper.valueToTree(mapper.readValue(Files.readAllBytes(
                Path.of("../content/case-studies/rate-limiter-workshop/workshop.json")), Workshop.class)));
    }

    @Test void resolvesThreeOrderedDestinationsWhoseTargetsAndNamedPresetsExist() throws Exception {
        var body = read("/api/v1/case-studies/" + ID);
        var detail = mapper.treeToValue(body, CaseStudyDetail.class);
        assertThat(detail.experimentDestinations()).containsExactly(
                new ExperimentDestination("distributed-rate-limiter", "published", "/topics/distributed-rate-limiter"),
                new ExperimentDestination("scaling-state", "draft", "/draft/topics/scaling-state"),
                new ExperimentDestination("replication", "draft", "/draft/topics/replication"));
        for (var destination : detail.experimentDestinations()) {
            var topic = mapper.treeToValue(read("/api/v1" + destination.path()), TopicDetail.class).topic();
            assertThat(topic.id()).isEqualTo(destination.topicId());
            assertThat(topic.status()).isEqualTo(destination.status());
            assertThat(topic.capabilities()).contains("simulation");
        }
        // Each instruction names presets that the real descriptor serves and states a non-proof.
        var presets = List.of(
                List.of("/api/v1/simulations/distributed-rate-limiter", "shared-window", "backend-outage"),
                List.of("/api/v1/simulations/scaling-state", "local-affinity-skew", "external-any-node"),
                List.of("/api/v1/simulations/replication", "local-ack-loss"));
        var links = detail.workshop().stages().get(0).experimentLinks();
        for (int index = 0; index < links.size(); index++) {
            var descriptor = read(presets.get(index).get(0));
            var ids = new java.util.ArrayList<String>();
            for (JsonNode preset : descriptor.path("presets")) ids.add(preset.path("id").asString());
            for (String preset : presets.get(index).subList(1, presets.get(index).size())) {
                assertThat(ids).as(preset).contains(preset);
                assertThat(links.get(index).instruction()).contains(preset);
            }
            assertThat(links.get(index).instruction()).containsAnyOf("not ", "never", "no ");
        }
    }

    @Test void draftCaseStaysOutsideDiscoverySearchTopicRoutesAndLearningSteps() throws Exception {
        assertThat(read("/api/v1/topics").size()).isEqualTo(4);
        assertThat(read("/api/v1/case-studies").isEmpty()).isTrue();
        assertThat(catalog.publishedCaseStudies()).isEmpty();
        for (JsonNode hit : read("/api/v1/search?q=rate%20limiter%20workshop").path("results")) {
            assertThat(hit.at("/entry/id").asString()).isNotEqualTo(ID);
        }
        mvc.perform(get("/api/v1/topics/" + ID)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("not_found"));
        mvc.perform(get("/api/v1/draft/topics/" + ID)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("not_found"));
        mvc.perform(get("/api/v1/simulations/" + ID)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("not_found"));
        for (JsonNode step : read("/api/v1/learning-paths/first-system-design").path("steps")) {
            if (step.path("available").asBoolean()) assertThat(step.path("moduleId").asString()).isNotEqualTo(ID);
        }
    }
}
