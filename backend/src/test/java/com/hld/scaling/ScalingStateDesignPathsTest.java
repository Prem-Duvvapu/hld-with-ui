package com.hld.scaling;

import static org.assertj.core.api.Assertions.assertThat;
import static com.hld.scaling.ScalingStateResult.*;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Ordinary verification only: never rewrites curated states or production goldens. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
class ScalingStateDesignPathsTest {
    @Autowired ObjectMapper mapper;
    private JsonNode paths() throws Exception {
        return mapper.readTree(Files.readString(Path.of("../frontend/src/features/scaling/scalingAuthoredPaths.json")));
    }
    private Map<String, ScalingStateResult> runs() {
        var runs = new LinkedHashMap<String, ScalingStateResult>();
        ScalingStatePresets.all().forEach(p -> runs.put(p.id(), new ScalingStateSimulator().run(p.input())));
        return runs;
    }
    @Test void everyCuratedStateHasAnExactUniqueSemanticTargetInAnUnchangedPublicPreset() throws Exception {
        var paths = paths(); var runs = runs();
        assertThat(runs).hasSize(9);
        assertThat(paths.size()).isEqualTo(3);
        var pathIds = new HashSet<String>(); int checked = 0;
        for (var path : paths) {
            assertThat(path.propertyNames()).containsExactlyInAnyOrder("id", "title", "summary", "takeaway", "steps", "participants");
            assertThat(pathIds.add(path.path("id").asString())).isTrue();
            assertThat(path.path("steps").size()).isBetween(6, 10);
            var ids = new HashSet<String>(); var participants = new HashSet<String>();
            for (var participant : path.path("participants")) {
                assertThat(participants.add(participant.path("id").asString())).isTrue();
                assertThat(participant.path("title").asString()).isNotBlank();
            }
            String previousPreset = ""; int previousSequence = -1;
            for (var step : path.path("steps")) {
                String context = path.path("id").asString() + "/" + step.path("id").asString();
                assertThat(ids.add(step.path("id").asString())).as(context).isTrue();
                String presetId = step.path("presetId").asString();
                assertThat(runs).containsKey(presetId);
                var run = runs.get(presetId);
                var validEndpoints = new HashSet<String>(List.of("caller", "router"));
                run.input().nodes().forEach(node -> validEndpoints.add(node.id()));
                if (run.input().store() != null) validEndpoints.add("session-store");
                for (String endpoint : List.of("from", "to")) {
                    assertThat(participants).as(context).contains(step.path(endpoint).asString());
                    assertThat(validEndpoints).as(context).contains(step.path(endpoint).asString());
                }
                State expected; int sequence;
                if (!step.has("target")) {
                    assertThat(step.propertyNames()).containsExactlyInAnyOrder("id", "presetId", "title", "from", "to", "detail", "timeMs", "state");
                    assertThat(presetId).as(context + " only explicit new segments restart").isNotEqualTo(previousPreset);
                    expected = run.initialState(); sequence = 0;
                } else {
                    assertThat(step.propertyNames()).containsExactlyInAnyOrder("id", "presetId", "title", "from", "to", "detail", "timeMs", "state", "target", "event");
                    assertThat(presetId).as(context + " segment must start with initial state").isEqualTo(previousPreset);
                    var target = step.path("target");
                    boolean fault = target.has("scheduleId");
                    assertThat(target.propertyNames()).containsExactlyInAnyOrder("kind", "occurrence", fault ? "scheduleId" : "requestId");
                    assertThat(target.path("occurrence").asInt()).isEqualTo(1);
                    String identity = target.path(fault ? "scheduleId" : "requestId").asString();
                    if (fault) {
                        var schedules = new HashSet<String>();
                        run.input().nodeFailures().forEach(f -> schedules.add(f.id()));
                        run.input().storeOutages().forEach(f -> schedules.add(f.id()));
                        assertThat(schedules).contains(identity);
                    } else assertThat(run.input().requests()).extracting(ScalingStateInput.Request::id).contains(identity);
                    var matches = run.events().stream().filter(event -> event.kind().name().equals(target.path("kind").asString())
                            && identity.equals(fault ? event.scheduleId() : event.requestId())).toList();
                    assertThat(matches).as(context + " unique semantic match").hasSize(1);
                    var event = matches.get(0); sequence = event.sequence(); expected = event.postState();
                    var eventJson = mapper.valueToTree(event);
                    var expectedFields = new ArrayList<String>();
                    for (var field : eventJson.propertyNames()) if (!field.equals("postState")) expectedFields.add(field);
                    assertThat(step.path("event").propertyNames()).containsExactlyInAnyOrderElementsOf(expectedFields);
                    for (String field : expectedFields) assertThat(step.path("event").path(field)).as(context + " event " + field).isEqualTo(eventJson.path(field));
                }
                if (presetId.equals(previousPreset)) assertThat(sequence).as(context + " curated causal order").isGreaterThan(previousSequence);
                assertThat(step.path("state")).as(context + " exact complete absence/presence and atomic membership").isEqualTo(mapper.valueToTree(expected));
                assertThat(mapper.treeToValue(step.path("state"), State.class)).isEqualTo(expected);
                assertThat(step.path("timeMs").asInt()).isEqualTo(expected.timeMs());
                assertThat(step.path("detail").asString()).contains("At " + expected.timeMs() + " ms,");
                for (String text : List.of("title", "detail")) assertThat(step.path(text).asString()).isNotBlank();
                previousPreset = presetId; previousSequence = sequence; checked++;
            }
        }
        assertThat(pathIds).containsExactlyInAnyOrder("shared-lookup", "local-owner-loss", "failure-boundaries");
        assertThat(checked).isEqualTo(25);
    }
    private JsonNode step(String id) throws Exception {
        for (var path : paths()) for (var step : path.path("steps")) if (step.path("id").asString().equals(id)) return step;
        throw new AssertionError("Missing authored step " + id);
    }
    private State state(String id) throws Exception { return mapper.treeToValue(step(id).path("state"), State.class); }
    private RequestState request(State state, String id) { return state.requests().stream().filter(r -> r.id().equals(id)).findFirst().orElseThrow(); }
    @Test void numericalAndKnowledgeClaimsAgreeWithActualSelectedStates() throws Exception {
        var lookup = request(state("shared-response"), "r1");
        assertThat(lookup.phase()).isEqualTo(Phase.READ_RESPONSE_READY);
        assertThat(lookup.resolvedTheme()).isEqualTo(ScalingStateInput.Theme.BLUE);
        assertThat(lookup.returnedTheme()).isNull(); assertThat(lookup.appStartedAtMs()).isNull();
        assertThat(state("shared-response").store().reads().get(0).callerWaiting()).isFalse();
        assertThat(step("shared-app").path("detail").asString()).contains("100 ms");
        var shared = runs().get("external-any-node");
        assertThat(shared.input().requests().get(0).appTimeMs()).isEqualTo(100);
        assertThat(shared.input().store().readTimeMs()).isEqualTo(10);
        assertThat(request(state("shared-page"), "r1").finishedAtMs()).isEqualTo(110);
        assertThat(step("shared-page").path("detail").asString()).contains("10 ms", "100 ms");
        var local = state("local-loss");
        assertThat(local.nodes().get(0).localSessions()).isEmpty();
        assertThat(local.nodes().get(0).available()).isFalse();
        assertThat(request(local, "r1").phase()).isEqualTo(Phase.FAILED);
        assertThat(request(local, "r2").phase()).isEqualTo(Phase.NOT_ARRIVED);
        assertThat(request(local, "r3").phase()).isEqualTo(Phase.NOT_ARRIVED);
        for (String id : List.of("local-miss", "local-last")) {
            var r = request(state(id), id.equals("local-miss") ? "r2" : "r3");
            assertThat(r.reason()).isEqualTo(FailureReason.SESSION_MISSING); assertThat(r.nodeId()).isEqualTo("b");
        }
        var nodeLoss = state("node-boundary-loss"); var r1 = request(nodeLoss, "r1");
        assertThat(r1.appWorkElapsedMs()).isEqualTo(40); assertThat(r1.returnedTheme()).isNull();
        assertThat(r1.resolvedTheme()).isEqualTo(ScalingStateInput.Theme.BLUE);
        assertThat(nodeLoss.store().reads()).allSatisfy(read -> assertThat(read.everOrphanedByNodeLoss()).isFalse());
        assertThat(step("node-boundary-loss").path("detail").asString()).contains("40 ms", "zero");
        var storeLoss = state("store-boundary-down");
        assertThat(storeLoss.store().available()).isFalse(); assertThat(storeLoss.store().sessions()).hasSize(1);
        assertThat(storeLoss.store().reads().get(0).phase()).isEqualTo(ReadPhase.FAILED);
        assertThat(request(storeLoss, "r1").reason()).isEqualTo(FailureReason.STORE_UNAVAILABLE);
        assertThat(request(state("store-boundary-refusal"), "r2").reason()).isEqualTo(FailureReason.STORE_UNAVAILABLE);
        assertThat(request(state("store-boundary-page"), "r3").returnedTheme()).isEqualTo(ScalingStateInput.Theme.BLUE);
    }
}
