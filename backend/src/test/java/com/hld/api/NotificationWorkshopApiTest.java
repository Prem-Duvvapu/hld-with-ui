package com.hld.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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

/** Real catalog/API evidence for authored stages and their actual linked experiment routes. */
@SpringBootTest
@AutoConfigureMockMvc
class NotificationWorkshopApiTest {
    @Autowired MockMvc mvc;
    @Autowired CatalogService catalog;
    @Autowired ObjectMapper mapper;

    private JsonNode read(String path) throws Exception {
        var response = mvc.perform(get(path)).andExpect(status().isOk()).andReturn().getResponse();
        assertThat(response.getContentType()).startsWith("application/json");
        return mapper.readTree(response.getContentAsByteArray());
    }

    @Test void deliversTenAuthoredStagesAndTheirCurrentMetadataWithoutAdvertisingAPipeline() throws Exception {
        var body = read("/api/v1/case-studies/notification-service");
        assertThat(body.propertyNames()).containsExactlyInAnyOrder("entry", "workshop", "experimentDestinations");
        var detail = mapper.treeToValue(body, CaseStudyDetail.class);
        assertThat(detail.entry().id()).isEqualTo("notification-service");
        assertThat(detail.entry().kind()).isEqualTo("case-study");
        assertThat(detail.entry().status()).isEqualTo("draft");
        assertThat(detail.entry().contentVersion()).isEqualTo("1.4.0");
        assertThat(detail.entry().capabilities()).containsExactly("case-study");
        assertThat(detail.entry().prerequisites()).containsExactly("queues-delivery", "idempotency", "distributed-rate-limiter");
        assertThat(detail.entry().simulationIds()).isEmpty();
        assertThat(detail.entry().estimatorIds()).isEmpty();
        assertThat(detail.workshop().schemaVersion()).isEqualTo(1);
        assertThat(detail.workshop().id()).isEqualTo(detail.entry().id());
        assertThat(detail.workshop().contentVersion()).isEqualTo(detail.entry().contentVersion());
        assertThat(detail.workshop().stages()).extracting(Workshop.WorkshopStage::id)
                .containsExactly("requirements", "estimates", "api", "data", "baseline", "flows", "evolution", "failures", "operations", "defense");
        var stage = detail.workshop().stages().get(0);
        assertThat(stage.id()).isEqualTo("requirements");
        assertThat(stage.rubric()).extracting(criterion -> criterion.id())
                .containsExactly("meaning", "identity", "preferences", "limits", "objectives", "explain");
        assertThat(body.path("workshop")).isEqualTo(mapper.valueToTree(mapper.readValue(Files.readAllBytes(
                Path.of("../content/case-studies/notification-service/workshop.json")), Workshop.class)));
    }

    @Test void resolvesSevenActualDestinationsInFirstReferenceOrderAndEachTargetApiIsAvailable() throws Exception {
        var body = read("/api/v1/case-studies/notification-service");
        var detail = mapper.treeToValue(body, CaseStudyDetail.class);
        assertThat(detail.experimentDestinations()).containsExactly(
                new ExperimentDestination("queues-delivery", "draft", "/draft/topics/queues-delivery"),
                new ExperimentDestination("idempotency", "draft", "/draft/topics/idempotency"),
                new ExperimentDestination("timeouts-retries", "draft", "/draft/topics/timeouts-retries"),
                new ExperimentDestination("distributed-rate-limiter", "published", "/topics/distributed-rate-limiter"),
                new ExperimentDestination("capacity-estimation", "published", "/topics/capacity-estimation"),
                new ExperimentDestination("queues-tail-latency", "draft", "/draft/topics/queues-tail-latency"),
                new ExperimentDestination("data-access-models", "draft", "/draft/topics/data-access-models"));
        assertThat(detail.workshop().stages().get(0).experimentLinks()).extracting(link -> link.topicId())
                .containsExactly("queues-delivery", "idempotency", "timeouts-retries", "distributed-rate-limiter");
        assertThat(detail.workshop().stages().stream().flatMap(stage -> stage.experimentLinks().stream())
                .map(Workshop.ExperimentLink::topicId).distinct().toList())
                .containsExactlyElementsOf(detail.experimentDestinations().stream().map(ExperimentDestination::topicId).toList());
        for (int index = 0; index < detail.experimentDestinations().size(); index++) {
            var destination = detail.experimentDestinations().get(index);
            assertThat(body.path("experimentDestinations").get(index).propertyNames())
                    .containsExactlyInAnyOrder("topicId", "status", "path");
            var topic = mapper.treeToValue(read("/api/v1" + destination.path()), TopicDetail.class).topic();
            assertThat(topic.id()).isEqualTo(destination.topicId());
            assertThat(topic.status()).isEqualTo(destination.status());
            assertThat(topic.kind()).isEqualTo("topic");
            assertThat(topic.capabilities()).containsAnyOf("simulation", "estimator");
        }
        for (JsonNode stage : body.at("/workshop/stages")) {
            for (JsonNode link : stage.path("experimentLinks")) {
                assertThat(link.propertyNames()).containsExactlyInAnyOrder("topicId", "label", "instruction");
            }
        }
    }

    @Test void preservesTheTenStageUrlShortenerResourceAndItsPublishedDestinations() throws Exception {
        var body = read("/api/v1/case-studies/url-shortener");
        var detail = mapper.treeToValue(body, CaseStudyDetail.class);
        assertThat(detail.entry().status()).isEqualTo("draft");
        assertThat(detail.workshop().contentVersion()).isEqualTo("1.5.0");
        assertThat(detail.workshop().stages()).hasSize(10);
        assertThat(body.path("workshop")).isEqualTo(mapper.valueToTree(mapper.readValue(Files.readAllBytes(
                Path.of("../content/case-studies/url-shortener/workshop.json")), Workshop.class)));
        var referenced = detail.workshop().stages().stream().flatMap(stage -> stage.experimentLinks().stream())
                .map(link -> link.topicId()).distinct().toList();
        assertThat(detail.experimentDestinations()).extracting(ExperimentDestination::topicId).containsExactlyElementsOf(referenced);
        assertThat(detail.experimentDestinations()).allSatisfy(destination -> {
            assertThat(destination.status()).isEqualTo("published");
            assertThat(destination.path()).isEqualTo("/topics/" + destination.topicId());
            assertThat(catalog.topic(destination.topicId()).topic().status()).isEqualTo("published");
        });
    }

    @Test void bothDraftCasesStayOutsidePublishedDiscoverySearchAndAvailableLearningSteps() throws Exception {
        assertThat(read("/api/v1/topics").size()).isEqualTo(4);
        assertThat(read("/api/v1/case-studies").isEmpty()).isTrue();
        assertThat(catalog.publishedTopics()).hasSize(4);
        assertThat(catalog.publishedCaseStudies()).isEmpty();
        for (String id : List.of("notification-service", "url-shortener")) {
            for (JsonNode hit : read("/api/v1/search?q=" + id).path("results")) {
                assertThat(hit.at("/entry/id").asString()).isNotEqualTo(id);
            }
            mvc.perform(get("/api/v1/topics/" + id)).andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("not_found"));
            mvc.perform(get("/api/v1/draft/topics/" + id)).andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("not_found"));
        }
        for (JsonNode step : read("/api/v1/learning-paths/first-system-design").path("steps")) {
            if (step.path("available").asBoolean()) {
                assertThat(step.path("moduleId").asString()).isNotIn("notification-service", "url-shortener");
            }
        }
    }

    @Test void authoredCaseDoesNotRegisterANotificationSimulationOrEstimator() throws Exception {
        for (String path : List.of("/api/v1/simulations/notification-service", "/api/v1/estimators/notification-service",
                "/api/v1/case-studies/notification-service/extra", "/design/v1/notification-events/example")) {
            mvc.perform(get(path)).andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("not_found"));
        }
    }

    @Test void illustrativeIntakeContractDoesNotExposeAnExecutableNotificationEndpoint() throws Exception {
        mvc.perform(post("/design/v1/notification-events").contentType("application/json")
                .content("{\"sourceEventId\":\"order-42\",\"recipientId\":\"user-7\",\"channels\":[\"email\",\"push\"]}"))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("not_found"));
    }
}
